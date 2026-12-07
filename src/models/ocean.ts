import * as THREE from 'three';
import { G, glow, mat, part, stripeTexture } from './kit';

// Enemy models face +Z (toward the player after lookAt). Ships face +Z with the bow.

const HULL = 0x6a4428;
const DARKHULL = 0x3a2616;
const SAIL = 0x3a1c26;
const ICE = 0xbfe6ff;
const ICE2 = 0x9fd0f0;
const SNOW = 0xf2f8ff;
const COAL = 0x151515;

// ------------------------------------------------------------------ air

export function stormGull(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.sphere(0.8, 8, 6), mat(0xf2f2f2), 0, 0, 0, 0, 0, 0, 0.8, 0.75, 1.5));
  g.add(part(G.sphere(0.5, 8, 6), mat(0xffffff), 0, 0.35, 1.1));
  g.add(part(G.cone(0.18, 0.8, 4), mat(0xffc21a), 0, 0.25, 1.8, Math.PI / 2, 0, 0));
  g.add(part(G.box(0.8, 0.1, 0.7), mat(0x777b84), 0, 0.05, -1.3, 0.2, 0, 0));
  g.add(part(G.box(0.55, 0.14, 0.08), mat(0x222222), -0.2, 0.68, 1.42, 0, 0, -0.5)); // angry brows
  g.add(part(G.box(0.55, 0.14, 0.08), mat(0x222222), 0.2, 0.68, 1.42, 0, 0, 0.5));
  g.add(part(G.sphere(0.1, 5, 4), glow(0xff3030, 2.6), -0.22, 0.5, 1.5));
  g.add(part(G.sphere(0.1, 5, 4), glow(0xff3030, 2.6), 0.22, 0.5, 1.5));
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.5, 0.15, 0);
    pivot.add(part(G.box(2.6, 0.08, 1.0), mat(0xd8dbe2), s * 1.3, 0, 0));
    pivot.add(part(G.box(0.8, 0.09, 0.9), mat(0x3a3d44), s * 2.5, 0, -0.05));
    pivot.userData.side = s;
    g.add(pivot);
    (g.userData.wings ??= []).push(pivot);
  }
  return g;
}

export function lightningWisp(): { root: THREE.Group; ring: THREE.Object3D } {
  const root = new THREE.Group();
  root.add(part(G.ico(1.3, 0), glow(0xfff36b, 2.8)));
  root.add(part(G.ico(0.7, 0), glow(0xffffff, 3)));
  const ring = new THREE.Group();
  ring.add(part(G.torus(2.1, 0.12, 4, 16), glow(0x6be8ff, 2.4)));
  ring.add(part(G.torus(2.1, 0.12, 4, 16), glow(0x6be8ff, 2.4), 0, 0, 0, Math.PI / 2, 0, 0));
  root.add(ring);
  root.add(part(G.sphere(2.4, 10, 8), mat(0xfff36b, { unlit: true, additive: true, transparent: true, opacity: 0.18 })));
  return { root, ring };
}

export function coalBlimp(): { root: THREE.Group; prop: THREE.Object3D } {
  const root = new THREE.Group();
  root.add(part(G.sphere(3.2, 12, 8), mat(0x2a2a30), 0, 0, 0, 0, 0, 0, 1, 0.95, 2.3));
  root.add(part(G.box(0.3, 3.4, 2.6), mat(0x5a0a14), 0, 2.6, -6.2));
  root.add(part(G.box(3.4, 0.3, 2.6), mat(0x5a0a14), 0, 0, -6.2));
  root.add(part(G.box(2.2, 1.4, 4), mat(0x3a2a20), 0, -3.4, 0.5));
  root.add(part(G.box(2.4, 0.3, 4.2), mat(0x1a1a1a), 0, -2.6, 0.5));
  root.add(part(G.cone(0.8, 1.6, 4), mat(0xd8cfb8), -1.6, 2.4, 4, 0, 0, 0.4)); // horns
  root.add(part(G.cone(0.8, 1.6, 4), mat(0xd8cfb8), 1.6, 2.4, 4, 0, 0, -0.4));
  root.add(part(G.sphere(0.45, 6, 4), glow(0xff3a1a, 2.8), -1.1, 0.9, 6.9));
  root.add(part(G.sphere(0.45, 6, 4), glow(0xff3a1a, 2.8), 1.1, 0.9, 6.9));
  root.add(part(G.box(2.4, 0.35, 0.2), glow(0xff6a1a, 2), 0, -0.6, 7.1)); // grin
  for (const x of [-0.6, 0.6]) root.add(part(G.box(0.5, 0.5, 0.2), glow(0xffb02e, 2), x, -3.3, 2.55));
  const prop = new THREE.Group();
  prop.position.set(0, -3.4, -1.8);
  prop.add(part(G.box(3, 0.3, 0.1), mat(0x777777)));
  prop.add(part(G.box(0.3, 3, 0.1), mat(0x777777)));
  root.add(prop);
  return { root, prop };
}

