import * as THREE from 'three';
import type { Input } from '../core/Input';
import { G, canvasTexture, giftTexture, glow, mat, part } from '../models/kit';
import type { World, LockTarget } from '../core/World';
import {
  PRESENT_GRAVITY, PRESENT_THROW_SPEED, PRESENT_THROW_UP, predictLanding, stepBallistic, type PredictTarget,
} from './trajectory';

const BOLT_SPEED = 300;
const CHARGE_DELAY = 0.3;
const CHARGE_TIME = 0.75;
const BOMB_RADIUS = 11;
const BOMB_DAMAGE = 12;

/** Rudolph's nose laser: fires for LASER_TIME seconds, then recharges over LASER_RECHARGE. */
export const LASER_TIME = 3;
export const LASER_RECHARGE = 12;
/** Damage per second to everything the beam touches (blasters manage roughly 8-10 per second). */
const LASER_DPS = 25;
const LASER_TICK = 0.1;
const LASER_RANGE = 260;
const LASER_RADIUS = 1.4;

interface Bolt {
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  prev: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  damage: number;
  active: boolean;
}

interface Star {
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  prev: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  target: LockTarget | null;
}

interface Present {
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  spin: THREE.Vector3;
}

const WRAPS: [string, string][] = [
  ['#d4102a', '#f5d020'],
  ['#1f9a49', '#ffffff'],
  ['#1e64c8', '#f5d020'],
  ['#8e2cc9', '#ffffff'],
  ['#f2f2f2', '#d4102a'],
];

function reticleTexture(): THREE.Texture {
  return canvasTexture('reticle', 128, 128, (ctx) => {
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    const a = 18;
    const b = 110;
    const l = 26;
    ctx.beginPath();
    for (const [x, y, dx, dy] of [
      [a, a, 1, 1],
      [b, a, -1, 1],
      [a, b, 1, -1],
      [b, b, -1, -1],
    ]) {
      ctx.moveTo(x, y + dy * l);
      ctx.lineTo(x, y);
      ctx.lineTo(x + dx * l, y);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(64, 64, 5, 0, Math.PI * 2);
    ctx.fillStyle = 'white';
    ctx.fill();
  });
}

function lockTexture(): THREE.Texture {
  return canvasTexture('lock', 128, 128, (ctx) => {
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(64, 64, 46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.moveTo(64 + Math.cos(a) * 34, 64 + Math.sin(a) * 34);
      ctx.lineTo(64 + Math.cos(a) * 60, 64 + Math.sin(a) * 60);
    }
    ctx.stroke();
  });
}

function starShape(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 1.4 : 0.6;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: false });
  g.center();
  return g;
}

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const sparkPos = new THREE.Vector3();
const sparkRed = new THREE.Color(0xff3a3a);
const sparkWhite = new THREE.Color(0xffe0e0);
const up = new THREE.Vector3();

