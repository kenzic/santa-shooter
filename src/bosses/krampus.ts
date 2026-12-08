import * as THREE from 'three';
import { Boss, type BossPart } from './Boss';
import { Pickup } from '../entities/enemies/common';
import type { DamageSource } from '../entities/Entity';
import type { World } from '../core/World';
import { circleRail, makeFrame } from '../rail/Rail';
import { eastEnv } from '../env/eastcoast';
import { G, glow, part } from '../models/kit';
import * as M from '../models/eastcoast';

const tmp = new THREE.Vector3();
const frame = makeFrame();
const ARENA_R = 240;
const ARENA_Y = 70;
const K_SCALE = 2.2;
const ZEP_SCALE = 1.25;

let flashEl: HTMLDivElement | null = null;
/** Full-screen white flash that hides the jump to the arena loop. */
function flashScreen() {
  if (!flashEl) {
    flashEl = document.createElement('div');
    flashEl.style.cssText = 'position:fixed;inset:0;background:#fff;pointer-events:none;opacity:0;z-index:40;transition:opacity 1.1s ease-out';
    document.body.appendChild(flashEl);
  }
  const el = flashEl;
  el.style.transition = 'none';
  el.style.opacity = '1';
  void el.offsetWidth;
  el.style.transition = 'opacity 1.1s ease-out';
  el.style.opacity = '0';
}

type Bullet = World['bullets']['list'][number];

/**
 * Final boss. Part A: the Coal Zeppelin (shoot 4 engine pods, then bomb 3 deck cannons).
 * Part B: Krampus in his goat-drawn Black Sleigh, fought on a closed loop around the skyline.
 * He shrugs off presents unless stunned: parry his birch switches with a roll, or dodge his chain lasso.
 */
export class Krampus extends Boss {
  private zep: ReturnType<typeof M.zeppelin>;
  private zepGroup = new THREE.Group();
  private kGroup = new THREE.Group();
  private figure: ReturnType<typeof M.krampusFigure>;
  private goats: ReturnType<typeof M.demonGoat>[] = [];
  private stars = new THREE.Group();
  private partB = false;
  private transitionT = 0;
  private stunT = 0;
  private stunPending = -9;
  private attackT = 3;
  private attackN = 0;
  private flakT = 2;
  private impT = 9;
  private supplyT = 4;
  private tauntT = 0;
  private hintGiven = false;
  private stunHintGiven = false;
  private lasso: Bullet | null = null;
  private charge = 0;
  private sunK = 0;
  private windup = 0;
  private sweep = 0;
  private deadPods = new Set<number>();

  constructor(w: World) {
    super('Krampus — Coal Zeppelin', [
      { id: 'engine0', hp: 22, phase: 0 },
      { id: 'engine1', hp: 22, phase: 0 },
      { id: 'engine2', hp: 22, phase: 0 },
      { id: 'engine3', hp: 22, phase: 0 },
      { id: 'cannon0', hp: 12, phase: 1 },
      { id: 'cannon1', hp: 12, phase: 1 },
      { id: 'cannon2', hp: 12, phase: 1 },
      { id: 'krampus', hp: 90, phase: 2 },
    ]);
    this.local = { d: 420, x: 0, y: -13 };

    // ---- Part A: the zeppelin ----
    this.zep = M.zeppelin();
    this.zepGroup.add(this.zep.root);
    this.zepGroup.scale.setScalar(ZEP_SCALE);
    this.root.add(this.zepGroup);
    this.zep.pods.forEach((pod, i) => this.addPart(`engine${i}`, pod, 4.4 * ZEP_SCALE, false, () => true, pod));
    this.zep.cannons.forEach((c, i) => this.addPart(`cannon${i}`, c.children[2], 3.6 * ZEP_SCALE, true, () => true, c));
    const hullSpheres: [number, number][] = [
      [-28, 8],
      [-14, 11.5],
      [0, 12.5],
      [14, 11.5],
      [28, 8],
    ];
    for (const [z, r] of hullSpheres) {
      const m = new THREE.Object3D();
      m.position.set(0, 0, z);
      this.zep.root.add(m);
      this.addArmor(m, r * ZEP_SCALE, () => !this.partB);
    }

    // ---- Part B: Krampus and his black sleigh (hidden until the zeppelin falls) ----
    const k = this.kGroup;
    k.visible = false;
    k.scale.setScalar(K_SCALE);
    k.add(M.blackSleigh());
    this.figure = M.krampusFigure();
    this.figure.root.position.set(0, 0.7, -0.2);
    this.figure.root.rotation.y = Math.PI; // turned around to face Santa
    k.add(this.figure.root);
    for (const x of [-1.1, 1.1]) {
      const goat = M.demonGoat();
      goat.root.position.set(x, 0.2, 6.2);
      k.add(goat.root);
      this.goats.push(goat);
    }
    const reins = new THREE.BufferGeometry();
    reins.setAttribute('position', new THREE.Float32BufferAttribute([-0.8, 1.6, 2.2, -1.1, 2.6, 7.2, 0.8, 1.6, 2.2, 1.1, 2.6, 7.2], 3));
    k.add(new THREE.LineSegments(reins, new THREE.LineBasicMaterial({ color: 0x9a9aa8 })));
    for (let i = 0; i < 5; i++) {
      const s = part(G.ico(0.35, 0), glow(0xffe23a, 3));
      this.stars.add(s);
    }
    this.stars.position.set(0, 5.8, -0.2);
    this.stars.visible = false;
    k.add(this.stars);
    const torso = new THREE.Object3D();
    torso.position.set(0, 3.0, -0.2);
    k.add(torso);
    this.root.add(k);
    this.addPart('krampus', torso, 4.6, false, () => this.partB && this.transitionT <= 0, null).flashObj = this.figure.root;
    const sleighCore = new THREE.Object3D();
    sleighCore.position.set(0, 1, 0.5);
    k.add(sleighCore);
    this.addArmor(sleighCore, 3.5, () => this.partB && this.transitionT <= 0);
    for (const g of this.goats) {
      const gm = new THREE.Object3D();
      gm.position.set(0, 2, 0);
      g.root.add(gm);
      this.addArmor(gm, 2.6, () => this.partB && this.transitionT <= 0);
    }
    void w;
  }

