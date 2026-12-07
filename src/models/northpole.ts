import * as THREE from 'three';
import { G, glow, mat, part, stripeTexture } from './kit';

// All enemy models face +Z (toward the player after lookAt). Scenery is built at the origin.

const SNOW = 0xf4f8ff;
const ICE = 0xbfe6ff;
const WOOD = 0x7a4a26;
const DARKWOOD = 0x4a2c16;
const COAL = 0x161616;

// ------------------------------------------------------------------ scenery (baked)

export function pineTree(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.cyl(0.6, 0.8, 3, 6), mat(0x5a3a1e), 0, 1.5, 0));
  const tiers = [
    [4.2, 6, 5],
    [3.3, 5, 8.5],
    [2.3, 4.2, 11.8],
  ];
  for (const [r, h, y] of tiers) {
    g.add(part(G.cone(r, h, 7), mat(0x1d5a3a), 0, y, 0));
    g.add(part(G.cone(r * 0.55, h * 0.4, 7), mat(SNOW), 0, y + h * 0.32, 0));
  }
  return g;
}

export function cottage(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.box(10, 7, 8), mat(0xc77b4a), 0, 3.5, 0)); // gingerbread walls
  g.add(part(G.box(10.4, 0.6, 8.4), mat(SNOW), 0, 0.3, 0)); // icing base
  // roof
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 6.8, 5, 4, 1), mat(0xb4202e));
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.08, 1, 0.85);
  roof.position.y = 9.5;
  g.add(roof);
  const snowRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 5, 3.3, 4, 1), mat(SNOW));
  snowRoof.rotation.y = Math.PI / 4;
  snowRoof.scale.set(1.08, 1, 0.85);
  snowRoof.position.y = 10.6;
  g.add(snowRoof);
  g.add(part(G.box(1.6, 4, 1.6), mat(0x8a3a2a), 2.8, 11, 0)); // chimney
  g.add(part(G.box(2, 3.6, 0.3), mat(DARKWOOD), 0, 1.8, 4.05)); // door
  return g;
}

export function cottageWindows(): THREE.Group {
  const g = new THREE.Group();
  const m = mat(0xffd47a);
  g.add(part(G.box(1.8, 1.8, 0.2), m, -3, 4, 4.05));
  g.add(part(G.box(1.8, 1.8, 0.2), m, 3, 4, 4.05));
  g.add(part(G.box(0.2, 1.8, 1.8), m, 5.05, 4, 0));
  g.add(part(G.box(0.2, 1.8, 1.8), m, -5.05, 4, 0));
  return g;
}

export function iceCliff(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.dodeca(10), mat(0x9fd0f0), 0, 8, 0, 0.3, 0.2, 0, 1.4, 3.2, 1.2));
  g.add(part(G.dodeca(8), mat(0xcbeaff), 6, 18, 4, 0.8, 0.5, 0.2, 1, 2.6, 1));
  g.add(part(G.dodeca(7), mat(0x86bfe6), -5, 4, -6, 0.1, 1.2, 0.4, 1.6, 1.4, 1.3));
  g.add(part(G.cone(5, 16, 5), mat(SNOW), 2, 34, 1));
  return g;
}

export function iceSpire(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.cone(4, 30, 5), mat(0xa8dcff), 0, 15, 0));
  g.add(part(G.cone(2.4, 18, 5), mat(0xd9f1ff), 3, 9, 2, 0, 0, -0.2));
  return g;
}

export function krampusBanner(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.cyl(0.25, 0.25, 14, 5), mat(0x222222), 0, 7, 0));
  g.add(part(G.box(4, 6, 0.15), mat(0x5a0a14), 2.1, 10.5, 0));
  g.add(part(G.cone(0.9, 1.4, 3), mat(0x5a0a14), 2.1, 7, 0, Math.PI, 0, 0, 2.2, 1, 0.15));
  g.add(part(G.cone(0.3, 1.2, 4), mat(0xcccccc), 1.2, 12.2, 0.1, 0, 0, 0.4)); // horns emblem
  g.add(part(G.cone(0.3, 1.2, 4), mat(0xcccccc), 3.0, 12.2, 0.1, 0, 0, -0.4));
  return g;
}

