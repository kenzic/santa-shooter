import * as THREE from 'three';
import { G, canvasTexture, glow, mat, part } from './kit';

// Enemy models face +Z. Scenery is built at the origin with +Z toward the flight path.

const SNOW = 0xf2f6ff;
const BRICK = 0x8a3b2c;

// ------------------------------------------------------------------ building shader (instancing-friendly lit windows)

const BVERT = /* glsl */ `
uniform vec3 baseColor;
varying vec3 vLocal;
varying vec3 vNormalL;
varying vec3 vWorldNormal;
varying vec3 vColor;
varying float vSeed;
#include <fog_pars_vertex>
void main() {
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix;
  #endif
  vec3 sc = vec3(length(m[0].xyz), length(m[1].xyz), length(m[2].xyz));
  vLocal = position * sc;
  vNormalL = normal;
  vWorldNormal = normalize(mat3(m) * normal);
  vColor = baseColor;
  #ifdef USE_INSTANCING_COLOR
    vColor = instanceColor;
  #endif
  vSeed = fract(sin(dot(m[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
  vec4 mvPosition = viewMatrix * m * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const BFRAG = /* glsl */ `
uniform vec3 lightDir;
uniform vec3 windowColor;
uniform vec3 roofColor;
uniform float litChance;
uniform float ambient;
varying vec3 vLocal;
varying vec3 vNormalL;
varying vec3 vWorldNormal;
varying vec3 vColor;
varying float vSeed;
#include <fog_pars_fragment>
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  vec3 n = normalize(vWorldNormal);
  float diff = ambient + (1.0 - ambient) * max(dot(n, normalize(lightDir)), 0.0);
  vec3 col;
  if (abs(vNormalL.y) > 0.5) {
    col = roofColor * diff;
  } else {
    float u = abs(vNormalL.x) > 0.5 ? vLocal.z : vLocal.x;
    float v = vLocal.y;
    vec2 g = vec2(u / 3.2, v / 4.0);
    vec2 cell = floor(g);
    vec2 f = fract(g);
    float win = step(0.25, f.x) * step(f.x, 0.75) * step(0.3, f.y) * step(f.y, 0.75) * step(3.0, v);
    float face = abs(vNormalL.x) > 0.5 ? sign(vNormalL.x) : 2.0 * sign(vNormalL.z);
    float h = hash(cell + vec2(vSeed * 91.7, face * 13.3));
    float lit = step(1.0 - litChance, h);
    vec3 wall = vColor * diff;
    vec3 warm = mix(windowColor, vec3(1.0, 0.9, 0.7), hash(cell + 3.1)) * (0.55 + 0.35 * h);
    vec3 dark = vec3(0.03, 0.04, 0.08);
    col = mix(wall, mix(dark, warm, lit), win);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

let buildingMatCache: THREE.ShaderMaterial | null = null;

/** Shared material: walls with procedural lit windows, snowy roofs. Works with InstancedMesh + instanceColor. */
export function buildingMaterial(): THREE.ShaderMaterial {
  if (!buildingMatCache) {
    buildingMatCache = new THREE.ShaderMaterial({
      vertexShader: BVERT,
      fragmentShader: BFRAG,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          baseColor: { value: new THREE.Color(0x4a5263) },
          lightDir: { value: new THREE.Vector3(-0.4, 0.8, 0.45).normalize() },
          windowColor: { value: new THREE.Color(0xffc45a) },
          roofColor: { value: new THREE.Color(0x9aa6bf) },
          litChance: { value: 0.36 },
          ambient: { value: 0.4 },
        },
      ]),
      fog: true,
    });
  }
  return buildingMatCache;
}

/** A material variant with its own base colour (for non-instanced buildings). */
const tintCache = new Map<number, THREE.ShaderMaterial>();
export function buildingMaterialTint(color: number): THREE.ShaderMaterial {
  let m = tintCache.get(color);
  if (!m) {
    const base = buildingMaterial();
    m = base.clone();
    m.uniforms = THREE.UniformsUtils.merge([base.uniforms]);
    m.uniforms.baseColor.value = new THREE.Color(color);
    tintCache.set(color, m);
  }
  return m;
}

let boxBottom: THREE.BoxGeometry | null = null;
/** Unit box with its origin at the bottom centre. */
export function unitBuildingGeo(): THREE.BoxGeometry {
  if (!boxBottom) {
    boxBottom = new THREE.BoxGeometry(1, 1, 1);
    boxBottom.translate(0, 0.5, 0);
  }
  return boxBottom;
}

export const BUILDING_COLORS = [0x5a3a33, 0x4a5263, 0x3c4a66, 0x7a6a55, 0x2e3444, 0x6b4a3a, 0x58606e];

// ------------------------------------------------------------------ houses

export const HOUSE_COLORS = [0xe9e4d8, 0x5a7aa0, 0x9a3b32, 0xd8c27a];

