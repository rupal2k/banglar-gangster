import {
  CharacterSupportedState, Color3, DynamicTexture, Mesh, MeshBuilder, PhysicsCharacterController, Quaternion, Scene,
  StandardMaterial, Texture, TransformNode, Vector3,
} from '@babylonjs/core';

// Placeholder Arjun: box body with knees and elbows, red check shirt and jeans like the concept art.
// Movement runs on Havok's character controller (steps, slopes, pushing into walls).

const HIP_H = 0.9; // hip pivot above the soles
const LEG_LEN = 0.88;
const STAND_H = 1.8;
const CROUCH_H = 1.2;
const RADIUS = 0.34;

function plaid(scene: Scene): DynamicTexture {
  const t = new DynamicTexture('plaid', { width: 128, height: 128 }, scene, true);
  const g = t.getContext() as unknown as CanvasRenderingContext2D;
  g.fillStyle = '#a3241c';
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(20,10,10,0.55)';
  for (let i = 0; i < 128; i += 32) { g.fillRect(i, 0, 12, 128); g.fillRect(0, i, 128, 12); }
  g.fillStyle = 'rgba(240,200,180,0.25)';
  for (let i = 18; i < 128; i += 32) { g.fillRect(i, 0, 2, 128); g.fillRect(0, i, 128, 2); }
  t.update();
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  return t;
}

function m(scene: Scene, name: string, hex: string, tex?: Texture): StandardMaterial {
  const mat = new StandardMaterial(name, scene);
  mat.diffuseColor = Color3.FromHexString(hex);
  mat.specularColor = new Color3(0.04, 0.04, 0.04);
  if (tex) mat.diffuseTexture = tex;
  return mat;
}

export class Player {
  readonly root: TransformNode;
  readonly meshes: Mesh[] = [];
  readonly controller: PhysicsCharacterController;
  yaw = 0;
  crouched = false;
  speed = 0;

  private hips: TransformNode;
  private legs: { hip: TransformNode; knee: TransformNode }[] = [];
  private arms: { shoulder: TransformNode; elbow: TransformNode }[] = [];
  private phase = 0;
  private crouchBlend = 0;
  private wantJump = false;
  private airTime = 0; // after a jump, ignore ground support briefly so the next step doesn't cancel it
  private wish = new Vector3();
  private readonly down = new Vector3(0, -1, 0);
  private readonly gravity = new Vector3(0, -18, 0);

  constructor(private scene: Scene, start: Vector3) {
    this.root = new TransformNode('arjun', scene);
    this.root.rotationQuaternion = Quaternion.Identity();
    const shirt = m(scene, 'shirt', '#ffffff', plaid(scene));
    const jeans = m(scene, 'jeans', '#3b4a63');
    const skin = m(scene, 'skin', '#a8714f');
    const hair = m(scene, 'hair', '#17110d');
    const shoe = m(scene, 'shoe', '#2a221c');
    const tee = m(scene, 'tee', '#26282b');

    const box = (name: string, w: number, h: number, d: number, mat: StandardMaterial, parent: TransformNode, y: number, z = 0) => {
      const b = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, this.scene);
      b.material = mat;
      b.parent = parent;
      b.position.set(0, y, z);
      this.meshes.push(b);
      return b;
    };
    const node = (name: string, parent: TransformNode, x: number, y: number) => {
      const n = new TransformNode(name, this.scene);
      n.parent = parent;
      n.position.set(x, y, 0);
      return n;
    };

    this.hips = node('hips', this.root, 0, HIP_H);
    box('pelvis', 0.42, 0.18, 0.24, jeans, this.hips, 0.02);
    box('torso', 0.5, 0.6, 0.27, shirt, this.hips, 0.42);
    box('tee', 0.2, 0.5, 0.02, tee, this.hips, 0.44, 0.14);
    const head = node('head', this.hips, 0, 0.8);
    box('neck', 0.12, 0.1, 0.12, skin, head, 0);
    box('skull', 0.24, 0.27, 0.25, skin, head, 0.18);
    box('hair', 0.26, 0.11, 0.27, hair, head, 0.33, -0.01);
    box('beard', 0.22, 0.08, 0.06, hair, head, 0.07, 0.11);

    for (const side of [-1, 1]) {
      const shoulder = node('shoulder', this.hips, side * 0.33, 0.67);
      box('upperArm', 0.15, 0.32, 0.16, shirt, shoulder, -0.16);
      const elbow = node('elbow', shoulder, 0, -0.32);
      box('forearm', 0.13, 0.28, 0.14, skin, elbow, -0.14);
      box('hand', 0.1, 0.1, 0.12, skin, elbow, -0.32);
      this.arms.push({ shoulder, elbow });

      const hip = node('hip', this.hips, side * 0.12, -0.04);
      box('thigh', 0.18, 0.44, 0.2, jeans, hip, -0.22);
      const knee = node('knee', hip, 0, -0.44);
      box('shin', 0.16, 0.38, 0.18, jeans, knee, -0.19);
      box('shoe', 0.17, 0.1, 0.28, shoe, knee, -0.4, 0.05);
      this.legs.push({ hip, knee });
    }