export function floatingMine(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.ico(1.4, 1), mat(0x2b2b30)));
  const spike = mat(0x555560);
  const dirs: [number, number, number][] = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
    [0.7, 0.7, 0], [-0.7, 0.7, 0], [0.7, -0.7, 0], [-0.7, -0.7, 0],
  ];
  for (const [x, y, z] of dirs) {
    const s = part(G.cone(0.3, 1.0, 4), spike, x * 1.6, y * 1.6, z * 1.6);
    s.lookAt(x * 10, y * 10, z * 10);
    s.rotateX(Math.PI / 2);
    g.add(s);
  }
  g.add(part(G.sphere(0.35, 6, 4), glow(0xff2020, 3), 0, 1.25, 0.5));
  // little balloon keeping it aloft
  g.add(part(G.cyl(0.04, 0.04, 2.4, 3), mat(0x222222), 0, 2.6, 0));
  g.add(part(G.sphere(1.1, 8, 6), mat(0x5a0a14), 0, 4.2, 0, 0, 0, 0, 1, 1.25, 1));
  return g;
}

// ------------------------------------------------------------------ sea units

export function buoy(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.cyl(1.6, 2.2, 2.2, 8), mat(0xffffff, { map: stripeTexture('#ffffff', '#c8102e') }), 0, 0.6, 0));
  g.add(part(G.cyl(0.25, 0.25, 2.4, 5), mat(0x333333), 0, 2.8, 0));
  g.add(part(G.ico(1.1, 0), mat(0x2b2b30), 0, 4.4, 0));
  for (const a of [0, 1, 2, 3]) {
    const ang = (a / 4) * Math.PI * 2;
    g.add(part(G.cone(0.25, 0.8, 4), mat(0x555560), Math.cos(ang) * 1.2, 4.4, Math.sin(ang) * 1.2, 0, -ang, Math.PI / 2));
  }
  g.add(part(G.cyl(0.18, 0.18, 1.6, 5), mat(0x222222), 0, 4.6, 1.0, 1.0, 0, 0)); // flak barrel
  g.add(part(G.sphere(0.3, 6, 4), glow(0xff2020, 3), 0, 5.6, 0));
  return g;
}

export interface FrigateModel {
  root: THREE.Group;
  /** sail/mast collider centres in local space with half extents */
  masts: { x: number; y: number; z: number; hx: number; hy: number; hz: number }[];
}

export function frigate(): FrigateModel {
  const root = new THREE.Group();
  root.add(part(G.box(7, 4.5, 22), mat(HULL), 0, 0.6, 0));
  root.add(part(G.box(7.4, 0.6, 22.4), mat(0x8a6a10), 0, 2.9, 0)); // gold rail
  root.add(part(G.cone(3.6, 7, 4), mat(HULL), 0, 0.8, 14.2, Math.PI / 2, Math.PI / 4, 0, 1, 1, 0.8));
  root.add(part(G.box(7, 4, 5), mat(DARKHULL), 0, 4.6, -9)); // stern cabin
  root.add(part(G.box(7.2, 0.5, 5.2), mat(0x8a6a10), 0, 6.8, -9));
  for (const x of [-1.8, 0, 1.8]) root.add(part(G.box(1, 1.2, 0.2), glow(0xffb84a, 2), x, 4.8, -11.55));
  // cannons on each side
  for (const s of [-1, 1]) for (const z of [-5, -1, 3, 7]) root.add(part(G.cyl(0.4, 0.5, 2, 6), mat(COAL), s * 3.9, 1.4, z, 0, 0, Math.PI / 2));
  const masts = [
    { z: 6, h: 26 },
    { z: -1, h: 30 },
    { z: -6.5, h: 24 },
  ];
  const out: FrigateModel['masts'] = [];
  for (const m of masts) {
    root.add(part(G.cyl(0.4, 0.5, m.h, 6), mat(DARKHULL), 0, m.h / 2 + 2, m.z));
    root.add(part(G.box(9, 6.5, 0.25), mat(SAIL), 0, m.h * 0.45 + 2, m.z));
    root.add(part(G.box(7, 5, 0.25), mat(SAIL), 0, m.h * 0.78 + 2, m.z));
    root.add(part(G.box(9.4, 0.35, 0.35), mat(DARKHULL), 0, m.h * 0.45 + 5.4, m.z));
    root.add(part(G.cone(0.6, 1.6, 4), mat(0xd8cfb8), 0, m.h * 0.45 + 2, m.z + 0.2, Math.PI / 2, 0, 0)); // skull-ish emblem
    out.push({ x: 0, y: (m.h + 4) / 2, z: m.z, hx: 4.6, hy: (m.h + 4) / 2, hz: 0.6 });
  }
  root.add(part(G.box(2.4, 1.4, 0.08), mat(0x8a0f1a), 1.2, 32.5, -1)); // flag
  root.add(part(G.sphere(0.5, 6, 4), glow(0xffb84a, 2.6), 0, 4.2, 16.5)); // bow lantern
  root.add(part(G.sphere(0.45, 6, 4), glow(0xffb84a, 2.6), -3.2, 7.4, -11.2));
  root.add(part(G.sphere(0.45, 6, 4), glow(0xffb84a, 2.6), 3.2, 7.4, -11.2));
  return { root, masts: out };
}