export function lampPost(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.cyl(0.25, 0.3, 8, 6), mat(0xeeeeee, { map: stripeTexture() }), 0, 4, 0));
  g.add(part(G.torus(0.9, 0.25, 5, 10, Math.PI), mat(0xeeeeee, { map: stripeTexture() }), 0.9, 8, 0));
  return g;
}

export function workshop(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.box(60, 30, 40), mat(0xb4202e), 0, 15, 0));
  g.add(part(G.box(62, 2, 42), mat(0xe8b923), 0, 30, 0));
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 40, 22, 4, 1), mat(0x2a6a3a));
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.1, 1, 0.75);
  roof.position.y = 42;
  g.add(roof);
  g.add(part(G.box(10, 30, 10), mat(0xb4202e), 0, 60, 0)); // clock tower
  g.add(part(G.cone(8, 14, 4), mat(0x2a6a3a), 0, 82, 0, 0, Math.PI / 4, 0));
  g.add(part(G.cyl(4, 4, 0.6, 16), mat(0xfff6dc), 0, 64, 5.2, Math.PI / 2, 0, 0)); // clock face
  g.add(part(G.box(16, 14, 0.6), mat(DARKWOOD), 0, 7, 20.2)); // doors
  for (const s of [-1, 1]) {
    g.add(part(G.cyl(1.5, 1.5, 34, 8, false), mat(0xeeeeee, { map: stripeTexture() }), s * 33, 17, 22));
  }
  return g;
}

export function workshopFireWindows(): THREE.Group {
  const g = new THREE.Group();
  for (const x of [-22, -11, 11, 22]) {
    g.add(part(G.box(6, 7, 0.4), glow(0xff7a1a, 2.2), x, 18, 20.3));
  }
  return g;
}

// ------------------------------------------------------------------ enemies

export function snowman(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.ico(2.3, 1), mat(SNOW), 0, 2.1, 0));
  g.add(part(G.ico(1.7, 1), mat(SNOW), 0, 5.4, 0));
  g.add(part(G.ico(1.15, 1), mat(SNOW), 0, 7.9, 0));
  g.add(part(G.torus(1.15, 0.35, 5, 10), mat(0xc8102e), 0, 7.0, 0, Math.PI / 2, 0, 0)); // scarf
  g.add(part(G.cone(0.25, 1.4, 5), mat(0xff8a1a), 0, 7.9, 1.6, Math.PI / 2, 0, 0)); // carrot
  g.add(part(G.cyl(1.4, 1.4, 0.2, 10), mat(COAL), 0, 8.9, 0));
  g.add(part(G.cyl(0.9, 0.9, 1.8, 10), mat(COAL), 0, 9.9, 0));
  g.add(part(G.cyl(0.92, 0.92, 0.3, 10), mat(0xc8102e), 0, 9.25, 0));
  g.add(part(G.cyl(0.12, 0.08, 3.2, 4), mat(DARKWOOD), -2.6, 6.2, 0.4, 0.3, 0, 1.0));
  g.add(part(G.cyl(0.12, 0.08, 3.2, 4), mat(DARKWOOD), 2.6, 6.6, 0.6, 0.6, 0, -0.7));
  for (const y of [4.6, 5.6, 6.4]) g.add(part(G.sphere(0.18, 5, 4), mat(COAL), 0, y, 1.65));
  g.add(part(G.sphere(0.2, 5, 4), glow(0xff2020, 2.6), -0.42, 8.25, 1.02));
  g.add(part(G.sphere(0.2, 5, 4), glow(0xff2020, 2.6), 0.42, 8.25, 1.02));
  return g;
}

