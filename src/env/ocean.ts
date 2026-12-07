import * as THREE from 'three';
import type { World } from '../core/World';
import type { Env } from '../levels/LevelDef';
import { Rng, damp } from '../core/rng';
import { bakeGeometry, vcMat } from '../models/kit';
import * as M from '../models/ocean';
import { ChunkStreamer, Scatter, Sky, addLights, trs } from './common';

/**
 * Sea surface height. The SAME formula runs in the ocean vertex shader (WAVE_GLSL) so presents,
 * bullets and ships agree with what you see. Peak amplitude ~3.1 units.
 */
export function waveHeight(x: number, z: number, t: number): number {
  return (
    1.5 * Math.sin(x * 0.045 + t * 1.1) +
    1.0 * Math.sin(z * 0.06 + x * 0.02 + t * 1.6) +
    0.6 * Math.sin((x - z) * 0.11 + t * 2.3) +
    0.45 * Math.sin(x * 0.23 + z * 0.17 + t * 2.9)
  );
}

const WAVE_GLSL = /* glsl */ `
float waveH(float x, float z, float t) {
  return 1.5 * sin(x * 0.045 + t * 1.1)
       + 1.0 * sin(z * 0.06 + x * 0.02 + t * 1.6)
       + 0.6 * sin((x - z) * 0.11 + t * 2.3)
       + 0.45 * sin(x * 0.23 + z * 0.17 + t * 2.9);
}
`;

/** Shared clock for the sea so every system samples the same wave phase. */
export const seaClock = { t: 0 };

export function seaHeight(x: number, z: number) {
  return waveHeight(x, z, seaClock.t);
}

function oceanMaterial(time: { value: number }): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0x2a6890, flatShading: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader =
      'uniform float uTime;\nvarying float vH;\n' +
      WAVE_GLSL +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 wpos = modelMatrix * vec4(transformed, 1.0);
        float hh = waveH(wpos.x, wpos.z, uTime);
        transformed.y += hh;
        vH = hh;`,
      );
    shader.fragmentShader =
      'varying float vH;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb * (0.7 + 0.12 * vH), vec3(0.72, 0.85, 0.92), smoothstep(2.1, 3.4, vH));`,
      );
  };
  m.customProgramCacheKey = () => 'ocean-waves';
  return m;
}