/** Colonial house; chimney top is at local (2.2, 11, 0). */
export function colonialHouse(color: number): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.box(9, 6, 7), mat(color), 0, 3, 0));
  g.add(part(G.box(9.4, 0.5, 7.4), mat(0xdddddd), 0, 0.25, 0));
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 6.2, 4, 4, 1), mat(0x3a3a44));
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.15, 1, 0.92);
  roof.position.y = 8;
  g.add(roof);
  const snow = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 4.6, 2.9, 4, 1), mat(SNOW));
  snow.rotation.y = Math.PI / 4;
  snow.scale.set(1.15, 1, 0.92);
  snow.position.y = 8.8;
  g.add(snow);
  g.add(part(G.box(1.6, 4.5, 1.6), mat(BRICK), 2.2, 8.75, 0));
  g.add(part(G.box(1.9, 0.4, 1.9), mat(0x6a2a20), 2.2, 11, 0));
  g.add(part(G.box(1.8, 3.2, 0.25), mat(0x2a4a2a), 0, 1.6, 3.55));
  g.add(part(G.torus(0.6, 0.22, 4, 10), mat(0x1e7a3a), 0, 2.8, 3.75)); // door wreath
  return g;
}

/** Glow parts for a house: windows and a string of coloured lights along the eaves. */
export function houseLights(): THREE.Group {
  const g = new THREE.Group();
  const w = mat(0xffd27a);
  for (const x of [-2.8, 2.8]) {
    g.add(part(G.box(1.5, 1.6, 0.2), w, x, 3.6, 3.55));
    g.add(part(G.box(1.5, 1.6, 0.2), w, x, 3.6, -3.55));
  }
  g.add(part(G.box(0.2, 1.6, 1.5), w, 4.55, 3.6, 0));
  g.add(part(G.box(0.2, 1.6, 1.5), w, -4.55, 3.6, 0));
  const bulbs = [0xff3344, 0x33ff66, 0x3388ff, 0xffdd33];
  for (let i = 0; i < 10; i++) {
    const x = -4.4 + i * 0.98;
    g.add(part(G.box(0.3, 0.3, 0.3), mat(bulbs[i % 4]), x, 6.1, 3.9));
    g.add(part(G.box(0.3, 0.3, 0.3), mat(bulbs[(i + 2) % 4]), x, 6.1, -3.9));
  }
  return g;
}

export function streetLamp(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.cyl(0.18, 0.25, 7, 6), mat(0x222228), 0, 3.5, 0));
  g.add(part(G.box(1.6, 0.2, 0.2), mat(0x222228), 0.6, 7, 0));
  return g;
}
export function streetLampGlow(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.sphere(0.45, 6, 4), mat(0xffe2a0), 1.3, 6.7, 0));
  return g;
}

export function lighthouse(): { root: THREE.Group; beam: THREE.Mesh } {
  const root = new THREE.Group();
  root.add(part(G.dodeca(14), mat(0x3a3d48), 0, 2, 0, 0, 0, 0, 1, 0.4, 1));
  for (let i = 0; i < 6; i++) {
    root.add(part(G.cyl(4 - i * 0.3, 4.2 - i * 0.3, 6, 12), mat(i % 2 ? 0xc8102e : 0xf4f4f4), 0, 7 + i * 6, 0));
  }
  root.add(part(G.cyl(3.2, 3.2, 1, 12), mat(0x222222), 0, 43, 0));
  root.add(part(G.cyl(2.2, 2.2, 3.6, 10), glow(0xfff2b0, 2.6), 0, 45.3, 0));
  root.add(part(G.cone(3, 3, 10), mat(0xc8102e), 0, 48.6, 0));
  const beamGeo = new THREE.ConeGeometry(14, 160, 16, 1, true);
  beamGeo.translate(0, -80, 0);
  beamGeo.rotateZ(Math.PI / 2);
  const beam = new THREE.Mesh(
    beamGeo,
    new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.position.y = 45.3;
  root.add(beam);
  return { root, beam };
}

export function pier(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.box(8, 1, 90), mat(0x5a4030), 0, 2.5, 0));
  for (let z = -42; z <= 42; z += 12) {
    g.add(part(G.cyl(0.5, 0.5, 4, 5), mat(0x3a2a20), -3.5, 1, z));
    g.add(part(G.cyl(0.5, 0.5, 4, 5), mat(0x3a2a20), 3.5, 1, z));
  }
  return g;
}

