import * as THREE from 'three';
import { Obstacle, Prop } from './Obstacle';
import type { World, ChimneyTarget } from '../../core/World';
import type { Spawner } from '../../levels/LevelDef';
import { G, bakedModel, glow, mat, part } from '../../models/kit';
import * as M from '../../models/eastcoast';
import { eastEnv, makeRoof, type Roof } from '../../env/eastcoast';

const v = new THREE.Vector3();

/** Obstacle that owns one-off geometries (disposed when it leaves). */
class BuiltObstacle extends Obstacle {
  geos: THREE.BufferGeometry[] = [];
  roofs: Roof[] = [];
  private w: World | null = null;
  onSpawn(w: World) {
    this.w = w;
    const env = eastEnv(w);
    for (const r of this.roofs) env?.addRoof(r);
  }
  dispose() {
    for (const g of this.geos) g.dispose();
    if (this.w) {
      const env = eastEnv(this.w);
      for (const r of this.roofs) env?.removeRoof(r);
    }
  }
}

function buildingMesh(wd: number, h: number, dp: number, color: number) {
  const m = new THREE.Mesh(M.unitBuildingGeo(), M.buildingMaterialTint(color));
  m.scale.set(wd, h, dp);
  return m;
}

const pickColor = () => M.BUILDING_COLORS[(Math.random() * M.BUILDING_COLORS.length) | 0];

/** Low building under the flight path; its roof is registered so presents land on it. */
export function spawnRoofBlock(w: World, d: number, x: number, h: number, wd = 16, dp = 18): BuiltObstacle {
  eastEnv(w)?.keepOut(d - dp / 2 - 4, d + dp / 2 + 4, x - wd / 2 - 3, x + wd / 2 + 3);
  const g = new THREE.Group();
  g.add(buildingMesh(wd, h, dp, pickColor()));
  g.add(part(G.box(wd + 0.6, 0.8, dp + 0.6), mat(0x9aa6bf), 0, h + 0.2, 0));
  const o = new BuiltObstacle(g);
  w.rail.toWorld(d, x, 0, o.pos);
  o.pos.y = 0;
  o.anchorD = d;
  o.obj.position.copy(o.pos);
  o.obj.rotation.y = w.rail.yawAt(d);
  o.addBox(v.set(0, h / 2, 0), wd / 2, h / 2, dp / 2);
  o.roofs.push(makeRoof(o.pos.x, o.pos.z, wd / 2, dp / 2, o.obj.rotation.y, h + 0.6));
  return w.spawn(o);
}

/** Skyscraper standing in the lane: fly around it. */
function tower(w: World, d: number, x: number, wd: number, h: number, dp = 18) {
  eastEnv(w)?.keepOut(d - dp / 2 - 4, d + dp / 2 + 4, x - wd / 2 - 3, x + wd / 2 + 3);
  const g = new THREE.Group();
  g.add(buildingMesh(wd, h, dp, pickColor()));
  g.add(part(G.box(wd * 0.5, 4, dp * 0.5), mat(0x3a3f4a), 0, h + 2, 0));
  g.add(part(G.cyl(0.3, 0.3, 14, 4), mat(0x888888), 0, h + 11, 0));
  const light = part(G.sphere(0.8, 6, 4), glow(0xff2020, 3.5), 0, h + 18.5, 0);
  g.add(light);
  const o = new BuiltObstacle(g);
  o.placeOnGround(w, d, x);
  o.addBox(v.set(0, h / 2, 0), wd / 2, h / 2, dp / 2);
  o.tick = (ob) => {
    light.visible = Math.floor(ob.t * 1.6) % 2 === 0;
  };
  return w.spawn(o);
}

/** Two towers leaving a gap of `gap` units centred on x. */
function towerGap(w: World, d: number, x: number, gap: number) {
  const wl = 16 + Math.random() * 8;
  const wr = 16 + Math.random() * 8;
  tower(w, d, x - gap / 2 - wl / 2, wl, 90 + Math.random() * 60);
  tower(w, d + (Math.random() - 0.5) * 6, x + gap / 2 + wr / 2, wr, 90 + Math.random() * 60);
}

