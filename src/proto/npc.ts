import { Scene, Vector3 } from './babylon';
import { Body, CharSpec, PoseState } from './characters';
import { clampWalkable, groundY, onPavement } from './map';

// Street people with small brains: bystanders who stroll and flee, police who direct traffic and
// come after you when you hurt people, Bhaskar's goons, and the story cast. No physics bodies:
// they walk on a height map of the street and stay out of the buildings.

export type Team = 'player' | 'gang' | 'police' | 'none';
export type Role = 'ped' | 'police' | 'goon' | 'boss' | 'ally' | 'cast';

/** Anything that can be punched: the player or an NPC. */
export interface Fighter {
  readonly team: Team;
  readonly feet: Vector3;
  readonly knockedOut: boolean;
  hurt(amount: number, from: Vector3): number;
}

export { groundY, clampWalkable } from './map';

export interface World {
  player: Fighter & { yaw: number };
  fighters: Fighter[];
  cars: { position: Vector3; speed: number; occupied: boolean }[];
  /** Somewhere a fight is happening (bystanders run from it), or null. */
  alarm: Vector3 | null;
  /** Police are after the player while this is above zero. */
  heat: number;
  onHit(attacker: Npc | null, victim: Npc): void;
}

let nextId = 0;

export class Npc implements Fighter {
  readonly body: Body;
  readonly id = nextId++;
  team: Team;
  feet: Vector3;
  health: number;
  maxHealth: number;
  hostile = false;
  talking = 0;
  /** Story NPCs stand still at home and face the player. */
  home: Vector3 | null = null;
  damage: number;
  private speed = 0;
  private stagger = 0;
  private down = 0;
  private downTime = 0;
  private attackT = -1;
  private cooldown = 1 + Math.random();
  private blockT = 0;
  private fleeT = 0;
  private dir: number; // stroll direction along the pavement, ±1
  private wander = new Vector3();
  private sideStep = Math.random() < 0.5 ? 1 : -1;

  constructor(scene: Scene, spec: CharSpec, readonly role: Role, at: Vector3, yaw = 0) {
    this.body = new Body(scene, spec);
    this.feet = at.clone();
    this.body.yaw = yaw;
    this.team = role === 'goon' || role === 'boss' ? 'gang' : role === 'police' ? 'police' : role === 'ally' ? 'player' : 'none';
    this.maxHealth = this.health = role === 'boss' ? 220 : role === 'goon' ? 60 : role === 'police' ? 80 : role === 'ally' ? 140 : 40;
    this.damage = role === 'boss' ? 16 : role === 'goon' ? (spec.held && spec.held !== 'none' ? 11 : 8) : role === 'police' ? 10 : 12;
    this.dir = Math.random() < 0.5 ? 1 : -1;
    this.pickWander();
  }

  get knockedOut(): boolean {
    return this.health <= 0;
  }

  get position(): Vector3 {
    return this.feet;
  }

  hurt(amount: number, from: Vector3): number {
    if (this.knockedOut) return 0;
    // the boss guards about half of the punches thrown at him from the front
    if (this.role === 'boss' && this.attackT < 0 && Math.random() < 0.45) {
      this.blockT = 0.5;
      amount *= 0.15;
    } else {
      this.stagger = 0.4;
      this.attackT = -1;
    }
    this.health = Math.max(0, this.health - amount);
    const away = this.feet.subtract(from);
    away.y = 0;
    if (away.lengthSquared() > 0.0001) this.feet.addInPlace(away.normalize().scale(0.35));
    if (this.knockedOut) this.downTime = 0;
    if (this.role === 'ped') this.fleeT = 6;
    return amount;
  }

  revive(at?: Vector3): void {
    this.health = this.maxHealth;
    this.down = 0;
    this.stagger = 0;
    this.attackT = -1;
    if (at) this.feet.copyFrom(at);
  }

  private pickWander(): void {
    // bystanders stroll the pavements: a point a little way along, retried until it lands on one
    for (let k = 0; k < 8; k++) {
      this.wander.set(this.feet.x + (Math.random() - 0.5) * 12, 0, this.feet.z + this.dir * (6 + Math.random() * 18));
      clampWalkable(this.wander);
      if (onPavement(this.wander.x, this.wander.z)) return;
    }
    this.dir *= -1;
  }

  private nearestEnemy(world: World): Fighter | null {
    let best: Fighter | null = null;
    let bestD = Infinity;
    const foes = (f: Fighter) =>
      !f.knockedOut && f !== this &&
      ((this.team === 'gang' && f.team === 'player') ||
        (this.team === 'player' && f.team === 'gang' && (f as Npc).hostile) ||
        (this.team === 'police' && f === world.player));
    // how far each side will go for a fight: Joy guards his lane, police chase further than goons
    const range = this.role === 'police' ? 50 : this.role === 'ally' ? 25 : 40;
    for (const f of world.fighters) {
      if (!foes(f)) continue;
      const d = Vector3.DistanceSquared(f.feet, this.feet);
      if (d > range * range) continue;
      if (d < bestD) { bestD = d; best = f; }
    }
    return best;
  }