  // ------------------------------------------------------------------ behaviour

  protected behave(dt: number, w: World) {
    const t = this.t;
    if (this.state === 'done') {
      // sunrise over the city while the outro plays
      this.sunK = Math.min(1, this.sunK + dt / 6);
      eastEnv(w)?.setSunrise(this.sunK);
      return;
    }
    if (this.state === 'intro') {
      this.local.d += (125 - this.local.d) * Math.min(1, dt * 0.8);
      this.animateZeppelin(dt, w);
      if (t > 0.6 && t < 0.7) w.radio.say('krampus', 'Ho, ho, NO! You will deliver NOTHING tonight, Nicholas!', 3.2);
      if (t > 4.2) {
        this.state = 'fight';
        w.radio.say('tinsel', 'Shoot out the four engine pods! Hold FIRE to charge a Star Topper and it\'ll home right in!', 3.6);
      }
      return;
    }
    if (this.transitionT > 0) {
      this.updateTransition(dt, w);
      return;
    }
    this.supply(dt, w);
    if (!this.partB) this.behaveZeppelin(dt, w);
    else this.behaveKrampus(dt, w);
  }

  private animateZeppelin(dt: number, w: World) {
    const z = this.zep;
    z.props.forEach((p, i) => {
      if (!this.deadPods.has(i)) p.rotation.z += dt * 18;
    });
    this.zep.root.rotation.z = Math.sin(this.t * 0.6) * 0.04;
    this.zep.root.position.y = Math.sin(this.t * 0.8) * 1.2;
    if (Math.random() < 0.5) {
      const s = z.stacks[(Math.random() * z.stacks.length) | 0];
      s.getWorldPosition(tmp);
      w.fx.soft.spawn(tmp.x, tmp.y + 2, tmp.z, 0, 6, 0, smoke, 4, 1.6, -1, 0.5, 1.6);
    }
    for (const i of this.deadPods) {
      z.pods[i].getWorldPosition(tmp);
      if (Math.random() < 0.6) w.fx.soft.spawn(tmp.x, tmp.y, tmp.z, 0, 4, 0, smoke, 3, 1.2, -1, 0.5, 1.5);
      if (Math.random() < 0.3) w.fx.trail(tmp, 0xff6a1a, 2, 0.3);
    }
  }

