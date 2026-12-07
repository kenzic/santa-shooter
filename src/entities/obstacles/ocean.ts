import * as THREE from 'three';
import { Obstacle } from './Obstacle';
import { Entity } from '../Entity';
import { Pickup } from '../enemies/common';
import type { World } from '../../core/World';
import type { Spawner } from '../../levels/LevelDef';
import { bakedModel } from '../../models/kit';
import * as M from '../../models/ocean';
import { flashSky, seaHeight } from '../../env/ocean';
import { PLAYER_RADIUS } from '../../player/Player';

const v = new THREE.Vector3();

/** Big iceberg rising out of the sea, taller than the flight band. */
function iceberg(w: World, d: number, x: number, seed: number) {
  const o = new Obstacle(bakedModel(`berg${seed % 3}`, () => M.iceberg(seed % 3)));
  o.placeOnGround(w, d, x);
  o.pos.y = -2;
  o.obj.position.y = -2;
  o.obj.rotation.y += seed;
  const yaw0 = o.obj.rotation.y;
  o.obj.rotation.y = yaw0;
  o.addBox(v.set(0, 6, 0), 11, 8, 10);
  o.addBox(v.set(0, 17, 0), 7, 8, 6.5);
  o.addBox(v.set(0, 33, 0), 4.5, 10, 4);
  return w.spawn(o);
}

/** Iceberg with a hole through it: the only way past is through the middle, low. */
function hollowBerg(w: World, d: number) {
  const railY = w.rail.toWorld(d, 0, 0, v).y;
  const top = Math.round(railY + 7);
  const o = new Obstacle(bakedModel(`hollow${top}`, () => M.hollowIceberg(top)));
  o.placeOnGround(w, d, 0);
  o.pos.y = 0;
  o.obj.position.y = 0;
  const sideH = (top + 22) / 2;
  o.addBox(v.set(-15, sideH - 2, 0), 7, sideH, 8);
  o.addBox(v.set(15, sideH - 2, 0), 7, sideH, 8);
  o.addBox(v.set(0, top + 7, 0), 15, 7, 8);
  w.spawn(o);
  // a trail of rings through the gap as a reward / guide
  for (let i = 0; i < 3; i++) {
    const p = new Pickup('ring');
    w.rail.toWorld(d - 40 + i * 40, 0, -6, p.pos);
    p.anchorD = d - 40 + i * 40;
    w.spawn(p);
  }
}

/** Wandering column of water: solid, spins you out. */
class Waterspout extends Obstacle {
  private parts: ReturnType<typeof M.waterspout>;
  private phase = Math.random() * 6;
  constructor(public x0: number, public amp: number) {
    const m = M.waterspout(95);
    super(m.root);
    this.parts = m;
    this.contactDamage = 14;
    this.behind = 60;
    this.boxes = [{ cx: 0, cy: 45, cz: 0, hx: 4.2, hy: 50, hz: 4.2, yaw: 0 }];
  }
  update(dt: number, w: World) {
    this.t += dt;
    const x = this.x0 + Math.sin(this.t * 0.55 + this.phase) * this.amp;
    w.rail.toWorld(this.anchorD, x, 0, this.pos);
    this.pos.y = 0;
    const b = this.boxes[0];
    b.cx = this.pos.x;
    b.cz = this.pos.z;
    this.parts.rings.forEach((r, i) => {
      r.rotation.y = this.t * (2.5 + i * 0.4);
      r.position.x = Math.sin(this.t * 1.3 + i * 0.7) * (0.4 + i * 0.12);
    });
    if (Math.random() < 0.7) {
      const a = Math.random() * Math.PI * 2;
      w.fx.soft.spawn(this.pos.x + Math.cos(a) * 9, seaHeight(this.pos.x, this.pos.z) + 1, this.pos.z + Math.sin(a) * 9, Math.cos(a) * 6, 8 + Math.random() * 8, Math.sin(a) * 6, spray, 2.2, 0.9, 14, 0.5, 1);
    }
    this.obj.position.copy(this.pos);
  }
  touchPlayer(w: World) {
    // spin the sleigh off to the side
    w.player.pushX += Math.sign(w.player.pos.clone().sub(this.pos).dot(w.player.frame.right) || 1) * 30;
    w.player.pushY += 12;
    return true;
  }
}
const spray = new THREE.Color(0xdcebf8);

