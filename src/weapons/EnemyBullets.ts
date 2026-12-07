import * as THREE from 'three';
import { G, glow, mat, part } from '../models/kit';
import type { Entity } from '../entities/Entity';
import type { World } from '../core/World';
import { PLAYER_RADIUS } from '../player/Player';

export type BulletKind =
  | 'snowball' | 'walnut' | 'coal' | 'spark' | 'fire' | 'ink' | 'cannonball'
  | 'switch' | 'flak' | 'chain' | 'musket' | 'pebble' | 'ember';

export interface BulletOpts {
  gravity?: number;
  damage?: number;
  radius?: number;
  life?: number;
  effect?: 'none' | 'ink' | 'chain';
  owner?: Entity | null;
  /** For boss weapons: a tag the boss can react to when reflected back (e.g. 'switch'). */
  tag?: string;
}

interface Bullet {
  kind: BulletKind;
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  prev: THREE.Vector3;
  vel: THREE.Vector3;
  gravity: number;
  radius: number;
  damage: number;
  life: number;
  effect: 'none' | 'ink' | 'chain';
  owner: Entity | null;
  reflected: boolean;
  tag: string;
}

function makeMesh(kind: BulletKind): THREE.Object3D {
  switch (kind) {
    case 'snowball':
      return part(G.ico(0.7, 0), mat(0xf4fbff, { emissive: 0x7aa6c4, emissiveIntensity: 0.4 }));
    case 'walnut':
      return part(G.ico(1.1, 0), mat(0x8b5a2b, { emissive: 0x3a1c00, emissiveIntensity: 0.5 }));
    case 'coal': {
      const g = new THREE.Group();
      g.add(part(G.dodeca(0.8), mat(0x1a1a1a)));
      g.add(part(G.dodeca(0.55), glow(0xff5a1a, 2.2)));
      return g;
    }
    case 'ember':
      return part(G.ico(0.55, 0), glow(0xff6a20, 2.5));
    case 'spark':
      return part(G.ico(0.6, 0), glow(0xfff36b, 2.5));
    case 'fire':
      return part(G.ico(1.0, 0), glow(0xff7a1a, 2.5));
    case 'ink':
      return part(G.sphere(1.2, 8, 6), mat(0x241238, { emissive: 0x5b2a8a, emissiveIntensity: 0.6 }));
    case 'cannonball':
      return part(G.sphere(0.9, 8, 6), mat(0x2b2b30, { emissive: 0x551100, emissiveIntensity: 0.5 }));
    case 'switch': {
      const g = new THREE.Group();
      const twig = part(G.cyl(0.12, 0.08, 3.0, 5), mat(0x6b4a2b, { emissive: 0x3d1a00, emissiveIntensity: 0.6 }), 0, 0, 0, Math.PI / 2, 0, 0);
      g.add(twig);
      g.add(part(G.cyl(0.06, 0.04, 1.0, 4), mat(0x6b4a2b), 0.25, 0, -0.4, Math.PI / 2, 0.5, 0));
      g.add(part(G.cyl(0.06, 0.04, 1.0, 4), mat(0x6b4a2b), -0.25, 0, 0.3, Math.PI / 2, -0.5, 0));
      return g;
    }
    case 'flak':
      return part(G.ico(0.7, 0), glow(0xff3344, 2.2));
    case 'chain': {
      const g = new THREE.Group();
      for (let i = 0; i < 3; i++) g.add(part(G.torus(0.6, 0.15, 5, 10), mat(0x9a9aa8, { emissive: 0x333344 }), 0, 0, i * 0.9 - 0.9, 0, i % 2 ? Math.PI / 2 : 0, 0));
      return g;
    }
    case 'musket':
      return part(G.ico(0.4, 0), glow(0xffe08a, 2.5));
    case 'pebble':
      return part(G.ico(0.5, 0), mat(0x6f6f6f, { emissive: 0x332211, emissiveIntensity: 0.4 }));
  }
}

const RADIUS: Record<BulletKind, number> = {
  snowball: 0.8, walnut: 1.2, coal: 0.9, spark: 0.7, fire: 1.1, ink: 1.3, cannonball: 1.0,
  switch: 1.0, flak: 0.8, chain: 1.4, musket: 0.5, pebble: 0.6, ember: 0.6,
};

const tmp = new THREE.Vector3();

/** Pooled enemy projectiles. */
export class EnemyBullets {
  readonly list: Bullet[] = [];
  private pool = new Map<BulletKind, THREE.Object3D[]>();

  constructor(private scene: THREE.Scene) {}