/** Suspension bridge crossing the path: thread between the hanger cables or go over the main cable. */
function bridge(w: World, d: number) {
  const g = new THREE.Group();
  const o = new BuiltObstacle(g);
  const railY = w.rail.toWorld(d, 0, 0, v).y;
  const towerX = 52;
  const towerH = railY + 36;
  const sagY = railY + 4; // lowest point of the main cable (local +4)
  const deckY = 16;
  const cableY = (x: number) => sagY + (towerH - 2 - sagY) * Math.min(1, (x / towerX) ** 2);
  const steel = mat(0x5e6a7a);
  // towers
  for (const s of [-1, 1]) {
    for (const z of [-6, 6]) g.add(part(G.box(3, towerH, 3), steel, s * towerX, towerH / 2, z));
    for (const y of [deckY + 4, towerH * 0.6, towerH - 3]) g.add(part(G.box(3, 2, 13), steel, s * towerX, y, 0));
    g.add(part(G.sphere(0.8, 6, 4), glow(0xff2020, 3.5), s * towerX, towerH + 1, 0));
  }
  // deck
  g.add(part(G.box(150, 2.4, 14), mat(0x3a3e48), 0, deckY, 0));
  g.add(part(G.box(150, 0.1, 0.4), mat(0xf5c518), 0, deckY + 1.25, 0));
  for (let x = -70; x <= 70; x += 14) {
    g.add(part(G.cyl(0.15, 0.15, 5, 4), mat(0x333333), x, deckY + 3.5, 6.5));
    g.add(part(G.sphere(0.5, 5, 4), glow(0xffe2a0, 2.5), x, deckY + 6, 6.5));
  }
  // main cables (two, at z = ±6)
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const x = -towerX + (i / 40) * towerX * 2;
    pts.push(new THREE.Vector3(x, cableY(x), 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  for (const z of [-6, 6]) {
    const tube = new THREE.TubeGeometry(curve, 60, 0.55, 5, false);
    tube.translate(0, 0, z);
    o.geos.push(tube);
    g.add(new THREE.Mesh(tube, mat(0x7a8696)));
  }
  // hangers
  for (let x = -45; x <= 45; x += 10) {
    const top = cableY(x);
    const len = top - deckY;
    for (const z of [-6, 6]) g.add(part(G.cyl(0.18, 0.18, 1, 4), mat(0x9aa4b2), x, deckY + len / 2, z, 0, 0, 0, 1, len, 1));
    o.addBox(v.set(x, deckY + len / 2, 0), 0.45, len / 2, 6.5);
  }
  for (let i = -5; i < 5; i++) {
    const x0 = i * 10;
    const x1 = x0 + 10;
    const y0 = cableY(x0);
    const y1 = cableY(x1);
    o.addBox(v.set((x0 + x1) / 2, (y0 + y1) / 2, 0), 5, Math.abs(y1 - y0) / 2 + 0.8, 6.5);
  }
  o.placeOnGround(w, d, 0);
  // boxes were added before placement: rebuild them now that pos/yaw are known
  const local = o.boxes.map((b) => ({ x: b.cx, y: b.cy, z: b.cz, hx: b.hx, hy: b.hy, hz: b.hz }));
  o.boxes = [];
  for (const b of local) o.addBox(v.set(b.x, b.y, b.z), b.hx, b.hy, b.hz);
  o.addBox(v.set(0, deckY, 0), 75, 1.4, 7);
  for (const s of [-1, 1]) o.addBox(v.set(s * towerX, towerH / 2, 0), 1.8, towerH / 2, 7.5);
  return w.spawn(o);
}

function radioMast(w: World, d: number, x: number) {
  const h = 88;
  const m = M.radioMast(h);
  const o = new BuiltObstacle(m.root);
  o.placeOnGround(w, d, x);
  o.addBox(v.set(0, h / 2, 0), 1.3, h / 2, 1.3);
  o.tick = (ob) => {
    const on = Math.floor(ob.t * 1.4) % 2 === 0;
    for (const l of m.lights) l.visible = on;
  };
  return w.spawn(o);
}

/** Utility poles outside the lane with three wires across it: go over or under. */
function powerLines(w: World, d: number) {
  const g = new THREE.Group();
  const o = new BuiltObstacle(g);
  const railY = w.rail.toWorld(d, 0, 0, v).y;
  const ys = [-4, -1.5, 1].map((k) => railY + k);
  for (const s of [-1, 1]) {
    const pole = bakedModel('utilityPole', M.utilityPole);
    pole.position.x = s * 26;
    g.add(pole);
  }
  for (const y of ys) {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-26, y + 0.6, 0), new THREE.Vector3(0, y - 1.2, 0), new THREE.Vector3(26, y + 0.6, 0));
    const tube = new THREE.TubeGeometry(curve, 16, 0.12, 4, false);
    o.geos.push(tube);
    g.add(new THREE.Mesh(tube, mat(0x111111)));
  }
  o.placeOnGround(w, d, 0);
  for (const y of ys) o.addBox(v.set(0, y, 0), 26, 0.9, 0.5);
  for (const s of [-1, 1]) o.addBox(v.set(s * 26, 23, 0), 0.8, 23, 0.8);
  return w.spawn(o);
}

