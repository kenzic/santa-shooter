import * as THREE from 'three';
import { BossCore, type PartSpec } from './BossCore';
import { segmentSphere, segmentSphereT, sphereSphere } from '../core/Collision';
import { setFlash } from '../models/kit';
import type { World, LockTarget } from '../core/World';
import type { DamageSource } from '../entities/Entity';
import type { PredictTarget } from '../weapons/trajectory';
import { PLAYER_RADIUS } from '../player/Player';

export interface BossPart {
  id: string;
  /** Object whose world position is the weak point centre. */
  obj: THREE.Object3D;
  radius: number;
  bombOnly: boolean;
  /** Extra gating, e.g. "jaw is open". */
  open: () => boolean;
  pos: THREE.Vector3;
  lock: LockTarget;
  /** Hidden when the part is destroyed (defaults to obj). */
  hide?: THREE.Object3D | null;
  /** Object flashed on hit (defaults to obj). */
  flashObj?: THREE.Object3D;
  flashT: number;
}

export interface ArmorSphere {
  obj: THREE.Object3D;
  radius: number;
  pos: THREE.Vector3;
  /** if false, bolts pass through (e.g. tentacle that is under water) */
  enabled: () => boolean;
}

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

/**
 * Base class for the three bosses. Bosses are rail-locked by default: they hold a position
 * `local.d` ahead of the sleigh while the rail keeps moving, so the fight never "ends" by flying past.
 */
export abstract class Boss {
  readonly root = new THREE.Group();
  readonly core: BossCore;
  readonly parts: BossPart[] = [];
  readonly armor: ArmorSphere[] = [];
  local = { d: 90, x: 0, y: 0 };
  /** Where reflected shots and the camera aim. */
  readonly focus = new THREE.Vector3();
  t = 0;
  state: 'intro' | 'fight' | 'dying' | 'done' = 'intro';
  dyingT = 0;
  railLocked = true;
  contactDamage = 20;
  /** Face back down the rail toward the player. */
  faceRail = true;
  private bounces = 0;
  private hintCooldown = 0;

  constructor(readonly name: string, specs: PartSpec[]) {
    this.core = new BossCore(specs);
  }

  protected addPart(
    id: string, obj: THREE.Object3D, radius: number, bombOnly = false,
    open: () => boolean = () => true, hide: THREE.Object3D | null | undefined = undefined,
  ): BossPart {
    const pos = new THREE.Vector3();
    const p: BossPart = {
      id, obj, radius, bombOnly, open, pos, hide: hide === undefined ? obj : hide, flashT: 0,
      lock: { pos, alive: () => this.core.active(id) && open() && this.state === 'fight' },
    };
    this.parts.push(p);
    return p;
  }

  protected addArmor(obj: THREE.Object3D, radius: number, enabled: () => boolean = () => true) {
    this.armor.push({ obj, radius, pos: new THREE.Vector3(), enabled });
  }

  /** Subclass behaviour: movement, attacks, animation. */
  protected abstract behave(dt: number, w: World): void;
  /** A phase was cleared; `phase` is the new current phase. */
  protected onPhase(_phase: number, _w: World): void {}
  onDeflect(_tag: string, _w: World): void {}

  update(dt: number, w: World) {
    this.t += dt;
    this.hintCooldown = Math.max(0, this.hintCooldown - dt);
    if (this.railLocked) {
      w.rail.toWorld(w.player.d + this.local.d, this.local.x, this.local.y, this.root.position);
      if (this.faceRail) {
        const f = w.player.frame.fwd;
        this.root.up.copy(w.player.frame.up);
        this.root.lookAt(tmp.copy(this.root.position).sub(f));
      }
    }
    if (this.state === 'dying') this.updateDying(dt, w);
    else this.behave(dt, w);
    this.root.updateMatrixWorld(true);
    for (const p of this.parts) {
      p.obj.getWorldPosition(p.pos);
      if (p.flashT > 0) {
        p.flashT -= dt;
        if (p.flashT <= 0) setFlash(p.flashObj ?? p.obj, false);
      }
    }
    for (const a of this.armor) a.obj.getWorldPosition(a.pos);
    if (this.focus.lengthSq() === 0 || this.state !== 'dying') this.focus.copy(this.root.position);
  }

  isVulnerable(p: BossPart, src: DamageSource): boolean {
    return (
      this.state === 'fight' && this.core.active(p.id) && p.open() &&
      (!p.bombOnly || src === 'bomb' || src === 'reflect')
    );
  }

  /** Override to customise damage (e.g. chip damage while not stunned). */
  protected damageFor(p: BossPart, dmg: number, src: DamageSource): number {
    return this.isVulnerable(p, src) ? dmg : 0;
  }

