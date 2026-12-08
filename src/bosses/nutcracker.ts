import * as THREE from 'three';
import { Boss } from './Boss';
import { Entity } from '../entities/Entity';
import { Pickup } from '../entities/enemies/common';
import { G, glow, mat, part } from '../models/kit';
import type { World } from '../core/World';

const RED = 0xc8102e;
const BLUE = 0x1e3c8c;
const GOLD = 0xe8b923;
const SKIN = 0xf1c9a0;
const BLACK = 0x141414;
const WHITE = 0xf4f4f4;
const SCALE = 0.75;

/** Ground-pound shockwave: an expanding ring you must be high enough to clear. */
class Shockwave extends Entity {
  r = 4;
  hitDone = false;
  ring: THREE.Mesh;
  constructor(center: THREE.Vector3) {
    const ring = new THREE.Mesh(
      G.torus(1, 0.06, 4, 48),
      new THREE.MeshBasicMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    ring.rotation.x = Math.PI / 2;
    const g = new THREE.Group();
    g.add(ring);
    super(g);
    this.ring = ring;
    this.pos.copy(center);
    this.team = 'neutral';
    this.solid = false;
    this.shootable = false;
    this.radius = 0;
    this.score = 0;
    this.facing = 'none';
  }
  isBehind() {
    return this.r > 220;
  }
  update(dt: number, w: World) {
    this.t += dt;
    this.r += 78 * dt;
    this.obj.position.copy(this.pos);
    this.ring.scale.set(this.r, this.r, 30);
    (this.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - this.r / 260);
    // snow kicked up along the ring
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      w.fx.soft.spawn(this.pos.x + Math.cos(a) * this.r, this.pos.y + 1, this.pos.z + Math.sin(a) * this.r, 0, 6 + Math.random() * 6, 0, snowCol, 2.5, 0.6, 12, 1, 1);
    }
    const pl = w.player;
    if (!this.hitDone && pl.alive) {
      const dx = pl.pos.x - this.pos.x;
      const dz = pl.pos.z - this.pos.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (Math.abs(dist - this.r) < 4 && pl.pos.y - this.pos.y < 15) {
        this.hitDone = true;
        if (pl.damage(16, w)) pl.pushY += 35;
      }
    }
  }
  dispose() {
    (this.ring.material as THREE.Material).dispose();
  }
}
const snowCol = new THREE.Color(0xeef6ff);

export class NutcrackerColossus extends Boss {
  private legs: THREE.Group[] = [];
  private arms: THREE.Group[] = [];
  private jaw: THREE.Group;
  private doors: THREE.Group[] = [];
  private body: THREE.Group;
  private cannons: THREE.Object3D[] = [];
  private mouthGlow: THREE.Mesh;
  private coreMesh: THREE.Mesh;
  private jawOpen = 0;
  private jawT = 0;
  private fireT = 2;
  private volleyT = 6;
  private breathT = 0;
  private supplyT = 3;
  private leapT = 5;
  private leapState: 'none' | 'crouch' | 'up' | 'slam' = 'none';
  private leapK = 0;
  private hop = 0;
  private side = 0;
  private baseD = 85;