/** Rooftop billboard reaching up into the low part of the flight band. */
function billboard(w: World, d: number, x: number) {
  const blockH = 18;
  spawnRoofBlock(w, d, x, blockH, 20, 14);
  const b = M.billboard((Math.random() * 5) | 0);
  const o = new BuiltObstacle(b);
  o.placeOnGround(w, d, x);
  o.pos.y = blockH + 0.6;
  o.obj.position.copy(o.pos);
  o.addBox(v.set(0, 10.5, 0), 9.3, 4.8, 0.6);
  return w.spawn(o);
}

function waterTower(w: World, d: number, x: number) {
  const blockH = 17;
  spawnRoofBlock(w, d, x, blockH, 16, 16);
  const o = new BuiltObstacle(bakedModel('waterTower', M.waterTower));
  o.placeOnGround(w, d, x);
  o.pos.y = blockH + 0.6;
  o.obj.position.copy(o.pos);
  o.addBox(v.set(0, 13, 0), 4.8, 7, 4.8);
  return w.spawn(o);
}

/** Construction crane beside the lane; its jib and hanging girder sweep across. */
function crane(w: World, d: number, side: number) {
  eastEnv(w)?.keepOut(d - 8, d + 8, side * 30 - 5, side * 30 + 5);
  const c = M.constructionCrane();
  const o = new BuiltObstacle(c.root);
  o.placeOnGround(w, d, side * 30);
  const railY = w.rail.toWorld(d, 0, 0, v).y;
  c.jib.position.y = railY + 9;
  const baseYaw = o.obj.rotation.y;
  o.addBox(v.set(0, 28, 0), 1.5, 28, 1.5);
  const jibBox = o.addBox(v.set(0, railY + 9, 0), 23, 1, 1);
  const beamBox = o.addBox(v.set(0, railY - 4, 0), 6.2, 0.8, 0.8);
  const phase = side > 0 ? Math.PI : 0;
  const bw = new THREE.Vector3();
  o.tick = (ob) => {
    const swing = Math.sin(ob.t * 0.6 + phase) * 0.6;
    const ang = (side < 0 ? 0 : Math.PI) + swing;
    c.jib.rotation.y = ang;
    c.rope.rotation.z = Math.sin(ob.t * 1.4) * 0.15;
    const yaw = baseYaw + ang;
    jibBox.yaw = yaw;
    jibBox.cx = ob.pos.x + 20 * Math.cos(yaw);
    jibBox.cz = ob.pos.z - 20 * Math.sin(yaw);
    c.beam.getWorldPosition(bw);
    beamBox.cx = bw.x;
    beamBox.cy = bw.y;
    beamBox.cz = bw.z;
    beamBox.yaw = yaw;
  };
  return w.spawn(o);
}