  /**
   * How far along a->b (0..1) a projectile of radius r first touches any weak point or armour, or
   * null. The world uses it to decide whether the boss or something in front of it takes the shot.
   */
  projectileContact(a: THREE.Vector3, b: THREE.Vector3, r: number): number | null {
    if (this.state === 'done') return null;
    let best: number | null = null;
    for (const p of this.parts) {
      if (!this.core.active(p.id)) continue;
      const t = segmentSphereT(a, b, p.pos, p.radius + r);
      if (t !== null && (best === null || t < best)) best = t;
    }
    for (const ar of this.armor) {
      if (!ar.enabled()) continue;
      const t = segmentSphereT(a, b, ar.pos, ar.radius + r);
      if (t !== null && (best === null || t < best)) best = t;
    }
    return best;
  }

  /**
   * Bolt / star / reflected shot. Returns true if the projectile was stopped. Weak points are
   * checked before armour on purpose: the armour spheres enclose them (the Nutcracker's core sits
   * inside its torso armour), so a shot that reaches a weak point counts even if it grazed armour.
   */
  projectileHit(a: THREE.Vector3, b: THREE.Vector3, r: number, dmg: number, src: DamageSource, w: World, tag = ''): boolean {
    if (this.state === 'done') return false;
    for (const p of this.parts) {
      if (!this.core.active(p.id)) continue;
      if (!segmentSphere(a, b, p.pos, p.radius + r)) continue;
      const amount = this.state === 'dying' ? 0 : this.damageFor(p, dmg, src);
      if (amount > 0) this.applyDamage(p, amount, w);
      else this.ping(b, src, w);
      if (src === 'reflect') this.onDeflectHit(tag, w);
      return true;
    }
    for (const ar of this.armor) {
      if (!ar.enabled()) continue;
      if (segmentSphere(a, b, ar.pos, ar.radius + r)) {
        this.ping(b, src, w);
        if (src === 'reflect') this.onDeflectHit(tag, w);
        return true;
      }
    }
    return false;
  }

  /** Only presents can hurt the boss right now: every standing weak point is bomb-only. */
  presentPhase(): boolean {
    let any = false;
    for (const p of this.parts) {
      if (!this.core.active(p.id)) continue;
      if (!p.bombOnly) return false;
      any = true;
    }
    return any;
  }

  /** Reminder for a presents-only phase. `key` says how to throw on the player's device, e.g. "press K". */
  protected presentHint(key: string): string {
    return `Shots just bounce off! Only presents can hurt it now, so ${key} to throw one.`;
  }

  /** Continuous beam (Rudolph's nose laser): damages every exposed weak point it crosses. */
  beamHit(a: THREE.Vector3, b: THREE.Vector3, r: number, dmg: number, w: World): THREE.Vector3[] {
    const hits: THREE.Vector3[] = [];
    if (this.state !== 'fight') return hits;
    for (const p of this.parts) {
      if (!this.core.active(p.id) || p.bombOnly) continue;
      if (!segmentSphere(a, b, p.pos, p.radius + r)) continue;
      const amount = this.damageFor(p, dmg, 'bolt');
      if (amount > 0) this.applyDamage(p, amount, w);
      hits.push(p.pos);
      if (this.state !== 'fight') break;
    }
    return hits;
  }

  /** A reflected shot struck the boss body. */
  protected onDeflectHit(_tag: string, _w: World) {}

  /** Present explosion. */
  areaDamage(c: THREE.Vector3, radius: number, dmg: number, src: DamageSource, w: World) {
    if (this.state !== 'fight') return;
    for (const p of this.parts) {
      if (!this.core.active(p.id)) continue;
      if (!sphereSphere(c, radius, p.pos, p.radius)) continue;
      const amount = this.damageFor(p, dmg, src);
      if (amount > 0) this.applyDamage(p, amount, w);
    }
  }

  /** Does a present touch the boss (so it should explode)? */
  contact(pos: THREE.Vector3, r: number): boolean {
    if (this.state === 'done') return false;
    for (const p of this.parts) if (this.core.active(p.id) && sphereSphere(pos, r, p.pos, p.radius)) return true;
    for (const a of this.armor) if (a.enabled() && sphereSphere(pos, r, a.pos, a.radius)) return true;
    return false;
  }

  private ping(at: THREE.Vector3, src: DamageSource, w: World) {
    w.fx.sparks(at, 0xcccccc, 4, 8, 0.4);
    w.sfx.play('ping');
    if (src === 'bolt' || src === 'star') this.bounced(w);
  }

  /**
   * The player's shot bounced off. The phase-start radio line is easy to miss mid-fight, so a player
   * who keeps shooting through a presents-only phase gets told again how to hurt the boss.
   */
  private bounced(w: World) {
    if (this.state !== 'fight' || !this.presentPhase() || this.hintCooldown > 0) return;
    if (++this.bounces < 6) return;
    this.bounces = 0;
    this.hintCooldown = 12;
    w.radio.say('tinsel', this.presentHint(w.input.lastDevice === 'touch' ? 'tap 🎁' : 'press K'), 4);
    w.hud.flashBombs();
  }