  constructor(w: World) {
    super('Nutcracker Colossus', [
      { id: 'cannonL', hp: 26, phase: 0 },
      { id: 'cannonR', hp: 26, phase: 0 },
      { id: 'mouth', hp: 36, phase: 1 },
      { id: 'core', hp: 60, phase: 2 },
    ]);
    this.local = { d: 260, x: 0, y: -24 };
    const body = new THREE.Group();
    body.scale.setScalar(SCALE);
    this.body = body;
    this.root.add(body);

    // legs
    for (const s of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(s * 4, 19, 0);
      hip.add(part(G.box(4.5, 16, 4.5), mat(BLUE), 0, -8, 0));
      hip.add(part(G.box(5, 3, 7), mat(BLACK), 0, -17.5, 1));
      hip.add(part(G.box(4.8, 1, 4.8), mat(GOLD), 0, -4, 0));
      body.add(hip);
      this.legs.push(hip);
    }
    // hips, torso
    body.add(part(G.box(15, 3, 10), mat(WHITE), 0, 19.5, 0));
    body.add(part(G.box(3, 2, 0.6), mat(GOLD), 0, 19.5, 5.2));
    body.add(part(G.box(15, 14, 10), mat(RED), 0, 28, 0));
    body.add(part(G.box(15.4, 1.2, 10.4), mat(GOLD), 0, 33.5, 0));
    body.add(part(G.box(4, 1.5, 4), mat(GOLD), -8.5, 34.6, 0));
    body.add(part(G.box(4, 1.5, 4), mat(GOLD), 8.5, 34.6, 0));
    // chest doors hiding the core
    for (const s of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(s * 4.4, 28, 8.4);
      hinge.add(part(G.box(4.4, 9, 0.7), mat(0xa30c25), -s * 2.2, 0, 0));
      for (const y of [-2.5, 0, 2.5]) hinge.add(part(G.sphere(0.5, 6, 4), mat(GOLD), -s * 3.4, y, 0.4));
      body.add(hinge);
      this.doors.push(hinge);
    }
    // core sits in a socket on the chest, hidden behind the doors until phase 3
    body.add(part(G.cyl(3.4, 3.4, 3.2, 10, true), mat(0x3a0a10, { side: THREE.DoubleSide }), 0, 28, 6.4, Math.PI / 2, 0, 0));
    const core = part(G.ico(2.4, 1), glow(0xffb02e, 2.4), 0, 28, 5.6);
    body.add(core);
    this.coreMesh = core;

    // arms + cannons
    for (const s of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(s * 9.5, 33, 0);
      sh.add(part(G.box(3.6, 10, 3.6), mat(RED), 0, -5, 0));
      sh.add(part(G.box(3.8, 1, 3.8), mat(GOLD), 0, -9, 0));
      const cannon = new THREE.Group();
      cannon.position.set(0, -11, 2);
      cannon.rotation.x = 0.9; // arms are raised forward, keep the barrels level
      cannon.add(part(G.cyl(2, 2.4, 10, 10), mat(0x2b2b33), 0, 0, 3, Math.PI / 2, 0, 0));
      cannon.add(part(G.torus(2.1, 0.5, 5, 12), mat(GOLD), 0, 0, 8, 0, 0, 0));
      cannon.add(part(G.cyl(1.4, 1.4, 0.4, 10), glow(0xff5a1a, 2), 0, 0, 8.1, Math.PI / 2, 0, 0));
      cannon.add(part(G.sphere(1.2, 8, 6), mat(SKIN), 0, 0, -1.5)); // hand
      sh.add(cannon);
      body.add(sh);
      this.arms.push(sh);
      this.cannons.push(cannon);
    }

    // head
    const head = new THREE.Group();
    head.position.set(0, 35.5, 0);
    head.add(part(G.box(10, 9, 9), mat(SKIN), 0, 6.5, 0));
    head.add(part(G.box(10.6, 8, 3), mat(WHITE), 0, 6.5, -4)); // hair back
    head.add(part(G.box(1.8, 1.4, 0.4), mat(WHITE), -2.4, 8.4, 4.6));
    head.add(part(G.box(1.8, 1.4, 0.4), mat(WHITE), 2.4, 8.4, 4.6));
    head.add(part(G.box(0.8, 0.9, 0.4), glow(0xff2020, 2.6), -2.4, 8.3, 4.85));
    head.add(part(G.box(0.8, 0.9, 0.4), glow(0xff2020, 2.6), 2.4, 8.3, 4.85));
    head.add(part(G.box(4.5, 0.8, 0.5), mat(BLACK), -2.4, 9.8, 4.6, 0, 0, -0.25)); // angry brows
    head.add(part(G.box(4.5, 0.8, 0.5), mat(BLACK), 2.4, 9.8, 4.6, 0, 0, 0.25));
    head.add(part(G.box(1.4, 2.4, 1.6), mat(SKIN), 0, 6.8, 5.0)); // nose
    head.add(part(G.box(6.5, 1.3, 1), mat(WHITE), 0, 4.9, 4.9)); // mustache
    head.add(part(G.box(1.4, 1.2, 0.4), mat(0xe8607a), -3.8, 5.8, 4.6));
    head.add(part(G.box(1.4, 1.2, 0.4), mat(0xe8607a), 3.8, 5.8, 4.6));
    // hat
    head.add(part(G.cyl(5.2, 5.4, 12, 12), mat(BLACK), 0, 17, 0));
    head.add(part(G.cyl(5.5, 5.5, 1.4, 12), mat(GOLD), 0, 12, 0));
    head.add(part(G.box(2.6, 3, 0.6), mat(GOLD), 0, 16, 5.3));
    head.add(part(G.cone(1.2, 6, 6), mat(RED), 0, 26, 0));
    // mouth glow (inside) + jaw
    const mouthGlow = part(G.box(6.5, 3, 4), glow(0xff4a12, 2.6), 0, 2.4, 2.2);
    head.add(mouthGlow);
    this.mouthGlow = mouthGlow;
    const jaw = new THREE.Group();
    jaw.position.set(0, 3.4, -2);
    jaw.add(part(G.box(9, 3, 8.5), mat(SKIN), 0, -1.6, 2.2));
    jaw.add(part(G.box(9.6, 7, 3), mat(WHITE), 0, -5, 5.6)); // beard
    jaw.add(part(G.box(6, 0.6, 0.4), mat(WHITE), 0, -0.3, 6.6)); // teeth
    head.add(jaw);
    this.jaw = jaw;
    body.add(head);

    // weak points and armour
    this.addPart('cannonL', this.cannons[0].children[2], 3.2 * SCALE * 1.6, false, () => true, this.cannons[0]);
    this.addPart('cannonR', this.cannons[1].children[2], 3.2 * SCALE * 1.6, false, () => true, this.cannons[1]);
    this.addPart('mouth', mouthGlow, 4.2, true, () => this.jawOpen > 0.55, null);
    this.addPart('core', core, 3.6, false, () => this.doors[0].rotation.y !== 0 && Math.abs(this.doors[0].rotation.y) > 1, core);
    const torsoMarker = new THREE.Object3D();
    torsoMarker.position.set(0, 26, 0);
    body.add(torsoMarker);
    this.addArmor(torsoMarker, 8.5);
    const headMarker = new THREE.Object3D();
    headMarker.position.set(0, 44, 0);
    body.add(headMarker);
    this.addArmor(headMarker, 6.5, () => this.jawOpen < 0.55);
    for (const leg of this.legs) {
      const m = new THREE.Object3D();
      m.position.set(0, -8, 0);
      leg.add(m);
      this.addArmor(m, 4);
    }
    void w;
  }