    this.controller = new PhysicsCharacterController(start.add(new Vector3(0, STAND_H / 2, 0)), { capsuleHeight: STAND_H, capsuleRadius: RADIUS }, scene);
    this.controller.maxStepHeight = 0.35; // pavements are 0.18 m
  }

  get position(): Vector3 {
    return this.controller.getPosition();
  }

  get feet(): Vector3 {
    return this.controller.getPosition().subtract(new Vector3(0, (this.crouched ? CROUCH_H : STAND_H) / 2, 0));
  }

  setVisible(v: boolean): void {
    for (const mesh of this.meshes) mesh.setEnabled(v);
  }

  teleport(feet: Vector3): void {
    this.controller.setPosition(feet.add(new Vector3(0, (this.crouched ? CROUCH_H : STAND_H) / 2, 0)));
    this.controller.setVelocity(Vector3.Zero());
  }

  toggleCrouch(): void {
    this.crouched = !this.crouched;
    this.controller.setShapeOptions({ capsuleHeight: this.crouched ? CROUCH_H : STAND_H, capsuleRadius: RADIUS }, true);
  }

  jump(): void {
    this.wantJump = true;
  }

  /** moveX/moveY are stick values; camYaw is the camera heading so "forward" means away from the camera. */
  update(dt: number, moveX: number, moveY: number, run: boolean, camYaw: number): void {
    const fwd = new Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
    const right = new Vector3(fwd.z, 0, -fwd.x);
    this.wish.copyFrom(fwd.scale(moveY).addInPlace(right.scale(moveX)));
    const amount = Math.min(1, this.wish.length());
    const top = this.crouched ? 1.6 : run ? 6.2 : 2.6;
    if (amount > 0.05) this.wish.normalize().scaleInPlace(top * amount);
    else this.wish.setAll(0);

    const support = this.controller.checkSupport(dt, this.down);
    const cur = this.controller.getVelocity();
    const next = new Vector3();
    this.airTime = Math.max(0, this.airTime - dt);
    const grounded = support.supportedState === CharacterSupportedState.SUPPORTED && this.airTime === 0;
    if (grounded) {
      next.copyFrom(this.wish);
      next.addInPlace(support.averageSurfaceVelocity);
      if (this.wantJump && !this.crouched) { next.y = 6.4; this.airTime = 0.25; }
    } else {
      // keep momentum in the air, with a little steering
      next.copyFrom(cur);
      next.x += (this.wish.x - cur.x) * Math.min(1, dt * 2);
      next.z += (this.wish.z - cur.z) * Math.min(1, dt * 2);
      next.addInPlace(this.gravity.scale(dt));
    }
    this.wantJump = false;
    this.controller.setVelocity(next);
    this.controller.integrate(dt, support, this.gravity);

    // Face the direction of travel
    this.speed = Math.hypot(next.x, next.z);
    if (amount > 0.05) {
      const target = Math.atan2(this.wish.x, this.wish.z);
      let d = target - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 12);
    }
    this.animate(dt, grounded && this.airTime === 0);
  }

  private animate(dt: number, grounded: boolean): void {
    this.root.position.copyFrom(this.feet);
    Quaternion.RotationYawPitchRollToRef(this.yaw, 0, 0, this.root.rotationQuaternion!);

    this.crouchBlend += ((this.crouched ? 1 : 0) - this.crouchBlend) * Math.min(1, dt * 10);
    const stride = grounded ? Math.min(1, this.speed / 6) : 0.2;
    this.phase += this.speed * dt * 2.2;
    const s = Math.sin(this.phase);
    const bob = grounded ? Math.abs(Math.cos(this.phase)) * stride * 0.07 : 0;

    // Squat that keeps the feet on the ground: thighs forward by `bend`, knees back by twice that
    const drop = this.crouchBlend * 0.4;
    const bend = Math.acos(Math.max(0, Math.min(1, 1 - drop / LEG_LEN)));
    this.hips.position.y = HIP_H - drop + bob;
    this.hips.rotation.x = this.crouchBlend * 0.35 + stride * 0.12; // lean in when crouched or running
    const swing = stride * (1 - this.crouchBlend * 0.5) * 0.75;
    this.legs.forEach(({ hip, knee }, i) => {
      const ph = i === 0 ? s : -s;
      hip.rotation.x = ph * swing - bend - this.hips.rotation.x;
      knee.rotation.x = bend * 2 + Math.max(0, ph) * stride * 1.1 + (grounded ? 0 : 0.6);
    });
    this.arms.forEach(({ shoulder, elbow }, i) => {
      const ph = i === 0 ? -s : s;
      shoulder.rotation.x = ph * swing * 0.9 - this.crouchBlend * 0.5;
      shoulder.rotation.z = (i === 0 ? 1 : -1) * 0.06;
      elbow.rotation.x = -0.25 - stride * 0.6 - this.crouchBlend * 0.6;
    });
  }
}