  fire(kind: BulletKind, pos: THREE.Vector3, vel: THREE.Vector3, o: BulletOpts = {}) {
    let arr = this.pool.get(kind);
    if (!arr) this.pool.set(kind, (arr = []));
    const mesh = arr.pop() ?? makeMesh(kind);
    mesh.visible = true;
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.list.push({
      kind,
      mesh,
      pos: pos.clone(),
      prev: pos.clone(),
      vel: vel.clone(),
      gravity: o.gravity ?? 0,
      radius: o.radius ?? RADIUS[kind],
      damage: o.damage ?? 10,
      life: o.life ?? 6,
      effect: o.effect ?? 'none',
      owner: o.owner ?? null,
      reflected: false,
      tag: o.tag ?? '',
    });
  }

  /** Aimed shot from `from` at the player with simple lead. */
  aimAt(w: World, kind: BulletKind, from: THREE.Vector3, speed: number, o: BulletOpts = {}, spread = 0, leadFactor = 0.8) {
    const target = tmp.copy(w.player.pos);
    const dist = from.distanceTo(target);
    const tFlight = dist / speed;
    target.addScaledVector(w.player.velocity, tFlight * leadFactor);
    if (o.gravity) target.y += 0.5 * o.gravity * tFlight * tFlight;
    const v = target.sub(from).normalize();
    if (spread) {
      v.x += (Math.random() - 0.5) * spread;
      v.y += (Math.random() - 0.5) * spread;
      v.z += (Math.random() - 0.5) * spread;
      v.normalize();
    }
    this.fire(kind, from, v.multiplyScalar(speed), o);
  }

  update(dt: number, w: World) {
    const pl = w.player;
    for (let i = this.list.length - 1; i >= 0; i--) {
      // a hit can clear the whole list (e.g. a reflected shot finishing a boss)
      if (i >= this.list.length) continue;
      const b = this.list[i];
      b.life -= dt;
      b.prev.copy(b.pos);
      b.vel.y -= b.gravity * dt;
      b.pos.addScaledVector(b.vel, dt);
      b.mesh.position.copy(b.pos);
      if (b.kind === 'switch' || b.kind === 'chain') b.mesh.lookAt(tmp.copy(b.pos).add(b.vel));
      else {
        b.mesh.rotation.x += dt * 6;
        b.mesh.rotation.y += dt * 4;
      }
      if (b.kind === 'fire' || b.kind === 'ember' || b.kind === 'coal') {
        if (Math.random() < 0.5) w.fx.trail(b.pos, 0xff6a1a, 1.2, 0.3);
      }

      let remove = b.life <= 0;
      if (!remove && b.reflected) {
        if (w.projectileHit(b.prev, b.pos, b.radius, 6, 'reflect', b.tag)) remove = true;
      } else if (!remove && pl.alive) {
        const r = b.radius + PLAYER_RADIUS;
        const dx = b.pos.x - pl.pos.x;
        const dy = b.pos.y - pl.pos.y;
        const dz = b.pos.z - pl.pos.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (pl.rolling && d2 <= (r + 3) * (r + 3)) {
          this.reflect(b, w);
        } else if (d2 <= r * r) {
          if (pl.damage(b.damage, w)) {
            if (b.effect === 'ink') w.hud.inkSplat();
            if (b.effect === 'chain') {
              pl.chained = 1.6;
              w.radio.say('tinsel', "He's got you in chains! Roll to break free!", 2.5);
            }
          }
          w.fx.sparks(b.pos, 0xffffff, 6, 10);
          remove = true;
        }
      }
      if (!remove && b.pos.y < w.groundY(b.pos.x, b.pos.z)) {
        remove = true;
        if (w.level.id === 2) w.fx.splash(b.pos, 0.3);
        else w.fx.puff(b.pos, 0xe8f0ff, 5, 1.5, 4);
      }
      // too far behind the player
      if (!remove && tmp.subVectors(b.pos, pl.pos).dot(pl.frame.fwd) < -60) remove = true;
      if (remove && this.list[i] === b) this.removeAt(i);
    }
  }

  private reflect(b: Bullet, w: World) {
    b.reflected = true;
    const speed = Math.max(80, b.vel.length() * 1.4);
    if (b.owner && b.owner.alive) b.vel.subVectors(b.owner.pos, b.pos).normalize().multiplyScalar(speed);
    else if (w.boss && b.tag) b.vel.subVectors(w.boss.focus, b.pos).normalize().multiplyScalar(speed);
    else b.vel.copy(w.player.aimDir).multiplyScalar(speed);
    b.gravity = 0;
    b.life = 3;
    w.sfx.play('deflect');
    w.fx.sparks(b.pos, 0xbfe8ff, 8, 14);
    w.onDeflect(b.tag);
  }

  private removeAt(i: number) {
    const b = this.list[i];
    b.mesh.visible = false;
    this.scene.remove(b.mesh);
    this.pool.get(b.kind)!.push(b.mesh);
    this.list[i] = this.list[this.list.length - 1];
    this.list.pop();
  }

  clear() {
    for (let i = this.list.length - 1; i >= 0; i--) this.removeAt(i);
  }
}