  private behaveZeppelin(dt: number, w: World) {
    const phase = this.core.phase;
    this.sweep += dt;
    const targetD = phase === 0 ? 125 : 100;
    this.local.d += (targetD - this.local.d) * Math.min(1, dt * 0.8);
    this.local.x = Math.sin(this.sweep * 0.35) * 10;
    this.animateZeppelin(dt, w);
    // flak from whichever deck cannons still stand
    this.flakT -= dt;
    if (this.flakT <= 0) {
      this.flakT = phase === 0 ? 1.7 : 1.3;
      const alive = this.zep.cannons.filter((_, i) => this.core.parts.get(`cannon${i}`)!.hp > 0);
      const c = alive[(Math.random() * alive.length) | 0];
      if (c) {
        c.children[2].getWorldPosition(tmp);
        for (let i = 0; i < 2; i++) w.bullets.aimAt(w, 'flak', tmp, 85, { damage: 8 }, 0.08 + i * 0.05);
        w.fx.puff(tmp, 0x444444, 5, 1.5, 4);
      }
    }
    // the gondola launches imps
    this.impT -= dt;
    if (this.impT <= 0) {
      this.impT = 11;
      w.level.spawners.impsHover?.(w, { at: 0, type: 'spawn', kind: 'impsHover', n: 3, y: 0 });
      if (Math.random() < 0.5) w.radio.say('krampus', 'My pets! Pluck the old man out of the sky!', 2.4);
    }
  }

  private behaveKrampus(dt: number, w: World) {
    const pl = w.player;
    const t = this.t;
    this.sweep += dt;
    // fly ahead along the loop; face forward, Krampus himself turned back toward Santa
    w.rail.sample(pl.d + this.local.d, frame);
    this.root.up.copy(frame.up);
    this.root.lookAt(tmp.copy(this.root.position).add(frame.fwd));

    this.stunPending -= dt;
    if (this.stunPending > -1 && this.stunPending <= 0) {
      this.stunPending = -9;
      this.stun(w, 4);
    }
    // lasso resolution: missed lassos leave him winded
    if (this.lasso && !w.bullets.list.includes(this.lasso)) {
      const l = this.lasso;
      this.lasso = null;
      if (!l.reflected) {
        if (pl.chained > 0.2) w.radio.say('krampus', 'Gotcha! Into the sack with you!', 2);
        else {
          w.radio.say('dasher', 'He missed! He\'s off balance — get him!', 2);
          this.stun(w, 2.6);
        }
      }
    }

    if (this.stunT > 0) {
      this.stunT -= dt;
      this.local.d += (62 - this.local.d) * Math.min(1, dt * 1.5);
      this.local.y += (-3 - this.local.y) * Math.min(1, dt * 1.5);
      this.local.x += (pl.x * 0.4 - this.local.x) * Math.min(1, dt);
      this.stars.visible = true;
      this.stars.rotation.y += dt * 6;
      this.stars.children.forEach((s, i) => {
        const a = (i / 5) * Math.PI * 2;
        s.position.set(Math.cos(a) * 1.6, Math.sin(t * 8 + i) * 0.2, Math.sin(a) * 1.6);
      });
      this.figure.root.rotation.z = Math.sin(t * 9) * 0.25;
      this.figure.head.rotation.y = Math.sin(t * 5) * 0.6;
      if (this.stunT <= 0) {
        this.stars.visible = false;
        this.figure.root.rotation.z = 0;
        this.figure.head.rotation.y = 0;
        this.attackT = 1.2;
      }
    } else {
      // swoop pattern, with an occasional charge at the sleigh
      if (this.charge > 0) {
        this.charge -= dt;
        const k = this.charge > 0.9 ? Math.min(1, dt * 3) : Math.min(1, dt * 1.2);
        const toward = this.charge > 0.9;
        this.local.d += ((toward ? 26 : 90) - this.local.d) * k;
        this.local.x += ((toward ? pl.x : -pl.x * 0.5) - this.local.x) * k;
        this.local.y += ((toward ? pl.y : 3) - this.local.y) * k;
      } else {
        const dd = 82 + Math.sin(this.sweep * 0.5) * 22;
        this.local.d += (dd - this.local.d) * Math.min(1, dt * 1.2);
        this.local.x += (Math.sin(this.sweep * 0.7) * 12 - this.local.x) * Math.min(1, dt * 1.5);
        this.local.y += (Math.sin(this.sweep * 0.9) * 5 + 2 - this.local.y) * Math.min(1, dt * 1.5);
      }
      this.attackT -= dt;
      if (this.attackT <= 0) this.nextAttack(w);
    }

    // animation
    this.windup = Math.max(0, this.windup - dt * 2);
    this.figure.armR.rotation.x = -0.6 - this.windup * 1.8 + Math.sin(t * 3) * 0.1;
    this.figure.armL.rotation.x = -0.3 + Math.sin(t * 2) * 0.15;
    this.kGroup.position.y = Math.sin(t * 2.4) * 0.4;
    this.kGroup.rotation.z = (this.local.x - Math.sin((this.sweep - 0.1) * 0.7) * 12) * 0.01;
    for (const [gi, g] of this.goats.entries()) {
      const a = t * 11 + gi;
      g.legs[0].rotation.x = Math.sin(a) * 0.8;
      g.legs[1].rotation.x = Math.sin(a + 0.4) * 0.8;
      g.legs[2].rotation.x = Math.sin(a + Math.PI) * 0.8;
      g.legs[3].rotation.x = Math.sin(a + Math.PI + 0.4) * 0.8;
    }
    if (Math.random() < 0.4) {
      this.goats[0].root.getWorldPosition(tmp);
      w.fx.trail(tmp, 0xff3a1a, 1.4, 0.4);
    }
  }

