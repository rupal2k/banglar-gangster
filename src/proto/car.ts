import {
  Color3, Mesh, MeshBuilder, PhysicsAggregate, PhysicsEngineV2, PhysicsRaycastResult, PhysicsShapeType, Scene, StandardMaterial,
  TransformNode, Vector3,
} from '@babylonjs/core';

// Placeholder Ambassador taxi on Havok: one rigid box for the body, four raycast wheels that push it up
// with springs and hold it with tyre grip. Arcade-tuned, not a simulation.

const MASS = 1150;
const HALF = { w: 0.86, h: 0.36, l: 2.15 };
const WHEEL_R = 0.36;
const REST = 0.32; // suspension travel at rest
const ATTACH_Y = -0.18; // wheel mount, local to the body centre
const K = 26000; // spring N/m per wheel
const C = 2600; // damper N·s/m per wheel
const ENGINE = 6500; // total drive force, N
const BRAKE = 14000;
const GRIP = 1.25; // tyre friction coefficient
const TOP_SPEED = 25; // m/s, about 90 km/h

function m(scene: Scene, name: string, hex: string, emissive?: string): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.diffuseColor = Color3.FromHexString(hex);
  mat.specularColor = new Color3(0.35, 0.35, 0.35);
  if (emissive) { mat.emissiveColor = Color3.FromHexString(emissive); mat.disableLighting = true; }
  return mat;
}

interface Wheel { local: Vector3; front: boolean; node: TransformNode; spin: number; hit: boolean; compression: number }

export class Car {
  readonly body: Mesh;
  readonly aggregate: PhysicsAggregate;
  readonly meshes: Mesh[] = [];
  occupied = false;
  speed = 0; // forward m/s

  private wheels: Wheel[] = [];
  private steer = 0;
  private flippedFor = 0;
  private ray = new PhysicsRaycastResult();
  private linVel = new Vector3();
  private angVel = new Vector3();

  constructor(private scene: Scene, pos: Vector3, yaw: number) {
    const yellow = m(scene, 'taxiYellow', '#f2c230');
    const glass = m(scene, 'glass', '#1d2a33');
    glass.specularColor = new Color3(0.9, 0.9, 0.9);
    glass.specularPower = 128;
    const chrome = m(scene, 'chrome', '#c9cdd1');
    const tyre = m(scene, 'tyre', '#151515');
    const blue = m(scene, 'stripe', '#1f4fa0');
    const head = m(scene, 'headlight', '#000000', '#fff2c8');
    const tail = m(scene, 'taillight', '#000000', '#ff3020');

    // The physics box is the lower body; everything else hangs off it
    this.body = MeshBuilder.CreateBox('taxi', { width: HALF.w * 2, height: HALF.h * 2, depth: HALF.l * 2 }, scene);
    this.body.material = yellow;
    this.body.position.copyFrom(pos);
    this.body.rotation.y = yaw;
    this.meshes.push(this.body);
    const part = (name: string, w: number, h: number, d: number, mat: StandardMaterial, x: number, y: number, z: number) => {
      const b = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
      b.material = mat;
      b.parent = this.body;
      b.position.set(x, y, z);
      this.meshes.push(b);
      return b;
    };
    // rounded-ish Ambassador profile: tall cabin set back, long bonnet, small boot
    part('cabin', 1.6, 0.55, 2.1, yellow, 0, 0.62, -0.2);
    part('windscreen', 1.5, 0.45, 0.04, glass, 0, 0.62, 0.86).rotation.x = -0.35;
    part('rearscreen', 1.5, 0.42, 0.04, glass, 0, 0.62, -1.26).rotation.x = 0.35;
    for (const sx of [-1, 1]) part('sideGlass', 0.03, 0.38, 1.8, glass, sx * 0.81, 0.64, -0.2);
    part('bonnet', 1.62, 0.14, 1.2, yellow, 0, 0.42, 1.45).rotation.x = 0.06;
    part('stripe', 1.74, 0.1, 4.32, blue, 0, 0.02, 0);
    part('grille', 0.8, 0.3, 0.06, chrome, 0, 0.05, 2.17);
    part('bumperF', 1.8, 0.12, 0.12, chrome, 0, -0.22, 2.2);
    part('bumperR', 1.8, 0.12, 0.12, chrome, 0, -0.22, -2.2);
    for (const sx of [-1, 1]) {
      part('headlight', 0.24, 0.24, 0.06, head, sx * 0.6, 0.12, 2.17);
      part('taillight', 0.18, 0.14, 0.05, tail, sx * 0.7, 0.1, -2.17);
    }
    part('roofSign', 0.5, 0.18, 0.22, m(scene, 'roofSign', '#fff7d6', '#ffe9a8'), 0, 0.98, -0.1);

    for (const [x, z, front] of [[-0.82, 1.35, true], [0.82, 1.35, true], [-0.82, -1.35, false], [0.82, -1.35, false]] as const) {
      const node = new TransformNode('wheelNode', scene);
      node.parent = this.body;
      node.position.set(x, ATTACH_Y - REST, z);
      const w = MeshBuilder.CreateCylinder('wheel', { diameter: WHEEL_R * 2, height: 0.24, tessellation: 14 }, scene);
      w.material = tyre;
      w.rotation.z = Math.PI / 2;
      w.parent = node;
      const hub = MeshBuilder.CreateCylinder('hub', { diameter: 0.3, height: 0.26, tessellation: 8 }, scene);
      hub.material = chrome;
      hub.rotation.z = Math.PI / 2;
      hub.parent = node;
      this.meshes.push(w, hub);
      this.wheels.push({ local: new Vector3(x, ATTACH_Y, z), front, node, spin: 0, hit: false, compression: 0 });
    }

    this.aggregate = new PhysicsAggregate(this.body, PhysicsShapeType.BOX, { mass: MASS, friction: 0.25, restitution: 0.05 }, scene);
    // low centre of mass so it leans in corners instead of rolling over
    this.aggregate.body.setMassProperties({ mass: MASS, centerOfMass: new Vector3(0, -0.45, 0) });
    this.aggregate.body.setAngularDamping(0.8);
    this.aggregate.body.setLinearDamping(0.05);
  }

