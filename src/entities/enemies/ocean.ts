import * as THREE from 'three';
import { AirEnemy, GroundEnemy, type GroundOpts, placeAt } from './common';
import { params } from '../patterns';
import { Entity, type DamageSource } from '../Entity';
import type { World } from '../../core/World';
import type { Spawner } from '../../levels/LevelDef';
import type { OBB } from '../../core/Collision';
import { bakedModel } from '../../models/kit';
import * as M from '../../models/ocean';
import { seaHeight } from '../../env/ocean';

const flap = (speed: number, amt: number) => (o: THREE.Object3D, t: number) => {
  for (const w of o.userData.wings ?? []) w.rotation.z = Math.sin(t * speed) * amt * w.userData.side;
};

// ------------------------------------------------------------------ sea units

/** A ground unit that floats on the waves: bobs, pitches and rolls with the sea. */
class SeaUnit extends GroundEnemy {
  draft = 0.6;
  rock = 1;
  private boxLocalY: number[] = [];
  protected sink = 0;

  constructor(obj: THREE.Object3D, o: GroundOpts) {
    super(obj, { facing: 'none', ...o });
  }

  onSpawn(w: World) {
    this.obj.rotation.y = w.rail.yawAt(this.anchorD);
    this.boxLocalY = this.boxes.map((b) => b.cy - this.base.y);
  }

  /** Add a collider in the unit's local (rail-aligned) frame. */
  addLocalBox(lx: number, ly: number, lz: number, hx: number, hy: number, hz: number, yaw: number): OBB {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const b: OBB = {
      cx: this.base.x + lx * c + lz * s,
      cy: this.base.y + ly,
      cz: this.base.z - lx * s + lz * c,
      hx, hy, hz, yaw,
    };
    this.boxes.push(b);
    return b;
  }

  update(dt: number, w: World) {
    const x = this.base.x;
    const z = this.base.z;
    this.base.y = seaHeight(x, z) - this.draft - this.sink;
    this.pos.y = this.base.y + this.hitOffsetY;
    for (let i = 0; i < this.boxes.length; i++) this.boxes[i].cy = this.base.y + (this.boxLocalY[i] ?? 0);
    super.update(dt, w);
    const sx = (seaHeight(x + 4, z) - seaHeight(x - 4, z)) / 8;
    const sz = (seaHeight(x, z + 4) - seaHeight(x, z - 4)) / 8;
    this.obj.rotation.x = -sz * 0.6 * this.rock;
    this.obj.rotation.z = sx * 0.6 * this.rock;
  }

  die(w: World, src: DamageSource) {
    super.die(w, src);
    w.fx.splash(this.base, 1.6);
    w.sfx.play('splash');
  }
}

class Buoy extends SeaUnit {
  constructor() {
    super(bakedModel('buoy', M.buoy), {
      hp: 2, radius: 2.6, score: 150, hitOffsetY: 2.6,
      fire: { kind: 'flak', every: 2.8, speed: 80, damage: 7, muzzleY: 5.6, minD: 30, maxD: 200 },
    });
    this.draft = 0.2;
    this.rock = 1.6;
  }
}

class Frigate extends SeaUnit {
  constructor() {
    const f = M.frigate();
    super(f.root, {
      hp: 9, radius: 7, score: 500, hitOffsetY: 2,
      fire: { kind: 'cannonball', every: 3.2, speed: 66, damage: 11, gravity: 22, burst: 3, spread: 0.06, muzzleY: 3, minD: 50, maxD: 260 },
    });
    this.mastSpec = f.masts;
    this.explodeScale = 1.8;
  }
  private mastSpec: M.FrigateModel['masts'];
  onSpawn(w: World) {
    // masts and sails stick up into the flight band: they are solid
    const yaw = w.rail.yawAt(this.anchorD);
    for (const m of this.mastSpec) this.addLocalBox(m.x, m.y, m.z, m.hx, m.hy, m.hz, yaw);
    super.onSpawn(w);
  }
}

class Tanker extends SeaUnit {
  constructor() {
    super(bakedModel('tanker', M.tanker), {
      hp: 24, radius: 8, score: 800, hitOffsetY: 3, tag: 'tanker',
      fire: { kind: 'flak', every: 3.0, speed: 85, damage: 8, burst: 2, muzzleY: 9, minD: 40, maxD: 240 },
    });
    this.draft = 1;
    this.rock = 0.5;
    this.explodeScale = 2.0;
  }
  private smokeT = 0;
  update(dt: number, w: World) {
    super.update(dt, w);
    this.smokeT -= dt;
    if (this.smokeT <= 0 && this.anchorD - w.player.d < 400) {
      this.smokeT = 0.15;
      const p = this.obj.localToWorld(new THREE.Vector3(0, 14, -11.5));
      w.fx.soft.spawn(p.x, p.y, p.z, 0, 6, 0, smoke, 4, 2.5, -1, 0.3, 1.6);
    }
  }
  die(w: World, src: DamageSource) {
    super.die(w, src);
    w.fx.explosion(this.base.clone().setY(this.base.y + 6), 3);
    w.hud.popup('TANKER SUNK!', this.pos);
  }
}
const smoke = new THREE.Color(0x2a2a30);