export function boat(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.box(6, 3, 18), mat(0x2a4a6a), 0, 1, 0));
  g.add(part(G.cone(3.05, 6, 4), mat(0x2a4a6a), 0, 1, -12, -Math.PI / 2, Math.PI / 4, 0, 1, 1, 0.7));
  g.add(part(G.box(6.2, 0.6, 18.2), mat(0xeeeeee), 0, 2.6, 0));
  g.add(part(G.box(4.5, 3.4, 6), mat(0xe8e8e8), 0, 4.5, 3));
  g.add(part(G.cyl(0.2, 0.2, 10, 4), mat(0xcccccc), 0, 8, -2));
  return g;
}
export function boatLights(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.box(4.6, 1, 0.2), mat(0xffd27a), 0, 5, 6.05));
  g.add(part(G.box(0.4, 0.4, 0.4), mat(0xff3333), 0, 13, -2));
  for (let i = 0; i < 6; i++) g.add(part(G.box(0.3, 0.3, 0.3), mat([0xff3344, 0x33ff66, 0xffdd33][i % 3]), 0, 12 - i * 1.6, -2 - i * 1.4));
  return g;
}

export function warehouse(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.box(40, 14, 24), mat(0x6a4a3a), 0, 7, 0));
  g.add(part(G.box(41, 1.2, 25), mat(SNOW), 0, 14.6, 0));
  for (let x = -15; x <= 15; x += 10) g.add(part(G.box(6, 8, 0.4), mat(0x3a3a44), x, 4, 12.1));
  return g;
}

export function harborCrane(): THREE.Group {
  const g = new THREE.Group();
  for (const x of [-6, 6]) for (const z of [-5, 5]) g.add(part(G.box(1.4, 30, 1.4), mat(0xc8402e), x, 15, z));
  g.add(part(G.box(14, 4, 12), mat(0xc8402e), 0, 31, 0));
  g.add(part(G.box(4, 3, 60), mat(0xc8402e), 0, 34, -14));
  g.add(part(G.box(4, 4, 6), mat(0x333344), 0, 36, 6));
  return g;
}

// ------------------------------------------------------------------ enemies

export function grabberDrone(): { root: THREE.Group; rotors: THREE.Object3D[]; claw: THREE.Group } {
  const root = new THREE.Group();
  root.add(part(G.box(1.8, 0.8, 1.8), mat(0x50555e), 0, 0, 0));
  root.add(part(G.box(1.85, 0.25, 1.85), mat(0xc8102e), 0, 0.2, 0));
  root.add(part(G.sphere(0.3, 6, 4), glow(0xff2020, 2.8), 0, 0, 0.95));
  const rotors: THREE.Object3D[] = [];
  for (const [x, z] of [
    [-1.6, -1.6],
    [1.6, -1.6],
    [-1.6, 1.6],
    [1.6, 1.6],
  ]) {
    root.add(part(G.box(0.25, 0.2, 1.9), mat(0x333338), x / 2, 0.1, z / 2, 0, Math.atan2(x, z), 0));
    const r = new THREE.Group();
    r.position.set(x, 0.35, z);
    r.add(part(G.box(1.8, 0.05, 0.25), mat(0x222222)));
    r.add(part(G.cyl(0.95, 0.95, 0.05, 12, true), mat(0x99aacc, { transparent: true, opacity: 0.35, side: THREE.DoubleSide })));
    root.add(r);
    rotors.push(r);
  }
  const claw = new THREE.Group();
  claw.position.y = -0.5;
  claw.add(part(G.cyl(0.08, 0.08, 1, 4), mat(0x333338), 0, -0.4, 0));
  claw.add(part(G.box(0.15, 0.9, 0.15), mat(0x888888), -0.35, -1.1, 0, 0, 0, 0.4));
  claw.add(part(G.box(0.15, 0.9, 0.15), mat(0x888888), 0.35, -1.1, 0, 0, 0, -0.4));
  root.add(claw);
  return { root, rotors, claw };
}

export function toyCopter(): { root: THREE.Group; rotor: THREE.Object3D; tail: THREE.Object3D } {
  const root = new THREE.Group();
  root.add(part(G.sphere(1.3, 10, 8), mat(0x2aa04a), 0, 0, 0.3, 0, 0, 0, 1, 0.95, 1.3));
  root.add(part(G.sphere(0.9, 8, 6), mat(0x9ad8ff, { emissive: 0x204060, emissiveIntensity: 0.6 }), 0, 0.3, 1.3, 0, 0, 0, 1, 0.8, 0.8));
  root.add(part(G.cyl(0.25, 0.4, 3.8, 6), mat(0x2aa04a), 0, 0.2, -2.4, Math.PI / 2, 0, 0));
  root.add(part(G.box(0.15, 1.2, 0.8), mat(0xf5c518), 0, 0.7, -4.2));
  for (const x of [-0.9, 0.9]) {
    root.add(part(G.box(0.15, 0.15, 3), mat(0x333333), x, -1.5, 0.3));
    root.add(part(G.box(0.12, 0.7, 0.12), mat(0x333333), x, -1.1, 0.8));
    root.add(part(G.box(0.12, 0.7, 0.12), mat(0x333333), x, -1.1, -0.4));
  }
  root.add(part(G.sphere(0.16, 5, 4), glow(0xff2020, 2.6), -0.4, 0.55, 1.95));
  root.add(part(G.sphere(0.16, 5, 4), glow(0xff2020, 2.6), 0.4, 0.55, 1.95));
  root.add(part(G.cyl(0.15, 0.15, 0.6, 5), mat(0x333333), 0, 1.4, 0.3));
  const rotor = new THREE.Group();
  rotor.position.set(0, 1.75, 0.3);
  rotor.add(part(G.box(6, 0.1, 0.4), mat(0xf5c518)));
  rotor.add(part(G.box(0.4, 0.1, 6), mat(0xf5c518)));
  root.add(rotor);
  const tail = new THREE.Group();
  tail.position.set(0.25, 0.7, -4.2);
  tail.add(part(G.box(0.08, 1.6, 0.25), mat(0xc8102e)));
  root.add(tail);
  return { root, rotor, tail };
}

