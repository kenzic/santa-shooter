import * as THREE from 'three';
import { Obstacle, Prop } from './Obstacle';
import { Entity } from '../Entity';
import type { World } from '../../core/World';
import type { Spawner } from '../../levels/LevelDef';
import { bakedModel, G, mat, part } from '../../models/kit';
import * as M from '../../models/northpole';
import { Pickup, type PickupKind } from '../enemies/common';

const v = new THREE.Vector3();

/** Hexagonal ice column from the ground to well above the flight band. */
function pillar(w: World, d: number, x: number, h = 60) {
  const o = new Obstacle(bakedModel(`pillar${h}`, () => M.icePillar(h)));
  o.placeOnGround(w, d, x);
  o.addBox(v.set(0, h / 2, 0), 2.9, h / 2, 2.9);
  return w.spawn(o);
}

/** Ice arch: two columns and a beam. Fly under it (or squeeze over the top). */
function arch(w: World, d: number, x = 0) {
  const railY = w.rail.toWorld(d, 0, 0, v).y;
  const gy = w.groundY(v.x, v.z);
  const beamY = railY - gy + 6;
  const o = new Obstacle(
    bakedModel(`arch${Math.round(beamY)}`, () => {
      const g = new THREE.Group();
      g.add(M.icePillar(beamY + 3, 3).translateX(-15));
      g.add(M.icePillar(beamY + 3, 3).translateX(15));
      g.add(part(G.box(34, 5, 6), mat(0x9fd0f0), 0, beamY, 0));
      g.add(part(G.box(30, 2, 5), mat(0xf4f8ff), 0, beamY + 3, 0));
      for (let i = -12; i <= 12; i += 4) g.add(part(G.cone(0.8, 3 + Math.abs(i % 3), 5), mat(0xbfe6ff), i, beamY - 4, 0, Math.PI, 0, 0));
      return g;
    }),
  );
  o.placeOnGround(w, d, x);
  o.addBox(v.set(-15, (beamY + 3) / 2, 0), 2.6, (beamY + 3) / 2, 2.6);
  o.addBox(v.set(15, (beamY + 3) / 2, 0), 2.6, (beamY + 3) / 2, 2.6);
  o.addBox(v.set(0, beamY, 0), 17, 2.5, 3);
  return w.spawn(o);
}

/** Icicle hanging above the flight band; drops as you approach. Shootable. */
class Icicle extends Entity {
  falling = false;
  vy = 0;
  constructor(public triggerAhead: number) {
    super(bakedModel('icicle', M.icicle));
    this.team = 'obstacle';
    this.radius = 1.9;
    this.hp = 1;
    this.score = 50;
    this.dieOnContact = true;
    this.contactDamage = 14;
    this.facing = 'none';
    this.behind = 60;
  }
  update(dt: number, w: World) {
    const ahead = this.anchorD - w.player.d;
    if (!this.falling && ahead < this.triggerAhead) {
      this.falling = true;
      w.fx.puff(this.pos, 0xffffff, 6, 1.5, 3);
    }
    if (this.falling) {
      this.vy -= 45 * dt;
      this.pos.y += this.vy * dt;
      const gy = w.groundY(this.pos.x, this.pos.z);
      if (this.pos.y < gy + 2) {
        this.alive = false;
        w.fx.puff(this.pos, 0xe6f6ff, 14, 2.5, 10, 10);
        w.fx.sparks(this.pos, 0xbfe6ff, 10, 14, 0.6);
      }
    } else {
      this.obj.rotation.z = Math.sin(this.t * 30) * (ahead < this.triggerAhead + 40 ? 0.05 : 0);
    }
    super.update(dt, w);
  }
  die(w: World) {
    w.fx.sparks(this.pos, 0xbfe6ff, 14, 16, 0.7);
    w.fx.puff(this.pos, 0xffffff, 8, 1.5, 6);
    w.sfx.play('hit');
    w.onKill(this);
  }
}

function icicles(w: World, d: number, xs: number[]) {
  const top = 27;
  const slab = new Prop(bakedModel('slab', M.iceSlab));
  w.rail.toWorld(d, 0, top + 6, slab.pos);
  slab.anchorD = d;
  slab.obj.rotation.y = w.rail.yawAt(d);
  w.spawn(slab);
  xs.forEach((x, i) => {
    const ic = new Icicle(72 - i * 5);
    w.rail.toWorld(d + (i % 2) * 3, x, top, ic.pos);
    ic.anchorD = d;
    w.spawn(ic);
  });
}

function candyTower(w: World, d: number, x: number) {
  const h = 46;
  const t = M.candyTower(h);
  const o = new Obstacle(t.root);
  o.placeOnGround(w, d, x);
  o.addBox(v.set(0, h / 2, 0), 1.1, h / 2, 1.1);
  o.addBox(v.set(2.2, h, 0), 3.2, 2.5, 1);
  o.tick = (ob) => {
    t.light.visible = Math.floor(ob.t * 2.5) % 2 === 0;
  };
  return w.spawn(o);
}

