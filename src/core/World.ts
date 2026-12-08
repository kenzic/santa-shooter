import * as THREE from 'three';
import { Rail } from '../rail/Rail';
import { Player, PLAYER_RADIUS } from '../player/Player';
import { Entity, type DamageSource } from '../entities/Entity';
import type { Boss } from '../bosses/Boss';
import { EnemyBullets } from '../weapons/EnemyBullets';
import { PlayerWeapons } from '../weapons/PlayerWeapons';
import type { PredictTarget } from '../weapons/trajectory';
import { Fx } from '../fx/Fx';
import type { Sfx } from '../audio/Sfx';
import type { Music } from '../audio/Music';
import type { HUD } from '../ui/HUD';
import type { Radio } from '../ui/Radio';
import type { Input } from './Input';
import { Timeline } from '../levels/Timeline';
import type { Env, LevelDef, LevelEvent, SpawnEvent } from '../levels/LevelDef';
import { segmentOBB, segmentSphere, segmentSphereT, sphereOBB, sphereSphere } from './Collision';
import { Rng, damp } from './rng';
import { computeMedal, type Medal } from './save';
import { disposeTree } from '../models/kit';

export interface LockTarget {
  pos: THREE.Vector3;
  alive(): boolean;
}

export interface Quality {
  mobile: boolean;
  bloom: boolean;
}

export interface MissionStats {
  score: number;
  hits: number;
  shots: number;
  shotsHit: number;
  bombsThrown: number;
  secondary: number;
  nice: number;
}

export interface MissionResult {
  levelId: number;
  score: number;
  hits: number;
  accuracy: number;
  secondary: number;
  secondaryTarget: number;
  secondaryLabel: string;
  secondaryDone: boolean;
  medal: Medal;
  nice: number;
}

export interface WorldOpts {
  level: LevelDef;
  input: Input;
  sfx: Sfx;
  music: Music;
  hud: HUD;
  radio: Radio;
  quality: Quality;
  startD?: number;
  lives?: number;
  god?: boolean;
  debug?: boolean;
}

/** Entities that react to the player being near (chimneys, searchlights, gust zones...). */
export interface ChimneyTarget {
  pos: THREE.Vector3;
  radius: number;
  delivered: boolean;
  onDeliver(w: World): void;
}

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();
const camTarget = new THREE.Vector3();
const camLook = new THREE.Vector3();

/** One running mission: scene, rail, player, entities, boss and all the rules that connect them. */
export class World {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly level: LevelDef;
  readonly mainRail: Rail;
  rail: Rail;
  readonly player: Player;
  env!: Env;
  entities: Entity[] = [];
  boss: Boss | null = null;
  readonly bullets: EnemyBullets;
  readonly weapons: PlayerWeapons;
  readonly fx: Fx;
  readonly sfx: Sfx;
  readonly music: Music;
  readonly hud: HUD;
  readonly radio: Radio;
  readonly input: Input;
  readonly quality: Quality;
  readonly timeline: Timeline<LevelEvent>;
  readonly rng = new Rng(1234);
  stats: MissionStats = { score: 0, hits: 0, shots: 0, shotsHit: 0, bombsThrown: 0, secondary: 0, nice: 0 };
  chimneys: ChimneyTarget[] = [];
  time = 0;
  lives: number;
  controlsEnabled = true;
  phase: 'play' | 'boss' | 'outro' | 'dead' | 'complete' | 'gameover' = 'play';
  checkpointD = 0;
  /** Extra lateral wind from gust zones this frame. */
  wind = 0;
  debug: boolean;
  onFinish?: (r: MissionResult) => void;
  onGameOver?: () => void;
  onLifeLost?: () => void;

  private checkpointStats: MissionStats;
  private checkpointPlayer = { bombs: 3, gunLevel: 0 };
  private deathT = 0;
  private outroT = 0;
  private camX = 0;
  private camY = 0;
  private fov = 70;
  private lockScratch: LockTarget[] = [];
  private hitboxHelpers: THREE.Object3D[] = [];

