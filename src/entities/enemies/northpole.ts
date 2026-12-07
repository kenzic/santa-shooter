import * as THREE from 'three';
import { AirEnemy, GroundEnemy } from './common';
import { params } from '../patterns';
import { Entity, type DamageSource } from '../Entity';
import type { World } from '../../core/World';
import type { Spawner } from '../../levels/LevelDef';
import { bakedModel } from '../../models/kit';
import * as M from '../../models/northpole';

const flap = (speed: number, amt: number) => (o: THREE.Object3D, t: number) => {
  for (const w of o.userData.wings ?? []) w.rotation.z = Math.sin(t * speed) * amt * w.userData.side;
};

// ------------------------------------------------------------------ ground

class Snowman extends GroundEnemy {
  constructor() {
    super(bakedModel('snowman', M.snowman), {
      hp: 4, radius: 3.4, score: 200, hitOffsetY: 5,
      fire: { kind: 'snowball', every: 2.4, speed: 72, damage: 8, burst: 3, gravity: 14, spread: 0.04, muzzleY: 7 },
    });
  }
}

class Catapult extends GroundEnemy {
  private arm: THREE.Group;
  private swing = 0;
  constructor() {
    const m = M.catapult();
    super(m.root, {
      hp: 6, radius: 3.6, score: 300, hitOffsetY: 2.5,
      fire: { kind: 'coal', every: 3.4, speed: 62, damage: 12, gravity: 30, muzzleY: 6, minD: 60, maxD: 300 },
    });
    this.arm = m.arm;
  }
  protected onFire() {
    this.swing = 1;
  }
  protected animate(dt: number) {
    this.swing = Math.max(0, this.swing - dt * 1.5);
    this.arm.rotation.x = 0.5 - Math.sin(Math.min(1, this.swing) * Math.PI) * 1.7;
  }
}

class Sentry extends GroundEnemy {
  private figure: THREE.Object3D;
  constructor() {
    const g = new THREE.Group();
    g.add(bakedModel('watchtower', () => M.watchtower(14)));
    const fig = bakedModel('sentry', M.nutcrackerSentry);
    fig.position.y = 14.3;
    g.add(fig);
    super(g, {
      hp: 3, radius: 2.6, score: 250, hitOffsetY: 17, facing: 'none',
      box: { hx: 2.6, hy: 7, hz: 2.6 },
      fire: { kind: 'musket', every: 1.9, speed: 115, damage: 7, muzzleY: 17.5 },
    });
    this.figure = fig;
  }
  private tmp = new THREE.Vector3();
  onSpawn(w: World) {
    this.obj.rotation.y = w.rail.yawAt(this.anchorD);
  }
  protected animate(_dt: number, w: World) {
    this.obj.updateMatrixWorld();
    const local = this.obj.worldToLocal(this.tmp.copy(w.player.pos));
    this.figure.rotation.y = Math.atan2(local.x, local.z);
  }
}

/** Bomb the glowing lock to free the elf inside. Counts toward the secondary objective. */
class ElfCage extends GroundEnemy {
  private parts: ReturnType<typeof M.elfCage>;
  constructor() {
    const c = M.elfCage();
    super(c.root, { hp: 1, radius: 3.2, score: 500, bombOnly: true, tag: 'cage', hitOffsetY: 2, facing: 'none' });
    this.parts = c;
    this.team = 'neutral';
    this.solid = false;
  }
  onSpawn(w: World) {
    this.obj.rotation.y = w.rail.yawAt(this.anchorD);
  }
  protected animate() {
    this.parts.elf.position.y = Math.abs(Math.sin(this.t * 4)) * 0.4;
    this.parts.lock.scale.setScalar(1 + Math.sin(this.t * 8) * 0.15);
  }
  die(w: World, _src: DamageSource) {
    w.fx.confetti(this.pos, 60, 16);
    w.fx.sparks(this.pos, 0xffd34d, 20, 14, 0.7);
    w.sfx.play('deliver');
    w.onKill(this);
    w.hud.popup('ELF FREED! +1 🎁', this.pos);
    w.player.bombs = Math.min(w.player.maxBombs, w.player.bombs + 1);
    // the elf hops out and waves
    const elf = new FreedElf(this.parts.elf.clone());
    elf.pos.copy(this.base);
    elf.anchorD = this.anchorD;
    w.spawn(elf);
    if (Math.random() < 0.5) w.radio.say('tinsel', 'Thanks, Santa! I\'ll get the reindeer feed ready!', 2.4);
  }
}

