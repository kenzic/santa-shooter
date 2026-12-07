import * as THREE from 'three';
import type { World } from '../core/World';
import type { Env } from '../levels/LevelDef';
import { Rng, damp } from '../core/rng';
import { bakeGeometry, vcGlowMat, vcMat, mat, stripeTexture } from '../models/kit';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import * as M from '../models/northpole';
import { ChunkStreamer, GroundPlane, Scatter, Sky, Weather, addLights, mountainRing, snowTexture, trs } from './common';

export const VILLAGE_END = 2300;
export const CANYON_END = 5600;

/** Merge a group's meshes keeping UVs (for textured instanced props like candy-cane lamps). */
function mergeKeepUV(g: THREE.Object3D): THREE.BufferGeometry {
  g.updateMatrixWorld(true);
  const geos: THREE.BufferGeometry[] = [];
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const c = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld);
    for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(k)) c.deleteAttribute(k);
    geos.push(c);
  });
  return mergeGeometries(geos)!;
}

export function buildNorthPoleEnv(w: World, scene: THREE.Scene): Env {
  const mobile = w.quality.mobile;
  const sky = new Sky(scene, {
    top: 0x030722, horizon: 0x2a4778, bottom: 0x24345e, aurora: 1.1, stars: mobile ? 500 : 1100, moon: true,
  });
  addLights(scene, 0xb8d4ff, 0x46506e, 1.05, 0xdde8ff, 1.15);
  const ground = new GroundPlane(scene, snowTexture(), 40, 0xe8f0ff);
  const snow = new Weather(scene, mobile ? 700 : 1700, 'snow');
  const mountains = mountainRing(scene, 0x2c3f66, 0xc8dcff, 1500, 7);

  const LEN = 200;
  const streamer = new ChunkStreamer(LEN, 1, 8, (k, slot) => build(k, slot));
  const slots = streamer.slots;
  const trees = new Scatter(scene, bakeGeometry(M.pineTree()), vcMat, 12, slots);
  const cottages = new Scatter(scene, bakeGeometry(M.cottage()), vcMat, 3, slots);
  const windows = new Scatter(scene, bakeGeometry(M.cottageWindows()), vcGlowMat, 3, slots);
  const banners = new Scatter(scene, bakeGeometry(M.krampusBanner()), vcMat, 2, slots);
  const lamps = new Scatter(scene, mergeKeepUV(M.lampPost()), mat(0xffffff, { map: stripeTexture() }), 2, slots);
  const cliffs = new Scatter(scene, bakeGeometry(M.iceCliff()), vcMat, 8, slots);
  const spires = new Scatter(scene, bakeGeometry(M.iceSpire()), vcMat, 4, slots);
  const all = [trees, cottages, windows, banners, lamps, cliffs, spires];

  const m4 = new THREE.Matrix4();
  const p = new THREE.Vector3();

  function put(s: Scatter, slot: number, i: number, d: number, x: number, scale: number, yaw: number, sy = scale) {
    w.groundPoint(d, x, p);
    s.set(slot, i, trs(m4, p, yaw, scale, sy, scale));
  }

  function build(k: number, slot: number) {
    for (const s of all) s.clear(slot);
    if (k < 0) return;
    const rng = new Rng(k * 7919 + 13);
    const d0 = k * LEN;
    const mid = d0 + LEN / 2;
    if (mid < VILLAGE_END) {
      for (let i = 0; i < 10; i++) put(trees, slot, i, d0 + rng.range(0, LEN), rng.sign() * rng.range(34, 170), rng.range(0.8, 1.6), rng.range(0, 6));
      for (let i = 0; i < 3; i++) {
        const d = d0 + rng.range(0, LEN);
        const x = rng.sign() * rng.range(30, 75);
        const yaw = w.rail.yawAt(d) + (x > 0 ? -Math.PI / 2 : Math.PI / 2) + rng.range(-0.3, 0.3);
        const sc = rng.range(0.9, 1.3);
        put(cottages, slot, i, d, x, sc, yaw);
        put(windows, slot, i, d, x, sc, yaw);
      }
      for (let i = 0; i < 2; i++) put(banners, slot, i, d0 + rng.range(0, LEN), (i ? 1 : -1) * rng.range(22, 28), 1, w.rail.yawAt(d0));
      for (let i = 0; i < 2; i++) put(lamps, slot, i, d0 + i * 100 + 40, (i ? 1 : -1) * 21, 1.2, w.rail.yawAt(d0) + (i ? Math.PI : 0));
    } else if (mid < CANYON_END) {
      // canyon walls on both sides, just outside the flight band
      for (let i = 0; i < 8; i++) {
        const side = i % 2 ? 1 : -1;
        const d = d0 + (i >> 1) * (LEN / 4) + rng.range(0, 20);
        put(cliffs, slot, i, d, side * rng.range(44, 58), rng.range(1.1, 1.7), rng.range(0, 6), rng.range(1.2, 2.0));
      }
      for (let i = 0; i < 4; i++) put(trees, slot, i, d0 + rng.range(0, LEN), rng.sign() * rng.range(90, 200), rng.range(1, 1.5), rng.range(0, 6));
    } else {
      for (let i = 0; i < 4; i++) put(spires, slot, i, d0 + rng.range(0, LEN), rng.sign() * rng.range(32, 140), rng.range(0.8, 1.8), rng.range(0, 6), rng.range(1, 2.4));
      for (let i = 0; i < 5; i++) put(trees, slot, i, d0 + rng.range(0, LEN), rng.sign() * rng.range(60, 220), rng.range(0.9, 1.4), rng.range(0, 6));
    }
  }

  // ---- the occupied workshop (landmark at the start) ----
  const shopD = 420;
  const shop = new THREE.Group();
  shop.add(new THREE.Mesh(bakeGeometry(M.workshop()), vcMat));
  const fireWin = M.workshopFireWindows();
  shop.add(fireWin);
  w.groundPoint(shopD, -110, shop.position);
  shop.rotation.y = w.rail.yawAt(shopD) + Math.PI / 2 - 0.3;
  scene.add(shop);
  const smokePos = new THREE.Vector3();
  const smokeCol = new THREE.Color(0x5a5866);
  const emberCol = new THREE.Color(0xff7a1a);

  // section-driven fog
  const fog = scene.fog as THREE.Fog;
  let fogNear = 140;
  let fogFar = 700;

  return {
    update(dt: number, ww: World) {
      const cam = ww.camera.position;
      sky.update(dt, ww.camera);
      ground.update(cam);
      snow.update(dt, cam);
      mountains.position.set(cam.x, 0, cam.z);
      streamer.update(ww.player.d);
      fog.near += (fogNear - fog.near) * damp(1.5, dt);
      fog.far += (fogFar - fog.far) * damp(1.5, dt);
      // smoke and embers pouring out of the workshop
      if (ww.player.d < shopD + 200) {
        if (Math.random() < 0.6) {
          smokePos.set(shop.position.x + (Math.random() - 0.5) * 40, 45 + Math.random() * 10, shop.position.z + (Math.random() - 0.5) * 30);
          ww.fx.soft.spawn(smokePos.x, smokePos.y, smokePos.z, 2, 8, 0, smokeCol, 9, 3.5, -1, 0.2, 1.8);
        }
        if (Math.random() < 0.4) {
          ww.fx.glow.spawn(smokePos.x, smokePos.y - 10, smokePos.z, (Math.random() - 0.5) * 6, 12, (Math.random() - 0.5) * 6, emberCol, 1.2, 1.5, 2, 0.5);
        }
        (fireWin.children as THREE.Mesh[]).forEach((m, i) => m.scale.setScalar(1 + Math.sin(ww.time * 9 + i * 2) * 0.06));
      }
    },
    groundY: () => 0,
    setSection(name: string) {
      if (name === 'canyon') {
        fogNear = 90;
        fogFar = 520;
        sky.material.uniforms.aurora.value = 0.7;
      } else if (name === 'glacier') {
        fogNear = 160;
        fogFar = 760;
        sky.material.uniforms.aurora.value = 1.4;
      } else {
        fogNear = 140;
        fogFar = 700;
        sky.material.uniforms.aurora.value = 1.1;
      }
    },
    reset() {
      streamer.reset();
    },
    dispose() {
      sky.dispose();
      ground.dispose();
      snow.dispose();
      for (const s of all) s.dispose();
    },
  };
}