export function coalGoblin(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.sphere(0.9, 8, 6), mat(0x4a7a2a), 0, 1.2, 0, 0, 0, 0, 1, 1.1, 0.9));
  g.add(part(G.sphere(0.7, 8, 6), mat(0x5a8a32), 0, 2.4, 0.1));
  g.add(part(G.cone(0.25, 1.1, 4), mat(0x5a8a32), -0.85, 2.6, 0, 0, 0, 1.3));
  g.add(part(G.cone(0.25, 1.1, 4), mat(0x5a8a32), 0.85, 2.6, 0, 0, 0, -1.3));
  g.add(part(G.box(0.5, 0.12, 0.2), mat(0xffffff), 0, 2.15, 0.65));
  g.add(part(G.sphere(0.12, 5, 4), glow(0xff3020, 2.6), -0.25, 2.55, 0.62));
  g.add(part(G.sphere(0.12, 5, 4), glow(0xff3020, 2.6), 0.25, 2.55, 0.62));
  g.add(part(G.cyl(0.3, 0.35, 1, 6), mat(0x222222), -0.35, 0.4, 0));
  g.add(part(G.cyl(0.3, 0.35, 1, 6), mat(0x222222), 0.35, 0.4, 0));
  g.add(part(G.sphere(0.8, 6, 5), mat(0x6a4a2a), 0, 1.4, -1.0)); // coal sack
  // slingshot
  g.add(part(G.cyl(0.08, 0.08, 1.4, 4), mat(0x6b4a2b), 0.9, 1.8, 0.7, 0.4, 0, 0));
  g.add(part(G.torus(0.35, 0.07, 4, 8, Math.PI), mat(0x6b4a2b), 0.9, 2.5, 1.0, 0.4, 0, 0));
  return g;
}

export function searchlight(): { root: THREE.Group; head: THREE.Group } {
  const root = new THREE.Group();
  root.add(part(G.box(4, 1.5, 4), mat(0x3a3a44), 0, 0.75, 0));
  root.add(part(G.cyl(0.4, 0.4, 2.5, 6), mat(0x55555f), 0, 2.5, 0));
  root.add(part(G.box(0.15, 5, 0.15), mat(0x888888), -1.6, 3.5, -1.6)); // antenna
  root.add(part(G.sphere(0.25, 5, 4), glow(0xff2020, 3), -1.6, 6.1, -1.6));
  const head = new THREE.Group();
  head.position.y = 4;
  head.add(part(G.cyl(1.5, 1.2, 2.4, 10), mat(0x2a2a30), 0, 0, 0, Math.PI / 2, 0, 0));
  head.add(part(G.cyl(1.3, 1.3, 0.2, 10), glow(0xfff6c8, 3), 0, 0, 1.25, Math.PI / 2, 0, 0));
  root.add(head);
  return { root, head };
}

export function gargoyle(): { root: THREE.Group; wings: THREE.Group[] } {
  const root = new THREE.Group();
  const stone = mat(0x9a9ca6);
  root.add(part(G.sphere(1.0, 7, 5), stone, 0, 0, 0, 0, 0, 0, 0.9, 1, 1.2));
  root.add(part(G.sphere(0.7, 7, 5), stone, 0, 0.8, 0.9));
  root.add(part(G.cone(0.2, 0.9, 4), mat(0x5a5b62), -0.35, 1.5, 0.8, -0.3, 0, 0.3));
  root.add(part(G.cone(0.2, 0.9, 4), mat(0x5a5b62), 0.35, 1.5, 0.8, -0.3, 0, -0.3));
  root.add(part(G.box(0.6, 0.3, 0.5), stone, 0, 0.55, 1.5));
  root.add(part(G.sphere(0.13, 5, 4), glow(0xffa020, 2.6), -0.25, 0.95, 1.5));
  root.add(part(G.sphere(0.13, 5, 4), glow(0xffa020, 2.6), 0.25, 0.95, 1.5));
  root.add(part(G.cone(0.2, 1.4, 4), stone, 0, -0.2, -1.4, -1.3, 0, 0));
  const wings: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.7, 0.4, -0.2);
    const wing = part(G.tri(), mat(0x606168, { side: THREE.DoubleSide }), 0, 0, 0, Math.PI / 2, 0, 0, 2.6 * s, 1, 1.8);
    pivot.add(wing);
    pivot.userData.side = s;
    root.add(pivot);
    wings.push(pivot);
  }
  return { root, wings };
}

