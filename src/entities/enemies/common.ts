import * as THREE from 'three';
import { Entity } from '../Entity';
import { patterns, params, type PatternParams } from '../patterns';
import type { World } from '../../core/World';
import type { SpawnEvent, Spawner } from '../../levels/LevelDef';
import type { BulletKind } from '../../weapons/EnemyBullets';
import { G, baked, glow, mat, part } from '../../models/kit';

// ------------------------------------------------------------------ base classes

export interface FireSpec {
  kind: BulletKind;
  every: number;
  speed: number;
  damage?: number;
  spread?: number;
  gravity?: number;
  burst?: number;
  /** only fire while this far ahead of the player */
  minD?: number;
  maxD?: number;
  effect?: 'none' | 'ink' | 'chain';
  /** fire offset from entity origin (local, model space) */
  muzzleY?: number;
}

export interface AirOpts {
  pattern: keyof typeof patterns;
  p: PatternParams;
  hp?: number;
  radius?: number;
  score?: number;
  fire?: FireSpec;
  anim?: (obj: THREE.Object3D, t: number) => void;
  tag?: string;
  contactDamage?: number;
}

/** Rail-locked flier driven by a pattern, with optional aimed fire. */
export class AirEnemy extends Entity {
  private fireT: number;
  constructor(obj: THREE.Object3D, public o: AirOpts) {
    super(obj);
    this.railLocked = true;
    this.hp = this.maxHp = o.hp ?? 1;
    this.radius = o.radius ?? 1.8;
    this.score = o.score ?? 100;
    this.tag = o.tag ?? '';
    this.contactDamage = o.contactDamage ?? 15;
    this.fireT = (o.fire?.every ?? 1) * (0.4 + Math.random());
    this.local.x = o.p.x0;
    this.local.y = o.p.y0;
  }

  update(dt: number, w: World) {
    patterns[this.o.pattern](this, dt, w, this.o.p);
    const f = this.o.fire;
    if (f && w.player.alive && this.local.d > (f.minD ?? 45) && this.local.d < (f.maxD ?? 260)) {
      this.fireT -= dt;
      if (this.fireT <= 0) {
        this.fireT = f.every * (0.8 + Math.random() * 0.4);
        const muzzle = this.pos.clone();
        muzzle.y += f.muzzleY ?? 0;
        for (let i = 0; i < (f.burst ?? 1); i++) {
          w.bullets.aimAt(w, f.kind, muzzle, f.speed, {
            damage: f.damage ?? 8, gravity: f.gravity, owner: this, effect: f.effect,
          }, f.spread ?? 0.05 * i);
        }
      }
    }
    this.o.anim?.(this.obj, this.t);
    super.update(dt, w);
  }
}

export interface GroundOpts {
  hp?: number;
  radius?: number;
  score?: number;
  fire?: FireSpec;
  bombOnly?: boolean;
  tag?: string;
  facing?: 'playerYaw' | 'none';
  /** solid box collider half-extents (for towers etc.), centred at pos + (0, hy, 0) */
  box?: { hx: number; hy: number; hz: number };
  hitOffsetY?: number;
}

/** World-fixed unit on the ground (turrets, catapults, ships). Great present targets. */
export class GroundEnemy extends Entity {
  private fireT: number;
  /** Where the hit sphere sits relative to the base (so the sphere covers the model body). */
  base = new THREE.Vector3();
  hitOffsetY: number;
  constructor(obj: THREE.Object3D, public o: GroundOpts) {
    super(obj);
    this.ground = true;
    this.hp = this.maxHp = o.hp ?? 3;
    this.radius = o.radius ?? 3;
    this.score = o.score ?? 200;
    this.bombOnly = !!o.bombOnly;
    this.tag = o.tag ?? '';
    this.facing = o.facing ?? 'playerYaw';
    this.fireT = (o.fire?.every ?? 1) * Math.random();
    this.solid = true;
    this.dieOnContact = false;
    this.hitOffsetY = o.hitOffsetY ?? this.radius * 0.8;
    this.explodeScale = 1.5;
  }

  /** Place at a ground point (call before spawn). */
  place(d: number, x: number, w: World, yOffset = 0) {
    w.groundPoint(d, x, this.base);
    this.base.y += yOffset;
    this.anchorD = d;
    this.pos.copy(this.base);
    this.pos.y += this.hitOffsetY;
    if (this.o.box) {
      const b = this.o.box;
      this.boxes = [{ cx: this.base.x, cy: this.base.y + b.hy, cz: this.base.z, hx: b.hx, hy: b.hy, hz: b.hz, yaw: 0 }];
    }
    return this;
  }

