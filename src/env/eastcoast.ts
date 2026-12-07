import * as THREE from 'three';
import type { World } from '../core/World';
import type { Env } from '../levels/LevelDef';
import { Rng, damp } from '../core/rng';
import { bakeGeometry, vcGlowMat, vcMat } from '../models/kit';
import { pineTree } from '../models/northpole';
import * as M from '../models/eastcoast';
import { ChunkStreamer, GroundPlane, Scatter, Sky, Weather, addLights, snowTexture, trs } from './common';

export const TOWN_END = 2600;
export const HARBOR_END = 4800;

/** Rooftop footprint used by groundY so presents land on roofs and the sleigh scrapes them. */
export interface Roof {
  cx: number;
  cz: number;
  hx: number;
  hz: number;
  c: number;
  s: number;
  top: number;
}

export function makeRoof(x: number, z: number, hx: number, hz: number, yaw: number, top: number): Roof {
  return { cx: x, cz: z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), top };
}

function roofHeight(list: Iterable<Roof>, x: number, z: number, best: number): number {
  for (const r of list) {
    const dx = x - r.cx;
    const dz = z - r.cz;
    // world -> local (inverse of a rotation about Y by yaw)
    const lx = dx * r.c - dz * r.s;
    const lz = dx * r.s + dz * r.c;
    if (lx > -r.hx && lx < r.hx && lz > -r.hz && lz < r.hz && r.top > best) best = r.top;
  }
  return best;
}

export interface EastCoastEnv extends Env {
  addRoof(r: Roof): void;
  removeRoof(r: Roof): void;
  /** Build the skyline ring for the Krampus arena loop and hide the streamed scenery. */
  setArena(cx: number, cz: number, radius: number): void;
  /** 0 = night, 1 = sunrise. */
  setSunrise(k: number): void;
  /** Keep streamed scenery buildings out of a rail-local area (for authored landmarks / rooftops). */
  keepOut(d0: number, d1: number, x0: number, x1: number): void;
  readonly inArena: boolean;
}

export function eastEnv(w: World): EastCoastEnv | null {
  const e = w.env as Partial<EastCoastEnv>;
  return typeof e.addRoof === 'function' ? (e as EastCoastEnv) : null;
}

/** Instanced buildings with per-instance colour (windows come from the shader). */
class ColorScatter {
  readonly mesh: THREE.InstancedMesh;
  private zero = new THREE.Matrix4().makeScale(0, 0, 0);
  private col = new THREE.Color();
  constructor(scene: THREE.Scene, readonly perChunk: number, slots: number) {
    const n = perChunk * slots;
    this.mesh = new THREE.InstancedMesh(M.unitBuildingGeo(), M.buildingMaterial(), n);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) {
      this.mesh.setMatrixAt(i, this.zero);
      this.mesh.setColorAt(i, this.col.set(M.BUILDING_COLORS[i % M.BUILDING_COLORS.length]));
    }
    scene.add(this.mesh);
  }
  clear(slot: number) {
    for (let i = 0; i < this.perChunk; i++) this.mesh.setMatrixAt(slot * this.perChunk + i, this.zero);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  set(slot: number, i: number, m: THREE.Matrix4, color: number) {
    if (i >= this.perChunk) return;
    const k = slot * this.perChunk + i;
    this.mesh.setMatrixAt(k, m);
    this.mesh.setColorAt(k, this.col.set(color));
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

/** Distant city silhouettes with lit windows, following the camera (no fog). */
function skylineRing(scene: THREE.Scene): THREE.Group {
  const g = new THREE.Group();
  const verts: number[] = [];
  const cols: number[] = [];
  const pts: number[] = [];
  const rng = new Rng(77);
  const R = 1450;
  const base = new THREE.Color(0x12162a);
  const top = new THREE.Color(0x232a48);
  let a = 0;
  while (a < Math.PI * 2) {
    const wa = rng.range(0.012, 0.03);
    const h = rng.range(40, rng.chance(0.15) ? 330 : 170);
    const r = R + rng.range(-60, 60);
    const x0 = Math.cos(a) * r;
    const z0 = Math.sin(a) * r;
    const x1 = Math.cos(a + wa) * r;
    const z1 = Math.sin(a + wa) * r;
    const y0 = -20;
    verts.push(x0, y0, z0, x1, y0, z1, x1, h, z1, x0, y0, z0, x1, h, z1, x0, h, z0);
    for (let i = 0; i < 6; i++) {
      const c = i === 2 || i === 4 || i === 5 ? top : base;
      cols.push(c.r, c.g, c.b);
    }
    const nWin = Math.floor(h / 9);
    for (let i = 0; i < nWin; i++) {
      if (!rng.chance(0.55)) continue;
      const t = rng.next();
      const r2 = r - 2;
      pts.push(Math.cos(a + wa * t) * r2, rng.range(0, h - 4), Math.sin(a + wa * t) * r2);
    }
    a += wa * rng.range(1.0, 1.5);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
  mesh.renderOrder = -5;
  mesh.frustumCulled = false;
  g.add(mesh);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const p = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffc860, size: 2, sizeAttenuation: false, fog: false }));
  p.renderOrder = -4;
  p.frustumCulled = false;
  g.add(p);
  scene.add(g);
  return g;
}