export function cathedral(): THREE.Group {
  const g = new THREE.Group();
  const stone = mat(0x6e6a66);
  g.add(part(G.box(18, 22, 40), stone, 0, 11, -10));
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 13, 10, 4, 1), mat(0x34343c));
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(0.95, 1, 2.2);
  roof.position.set(0, 27, -10);
  g.add(roof);
  for (const x of [-9, 9]) {
    g.add(part(G.box(8, 44, 8), stone, x, 22, 12));
    g.add(part(G.cone(5.6, 22, 4), mat(0x34343c), x, 55, 12, 0, Math.PI / 4, 0));
    g.add(part(G.box(8.4, 1.2, 8.4), mat(0x58544f), x, 44, 12));
  }
  g.add(part(G.box(10, 26, 3), stone, 0, 13, 14.5));
  g.add(part(G.box(4, 8, 0.5), mat(0x2a1a14), 0, 4, 16.1));
  return g;
}
export function cathedralGlow(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.cyl(3.2, 3.2, 0.4, 16), mat(0xd060ff), 0, 18, 16.1, Math.PI / 2, 0, 0));
  g.add(part(G.cyl(1.6, 1.6, 0.5, 12), mat(0xffd040), 0, 18, 16.2, Math.PI / 2, 0, 0));
  for (const z of [-25, -15, -5, 5]) {
    g.add(part(G.box(0.3, 7, 2.4), mat(0x60a0ff), 9.1, 12, z));
    g.add(part(G.box(0.3, 7, 2.4), mat(0xff6080), -9.1, 12, z));
  }
  return g;
}

export function passengerJet(): { root: THREE.Group; red: THREE.Object3D; green: THREE.Object3D; strobe: THREE.Object3D } {
  const root = new THREE.Group();
  const white = mat(0xf2f4f8);
  root.add(part(G.cyl(2.2, 2.2, 26, 12), white, 0, 0, 0, Math.PI / 2, 0, 0));
  root.add(part(G.sphere(2.2, 12, 8), white, 0, 0, 13, 0, 0, 0, 1, 1, 1.6));
  root.add(part(G.cone(2.2, 7, 12), white, 0, 0.6, -16.4, -Math.PI / 2, 0, 0, 1, 1, 1));
  root.add(part(G.box(30, 0.5, 5), mat(0xd8dde6), 0, -0.8, 1, 0, 0, 0));
  root.add(part(G.box(10, 0.4, 3), mat(0xd8dde6), 0, 0.8, -17));
  root.add(part(G.box(0.4, 7, 4.5), mat(0x2a5ab0), 0, 4, -17));
  root.add(part(G.box(4.45, 0.6, 26.5), mat(0x2a5ab0), 0, -0.4, 0)); // belly stripe
  for (const x of [-7, 7]) root.add(part(G.cyl(1.1, 1.1, 4, 10), mat(0x8a909c), x, -2.2, 2, Math.PI / 2, 0, 0));
  for (let i = 0; i < 12; i++) {
    root.add(part(G.box(0.1, 0.5, 0.7), mat(0xfff0b0, { emissive: 0xffd070, emissiveIntensity: 1.6 }), 2.2, 0.8, 10 - i * 1.8));
    root.add(part(G.box(0.1, 0.5, 0.7), mat(0xfff0b0, { emissive: 0xffd070, emissiveIntensity: 1.6 }), -2.2, 0.8, 10 - i * 1.8));
  }
  const red = part(G.sphere(0.4, 5, 4), glow(0xff2020, 3), -15, -0.8, 1);
  const green = part(G.sphere(0.4, 5, 4), glow(0x20ff40, 3), 15, -0.8, 1);
  const strobe = part(G.sphere(0.45, 5, 4), glow(0xffffff, 4), 0, 6.6, -18);
  root.add(red, green, strobe);
  return { root, red, green, strobe };
}

// ------------------------------------------------------------------ obstacles

export function radioMast(h: number): { root: THREE.Group; lights: THREE.Object3D[] } {
  const root = new THREE.Group();
  const seg = 6;
  for (let i = 0; i < h / seg; i++) {
    root.add(part(G.cyl(0.9, 1.1, seg, 3), mat(i % 2 ? 0xc8102e : 0xf2f2f2), 0, i * seg + seg / 2, 0));
  }
  const lights: THREE.Object3D[] = [];
  for (const y of [h * 0.5, h]) {
    const l = part(G.sphere(0.7, 6, 4), glow(0xff2020, 3.5), 0, y + 0.6, 0);
    root.add(l);
    lights.push(l);
  }
  return { root, lights };
}

