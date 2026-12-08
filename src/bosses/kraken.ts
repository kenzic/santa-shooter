import * as THREE from 'three';
import { Boss, type BossPart } from './Boss';
import { Entity } from '../entities/Entity';
import { Pickup } from '../entities/enemies/common';
import { G, glow, mat, part } from '../models/kit';
import { seaHeight } from '../env/ocean';
import type { World } from '../core/World';

const SKIN = 0x7a2440;
const SKIN_DARK = 0x4a1228;
const SPOT = 0xa8446a;
const SEGMENTS = 9;
const SEG_LEN = 3.7;
const HEAD_SCALE = 1.8;

/** One tentacle: a chain of spheres posed procedurally each frame. */
class Tentacle {
  readonly root = new THREE.Group();
  readonly segs: THREE.Object3D[] = [];
  readonly tip: THREE.Object3D;
  readonly sucker: THREE.Mesh;
  /** horizontal direction the tentacle leans toward (radians about Y, boss-local) */
  yaw: number;
  lean = 0.25;
  curl = 0.14;
  /** 0 = fully submerged, 1 = fully raised */
  rise = 0;
  alive = true;
  swat = 0;
  swatState: 'idle' | 'raise' | 'slam' | 'recover' = 'idle';
  private phase = Math.random() * 6;

  constructor(x: number, z: number, public restYaw: number, withSucker: boolean) {
    this.yaw = restYaw;
    this.root.position.set(x, 0, z);
    for (let i = 0; i < SEGMENTS; i++) {
      const r = 2.9 - (i / (SEGMENTS - 1)) * 1.9;
      const seg = new THREE.Group();
      seg.add(part(G.sphere(r, 9, 7), mat(i % 2 ? SKIN : SKIN_DARK)));
      // pale suckers along the inside of the curl
      seg.add(part(G.sphere(r * 0.38, 6, 4), mat(0xf2c6d6), 0, 0, r * 0.82));
      this.root.add(seg);
      this.segs.push(seg);
    }
    this.tip = this.segs[SEGMENTS - 1];
    this.sucker = part(G.sphere(1.5, 8, 6), withSucker ? glow(0xffa6e8, 2.4) : mat(0xf2c6d6), 0, 0.6, 0.9);
    this.tip.add(this.sucker);
  }

  pose(t: number, sink: number) {
    const h = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const p = new THREE.Vector3(0, -sink, 0);
    for (let i = 0; i < SEGMENTS; i++) {
      const theta = this.lean + i * (this.curl + 0.06 * Math.sin(t * 1.7 + this.phase + i * 0.45));
      const seg = this.segs[i];
      seg.position.copy(p);
      // the "inside" of the curl (where suckers are) faces along h
      seg.lookAt(this.root.localToWorld(new THREE.Vector3().copy(p).add(h)));
      p.addScaledVector(h, Math.sin(theta) * SEG_LEN).y += Math.cos(theta) * SEG_LEN;
    }
  }
}

/** Iceberg chunk hurled by the Kraken: shoot it, or roll through it. */
class IceChunk extends Entity {
  constructor(from: THREE.Vector3, vel: THREE.Vector3) {
    super(part(G.dodeca(2.4), mat(0xcbeaff, { emissive: 0x2a5a80, emissiveIntensity: 0.4 })));
    this.pos.copy(from);
    this.vel.copy(vel);
    this.radius = 2.7;
    this.hp = this.maxHp = 3;
    this.score = 120;
    this.contactDamage = 14;
    this.facing = 'none';
  }
  isBehind(w: World) {
    return this.t > 6 || this.pos.clone().sub(w.player.pos).dot(w.player.frame.fwd) < -30;
  }
  update(dt: number, w: World) {
    this.vel.y -= 6 * dt;
    this.obj.rotation.x += dt * 3;
    this.obj.rotation.z += dt * 2;
    super.update(dt, w);
    if (this.pos.y < seaHeight(this.pos.x, this.pos.z)) {
      this.alive = false;
      w.fx.splash(this.pos, 1);
    }
  }
  touchPlayer(w: World) {
    this.alive = false;
    w.fx.sparks(this.pos, 0xcbeaff, 16, 16, 0.8);
    w.fx.puff(this.pos, 0xffffff, 8, 2, 6);
    if (w.player.rolling) {
      w.sfx.play('deflect');
      w.addScore(150, this.pos);
      return false;
    }
    w.sfx.play('boom');
    return true;
  }
  die(w: World) {
    w.fx.sparks(this.pos, 0xcbeaff, 18, 18, 0.8);
    w.fx.puff(this.pos, 0xffffff, 10, 2, 8);
    w.sfx.play('hit');
    w.onKill(this);
  }
}

