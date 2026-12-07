import * as THREE from 'three';
import { AirEnemy, GroundEnemy } from './common';
import { Entity, type DamageSource } from '../Entity';
import { patterns, params, type PatternParams } from '../patterns';
import type { World } from '../../core/World';
import type { SpawnEvent, Spawner } from '../../levels/LevelDef';
import { bakedModel } from '../../models/kit';
import * as M from '../../models/eastcoast';
import { spawnRoofBlock } from '../obstacles/eastcoast';
import { eastEnv } from '../../env/eastcoast';
import { Obstacle } from '../obstacles/Obstacle';
import { PLAYER_RADIUS } from '../../player/Player';
import { makeFrame } from '../../rail/Rail';

const frame = makeFrame();

const v = new THREE.Vector3();
let grabberWarned = false;

// ------------------------------------------------------------------ Grabber drone

/** Hacked delivery drone: hangs in front, lunges, latches on and steals presents until you roll. */
class GrabberDrone extends Entity {
  attached = false;
  private stealT = 1.2;
  private side: number;
  private m: ReturnType<typeof M.grabberDrone>;
  constructor(private p: PatternParams) {
    const m = M.grabberDrone();
    super(m.root);
    this.m = m;
    this.railLocked = true;
    this.hp = this.maxHp = 2;
    this.radius = 1.9;
    this.score = 200;
    this.tag = 'grabber';
    this.contactDamage = 0;
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.local.x = p.x0;
    this.local.y = p.y0;
  }

  update(dt: number, w: World) {
    const pl = w.player;
    if (!this.attached) {
      patterns.chase(this, dt, w, this.p);
      if (pl.alive && pl.invuln <= 0 && this.pos.distanceTo(pl.pos) < PLAYER_RADIUS + 2.6) this.attach(w);
    } else {
      this.local.d = 0.4;
      this.local.x = pl.x + this.side * 2.4;
      this.local.y = pl.y - 1.4;
      this.stealT -= dt;
      if (this.stealT <= 0) {
        this.stealT = 2.2;
        if (pl.bombs > 0) {
          pl.bombs--;
          w.sfx.play('steal');
          w.hud.flashBombs();
          w.hud.popup('-1 PRESENT', this.pos, true);
        }
      }
      if (!pl.alive) this.alive = false;
    }
    for (const r of this.m.rotors) r.rotation.y += dt * 40;
    this.m.claw.rotation.z = this.attached ? 0.4 : Math.sin(this.t * 3) * 0.2;
    super.update(dt, w);
  }

  private attach(w: World) {
    this.attached = true;
    this.solid = false;
    w.player.grabbers++;
    w.sfx.play('steal');
    w.hud.toast('A grabber drone latched on! ROLL to shake it off!');
    if (!grabberWarned) {
      grabberWarned = true;
      w.radio.say('tinsel', "A drone's got hold of the sleigh! Do a barrel roll to shake it loose!", 3);
    }
  }

  touchPlayer(w: World): boolean {
    if (!this.attached && w.player.alive) this.attach(w);
    return false;
  }

  die(w: World, src: DamageSource) {
    if (this.attached) w.player.grabbers = Math.max(0, w.player.grabbers - 1);
    super.die(w, src);
  }
}

// ------------------------------------------------------------------ Gargoyle

/** Perches on a cathedral, then peels off and dives at the sleigh. */
class Gargoyle extends Entity {
  perched = true;
  private wings: THREE.Group[];
  private p = params({ speed: 34 });
  private fireT = 1 + Math.random() * 2;
  constructor(private triggerAhead: number) {
    const m = M.gargoyle();
    m.root.scale.setScalar(1.7);
    super(m.root);
    this.wings = m.wings;
    this.hp = this.maxHp = 3;
    this.radius = 2.8;
    this.score = 250;
    this.facing = 'playerYaw';
    this.contactDamage = 14;
  }