  constructor(o: WorldOpts) {
    this.level = o.level;
    this.input = o.input;
    this.sfx = o.sfx;
    this.music = o.music;
    this.hud = o.hud;
    this.radio = o.radio;
    this.quality = o.quality;
    this.lives = o.lives ?? 3;
    this.debug = !!o.debug;

    this.camera = new THREE.PerspectiveCamera(70, 1, 0.5, 2600);
    this.scene.background = new THREE.Color(o.level.background);
    this.scene.fog = new THREE.Fog(o.level.fog.color, o.level.fog.near, o.level.fog.far);

    this.mainRail = new Rail(o.level.railPoints);
    this.rail = this.mainRail;
    this.player = new Player();
    this.player.speed = o.level.railSpeed;
    this.player.godMode = !!o.god;
    if (o.level.playerBox) this.player.box = { ...o.level.playerBox };
    this.scene.add(this.player.model.root);

    this.fx = new Fx(this.scene, o.quality.mobile);
    this.bullets = new EnemyBullets(this.scene);
    this.weapons = new PlayerWeapons(this.scene);

    const events = [
      ...o.level.buildTimeline(),
      { at: o.level.bossAt - 260, type: 'checkpoint' } as LevelEvent,
      { at: o.level.bossAt, type: 'boss' } as LevelEvent,
    ];
    for (const c of o.level.checkpoints) events.push({ at: c, type: 'checkpoint' });
    this.timeline = new Timeline(events);

    this.env = o.level.buildEnv(this, this.scene);
    this.hud.attachWorld(this);

    this.checkpointStats = { ...this.stats };
    this.startAt(o.startD ?? 0, true);
  }

  // ------------------------------------------------------------------ lifecycle

  private startAt(d: number, first: boolean) {
    this.checkpointD = d;
    for (const e of this.entities) this.removeEntity(e);
    this.entities = [];
    this.chimneys = [];
    if (this.boss) {
      this.scene.remove(this.boss.root);
      this.boss.dispose();
      disposeTree(this.boss.root);
      this.boss = null;
    }
    this.rail = this.mainRail;
    this.bullets.clear();
    this.weapons.reset();
    this.fx.clear();
    this.player.reset(d);
    this.player.hp = this.player.maxHp;
    if (!first) {
      this.player.bombs = Math.max(3, this.checkpointPlayer.bombs);
      this.player.gunLevel = this.checkpointPlayer.gunLevel;
      this.stats = { ...this.checkpointStats };
    }
    this.env.reset?.(this);
    // the boss is sticky too: starting past its trigger (e.g. ?d= beyond bossAt) must still bring it in
    const sticky = this.timeline.startAt(d, ['section', 'boss']);
    for (const ev of sticky) if (ev.type !== 'boss') this.handleEvent(ev);
    this.phase = 'play';
    this.controlsEnabled = true;
    this.hud.setBoss(null);
    this.player.updateTransform(this);
    this.snapCamera();
    this.music.play(this.level.music);
    if (first && d < 10) this.hud.banner(`MISSION ${this.level.id}`, this.level.title);
    else if (!first) this.hud.banner('CHECKPOINT', `${this.lives} sleigh${this.lives === 1 ? '' : 's'} left`);
    // after the music and banner above, so the boss's own track and warning win
    if (sticky.some((ev) => ev.type === 'boss')) this.startBoss();
    // events at exactly d (e.g. the boss trigger when debugging) fire on the next update
  }

  restartFromCheckpoint() {
    this.startAt(this.checkpointD, false);
  }

  /** Continue after game over: full lives, same checkpoint, score reset to the checkpoint. */
  continueGame() {
    this.lives = 3;
    this.startAt(this.checkpointD, false);
  }

