import * as THREE from 'three';
import { ParticleSystem } from './Particles';
import { G } from '../models/kit';

const C = (hex: number) => new THREE.Color(hex);
const FIRE = [C(0xffd34d), C(0xff8a1f), C(0xff4a1a), C(0xfff2b0)];
const SMOKE = [C(0x3a3a44), C(0x55555f), C(0x2a2328)];
const CONFETTI = [C(0xff2d55), C(0x2ad45a), C(0xffd21f), C(0x2f8cff), C(0xffffff), C(0xc04dff)];
const tmp = new THREE.Color();

interface Ring {
  mesh: THREE.Mesh;
  t: number;
  life: number;
  size: number;
}

/** Visual effects: explosions, confetti, sparks, shockwave rings and screen shake. */
export class Fx {
  readonly glow: ParticleSystem;
  readonly soft: ParticleSystem;
  shakeAmount = 0;
  /** Freeze-frame time remaining (hit-stop). */
  hitStop = 0;
  private rings: Ring[] = [];
  private density: number;

  constructor(scene: THREE.Scene, mobile: boolean) {
    this.density = mobile ? 0.5 : 1;
    this.glow = new ParticleSystem(mobile ? 1200 : 3000, true);
    this.soft = new ParticleSystem(mobile ? 1000 : 2500, false);
    scene.add(this.glow.points, this.soft.points);
    for (let i = 0; i < 6; i++) {
      // each ring needs its own material because colour/opacity animate per ring
      const mesh = new THREE.Mesh(
        G.torus(1, 0.08, 4, 32),
        new THREE.MeshBasicMaterial({
          color: 0xfff3c4,
          transparent: true,
          opacity: 0.8,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      mesh.visible = false;
      scene.add(mesh);
      this.rings.push({ mesh, t: 0, life: 0, size: 1 });
    }
  }

  private n(count: number) {
    return Math.max(1, Math.round(count * this.density));
  }

  setScale(h: number, fov: number) {
    this.glow.setScale(h, fov);
    this.soft.setScale(h, fov);
  }

  explosion(p: THREE.Vector3, scale = 1, inherit?: THREE.Vector3) {
    const ix = inherit?.x ?? 0;
    const iy = inherit?.y ?? 0;
    const iz = inherit?.z ?? 0;
    // flash
    this.glow.spawn(p.x, p.y, p.z, ix, iy, iz, tmp.set(0xfff6d0), 10 * scale, 0.18, 0, 0, 1);
    for (let i = 0; i < this.n(22 * scale); i++) {
      const v = randDir(8 + Math.random() * 14 * scale);
      const c = FIRE[(Math.random() * FIRE.length) | 0];
      this.glow.spawn(p.x, p.y, p.z, v.x + ix, v.y + iy, v.z + iz, c, (1.5 + Math.random() * 2.5) * scale, 0.35 + Math.random() * 0.4, -2, 2.5, 1.2);
    }
    for (let i = 0; i < this.n(14 * scale); i++) {
      const v = randDir(4 + Math.random() * 8 * scale);
      this.glow.spawn(p.x, p.y, p.z, v.x * 3 + ix, v.y * 3 + iy, v.z * 3 + iz, tmp.set(0xffffaa), 0.45, 0.4 + Math.random() * 0.3, 15, 1.5);
    }
    for (let i = 0; i < this.n(10 * scale); i++) {
      const v = randDir(3 + Math.random() * 5);
      const c = SMOKE[(Math.random() * SMOKE.length) | 0];
      this.soft.spawn(p.x, p.y, p.z, v.x + ix * 0.6, v.y + 3 + iy * 0.6, v.z + iz * 0.6, c, (2.5 + Math.random() * 2) * scale, 0.9 + Math.random() * 0.6, -1, 1.2, 1.5);
    }
  }

  confetti(p: THREE.Vector3, count = 40, speed = 16) {
    for (let i = 0; i < this.n(count); i++) {
      const v = randDir(speed * (0.4 + Math.random() * 0.8));
      const c = CONFETTI[(Math.random() * CONFETTI.length) | 0];
      this.soft.spawn(p.x, p.y, p.z, v.x, v.y + 6, v.z, c, 0.5 + Math.random() * 0.4, 1.2 + Math.random() * 0.8, 14, 1.8);
    }
  }

  sparks(p: THREE.Vector3, color: number, count = 8, speed = 12, size = 0.5) {
    tmp.set(color);
    for (let i = 0; i < this.n(count); i++) {
      const v = randDir(speed * (0.5 + Math.random()));
      this.glow.spawn(p.x, p.y, p.z, v.x, v.y, v.z, tmp, size, 0.25 + Math.random() * 0.25, 0, 3);
    }
  }

  puff(p: THREE.Vector3, color: number, count = 8, size = 2, speed = 4, gravity = 0) {
    tmp.set(color);
    for (let i = 0; i < this.n(count); i++) {
      const v = randDir(speed * (0.5 + Math.random()));
      this.soft.spawn(p.x, p.y, p.z, v.x, v.y, v.z, tmp, size * (0.7 + Math.random() * 0.6), 0.6 + Math.random() * 0.5, gravity, 2, 1);
    }
  }

  trail(p: THREE.Vector3, color: number, size = 0.8, life = 0.25) {
    this.glow.spawn(p.x, p.y, p.z, 0, 0, 0, tmp.set(color), size, life, 0, 0, -0.5);
  }

  splash(p: THREE.Vector3, scale = 1) {
    tmp.set(0xdff4ff);
    for (let i = 0; i < this.n(26 * scale); i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 3 + Math.random() * 6 * scale;
      this.soft.spawn(p.x, p.y, p.z, Math.cos(a) * r, 10 + Math.random() * 16 * scale, Math.sin(a) * r, tmp, 1 + Math.random() * 1.5 * scale, 0.9 + Math.random() * 0.5, 30, 0.5, 0.6);
    }
  }

  /** Expanding flat ring (shockwave) at position, oriented by `up`. */
  ring(p: THREE.Vector3, size = 12, life = 0.5, up?: THREE.Vector3, color = 0xfff3c4) {
    const r = this.rings.find((x) => !x.mesh.visible) ?? this.rings[0];
    r.mesh.visible = true;
    r.mesh.position.copy(p);
    if (up) r.mesh.lookAt(p.x + up.x, p.y + up.y, p.z + up.z);
    else r.mesh.rotation.set(Math.PI / 2, 0, 0);
    (r.mesh.material as THREE.MeshBasicMaterial).color.set(color);
    r.t = 0;
    r.life = life;
    r.size = size;
  }

  shake(amount: number) {
    this.shakeAmount = Math.min(2.5, Math.max(this.shakeAmount, amount));
  }

  update(dt: number) {
    this.glow.update(dt);
    this.soft.update(dt);
    this.shakeAmount = Math.max(0, this.shakeAmount - dt * 3);
    for (const r of this.rings) {
      if (!r.mesh.visible) continue;
      r.t += dt;
      const k = r.t / r.life;
      if (k >= 1) {
        r.mesh.visible = false;
        continue;
      }
      r.mesh.scale.setScalar(0.5 + k * r.size);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k);
    }
  }

  clear() {
    this.glow.clear();
    this.soft.clear();
    for (const r of this.rings) r.mesh.visible = false;
  }
}

const dir = new THREE.Vector3();
function randDir(len: number) {
  dir.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1);
  if (dir.lengthSq() < 1e-4) dir.set(0, 1, 0);
  return dir.normalize().multiplyScalar(len);
}