  update(dt: number, w: World) {
    const pl = w.player;
    if (this.perched) {
      if (this.anchorD - pl.d < this.triggerAhead) {
        // convert the perch position into rail-local coordinates and take off
        const f = w.rail.sample(this.anchorD, frame);
        v.subVectors(this.pos, f.pos);
        this.local.d = this.anchorD - pl.d;
        this.local.x = v.dot(f.right);
        this.local.y = v.dot(f.up);
        this.railLocked = true;
        this.perched = false;
        this.facing = 'player';
        this.t = 0;
        w.fx.puff(this.pos, 0x888888, 8, 2, 5);
      }
      for (const wg of this.wings) wg.rotation.z = 0.9 * wg.userData.side;
    } else {
      patterns.dive(this, dt, w, this.p);
      this.local.y += Math.sin(this.t * 3) * dt * 4;
      for (const wg of this.wings) wg.rotation.z = Math.sin(this.t * 12) * 0.7 * wg.userData.side;
      this.fireT -= dt;
      if (this.fireT <= 0 && this.local.d > 50) {
        this.fireT = 2.2;
        w.bullets.aimAt(w, 'pebble', this.pos, 85, { damage: 7, owner: this });
      }
    }
    super.update(dt, w);
  }
}

/** Cathedral beside the lane with gargoyles perched on its ledges. Model front (+Z) faces the player. */
function cathedral(w: World, ev: SpawnEvent) {
  const d = w.spawnD(ev, 340);
  const side = (ev.x ?? -1) < 0 ? -1 : 1;
  eastEnv(w)?.keepOut(d - 45, d + 28, side * 20, side * 62);
  const g = new THREE.Group();
  g.add(bakedModel('cathedral', M.cathedral));
  g.add(bakedModel('cathedralGlow', M.cathedralGlow));
  const o = new Obstacle(g);
  o.placeOnGround(w, d, side * 36);
  o.addBox(v.set(0, 11, -10), 9, 11, 20);
  for (const tx of [-9, 9]) o.addBox(v.set(tx, 33, 12), 4.2, 33, 4.2);
  w.spawn(o);
  const yaw = o.obj.rotation.y;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const inner = -side * 9;
  const perches: [number, number, number][] = [
    [inner, 45.6, 16.4],
    [-inner, 45.6, 16.4],
    [inner * 1.06, 23.2, -4],
    [inner * 1.06, 23.2, -20],
  ];
  const n = ev.n ?? 4;
  for (let i = 0; i < Math.min(n, perches.length); i++) {
    const [lx, ly, lz] = perches[i];
    const gy = new Gargoyle(210 - i * 22);
    gy.pos.set(o.pos.x + lx * c + lz * s, ly, o.pos.z - lx * s + lz * c);
    gy.anchorD = d - lz;
    w.spawn(gy);
  }
}

// ------------------------------------------------------------------ Toy copter

function copter(p: PatternParams, pattern: 'hover' | 'sweep' = 'hover') {
  const m = M.toyCopter();
  return new AirEnemy(m.root, {
    pattern, p, hp: 3, radius: 2.4, score: 200,
    fire: { kind: 'spark', every: 2.2, speed: 95, damage: 8, burst: 2, spread: 0.05 },
    anim: (o, t) => {
      m.rotor.rotation.y = t * 30;
      m.tail.rotation.x = t * 40;
      o.rotateX(0.15);
    },
  });
}

// ------------------------------------------------------------------ Rooftop units

class CoalGoblin extends GroundEnemy {
  constructor() {
    super(bakedModel('goblin', M.coalGoblin), {
      hp: 2, radius: 2.2, score: 200, hitOffsetY: 1.8,
      fire: { kind: 'pebble', every: 1.7, speed: 80, damage: 7, gravity: 10, muzzleY: 2.6 },
    });
    this.obj.scale.setScalar(1.4);
  }
  protected animate() {
    this.obj.position.y += Math.abs(Math.sin(this.t * 5)) * 0.4;
  }
}