/** Lit house under the flight path with a wreath marker: drop a present down the chimney. */
class NiceHouse extends Prop {
  chimney: ChimneyTarget;
  roof: Roof | null = null;
  private wreath: THREE.Group;
  private beacon: THREE.Mesh;
  private w: World | null = null;
  constructor(variant: number, private sc: number) {
    const g = new THREE.Group();
    g.add(bakedModel(`house${variant}`, () => M.colonialHouse(M.HOUSE_COLORS[variant])));
    const lights = bakedModel('houseLights', M.houseLights);
    g.add(lights);
    g.scale.setScalar(sc);
    const root = new THREE.Group();
    root.add(g);
    super(root);
    const wreath = new THREE.Group();
    wreath.add(part(G.torus(2.2, 0.55, 6, 18), glow(0x1e9a4a, 1.4)));
    wreath.add(part(G.box(1.2, 0.8, 0.5), glow(0xd4102a, 1.6), 0, -2.2, 0.3));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      wreath.add(part(G.sphere(0.32, 5, 4), glow(0xffd34d, 2.5), Math.cos(a) * 2.2, Math.sin(a) * 2.2, 0.5));
    }
    root.add(wreath);
    this.wreath = wreath;
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.6, 26, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x7affa0, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    beacon.userData.noFlash = true;
    root.add(beacon);
    this.beacon = beacon;
    const self = this;
    this.chimney = {
      pos: new THREE.Vector3(),
      radius: 6.5,
      delivered: false,
      onDeliver(w: World) {
        self.deliver(w);
      },
    };
  }

  place(w: World, d: number, x: number) {
    eastEnv(w)?.keepOut(d - 14, d + 14, x - 12, x + 12);
    w.rail.toWorld(d, x, 0, this.pos);
    this.pos.y = 0;
    this.anchorD = d;
    this.obj.position.copy(this.pos);
    const yaw = w.rail.yawAt(d) + (Math.random() < 0.5 ? 0 : Math.PI);
    this.obj.rotation.y = yaw;
    const sc = this.sc;
    // chimney at local (2.2, 11) scaled
    const cx = 2.2 * sc;
    this.chimney.pos.set(this.pos.x + cx * Math.cos(yaw), 11 * sc + 1.5, this.pos.z - cx * Math.sin(yaw));
    this.wreath.position.set(cx, 11 * sc + 5, 0);
    this.beacon.position.set(cx, 11 * sc + 16, 0);
    this.roof = makeRoof(this.pos.x, this.pos.z, 4.7 * sc, 3.7 * sc, yaw, 8.2 * sc);
    return this;
  }

  onSpawn(w: World) {
    this.w = w;
    w.chimneys.push(this.chimney);
    if (this.roof) eastEnv(w)?.addRoof(this.roof);
  }

  update(dt: number, w: World) {
    this.wreath.rotation.y += dt * (this.chimney.delivered ? 6 : 1.5);
    this.wreath.lookAt(w.camera.position);
    if (this.chimney.delivered) {
      const m = this.beacon.material as THREE.MeshBasicMaterial;
      m.opacity = Math.max(0, m.opacity - dt * 0.2);
    }
    super.update(dt, w);
  }

  private deliver(w: World) {
    w.stats.nice += 500;
    w.addScore(500, this.chimney.pos);
    w.stats.secondary++;
    const sec = w.level.secondary;
    w.hud.toast(`${sec.label}: ${Math.min(w.stats.secondary, sec.target)}/${sec.target}`);
    w.hud.popup('NICE!', this.chimney.pos.clone().add(new THREE.Vector3(0, 4, 0)));
    w.sfx.play('deliver');
    w.fx.confetti(this.chimney.pos, 50, 14);
    w.fx.sparks(this.chimney.pos, 0xffd34d, 20, 12, 0.7);
    (this.beacon.material as THREE.MeshBasicMaterial).color.set(0xffd34d);
    this.wreath.scale.setScalar(1.4);
    if (w.stats.secondary === sec.target) {
      w.radio.say('mrs', "That's every chimney on the list! The Nice List thanks you, dear!", 3);
    } else if (Math.random() < 0.35) {
      w.radio.say('santa', 'Ho ho ho! Merry Christmas to that house!', 2.2);
    }
  }

  dispose() {
    if (this.w) {
      const i = this.w.chimneys.indexOf(this.chimney);
      if (i >= 0) this.w.chimneys.splice(i, 1);
      if (this.roof) eastEnv(this.w)?.removeRoof(this.roof);
    }
    (this.beacon.material as THREE.Material).dispose();
    this.beacon.geometry.dispose();
  }
}

export const eastCoastObstacles: Record<string, Spawner> = {
  tower: (w, ev) => void tower(w, w.spawnD(ev), ev.x ?? 0, Number(ev.p?.w ?? 18), Number(ev.p?.h ?? 120)),
  towerGap: (w, ev) => towerGap(w, w.spawnD(ev), ev.x ?? 0, Number(ev.p?.gap ?? 14)),
  /** a slalom of towers alternating sides */
  towers: (w, ev) => {
    const n = ev.n ?? 3;
    const d = w.spawnD(ev);
    for (let i = 0; i < n; i++) tower(w, d + i * 75, (i % 2 ? 1 : -1) * 9 + (ev.x ?? 0), 16, 100 + i * 15);
  },
  bridge: (w, ev) => void bridge(w, w.spawnD(ev)),
  radioMast: (w, ev) => void radioMast(w, w.spawnD(ev), ev.x ?? 0),
  powerLines: (w, ev) => void powerLines(w, w.spawnD(ev)),
  billboard: (w, ev) => void billboard(w, w.spawnD(ev), ev.x ?? 0),
  waterTower: (w, ev) => void waterTower(w, w.spawnD(ev), ev.x ?? 0),
  crane: (w, ev) => void crane(w, w.spawnD(ev), (ev.x ?? -1) < 0 ? -1 : 1),
  roofBlock: (w, ev) => void spawnRoofBlock(w, w.spawnD(ev), ev.x ?? 0, Number(ev.p?.h ?? 12)),
  niceHouse: (w, ev) => {
    const h = new NiceHouse((Math.random() * 4) | 0, 1.25);
    h.place(w, w.spawnD(ev), ev.x ?? 0);
    w.spawn(h);
  },
};