  private nextAttack(w: World) {
    const n = this.attackN++;
    const cycle = ['switch', 'switch', 'lasso', 'switch', 'imps', 'lasso', 'switch', 'charge'];
    const a = cycle[n % cycle.length];
    const from = this.figure.armR.getWorldPosition(new THREE.Vector3());
    if (a === 'switch') {
      this.windup = 1;
      for (let i = 0; i < 5; i++) {
        w.bullets.aimAt(w, 'switch', from, 78, { damage: 9, tag: 'switch' }, 0.06 + i * 0.05);
      }
      w.sfx.play('throw');
      this.attackT = 2.3;
      if (!this.hintGiven) {
        this.hintGiven = true;
        w.radio.say('tinsel', 'ROLL through his birch switches to knock them back — then hit him with a present while he\'s dazed!', 4.2);
      }
    } else if (a === 'lasso') {
      this.figure.armL.rotation.x = -2;
      w.bullets.aimAt(w, 'chain', from, 95, { damage: 8, effect: 'chain', tag: 'chain', life: 2.2 }, 0, 1);
      this.lasso = w.bullets.list[w.bullets.list.length - 1] ?? null;
      w.radio.say('krampus', 'Into the sack, old man!', 1.8);
      this.attackT = 2.8;
    } else if (a === 'imps') {
      w.level.spawners.impsHover?.(w, { at: 0, type: 'spawn', kind: 'impsHover', n: 3, y: 2 });
      w.level.spawners.crows?.(w, { at: 0, type: 'spawn', kind: 'crows', n: 5, y: 4, ahead: 200 });
      this.attackT = 3;
    } else {
      this.charge = 1.8;
      w.sfx.play('roar');
      this.attackT = 3;
    }
  }

  private stun(w: World, dur: number) {
    if (!this.partB || this.state !== 'fight') return;
    const fresh = this.stunT <= 0;
    this.stunT = Math.max(this.stunT, dur);
    this.charge = 0;
    if (fresh) {
      w.sfx.play('bell');
      w.hud.toast('KRAMPUS IS DAZED! Present him with a present!');
      if (!this.stunHintGiven) {
        this.stunHintGiven = true;
        w.radio.say('tinsel', "He's dazed! Hit him with a present — NOW!", 2.6);
      }
    }
  }

  private supply(dt: number, w: World) {
    if (this.core.phase < 1) return;
    this.supplyT -= dt;
    if (this.supplyT <= 0 && w.player.bombs < 2) {
      this.supplyT = 7;
      const p = new Pickup('sack');
      const d = w.player.d + 130;
      w.rail.toWorld(d, w.player.x * 0.5, w.player.y * 0.5 + 2, p.pos);
      p.anchorD = d;
      w.spawn(p);
      w.radio.say('mrs', 'More presents coming your way, dear!', 2.2);
    }
  }

  // ------------------------------------------------------------------ Part A -> Part B

  protected presentHint(key: string) {
    return `Shots won't dent those coal cannons! Fly high and ${key} to lob presents onto them.`;
  }

  protected onPhase(phase: number, w: World) {
    if (phase === 1) {
      w.radio.say('tinsel', 'Engines are out! Now bomb the coal cannons on the top deck — fly high and lob!', 3.8);
      this.supplyT = 0;
    } else if (phase === 2) {
      this.transitionT = 3.2;
      w.bullets.clear();
      w.sfx.play('roar');
      w.radio.say('krampus', 'ENOUGH! I will deal with you MYSELF!', 2.8);
    }
  }

