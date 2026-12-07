import * as THREE from 'three';
import type { Input } from '../core/Input';
import { clamp, damp } from '../core/rng';
import { makeFrame, quatFromFrame } from '../rail/Rail';
import { buildSleigh, type SleighModel } from '../models/sleigh';
import type { World } from '../core/World';

export const PLAYER_RADIUS = 2.2;
const LATERAL_SPEED = 30;
const ROLL_TIME = 0.55;

/** Santa's sleigh: moves inside a box in the rail frame while the rail carries it forward. */
export class Player {
  model: SleighModel;
  d = 0;
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  pushX = 0;
  pushY = 0;
  box = { x: 18, yMin: -16, yMax: 12 };

  speed = 55;
  speedMul = 1;
  stardust = 100;
  boosting = false;
  braking = false;

  hp = 100;
  maxHp = 100;
  bombs = 3;
  maxBombs = 9;
  gunLevel = 0;
  invuln = 0;
  alive = true;

  rollT = 0;
  rollDir = 1;
  rollCooldown = 0;

  aimYaw = 0;
  aimPitch = 0;
  bank = 0;
  /** Sideways drift applied by blizzard gusts, in units/sec. */
  wind = 0;
  /** Slowed / tugged by Krampus's chain. */
  chained = 0;
  /** Number of grabber drones hanging on. */
  grabbers = 0;

  readonly pos = new THREE.Vector3();
  readonly frame = makeFrame();
  readonly aimDir = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  private prevPos = new THREE.Vector3();
  private q = new THREE.Quaternion();
  private qLocal = new THREE.Quaternion();
  private qAim = new THREE.Quaternion();
  private euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private t = 0;
  godMode = false;

  constructor() {
    this.model = buildSleigh();
  }

  get rolling() {
    return this.rollT > 0;
  }

  reset(d: number) {
    this.d = d;
    this.x = this.y = this.vx = this.vy = this.pushX = this.pushY = 0;
    this.speedMul = 1;
    this.stardust = 100;
    this.invuln = 2;
    this.rollT = 0;
    this.alive = true;
    this.wind = 0;
    this.chained = 0;
    this.grabbers = 0;
    this.model.root.visible = true;
  }

  update(dt: number, input: Input, w: World) {
    this.t += dt;
    if (!this.alive) return;

    // --- steering ---
    const slow = this.chained > 0 ? 0.45 : 1;
    const tx = input.steerX * LATERAL_SPEED * slow;
    const ty = input.steerY * LATERAL_SPEED * 0.85 * slow;
    this.vx += (tx - this.vx) * damp(7, dt);
    this.vy += (ty - this.vy) * damp(7, dt);
    this.pushX *= 1 - damp(4, dt);
    this.pushY *= 1 - damp(4, dt);
    this.x += (this.vx + this.pushX + this.wind) * dt;
    this.y += (this.vy + this.pushY) * dt;
    const bx = this.box.x;
    if (this.x < -bx || this.x > bx) {
      this.x = clamp(this.x, -bx, bx);
      this.pushX = 0;
    }
    if (this.y < this.box.yMin || this.y > this.box.yMax) {
      this.y = clamp(this.y, this.box.yMin, this.box.yMax);
      this.pushY = 0;
    }

    // --- roll ---
    this.rollCooldown -= dt;
    if ((input.rollLeft || input.rollRight) && this.rollT <= 0 && this.rollCooldown <= 0) {
      this.rollDir = input.rollLeft ? -1 : 1;
      this.rollT = ROLL_TIME;
      this.pushX += this.rollDir * 22;
      w.sfx.play('roll');
      if (this.grabbers > 0) w.shakeOffGrabbers();
    }
    if (this.rollT > 0) {
      this.rollT -= dt;
      if (this.rollT <= 0) this.rollCooldown = 0.2;
    }

    // --- boost / brake ---
    const wantBoost = input.boost && this.stardust > 1;
    const wantBrake = !wantBoost && input.brake && this.stardust > 1;
    if (wantBoost && !this.boosting) w.sfx.play('boost');
    this.boosting = wantBoost;
    this.braking = wantBrake;
    if (wantBoost || wantBrake) this.stardust = Math.max(0, this.stardust - 38 * dt);
    else this.stardust = Math.min(100, this.stardust + 16 * dt);
    const targetMul = (wantBoost ? 1.75 : wantBrake ? 0.5 : 1) * (this.chained > 0 ? 0.6 : 1);
    this.speedMul += (targetMul - this.speedMul) * damp(4, dt);
    this.chained = Math.max(0, this.chained - dt);

    this.d += this.speed * this.speedMul * dt;
    this.invuln = Math.max(0, this.invuln - dt);

    // --- aim follows the stick (so you can aim down at the ground even at the edge of the box) ---
    this.aimYaw += (-input.steerX * 0.26 - this.aimYaw) * damp(8, dt);
    this.aimPitch += (input.steerY * 0.42 - this.aimPitch) * damp(8, dt);
    this.bank += (-this.vx / LATERAL_SPEED * 0.75 - this.bank) * damp(8, dt);

    this.updateTransform(w, dt);
  }

  updateTransform(w: World, dt = 0) {
    w.rail.sample(this.d, this.frame);
    this.prevPos.copy(this.pos);
    this.pos
      .copy(this.frame.pos)
      .addScaledVector(this.frame.right, this.x)
      .addScaledVector(this.frame.up, this.y);
    if (dt > 0) this.velocity.subVectors(this.pos, this.prevPos).divideScalar(dt);

    const root = this.model.root;
    root.position.copy(this.pos);
    quatFromFrame(this.frame, this.q);
    root.quaternion.copy(this.q);

    const rollAngle = this.rollT > 0 ? (1 - this.rollT / ROLL_TIME) * Math.PI * 2 * -this.rollDir : 0;
    this.euler.set(this.aimPitch * 0.7, this.aimYaw * 0.8, this.bank + rollAngle);
    this.qLocal.setFromEuler(this.euler);
    this.model.body.quaternion.copy(this.qLocal);
    // gentle bob
    this.model.body.position.y = Math.sin(this.t * 2.2) * 0.15;
    this.model.animate(this.t, this.speedMul);

    // blink while invulnerable
    root.visible = this.invuln <= 0 || Math.floor(this.t * 20) % 2 === 0 || this.rolling;

    // aim direction in world space: local aim rotation, then the rail frame
    this.euler.set(this.aimPitch, this.aimYaw, 0);
    this.qAim.setFromEuler(this.euler);
    this.aimDir.set(0, 0, -1).applyQuaternion(this.qAim).applyQuaternion(this.q);
  }

  /** Returns true if damage was applied. */
  damage(amount: number, w: World): boolean {
    if (!this.alive || this.invuln > 0 || this.godMode) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invuln = 1.0;
    w.fx.shake(0.6);
    w.sfx.play('hurt');
    w.hud.damageFlash();
    if (this.hp <= 0) this.alive = false;
    return true;
  }

  heal(n: number) {
    this.hp = Math.min(this.maxHp, this.hp + n);
  }
}