/** Surfaces to fire flak, then dives. Only damageable while surfaced. */
class UBoat extends SeaUnit {
  private cycle: number;
  private fireSpec: GroundOpts['fire'];
  surfaced = false;
  constructor() {
    super(bakedModel('uboat', M.uboat), {
      hp: 5, radius: 4.5, score: 450, hitOffsetY: 2,
      fire: { kind: 'flak', every: 1.1, speed: 90, damage: 8, burst: 2, spread: 0.05, muzzleY: 5, minD: 30, maxD: 240 },
    });
    this.fireSpec = this.o.fire;
    this.cycle = Math.random() * 2;
    this.draft = 1.4;
    this.rock = 0.6;
  }
  update(dt: number, w: World) {
    this.cycle += dt;
    const c = this.cycle % 9; // 0-3.5 under, 3.5-4.5 rising, 4.5-8 surfaced, 8-9 diving
    let s: number;
    if (c < 3.5) s = 1;
    else if (c < 4.5) s = 1 - (c - 3.5);
    else if (c < 8) s = 0;
    else s = c - 8;
    this.sink = s * 7;
    const was = this.surfaced;
    this.surfaced = s < 0.3;
    this.shootable = s < 0.5;
    this.solid = s < 0.5;
    this.o.fire = this.surfaced ? this.fireSpec : undefined;
    if (c > 2.6 && c < 4.6 && Math.random() < 0.5) {
      w.fx.soft.spawn(this.base.x + (Math.random() - 0.5) * 10, seaHeight(this.base.x, this.base.z) + 0.5, this.base.z + (Math.random() - 0.5) * 10, 0, 4, 0, bubble, 1.2, 0.6, 0, 1);
    }
    if (this.surfaced && !was) w.fx.splash(this.base, 0.7);
    super.update(dt, w);
  }
}
const bubble = new THREE.Color(0xdff4ff);

// ------------------------------------------------------------------ air

function gull(p: ReturnType<typeof params>) {
  return new AirEnemy(M.stormGull(), { pattern: 'dive', p, hp: 1, radius: 1.6, score: 100, anim: flap(13, 0.6), contactDamage: 10 });
}

/** Hovering wisps that link up with electric beams. The controller owns the beams. */
class WispChain extends Entity {
  private beams: THREE.Mesh[] = [];
  private cycle = 0;
  constructor(public wisps: AirEnemy[]) {
    super(new THREE.Group());
    this.team = 'neutral';
    this.solid = false;
    this.shootable = false;
    this.radius = 0;
    this.score = 0;
    this.facing = 'none';
    for (let i = 0; i < wisps.length - 1; i++) {
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.35, 1, 5, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x9ff4ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      beam.visible = false;
      this.obj.add(beam);
      this.beams.push(beam);
    }
  }
  isBehind() {
    return this.wisps.every((w) => !w.alive);
  }
  update(dt: number, w: World) {
    this.cycle += dt;
    const c = this.cycle % 3.6;
    const warn = c > 1.4 && c < 1.9;
    const on = c >= 1.9;
    const pl = w.player;
    for (let i = 0; i < this.beams.length; i++) {
      const a = this.wisps[i];
      const b = this.wisps[i + 1];
      const beam = this.beams[i];
      const live = a.alive && b.alive && a.local.d > 20;
      beam.visible = live && (on || (warn && Math.floor(this.cycle * 20) % 2 === 0));
      if (!beam.visible) continue;
      const len = a.pos.distanceTo(b.pos);
      beam.position.copy(a.pos).add(b.pos).multiplyScalar(0.5);
      beam.scale.set(on ? 1 : 0.35, len, on ? 1 : 0.35);
      beam.quaternion.setFromUnitVectors(UP, tmp.subVectors(b.pos, a.pos).normalize());
      (beam.material as THREE.MeshBasicMaterial).opacity = on ? 0.7 + Math.random() * 0.3 : 0.4;
      if (on && pl.alive && distToSegment(pl.pos, a.pos, b.pos) < 2.6) {
        if (pl.damage(12, w)) w.fx.sparks(pl.pos, 0x9ff4ff, 14, 14);
      }
      if (on && Math.random() < 0.3) {
        tmp.lerpVectors(a.pos, b.pos, Math.random());
        w.fx.sparks(tmp, 0xbff8ff, 1, 6, 0.4);
      }
    }
  }
  dispose() {
    for (const b of this.beams) {
      b.geometry.dispose();
      (b.material as THREE.Material).dispose();
    }
  }
}
const UP = new THREE.Vector3(0, 1, 0);
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
function distToSegment(p: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3) {
  tmp2.subVectors(b, a);
  const len2 = tmp2.lengthSq();
  let t = len2 > 0 ? tmp.subVectors(p, a).dot(tmp2) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return tmp.copy(a).addScaledVector(tmp2, t).distanceTo(p);
}

