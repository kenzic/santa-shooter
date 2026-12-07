import * as THREE from 'three';
import type { World } from './World';
import type { Input } from './Input';

const rel = new THREE.Vector3();

/**
 * Test autopilot (enable with ?bot). Steers toward targets, dodges obstacles, taps fire,
 * throws presents when the landing ring is green and rolls when shots get close.
 * Used to smoke-test that missions are completable; not part of normal play.
 */
export class Bot {
  private fireT = 0;
  private logT = 0;
  private bombT = 0;
  private t = 0;

  drive(w: World, input: Input, dt: number) {
    const pl = w.player;
    this.fireT -= dt;
    this.logT -= dt;
    this.bombT -= dt;
    if (!pl.alive) return;
    const f = pl.frame;
    const local = (p: THREE.Vector3) => {
      rel.subVectors(p, pl.pos);
      return { d: rel.dot(f.fwd), x: rel.dot(f.right) + pl.x, y: rel.dot(f.up) + pl.y };
    };

    // target: boss weak point or nearest enemy ahead
    let tx = 0;
    let ty = 2;
    let best = Infinity;
    const consider = (p: THREE.Vector3) => {
      const l = local(p);
      if (l.d < 15 || l.d > 220) return;
      const score = l.d + Math.abs(l.x - pl.x) * 2;
      if (score < best) {
        best = score;
        tx = l.x;
        ty = Math.max(pl.box.yMin + 4, Math.min(pl.box.yMax, l.y));
      }
    };
    if (w.boss) for (const p of w.boss.parts) if (w.boss.core.active(p.id) && !p.bombOnly) consider(p.pos);
    for (const e of w.entities) if (e.alive && e.team === 'enemy' && e.shootable && !e.bombOnly && !e.ground) consider(e.pos);
    if (w.boss) {
      // during bomb-only phases fly high so lobbed presents can reach
      const bombPhase = w.boss.parts.some((p) => p.bombOnly && w.boss!.core.active(p.id));
      if (bombPhase) {
        ty = pl.box.yMax - 1;
        tx = local(w.boss.root.position).x;
      }
    }

    // dodge obstacles and incoming bullets
    let avoidX = 0;
    let avoidY = 0;
    for (const e of w.entities) {
      if (!e.alive || !e.solid || e.team === 'pickup') continue;
      const pts = e.boxes.length ? e.boxes.map((b) => new THREE.Vector3(b.cx, b.cy, b.cz)) : [e.pos];
      for (const p of pts) {
        const l = local(p);
        if (l.d < -5 || l.d > 70) continue;
        const half = e.boxes.length ? Math.max(...e.boxes.map((b) => Math.max(b.hx, b.hz))) + 4 : e.radius + 4;
        if (Math.abs(l.x - pl.x) < half) avoidX += (pl.x >= l.x ? 1 : -1) * (1 - l.d / 80) * 2;
        if (e.boxes.length && e.boxes.some((b) => b.hy < 4) && Math.abs(l.y - pl.y) < 6) avoidY -= 1.5;
      }
    }
    let incoming = false;
    for (const b of w.bullets.list) {
      const l = local(b.pos);
      if (l.d > -2 && l.d < 25 && Math.abs(l.x - pl.x) < 5 && Math.abs(l.y - pl.y) < 5) incoming = true;
    }
    if (incoming) input.rollRight = true;

    // chimney runs: line up over an undelivered chimney and sweep the aim until the ring goes green
    let chimneyRun = false;
    if (!w.boss && pl.bombs > 0) {
      for (const c of w.chimneys) {
        if (c.delivered) continue;
        const l = local(c.pos);
        if (l.d > 50 && l.d < 220) {
          tx = l.x;
          chimneyRun = true;
          break;
        }
      }
    }
    this.t += dt;
    const bombPhase = !!w.boss && w.boss.parts.some((p) => p.bombOnly && w.boss!.core.active(p.id));
    const sx = (tx - pl.x) * 0.15 + avoidX;
    const sy = bombPhase || chimneyRun ? 0.2 + Math.sin(this.t * 1.7) * 0.8 : (ty - pl.y) * 0.15 + avoidY;
    input.touchX = Math.max(-1, Math.min(1, sx));
    input.touchY = Math.max(-1, Math.min(1, sy));
    input.steerX = input.touchX;
    input.steerY = input.touchY;

    // light up Rudolph's nose for bosses and busy stretches
    if (w.weapons.laserCharge >= 1 && w.weapons.laserT <= 0) {
      const busy = w.entities.filter((e) => e.alive && e.team === 'enemy' && !e.bombOnly && local(e.pos).d > 10 && local(e.pos).d < 200).length;
      if ((w.boss && w.boss.state === 'fight') || busy >= 4) input.laserPressed = true;
    }
    if (this.fireT <= 0) {
      this.fireT = 0.11;
      input.firePressed = true;
    }
    // in chimney levels, save presents for chimneys (and bosses)
    let wantBomb = w.weapons.landingHot;
    if (!w.boss && w.chimneys.length > 0) {
      const lp = w.weapons.landingPoint;
      wantBomb = w.chimneys.some((c) => !c.delivered && Math.hypot(c.pos.x - lp.x, c.pos.z - lp.z) < c.radius * 0.85);
    }
    if (this.bombT <= 0 && pl.bombs > 0 && wantBomb) {
      this.bombT = 0.8;
      input.bombPressed = true;
    }

    if (this.logT <= 0) {
      this.logT = 5;
      console.log(
        `[bot] d=${Math.round(pl.d)} hp=${Math.round(pl.hp)} lives=${w.lives} score=${w.stats.score} hits=${w.stats.hits} ` +
          `sec=${w.stats.secondary} bombs=${pl.bombs} phase=${w.phase}` +
          (w.boss ? ` boss=${w.boss.core.phase}/${w.boss.core.phaseCount} hp=${w.boss.core.fraction().toFixed(2)}` : ''),
      );
    }
  }
}