/** A wall of water that rises across the lane as you approach. Climb over it. */
class RogueWave extends Obstacle {
  private h = 0;
  private crestY: number;
  private splashed = false;
  constructor(crestY: number) {
    super(M.rogueWave());
    this.crestY = crestY;
    this.contactDamage = 18;
    this.behind = 30;
  }
  onSpawn(w: World) {
    this.boxes = [];
    this.addBox(v.set(0, 0, 0), 46, 1, 6);
    this.obj.scale.set(1, 0.01, 1);
    void w;
  }
  update(dt: number, w: World) {
    this.t += dt;
    const ahead = this.anchorD - w.player.d;
    const target = ahead < 230 && ahead > -10 ? this.crestY : 0;
    this.h += (target - this.h) * Math.min(1, dt * (target > this.h ? 1.6 : 3));
    const b = this.boxes[0];
    b.hy = Math.max(0.5, this.h / 2 + 1);
    b.cy = this.h / 2 - 1;
    this.obj.position.copy(this.pos);
    this.obj.position.y = -2;
    this.obj.scale.set(1, Math.max(0.01, (this.h + 2) / 10), 1);
    if (this.h > 4 && Math.random() < 0.8) {
      w.rail.toWorld(this.anchorD, (Math.random() - 0.5) * 80, 0, v);
      v.y = this.h;
      w.fx.soft.spawn(v.x, v.y, v.z, 0, 6, 0, spray, 2.6, 0.7, 10, 0.5, 1);
    }
    if (ahead < -5 && !this.splashed) {
      this.splashed = true;
      w.rail.toWorld(this.anchorD, w.player.x, 0, v);
      w.fx.splash(v, 2);
      w.sfx.play('splash');
    }
  }
}