export function utilityPole(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.cyl(0.6, 0.8, 46, 6), mat(0x5a4030), 0, 23, 0));
  for (const y of [36, 38.5, 41]) g.add(part(G.box(6, 0.5, 0.5), mat(0x5a4030), 0, y + 0.6, 0));
  return g;
}

const ADS: [string, string, string, string][] = [
  ['HOT COCOA', 'NOW 20% HOTTER!', '#7a3a1a', '#ffe8c0'],
  ['SNOW TIRES', 'BUY 3, GET 1 SNOW', '#1a3a7a', '#ffffff'],
  ['VISIT THE NORTH POLE', '*elves not included', '#c8102e', '#ffffff'],
  ['LATE-NITE PIZZA', 'OPEN TIL SANTA', '#f5c518', '#2a1a10'],
  ['FRUITCAKE', 'IT LASTS FOREVER', '#2a7a3a', '#fff3c0'],
];

export function billboardTexture(i: number): THREE.Texture {
  const [a, b, bg, fg] = ADS[i % ADS.length];
  return canvasTexture(`ad${i % ADS.length}`, 512, 256, (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, 488, 232);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px Trebuchet MS, sans-serif';
    ctx.fillText(a, 256, 120, 470);
    ctx.font = 'bold 36px Trebuchet MS, sans-serif';
    ctx.fillText(b, 256, 190, 470);
  });
}

export function billboard(i: number): THREE.Group {
  const g = new THREE.Group();
  for (const x of [-6, 6]) g.add(part(G.box(0.6, 6, 0.6), mat(0x444450), x, 3, 0));
  g.add(part(G.box(18.6, 9.6, 0.6), mat(0x333340), 0, 10.5, -0.1));
  g.add(part(G.plane(18, 9), mat(0xffffff, { map: billboardTexture(i), emissive: 0x333333, emissiveIntensity: 1 }), 0, 10.5, 0.25));
  for (const x of [-6, 0, 6]) g.add(part(G.sphere(0.35, 5, 4), glow(0xfff2c0, 3), x, 15.8, 1));
  return g;
}

export function waterTower(): THREE.Group {
  const g = new THREE.Group();
  for (const [x, z] of [
    [-3, -3],
    [3, -3],
    [-3, 3],
    [3, 3],
  ]) g.add(part(G.box(0.5, 8, 0.5), mat(0x4a3a2a), x, 4, z));
  g.add(part(G.cyl(4.6, 4.6, 8, 12), mat(0x7a5a3a), 0, 12, 0));
  for (const y of [9.5, 14.5]) g.add(part(G.torus(4.65, 0.2, 4, 16), mat(0x333333), 0, y, 0, Math.PI / 2, 0, 0));
  g.add(part(G.cone(5.2, 3.6, 12), mat(0x4a4a52), 0, 17.8, 0));
  g.add(part(G.cone(4, 1.8, 12), mat(SNOW), 0, 18.6, 0));
  return g;
}

export function constructionCrane(): { root: THREE.Group; jib: THREE.Group; rope: THREE.Group; beam: THREE.Object3D } {
  const root = new THREE.Group();
  root.add(part(G.box(2.6, 56, 2.6), mat(0xf5c518), 0, 28, 0));
  for (let y = 4; y < 56; y += 5) root.add(part(G.box(2.8, 0.35, 2.8), mat(0x9a7a10), 0, y, 0));
  const jib = new THREE.Group();
  jib.position.y = 50;
  jib.add(part(G.box(46, 1.6, 1.8), mat(0xf5c518), 20, 0, 0));
  jib.add(part(G.box(10, 2.4, 3), mat(0x555566), -7, 0, 0));
  jib.add(part(G.box(3.4, 3.4, 3.4), mat(0x3a5a8a), 0, 2.2, 0));
  jib.add(part(G.sphere(0.5, 5, 4), glow(0xff2020, 3), 42, 1.2, 0));
  const rope = new THREE.Group();
  rope.position.set(38, -0.8, 0);
  rope.add(part(G.cyl(0.08, 0.08, 12, 4), mat(0x222222), 0, -6, 0));
  const beam = part(G.box(12, 1.2, 1.2), mat(0xb04020), 0, -12.6, 0);
  rope.add(beam);
  jib.add(rope);
  root.add(jib);
  return { root, jib, rope, beam };
}

// ------------------------------------------------------------------ Krampus: zeppelin, black sleigh, demon goats