export function catapult(): { root: THREE.Group; arm: THREE.Group } {
  const root = new THREE.Group();
  root.add(part(G.box(4.4, 1, 6), mat(WOOD), 0, 1.4, 0));
  for (const [x, z] of [
    [-2.4, -2],
    [2.4, -2],
    [-2.4, 2],
    [2.4, 2],
  ]) root.add(part(G.cyl(1, 1, 0.5, 8), mat(DARKWOOD), x, 1, z, 0, 0, Math.PI / 2));
  root.add(part(G.box(0.5, 4, 0.5), mat(WOOD), -1.6, 3.6, 0));
  root.add(part(G.box(0.5, 4, 0.5), mat(WOOD), 1.6, 3.6, 0));
  root.add(part(G.box(3.6, 0.5, 0.5), mat(WOOD), 0, 5.4, 0));
  root.add(part(G.box(3, 0.6, 2), mat(0x5a0a14), 0, 2.2, -2.2)); // counterweight
  const arm = new THREE.Group();
  arm.position.set(0, 2.4, -1);
  arm.add(part(G.box(0.5, 0.5, 7), mat(WOOD), 0, 0, 3.5));
  arm.add(part(G.cyl(0.9, 0.6, 0.8, 8), mat(DARKWOOD), 0, 0.5, 7));
  arm.add(part(G.dodeca(0.6), mat(COAL), 0, 1.1, 7));
  arm.add(part(G.dodeca(0.4), glow(0xff5a1a, 2), 0.3, 1.2, 7.2));
  arm.rotation.x = 0.5;
  root.add(arm);
  return { root, arm };
}

export function toyBiplane(): { root: THREE.Group; prop: THREE.Object3D; key: THREE.Object3D } {
  const root = new THREE.Group();
  const body = mat(0x2a6bd6);
  root.add(part(G.cyl(0.6, 0.45, 3.6, 8), body, 0, 0, 0, Math.PI / 2, 0, 0));
  root.add(part(G.cone(0.6, 0.8, 8), mat(0xd4102a), 0, 0, 2.2, Math.PI / 2, 0, 0));
  root.add(part(G.box(5.6, 0.15, 1.1), mat(0xf5c518), 0, 0.85, 0.3));
  root.add(part(G.box(5.0, 0.15, 1.0), mat(0xf5c518), 0, -0.45, 0.3));
  for (const x of [-2, 2]) root.add(part(G.cyl(0.06, 0.06, 1.3, 4), mat(0x333333), x, 0.2, 0.3));
  root.add(part(G.box(0.12, 1.1, 0.9), mat(0xd4102a), 0, 0.6, -1.6));
  root.add(part(G.box(2, 0.12, 0.7), mat(0xf5c518), 0, 0.1, -1.6));
  root.add(part(G.sphere(0.14, 5, 4), glow(0xff2a2a, 2.6), -0.3, 0.28, 1.7));
  root.add(part(G.sphere(0.14, 5, 4), glow(0xff2a2a, 2.6), 0.3, 0.28, 1.7));
  const prop = new THREE.Group();
  prop.position.set(0, 0, 2.65);
  prop.add(part(G.box(2.2, 0.25, 0.08), mat(0x6b4a2b)));
  root.add(prop);
  const key = new THREE.Group();
  key.position.set(0, 1.0, -0.4);
  key.add(part(G.cyl(0.08, 0.08, 0.6, 4), mat(0xe8b923), 0, 0, 0));
  key.add(part(G.torus(0.3, 0.08, 4, 8), mat(0xe8b923), 0.32, 0.35, 0, 0, Math.PI / 2, 0));
  key.add(part(G.torus(0.3, 0.08, 4, 8), mat(0xe8b923), -0.32, 0.35, 0, 0, Math.PI / 2, 0));
  root.add(key);
  return { root, prop, key };
}

export function snowBat(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.sphere(0.8, 7, 5), mat(0xbfe0ff), 0, 0, 0, 0, 0, 0, 1, 1.1, 1));
  g.add(part(G.cone(0.25, 0.6, 4), mat(0xbfe0ff), -0.4, 0.9, 0, 0, 0, 0.3));
  g.add(part(G.cone(0.25, 0.6, 4), mat(0xbfe0ff), 0.4, 0.9, 0, 0, 0, -0.3));
  g.add(part(G.sphere(0.13, 5, 4), glow(0x30f0ff, 2.6), -0.25, 0.2, 0.7));
  g.add(part(G.sphere(0.13, 5, 4), glow(0x30f0ff, 2.6), 0.25, 0.2, 0.7));
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.6, 0.2, 0);
    const wing = part(G.tri(), mat(0x7fb4e6, { side: THREE.DoubleSide }), 0, 0, 0, Math.PI / 2, 0, 0, 2.0, 1, 1.4);
    wing.scale.x *= s;
    pivot.add(wing);
    pivot.userData.side = s;
    g.add(pivot);
    (g.userData.wings ??= []).push(pivot);
  }
  return g;
}