/** Candy-cane blasters, Star Topper charge shot, and present-bombs. */
export class PlayerWeapons {
  bolts: Bolt[] = [];
  stars: Star[] = [];
  presents: Present[] = [];
  shotsFired = 0;
  private cooldown = 0;
  private holdT = 0;
  charge = 0;
  private chargedSfx = false;
  lock: LockTarget | null = null;
  /** Landing ring is over a target right now (used by the HUD/test bot). */
  landingHot = false;
  readonly landingPoint = new THREE.Vector3();
  private muzzleToggle = 0;
  private reticleNear: THREE.Sprite;
  private reticleFar: THREE.Sprite;
  private lockSprite: THREE.Sprite;
  private landing: THREE.Mesh;
  private guide: THREE.Points;
  private guidePos: Float32Array;
  private starGeo = starShape();
  private boltPool: THREE.Object3D[] = [];
  private scene: THREE.Scene;
  /** 1 = ready to fire, drains while firing, then refills. */
  laserCharge = 1;
  /** Seconds of beam left (0 = not firing). */
  laserT = 0;
  private laserTick = 0;
  private stopLaserSound: (() => void) | null = null;
  private beam: THREE.Group;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const rmat = (color: number) =>
      new THREE.SpriteMaterial({ map: reticleTexture(), color, depthTest: false, transparent: true, opacity: 0.9 });
    this.reticleNear = new THREE.Sprite(rmat(0xffffff));
    this.reticleFar = new THREE.Sprite(rmat(0xffffff));
    this.reticleNear.scale.setScalar(2.4);
    this.reticleFar.scale.setScalar(4.2);
    this.reticleNear.renderOrder = this.reticleFar.renderOrder = 100;
    this.lockSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: lockTexture(), color: 0xff3355, depthTest: false, transparent: true }),
    );
    this.lockSprite.renderOrder = 101;
    this.lockSprite.visible = false;
    this.landing = new THREE.Mesh(
      G.torus(2.2, 0.25, 4, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false }),
    );
    this.landing.renderOrder = 99;
    this.guidePos = new Float32Array(40 * 3);
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.BufferAttribute(this.guidePos, 3));
    this.guide = new THREE.Points(
      gg,
      new THREE.PointsMaterial({ color: 0xfff0a0, size: 0.6, transparent: true, opacity: 0.7, depthTest: false }),
    );
    this.guide.frustumCulled = false;
    this.guide.renderOrder = 98;
    scene.add(this.reticleNear, this.reticleFar, this.lockSprite, this.landing, this.guide);

    // nose laser beam: unit cylinder spanning z 0..1, scaled to length and pointed with lookAt
    const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
    beamGeo.translate(0, 0.5, 0);
    beamGeo.rotateX(Math.PI / 2);
    const beamMat = (color: number, opacity: number) =>
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.beam = new THREE.Group();
    const outer = new THREE.Mesh(beamGeo, beamMat(0xff2020, 0.55));
    const core = new THREE.Mesh(beamGeo, beamMat(0xfff0f0, 0.95));
    core.scale.set(0.35, 0.35, 1);
    this.beam.add(outer, core);
    this.beam.visible = false;
    this.beam.renderOrder = 11;
    scene.add(this.beam);
  }

  reset() {
    this.stopLaser();
    this.laserCharge = 1;
    for (const b of this.bolts) this.scene.remove(b.mesh);
    for (const s of this.stars) this.scene.remove(s.mesh);
    for (const p of this.presents) this.scene.remove(p.mesh);
    this.bolts = [];
    this.stars = [];
    this.presents = [];
    this.charge = 0;
    this.holdT = 0;
    this.lock = null;
  }

  update(dt: number, input: Input, w: World) {
    const pl = w.player;
    this.cooldown -= dt;
    const canAct = pl.alive && w.controlsEnabled;

    // ---- blasters & charge ----
    if (canAct && input.firePressed && this.cooldown <= 0) {
      this.fireVolley(w);
      this.holdT = 0;
    }
    if (canAct && input.fire) {
      this.holdT += dt;
      if (this.holdT > CHARGE_DELAY) {
        const before = this.charge;
        this.charge = Math.min(1, this.charge + dt / CHARGE_TIME);
        if (before === 0) w.sfx.play('charge');
        if (this.charge >= 1 && !this.chargedSfx) {
          this.chargedSfx = true;
          w.sfx.play('charged');
        }
        if (this.charge >= 1) {
          const prevLock = this.lock;
          this.lock = w.findLockTarget(pl.pos, pl.aimDir);
          if (this.lock && this.lock !== prevLock) w.sfx.play('lock');
        }
      }
    }
    if (input.fireReleased || !input.fire) {
      if (this.charge >= 1 && canAct) this.fireStar(w);
      this.charge = 0;
      this.holdT = 0;
      this.chargedSfx = false;
      this.lock = null;
    }

    // ---- presents ----
    if (canAct && input.bombPressed) {
      if (this.presents.length > 0) {
        this.explodePresent(0, w);
      } else if (pl.bombs > 0) {
        this.throwPresent(w);
      } else {
        w.sfx.play('deny');
        w.hud.flashBombs();
      }
    }

    this.updateLaser(dt, input, w, canAct);
    this.updateBolts(dt, w);
    this.updateStars(dt, w);
    this.updatePresents(dt, w);
    this.updateReticles(w);
  }

  // ---- Rudolph's nose laser ----

  private updateLaser(dt: number, input: Input, w: World, canAct: boolean) {
    const pl = w.player;
    if (canAct && input.laserPressed && this.laserT <= 0) {
      if (this.laserCharge >= 1) {
        this.laserT = LASER_TIME;
        this.laserTick = 0;
        this.beam.visible = true;
        this.stopLaserSound = w.sfx.laser(LASER_TIME);
      } else {
        w.sfx.play('deny');
        w.hud.flashLaser();
      }
    }
    if (this.laserT > 0) {
      if (!canAct) {
        this.stopLaser();
      } else {
        this.laserT -= dt;
        this.laserCharge = Math.max(0, this.laserT / LASER_TIME);
        this.fireBeam(dt, w);
        if (this.laserT <= 0) this.stopLaser();
      }
    } else if (this.laserCharge < 1) {
      this.laserCharge = Math.min(1, this.laserCharge + dt / LASER_RECHARGE);
      if (this.laserCharge >= 1 && pl.alive) {
        w.sfx.play('charged');
        w.hud.toast("Rudolph's nose laser is ready!");
      }
    }
    pl.model.setNoseGlow(this.laserT > 0 ? 1 : this.laserCharge >= 1 ? 0.25 + Math.sin(w.time * 5) * 0.2 : 0);
  }

  private stopLaser() {
    this.laserT = 0;
    this.beam.visible = false;
    this.stopLaserSound?.();
    this.stopLaserSound = null;
  }

  private fireBeam(dt: number, w: World) {
    const pl = w.player;
    const start = pl.model.nose.getWorldPosition(tmp);
    const end = tmp2.copy(start).addScaledVector(pl.aimDir, LASER_RANGE);
    this.beam.position.copy(start);
    this.beam.lookAt(end);
    const width = 0.95 + Math.sin(w.time * 55) * 0.2;
    this.beam.scale.set(width, width, LASER_RANGE);
    w.fx.trail(start, 0xff3030, 3.2, 0.12);
    // sparks streaming down the beam so it reads as a beam even seen end-on from the chase camera
    for (let i = 0; i < 8; i++) {
      const k = Math.pow(Math.random(), 1.6) * LASER_RANGE * 0.7;
      sparkPos.copy(start).addScaledVector(pl.aimDir, k);
      const v = pl.aimDir;
      w.fx.glow.spawn(
        sparkPos.x + (Math.random() - 0.5) * 1.2, sparkPos.y + (Math.random() - 0.5) * 1.2, sparkPos.z + (Math.random() - 0.5) * 1.2,
        v.x * 120, v.y * 120, v.z * 120, i % 3 === 0 ? sparkWhite : sparkRed, 1.1 + Math.random(), 0.18, 0, 0, -0.6,
      );
    }
    w.fx.shake(0.12);
    this.laserTick -= dt;
    if (this.laserTick <= 0) {
      this.laserTick += LASER_TICK;
      for (const hit of w.beamDamage(start, end, LASER_RADIUS, LASER_DPS * LASER_TICK)) {
        w.fx.sparks(hit, 0xff5040, 6, 14, 0.6);
      }
    }
  }

  private fireVolley(w: World) {
    const pl = w.player;
    this.cooldown = 0.075;
    const m = pl.model;
    m.root.updateMatrixWorld();
    const dirs: { muzzle: number; yaw: number }[] = [];
    if (pl.gunLevel === 0) {
      dirs.push({ muzzle: this.muzzleToggle, yaw: 0 });
      this.muzzleToggle ^= 1;
    } else if (pl.gunLevel === 1) {
      dirs.push({ muzzle: 0, yaw: 0 }, { muzzle: 1, yaw: 0 });
    } else {
      dirs.push({ muzzle: 0, yaw: 0.07 }, { muzzle: 2, yaw: 0 }, { muzzle: 1, yaw: -0.07 });
    }
    up.copy(pl.frame.up);
    for (const d of dirs) {
      const origin =
        d.muzzle === 2
          ? tmp.copy(pl.pos).addScaledVector(pl.aimDir, 2).addScaledVector(up, 1)
          : tmp.copy(m.muzzles[d.muzzle]).applyMatrix4(m.body.matrixWorld);
      const dir = tmp2.copy(pl.aimDir);
      if (d.yaw) dir.applyAxisAngle(up, d.yaw);
      this.spawnBolt(origin, dir, pl.speed * pl.speedMul, pl.gunLevel >= 2 ? 1 : 1.2);
    }
    this.shotsFired += dirs.length;
    w.stats.shots += dirs.length;
    w.sfx.play('shoot');
  }

  private spawnBolt(origin: THREE.Vector3, dir: THREE.Vector3, inherit: number, damage: number) {
    let mesh = this.boltPool.pop();
    if (!mesh) {
      const g = new THREE.Group();
      g.add(part(G.cyl(0.22, 0.22, 2.6, 6), glow(0xff2a4a, 1.8), 0, 0, 0, Math.PI / 2, 0, 0));
      g.add(part(G.cyl(0.12, 0.12, 2.7, 6), glow(0xffffff, 2.2), 0, 0, 0, Math.PI / 2, 0, 0));
      mesh = g;
    }
    mesh.visible = true;
    this.scene.add(mesh);
    const pos = origin.clone();
    const vel = dir.clone().multiplyScalar(BOLT_SPEED + inherit);
    mesh.position.copy(pos);
    mesh.lookAt(tmp2.copy(pos).add(vel));
    this.bolts.push({ mesh, pos, prev: pos.clone(), vel, life: 1.1, damage, active: true });
  }

  private updateBolts(dt: number, w: World) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      b.prev.copy(b.pos);
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos);
      let dead = b.life <= 0;
      if (!dead && w.projectileHit(b.prev, b.pos, 0.6, b.damage, 'bolt')) {
        dead = true;
        w.stats.shotsHit++;
      }
      if (!dead && b.pos.y < w.groundY(b.pos.x, b.pos.z)) {
        dead = true;
        w.fx.puff(b.pos, w.level.id === 2 ? 0xdff4ff : 0xf0f6ff, 3, 1, 3);
      }
      if (dead) {
        this.scene.remove(b.mesh);
        this.boltPool.push(b.mesh);
        this.bolts[i] = this.bolts[this.bolts.length - 1];
        this.bolts.pop();
      }
    }
  }

  private fireStar(w: World) {
    const pl = w.player;
    const mesh = part(this.starGeo, glow(0xffd84a, 2.4));
    const pos = pl.pos.clone().addScaledVector(pl.frame.up, 1.5).addScaledVector(pl.aimDir, 3);
    const vel = pl.aimDir.clone().multiplyScalar(170 + pl.speed);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.stars.push({ mesh, pos, prev: pos.clone(), vel, life: 3, target: this.lock });
    w.sfx.play('star');
    w.stats.shots++;
  }

  private updateStars(dt: number, w: World) {
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const s = this.stars[i];
      s.life -= dt;
      if (s.target && s.target.alive()) {
        const speed = s.vel.length();
        const desired = tmp.subVectors(s.target.pos, s.pos).normalize().multiplyScalar(speed);
        s.vel.lerp(desired, Math.min(1, dt * 7)).setLength(speed);
      }
      s.prev.copy(s.pos);
      s.pos.addScaledVector(s.vel, dt);
      s.mesh.position.copy(s.pos);
      s.mesh.rotation.z += dt * 12;
      w.fx.trail(s.pos, 0xffe27a, 1.6, 0.35);
      let dead = s.life <= 0;
      if (!dead && w.projectileHit(s.prev, s.pos, 1.6, 10, 'star')) {
        dead = true;
        w.stats.shotsHit++;
        w.fx.sparks(s.pos, 0xffe27a, 20, 20, 0.8);
        w.areaDamage(s.pos, 6, 3, 'star');
      }
      if (!dead && s.pos.y < w.groundY(s.pos.x, s.pos.z)) dead = true;
      if (dead) {
        this.scene.remove(s.mesh);
        this.stars[i] = this.stars[this.stars.length - 1];
        this.stars.pop();
      }
    }
  }

  /** Throw origin + velocity; shared by the real throw and the landing predictor. */
  private throwState(w: World, p: THREE.Vector3, v: THREE.Vector3) {
    const pl = w.player;
    p.copy(pl.pos).addScaledVector(pl.frame.up, 1.6);
    v.copy(pl.frame.fwd)
      .multiplyScalar(pl.speed * pl.speedMul)
      .addScaledVector(pl.aimDir, PRESENT_THROW_SPEED)
      .addScaledVector(pl.frame.up, PRESENT_THROW_UP);
  }

  private throwPresent(w: World) {
    const pl = w.player;
    pl.bombs--;
    const [bg, rb] = WRAPS[(Math.random() * WRAPS.length) | 0];
    const g = new THREE.Group();
    g.add(part(G.box(1.6, 1.6, 1.6), mat(0xffffff, { map: giftTexture(bg, rb) })));
    g.add(part(G.torus(0.35, 0.12, 4, 8), mat(0xf5d020, { emissive: 0x6a5000 }), 0, 0.95, 0, 0, 0, 0));
    g.add(part(G.torus(0.35, 0.12, 4, 8), mat(0xf5d020, { emissive: 0x6a5000 }), 0, 0.95, 0, 0, Math.PI / 2, 0));
    const pos = new THREE.Vector3();
    const vel = new THREE.Vector3();
    this.throwState(w, pos, vel);
    g.position.copy(pos);
    this.scene.add(g);
    this.presents.push({
      mesh: g,
      pos,
      vel,
      life: 5,
      spin: new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3),
    });
    w.sfx.play('throw');
    w.stats.bombsThrown++;
  }

  private updatePresents(dt: number, w: World) {
    for (let i = this.presents.length - 1; i >= 0; i--) {
      const p = this.presents[i];
      p.life -= dt;
      // gentle assist toward bomb targets that are very close (feels fair, keeps it a skill)
      const assist = w.bombAssist(p.pos, 9);
      if (assist) {
        const want = tmp.subVectors(assist, p.pos).normalize().multiplyScalar(p.vel.length());
        p.vel.lerp(want, Math.min(1, dt * 3));
      }
      stepBallistic(p.pos, p.vel, PRESENT_GRAVITY, dt);
      p.mesh.position.copy(p.pos);
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      p.mesh.rotation.z += p.spin.z * dt;
      if (Math.random() < 0.6) w.fx.trail(p.pos, 0xfff0a0, 0.7, 0.4);

      if (w.chimneyCatch(p.pos)) {
        this.scene.remove(p.mesh);
        this.presents.splice(i, 1);
        continue;
      }
      const gy = w.groundY(p.pos.x, p.pos.z);
      if (p.life <= 0 || p.pos.y <= gy || w.presentContact(p.pos, 1.2)) {
        if (p.pos.y < gy) p.pos.y = gy;
        this.explodePresent(i, w);
      }
    }
  }

  private explodePresent(i: number, w: World) {
    const p = this.presents[i];
    this.scene.remove(p.mesh);
    this.presents.splice(i, 1);
    w.fx.explosion(p.pos, 2.2);
    w.fx.confetti(p.pos, 70, 22);
    w.fx.ring(p.pos, BOMB_RADIUS * 1.6, 0.45);
    w.fx.shake(0.5);
    w.sfx.play('bigBoom');
    if (w.level.id === 2 && p.pos.y < w.groundY(p.pos.x, p.pos.z) + 2) {
      w.fx.splash(p.pos, 1.4);
      w.sfx.play('splash');
    }
    w.areaDamage(p.pos, BOMB_RADIUS, BOMB_DAMAGE, 'bomb');
  }

  private predTargets: PredictTarget[] = [];
  private updateReticles(w: World) {
    const pl = w.player;
    const show = pl.alive && w.controlsEnabled;
    this.reticleNear.visible = this.reticleFar.visible = show;
    const charged = this.charge >= 1;
    const col = charged ? 0xffd84a : this.charge > 0 ? 0xffe9a0 : 0xffffff;
    (this.reticleNear.material as THREE.SpriteMaterial).color.set(col);
    (this.reticleFar.material as THREE.SpriteMaterial).color.set(charged && this.lock ? 0xff4a6a : col);
    this.reticleNear.position.copy(pl.pos).addScaledVector(pl.aimDir, 32);
    this.reticleFar.position.copy(pl.pos).addScaledVector(pl.aimDir, 62);
    const s = 1 + (charged ? Math.sin(w.time * 20) * 0.08 : 0);
    this.reticleNear.scale.setScalar(2.4 * s);
    this.reticleFar.scale.setScalar(4.2 * s);

    if (this.lock && this.lock.alive()) {
      this.lockSprite.visible = true;
      this.lockSprite.position.copy(this.lock.pos);
      const dist = pl.pos.distanceTo(this.lock.pos);
      this.lockSprite.scale.setScalar(Math.max(4, dist * 0.06));
      this.lockSprite.material.rotation = w.time * 3;
    } else this.lockSprite.visible = false;

    // landing predictor for presents
    const showLanding = show && pl.bombs > 0 && this.presents.length === 0;
    this.landing.visible = this.guide.visible = showLanding;
    this.landingHot = false;
    if (!showLanding) return;
    const p0 = tmp.set(0, 0, 0);
    const v0 = tmp2.set(0, 0, 0);
    this.throwState(w, p0, v0);
    w.bombTargets(this.predTargets);
    const pred = predictLanding(p0, v0, PRESENT_GRAVITY, w.groundY, this.predTargets, 4, 1 / 45, 3);
    this.landing.position.set(pred.x, pred.y + 0.4, pred.z);
    this.landingPoint.set(pred.x, pred.y, pred.z);
    if (pred.target >= 0) {
      this.landing.rotation.set(0, 0, 0);
      this.landing.lookAt(pl.pos);
    } else this.landing.rotation.set(Math.PI / 2, 0, 0);
    const hot = pred.target >= 0 || w.anyBombTargetNear(pred, BOMB_RADIUS * 0.8);
    this.landingHot = hot;
    const lm = this.landing.material as THREE.MeshBasicMaterial;
    lm.color.set(hot ? 0x3dff7a : 0xffffff);
    const k = 1 + Math.sin(w.time * 8) * 0.08;
    this.landing.scale.setScalar(hot ? 1.5 * k : 1.2);
    const n = Math.min(40, pred.path.length);
    for (let i = 0; i < 40; i++) {
      const q = pred.path[Math.min(i, n - 1)] ?? pred;
      this.guidePos[i * 3] = q.x;
      this.guidePos[i * 3 + 1] = q.y;
      this.guidePos[i * 3 + 2] = q.z;
    }
    this.guide.geometry.setDrawRange(0, n);
    (this.guide.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.guide.material as THREE.PointsMaterial).color.set(hot ? 0x3dff7a : 0xfff0a0);
  }
}