export function uboat(): THREE.Group {
  const g = new THREE.Group();
  const hull = mat(0x3a4a44);
  g.add(part(G.cyl(2, 2, 15, 10), hull, 0, 0, 0, Math.PI / 2, 0, 0));
  g.add(part(G.sphere(2, 10, 8), hull, 0, 0, 7.5, 0, 0, 0, 1, 1, 1.4));
  g.add(part(G.cone(2, 4, 10), hull, 0, 0, -9.4, -Math.PI / 2, 0, 0));
  g.add(part(G.box(2.2, 3.2, 4.4), mat(0x2e3a36), 0, 3, 0.6)); // conning tower
  g.add(part(G.box(2.4, 0.3, 4.6), mat(0x5a0a14), 0, 4.6, 0.6));
  g.add(part(G.cyl(0.15, 0.15, 3, 4), mat(0x222222), 0.4, 6, 1.5));
  g.add(part(G.box(0.15, 1.5, 3), mat(0x2e3a36), 0, 1, -10)); // tail fin
  g.add(part(G.cyl(0.25, 0.25, 2.2, 5), mat(COAL), 0, 2.4, 4.4, Math.PI / 2 - 0.4, 0, 0)); // deck gun
  for (const z of [-4, -1.5, 3.5, 6]) {
    g.add(part(G.sphere(0.35, 6, 4), glow(0xff4a2a, 2.4), -1.95, 0.3, z));
    g.add(part(G.sphere(0.35, 6, 4), glow(0xff4a2a, 2.4), 1.95, 0.3, z));
  }
  return g;
}

export function tanker(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.box(8, 5, 28), mat(0x6a2a1e), 0, 0.5, 0));
  g.add(part(G.box(8.2, 0.6, 28.2), mat(0x2a2a2a), 0, 3.1, 0));
  g.add(part(G.cone(4, 6, 4), mat(0x6a2a1e), 0, 0.5, 16.5, Math.PI / 2, Math.PI / 4, 0, 1, 1, 0.9));
  for (const z of [-2, 5, 11]) {
    g.add(part(G.dodeca(3), mat(COAL), 0, 4.2, z, 0.3, z, 0, 1, 0.7, 1.2));
    g.add(part(G.dodeca(1.2), glow(0xff5a1a, 1.4), 0.8, 5, z + 0.5));
  }
  g.add(part(G.box(7, 6, 6), mat(0xd8d0c0), 0, 6, -10)); // bridge
  g.add(part(G.box(7.2, 1.2, 0.2), glow(0xffd27a, 2), 0, 7.5, -6.9));
  g.add(part(G.cyl(1.2, 1.4, 6, 8), mat(0x1a1a1a), 0, 11, -11.5));
  g.add(part(G.cyl(1.25, 1.25, 1, 8), mat(0xc8102e), 0, 12.5, -11.5));
  return g;
}

// ------------------------------------------------------------------ ice & weather

