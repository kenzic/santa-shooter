import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Tiny modeling kit: cached flat-shaded materials and primitive geometries so every
 * model in the game can be assembled from code. Cached resources live for the whole app.
 */

const matCache = new Map<string, THREE.Material>();
const geoCache = new Map<string, THREE.BufferGeometry>();
/** Every cached geometry, material and texture, so disposeTree() can leave them alone. */
const shared = new WeakSet<object>();

export interface MatOpts {
  emissive?: number;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  flat?: boolean;
  map?: THREE.Texture;
  unlit?: boolean;
  additive?: boolean;
  depthWrite?: boolean;
  fog?: boolean;
}

export function mat(color: number, o: MatOpts = {}): THREE.Material {
  const key = `${color}|${JSON.stringify({ ...o, map: o.map?.uuid })}`;
  let m = matCache.get(key);
  if (!m) {
    if (o.unlit) {
      m = new THREE.MeshBasicMaterial({
        color,
        transparent: !!(o.transparent || o.additive),
        opacity: o.opacity ?? 1,
        side: o.side ?? THREE.FrontSide,
        map: o.map ?? null,
        blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        depthWrite: o.depthWrite ?? !(o.transparent || o.additive),
        fog: o.fog ?? true,
      });
    } else {
      m = new THREE.MeshLambertMaterial({
        color,
        emissive: o.emissive ?? 0x000000,
        emissiveIntensity: o.emissiveIntensity ?? 1,
        transparent: !!o.transparent,
        opacity: o.opacity ?? 1,
        side: o.side ?? THREE.FrontSide,
        flatShading: o.flat ?? true,
        map: o.map ?? null,
        depthWrite: o.depthWrite ?? !o.transparent,
      });
    }
    matCache.set(key, m);
    shared.add(m);
  }
  return m;
}

/** Self-lit material that blooms (eyes, lamps, weak points). */
export const glow = (color: number, intensity = 1.6) => mat(color, { emissive: color, emissiveIntensity: intensity });

function cached<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let g = geoCache.get(key) as T | undefined;
  if (!g) {
    g = make();
    geoCache.set(key, g);
    shared.add(g);
  }
  return g;
}