export function nutcrackerSentry(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.box(0.6, 1.6, 0.6), mat(0x1e3c8c), -0.4, 0.8, 0));
  g.add(part(G.box(0.6, 1.6, 0.6), mat(0x1e3c8c), 0.4, 0.8, 0));
  g.add(part(G.box(1.6, 1.8, 1.0), mat(0xc8102e), 0, 2.5, 0));
  g.add(part(G.box(1.7, 0.25, 1.05), mat(0xe8b923), 0, 1.75, 0));
  g.add(part(G.box(1.1, 1.1, 1.0), mat(0xf1c9a0), 0, 3.9, 0));
  g.add(part(G.box(1.15, 0.6, 0.4), mat(0xffffff), 0, 3.45, 0.4)); // beard
  g.add(part(G.cyl(0.6, 0.6, 1.6, 8), mat(COAL), 0, 5.2, 0));
  g.add(part(G.sphere(0.25, 5, 4), mat(0xe8b923), 0, 6.1, 0));
  g.add(part(G.cyl(0.08, 0.08, 2.6, 5), mat(0x555555), 0.9, 2.8, 0.6, 1.2, 0, 0)); // musket
  g.add(part(G.sphere(0.1, 5, 4), glow(0xff3030, 2.5), -0.25, 4.05, 0.52));
  g.add(part(G.sphere(0.1, 5, 4), glow(0xff3030, 2.5), 0.25, 4.05, 0.52));
  return g;
}

export function watchtower(height = 14): THREE.Group {
  const g = new THREE.Group();
  for (const [x, z] of [
    [-2, -2],
    [2, -2],
    [-2, 2],
    [2, 2],
  ]) g.add(part(G.box(0.5, height, 0.5), mat(WOOD), x, height / 2, z));
  g.add(part(G.box(5.2, 0.6, 5.2), mat(DARKWOOD), 0, height, 0));
  g.add(part(G.box(5.2, 1, 0.25), mat(WOOD), 0, height + 0.8, 2.5));
  g.add(part(G.box(5.2, 1, 0.25), mat(WOOD), 0, height + 0.8, -2.5));
  g.add(part(G.box(4, 0.3, 0.3), mat(WOOD), 0, height * 0.5, 2.1, 0, 0, 0.6));
  g.add(part(G.box(4, 0.3, 0.3), mat(WOOD), 0, height * 0.5, -2.1, 0, 0, -0.6));
  return g;
}

export function elfCage(): { root: THREE.Group; elf: THREE.Group; lock: THREE.Object3D } {
  const root = new THREE.Group();
  root.add(part(G.cyl(2.2, 2.4, 0.6, 10), mat(DARKWOOD), 0, 0.3, 0));
  root.add(part(G.cyl(2.2, 2.2, 0.4, 10), mat(0x333333), 0, 4.1, 0));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    root.add(part(G.cyl(0.1, 0.1, 3.6, 4), mat(0x555566), Math.cos(a) * 1.9, 2.2, Math.sin(a) * 1.9));
  }
  const lock = part(G.box(0.9, 0.9, 0.4), glow(0xffd34d, 1.8), 0, 2.2, 2.1);
  root.add(lock);
  const elf = new THREE.Group();
  elf.add(part(G.cyl(0.55, 0.7, 1.4, 8), mat(0x1f9a49), 0, 1.4, 0));
  elf.add(part(G.sphere(0.5, 8, 6), mat(0xf1c9a0), 0, 2.5, 0));
  elf.add(part(G.cone(0.5, 1.4, 8), mat(0xc8102e), 0, 3.4, -0.1, -0.3, 0, 0));
  elf.add(part(G.sphere(0.15, 5, 4), mat(0xffffff), 0, 4.0, -0.4));
  elf.add(part(G.cone(0.12, 0.5, 4), mat(0xf1c9a0), -0.5, 2.6, 0, 0, 0, 1.3));
  elf.add(part(G.cone(0.12, 0.5, 4), mat(0xf1c9a0), 0.5, 2.6, 0, 0, 0, -1.3));
  elf.add(part(G.box(0.4, 0.4, 0.4), mat(0xe8b923), 0, 1.4, 0.55));
  root.add(elf);
  return { root, elf, lock };
}