function wisp(p: ReturnType<typeof params>) {
  const m = M.lightningWisp();
  return new AirEnemy(m.root, {
    pattern: 'hover', p, hp: 2, radius: 2.2, score: 180,
    fire: { kind: 'spark', every: 2.8, speed: 85, damage: 8, minD: 50 },
    anim: (o, t) => {
      m.ring.rotation.x = t * 3;
      m.ring.rotation.y = t * 2.2;
      o.scale.setScalar(1 + Math.sin(t * 14) * 0.06);
    },
  });
}

/** Spiked mine hanging from a little balloon in the flight band. */
class Mine extends Entity {
  private y0 = 0;
  constructor() {
    super(bakedModel('mine', M.floatingMine));
    this.radius = 2.0;
    this.hp = 1;
    this.score = 60;
    this.contactDamage = 18;
    this.facing = 'none';
    this.behind = 60;
  }
  onSpawn() {
    this.y0 = this.pos.y;
  }
  update(dt: number, w: World) {
    this.t += dt;
    this.y0 -= dt * 1.2;
    this.pos.y = this.y0 + Math.sin(this.t * 2) * 0.8;
    this.obj.rotation.y += dt * 0.6;
    super.update(0, w);
  }
  die(w: World, src: DamageSource) {
    super.die(w, src);
    w.fx.sparks(this.pos, 0xff6040, 14, 18, 0.6);
  }
}

class Blimp extends AirEnemy {
  private dropT = 2;
  constructor(p: ReturnType<typeof params>) {
    const m = M.coalBlimp();
    super(m.root, {
      pattern: 'hover', p, hp: 8, radius: 5, score: 400, contactDamage: 20,
      anim: (_o, t) => {
        m.prop.rotation.z = t * 20;
      },
    });
    this.explodeScale = 2.2;
  }
  update(dt: number, w: World) {
    super.update(dt, w);
    this.obj.rotateY(Math.sin(this.t * 0.8) * 0.15);
    this.dropT -= dt;
    if (this.dropT <= 0 && this.local.d > 60 && this.local.y < 40) {
      this.dropT = 2.0;
      const mine = new Mine();
      w.rail.toWorld(w.player.d + this.local.d, this.local.x, this.local.y - 5, mine.pos);
      mine.anchorD = w.player.d + this.local.d;
      w.spawn(mine);
      w.sfx.play('throw', 0.6);
    }
  }
}

// ------------------------------------------------------------------ spawners

function sea<T extends SeaUnit>(make: () => T): Spawner {
  return (w, ev) => {
    const e = make();
    e.place(w.spawnD(ev, 340), ev.x ?? 0, w);
    w.spawn(e);
  };
}

export const oceanEnemies: Record<string, Spawner> = {
  buoy: sea(() => new Buoy()),
  buoys: (w, ev) => {
    const n = ev.n ?? 3;
    for (let i = 0; i < n; i++) {
      const e = new Buoy();
      e.place(w.spawnD(ev, 320) + i * 40, (ev.x ?? 0) + (i - (n - 1) / 2) * 10, w);
      w.spawn(e);
    }
  },
  frigate: sea(() => new Frigate()),
  tanker: sea(() => new Tanker()),
  uboat: sea(() => new UBoat()),
  gulls: (w, ev) => {
    const n = ev.n ?? 7;
    for (let i = 0; i < n; i++) {
      const k = i - (n - 1) / 2;
      const e = gull(params({ x0: (ev.x ?? 0) + k * 3.5 + (Math.random() - 0.5) * 3, y0: (ev.y ?? 8) + Math.random() * 5, speed: 36 }));
      e.local.d = w.spawnD(ev, 280) - w.player.d + Math.abs(k) * 6 + Math.random() * 10;
      w.spawn(e);
    }
  },
  /** 2–4 wisps in a line, linked by electric beams that switch on and off */
  wisps: (w, ev) => {
    const n = ev.n ?? 3;
    const list: AirEnemy[] = [];
    for (let i = 0; i < n; i++) {
      const e = wisp(params({ x0: (i - (n - 1) / 2) * 13, y0: (ev.y ?? 0) + (i % 2) * 3, amp: 3, freq: 0.9, phase: 0, hoverD: 90, hoverTime: 9, speed: 22 }));
      e.local.d = 280 + i * 4;
      w.spawn(e);
      list.push(e);
    }
    w.spawn(new WispChain(list));
  },
  blimp: (w, ev) => {
    const e = new Blimp(params({ x0: ev.x ?? 0, y0: ev.y ?? 9, amp: 10, freq: 0.5, hoverD: 140, hoverTime: 9, speed: 18 }));
    e.local.d = 320;
    w.spawn(e);
  },
  /** a field of floating mines */
  mines: (w, ev) => {
    const n = ev.n ?? 6;
    const d = w.spawnD(ev, 300);
    for (let i = 0; i < n; i++) {
      const m = new Mine();
      placeAt(m, w, d + i * 28, (ev.x ?? 0) + Math.sin(i * 2.3) * 13, (ev.y ?? 0) + Math.cos(i * 1.7) * 7 + 6);
      w.spawn(m);
    }
  },
};