/** Searchlight jammer: if its beam holds on you, Krampus's imps come running. Bomb it! */
class Jammer extends GroundEnemy {
  private beam: THREE.Mesh;
  private beamMat: THREE.MeshBasicMaterial;
  private head: THREE.Group;
  private spotT = 0;
  private cooldown = 0;
  private dir = new THREE.Vector3(0, 1, 0);
  private lamp = new THREE.Vector3();
  private scene: THREE.Scene | null = null;
  private static readonly HALF = 0.14;
  private static readonly LEN = 150;
  constructor() {
    const m = M.searchlight();
    super(m.root, { hp: 1, radius: 3.2, score: 400, bombOnly: true, tag: 'jammer', hitOffsetY: 2.5, facing: 'none' });
    this.head = m.head;
    this.team = 'enemy';
    const geo = new THREE.ConeGeometry(Math.tan(Jammer.HALF * 0.7) * Jammer.LEN, Jammer.LEN, 16, 6, true);
    // brighter at the lamp, fading out along the beam (additive, so darker = fainter)
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const k = (pos.getY(i) + Jammer.LEN / 2) / Jammer.LEN;
      const c = 0.08 + 0.92 * k * k;
      cols[i * 3] = cols[i * 3 + 1] = cols[i * 3 + 2] = c;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.translate(0, -Jammer.LEN / 2, 0);
    geo.rotateX(Math.PI);
    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0xfff6c8, vertexColors: true, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide,
    });
    this.beam = new THREE.Mesh(geo, this.beamMat);
    this.beam.userData.noFlash = true;
  }

  onSpawn(w: World) {
    this.scene = w.scene;
    w.scene.add(this.beam);
    this.obj.rotation.y = w.rail.yawAt(this.anchorD);
  }

  protected animate(dt: number, w: World) {
    const pl = w.player;
    const ahead = this.anchorD - pl.d;
    this.lamp.copy(this.base);
    this.lamp.y += 4;
    // sweep around the sleigh's position
    const f = pl.frame;
    v.subVectors(pl.pos, this.lamp)
      .addScaledVector(f.right, Math.sin(this.t * 1.1) * 22)
      .addScaledVector(f.up, Math.cos(this.t * 0.8) * 7)
      .normalize();
    this.dir.lerp(v, Math.min(1, dt * 2.5)).normalize();
    this.beam.position.copy(this.lamp);
    this.beam.quaternion.setFromUnitVectors(UP, this.dir);
    this.beam.visible = ahead > -20;
    this.head.lookAt(v.copy(this.lamp).add(this.dir));
    this.cooldown -= dt;
    if (pl.alive && ahead > 10 && ahead < 280) {
      v.subVectors(pl.pos, this.lamp);
      const dist = v.length();
      const ang = v.angleTo(this.dir);
      const inside = dist < Jammer.LEN && ang < Jammer.HALF + PLAYER_RADIUS / Math.max(dist, 1);
      this.spotT = inside ? this.spotT + dt : Math.max(0, this.spotT - dt * 0.6);
      if (this.spotT > 1.3 && this.cooldown <= 0) {
        this.spotT = 0;
        this.cooldown = 7;
        w.sfx.play('alarm');
        w.hud.toast('SPOTTED! Imps incoming!');
        w.radio.say('krampus', 'There you are, Nicholas! Get him, my pets!', 2.4);
        w.level.spawners.impsHover?.(w, { at: 0, type: 'spawn', kind: 'impsHover', n: 3, y: 2 });
      }
    }
    const k = Math.min(1, this.spotT / 1.3);
    this.beamMat.color.setRGB(1, 0.96 - k * 0.7, 0.78 - k * 0.7);
    this.beamMat.opacity = 0.42 + k * 0.3;
  }

  dispose() {
    this.scene?.remove(this.beam);
    this.beam.geometry.dispose();
    this.beamMat.dispose();
  }
}
const UP = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------ Passenger jet (civilian)