export function iceberg(seed = 0): THREE.Group {
  const g = new THREE.Group();
  const r = (n: number) => {
    const s = Math.sin(seed * 91.7 + n * 13.3) * 43758.5;
    return s - Math.floor(s);
  };
  g.add(part(G.dodeca(9), mat(ICE2), 0, 4, 0, r(1), r(2), 0, 1.3, 1.2, 1.2));
  g.add(part(G.dodeca(7), mat(ICE), 2 - r(3) * 4, 15, 1, r(4), r(5), 0.3, 1, 1.9, 0.9));
  g.add(part(G.dodeca(5), mat(SNOW), -1 + r(6) * 2, 28, 0, r(7), 0, 0.2, 0.9, 1.6, 0.8));
  g.add(part(G.cone(3.5, 12, 5), mat(SNOW), r(8) * 2 - 1, 38, 0));
  g.add(part(G.dodeca(6), mat(0x86bfe6), -6, 1, 4, 0.2, 0.7, 0, 1.4, 0.7, 1.2));
  return g;
}

/** Iceberg with a hole through the middle; the player threads the gap. Gap spans x -8..8, y from sea to `top`. */
export function hollowIceberg(top: number): THREE.Group {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    g.add(part(G.box(14, top + 22, 16), mat(ICE2), s * 15, (top + 22) / 2 - 2, 0));
    g.add(part(G.dodeca(8), mat(ICE), s * 17, top + 18, 2, 0.4, 0.2, 0, 1.2, 1.4, 1.2));
    g.add(part(G.dodeca(6), mat(0x86bfe6), s * 20, 2, 6, 0.1, 0.9, 0, 1.5, 0.8, 1.3));
  }
  g.add(part(G.box(30, 14, 16), mat(ICE), 0, top + 7, 0));
  g.add(part(G.dodeca(9), mat(SNOW), 0, top + 16, 0, 0, 0.3, 0, 2.2, 0.9, 1.3));
  for (let x = -6; x <= 6; x += 3) g.add(part(G.cone(0.9, 3.5 + Math.abs(x % 2), 5), mat(0xd9f1ff), x, top - 1.6, 6, Math.PI, 0, 0));
  return g;
}

export function waterspout(height: number): { root: THREE.Group; rings: THREE.Object3D[] } {
  const root = new THREE.Group();
  const rings: THREE.Object3D[] = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    const r = 3 + Math.pow(Math.abs(k - 0.35) * 1.6, 2) * 9;
    const seg = new THREE.Group();
    seg.position.y = (k * height) | 0;
    seg.add(
      part(G.cyl(r * 1.08, r, height / n + 1, 10, true), mat(0x8fa6bf, { transparent: true, opacity: 0.55, side: THREE.DoubleSide }), 0, height / n / 2, 0),
    );
    seg.add(part(G.cyl(r * 0.6, r * 0.5, height / n + 1, 8, true), mat(0xc8d8e8, { transparent: true, opacity: 0.4, side: THREE.DoubleSide }), 0.6, height / n / 2, 0));
    root.add(seg);
    rings.push(seg);
  }
  root.add(part(G.cyl(9, 12, 3, 14, true), mat(0xe8f2ff, { transparent: true, opacity: 0.5, side: THREE.DoubleSide }), 0, 1, 0));
  return { root, rings };
}

/** Wall of water spanning the lane (scale.y animates the rise). */
export function rogueWave(): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(10, 10, 90, 12, 1, true, 0, Math.PI);
  geo.rotateZ(Math.PI / 2);
  const wave = new THREE.Mesh(geo, mat(0x1f5378, { side: THREE.DoubleSide }));
  wave.scale.set(1, 1, 0.9);
  g.add(wave);
  const crest = part(G.cyl(1.4, 1.4, 92, 8), mat(0xe8f4ff), 0, 10, -1.5, 0, 0, Math.PI / 2);
  g.add(crest);
  for (let x = -42; x <= 42; x += 6) g.add(part(G.ico(1.6, 0), mat(0xf4faff), x, 10.5, -3 + (x % 4), 0.3, x, 0));
  return g;
}

export function lightningBolt(height: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const m = mat(0xdff2ff, { unlit: true, additive: true, transparent: true, opacity: 0.95 });
  let x = 0;
  let z = 0;
  let y = height;
  let s = seed;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  while (y > 0) {
    const ny = Math.max(0, y - 6 - rnd() * 8);
    const nx = x + (rnd() - 0.5) * 7;
    const nz = z + (rnd() - 0.5) * 7;
    const len = Math.hypot(nx - x, ny - y, nz - z);
    const seg = part(G.box(0.7, len, 0.7), m, (x + nx) / 2, (y + ny) / 2, (z + nz) / 2);
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx - x, ny - y, nz - z).normalize());
    g.add(seg);
    x = nx;
    y = ny;
    z = nz;
  }
  return g;
}

export function floe(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.dodeca(4), mat(SNOW), 0, 0, 0, 0, 0, 0, 1.6, 0.25, 1.2));
  return g;
}