  update(dt: number, w: World) {
    this.t += dt;
    const f = this.o.fire;
    const ahead = this.anchorD - w.player.d;
    if (f && w.player.alive && ahead > (f.minD ?? 35) && ahead < (f.maxD ?? 260)) {
      this.fireT -= dt;
      if (this.fireT <= 0) {
        this.fireT = f.every * (0.8 + Math.random() * 0.4);
        const muzzle = this.base.clone();
        muzzle.y += f.muzzleY ?? this.hitOffsetY * 1.6;
        for (let i = 0; i < (f.burst ?? 1); i++) {
          w.bullets.aimAt(w, f.kind, muzzle, f.speed, {
            damage: f.damage ?? 8, gravity: f.gravity, owner: this, effect: f.effect,
          }, (f.spread ?? 0) + 0.06 * i);
        }
        this.onFire(w);
      }
    }
    // base class handles hit flash / pulse; dt=0 so it doesn't move us
    const facing = this.facing;
    this.facing = 'none';
    super.update(0, w);
    this.facing = facing;
    this.obj.position.copy(this.base);
    if (facing === 'playerYaw') {
      const p = w.player.pos;
      this.obj.lookAt(p.x, this.base.y, p.z);
    }
    this.animate(dt, w);
  }

  protected onFire(_w: World) {}
  protected animate(_dt: number, _w: World) {}
}

// ------------------------------------------------------------------ pickups

export type PickupKind = 'cocoa' | 'sack' | 'bell' | 'ring';

function pickupModel(kind: PickupKind): THREE.Object3D {
  const g = new THREE.Group();
  switch (kind) {
    case 'cocoa':
      g.add(part(G.cyl(0.9, 0.8, 1.6, 10), mat(0xffffff)));
      g.add(part(G.cyl(0.8, 0.8, 0.05, 10), mat(0x6b3a1e), 0, 0.78, 0));
      g.add(part(G.torus(0.45, 0.14, 5, 10), mat(0xffffff), 0.95, 0, 0, 0, 0, 0));
      g.add(part(G.sphere(0.35, 6, 4), mat(0xffffff), 0.2, 1.0, 0.1)); // marshmallow
      g.add(part(G.box(2.2, 0.25, 0.1), mat(0xd4102a), 0, 0, 0.88));
      break;
    case 'sack':
      g.add(part(G.sphere(1.3, 8, 6), mat(0x8b5a2b), 0, 0, 0, 0, 0, 0, 1, 1.15, 1));
      g.add(part(G.cyl(0.4, 0.55, 0.5, 8), mat(0x8b5a2b), 0, 1.3, 0));
      g.add(part(G.torus(0.42, 0.1, 4, 10), mat(0xf5d020), 0, 1.15, 0, Math.PI / 2, 0, 0));
      g.add(part(G.box(0.8, 0.8, 0.8), mat(0xd4102a), 0, 1.8, 0, 0.3, 0.5, 0));
      break;
    case 'bell':
      g.add(part(G.cyl(0.5, 1.3, 1.6, 10, true), mat(0xf5c518, { emissive: 0x8a6000, side: THREE.DoubleSide })));
      g.add(part(G.sphere(0.52, 8, 6), mat(0xf5c518, { emissive: 0x8a6000 }), 0, 0.8, 0));
      g.add(part(G.sphere(0.3, 6, 4), mat(0xb08000), 0, -0.85, 0));
      g.add(part(G.torus(0.3, 0.08, 4, 8), mat(0xd4102a), 0, 1.45, 0));
      break;
    case 'ring':
      g.add(part(G.torus(4.2, 0.35, 6, 28), glow(0xdfe8ff, 1.6)));
      g.add(part(G.torus(3.6, 0.12, 4, 28), glow(0xfff2b0, 1.8)));
      break;
  }
  if (kind !== 'ring') {
    const halo = part(G.sphere(2.2, 10, 8), mat(0xfff2b0, { unlit: true, additive: true, opacity: 0.18, transparent: true }));
    halo.userData.noFlash = true;
    g.add(halo);
  }
  return g;
}

