import * as THREE from 'three';
import { canvasTexture, dotTexture } from '../models/kit';

// ------------------------------------------------------------------ sky

export interface SkyOpts {
  top: number;
  horizon: number;
  bottom: number;
  aurora?: number;
  auroraA?: number;
  auroraB?: number;
  stars?: number;
  moon?: boolean;
}

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const SKY_FRAG = /* glsl */ `
uniform vec3 top;
uniform vec3 horizon;
uniform vec3 bottom;
uniform vec3 auroraA;
uniform vec3 auroraB;
uniform float aurora;
uniform float time;
uniform float flash;
varying vec3 vDir;
void main() {
  float h = vDir.y;
  vec3 col = mix(horizon, top, smoothstep(0.0, 0.55, h));
  col = mix(bottom, col, smoothstep(-0.15, 0.03, h));
  if (aurora > 0.0) {
    float wave = sin(vDir.x * 5.0 + time * 0.25 + sin(vDir.z * 3.0 + time * 0.17) * 2.2);
    float wave2 = sin(vDir.z * 4.0 - time * 0.2 + vDir.x * 2.0);
    float curtain = smoothstep(0.06, 0.32, h) * (1.0 - smoothstep(0.42, 0.85, h));
    float a = (pow(max(0.0, wave), 3.0) + 0.6 * pow(max(0.0, wave2), 4.0)) * curtain;
    float rays = 0.8 + 0.2 * sin(vDir.x * 60.0 + vDir.z * 45.0 + time * 0.6);
    col += mix(auroraA, auroraB, smoothstep(0.1, 0.6, h)) * a * aurora * rays * 0.45;
  }
  col += vec3(flash);
  gl_FragColor = vec4(col, 1.0);
}`;

export class Sky {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.ShaderMaterial;
  readonly stars?: THREE.Points;
  readonly moon?: THREE.Mesh;
  private moonDir = new THREE.Vector3(-0.45, 0.42, -0.78).normalize();

  constructor(scene: THREE.Scene, o: SkyOpts) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: {
        top: { value: new THREE.Color(o.top) },
        horizon: { value: new THREE.Color(o.horizon) },
        bottom: { value: new THREE.Color(o.bottom) },
        auroraA: { value: new THREE.Color(o.auroraA ?? 0x2bff9a) },
        auroraB: { value: new THREE.Color(o.auroraB ?? 0x9a4dff) },
        aurora: { value: o.aurora ?? 0 },
        time: { value: 0 },
        flash: { value: 0 },
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 16), this.material);
    this.mesh.renderOrder = -10;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    if (o.stars) {
      const n = o.stars;
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const u = Math.random() * 2 - 1;
        const a = Math.random() * Math.PI * 2;
        const y = 0.05 + Math.abs(u) * 0.95;
        const r = Math.sqrt(1 - y * y);
        pos[i * 3] = Math.cos(a) * r * 1800;
        pos[i * 3 + 1] = y * 1800;
        pos[i * 3 + 2] = Math.sin(a) * r * 1800;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.stars = new THREE.Points(
        g,
        new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false }),
      );
      this.stars.renderOrder = -9;
      this.stars.frustumCulled = false;
      scene.add(this.stars);
    }
    if (o.moon) {
      this.moon = new THREE.Mesh(
        new THREE.CircleGeometry(38, 32),
        new THREE.MeshBasicMaterial({ color: 0xd8d2bc, fog: false, depthWrite: false }),
      );
      this.moon.renderOrder = -8;
      scene.add(this.moon);
    }
  }

  setColors(top: number, horizon: number, bottom: number) {
    this.material.uniforms.top.value.set(top);
    this.material.uniforms.horizon.value.set(horizon);
    this.material.uniforms.bottom.value.set(bottom);
  }

  update(dt: number, cam: THREE.Camera) {
    this.material.uniforms.time.value += dt;
    this.mesh.position.copy(cam.position);
    this.stars?.position.copy(cam.position);
    if (this.moon) {
      this.moon.position.copy(cam.position).addScaledVector(this.moonDir, 1700);
      this.moon.lookAt(cam.position);
    }
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.stars?.geometry.dispose();
  }
}