  dispose() {
    for (const e of this.entities) this.removeEntity(e);
    this.entities = [];
    this.env.dispose();
    this.bullets.clear();
    this.boss?.dispose();
    // what's left in the scene belongs to this mission: sleigh, weapons, fx, bullets, boss, hitboxes
    disposeTree(this.scene);
  }

  // ------------------------------------------------------------------ update

  update(dt: number) {
    if (this.fx.hitStop > 0) {
      this.fx.hitStop -= dt;
      dt *= 0.1;
    }
    this.time += dt;
    this.player.wind = this.wind;
    this.wind = 0;
    this.player.update(dt, this.input, this);

    if (this.phase === 'play' || this.phase === 'boss') {
      for (const ev of this.timeline.advance(this.player.d)) this.handleEvent(ev);
    }

    this.env.update(dt, this);

    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      if (e.alive) e.update(dt, this);
      if (!e.alive || e.isBehind(this)) {
        this.removeEntity(e);
        this.entities[i] = this.entities[this.entities.length - 1];
        this.entities.pop();
      }
    }
    if (this.boss) {
      this.boss.update(dt, this);
      if (this.player.alive) this.boss.touchPlayer(this);
      if (this.boss) this.hud.setBossHealth(this.boss.core.fraction());
    }

    this.weapons.update(dt, this.input, this);
    this.bullets.update(dt, this);
    if (this.player.alive) this.playerCollisions();
    this.fx.update(dt);
    this.updateCamera(dt);
    this.radio.update(dt);
    this.hud.update(dt, this);
    if (this.debug) this.updateHitboxes();

