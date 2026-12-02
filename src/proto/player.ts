import { Body, CAST, PoseState } from './characters';
import {
  CharacterSupportedState, Mesh, PhysicsCharacterController, Scene, Vector3,
} from './babylon';

// Arjun: the procedural body from characters.ts, moved by Havok's character controller
// (steps, slopes, pushing into walls), with punches, a block and health for street fights.

const STAND_H = 1.8;
const CROUCH_H = 1.2;
const RADIUS = 0.34;

export const PUNCH_TIME = 0.38;

export class Player {
  readonly body: Body;
  readonly meshes: Mesh[];
  readonly controller: PhysicsCharacterController;
  crouched = false;
  speed = 0;
  health = 100;
  blocking = false;
  /** Set for one frame at the moment a punch lands (the game checks who is in front). */
  punchLanded = false;
  private punchT = -1;
  private punchSide: 0 | 1 = 0;
  private stagger = 0;
  private down = 0;
  private crouchBlend = 0;
  private wantJump = false;
  private airTime = 0; // after a jump, ignore ground support briefly so the next step doesn't cancel it
  private wish = new Vector3();
  private readonly downDir = new Vector3(0, -1, 0);
  private readonly gravity = new Vector3(0, -18, 0);
  private grounded = true;

  constructor(private scene: Scene, start: Vector3) {
    this.body = new Body(scene, CAST.arjun);
    this.meshes = this.body.meshes;
    this.controller = new PhysicsCharacterController(start.add(new Vector3(0, STAND_H / 2, 0)), { capsuleHeight: STAND_H, capsuleRadius: RADIUS }, scene);
    this.controller.maxStepHeight = 0.35; // pavements are 0.18 m
  }

  get yaw(): number { return this.body.yaw; }
  set yaw(v: number) { this.body.yaw = v; }
  get knockedOut(): boolean { return this.health <= 0; }

  punch(): void {
    if (this.punchT >= 0 || this.knockedOut || this.blocking) return;
    this.punchT = 0;
    this.punchSide = this.punchSide ? 0 : 1;
  }

  /** Take a hit; blocking from the front soaks most of it. Returns the damage dealt. */
  hurt(amount: number, from: Vector3): number {
    if (this.knockedOut) return 0;
    const to = from.subtract(this.feet);
    const facing = Math.sin(this.yaw) * to.x + Math.cos(this.yaw) * to.z > 0;
    const dmg = this.blocking && facing ? amount * 0.2 : amount;
    this.health = Math.max(0, this.health - dmg);
    if (!(this.blocking && facing)) { this.stagger = 0.35; this.punchT = -1; }
    return dmg;
  }

  revive(): void {
    this.health = 100;
    this.down = 0;
    this.stagger = 0;
  }

  get position(): Vector3 {
    return this.controller.getPosition();
  }

  get feet(): Vector3 {
    return this.controller.getPosition().subtract(new Vector3(0, (this.crouched ? CROUCH_H : STAND_H) / 2, 0));
  }

  setVisible(v: boolean): void {
    this.body.setEnabled(v);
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
    if (this.knockedOut || this.stagger > 0) { moveX = 0; moveY = 0; }
    this.stagger = Math.max(0, this.stagger - dt);
    this.punchLanded = false;
    if (this.punchT >= 0) {
      const before = this.punchT;
      this.punchT += dt / PUNCH_TIME;
      if (before < 0.45 && this.punchT >= 0.45) this.punchLanded = true;
      if (this.punchT >= 1) this.punchT = -1;
    }
    const slow = this.blocking ? 0.35 : this.punchT >= 0 ? 0.5 : 1;
    const fwd = new Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));
    const right = new Vector3(fwd.z, 0, -fwd.x);
    this.wish.copyFrom(fwd.scale(moveY).addInPlace(right.scale(moveX)));
    const amount = Math.min(1, this.wish.length());
    const top = (this.crouched ? 1.6 : run ? 6.2 : 2.6) * slow;
    if (amount > 0.05) this.wish.normalize().scaleInPlace(top * amount);
    else this.wish.setAll(0);

    const support = this.controller.checkSupport(dt, this.downDir);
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
    this.grounded = grounded && this.airTime === 0;
    this.animate(dt);
  }

  private animate(dt: number): void {
    this.crouchBlend += ((this.crouched ? 1 : 0) - this.crouchBlend) * Math.min(1, dt * 10);
    this.down = this.knockedOut ? Math.min(1, this.down + dt * 2.5) : 0;
    const st: PoseState = {
      speed: this.speed, grounded: this.grounded, crouch: this.crouchBlend, punch: this.punchT, punchSide: this.punchSide,
      swing: -1, block: this.blocking, stagger: this.stagger, down: this.down, talk: 0,
    };
    this.body.pose(dt, this.feet, st);
  }
}