  protected behave(dt: number, w: World) {
    const t = this.t;
    // ---- intro: march out of the fog ----
    if (this.state === 'intro') {
      this.local.d += (85 - this.local.d) * Math.min(1, dt * 0.9);
      this.walk(t, 1);
      if (t > 1.0 && t < 1.1) w.radio.say('tinsel', "It's the Nutcracker Colossus! Knock out his arm cannons first!", 3.4);
      if (t > 3.6) this.state = 'fight';
      return;
    }

    const phase = this.core.phase;
    // ---- movement ----
    this.side += dt;
    if (this.leapState === 'none') {
      this.local.x = Math.sin(this.side * 0.45) * 11;
      // during the jaw phase he stomps closer and leans in, so presents can be lobbed into his mouth
      const wantD = phase === 1 ? 64 : 85;
      this.baseD += (wantD - this.baseD) * Math.min(1, dt * 0.8);
      this.local.d = this.baseD + Math.sin(this.side * 0.3) * (phase === 1 ? 4 : 8);
      this.walk(t, 1);
    }
    const lean = phase === 1 ? this.jawOpen * 0.32 : 0;
    this.body.rotation.x += (lean - this.body.rotation.x) * Math.min(1, dt * 4);

    // ---- phase 0: arm cannons ----
    if (phase === 0) {
      this.fireT -= dt;
      if (this.fireT <= 0) {
        this.fireT = 1.5;
        const alive = this.cannons.filter((_, i) => this.core.active(i === 0 ? 'cannonL' : 'cannonR'));
        const c = alive[Math.floor(Math.random() * alive.length)];
        if (c) this.cannonShot(w, c, 3);
      }
      this.volleyT -= dt;
      if (this.volleyT <= 0) {
        this.volleyT = 6.5;
        this.cannons.forEach((c, i) => this.core.active(i === 0 ? 'cannonL' : 'cannonR') && this.cannonShot(w, c, 5));
      }
    }

    // ---- phase 1: open jaw, coal breath ----
    if (phase === 1) {
      this.jawT += dt;
      const cycle = this.jawT % 5.4;
      const target = cycle > 2.0 && cycle < 5.0 ? 1 : 0;
      this.jawOpen += (target - this.jawOpen) * Math.min(1, dt * 6);
      if (this.jawOpen > 0.6) {
        this.breathT -= dt;
        if (this.breathT <= 0) {
          this.breathT = 0.14;
          const from = this.mouthGlow.getWorldPosition(new THREE.Vector3());
          w.bullets.aimAt(w, 'fire', from, 70, { damage: 9, owner: null }, 0.25);
        }
      }
      // keep Santa supplied with presents for this phase
      this.supplyT -= dt;
      if (this.supplyT <= 0 && w.player.bombs < 2) {
        this.supplyT = 7;
        const p = new Pickup('sack');
        const d = w.player.d + 140;
        w.rail.toWorld(d, w.player.x * 0.5, w.player.y * 0.5 + 2, p.pos);
        p.anchorD = d;
        w.spawn(p);
        w.radio.say('mrs', 'Catch, dear! Another sack of presents!', 2.4);
      }
    } else {
      this.jawOpen += ((phase === 2 && this.leapState === 'none' ? 0.3 : 0) - this.jawOpen) * Math.min(1, dt * 4);
    }
    this.jaw.rotation.x = this.jawOpen * 0.75;
    (this.mouthGlow.material as THREE.MeshLambertMaterial).emissiveIntensity = 1.5 + this.jawOpen * 2;

    // ---- phase 2: chest core + ground pound ----
    if (phase === 2) {
      for (const [i, d] of this.doors.entries()) d.rotation.y += ((i === 0 ? -1.9 : 1.9) - d.rotation.y) * Math.min(1, dt * 3);
      this.leap(dt, w);
      this.fireT -= dt;
      if (this.fireT <= 0 && this.leapState === 'none') {
        this.fireT = 1.3;
        const from = this.mouthGlow.getWorldPosition(new THREE.Vector3());
        w.bullets.aimAt(w, 'coal', from, 60, { damage: 10, gravity: 18 }, 0.05);
      }
    }
    this.coreMesh.rotation.y += 0.05;
  }