class FreedElf extends Entity {
  constructor(obj: THREE.Object3D) {
    super(obj);
    this.team = 'neutral';
    this.solid = false;
    this.shootable = false;
    this.radius = 0;
    this.score = 0;
    this.facing = 'playerYaw';
  }
  update(dt: number, w: World) {
    this.t += dt;
    this.obj.position.copy(this.pos);
    this.obj.position.y += Math.abs(Math.sin(this.t * 7)) * 3;
    this.obj.rotation.z = Math.sin(this.t * 12) * 0.2;
    const p = w.player.pos;
    this.obj.lookAt(p.x, this.pos.y, p.z);
    if (this.t > 4) this.alive = false;
  }
}

// ------------------------------------------------------------------ air

function biplane(p: ReturnType<typeof params>, pattern: 'sweep' | 'flyby' | 'hover' = 'sweep') {
  const m = M.toyBiplane();
  const e = new AirEnemy(m.root, {
    pattern, p, hp: 2, radius: 2.4, score: 150,
    fire: { kind: 'spark', every: 2.6, speed: 95, damage: 8 },
    anim: (o, t) => {
      m.prop.rotation.z = t * 40;
      m.key.rotation.y = t * 3;
      o.rotateZ(Math.sin(t * 2) * 0.3);
    },
  });
  return e;
}

function bat(p: ReturnType<typeof params>) {
  return new AirEnemy(M.snowBat(), { pattern: 'swirl', p, hp: 1, radius: 1.5, score: 100, anim: flap(22, 0.8), contactDamage: 10 });
}

// ------------------------------------------------------------------ spawners

function ground<T extends GroundEnemy>(make: () => T): Spawner {
  return (w, ev) => {
    const e = make();
    e.place(w.spawnD(ev), ev.x ?? 0, w);
    w.spawn(e);
  };
}

export const northPoleEnemies: Record<string, Spawner> = {
  snowman: ground(() => new Snowman()),
  catapult: ground(() => new Catapult()),
  sentry: ground(() => new Sentry()),
  cage: ground(() => new ElfCage()),
  /** V formation of toy biplanes weaving toward you */
  biplanes: (w, ev) => {
    const n = ev.n ?? 5;
    for (let i = 0; i < n; i++) {
      const k = i - (n - 1) / 2;
      const e = biplane(params({ x0: (ev.x ?? 0) + k * 6, y0: (ev.y ?? 4) + Math.abs(k) * 2, speed: 26, amp: 7, freq: 1.1, phase: 0 }));
      e.local.d = w.spawnD(ev, 300) - w.player.d + Math.abs(k) * 12;
      w.spawn(e);
    }
  },
  /** biplanes that overtake you from behind then turn around */
  biplanesFlyby: (w, ev) => {
    const n = ev.n ?? 4;
    for (let i = 0; i < n; i++) {
      const e = biplane(params({ x0: (i - (n - 1) / 2) * 9, y0: (ev.y ?? 6) - (i % 2) * 5, speed: 34, phase: i }), 'flyby');
      e.local.d = -35 - i * 8;
      w.spawn(e);
    }
  },
  biplanesHover: (w, ev) => {
    const n = ev.n ?? 3;
    for (let i = 0; i < n; i++) {
      const e = biplane(params({ x0: (i - (n - 1) / 2) * 12, y0: (ev.y ?? 3), amp: 5, freq: 1, hoverD: 80, hoverTime: 6, speed: 20 }), 'hover');
      e.local.d = 280 + i * 15;
      w.spawn(e);
    }
  },
  bats: (w, ev) => {
    const n = ev.n ?? 6;
    for (let i = 0; i < n; i++) {
      const e = bat(params({ x0: (ev.x ?? 0) + (Math.random() - 0.5) * 20, y0: (ev.y ?? 0) + (Math.random() - 0.5) * 10, speed: 30, amp: 5, freq: 3, phase: i }));
      e.local.d = w.spawnD(ev, 260) - w.player.d + i * 10;
      w.spawn(e);
    }
  },
};