// ------------------------------------------------------------------ weather

/** Snow or rain particles in a box that travels with the camera. */
export class Weather {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private vel: Float32Array;
  private size = new THREE.Vector3(140, 70, 260);
  wind = new THREE.Vector3();

  constructor(scene: THREE.Scene, count: number, kind: 'snow' | 'rain', color = 0xffffff) {
    this.pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.pos[i * 3] = (Math.random() - 0.5) * this.size.x;
      this.pos[i * 3 + 1] = (Math.random() - 0.5) * this.size.y;
      this.pos[i * 3 + 2] = (Math.random() - 0.5) * this.size.z;
      if (kind === 'snow') {
        this.vel[i * 3] = (Math.random() - 0.5) * 3;
        this.vel[i * 3 + 1] = -3 - Math.random() * 4;
        this.vel[i * 3 + 2] = (Math.random() - 0.5) * 3;
      } else {
        this.vel[i * 3] = -6;
        this.vel[i * 3 + 1] = -70 - Math.random() * 30;
        this.vel[i * 3 + 2] = 0;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        color,
        size: kind === 'snow' ? 0.55 : 0.35,
        map: dotTexture(),
        transparent: true,
        opacity: kind === 'snow' ? 0.9 : 0.55,
        depthWrite: false,
        sizeAttenuation: true,
      }),
    );
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  update(dt: number, cam: THREE.Vector3) {
    const p = this.pos;
    const v = this.vel;
    const sx = this.size.x;
    const sy = this.size.y;
    const sz = this.size.z;
    for (let i = 0; i < p.length; i += 3) {
      p[i] += (v[i] + this.wind.x) * dt;
      p[i + 1] += v[i + 1] * dt;
      p[i + 2] += (v[i + 2] + this.wind.z) * dt;
      p[i] = wrap(p[i] - cam.x, sx) + cam.x;
      p[i + 1] = wrap(p[i + 1] - cam.y, sy) + cam.y;
      p[i + 2] = wrap(p[i + 2] - cam.z, sz) + cam.z;
    }
    (this.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose() {
    this.points.geometry.dispose();
  }
}

function wrap(v: number, size: number) {
  const h = size / 2;
  return ((((v + h) % size) + size) % size) - h;
}

// ------------------------------------------------------------------ ground

/** Huge textured plane that follows the camera, snapped to the texture tile so it doesn't swim. */
export class GroundPlane {
  readonly mesh: THREE.Mesh;
  private tile: number;

  constructor(scene: THREE.Scene, texture: THREE.Texture, tile = 40, color = 0xffffff, size = 3600, y = 0) {
    this.tile = tile;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(size / tile, size / tile);
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshLambertMaterial({ color, map: texture }),
    );
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.y = y;
    scene.add(this.mesh);
  }

  update(cam: THREE.Vector3) {
    this.mesh.position.x = Math.round(cam.x / this.tile) * this.tile;
    this.mesh.position.z = Math.round(cam.z / this.tile) * this.tile;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

export function snowTexture(): THREE.Texture {
  return canvasTexture('snowground', 256, 256, (ctx) => {
    ctx.fillStyle = '#eef4ff';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1400; i++) {
      const v = 200 + Math.random() * 55;
      ctx.fillStyle = `rgba(${v - 30},${v - 15},${v},${0.25 + Math.random() * 0.3})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 2);
    }
    ctx.strokeStyle = 'rgba(150,175,215,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const y = Math.random() * 256;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(80, y + 10 * Math.random(), 170, y - 10, 256, y);
      ctx.stroke();
    }
  });
}

// ------------------------------------------------------------------ streamed scenery

/** InstancedMesh with fixed slots per chunk, so scenery can be regenerated as the rail advances. */
export class Scatter {
  readonly mesh: THREE.InstancedMesh;
  private zero = new THREE.Matrix4().makeScale(0, 0, 0);
  constructor(
    scene: THREE.Scene,
    geo: THREE.BufferGeometry,
    material: THREE.Material,
    readonly perChunk: number,
    slots: number,
  ) {
    this.mesh = new THREE.InstancedMesh(geo, material, perChunk * slots);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < perChunk * slots; i++) this.mesh.setMatrixAt(i, this.zero);
    scene.add(this.mesh);
  }

  /** Clear a chunk slot. */
  clear(slot: number) {
    for (let i = 0; i < this.perChunk; i++) this.mesh.setMatrixAt(slot * this.perChunk + i, this.zero);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  set(slot: number, i: number, m: THREE.Matrix4) {
    if (i >= this.perChunk) return;
    this.mesh.setMatrixAt(slot * this.perChunk + i, m);
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.dispose();
  }
}

/** Calls build(k, slot) for each chunk index entering the window around the player's rail distance. */
export class ChunkStreamer {
  private owner: number[];
  readonly slots: number;
  constructor(
    readonly len: number,
    private behind: number,
    private ahead: number,
    private build: (k: number, slot: number) => void,
  ) {
    this.slots = behind + ahead + 1;
    this.owner = new Array(this.slots).fill(-9999);
  }

  update(d: number) {
    const c = Math.floor(d / this.len);
    for (let k = c - this.behind; k <= c + this.ahead; k++) {
      const slot = ((k % this.slots) + this.slots) % this.slots;
      if (this.owner[slot] !== k) {
        this.owner[slot] = k;
        this.build(k, slot);
      }
    }
  }

  reset() {
    this.owner.fill(-9999);
  }
}

/** Build a transform matrix (position, yaw, scale). */
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
export function trs(m: THREE.Matrix4, p: THREE.Vector3, yaw: number, sx: number, sy = sx, sz = sx, tiltX = 0, tiltZ = 0) {
  _q.setFromEuler(_e.set(tiltX, yaw, tiltZ));
  return m.compose(p, _q, _s.set(sx, sy, sz));
}

/** A ring of jagged mountains far away that follows the camera (backdrop, no fog). */
export function mountainRing(scene: THREE.Scene, color: number, snowColor: number, radius = 1500, seed = 1): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  const verts: number[] = [];
  const cols: number[] = [];
  const c1 = new THREE.Color(color);
  const c2 = new THREE.Color(snowColor);
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const n = 46;
  for (let layer = 0; layer < 2; layer++) {
    const rr = radius * (layer ? 1.06 : 1);
    const cBase = layer ? c1.clone().multiplyScalar(0.8) : c1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + layer * 0.07;
      const half = ((Math.PI * 2) / n) * (0.9 + rnd() * 0.8);
      const h = (layer ? 160 : 90) + rnd() * (layer ? 230 : 150);
      const base = -20;
      const p0 = [Math.cos(a - half) * rr, base, Math.sin(a - half) * rr];
      const p1 = [Math.cos(a + half) * rr, base, Math.sin(a + half) * rr];
      const pk = [Math.cos(a + (rnd() - 0.5) * half * 0.6) * rr * 0.985, h, Math.sin(a) * rr * 0.985];
      // snow cap: upper third of the peak
      const k = 0.62;
      const q0 = [p0[0] + (pk[0] - p0[0]) * k, base + (h - base) * k, p0[2] + (pk[2] - p0[2]) * k];
      const q1 = [p1[0] + (pk[0] - p1[0]) * k, base + (h - base) * k, p1[2] + (pk[2] - p1[2]) * k];
      verts.push(...p0, ...q0, ...p1, ...q0, ...q1, ...p1, ...q0, ...pk, ...q1);
      for (let j = 0; j < 6; j++) cols.push(cBase.r, cBase.g, cBase.b);
      for (let j = 0; j < 3; j++) cols.push(c2.r, c2.g, c2.b);
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
  m.renderOrder = -5;
  m.frustumCulled = false;
  scene.add(m);
  return m;
}

export function addLights(scene: THREE.Scene, sky: number, ground: number, hemi: number, sun: number, sunIntensity: number, sunDir = new THREE.Vector3(-0.35, 0.85, 0.45)) {
  const h = new THREE.HemisphereLight(sky, ground, hemi);
  const d = new THREE.DirectionalLight(sun, sunIntensity);
  d.position.copy(sunDir).multiplyScalar(100);
  scene.add(h, d, d.target);
  return { hemi: h, sun: d };
}