  protected onPartDestroyed(p: BossPart, w: World) {
    super.onPartDestroyed(p, w);
    if (p.id.startsWith('engine')) {
      this.deadPods.add(Number(p.id.slice(6)));
      this.zep.root.rotation.x += 0.03;
    }
  }

  private updateTransition(dt: number, w: World) {
    const before = this.transitionT;
    this.transitionT -= dt;
    if (!this.partB) {
      // zeppelin breaks apart and sinks
      this.zepGroup.position.y -= dt * 6;
      this.zepGroup.rotation.z += dt * 0.15;
      if (Math.random() < dt * 18) {
        tmp.set((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 22, (Math.random() - 0.5) * 70);
        this.zep.root.localToWorld(tmp);
        w.fx.explosion(tmp, 2 + Math.random() * 2);
        w.fx.shake(0.7);
        w.sfx.play('boom');
      }
      if (before > 1.6 && this.transitionT <= 1.6) this.enterArena(w);
    }
    if (this.partB) {
      // Krampus bursts out of the wreck
      this.local.d += (85 - this.local.d) * Math.min(1, dt * 2);
      this.local.y += (2 - this.local.y) * Math.min(1, dt * 2);
      w.rail.sample(w.player.d + this.local.d, frame);
      this.root.up.copy(frame.up);
      this.root.lookAt(tmp.copy(this.root.position).add(frame.fwd));
      this.figure.armR.rotation.x = -2.4;
      if (this.transitionT <= 0) {
        this.attackT = 1.5;
        w.radio.say('santa', 'Ho ho ho! Last stop, Krampus!', 2.2);
      }
    }
  }

  private enterArena(w: World) {
    flashScreen();
    w.fx.explosion(this.root.position, 6);
    w.fx.shake(2);
    w.sfx.play('bigBoom');
    // clear the field
    for (const e of w.entities) e.alive = false;
    w.bullets.clear();
    // loop around the skyline just ahead
    w.mainRail.toWorld(w.player.d + 360, 0, 0, tmp);
    const cx = tmp.x;
    const cz = tmp.z;
    w.switchRail(circleRail(cx, cz, ARENA_R, ARENA_Y), 0);
    eastEnv(w)?.setArena(cx, cz, ARENA_R);
    w.env.enterArena?.(w);
    // swap models
    this.root.remove(this.zepGroup);
    this.kGroup.visible = true;
    this.partB = true;
    this.faceRail = false;
    this.local = { d: 140, x: 0, y: 8 };
    w.hud.setBoss('Krampus');
  }

  // ------------------------------------------------------------------ damage rules

  onDeflect(tag: string, w: World) {
    if (!this.partB || this.transitionT > 0) return;
    if (tag === 'switch' && this.stunT <= 0 && this.stunPending < -1) this.stunPending = 0.45;
    if (tag === 'chain') this.stun(w, 4);
  }

  protected onDeflectHit(tag: string, w: World) {
    if (this.partB && (tag === 'switch' || tag === 'chain')) {
      this.stunPending = -9;
      this.stun(w, 4.2);
    }
  }

  isVulnerable(p: BossPart, src: DamageSource): boolean {
    if (p.id === 'krampus' && src === 'bomb' && this.stunT <= 0) return false;
    return super.isVulnerable(p, src);
  }

  protected damageFor(p: BossPart, dmg: number, src: DamageSource): number {
    if (p.id !== 'krampus') return super.damageFor(p, dmg, src);
    if (!super.isVulnerable(p, src === 'bomb' ? 'bolt' : src)) return 0;
    const stunned = this.stunT > 0;
    if (src === 'bomb') return stunned ? 15 : 0;
    if (src === 'reflect') return 4;
    if (src === 'star') return dmg * (stunned ? 1 : 0.3);
    return dmg * (stunned ? 0.6 : 0.15);
  }

  areaDamage(c: THREE.Vector3, radius: number, dmg: number, src: DamageSource, w: World) {
    if (this.partB && src === 'bomb' && this.stunT <= 0 && this.state === 'fight') {
      const kp = this.parts.find((p) => p.id === 'krampus');
      if (kp && c.distanceTo(kp.pos) < radius + kp.radius) {
        w.fx.sparks(kp.pos, 0xff6a3d, 12, 14, 0.6);
        this.tauntT -= 1;
        if (this.tauntT <= 0) {
          this.tauntT = 3;
          w.radio.say('krampus', 'Ha! Too slow, old man! You have to catch me off guard!', 2.6);
        }
      }
    }
    super.areaDamage(c, radius, dmg, src, w);
  }
}

const smoke = new THREE.Color(0x2a2428);