const NIGHT = { top: 0x050a1e, horizon: 0x3a2a55, bottom: 0x241f3a, fog: 0x1e2240 };
const DAWN = { top: 0x3d6db5, horizon: 0xffb36b, bottom: 0xffcf9a, fog: 0xe8b890 };

export function buildEastCoastEnv(w: World, scene: THREE.Scene): EastCoastEnv {
  const mobile = w.quality.mobile;
  const sky = new Sky(scene, { top: NIGHT.top, horizon: NIGHT.horizon, bottom: NIGHT.bottom, stars: mobile ? 400 : 900, moon: true });
  const lights = addLights(scene, 0x9ab0e0, 0x3a3550, 1.0, 0xd8e0ff, 0.9);
  const ground = new GroundPlane(scene, snowTexture(), 40, 0xc8d2e8);
  const snow = new Weather(scene, mobile ? 500 : 1100, 'snow');
  const skyline = skylineRing(scene);

  const LEN = 200;
  const streamer = new ChunkStreamer(LEN, 1, 8, (k, slot) => build(k, slot));
  const slots = streamer.slots;
  const houseBodies = M.HOUSE_COLORS.map((c) => new Scatter(scene, bakeGeometry(M.colonialHouse(c)), vcMat, 4, slots));
  const houseLights = new Scatter(scene, bakeGeometry(M.houseLights()), vcGlowMat, 16, slots);
  const trees = new Scatter(scene, bakeGeometry(pineTree()), vcMat, 8, slots);
  const lamps = new Scatter(scene, bakeGeometry(M.streetLamp()), vcMat, 4, slots);
  const lampGlow = new Scatter(scene, bakeGeometry(M.streetLampGlow()), vcGlowMat, 4, slots);
  const waterGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const water = new Scatter(scene, waterGeo, new THREE.MeshLambertMaterial({ color: 0x0e2446, emissive: 0x050e22 }), 1, slots);
  const piers = new Scatter(scene, bakeGeometry(M.pier()), vcMat, 2, slots);
  const boats = new Scatter(scene, bakeGeometry(M.boat()), vcMat, 3, slots);
  const boatLights = new Scatter(scene, bakeGeometry(M.boatLights()), vcGlowMat, 3, slots);
  const warehouses = new Scatter(scene, bakeGeometry(M.warehouse()), vcMat, 2, slots);
  const cranes = new Scatter(scene, bakeGeometry(M.harborCrane()), vcMat, 1, slots);
  const buildings = new ColorScatter(scene, 26, slots);
  const scatters: { clear(s: number): void; mesh: THREE.Object3D }[] = [
    ...houseBodies, houseLights, trees, lamps, lampGlow, water, piers, boats, boatLights, warehouses, cranes, buildings,
  ];

  const slotRoofs: Roof[][] = Array.from({ length: slots }, () => []);
  let keepOuts: { d0: number; d1: number; x0: number; x1: number }[] = [];
  const blocked = (d: number, x: number, halfW: number, halfD: number) => {
    for (const k of keepOuts) {
      if (d + halfD > k.d0 && d - halfD < k.d1 && x + halfW > k.x0 && x - halfW < k.x1) return true;
    }
    return false;
  };
  let builtCenter = 0;
  const extraRoofs = new Set<Roof>();
  let arenaRoofs: Roof[] = [];
  let inArena = false;
  let arenaGroup: THREE.Group | null = null;

  const m4 = new THREE.Matrix4();
  const p = new THREE.Vector3();

  /** Ground point at rail distance d / lateral x, ignoring roofs. */
  function gp(d: number, x: number) {
    w.rail.toWorld(d, x, 0, p);
    p.y = 0;
    return p;
  }

  function build(k: number, slot: number) {
    for (const s of scatters) s.clear(slot);
    slotRoofs[slot] = [];
    if (k < 0) return;
    const rng = new Rng(k * 4241 + 7);
    const d0 = k * LEN;
    const mid = d0 + LEN / 2;
    const yaw0 = w.rail.yawAt(mid);
    const roofs = slotRoofs[slot];
    let li = 0;
    const counts = [0, 0, 0, 0];
    const house = (d: number, x: number, yaw: number, sc: number) => {
      const v = rng.int(0, 3);
      if (counts[v] >= 4) return;
      if (Math.abs(x) < 45 && blocked(d, x, 5 * sc, 5 * sc)) return;
      gp(d, x);
      trs(m4, p, yaw, sc);
      houseBodies[v].set(slot, counts[v]++, m4);
      houseLights.set(slot, li++, m4);
      if (Math.abs(x) < 45) roofs.push(makeRoof(p.x, p.z, 4.7 * sc, 3.7 * sc, yaw, 8.2 * sc));
    };
    const lampPair = () => {
      for (let i = 0; i < 4; i++) {
        const side = i % 2 ? 1 : -1;
        const d = d0 + 20 + (i >> 1) * 100;
        gp(d, side * 23);
        trs(m4, p, w.rail.yawAt(d) + (side < 0 ? 0 : Math.PI), 1.3);
        lamps.set(slot, i, m4);
        lampGlow.set(slot, i, m4);
      }
    };

    if (mid < TOWN_END) {
      // coastline on the right
      gp(mid, 430);
      water.set(slot, 0, trs(m4, p.setY(0.15), yaw0, 700, 1, LEN + 6));
      // houses: two under the flight path, the rest along the streets
      for (let i = 0; i < 2; i++) house(d0 + 40 + i * 100 + rng.range(-15, 15), rng.range(-12, 12), yaw0 + (rng.chance(0.5) ? 0 : Math.PI), rng.range(1, 1.25));
      for (let i = 0; i < 12; i++) {
        const side = rng.chance(0.75) ? -1 : 1;
        const x = side < 0 ? -rng.range(26, 170) : rng.range(26, 62);
        house(d0 + rng.range(0, LEN), x, yaw0 + (x < 0 ? Math.PI / 2 : -Math.PI / 2) + rng.range(-0.2, 0.2), rng.range(0.9, 1.3));
      }
      for (let i = 0; i < 8; i++) {
        const x = -rng.range(30, 220);
        gp(d0 + rng.range(0, LEN), x);
        trees.set(slot, i, trs(m4, p, rng.range(0, 6), rng.range(0.8, 1.4)));
      }
      lampPair();
    } else if (mid < HARBOR_END) {
      gp(mid, 0);
      water.set(slot, 0, trs(m4, p.setY(0.15), yaw0, 330, 1, LEN + 6));
      for (let i = 0; i < 2; i++) {
        const side = i ? 1 : -1;
        gp(d0 + 50 + i * 100, side * 118);
        piers.set(slot, i, trs(m4, p, yaw0 + Math.PI / 2, 1));
      }
      for (let i = 0; i < 3; i++) {
        const side = rng.sign();
        gp(d0 + rng.range(0, LEN), side * rng.range(60, 140));
        trs(m4, p, yaw0 + Math.PI / 2 + rng.range(-0.3, 0.3) + (side > 0 ? Math.PI : 0), 1);
        boats.set(slot, i, m4);
        boatLights.set(slot, i, m4);
      }
      for (let i = 0; i < 2; i++) {
        const side = i ? 1 : -1;
        gp(d0 + rng.range(20, LEN - 20), side * rng.range(190, 220));
        warehouses.set(slot, i, trs(m4, p, yaw0 + (side < 0 ? Math.PI / 2 : -Math.PI / 2), 1));
      }
      gp(d0 + rng.range(0, LEN), rng.sign() * 172);
      cranes.set(slot, 0, trs(m4, p, yaw0 + Math.PI / 2, 1));
      for (let i = 0; i < 8; i++) {
        const side = rng.sign();
        const wd = rng.range(18, 36);
        gp(d0 + i * 25, side * rng.range(250, 330));
        buildings.set(slot, i, trs(m4, p, yaw0, wd, rng.range(20, 70), rng.range(18, 30)), rng.pick(M.BUILDING_COLORS));
      }
    } else {
      let bi = 0;
      // near buildings flanking the lane (kept clear of the flight band)
      for (let i = 0; i < 8; i++) {
        const side = i % 2 ? 1 : -1;
        const wd = rng.range(12, 22);
        const x = side * (24 + wd / 2 + rng.range(0, 8));
        const d = d0 + (i >> 1) * 50 + rng.range(0, 8);
        const h = rng.range(40, 110);
        const dp = rng.range(14, 30);
        const col = rng.pick(M.BUILDING_COLORS);
        if (blocked(d, x, wd / 2, dp / 2)) {
          bi++;
          continue;
        }
        gp(d, x);
        buildings.set(slot, bi++, trs(m4, p, yaw0, wd, h, dp), col);
      }
      // tall towers further out
      for (let i = 0; i < 12; i++) {
        const side = rng.sign();
        gp(d0 + rng.range(0, LEN), side * rng.range(80, 260));
        buildings.set(slot, bi++, trs(m4, p, yaw0 + rng.range(-0.2, 0.2), rng.range(18, 40), rng.range(60, 210), rng.range(18, 40)), rng.pick(M.BUILDING_COLORS));
      }
      // low blocks under the flight path: their roofs are present targets
      for (let i = 0; i < 4; i++) {
        const x = (i % 2 ? 1 : -1) * rng.range(2, 14);
        const d = d0 + 25 + i * 45;
        const wd = rng.range(12, 18);
        const dp = rng.range(14, 24);
        const h = rng.range(6, 16);
        const col = rng.pick(M.BUILDING_COLORS);
        if (blocked(d, x, wd / 2, dp / 2)) {
          bi++;
          continue;
        }
        gp(d, x);
        const yaw = w.rail.yawAt(d);
        buildings.set(slot, bi++, trs(m4, p, yaw, wd, h, dp), col);
        roofs.push(makeRoof(p.x, p.z, wd / 2, dp / 2, yaw, h));
      }
      lampPair();
    }
  }

  // ---- lighthouse landmark ----
  const lh = M.lighthouse();
  w.rail.toWorld(1250, 135, 0, lh.root.position);
  lh.root.position.y = 0;
  scene.add(lh.root);

  // ---- section-driven fog ----
  const fog = scene.fog as THREE.Fog;
  let fogNear = 150;
  let fogFar = 720;
  let sunK = 0;
  const cA = new THREE.Color();
  const cB = new THREE.Color();
  const lerpHex = (a: number, b: number, k: number) => cA.set(a).lerp(cB.set(b), k).getHex();

  function clearArena() {
    if (arenaGroup) {
      scene.remove(arenaGroup);
      arenaGroup.traverse((o) => {
        const im = o as THREE.InstancedMesh;
        if (im.isInstancedMesh) im.dispose();
      });
      arenaGroup = null;
    }
    arenaRoofs = [];
    inArena = false;
    for (const s of scatters) s.mesh.visible = true;
    lh.root.visible = true;
  }

  const env: EastCoastEnv = {
    get inArena() {
      return inArena;
    },
    update(dt: number, ww: World) {
      const cam = ww.camera.position;
      sky.update(dt, ww.camera);
      ground.update(cam);
      snow.update(dt, cam);
      skyline.position.set(cam.x, 0, cam.z);
      if (!inArena) {
        builtCenter = Math.floor(ww.player.d / LEN);
        streamer.update(ww.player.d);
        if (keepOuts.length > 40) keepOuts = keepOuts.filter((k) => k.d1 > ww.player.d - 200);
      }
      fog.near += (fogNear - fog.near) * damp(1.5, dt);
      fog.far += (fogFar - fog.far) * damp(1.5, dt);
      lh.beam.rotation.y += dt * 0.9;
    },
    groundY(x: number, z: number) {
      if (inArena) return roofHeight(arenaRoofs, x, z, 0);
      let best = 0;
      for (const list of slotRoofs) best = roofHeight(list, x, z, best);
      return roofHeight(extraRoofs, x, z, best);
    },
    keepOut(d0: number, d1: number, x0: number, x1: number) {
      keepOuts.push({ d0, d1, x0: Math.min(x0, x1), x1: Math.max(x0, x1) });
      if (inArena) return;
      // rebuild any chunk that is already streamed in and overlaps the area
      for (let k = Math.floor(d0 / LEN); k <= Math.floor(d1 / LEN); k++) {
        if (k >= builtCenter - 1 && k <= builtCenter + 8) build(k, ((k % slots) + slots) % slots);
      }
    },
    addRoof(r: Roof) {
      extraRoofs.add(r);
    },
    removeRoof(r: Roof) {
      extraRoofs.delete(r);
    },
    setSection(name: string) {
      if (name === 'harbor') {
        fogNear = 170;
        fogFar = 760;
      } else if (name === 'city') {
        fogNear = 140;
        fogFar = 680;
      } else {
        fogNear = 150;
        fogFar = 720;
      }
    },
    setArena(cx: number, cz: number, radius: number) {
      clearArena();
      inArena = true;
      for (const s of scatters) s.mesh.visible = false;
      lh.root.visible = false;
      const rng = new Rng(4242);
      const items: { x: number; z: number; w: number; h: number; d: number; yaw: number; roof: boolean }[] = [];
      // inner skyline
      for (let r = 85; r <= radius - 48; r += 30) {
        const n = Math.max(6, Math.floor((Math.PI * 2 * r) / 32));
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + rng.range(-0.05, 0.05);
          const hBoost = 1 - r / radius;
          items.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, w: rng.range(12, 20), d: rng.range(12, 20), h: rng.range(70, 140) + hBoost * 140, yaw: -a, roof: false });
        }
      }
      // low blocks under the loop
      const nLow = Math.floor((Math.PI * 2 * radius) / 30);
      for (let i = 0; i < nLow; i++) {
        const a = (i / nLow) * Math.PI * 2;
        const r = radius + rng.range(-14, 14);
        items.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, w: rng.range(12, 18), d: rng.range(12, 18), h: rng.range(8, 30), yaw: -a, roof: true });
      }
      // outer skyline
      for (const r of [radius + 48, radius + 95, radius + 160, radius + 240]) {
        const n = Math.floor((Math.PI * 2 * r) / 40);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + rng.range(-0.04, 0.04);
          items.push({ x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r, w: rng.range(16, 30), d: rng.range(16, 30), h: rng.range(50, 190), yaw: -a, roof: false });
        }
      }
      const g = new THREE.Group();
      const im = new THREE.InstancedMesh(M.unitBuildingGeo(), M.buildingMaterial(), items.length);
      im.frustumCulled = false;
      const col = new THREE.Color();
      items.forEach((it, i) => {
        p.set(it.x, 0, it.z);
        im.setMatrixAt(i, trs(m4, p, it.yaw, it.w, it.h, it.d));
        im.setColorAt(i, col.set(rng.pick(M.BUILDING_COLORS)));
        if (it.roof) arenaRoofs.push(makeRoof(it.x, it.z, it.w / 2, it.d / 2, it.yaw, it.h));
      });
      g.add(im);
      // the city-square Christmas tree in the middle of the loop
      const tree = new THREE.Group();
      const green = new THREE.MeshLambertMaterial({ color: 0x1d5a3a, flatShading: true });
      for (let i = 0; i < 5; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(34 - i * 6, 40, 8), green);
        cone.position.y = 28 + i * 22;
        tree.add(cone);
      }
      const bulbCols = [0xff3344, 0x33ff66, 0x3388ff, 0xffdd33, 0xff66ff];
      for (let i = 0; i < 70; i++) {
        const y = 15 + rng.range(0, 110);
        const rr = (34 - ((y - 8) / 22) * 6) * 0.82;
        const a = rng.range(0, Math.PI * 2);
        const b = new THREE.Mesh(new THREE.SphereGeometry(1.6, 6, 4), new THREE.MeshBasicMaterial({ color: rng.pick(bulbCols) }));
        b.position.set(Math.cos(a) * Math.max(4, rr), y, Math.sin(a) * Math.max(4, rr));
        tree.add(b);
      }
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(7, 0), new THREE.MeshLambertMaterial({ color: 0xffd34d, emissive: 0xffc020, emissiveIntensity: 2.5 }));
      star.position.y = 142;
      tree.add(star);
      tree.position.set(cx, 0, cz);
      tree.scale.setScalar(1.8);
      g.add(tree);
      scene.add(g);
      arenaGroup = g;
    },
    setSunrise(k: number) {
      sunK = Math.max(0, Math.min(1, k));
      sky.setColors(lerpHex(NIGHT.top, DAWN.top, sunK), lerpHex(NIGHT.horizon, DAWN.horizon, sunK), lerpHex(NIGHT.bottom, DAWN.bottom, sunK));
      fog.color.set(lerpHex(NIGHT.fog, DAWN.fog, sunK));
      (scene.background as THREE.Color).set(fog.color);
      lights.hemi.intensity = 1.0 + sunK * 0.8;
      lights.sun.color.set(lerpHex(0xd8e0ff, 0xffd0a0, sunK));
      lights.sun.intensity = 0.9 + sunK * 0.8;
      if (sky.stars) (sky.stars.material as THREE.PointsMaterial).opacity = 0.85 * (1 - sunK);
      if (sky.moon) sky.moon.visible = sunK < 0.6;
      const bm = M.buildingMaterial();
      bm.uniforms.litChance.value = 0.36 * (1 - sunK * 0.6);
    },
    reset() {
      keepOuts = [];
      clearArena();
      streamer.reset();
      env.setSunrise(0);
    },
    dispose() {
      clearArena();
      sky.dispose();
      ground.dispose();
      snow.dispose();
      for (const s of scatters) (s as unknown as { mesh: THREE.InstancedMesh }).mesh.dispose();
      void sunK;
    },
  };
  return env;
}
