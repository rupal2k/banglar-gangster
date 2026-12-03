import { buildTaxiBody, buildTaxiWheel } from './models';
import {
  Color3, CreateBox, CreateCylinder, Mesh, PhysicsAggregate, PhysicsEngineV2, PhysicsRaycastResult, PhysicsShapeType, Scene, StandardMaterial, TransformNode, Vector3,
} from './babylon';

// Placeholder Ambassador taxi on Havok: one rigid box for the body, four raycast wheels that push it up
// with springs and hold it with tyre grip. Arcade-tuned, not a simulation.

const MASS = 1150;
const HALF = { w: 0.86, h: 0.36, l: 2.15 };
const WHEEL_R = 0.33; // 15-inch crossply, about 0.66 m across
const REST = 0.32; // suspension travel at rest
const ATTACH_Y = -0.15; // wheel mount, local to the body centre
const K = 26000; // spring N/m per wheel
const C = 2600; // damper N·s/m per wheel
const ENGINE = 6500; // total drive force, N
const BRAKE = 14000;
const GRIP = 1.25; // tyre friction coefficient
const TOP_SPEED = 25; // m/s, about 90 km/h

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
    // The physics box is invisible; the lofted body and wheels hang off it
    this.body = CreateBox('taxi', { width: HALF.w * 2, height: HALF.h * 2, depth: HALF.l * 2 }, scene);
    this.body.isVisible = false;
    this.body.position.copyFrom(pos);
    this.body.rotation.y = yaw;
    const shell = buildTaxiBody(scene);
    shell.parent = this.body;
    this.meshes.push(shell);

    for (const [x, z, front] of [[-0.72, 1.35, true], [0.72, 1.35, true], [-0.72, -1.35, false], [0.72, -1.35, false]] as const) {
      const node = new TransformNode('wheelNode', scene);
      node.parent = this.body;
      node.position.set(x, ATTACH_Y - REST, z);
      const w = buildTaxiWheel(scene, WHEEL_R);
      w.parent = node;
      this.meshes.push(w);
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