  update(dt: number, world: World): void {
    this.stagger = Math.max(0, this.stagger - dt);
    this.blockT = Math.max(0, this.blockT - dt);
    this.talking = Math.max(0, this.talking - dt);
    this.cooldown -= dt;
    let move = new Vector3();
    let want = 0;
    let swing = -1;
    let punch = -1;

    // cars hurt: anyone in front of a fast car goes down
    for (const car of world.cars) {
      if (this.knockedOut || Math.abs(car.speed) < 5) continue;
      const d = Vector3.Distance(new Vector3(car.position.x, this.feet.y, car.position.z), this.feet);
      if (d < 2.0) {
        this.hurt(Math.abs(car.speed) * 6, car.position);
        if (car.occupied) world.onHit(null, this);
      }
    }

    if (this.knockedOut) {
      this.down = Math.min(1, this.down + dt * 2.5);
      this.downTime += dt;
      // bystanders and police get back up; fighters stay down
      if ((this.role === 'ped' || this.role === 'police') && this.downTime > 8) this.revive();
    } else if (this.stagger > 0) {
      // reeling from a hit
    } else if ((this.role === 'goon' || this.role === 'boss' || this.role === 'ally' || (this.role === 'police' && world.heat > 0)) && (this.hostile || this.role === 'ally' || this.role === 'police')) {
      const foe = this.nearestEnemy(world);
      if (foe) {
        const to = foe.feet.subtract(this.feet);
        to.y = 0;
        const d = to.length();
        this.face(Math.atan2(to.x, to.z), dt * 8);
        const reach = this.body.spec.held && this.body.spec.held !== 'none' ? 1.7 : 1.35;
        if (this.attackT >= 0) {
          const before = this.attackT;
          this.attackT += dt / (this.role === 'boss' ? 0.6 : 0.75);
          if (before < 0.62 && this.attackT >= 0.62 && d < reach + 0.4) {
            foe.hurt(this.damage, this.feet);
          }
          if (this.attackT >= 1) { this.attackT = -1; this.cooldown = (this.role === 'boss' ? 0.7 : 1.1) + Math.random() * 1.2; }
        } else if (d > reach) {
          // run in, but circle a little when several close in at once
          move = to.normalize();
          if (d < 4) move.addInPlace(new Vector3(move.z, 0, -move.x).scale(0.45 * this.sideStep)).normalize();
          want = d > 6 ? 4.2 : 2.4;
        } else if (this.cooldown <= 0) {
          this.attackT = 0;
        } else {
          // hover just in range, stepping sideways
          move = new Vector3(to.z, 0, -to.x).normalize().scale(this.sideStep);
          want = 0.8;
          if (Math.random() < dt * 0.6) this.sideStep *= -1;
        }
        if (this.attackT >= 0) (this.body.spec.held && this.body.spec.held !== 'none' ? (swing = this.attackT) : (punch = this.attackT));
      } else if (this.home) {
        this.goHome(dt);
        move = this.homeMove;
        want = this.homeSpeed;
      }
    } else if (this.role === 'ped') {
      const alarm = world.alarm;
      if (alarm && Vector3.Distance(alarm, this.feet) < 16) this.fleeT = 5;
      if (this.fleeT > 0 && alarm) {
        this.fleeT -= dt;
        move = this.feet.subtract(alarm);
        move.y = 0;
        move.normalize();
        want = 4.6;
      } else {
        const to = this.wander.subtract(this.feet);
        to.y = 0;
        if (to.length() < 1) { this.pickWander(); }
        move = to.normalize();
        want = 1.25;
      }
    } else if (this.home) {
      this.goHome(dt);
      move = this.homeMove;
      want = this.homeSpeed;
      if (want === 0) {
        const p = world.player.feet;
        if (Vector3.Distance(p, this.feet) < 8) this.face(Math.atan2(p.x - this.feet.x, p.z - this.feet.z), dt * 4);
      }
    }

    // move, keep apart from other fighters, stay on the street
    this.speed += (want - this.speed) * Math.min(1, dt * 6);
    if (want > 0 && move.lengthSquared() > 0.01) {
      this.feet.addInPlace(move.scale(this.speed * dt));
      if (this.attackT < 0) this.face(Math.atan2(move.x, move.z), dt * 7);
    }
    for (const f of world.fighters) {
      if (f === this || f.knockedOut || this.knockedOut) continue;
      const away = this.feet.subtract(f.feet);
      away.y = 0;
      const d = away.length();
      if (d < 0.75 && d > 0.0001) this.feet.addInPlace(away.scale((0.75 - d) / d * 0.5));
    }
    clampWalkable(this.feet);
    this.feet.y += (groundY(this.feet.x, this.feet.z) - this.feet.y) * Math.min(1, dt * 12);

    const st: PoseState = {
      speed: this.speed, grounded: true, crouch: 0, punch, punchSide: 1, swing,
      block: this.blockT > 0, stagger: this.stagger, down: this.knockedOut ? this.down : 0,
      talk: this.talking > 0 ? this.talking : this.role === 'police' && this.home && world.heat <= 0 ? performance.now() / 600 : 0,
    };
    this.body.pose(dt, this.feet, st);
  }

  private homeMove = new Vector3();
  private homeSpeed = 0;
  private goHome(dt: number): void {
    const to = this.home!.subtract(this.feet);
    to.y = 0;
    const d = to.length();
    if (d > 0.4) { this.homeMove = to.scale(1 / d); this.homeSpeed = d > 5 ? 3.5 : 1.4; }
    else { this.homeSpeed = 0; void dt; }
  }

  private face(target: number, k: number): void {
    let d = target - this.body.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.body.yaw += d * Math.min(1, k);
  }
}