/** Telegraphed lightning strike: a glowing ring on the water marks where it will hit. */
class Lightning extends Entity {
  private ring: THREE.Mesh;
  private column: THREE.Mesh;
  private bolt: THREE.Group;
  private state: 'armed' | 'strike' | 'done' = 'armed';
  private st = 0;
  private hitDone = false;
  constructor(seed: number) {
    const g = new THREE.Group();
    super(g);
    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(5, 0.35, 4, 28),
      new THREE.MeshBasicMaterial({ color: 0xfff36b, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.ring.rotation.x = Math.PI / 2;
    this.column = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 0.9, 120, 6, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    this.column.position.y = 60;
    this.bolt = M.lightningBolt(120, seed * 7919 + 11);
    this.bolt.visible = false;
    g.add(this.ring, this.column, this.bolt);
    this.team = 'neutral';
    this.solid = false;
    this.shootable = false;
    this.radius = 0;
    this.score = 0;
    this.facing = 'none';
    this.behind = 30;
  }
  update(dt: number, w: World) {
    this.t += dt;
    const ahead = this.anchorD - w.player.d;
    this.pos.y = seaHeight(this.pos.x, this.pos.z) + 0.5;
    this.obj.position.copy(this.pos);
    const ringMat = this.ring.material as THREE.MeshBasicMaterial;
    const colMat = this.column.material as THREE.MeshBasicMaterial;
    if (this.state === 'armed') {
      const urgency = Math.max(0, 1 - ahead / 160);
      const blink = Math.sin(this.t * (6 + urgency * 26)) > 0;
      ringMat.opacity = blink ? 0.95 : 0.35;
      colMat.opacity = 0.03 + urgency * (blink ? 0.35 : 0.1);
      this.ring.scale.setScalar(1 + urgency * 0.3);
      if (ahead < 5) {
        this.state = 'strike';
        this.st = 0;
        this.bolt.visible = true;
        this.bolt.rotation.y = Math.random() * 6;
        flashSky(w, 1);
        w.sfx.play('zap');
        w.fx.shake(0.7);
        w.fx.sparks(this.pos, 0xdff2ff, 24, 24, 0.9);
        w.fx.splash(this.pos, 0.8);
      }
    } else if (this.state === 'strike') {
      this.st += dt;
      this.bolt.visible = Math.floor(this.st * 30) % 3 !== 0;
      colMat.opacity = 0.5 * (1 - this.st / 0.4);
      const pl = w.player;
      if (!this.hitDone && pl.alive) {
        const dx = pl.pos.x - this.pos.x;
        const dz = pl.pos.z - this.pos.z;
        if (dx * dx + dz * dz < (4.6 + PLAYER_RADIUS) ** 2) {
          this.hitDone = true;
          if (pl.damage(16, w)) w.fx.sparks(pl.pos, 0xdff2ff, 18, 18, 0.7);
        }
      }
      if (this.st > 0.4) {
        this.state = 'done';
        this.bolt.visible = false;
      }
    } else {
      ringMat.opacity *= 0.9;
      colMat.opacity *= 0.9;
      if (ringMat.opacity < 0.02) this.alive = false;
    }
  }
  dispose() {
    this.ring.geometry.dispose();
    (this.ring.material as THREE.Material).dispose();
    this.column.geometry.dispose();
    (this.column.material as THREE.Material).dispose();
  }
}

let seedCounter = 1;

export const oceanObstacles: Record<string, Spawner> = {
  iceberg: (w, ev) => void iceberg(w, w.spawnD(ev, 340), ev.x ?? 0, seedCounter++),
  /** a small field of icebergs leaving gaps */
  icebergs: (w, ev) => {
    const n = ev.n ?? 3;
    const d = w.spawnD(ev, 340);
    for (let i = 0; i < n; i++) iceberg(w, d + i * 70, (i % 2 ? 1 : -1) * (10 + ((i * 5) % 8)) + (ev.x ?? 0), seedCounter++);
  },
  hollowBerg: (w, ev) => hollowBerg(w, w.spawnD(ev, 360)),
  waterspout: (w, ev) => {
    const s = new Waterspout(ev.x ?? 0, Number(ev.p?.amp ?? 10));
    s.anchorD = w.spawnD(ev, 340);
    w.rail.toWorld(s.anchorD, s.x0, 0, s.pos);
    w.spawn(s);
  },
  waterspouts: (w, ev) => {
    const n = ev.n ?? 2;
    const d = w.spawnD(ev, 340);
    for (let i = 0; i < n; i++) {
      const s = new Waterspout((i % 2 ? 1 : -1) * 9, 8);
      s.anchorD = d + i * 90;
      w.rail.toWorld(s.anchorD, s.x0, 0, s.pos);
      w.spawn(s);
    }
  },
  rogueWave: (w, ev) => {
    const d = w.spawnD(ev, 330);
    const railY = w.rail.toWorld(d, 0, 0, v).y;
    const r = new RogueWave(railY - 5);
    r.placeOnGround(w, d, 0);
    r.pos.y = 0;
    w.spawn(r);
  },
  lightning: (w, ev) => {
    const l = new Lightning(seedCounter++);
    l.anchorD = w.spawnD(ev, 200);
    w.rail.toWorld(l.anchorD, ev.x ?? 0, 0, l.pos);
    w.spawn(l);
  },
  /** a run of strikes at varied positions */
  storm: (w, ev) => {
    const n = ev.n ?? 4;
    const d = w.spawnD(ev, 200);
    for (let i = 0; i < n; i++) {
      const l = new Lightning(seedCounter++);
      l.anchorD = d + i * 55;
      const x = Math.sin(i * 2.7 + d) * 13;
      w.rail.toWorld(l.anchorD, x, 0, l.pos);
      w.spawn(l);
    }
  },
};