/** Workshop crane whose jib and hanging crate sweep across the lane. */
function crane(w: World, d: number, side: number) {
  const c = M.crane();
  const o = new Obstacle(c.root);
  o.placeOnGround(w, d, side * 26);
  c.jib.position.y = 33;
  const baseYaw = o.obj.rotation.y;
  o.addBox(v.set(0, 22, 0), 1.4, 22, 1.4);
  const jibBox = o.addBox(v.set(0, 33, 0), 20, 0.9, 1);
  const crate = new Entity(new THREE.Object3D());
  crate.team = 'obstacle';
  crate.radius = 3.2;
  crate.dieOnContact = false;
  crate.contactDamage = 15;
  crate.facing = 'none';
  crate.anchorD = d;
  crate.behind = 80;
  crate.hit = (_dmg, ww) => ww.fx.sparks(crate.pos, 0xffffff, 3, 6, 0.4);
  const phase = side > 0 ? Math.PI : 0;
  const crateWorld = new THREE.Vector3();
  o.tick = (ob) => {
    // jib points toward the lane (+x for left-side cranes, -x for right-side) and sweeps
    const swing = Math.sin(ob.t * 0.7 + phase) * 0.75;
    const ang = (side < 0 ? 0 : Math.PI) + swing;
    c.jib.rotation.y = ang;
    c.rope.rotation.z = Math.sin(ob.t * 1.6) * 0.25;
    const yaw = baseYaw + ang;
    jibBox.yaw = yaw;
    jibBox.cx = ob.pos.x + 18 * Math.cos(yaw);
    jibBox.cz = ob.pos.z - 18 * Math.sin(yaw);
    c.crate.getWorldPosition(crateWorld);
    crate.pos.copy(crateWorld);
  };
  w.spawn(o);
  w.spawn(crate);
}

/** Invisible blizzard zone that pushes the sleigh sideways. */
class Gust extends Entity {
  announced = false;
  constructor(public dir: number, public len: number) {
    super(new THREE.Object3D());
    this.team = 'neutral';
    this.solid = false;
    this.shootable = false;
    this.radius = 0;
    this.score = 0;
    this.facing = 'none';
  }
  isBehind(w: World) {
    return w.player.d > this.anchorD + this.len + 20;
  }
  update(dt: number, w: World) {
    const pl = w.player;
    const inside = pl.d > this.anchorD && pl.d < this.anchorD + this.len;
    if (inside) {
      if (!this.announced) {
        this.announced = true;
        w.hud.toast(this.dir > 0 ? 'Blizzard gust! Pulling right →' : '← Blizzard gust! Pulling left');
      }
      w.wind = this.dir * 17;
      for (let i = 0; i < 4; i++) {
        v.copy(pl.pos)
          .addScaledVector(pl.frame.right, -this.dir * 30 + (Math.random() - 0.5) * 10)
          .addScaledVector(pl.frame.up, (Math.random() - 0.5) * 24)
          .addScaledVector(pl.frame.fwd, 10 + Math.random() * 40);
        const sp = pl.frame.right.clone().multiplyScalar(this.dir * 90).addScaledVector(pl.frame.fwd, pl.speed);
        w.fx.soft.spawn(v.x, v.y, v.z, sp.x, sp.y, sp.z, white, 0.5, 0.5, 0, 0);
      }
    }
    super.update(dt, w);
  }
}
const white = new THREE.Color(0xffffff);

class Crystal extends Obstacle {
  constructor(public drop: PickupKind | null) {
    super(bakedModel('crystal', M.auroraCrystal));
    this.destructible = true;
    this.radius = 2.8;
    this.hp = this.maxHp = 3;
    this.score = 150;
    this.dieOnContact = true;
    this.contactDamage = 12;
  }
  update(dt: number, w: World) {
    this.obj.rotation.y += dt;
    super.update(dt, w);
  }
  die(w: World) {
    w.fx.sparks(this.pos, 0x7affc8, 24, 20, 0.8);
    w.fx.sparks(this.pos, 0xc58aff, 12, 16, 0.8);
    w.sfx.play('bell');
    w.onKill(this);
    if (this.drop) {
      const p = new Pickup(this.drop);
      p.pos.copy(this.pos);
      p.anchorD = this.anchorD;
      w.spawn(p);
    }
  }
}

export const northPoleObstacles: Record<string, Spawner> = {
  pillar: (w, ev) => void pillar(w, w.spawnD(ev), ev.x ?? 0),
  pillars: (w, ev) => {
    const n = ev.n ?? 3;
    const d = w.spawnD(ev);
    for (let i = 0; i < n; i++) pillar(w, d + i * 55, ((i % 2) * 2 - 1) * (6 + ((i * 7) % 9)) + (ev.x ?? 0));
  },
  arch: (w, ev) => void arch(w, w.spawnD(ev), ev.x ?? 0),
  icicles: (w, ev) => {
    const n = ev.n ?? 4;
    const xs: number[] = [];
    for (let i = 0; i < n; i++) xs.push((ev.x ?? 0) + (i - (n - 1) / 2) * 7);
    icicles(w, w.spawnD(ev), xs);
  },
  candyTower: (w, ev) => void candyTower(w, w.spawnD(ev), ev.x ?? 0),
  crane: (w, ev) => crane(w, w.spawnD(ev), (ev.x ?? -1) < 0 ? -1 : 1),
  gust: (w, ev) => {
    const g = new Gust((ev.x ?? 1) > 0 ? 1 : -1, Number(ev.p?.len ?? 350));
    g.anchorD = w.player.d + (ev.ahead ?? 60);
    w.spawn(g);
  },
  crystal: (w, ev) => {
    const c = new Crystal((ev.p?.drop as PickupKind) ?? null);
    const d = w.spawnD(ev);
    w.rail.toWorld(d, ev.x ?? 0, ev.y ?? 0, c.pos);
    c.anchorD = d;
    w.spawn(c);
  },
};