    // ---- state machine ----
    if (!this.player.alive && this.phase !== 'dead' && this.phase !== 'gameover' && this.phase !== 'complete') {
      this.die();
    }
    if (this.phase === 'dead') {
      this.deathT -= dt;
      if (this.deathT <= 0) {
        if (this.lives > 0) this.restartFromCheckpoint();
        else {
          this.phase = 'gameover';
          this.onGameOver?.();
        }
      }
    }
    if (this.phase === 'outro') {
      this.outroT -= dt;
      if (this.outroT <= 0) this.finish();
    }
  }

  private die() {
    this.phase = 'dead';
    this.deathT = 2.6;
    this.lives--;
    this.controlsEnabled = false;
    this.player.model.root.visible = false;
    this.fx.explosion(this.player.pos, 3, this.player.frame.fwd.clone().multiplyScalar(this.player.speed));
    this.fx.confetti(this.player.pos, 80, 25);
    this.fx.shake(1.5);
    this.sfx.play('bigBoom');
    this.radio.say('mrs', this.lives > 0 ? 'Nicholas! Are you alright?! Back to the last checkpoint!' : 'Nicholas! Oh no...', 2.5);
    this.onLifeLost?.();
  }

  private finish() {
    this.phase = 'complete';
    const s = this.stats;
    const sec = this.level.secondary;
    const secondaryDone = s.secondary >= sec.target;
    const accuracy = s.shots > 0 ? Math.min(1, s.shotsHit / s.shots) : 0;
    const medal = computeMedal(s.score, secondaryDone, this.level.medals);
    this.onFinish?.({
      levelId: this.level.id,
      score: s.score,
      hits: s.hits,
      accuracy,
      secondary: s.secondary,
      secondaryTarget: sec.target,
      secondaryLabel: sec.label,
      secondaryDone,
      medal,
      nice: s.nice,
    });
  }

  private handleEvent(ev: LevelEvent) {
    switch (ev.type) {
      case 'spawn': {
        if (this.phase !== 'play') return;
        const s = this.level.spawners[ev.kind];
        if (s) s(this, ev);
        else console.warn('No spawner for', ev.kind);
        break;
      }
      case 'radio':
        this.radio.say(ev.who, ev.text, ev.dur);
        break;
      case 'checkpoint':
        if (ev.at > this.checkpointD) {
          this.checkpointD = ev.at;
          this.checkpointStats = { ...this.stats };
          this.checkpointPlayer = { bombs: this.player.bombs, gunLevel: this.player.gunLevel };
          if (this.player.d > 50) this.hud.toast('Checkpoint');
        }
        break;
      case 'section':
        this.env.setSection?.(ev.name, this);
        break;
      case 'banner':
        this.hud.banner(ev.text, ev.sub);
        break;
      case 'boss':
        this.startBoss();
        break;
    }
  }

  private startBoss() {
    if (this.boss) return;
    this.phase = 'boss';
    this.boss = this.level.createBoss(this);
    this.scene.add(this.boss.root);
    this.hud.setBoss(this.boss.name);
    this.hud.banner('WARNING', this.boss.name.toUpperCase(), true);
    this.sfx.play('alarm');
    this.music.play(this.level.bossMusic);
  }

  onBossDefeated() {
    if (this.phase !== 'boss') return;
    this.phase = 'outro';
    this.outroT = 7;
    this.player.invuln = 99;
    this.hud.setBoss(null);
    this.hud.banner('MISSION COMPLETE', this.level.title);
    this.music.play('victory');
    for (const e of this.entities) if (e.team === 'enemy' && e.alive) {
      e.alive = false;
      this.fx.explosion(e.pos, 1);
    }
    this.bullets.clear();
    let delay = 1.2;
    for (const line of this.level.outro) {
      this.radio.say(line.who, line.text, 2.6, delay);
      delay = 0;
    }
  }

  // ------------------------------------------------------------------ entities

  spawn<T extends Entity>(e: T): T {
    this.entities.push(e);
    this.scene.add(e.obj);
    e.onSpawn(this);
    // place immediately so nothing pops in at the origin for a frame
    if (e.railLocked) this.rail.toWorld(this.player.d + e.local.d, e.local.x, e.local.y, e.pos);
    e.obj.position.copy(e.pos);
    return e;
  }

  private removeEntity(e: Entity) {
    this.scene.remove(e.obj);
    e.dispose();
  }

  /** World position on the ground at rail distance d, lateral offset x. */
  groundPoint(d: number, x: number, out: THREE.Vector3): THREE.Vector3 {
    this.rail.toWorld(d, x, 0, out);
    out.y = this.groundY(out.x, out.z);
    return out;
  }

  groundY = (x: number, z: number): number => (this.env ? this.env.groundY(x, z) : 0);

  /** Rail distance the spawner should use for an event (event distance + ahead). */
  spawnD(ev: SpawnEvent, defAhead = 320) {
    return this.player.d + (ev.ahead ?? defAhead);
  }

  onKill(e: Entity) {
    if (e.team === 'enemy') this.stats.hits++;
    if (e.score) this.addScore(e.score, e.pos);
    if (e.tag && e.tag === this.level.secondary.tag) {
      this.stats.secondary++;
      const t = this.level.secondary.target;
      this.hud.toast(`${this.level.secondary.label}: ${Math.min(this.stats.secondary, t)}/${t}`);
      if (this.stats.secondary === t) {
        this.sfx.play('deliver');
        this.radio.say('mrs', 'Secondary objective complete! Wonderful flying, dear!', 3);
      }
    }
  }

  addScore(n: number, at?: THREE.Vector3) {
    this.stats.score = Math.max(0, this.stats.score + n);
    if (at) this.hud.popup(n > 0 ? `+${n}` : `${n}`, at, n < 0);
  }

  /**
   * Bolts, stars and reflected shots moving a->b this frame. Whatever the path touches first takes
   * the shot, so a wall shields what's behind it. Within one target the damage sphere still beats
   * its own boxes (a ship's hull encloses its hit sphere), as the boss's weak points beat its armour.
   * Returns true if the projectile was stopped.
   */
  projectileHit(a: THREE.Vector3, b: THREE.Vector3, r: number, dmg: number, src: DamageSource, tag = ''): boolean {
    let bestT = this.boss?.projectileContact(a, b, r) ?? Infinity;
    let target: Entity | null = null;
    let damaged = false;
    for (const e of this.entities) {
      if (!e.alive || !e.shootable || e.team === 'pickup') continue;
      const sphereT = e.radius > 0 ? segmentSphereT(a, b, e.pos, e.radius + r) : null;
      let t = sphereT ?? Infinity;
      // the whole step is swept, not just its end, so fast bolts can't skip thin walls
      for (const box of e.boxes) t = Math.min(t, segmentOBB(a, b, r, box) ?? Infinity);
      if (t < bestT) {
        bestT = t;
        target = e;
        damaged = sphereT !== null;
      }
    }
    if (target) {
      if (damaged) target.hit(dmg, this, src);
      else this.fx.sparks(tmp.lerpVectors(a, b, bestT), 0xdddddd, 3, 6, 0.4);
      return true;
    }
    return bestT < Infinity && !!this.boss?.projectileHit(a, b, r, dmg, src, this, tag);
  }

  /**
   * Rudolph's nose laser: damages everything the beam touches (it pierces), except civilians and
   * present-only targets. Returns the positions it hit, for sparks.
   */
  beamDamage(a: THREE.Vector3, b: THREE.Vector3, r: number, dmg: number): THREE.Vector3[] {
    const hits = this.boss ? this.boss.beamHit(a, b, r, dmg, this) : [];
    for (const e of this.entities) {
      if (!e.alive || !e.shootable || e.bombOnly || e.team === 'pickup' || e.team === 'civilian') continue;
      if (e.radius > 0 && segmentSphere(a, b, e.pos, e.radius + r)) {
        hits.push(e.pos.clone());
        e.hit(dmg, this, 'bolt');
      }
    }
    return hits;
  }

  areaDamage(c: THREE.Vector3, radius: number, dmg: number, src: DamageSource) {
    this.boss?.areaDamage(c, radius, dmg, src, this);
    for (const e of this.entities) {
      if (!e.alive || !e.shootable || e.team === 'pickup') continue;
      if (sphereSphere(c, radius, e.pos, e.radius)) e.hit(dmg, this, src);
    }
  }

  /** Should a falling present explode because it touched something? */
  presentContact(pos: THREE.Vector3, r: number): boolean {
    if (this.boss?.contact(pos, r)) return true;
    for (const e of this.entities) {
      if (!e.alive || !e.shootable || e.team === 'pickup' || e.team === 'civilian') continue;
      if (e.radius > 0 && sphereSphere(pos, r, e.pos, e.radius)) return true;
      for (const box of e.boxes) if (sphereOBB(pos, r, box)) return true;
    }
    return false;
  }

  findLockTarget(from: THREE.Vector3, dir: THREE.Vector3): LockTarget | null {
    const list = this.lockScratch;
    list.length = 0;
    this.boss?.lockTargets(list);
    for (const e of this.entities) {
      if (e.alive && e.shootable && !e.bombOnly && e.team === 'enemy') list.push(e.lockRef);
    }
    let best: LockTarget | null = null;
    let bestScore = Infinity;
    for (const t of list) {
      tmp.subVectors(t.pos, from);
      const dist = tmp.length();
      if (dist < 8 || dist > 360) continue;
      const ang = tmp.divideScalar(dist).angleTo(dir);
      if (ang > 0.4) continue;
      const score = ang * 300 + dist * 0.2;
      if (score < bestScore) {
        bestScore = score;
        best = t;
      }
    }
    return best;
  }

  bombTargets(out: PredictTarget[]) {
    out.length = 0;
    this.boss?.bombTargets(out, this);
  }

  /** Is any ground/bomb target near the predicted landing point? (lights the reticle green) */
  anyBombTargetNear(p: { x: number; y: number; z: number }, r: number): boolean {
    for (const e of this.entities) {
      if (!e.alive || !e.shootable || e.team === 'pickup' || e.team === 'civilian' || e.team === 'obstacle') continue;
      if (!(e.ground || e.bombOnly)) continue;
      const dx = e.pos.x - p.x;
      const dz = e.pos.z - p.z;
      if (dx * dx + dz * dz < (r + e.radius) * (r + e.radius)) return true;
    }
    for (const c of this.chimneys) {
      if (c.delivered) continue;
      const dx = c.pos.x - p.x;
      const dz = c.pos.z - p.z;
      if (dx * dx + dz * dz < c.radius * c.radius * 0.8) return true;
    }
    return false;
  }

  bombAssist(pos: THREE.Vector3, range: number): THREE.Vector3 | null {
    const b = this.boss?.bombAssist(pos, range);
    if (b) return b;
    // presents passing just above a Nice House chimney get pulled in (forgiving, like the green ring promises)
    for (const c of this.chimneys) {
      if (c.delivered || pos.y < c.pos.y - 2) continue;
      const dx = pos.x - c.pos.x;
      const dz = pos.z - c.pos.z;
      const r = range + c.radius;
      if (dx * dx + dz * dz < r * r && pos.y - c.pos.y < 30) return c.pos;
    }
    return null;
  }

  /** A present counts as delivered anywhere in a vertical column above / around the chimney. */
  chimneyCatch(pos: THREE.Vector3): boolean {
    for (const c of this.chimneys) {
      if (c.delivered) continue;
      const dx = pos.x - c.pos.x;
      const dz = pos.z - c.pos.z;
      // the catch column is a bit wider than the green-ring zone and reaches the ground,
      // so the small drift between aiming and throwing doesn't turn a green throw into a miss
      const r = c.radius + 2;
      if (dx * dx + dz * dz < r * r && pos.y < c.pos.y + 10) {
        c.delivered = true;
        c.onDeliver(this);
        return true;
      }
    }
    return false;
  }

  onDeflect(tag: string) {
    if (this.boss && tag) this.boss.onDeflect(tag, this);
  }

  shakeOffGrabbers() {
    for (const e of this.entities) {
      if (e.alive && e.tag === 'grabber' && (e as Entity & { attached?: boolean }).attached) e.hit(999, this, 'bolt');
    }
  }

  // ------------------------------------------------------------------ collisions

  private playerCollisions() {
    const pl = this.player;
    for (const e of this.entities) {
      if (!e.alive) continue;
      if (e.team === 'pickup') {
        if (sphereSphere(pl.pos, PLAYER_RADIUS + 0.8, e.pos, e.radius)) (e as Entity & { collect(w: World): void }).collect(this);
        continue;
      }
      if (!e.solid) continue;
      if (e.radius > 0 && sphereSphere(pl.pos, PLAYER_RADIUS, e.pos, e.radius)) {
        if (pl.invuln <= 0 && e.touchPlayer(this)) {
          pl.damage(e.contactDamage, this);
          tmp.subVectors(pl.pos, e.pos).normalize();
          pl.pushX += tmp.dot(pl.frame.right) * 30;
          pl.pushY += tmp.dot(pl.frame.up) * 30;
        }
        continue;
      }
      for (const box of e.boxes) {
        const push = sphereOBB(pl.pos, PLAYER_RADIUS, box);
        if (!push) continue;
        tmp.set(push.x, push.y, push.z);
        let px = tmp.dot(pl.frame.right);
        let py = tmp.dot(pl.frame.up);
        // head-on hit: nudge toward the nearer open side so we don't stay stuck inside
        if (Math.abs(px) + Math.abs(py) < 0.3) {
          tmp2.set(box.cx, box.cy, box.cz).sub(pl.pos);
          px = -Math.sign(tmp2.dot(pl.frame.right) || 1) * 2;
        }
        pl.x += px;
        pl.y += py;
        pl.pushX += Math.sign(px) * 18;
        pl.pushY += Math.sign(py) * 18;
        if (pl.invuln <= 0 && e.touchPlayer(this)) pl.damage(e.contactDamage, this);
        break;
      }
    }
    // scraping the ground / rooftops
    const gy = this.groundY(pl.pos.x, pl.pos.z);
    if (pl.pos.y - 1.2 < gy) {
      pl.y += gy - (pl.pos.y - 1.2);
      pl.pushY = 22;
      if (pl.damage(8, this)) this.fx.puff(pl.pos, 0xffffff, 10, 2, 6);
    }
  }

  // ------------------------------------------------------------------ camera

  private snapCamera() {
    this.camX = this.player.x * 0.55;
    this.camY = this.player.y * 0.55;
    this.updateCamera(0);
  }

  /** Swap to a different rail (Krampus arena). Keeps the player's offsets. */
  switchRail(r: Rail, d = 0) {
    this.rail = r;
    this.player.d = d;
    this.player.updateTransform(this);
    this.snapCamera();
  }

  private updateCamera(dt: number) {
    const pl = this.player;
    const k = dt > 0 ? damp(6, dt) : 1;
    this.camX += (pl.x * 0.65 - this.camX) * k;
    this.camY += (pl.y * 0.8 - this.camY) * k;
    const back = this.phase === 'dead' ? 26 : 16;
    // camera sits above and behind so the sleigh rides in the lower-middle of the screen
    this.rail.toWorld(pl.d - back, this.camX, this.camY + 7, camTarget);
    this.rail.toWorld(pl.d + 50, this.camX * 0.75, this.camY + 2.2, camLook);
    const s = this.fx.shakeAmount;
    if (s > 0) {
      camTarget.x += (Math.random() - 0.5) * s;
      camTarget.y += (Math.random() - 0.5) * s;
      camTarget.z += (Math.random() - 0.5) * s;
    }
    this.camera.position.copy(camTarget);
    this.camera.up.copy(pl.frame.up);
    this.camera.lookAt(camLook);
    const targetFov = (pl.boosting ? 80 : pl.braking ? 63 : 70) + (this.camera.aspect < 1 ? 18 : 0);
    this.fov += (targetFov - this.fov) * (dt > 0 ? damp(5, dt) : 1);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.fx.setScale(h, this.camera.fov);
  }

  // ------------------------------------------------------------------ debug

  private updateHitboxes() {
    for (const h of this.hitboxHelpers) {
      this.scene.remove(h);
      const m = h as THREE.Mesh;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.hitboxHelpers.length = 0;
    const add = (p: THREE.Vector3, r: number, color: number) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(r, 8, 6),
        new THREE.MeshBasicMaterial({ color, wireframe: true }),
      );
      m.position.copy(p);
      this.scene.add(m);
      this.hitboxHelpers.push(m);
    };
    add(this.player.pos, PLAYER_RADIUS, 0x00ff00);
    for (const e of this.entities) {
      if (e.radius > 0) add(e.pos, e.radius, e.solid ? 0xff0000 : 0xffff00);
      for (const b of e.boxes) {
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(b.hx * 2, b.hy * 2, b.hz * 2),
          new THREE.MeshBasicMaterial({ color: 0xff8800, wireframe: true }),
        );
        m.position.set(b.cx, b.cy, b.cz);
        m.rotation.y = b.yaw;
        this.scene.add(m);
        this.hitboxHelpers.push(m);
      }
    }
    if (this.boss) {
      for (const p of this.boss.parts) if (this.boss.core.active(p.id)) add(p.pos, p.radius, p.open() ? 0x00ffff : 0x0066ff);
      for (const a of this.boss.armor) if (a.enabled()) add(a.pos, a.radius, 0xff00ff);
    }
  }
}