export class Kraken extends Boss {
  private head = new THREE.Group();
  private tentacles: Tentacle[] = [];
  private arms: Tentacle[] = [];
  private upperBeak: THREE.Object3D;
  private lowerBeak: THREE.Object3D;
  private beakGlow: THREE.Mesh;
  private eye: THREE.Group;
  private lids: THREE.Object3D[] = [];
  private headY = -30;
  private beakOpen = 0;
  private lidOpen = 0;
  private cycle = 0;
  private swatT = 4;
  private inkT = 3;
  private throwT = 3;
  private supplyT = 0;
  private throwSide = 0;
  private side = 0;

  constructor(w: World) {
    super('The Kraken', [
      { id: 'suckerA', hp: 14, phase: 0 },
      { id: 'suckerB', hp: 14, phase: 0 },
      { id: 'suckerC', hp: 14, phase: 0 },
      { id: 'suckerD', hp: 14, phase: 0 },
      { id: 'beak', hp: 36, phase: 1 },
      { id: 'eye', hp: 60, phase: 2 },
    ]);
    this.local = { d: 110, x: 0, y: -24 };
    this.root.add(this.head);
    const h = this.head;
    h.scale.setScalar(HEAD_SCALE);

    // mantle + face
    h.add(part(G.sphere(13, 14, 10), mat(SKIN), 0, 12, -5, -0.25, 0, 0, 1, 1.5, 1.1));
    h.add(part(G.sphere(10.5, 12, 9), mat(SKIN_DARK), 0, 0, 2));
    for (let i = 0; i < 9; i++) {
      const a = i * 2.3;
      h.add(part(G.sphere(1.4 + (i % 3) * 0.6, 6, 4), mat(SPOT), Math.cos(a) * 10, 10 + (i % 4) * 4, -5 + Math.sin(a) * 9));
    }
    // side eyes (decorative)
    for (const s of [-1, 1]) {
      h.add(part(G.sphere(1.6, 8, 6), glow(0xffd23a, 0.8), s * 7.5, 4, 9.0));
      h.add(part(G.box(0.6, 2.6, 0.6), mat(0x111111), s * 7.5, 4, 10.7));
    }
    // great central eye (weak point in phase 3) with lids
    const eye = new THREE.Group();
    eye.position.set(0, 6, 9.5);
    eye.add(part(G.sphere(4.2, 14, 10), glow(0xfff0b0, 1.2)));
    eye.add(part(G.sphere(2.6, 12, 8), glow(0xff8a1a, 2.2), 0, 0, 2.2));
    eye.add(part(G.box(0.9, 4.2, 0.6), mat(0x0a0a0a), 0, 0, 4.25));
    h.add(eye);
    this.eye = eye;
    // eyelids: an upper and a lower hemisphere that swing back to reveal the eye
    const lidGeo = new THREE.SphereGeometry(4.7, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    for (const s of [1, -1]) {
      const lid = new THREE.Group();
      lid.position.set(0, 6, 9.5);
      const m = new THREE.Mesh(lidGeo, mat(SKIN_DARK, { side: THREE.DoubleSide }));
      if (s < 0) m.rotation.x = Math.PI;
      lid.add(m);
      lid.userData.s = s;
      h.add(lid);
      this.lids.push(lid);
    }
    // beak
    const beakRoot = new THREE.Group();
    beakRoot.position.set(0, -5, 10);
    this.beakGlow = part(G.sphere(2.8, 10, 8), glow(0xff3a5a, 2.4), 0, 0, -0.5) as THREE.Mesh;
    beakRoot.add(this.beakGlow);
    const upper = new THREE.Group();
    upper.add(part(G.cone(3.2, 6, 6), mat(0x2a2018), 0, 0.8, 2.6, Math.PI / 2 + 0.25, 0, 0));
    const lower = new THREE.Group();
    lower.add(part(G.cone(2.6, 5, 6), mat(0x3a2a20), 0, -0.8, 2.2, Math.PI / 2 - 0.25, 0, 0));
    beakRoot.add(upper, lower);
    h.add(beakRoot);
    this.upperBeak = upper;
    this.lowerBeak = lower;

    // four sucker tentacles reaching toward the sleigh (phase 1)
    const spots: [number, number, number][] = [
      [-22, 36, Math.PI / 2],
      [22, 36, -Math.PI / 2],
      [-13, 56, Math.PI / 2],
      [13, 56, -Math.PI / 2],
    ];
    const ids = ['suckerA', 'suckerB', 'suckerC', 'suckerD'];
    spots.forEach(([x, z, yaw], i) => {
      const t = new Tentacle(x, z, yaw, true);
      this.root.add(t.root);
      this.tentacles.push(t);
      this.addPart(ids[i], t.sucker, 2.4, false, () => t.rise > 0.8, null);
      for (const s of t.segs) this.addArmor(s, 2.2, () => t.alive && t.rise > 0.5);
    });
    // two arms that stay for the later phases and throw iceberg chunks
    for (const s of [-1, 1]) {
      const a = new Tentacle(s * 34, 16, s < 0 ? Math.PI / 2 + 0.4 : -Math.PI / 2 - 0.4, false);
      a.lean = 0.15;
      this.root.add(a.root);
      this.arms.push(a);
      for (const seg of a.segs) this.addArmor(seg, 2.1, () => a.rise > 0.5);
    }

    this.addPart('beak', this.beakGlow, 5.5, true, () => this.beakOpen > 0.6, null);
    this.addPart('eye', eye.children[0], 7.5, false, () => this.lidOpen > 0.8, null);
    const mantle = new THREE.Object3D();
    mantle.position.set(0, 14, -6);
    h.add(mantle);
    this.addArmor(mantle, 14 * HEAD_SCALE);
    const face = new THREE.Object3D();
    face.position.set(0, 0, 2);
    h.add(face);
    this.addArmor(face, 9.5 * HEAD_SCALE, () => this.beakOpen < 0.6 || this.core.phase !== 1);
    void w;
  }

  protected behave(dt: number, w: World) {
    const t = this.t;
    const phase = this.core.phase;
    this.side += dt;

    if (this.state === 'intro') {
      for (const tt of this.tentacles) tt.rise = Math.min(1, tt.rise + dt * 0.45);
      if (t < 0.1) {
        w.sfx.play('roar');
        w.fx.shake(1.2);
      }
      if (Math.random() < 0.2) {
        const tt = this.tentacles[Math.floor(Math.random() * 4)];
        w.fx.splash(tt.root.getWorldPosition(new THREE.Vector3()), 0.5);
      }
      if (t > 0.6 && t < 0.7) w.radio.say('tinsel', "It's the KRAKEN! Shoot the glowing suckers on its tentacles!", 3.4);
      if (t > 3.2) this.state = 'fight';
    }

    // drift and bob
    this.local.x = Math.sin(this.side * 0.35) * 5;
    this.local.d = 110 + Math.sin(this.side * 0.25) * 6;
    const targetHead = phase === 0 ? -30 : phase === 1 ? 15 : 22;
    this.headY += (targetHead - this.headY) * Math.min(1, dt * 0.8);
    this.head.position.y = this.headY + Math.sin(t * 1.1) * 0.8;
    this.head.rotation.z = Math.sin(t * 0.6) * 0.05;

    // ---- tentacles ----
    for (const tt of this.tentacles) {
      if (!tt.alive) tt.rise = Math.max(0, tt.rise - dt * 0.6);
      this.updateSwat(tt, dt);
      tt.pose(t, (1 - tt.rise) * 36);
    }
    for (const a of this.arms) {
      a.rise = phase >= 1 ? Math.min(1, a.rise + dt * 0.5) : 0;
      a.curl = 0.12 + Math.sin(t * 0.8) * 0.04;
      a.pose(t, (1 - a.rise) * 36);
    }
    if (this.state !== 'fight') return;

    if (phase === 0) {
      this.swatT -= dt;
      if (this.swatT <= 0) {
        const live = this.tentacles.filter((x) => x.alive && x.swatState === 'idle');
        const pick = live[Math.floor(Math.random() * live.length)];
        if (pick) {
          pick.swatState = 'raise';
          pick.swat = 0;
          w.sfx.play('roar', 0.4);
        }
        this.swatT = 2.4 + Math.random() * 1.2;
      }
      this.inkT -= dt;
      if (this.inkT <= 0) {
        this.inkT = 3.2;
        const tip = this.tentacles.find((x) => x.alive)?.tip.getWorldPosition(new THREE.Vector3());
        if (tip) w.bullets.aimAt(w, 'ink', tip, 62, { damage: 6, effect: 'ink' }, 0.06);
      }
    }

    if (phase === 1) {
      this.cycle += dt;
      const c = this.cycle % 5.4;
      const open = c > 2.2;
      this.beakOpen += ((open ? 1 : 0) - this.beakOpen) * Math.min(1, dt * 6);
      this.inkT -= dt;
      if (!open && this.inkT <= 0) {
        this.inkT = 1.3;
        const from = this.beakGlow.getWorldPosition(new THREE.Vector3());
        for (let i = 0; i < 3; i++) w.bullets.aimAt(w, 'ink', from, 58, { damage: 8, effect: 'ink', gravity: 6 }, 0.18);
        w.sfx.play('splash', 0.6);
      }
      this.supplyT -= dt;
      if (this.supplyT <= 0 && w.player.bombs < 2) {
        this.supplyT = 7;
        const p = new Pickup('sack');
        const d = w.player.d + 140;
        w.rail.toWorld(d, w.player.x * 0.5, w.player.y * 0.5 + 3, p.pos);
        p.anchorD = d;
        w.spawn(p);
        w.radio.say('mrs', 'Catch, dear! More presents for that beak!', 2.4);
      }
    } else {
      this.beakOpen += (0 - this.beakOpen) * Math.min(1, dt * 5);
    }
    this.upperBeak.rotation.x = -this.beakOpen * 0.55;
    this.lowerBeak.rotation.x = this.beakOpen * 0.55;
    (this.beakGlow.material as THREE.MeshLambertMaterial).emissiveIntensity = 1 + this.beakOpen * 2;

    if (phase === 2) {
      this.lidOpen = Math.min(1, this.lidOpen + dt * 0.8);
      this.throwT -= dt;
      if (this.throwT <= 0) {
        this.throwT = 2.2;
        const arm = this.arms[this.throwSide++ % 2];
        const from = arm.tip.getWorldPosition(new THREE.Vector3());
        const target = w.player.pos.clone().addScaledVector(w.player.velocity, 1.0);
        const vel = target.sub(from).normalize().multiplyScalar(72);
        vel.y += 4;
        w.spawn(new IceChunk(from, vel));
        w.sfx.play('throw');
      }
      this.inkT -= dt;
      if (this.inkT <= 0) {
        this.inkT = 4.5;
        const from = this.beakGlow.getWorldPosition(new THREE.Vector3());
        for (let i = 0; i < 4; i++) w.bullets.aimAt(w, 'ink', from, 60, { damage: 8, effect: 'ink' }, 0.25);
      }
      // the eye tracks the sleigh
      this.eye.lookAt(w.player.pos);
    }
    for (const lid of this.lids) {
      const s = lid.userData.s as number;
      lid.rotation.x = -s * (0.12 + this.lidOpen * 1.2);
    }
  }

  private updateSwat(tt: Tentacle, dt: number) {
    const towardLane = tt.restYaw;
    if (tt.swatState === 'idle') {
      tt.lean += (0.25 - tt.lean) * Math.min(1, dt * 2);
      tt.curl += (0.14 - tt.curl) * Math.min(1, dt * 2);
      tt.yaw = towardLane + Math.sin(this.t * 0.7 + tt.restYaw) * 0.35;
      (tt.sucker.material as THREE.MeshLambertMaterial).emissiveIntensity = 2.4;
      return;
    }
    tt.swat += dt;
    if (tt.swatState === 'raise') {
      // rear up straight and glow: the telegraph
      tt.lean += (-0.15 - tt.lean) * Math.min(1, dt * 4);
      tt.curl += (0.03 - tt.curl) * Math.min(1, dt * 4);
      if (tt.swat > 0.9) {
        tt.swatState = 'slam';
        tt.swat = 0;
      }
    } else if (tt.swatState === 'slam') {
      tt.lean += (1.35 - tt.lean) * Math.min(1, dt * 7);
      tt.curl += (0.06 - tt.curl) * Math.min(1, dt * 5);
      tt.yaw = towardLane + Math.sin(tt.swat * 5) * 0.4;
      if (tt.swat > 0.8) {
        tt.swatState = 'recover';
        tt.swat = 0;
      }
    } else if (tt.swatState === 'recover') {
      tt.lean += (0.25 - tt.lean) * Math.min(1, dt * 2);
      if (tt.swat > 1.2) tt.swatState = 'idle';
    }
  }

  protected onPartDestroyed(p: BossPart, w: World) {
    super.onPartDestroyed(p, w);
    const idx = ['suckerA', 'suckerB', 'suckerC', 'suckerD'].indexOf(p.id);
    if (idx >= 0) {
      const tt = this.tentacles[idx];
      tt.alive = false;
      tt.sucker.visible = false;
      w.fx.splash(tt.root.getWorldPosition(new THREE.Vector3()), 1.5);
    }
  }

  protected presentHint(key: string) {
    return `Shots can't hurt that beak! When it opens, ${key} to drop a present right in.`;
  }

  protected onPhase(phase: number, w: World) {
    if (phase === 1) {
      w.radio.say('tinsel', "Its head's coming up! When that beak opens, drop presents right in!", 3.6);
      this.cycle = 0;
      this.supplyT = 0;
      this.inkT = 2;
      w.sfx.play('roar');
    } else if (phase === 2) {
      w.radio.say('dasher', "That eye! Shoot the eye — and roll through those flying icebergs!", 3.6);
      this.throwT = 2.5;
      this.inkT = 3;
      w.sfx.play('roar');
    }
  }

  protected updateDying(dt: number, w: World) {
    this.headY -= dt * 6;
    this.head.position.y = this.headY;
    for (const a of this.arms) {
      a.rise = Math.max(0, a.rise - dt * 0.5);
      a.pose(this.t, (1 - a.rise) * 36);
    }
    if (Math.random() < dt * 6) w.fx.splash(this.root.position, 2);
    super.updateDying(dt, w);
  }
}