  private walk(t: number, amt: number) {
    const s = Math.sin(t * 3.2) * 0.35 * amt;
    this.legs[0].rotation.x = s;
    this.legs[1].rotation.x = -s;
    this.arms[0].rotation.x = -0.9 - s * 0.4;
    this.arms[1].rotation.x = -0.9 + s * 0.4;
    this.body.position.y = Math.abs(Math.cos(t * 3.2)) * 0.8 + this.hop;
    this.body.rotation.z = Math.sin(t * 3.2) * 0.03;
  }

  private cannonShot(w: World, cannon: THREE.Object3D, n: number) {
    const from = cannon.children[2].getWorldPosition(new THREE.Vector3());
    for (let i = 0; i < n; i++) w.bullets.aimAt(w, 'walnut', from, 72, { damage: 10, owner: null }, 0.12 + i * 0.03);
    w.fx.puff(from, 0x777777, 6, 2, 6);
    w.sfx.play('boom', 0.5);
  }

  private leap(dt: number, w: World) {
    if (this.leapState === 'none') {
      this.leapT -= dt;
      if (this.leapT <= 0) {
        this.leapState = 'crouch';
        this.leapK = 0;
        w.radio.say('dasher', "He's going to stomp! Fly high!", 2);
      }
      return;
    }
    this.leapK += dt;
    if (this.leapState === 'crouch') {
      this.hop = -2.5 * Math.min(1, this.leapK / 0.6);
      this.legs[0].rotation.x = this.legs[1].rotation.x = 0.4;
      if (this.leapK > 0.7) {
        this.leapState = 'up';
        this.leapK = 0;
      }
    } else if (this.leapState === 'up') {
      this.hop = Math.sin(Math.min(1, this.leapK / 1.1) * Math.PI * 0.5) * 22;
      if (this.leapK > 1.3) {
        this.leapState = 'slam';
        this.leapK = 0;
      }
    } else if (this.leapState === 'slam') {
      this.hop = 22 * (1 - Math.min(1, this.leapK / 0.25));
      if (this.leapK > 0.25) {
        this.hop = 0;
        this.leapState = 'none';
        this.leapT = 6.5;
        const c = this.root.position.clone();
        c.y = w.groundY(c.x, c.z);
        w.spawn(new Shockwave(c));
        w.fx.shake(1.6);
        w.fx.puff(c, 0xffffff, 30, 6, 14);
        w.sfx.play('bigBoom');
        for (let i = 0; i < 4; i++) w.bullets.aimAt(w, 'coal', this.coreMesh.getWorldPosition(new THREE.Vector3()), 55, { damage: 10, gravity: 20 }, 0.35);
      }
    }
    this.body.position.y = this.hop;
  }

  protected presentHint(key: string) {
    return `Shots just bounce off him! When his jaw drops, ${key} to lob a present into his mouth.`;
  }

  protected onPhase(phase: number, w: World) {
    if (phase === 1) {
      w.radio.say('tinsel', 'Cannons are scrap! When his jaw drops, fly high and lob presents into his mouth — follow the dotted arc!', 4.2);
      this.supplyT = 0;
    } else if (phase === 2) {
      w.radio.say('tinsel', 'His chest is open! Blast that glowing core — and watch for the stomp!', 3.6);
      this.fireT = 2;
      this.leapT = 3;
    }
  }
}