export const G = {
  box: (w = 1, h = 1, d = 1) => cached(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)),
  sphere: (r = 1, w = 8, h = 6) => cached(`sph${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h)),
  ico: (r = 1, detail = 0) => cached(`ico${r},${detail}`, () => new THREE.IcosahedronGeometry(r, detail)),
  dodeca: (r = 1) => cached(`dod${r}`, () => new THREE.DodecahedronGeometry(r, 0)),
  cyl: (rt = 1, rb = 1, h = 1, seg = 8, open = false) =>
    cached(`cyl${rt},${rb},${h},${seg},${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)),
  cone: (r = 1, h = 1, seg = 8) => cached(`cone${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg)),
  torus: (r = 1, t = 0.2, rs = 6, ts = 16, arc = Math.PI * 2) =>
    cached(`tor${r},${t},${rs},${ts},${arc}`, () => new THREE.TorusGeometry(r, t, rs, ts, arc)),
  plane: (w = 1, h = 1) => cached(`pl${w},${h}`, () => new THREE.PlaneGeometry(w, h)),
  tri: () =>
    cached('tri', () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0.3, 0.3, 0, 1], 3));
      g.computeVertexNormals();
      return g;
    }),
};

/** Make a mesh with position / rotation / scale in one call. */
export function part(
  geo: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = sx,
  sz = sx,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  return m;
}

export function group(...children: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  for (const c of children) g.add(c);
  return g;
}

/**
 * Free the GPU copies of every geometry, material and material texture under root, except the
 * app-lifetime ones cached by this kit. Use it on objects that won't be drawn again. Disposing
 * something twice is harmless, so it can follow an owner's own dispose().
 */
export function disposeTree(root: THREE.Object3D) {
  const free = (r: { dispose(): void } | null | undefined) => {
    if (r && !shared.has(r)) r.dispose();
  };
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    // three.js gives every Sprite the same internal quad geometry, so leave it alone
    if (m.geometry && !(o as THREE.Sprite).isSprite) free(m.geometry);
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    if (!m.material) return;
    for (const mt of Array.isArray(m.material) ? m.material : [m.material]) {
      if (shared.has(mt)) continue;
      const uniforms = (mt as THREE.ShaderMaterial).uniforms ?? {};
      for (const v of [...Object.values(mt), ...Object.values(uniforms).map((u) => u?.value)]) {
        if ((v as THREE.Texture | null)?.isTexture) free(v as THREE.Texture);
      }
      mt.dispose();
    }
  });
}

// ---- canvas textures ----
const texCache = new Map<string, THREE.Texture>();

export function canvasTexture(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void, repeat = false) {
  let t = texCache.get(key);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d')!);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    texCache.set(key, t);
    shared.add(t);
  }
  return t;
}

/** Diagonal red/white stripes for candy canes and gun barrels. */
export function stripeTexture(a = '#ffffff', b = '#d4102a') {
  return canvasTexture(`stripe${a}${b}`, 64, 64, (ctx) => {
    ctx.fillStyle = a;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = b;
    for (let i = -64; i < 128; i += 22) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 10, 0);
      ctx.lineTo(i + 10 + 64, 64);
      ctx.lineTo(i + 64, 64);
      ctx.fill();
    }
  }, true);
}

/** Round soft dot used by sprites and particles. */
export function dotTexture() {
  return canvasTexture('dot', 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.8)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
}

/** Wrapping paper texture for presents. */
export function giftTexture(bg: string, ribbon: string) {
  return canvasTexture(`gift${bg}${ribbon}`, 64, 64, (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (let y = 4; y < 64; y += 16) for (let x = 4; x < 64; x += 16) ctx.fillRect(x + ((y / 16) % 2) * 8, y, 4, 4);
    ctx.fillStyle = ribbon;
    ctx.fillRect(27, 0, 10, 64);
    ctx.fillRect(0, 27, 64, 10);
  });
}

/** Mark an object (and its children) so Boss / enemy flashes can find meshes quickly. */
export function forEachMesh(o: THREE.Object3D, fn: (m: THREE.Mesh) => void) {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) fn(c as THREE.Mesh);
  });
}

// ---- baking: merge many solid-colour parts into one vertex-coloured mesh ----

export const vcMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
export const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

/** Merge every mesh under `root` (using each material's colour) into a single geometry. */
export function bakeGeometry(root: THREE.Object3D): THREE.BufferGeometry {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const geos: THREE.BufferGeometry[] = [];
  const m4 = new THREE.Matrix4();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const material = m.material as THREE.MeshLambertMaterial;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.applyMatrix4(m4.multiplyMatrices(inv, m.matrixWorld));
    const c = material.color ?? new THREE.Color(0xffffff);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(g);
  });
  const merged = mergeGeometries(geos, false)!;
  merged.computeBoundingSphere();
  return merged;
}

const bakedCache = new Map<string, THREE.BufferGeometry>();

/** Build once, bake, cache; return a fresh mesh sharing the baked geometry. */
export function baked(key: string, build: () => THREE.Object3D): THREE.Mesh {
  let g = bakedCache.get(key);
  if (!g) {
    g = bakeGeometry(build());
    bakedCache.set(key, g);
  }
  return new THREE.Mesh(g, vcMat);
}

/** Briefly paint every mesh of `o` white. Call again with on=false to restore. */
export function setFlash(o: THREE.Object3D, on: boolean) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh || m.userData.noFlash) return;
    if (on) {
      if (!m.userData.origMat) m.userData.origMat = m.material;
      m.material = flashMat;
    } else if (m.userData.origMat) {
      m.material = m.userData.origMat;
      m.userData.origMat = undefined;
    }
  });
}

// ---- baked models that keep glowing / textured / transparent parts as separate meshes ----

interface ModelCache {
  geo: THREE.BufferGeometry | null;
  extras: { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[]; matrix: THREE.Matrix4 }[];
}
const modelCache = new Map<string, ModelCache>();

function isSpecial(m: THREE.Material): boolean {
  const lm = m as THREE.MeshLambertMaterial;
  return (
    !!lm.map ||
    m.transparent ||
    (m as THREE.MeshBasicMaterial).isMeshBasicMaterial === true ||
    (!!lm.emissive && lm.emissive.getHex() !== 0) ||
    m.side === THREE.DoubleSide
  );
}

/**
 * Build once, then return cheap copies: plain solid-colour parts are merged into a single
 * vertex-coloured mesh, while glowing/textured parts stay separate so they keep their look.
 * Use for models without animated sub-parts.
 */
export function bakedModel(key: string, build: () => THREE.Object3D): THREE.Group {
  let c = modelCache.get(key);
  if (!c) {
    const root = build();
    root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const plain = new THREE.Group();
    const extras: ModelCache['extras'] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const matrix = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld);
      if (isSpecial(m.material as THREE.Material)) {
        extras.push({ geo: m.geometry, mat: m.material, matrix });
      } else {
        const copy = new THREE.Mesh(m.geometry, m.material);
        copy.applyMatrix4(matrix);
        plain.add(copy);
      }
    });
    c = { geo: plain.children.length ? bakeGeometry(plain) : null, extras };
    modelCache.set(key, c);
  }
  const g = new THREE.Group();
  if (c.geo) g.add(new THREE.Mesh(c.geo, vcMat));
  for (const e of c.extras) {
    const m = new THREE.Mesh(e.geo, e.mat);
    m.applyMatrix4(e.matrix);
    g.add(m);
  }
  return g;
}

export const vcGlowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