export function zeppelin(): {
  root: THREE.Group;
  pods: THREE.Group[];
  props: THREE.Object3D[];
  cannons: THREE.Group[];
  stacks: THREE.Object3D[];
} {
  const root = new THREE.Group();
  const hull = mat(0x2a2a32);
  root.add(part(G.sphere(1, 18, 12), hull, 0, 0, 0, 0, 0, 0, 13, 12, 38));
  for (const z of [-22, 0, 22]) {
    const r = 13 * Math.sqrt(1 - (z / 38) ** 2);
    root.add(part(G.torus(r, 0.6, 4, 24), mat(0x8a1020), 0, 0, z, 0, 0, 0, 1, (r * 12) / 13 / r, 1));
  }
  // tail fins at +Z (toward the player: the zeppelin flies away from us)
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const fin = part(G.box(0.8, 9, 10), mat(0x8a1020), Math.sin(a) * 9, Math.cos(a) * 9, 32);
    fin.rotation.z = -a;
    root.add(fin);
  }
  // gondola
  root.add(part(G.box(8, 5, 20), mat(0x1a1a1e), 0, -14, 0));
  for (let z = -7; z <= 7; z += 3.5) {
    root.add(part(G.box(0.2, 1.6, 2), glow(0xff3a1a, 2.4), 4.05, -13.6, z));
    root.add(part(G.box(0.2, 1.6, 2), glow(0xff3a1a, 2.4), -4.05, -13.6, z));
  }
  root.add(part(G.box(0.8, 3, 0.8), mat(0x1a1a1e), 0, -11.5, 6));
  // deck on top
  root.add(part(G.box(10, 1, 30), mat(0x3a2a20), 0, 12.4, 0));
  for (const x of [-5, 5]) root.add(part(G.box(0.3, 1.5, 30), mat(0x55555f), x, 13.6, 0));
  const cannons: THREE.Group[] = [];
  for (const z of [-9, 0, 9]) {
    const c = new THREE.Group();
    c.position.set(0, 13.4, z);
    c.add(part(G.cyl(2, 2.4, 1.6, 10), mat(0x333338), 0, 0.8, 0));
    c.add(part(G.cyl(0.8, 1, 5, 8), mat(0x1e1e22), 0, 2.2, 1.8, Math.PI / 2.6, 0, 0));
    c.add(part(G.sphere(0.9, 8, 6), glow(0xff5a1a, 2.2), 0, 1.8, 0));
    root.add(c);
    cannons.push(c);
  }
  // smoke stacks
  const stacks: THREE.Object3D[] = [];
  for (const z of [-15, 15]) {
    const s = part(G.cyl(1, 1.2, 5, 8), mat(0x1a1a1e), 3, 15, z);
    root.add(s);
    stacks.push(s);
  }
  // engine pods
  const pods: THREE.Group[] = [];
  const props: THREE.Object3D[] = [];
  for (const [x, z] of [
    [-16, -14],
    [16, -14],
    [-16, 14],
    [16, 14],
  ]) {
    const pod = new THREE.Group();
    pod.position.set(x, -3, z);
    pod.add(part(G.cyl(2.6, 2.2, 8, 10), mat(0x44444c), 0, 0, 0, Math.PI / 2, 0, 0));
    pod.add(part(G.box(Math.abs(x) - 11, 1, 2), mat(0x2a2a32), -Math.sign(x) * ((Math.abs(x) - 11) / 2 + 1.5), 0, 0));
    pod.add(part(G.cyl(1.6, 1.6, 0.4, 10), glow(0xff7a1a, 2.6), 0, 0, -4.1, Math.PI / 2, 0, 0));
    const prop = new THREE.Group();
    prop.position.z = 4.4;
    prop.add(part(G.box(7, 0.6, 0.3), mat(0x777780)));
    prop.add(part(G.box(0.6, 7, 0.3), mat(0x777780)));
    pod.add(prop);
    root.add(pod);
    pods.push(pod);
    props.push(prop);
  }
  return { root, pods, props, cannons, stacks };
}

export function demonGoat(): { root: THREE.Group; legs: THREE.Group[] } {
  const root = new THREE.Group();
  const fur = mat(0x1c1418);
  root.add(part(G.box(1.2, 1.2, 2.8), fur, 0, 1.6, 0));
  root.add(part(G.box(0.7, 1.2, 0.8), fur, 0, 2.4, 1.4, 0.5, 0, 0));
  root.add(part(G.box(0.8, 0.8, 1.2), fur, 0, 2.9, 2.0));
  root.add(part(G.box(0.4, 0.6, 0.3), mat(0x3a2a20), 0, 2.4, 2.5)); // beard
  for (const s of [-1, 1]) {
    root.add(part(G.torus(0.55, 0.16, 4, 8, Math.PI * 1.3), mat(0x8a8070), s * 0.45, 3.5, 1.8, 0, Math.PI / 2, s * 0.6));
    root.add(part(G.sphere(0.12, 5, 4), glow(0xff1a1a, 3), s * 0.3, 3.05, 2.6));
  }
  const legs: THREE.Group[] = [];
  for (const [x, z] of [
    [-0.4, 1],
    [0.4, 1],
    [-0.4, -1],
    [0.4, -1],
  ]) {
    const p = new THREE.Group();
    p.position.set(x, 1.1, z);
    p.add(part(G.box(0.3, 1.2, 0.3), fur, 0, -0.6, 0));
    p.add(part(G.box(0.34, 0.25, 0.4), mat(0x0a0a0a), 0, -1.2, 0));
    root.add(p);
    legs.push(p);
  }
  return { root, legs };
}