  protected applyDamage(p: BossPart, amount: number, w: World) {
    const res = this.core.damage(p.id, amount);
    if (res.applied <= 0) return;
    p.flashT = 0.06;
    setFlash(p.flashObj ?? p.obj, true);
    w.sfx.play('hit');
    w.fx.sparks(p.pos, 0xffd27a, 6, 12, 0.6);
    w.addScore(Math.round(res.applied * 10));
    if (res.destroyed) this.onPartDestroyed(p, w);
    if (res.defeated) this.startDying(w);
    else if (res.phaseCleared) {
      // the new phase announces itself, so hold any reminder back for a while
      this.bounces = 0;
      this.hintCooldown = 8;
      this.onPhase(this.core.phase, w);
    }
  }

  protected onPartDestroyed(p: BossPart, w: World) {
    setFlash(p.flashObj ?? p.obj, false);
    p.flashT = 0;
    if (p.hide) p.hide.visible = false;
    w.fx.explosion(p.pos, 2.5);
    w.fx.confetti(p.pos, 40, 20);
    w.fx.shake(0.8);
    w.fx.hitStop = 0.06;
    w.sfx.play('bigBoom');
    w.addScore(1000, p.pos);
  }

  protected startDying(w: World) {
    this.state = 'dying';
    this.dyingT = 0;
    w.bullets.clear();
    w.sfx.play('roar');
  }

  /** Chain of explosions, then hand back to the world. */
  protected updateDying(dt: number, w: World) {
    this.dyingT += dt;
    this.root.rotation.z += Math.sin(this.dyingT * 30) * 0.004;
    if (Math.random() < dt * 14) {
      const box = new THREE.Box3().setFromObject(this.root);
      tmp2.set(
        THREE.MathUtils.lerp(box.min.x, box.max.x, Math.random()),
        THREE.MathUtils.lerp(box.min.y, box.max.y, Math.random()),
        THREE.MathUtils.lerp(box.min.z, box.max.z, Math.random()),
      );
      w.fx.explosion(tmp2, 2 + Math.random() * 2);
      w.fx.shake(0.6);
      w.sfx.play('boom');
    }
    if (this.dyingT > 2.6 && this.state === 'dying') {
      this.state = 'done';
      w.fx.explosion(this.root.position, 6);
      w.fx.confetti(this.root.position, 160, 40);
      w.fx.ring(this.root.position, 60, 0.8, w.player.frame.fwd);
      w.fx.shake(2);
      w.sfx.play('bigBoom');
      this.root.visible = false;
      w.onBossDefeated();
    }
  }

  /** Player collides with the boss body or a weak point. */
  touchPlayer(w: World) {
    if (this.state !== 'fight') return;
    const pl = w.player;
    const spheres: { pos: THREE.Vector3; radius: number }[] = [];
    for (const a of this.armor) if (a.enabled()) spheres.push(a);
    for (const p of this.parts) if (this.core.active(p.id)) spheres.push(p);
    for (const s of spheres) {
      if (sphereSphere(pl.pos, PLAYER_RADIUS, s.pos, s.radius)) {
        if (pl.damage(this.contactDamage, w)) {
          tmp.subVectors(pl.pos, s.pos).normalize();
          pl.pushX += tmp.dot(pl.frame.right) * 40;
          pl.pushY += tmp.dot(pl.frame.up) * 40;
        }
        return;
      }
    }
  }

  lockTargets(out: LockTarget[]) {
    if (this.state !== 'fight') return;
    for (const p of this.parts) if (!p.bombOnly && p.lock.alive()) out.push(p.lock);
  }

  bombTargets(out: PredictTarget[], w: World) {
    if (this.state !== 'fight') return;
    const v = tmp.copy(w.player.frame.fwd).multiplyScalar(this.railLocked ? w.player.speed * w.player.speedMul : 0);
    for (const p of this.parts) {
      if (!this.isVulnerable(p, 'bomb')) continue;
      out.push({ x: p.pos.x, y: p.pos.y, z: p.pos.z, r: p.radius + 1.5, vx: v.x, vy: v.y, vz: v.z });
    }
  }

  /** Nearest bomb-vulnerable weak point within `range` of pos (for present steering). */
  bombAssist(pos: THREE.Vector3, range: number): THREE.Vector3 | null {
    if (this.state !== 'fight') return null;
    let best: THREE.Vector3 | null = null;
    let bd = range * range;
    for (const p of this.parts) {
      if (!p.bombOnly || !this.isVulnerable(p, 'bomb')) continue;
      // presents home in generously on open weak points (radius scales the catch zone)
      const d2 = pos.distanceToSquared(p.pos);
      const catchR = range + p.radius * 2.5;
      if (d2 < catchR * catchR && d2 < bd + catchR * catchR) {
        bd = d2;
        best = p.pos;
      }
    }
    return best;
  }

  dispose() {}
}