/** Crosses the flight path. Shooting it costs points; flying into it hurts. Never explodes. */
class PassengerJet extends Entity {
  private lastPenalty = -10;
  private m: ReturnType<typeof M.passengerJet>;
  constructor() {
    const m = M.passengerJet();
    super(m.root);
    this.m = m;
    this.team = 'civilian';
    this.radius = 7.5;
    this.solid = true;
    this.dieOnContact = false;
    this.contactDamage = 18;
    this.score = 0;
    this.facing = 'none';
    this.behind = 140;
    this.hp = this.maxHp = 9999;
  }
  update(dt: number, w: World) {
    this.obj.lookAt(v.copy(this.pos).add(this.vel));
    const on = Math.floor(this.t * 1.5) % 2 === 0;
    this.m.strobe.visible = on;
    this.m.red.visible = this.m.green.visible = true;
    if (this.t > 30) this.alive = false;
    super.update(dt, w);
  }
  hit(_dmg: number, w: World, _src: DamageSource) {
    this.flash();
    if (w.time - this.lastPenalty > 0.6) {
      this.lastPenalty = w.time;
      w.addScore(-500, this.pos);
      w.sfx.play('oops');
      w.radio.say('mrs', "Nicholas! That's a passenger jet! Hold your fire!", 2.6);
    }
  }
}

function jet(w: World, ev: SpawnEvent) {
  const j = new PassengerJet();
  const ahead = ev.ahead ?? 320;
  const d = w.player.d + ahead;
  const dir = (ev.x ?? 1) > 0 ? 1 : -1; // direction of travel across the lane
  const startX = -dir * 190;
  const y = ev.y ?? 4;
  w.rail.toWorld(d, startX, y, j.pos);
  j.anchorD = d;
  // time until the sleigh is ~55 units from the crossing point
  const tCross = Math.max(1.5, (ahead - 55) / (w.player.speed * w.player.speedMul));
  const f = w.rail.sample(d, frame);
  j.vel.copy(f.right).multiplyScalar(dir * (190 / tCross));
  w.spawn(j);
}

// ------------------------------------------------------------------ spawners

function rooftop<T extends GroundEnemy>(make: () => T, blockH = 12): Spawner {
  return (w, ev) => {
    const d = w.spawnD(ev);
    const x = ev.x ?? 0;
    spawnRoofBlock(w, d, x, Number(ev.p?.h ?? blockH), 14, 14);
    const e = make();
    e.place(d, x, w);
    w.spawn(e);
  };
}

export const eastCoastEnemies: Record<string, Spawner> = {
  grabbers: (w, ev) => {
    const n = ev.n ?? 2;
    for (let i = 0; i < n; i++) {
      const e = new GrabberDrone(params({ x0: (i - (n - 1) / 2) * 12 + (ev.x ?? 0), y0: (ev.y ?? 2) + (i % 2) * 5, speed: 30, hoverD: 42 + i * 8, hoverTime: 2.6 + i * 1.3 }));
      e.local.d = w.spawnD(ev, 240) - w.player.d + i * 20;
      w.spawn(e);
    }
  },
  copters: (w, ev) => {
    const n = ev.n ?? 3;
    for (let i = 0; i < n; i++) {
      const e = copter(params({ x0: (i - (n - 1) / 2) * 11 + (ev.x ?? 0), y0: (ev.y ?? 3) + (i % 2) * 4, amp: 5, freq: 1.2, hoverD: 85 + i * 8, hoverTime: 6, speed: 22 }));
      e.local.d = 280 + i * 15;
      w.spawn(e);
    }
  },
  coptersSweep: (w, ev) => {
    const n = ev.n ?? 4;
    for (let i = 0; i < n; i++) {
      const e = copter(params({ x0: (ev.x ?? 0) + (i - (n - 1) / 2) * 7, y0: (ev.y ?? 4) + Math.abs(i - (n - 1) / 2) * 2, speed: 28, amp: 8, freq: 1, phase: 0 }), 'sweep');
      e.local.d = w.spawnD(ev, 300) - w.player.d + i * 14;
      w.spawn(e);
    }
  },
  goblin: rooftop(() => new CoalGoblin(), 12),
  jammer: rooftop(() => new Jammer(), 10),
  cathedral,
  jet,
};