  get position(): Vector3 {
    return this.body.getAbsolutePosition();
  }

  /** Heading in radians, same convention as the player (0 = +z). */
  get yaw(): number {
    const f = Vector3.TransformNormal(Vector3.Forward(), this.body.getWorldMatrix());
    return Math.atan2(f.x, f.z);
  }

  /** Where the driver steps out: beside the driver's door. */
  get exitPoint(): Vector3 {
    return Vector3.TransformCoordinates(new Vector3(-2.0, -HALF.h, 0.2), this.body.getWorldMatrix());
  }

  /** Called before each physics step. throttle/steer are -1..1; handbrake locks the rear grip. */
  step(dt: number, throttle: number, steerInput: number, handbrake: boolean): void {
    if (dt <= 0) return;
    const body = this.aggregate.body;
    const wm = this.body.computeWorldMatrix(true);
    const up = Vector3.TransformNormal(Vector3.Up(), wm).normalize();
    const fwd = Vector3.TransformNormal(Vector3.Forward(), wm).normalize();
    const right = Vector3.Cross(up, fwd).normalize();
    body.getLinearVelocityToRef(this.linVel);
    body.getAngularVelocityToRef(this.angVel);
    const com = Vector3.TransformCoordinates(new Vector3(0, -0.45, 0), wm);
    this.speed = Vector3.Dot(this.linVel, fwd);

    if (!this.occupied) { throttle = 0; steerInput = 0; handbrake = true; }
    const maxSteer = 0.6 / (1 + Math.abs(this.speed) / 10);
    this.steer += (steerInput * maxSteer - this.steer) * Math.min(1, dt * 8);

    const physics = this.scene.getPhysicsEngine() as PhysicsEngineV2;
    const perWheelMass = MASS / 4;
    for (const w of this.wheels) {
      const p = Vector3.TransformCoordinates(w.local, wm);
      const reach = REST + WHEEL_R;
      physics.raycastToRef(p, p.subtract(up.scale(reach)), this.ray, { ignoreBody: body });
      w.hit = this.ray.hasHit;
      if (!w.hit) { w.compression = 0; continue; }
      const dist = Vector3.Distance(p, this.ray.hitPointWorld);
      w.compression = Math.max(0, reach - dist);

      const r = p.subtract(com);
      const pv = this.linVel.add(Vector3.Cross(this.angVel, r));
      const load = Math.max(0, K * w.compression - C * Vector3.Dot(pv, up));
      const force = up.scale(load);

      // tyre directions: front wheels turn with the steering
      const wf = w.front ? fwd.scale(Math.cos(this.steer)).add(right.scale(Math.sin(this.steer))) : fwd;
      const wr = Vector3.Cross(up, wf);
      const vLong = Vector3.Dot(pv, wf);
      const vLat = Vector3.Dot(pv, wr);
      const limit = GRIP * load * (handbrake && !w.front ? 0.35 : 1);

      let lat = -vLat * perWheelMass / dt * 0.35;
      let lon = -vLong * 35; // rolling resistance
      if (throttle !== 0) {
        const braking = Math.sign(throttle) !== Math.sign(vLong) && Math.abs(vLong) > 0.8;
        if (braking) lon += -Math.sign(vLong) * BRAKE / 4 * Math.abs(throttle);
        else if (Math.abs(this.speed) < (throttle > 0 ? TOP_SPEED : 8)) lon += throttle * ENGINE / 4;
      } else if (handbrake) {
        lon += -Math.sign(vLong) * Math.min(Math.abs(vLong) * perWheelMass / dt * 0.2, BRAKE / 4);
      }
      // friction circle: total tyre force can't exceed grip x load
      const tyre = Math.hypot(lat, lon);
      if (tyre > limit && tyre > 0) { lat *= limit / tyre; lon *= limit / tyre; }
      force.addInPlace(wr.scale(lat)).addInPlace(wf.scale(lon));
      body.applyForce(force, p);
    }

    // Upside down for two seconds: put it back on its wheels
    this.flippedFor = up.y < 0.3 ? this.flippedFor + dt : 0;
    if (this.flippedFor > 2) this.reset(this.position.add(new Vector3(0, 1.2, 0)), this.yaw);
  }

  /** Visual wheel positions, spin and steering; call once per frame after physics. */
  updateVisuals(dt: number): void {
    for (const w of this.wheels) {
      w.node.position.y = ATTACH_Y - REST + w.compression;
      w.spin += (this.speed / WHEEL_R) * dt;
      w.node.rotation.set(w.spin, w.front ? this.steer : 0, 0);
    }
  }

  reset(pos: Vector3, yaw: number): void {
    const body = this.aggregate.body;
    body.disablePreStep = false;
    this.body.position.copyFrom(pos);
    this.body.rotationQuaternion = null;
    this.body.rotation.set(0, yaw, 0);
    body.setLinearVelocity(Vector3.Zero());
    body.setAngularVelocity(Vector3.Zero());
    this.scene.onAfterPhysicsObservable.addOnce(() => { body.disablePreStep = true; });
    this.flippedFor = 0;
  }
}