export function icicle(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.cone(1.3, 8, 6), mat(ICE, { emissive: 0x2a5a80, emissiveIntensity: 0.5 }), 0, 0, 0, Math.PI, 0, 0));
  g.add(part(G.cone(0.6, 4, 5), mat(0xe6f6ff), 1.2, 1.5, 0.4, Math.PI, 0, 0));
  return g;
}

export function iceSlab(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.box(30, 4, 10), mat(0x9fd0f0), 0, 0, 0));
  g.add(part(G.box(26, 2, 8), mat(SNOW), 0, 2.6, 0));
  return g;
}

export function icePillar(height: number, r = 3.4): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.cyl(r * 0.85, r, height, 6), mat(0x9fd0f0, { emissive: 0x1a4060, emissiveIntensity: 0.4 }), 0, height / 2, 0));
  g.add(part(G.cone(r * 1.1, 6, 6), mat(SNOW), 0, height + 2, 0));
  g.add(part(G.dodeca(r * 1.2), mat(0xcbeaff), 0, 1, 0, 0, 0, 0, 1, 0.5, 1));
  return g;
}

export function candyTower(height: number): { root: THREE.Group; light: THREE.Object3D } {
  const root = new THREE.Group();
  const stripe = mat(0xffffff, { map: stripeTexture() });
  root.add(part(G.cyl(0.8, 1.0, height, 8), stripe, 0, height / 2, 0));
  root.add(part(G.torus(2.2, 0.8, 6, 12, Math.PI), stripe, 2.2, height, 0));
  root.add(part(G.cyl(2.4, 2.6, 1.2, 8), mat(0x555566), 0, height * 0.6, 0));
  const light = part(G.sphere(0.6, 6, 4), glow(0xff2a2a, 3), 4.4, height - 0.6, 0);
  root.add(light);
  return { root, light };
}

export function crane(): { root: THREE.Group; jib: THREE.Group; rope: THREE.Group; crate: THREE.Object3D } {
  const root = new THREE.Group();
  root.add(part(G.box(2.4, 44, 2.4), mat(0xe8b923), 0, 22, 0));
  for (let y = 4; y < 44; y += 6) root.add(part(G.box(2.6, 0.4, 2.6), mat(0x8a6a10), 0, y, 0));
  const jib = new THREE.Group();
  jib.position.y = 42;
  jib.add(part(G.box(40, 1.6, 1.8), mat(0xe8b923), 18, 0, 0));
  jib.add(part(G.box(8, 2, 3), mat(0x555566), -6, 0, 0)); // counterweight
  jib.add(part(G.box(3, 3, 3), mat(0x445577), 0, 2, 0)); // cab
  const rope = new THREE.Group();
  rope.position.set(34, -0.8, 0);
  rope.add(part(G.cyl(0.08, 0.08, 14, 4), mat(0x222222), 0, -7, 0));
  const crate = part(G.box(4, 4, 4), mat(0xc8102e, { map: undefined }), 0, -16, 0);
  rope.add(crate);
  rope.add(part(G.box(4.2, 0.6, 4.2), mat(0xf5d020), 0, -16, 0));
  rope.add(part(G.box(0.6, 4.2, 4.2), mat(0xf5d020), 0, -16, 0));
  jib.add(rope);
  root.add(jib);
  return { root, jib, rope, crate };
}

export function auroraCrystal(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.ico(2.4, 0), mat(0x7affc8, { emissive: 0x20d48a, emissiveIntensity: 1.2, transparent: true, opacity: 0.85 }), 0, 0, 0, 0, 0, 0, 1, 1.6, 1));
  g.add(part(G.ico(1.2, 0), glow(0xc58aff, 2), 0, 0, 0));
  return g;
}
