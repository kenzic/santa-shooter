import * as THREE from 'three';
import type { OBB } from '../core/Collision';
import { setFlash } from '../models/kit';
import type { World, LockTarget } from '../core/World';

export type Team = 'enemy' | 'obstacle' | 'pickup' | 'civilian' | 'neutral';
export type DamageSource = 'bolt' | 'star' | 'bomb' | 'reflect';
export type Facing = 'player' | 'playerYaw' | 'rail' | 'none';

let nextId = 1;

/**
 * Base for everything that lives in the mission: enemies, obstacles, pickups, civilians.
 * Entities are either world-fixed (turrets, ships, buildings) or rail-locked: their position is
 * expressed relative to the player's rail distance so scripted flight patterns survive rail curves.
 */
export class Entity {
  readonly id = nextId++;
  obj: THREE.Object3D;
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  radius = 2;
  hp = 1;
  maxHp = 1;
  alive = true;
  team: Team = 'enemy';
  score = 100;
  /** Only presents (and reflected shots) can damage it. */
  bombOnly = false;
  /** Bolts / presents collide with it at all. */
  shootable = true;
  /** Hurts the player on contact. */
  solid = true;
  contactDamage = 15;
  /** Destroy self on contact with the player (small enemies) vs. bounce the player (obstacles). */
  dieOnContact = true;
  /** Extra box colliders in world space for obstacles. */
  boxes: OBB[] = [];
  /** Ground units sit on the terrain and are good present targets. */
  ground = false;
  /** Counts towards a level's secondary objective when destroyed. */
  tag = '';
  facing: Facing = 'player';

  railLocked = false;
  /** Rail-local coords; when railLocked, `d` is relative to the player's rail distance. */
  local = { d: 0, x: 0, y: 0 };
  /** Rail distance of a world-fixed entity, used for despawning behind the player. */
  anchorD = 0;
  /** Age in seconds. */
  t = 0;
  /** Despawn when this far behind the player (rail units). */
  behind = 40;
  private flashT = 0;
  private pulse = 0;
  explodeScale = 1;
  deathColor = 0xffaa33;

  private _lock?: LockTarget;

  constructor(obj: THREE.Object3D) {
    this.obj = obj;
  }

  /** Stable lock-on handle for the Star Topper. */
  get lockRef(): LockTarget {
    return (this._lock ??= { pos: this.pos, alive: () => this.alive && this.shootable });
  }

  /** Called once when added to the world. */
  onSpawn(_w: World): void {}

  /** Per-frame behaviour. Subclasses usually call super.update() last to apply transform. */
  update(dt: number, w: World): void {
    this.t += dt;
    if (this.railLocked) {
      w.rail.toWorld(w.player.d + this.local.d, this.local.x, this.local.y, this.pos);
    } else {
      this.pos.addScaledVector(this.vel, dt);
    }
    this.obj.position.copy(this.pos);
    this.face(w);
    if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0) setFlash(this.obj, false);
    }
    if (this.pulse > 0) {
      this.pulse = Math.max(0, this.pulse - dt * 6);
      this.obj.scale.setScalar(1 + this.pulse * 0.18);
    }
  }

  protected face(w: World) {
    const p = w.player.pos;
    switch (this.facing) {
      case 'player':
        this.obj.lookAt(p);
        break;
      case 'playerYaw':
        this.obj.lookAt(p.x, this.pos.y, p.z);
        break;
      case 'rail': {
        // face back down the rail toward the player (model front is +Z)
        const f = w.player.frame.fwd;
        this.obj.lookAt(this.pos.x - f.x, this.pos.y - f.y, this.pos.z - f.z);
        break;
      }
      default:
        break;
    }
  }

  /** Has the player passed far enough that this can be removed? */
  isBehind(w: World): boolean {
    if (this.railLocked) return this.local.d < -this.behind;
    return this.anchorD < w.player.d - this.behind;
  }

  hit(dmg: number, w: World, src: DamageSource) {
    if (!this.alive) return;
    if (this.bombOnly && src !== 'bomb' && src !== 'reflect') {
      w.fx.sparks(this.pos, 0xaaaaaa, 3, 6, 0.4);
      w.sfx.play('ping');
      return;
    }
    this.hp -= dmg;
    this.flash();
    if (this.hp <= 0) {
      this.alive = false;
      this.die(w, src);
    } else {
      w.sfx.play('hit');
    }
  }

  flash() {
    this.flashT = 0.06;
    this.pulse = 1;
    setFlash(this.obj, true);
  }

  /** Destroyed by the player. Default: explode and score. */
  die(w: World, _src: DamageSource) {
    w.fx.explosion(this.pos, this.explodeScale);
    w.fx.shake(0.25 * this.explodeScale);
    w.sfx.play(this.explodeScale > 1.5 ? 'bigBoom' : 'boom');
    w.onKill(this);
  }

  /** Player flew into this. Return true if the player should take contact damage. */
  touchPlayer(w: World): boolean {
    if (this.dieOnContact) {
      this.alive = false;
      w.fx.explosion(this.pos, this.explodeScale);
      w.sfx.play('boom');
    }
    return true;
  }

  /** Removed from the scene (passed, died, or mission ended). */
  dispose(): void {}
}