/** Slanted rain streaks (line segments) in a box that travels with the camera. */
class RainStreaks {
  readonly lines: THREE.LineSegments;
  private pos: Float32Array;
  private n: number;
  private size = new THREE.Vector3(140, 80, 240);
  private vel = new THREE.Vector3(-10, -85, 0);
  constructor(scene: THREE.Scene, n: number) {
    this.n = n;
    this.pos = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const x = (Math.random() - 0.5) * this.size.x;
      const y = (Math.random() - 0.5) * this.size.y;
      const z = (Math.random() - 0.5) * this.size.z;
      this.pos.set([x, y, z, x, y, z], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(
      g,
      new THREE.LineBasicMaterial({ color: 0x9fb4cc, transparent: true, opacity: 0.3, depthWrite: false }),
    );
    this.lines.frustumCulled = false;
    scene.add(this.lines);
  }
  update(dt: number, cam: THREE.Vector3) {
    const p = this.pos;
    const v = this.vel;
    const sx = this.size.x;
    const sy = this.size.y;
    const sz = this.size.z;
    const wrap = (val: number, size: number) => ((((val + size / 2) % size) + size) % size) - size / 2;
    for (let i = 0; i < this.n; i++) {
      const o = i * 6;
      let x = p[o] + v.x * dt;
      let y = p[o + 1] + v.y * dt;
      let z = p[o + 2];
      x = wrap(x - cam.x, sx) + cam.x;
      y = wrap(y - cam.y, sy) + cam.y;
      z = wrap(z - cam.z, sz) + cam.z;
      p[o] = x;
      p[o + 1] = y;
      p[o + 2] = z;
      p[o + 3] = x - v.x * 0.03;
      p[o + 4] = y - v.y * 0.03;
      p[o + 5] = z;
    }
    (this.lines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
  dispose() {
    this.lines.geometry.dispose();
    (this.lines.material as THREE.Material).dispose();
  }
}

export function buildOceanEnv(w: World, scene: THREE.Scene): Env {
  const mobile = w.quality.mobile;
  seaClock.t = 0;
  const sky = new Sky(scene, { top: 0x070b16, horizon: 0x2a3a4e, bottom: 0x1c2836, stars: 0 });
  const lights = addLights(scene, 0x8fa6c8, 0x1a2633, 0.85, 0xbcd0ea, 1.2, new THREE.Vector3(0.35, 0.75, 0.6));
  const rain = new RainStreaks(scene, mobile ? 400 : 1000);

  // ---- sea ----
  const size = mobile ? 1200 : 1400;
  const segs = mobile ? 90 : 160;
  const cell = size / segs;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const time = { value: 0 };
  const sea = new THREE.Mesh(geo, oceanMaterial(time));
  sea.frustumCulled = false;
  scene.add(sea);

  // ---- streamed background icebergs and floes ----
  const LEN = 220;
  const streamer = new ChunkStreamer(LEN, 1, 7, (k, slot) => build(k, slot));
  const slots = streamer.slots;
  const bergGeos = [0, 1, 2].map((i) => bakeGeometry(M.iceberg(i + 3)));
  const bergs = bergGeos.map((g) => new Scatter(scene, g, vcMat, 2, slots));
  const floes = new Scatter(scene, bakeGeometry(M.floe()), vcMat, 6, slots);
  const all = [...bergs, floes];
  const m4 = new THREE.Matrix4();
  const p = new THREE.Vector3();

  function build(k: number, slot: number) {
    for (const s of all) s.clear(slot);
    if (k < 0) return;
    const rng = new Rng(k * 4241 + 77);
    const d0 = k * LEN;
    for (let b = 0; b < bergs.length; b++) {
      for (let i = 0; i < 2; i++) {
        if (!rng.chance(0.55)) continue;
        w.rail.toWorld(d0 + rng.range(0, LEN), rng.sign() * rng.range(70, 320), 0, p);
        p.y = -3;
        bergs[b].set(slot, i, trs(m4, p, rng.range(0, 6), rng.range(1, 2.6), rng.range(0.8, 1.8)));
      }
    }
    for (let i = 0; i < 6; i++) {
      w.rail.toWorld(d0 + rng.range(0, LEN), rng.sign() * rng.range(26, 140), 0, p);
      p.y = 0.2;
      floes.set(slot, i, trs(m4, p, rng.range(0, 6), rng.range(0.6, 1.6)));
    }
  }

  // ---- weather / lightning ----
  const fog = scene.fog as THREE.Fog;
  let fogNear = 110;
  let fogFar = 580;
  let flash = 0;
  let nextFlash = 3;
  const baseHemi = lights.hemi.intensity;
  const env: Env & { flash(amount: number): void } = {
    update(dt: number, ww: World) {
      seaClock.t += dt;
      time.value = seaClock.t;
      const cam = ww.camera.position;
      sea.position.set(Math.round(cam.x / cell) * cell, 0, Math.round(cam.z / cell) * cell);
      sky.update(dt, ww.camera);
      rain.update(dt, cam);
      streamer.update(ww.player.d);
      fog.near += (fogNear - fog.near) * damp(1.2, dt);
      fog.far += (fogFar - fog.far) * damp(1.2, dt);
      // ambient lightning in the clouds
      nextFlash -= dt;
      if (nextFlash <= 0) {
        nextFlash = 4 + Math.random() * 7;
        env.flash(0.35 + Math.random() * 0.3);
        if (Math.random() < 0.6) ww.sfx.play('zap', 0.35);
      }
      flash = Math.max(0, flash - dt * 3.5);
      const f = flash > 0.05 ? flash * (0.6 + Math.random() * 0.4) : 0;
      sky.material.uniforms.flash.value = f * 0.55;
      lights.hemi.intensity = baseHemi + f * 2.2;
    },
    groundY: (x: number, z: number) => waveHeight(x, z, seaClock.t),
    flash(amount: number) {
      flash = Math.max(flash, amount);
    },
    setSection(name: string) {
      if (name === 'fog') {
        fogNear = 25;
        fogFar = 230;
      } else if (name === 'calm') {
        fogNear = 160;
        fogFar = 700;
      } else {
        fogNear = 110;
        fogFar = 580;
      }
    },
    reset() {
      streamer.reset();
    },
    dispose() {
      sky.dispose();
      rain.dispose();
      geo.dispose();
      (sea.material as THREE.Material).dispose();
      for (const s of all) s.dispose();
    },
  };
  return env;
}

/** Find the ocean env's flash hook (lightning strikes call this). */
export function flashSky(w: World, amount: number) {
  const env = w.env as Env & { flash?: (a: number) => void };
  env.flash?.(amount);
}