export class Pickup extends Entity {
  constructor(public kind: PickupKind) {
    super(pickupModel(kind));
    this.team = 'pickup';
    this.solid = false;
    this.shootable = false;
    this.radius = kind === 'ring' ? 4.2 : 2.6;
    this.score = 0;
    this.facing = kind === 'ring' ? 'rail' : 'none';
  }

  update(dt: number, w: World) {
    if (this.kind !== 'ring') this.obj.rotation.y += dt * 2.5;
    super.update(dt, w);
    this.obj.position.y += Math.sin(this.t * 3) * 0.4;
  }

  collect(w: World) {
    this.alive = false;
    const pl = w.player;
    switch (this.kind) {
      case 'cocoa':
        pl.heal(35);
        w.hud.toast('Hot cocoa! Cheer restored');
        break;
      case 'sack':
        pl.bombs = Math.min(pl.maxBombs, pl.bombs + 3);
        w.hud.toast('+3 presents');
        break;
      case 'bell':
        if (pl.gunLevel < 2) {
          pl.gunLevel++;
          w.hud.toast(pl.gunLevel === 1 ? 'Twin Blasters!' : 'Tinsel Spread!');
          if (pl.gunLevel === 2) w.radio.say('tinsel', 'Tinsel Spread online! Three streams of peppermint!', 2.6);
        } else {
          w.addScore(500, this.pos);
          w.hud.toast('Blasters maxed: +500');
        }
        break;
      case 'ring':
        pl.stardust = 100;
        pl.heal(8);
        w.addScore(200, this.pos);
        break;
    }
    w.sfx.play(this.kind === 'ring' ? 'bell' : 'pickup');
    w.fx.sparks(this.pos, 0xfff2b0, 18, 14, 0.7);
  }
}

// ------------------------------------------------------------------ Krampus Imp & Coal Crow

function impModel(): THREE.Object3D {
  const g = new THREE.Group();
  g.add(
    baked('imp', () => {
      const b = new THREE.Group();
      b.add(part(G.sphere(0.9, 8, 6), mat(0x8a1020), 0, 0, 0, 0, 0, 0, 1, 1.1, 0.9));
      b.add(part(G.sphere(0.65, 8, 6), mat(0xa5182c), 0, 1.0, 0.1));
      b.add(part(G.cone(0.18, 0.7, 5), mat(0xf0e0c0), -0.35, 1.6, 0, 0, 0, 0.5));
      b.add(part(G.cone(0.18, 0.7, 5), mat(0xf0e0c0), 0.35, 1.6, 0, 0, 0, -0.5));
      b.add(part(G.cone(0.15, 0.9, 4), mat(0x5a0a14), 0, -0.4, -1.0, -1.2, 0, 0)); // tail
      b.add(part(G.box(0.5, 0.12, 0.2), mat(0xffffff), 0, 0.75, 0.6)); // grin
      return b;
    }),
  );
  g.add(part(G.sphere(0.14, 6, 4), glow(0xffe23a, 2.5), -0.22, 1.1, 0.62));
  g.add(part(G.sphere(0.14, 6, 4), glow(0xffe23a, 2.5), 0.22, 1.1, 0.62));
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.7, 0.4, -0.2);
    const wing = part(G.tri(), mat(0x3a0610, { side: THREE.DoubleSide }), 0, 0, 0, 0, 0, 0, 1.8, 1, 1.4);
    wing.scale.x *= s;
    wing.rotation.x = Math.PI / 2;
    pivot.add(wing);
    pivot.userData.side = s;
    g.add(pivot);
    (g.userData.wings ??= []).push(pivot);
  }
  return g;
}

const flap = (speed: number, amt: number) => (o: THREE.Object3D, t: number) => {
  for (const w of o.userData.wings ?? []) w.rotation.z = Math.sin(t * speed) * amt * w.userData.side;
};

function crowModel(): THREE.Object3D {
  const g = new THREE.Group();
  g.add(
    baked('crow', () => {
      const b = new THREE.Group();
      b.add(part(G.sphere(0.8, 8, 6), mat(0x15151c), 0, 0, 0, 0, 0, 0, 0.8, 0.7, 1.5));
      b.add(part(G.sphere(0.5, 8, 6), mat(0x1c1c26), 0, 0.3, 1.1));
      b.add(part(G.cone(0.2, 0.7, 4), mat(0xff9a1a), 0, 0.25, 1.75, Math.PI / 2, 0, 0));
      b.add(part(G.box(0.9, 0.1, 0.8), mat(0x15151c), 0, 0, -1.3, 0.2, 0, 0)); // tail
      b.add(part(G.box(0.5, 0.2, 0.06), mat(0x2a2a33), 0, 0.62, 1.2, 0, 0, 0)); // brow
      return b;
    }),
  );
  g.add(part(G.sphere(0.1, 5, 4), glow(0xff2020, 2.5), -0.22, 0.42, 1.48));
  g.add(part(G.sphere(0.1, 5, 4), glow(0xff2020, 2.5), 0.22, 0.42, 1.48));
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.55, 0.1, 0);
    pivot.add(part(G.box(2.4, 0.08, 1.0), mat(0x101018), s * 1.2, 0, 0));
    pivot.userData.side = s;
    g.add(pivot);
    (g.userData.wings ??= []).push(pivot);
  }
  return g;
}