/** Krampus himself (faces +Z). */
export function krampusFigure(): { root: THREE.Group; armR: THREE.Group; armL: THREE.Group; head: THREE.Group } {
  const root = new THREE.Group();
  const fur = mat(0x3a2a22);
  root.add(part(G.box(2.2, 3, 1.6), fur, 0, 2.2, 0));
  root.add(part(G.box(2.4, 1, 1.8), mat(0x2a1a14), 0, 0.8, 0));
  for (let i = 0; i < 5; i++) root.add(part(G.torus(0.25, 0.08, 4, 6), mat(0x8a8a98), -1 + i * 0.5, 2.6 - i * 0.35, 0.85, 0, 0.4 * i, 0)); // chains
  root.add(part(G.box(2, 2.6, 1.6), mat(0x6a4a2a), 0, 2.6, -1.4)); // basket on his back
  const head = new THREE.Group();
  head.position.set(0, 4.2, 0.1);
  head.add(part(G.box(1.5, 1.6, 1.4), mat(0x2a1a16)));
  head.add(part(G.box(0.6, 0.12, 0.1), mat(0x111111), -0.35, 0.45, 0.72, 0, 0, -0.3));
  head.add(part(G.box(0.6, 0.12, 0.1), mat(0x111111), 0.35, 0.45, 0.72, 0, 0, 0.3));
  head.add(part(G.sphere(0.16, 5, 4), glow(0xffd020, 3), -0.35, 0.25, 0.72));
  head.add(part(G.sphere(0.16, 5, 4), glow(0xffd020, 3), 0.35, 0.25, 0.72));
  head.add(part(G.box(0.3, 1.2, 0.08), mat(0xd02040), 0, -0.9, 0.75, 0.2, 0, 0)); // tongue
  head.add(part(G.box(0.9, 0.15, 0.1), mat(0xf0f0e0), 0, -0.3, 0.72)); // fangs
  for (const s of [-1, 1]) {
    head.add(part(G.torus(0.9, 0.2, 5, 10, Math.PI * 1.4), mat(0xd8d0b8), s * 1.1, 1.1, -0.2, 0, Math.PI / 2, s * 0.4));
    head.add(part(G.cone(0.18, 1.2, 5), mat(0xd8d0b8), s * 1.9, 0.2, -0.2, 0, 0, s * 2.6));
  }
  root.add(head);
  const armR = new THREE.Group();
  armR.position.set(1.3, 3.4, 0);
  armR.add(part(G.box(0.6, 2.2, 0.6), fur, 0, -1.1, 0));
  for (let i = 0; i < 5; i++) armR.add(part(G.cyl(0.05, 0.03, 3.4, 3), mat(0x6b4a2b), (i - 2) * 0.08, -2.2, 1.4, 1.3 + (i - 2) * 0.08, 0, (i - 2) * 0.1));
  root.add(armR);
  const armL = new THREE.Group();
  armL.position.set(-1.3, 3.4, 0);
  armL.add(part(G.box(0.6, 2.2, 0.6), fur, 0, -1.1, 0));
  for (let i = 0; i < 4; i++) armL.add(part(G.torus(0.3, 0.09, 4, 6), mat(0x9a9aa8), 0, -2.4 - i * 0.5, 0.2, 0, (i % 2) * Math.PI / 2, 0));
  root.add(armL);
  return { root, armR, armL, head };
}

export function blackSleigh(): THREE.Group {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(-2.2, 0);
  s.lineTo(1.6, 0);
  s.quadraticCurveTo(2.6, 0.1, 2.5, 1.4);
  s.quadraticCurveTo(2.3, 2.2, 1.7, 1.7);
  s.lineTo(1.3, 1.1);
  s.lineTo(-0.5, 1.0);
  s.lineTo(-1.5, 1.2);
  s.quadraticCurveTo(-1.9, 2.4, -2.6, 2.1);
  s.lineTo(-2.2, 0);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 2.6, bevelEnabled: false, curveSegments: 6 });
  geo.rotateY(-Math.PI / 2);
  geo.translate(1.3, 0, 0);
  g.add(new THREE.Mesh(geo, mat(0x16121a)));
  g.add(part(G.box(2.7, 0.2, 4.4), mat(0x8a1020), 0, 0.05, 0));
  for (const x of [-1.1, 1.1]) {
    g.add(part(G.box(0.15, 0.15, 5.4), mat(0x3a3a44), x, -0.6, 0.2));
    g.add(part(G.cone(0.2, 0.9, 4), mat(0x8a8a98), x, 2.1, -2.4));
  }
  return g;
}
