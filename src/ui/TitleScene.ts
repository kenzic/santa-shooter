import * as THREE from 'three';
import { GroundPlane, Sky, Weather, addLights, mountainRing, snowTexture } from '../env/common';
import { buildSleigh, type SleighModel } from '../models/sleigh';
import { bakedModel } from '../models/kit';
import { pineTree } from '../models/northpole';

/** Backdrop for menus: the sleigh looping over a snowy forest under the aurora. */
export class TitleScene {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.5, 2600);
  private sky: Sky;
  private snow: Weather;
  private sleigh: SleighModel;
  private t = 0;
  private ground: GroundPlane;

  constructor(mobile: boolean) {
    this.scene.background = new THREE.Color(0x22335a);
    this.scene.fog = new THREE.Fog(0x22335a, 120, 900);
    this.sky = new Sky(this.scene, { top: 0x030722, horizon: 0x2a4778, bottom: 0x22335a, aurora: 1.4, stars: 800, moon: true });
    addLights(this.scene, 0xb8d4ff, 0x46506e, 1.1, 0xdde8ff, 1.2);
    this.ground = new GroundPlane(this.scene, snowTexture(), 40, 0xe8f0ff);
    this.snow = new Weather(this.scene, mobile ? 500 : 1200, 'snow');
    const mountains = mountainRing(this.scene, 0x2c3f66, 0xc8dcff, 1400, 3);
    mountains.position.set(0, 0, 0);
    for (let i = 0; i < 70; i++) {
      const tree = bakedModel('pine', pineTree);
      const a = Math.random() * Math.PI * 2;
      const r = 40 + Math.random() * 260;
      tree.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      tree.scale.setScalar(0.8 + Math.random() * 0.9);
      this.scene.add(tree);
    }
    this.sleigh = buildSleigh();
    this.sleigh.root.scale.setScalar(1.6);
    this.scene.add(this.sleigh.root);
  }

  update(dt: number) {
    this.t += dt;
    const t = this.t * 0.35;
    // figure-eight path
    const x = Math.sin(t) * 70;
    const z = Math.sin(t * 2) * 32 - 20;
    const y = 34 + Math.sin(t * 3) * 4;
    const nx = Math.sin(t + 0.01) * 70;
    const nz = Math.sin((t + 0.01) * 2) * 32 - 20;
    const r = this.sleigh.root;
    r.position.set(x, y, z);
    r.lookAt(x - (nx - x), y, z - (nz - z));
    this.sleigh.body.rotation.z = -Math.cos(t) * 0.5;
    this.sleigh.animate(this.t, 1);
    const ca = this.t * 0.05;
    this.camera.position.set(Math.sin(ca) * 150, 26, Math.cos(ca) * 150);
    this.camera.lookAt(0, 38, 0);
    this.sky.update(dt, this.camera);
    this.snow.update(dt, this.camera.position);
    this.ground.update(this.camera.position);
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 1 ? 75 : 55;
    this.camera.updateProjectionMatrix();
  }
}