export function makeImp(p: PatternParams, pattern: AirOpts['pattern'] = 'swirl', fires = true) {
  return new AirEnemy(impModel(), {
    pattern, p, hp: 1, radius: 1.7, score: 100,
    fire: fires ? { kind: 'ember', every: 2.6, speed: 75, damage: 7, minD: 60 } : undefined,
    anim: flap(18, 0.7),
  });
}

export function makeCrow(p: PatternParams) {
  return new AirEnemy(crowModel(), {
    pattern: 'dive', p, hp: 1, radius: 1.6, score: 120, contactDamage: 12,
    anim: flap(14, 0.55),
  });
}

// ------------------------------------------------------------------ spawn helpers

/** Place a world-fixed entity at a rail point ahead. */
export function placeAt(e: Entity, w: World, d: number, x: number, y: number) {
  w.rail.toWorld(d, x, y, e.pos);
  e.anchorD = d;
  return e;
}

export function spawnPickup(w: World, ev: SpawnEvent, kind: PickupKind) {
  const d = w.spawnD(ev, 300);
  w.spawn(placeAt(new Pickup(kind), w, d, ev.x ?? 0, ev.y ?? 0));
}

/** Common spawners every level can use. */
export const commonSpawners: Record<string, Spawner> = {
  cocoa: (w, ev) => spawnPickup(w, ev, 'cocoa'),
  sack: (w, ev) => spawnPickup(w, ev, 'sack'),
  bell: (w, ev) => spawnPickup(w, ev, 'bell'),
  ring: (w, ev) => spawnPickup(w, ev, 'ring'),
  /** a line of rings that snakes left/right */
  rings: (w, ev) => {
    const n = ev.n ?? 5;
    for (let i = 0; i < n; i++) {
      const d = w.spawnD(ev, 300) + i * 45;
      const x = (ev.x ?? 0) + Math.sin(i * 0.9) * 8;
      const y = (ev.y ?? 0) + Math.cos(i * 0.7) * 4;
      w.spawn(placeAt(new Pickup('ring'), w, d, x, y));
    }
  },
  imps: (w, ev) => {
    const n = ev.n ?? 5;
    for (let i = 0; i < n; i++) {
      const e = makeImp(
        params({ x0: (ev.x ?? 0) + (i - n / 2) * 3, y0: (ev.y ?? 0) + Math.sin(i) * 3, speed: 22, amp: 5 + (i % 3), freq: 1.8, phase: i * 0.8 }),
        'swirl',
        i % 2 === 0,
      );
      e.local.d = w.spawnD(ev, 260) - w.player.d + i * 8;
      w.spawn(e);
    }
  },
  /** imps that hover in front and shoot, then leave */
  impsHover: (w, ev) => {
    const n = ev.n ?? 4;
    for (let i = 0; i < n; i++) {
      const e = makeImp(params({ x0: (i - (n - 1) / 2) * 8, y0: (ev.y ?? 2) + (i % 2) * 4, speed: 20, amp: 4, freq: 1.2, hoverD: 75 + i * 6, hoverTime: 5 }), 'hover');
      e.local.d = 260 + i * 10;
      w.spawn(e);
    }
  },
  /** a V of coal crows diving at the sleigh */
  crows: (w, ev) => {
    const n = ev.n ?? 7;
    for (let i = 0; i < n; i++) {
      const k = i - (n - 1) / 2;
      const e = makeCrow(params({ x0: (ev.x ?? 0) + k * 4, y0: (ev.y ?? 6) + Math.abs(k) * 1.5, speed: 40 }));
      e.local.d = w.spawnD(ev, 280) - w.player.d + Math.abs(k) * 7;
      w.spawn(e);
    }
  },
};
