import * as THREE from 'three';
import { Entity, type DamageSource } from '../Entity';
import type { World } from '../../core/World';
import type { OBB } from '../../core/Collision';

/** Solid scenery you have to fly around. Bolts stop on it; only `destructible` ones break. */
export class Obstacle extends Entity {
  destructible = false;
  /** Optional per-frame hook so obstacles can animate without subclassing. */
  tick?: (o: Obstacle, dt: number, w: World) => void;

  constructor(obj: THREE.Object3D) {
    super(obj);
    this.team = 'obstacle';
    this.solid = true;
    this.dieOnContact = false;
    this.contactDamage = 15;
    this.score = 0;
    this.radius = 0;
    this.facing = 'none';
    this.behind = 80;
  }

  hit(dmg: number, w: World, src: DamageSource) {
    if (!this.destructible) {
      w.fx.sparks(this.pos, 0xe0f0ff, 3, 6, 0.4);
      return;
    }
    super.hit(dmg, w, src);
  }

  update(dt: number, w: World) {
    this.tick?.(this, dt, w);
    super.update(dt, w);
  }

  /** Place the model on the ground at rail distance d / lateral x, aligned with the rail. */
  placeOnGround(w: World, d: number, x: number, yOffset = 0) {
    w.groundPoint(d, x, this.pos);
    this.pos.y += yOffset;
    this.anchorD = d;
    this.obj.position.copy(this.pos);
    this.obj.rotation.y = w.rail.yawAt(d);
    return this;
  }

  /** Add a box collider given in the obstacle's local (rail-aligned) space. */
  addBox(local: THREE.Vector3, hx: number, hy: number, hz: number, extraYaw = 0): OBB {
    const yaw = this.obj.rotation.y + extraYaw;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const box: OBB = {
      cx: this.pos.x + local.x * c + local.z * s,
      cy: this.pos.y + local.y,
      cz: this.pos.z - local.x * s + local.z * c,
      hx,
      hy,
      hz,
      yaw,
    };
    this.boxes.push(box);
    return box;
  }
}

/** Decoration-only entity that is streamed like the others (cleaned up when passed). */
export class Prop extends Entity {
  tick?: (p: Prop, dt: number, w: World) => void;
  constructor(obj: THREE.Object3D) {
    super(obj);
    this.team = 'neutral';
    this.solid = false;
    this.shootable = false;
    this.radius = 0;
    this.score = 0;
    this.facing = 'none';
    this.behind = 80;
  }
  update(dt: number, w: World) {
    this.tick?.(this, dt, w);
    super.update(dt, w);
  }
}
