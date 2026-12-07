import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { G, disposeTree, mat } from '../src/models/kit';

function watch(r: THREE.EventDispatcher<{ dispose: object }>) {
  const seen = { disposed: false };
  r.addEventListener('dispose', () => (seen.disposed = true));
  return seen;
}

describe('disposeTree', () => {
  it("frees a mission's own resources but keeps the app-lifetime kit caches", () => {
    const cachedGeo = G.box(1, 2, 3);
    const cachedMat = mat(0x123456);
    const ownGeo = new THREE.BufferGeometry();
    const ownTex = new THREE.Texture();
    const ownMat = new THREE.MeshBasicMaterial({ map: ownTex });
    const shaderTex = new THREE.Texture();
    const shaderMat = new THREE.ShaderMaterial({ uniforms: { tex: { value: shaderTex } } });
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial());

    const root = new THREE.Group();
    const child = new THREE.Group();
    child.add(new THREE.Mesh(ownGeo, ownMat), new THREE.Points(new THREE.BufferGeometry(), shaderMat));
    root.add(new THREE.Mesh(cachedGeo, cachedMat), child, sprite);

    const w = {
      cachedGeo: watch(cachedGeo),
      cachedMat: watch(cachedMat),
      ownGeo: watch(ownGeo),
      ownMat: watch(ownMat),
      ownTex: watch(ownTex),
      shaderMat: watch(shaderMat),
      shaderTex: watch(shaderTex),
      spriteGeo: watch(sprite.geometry),
      spriteMat: watch(sprite.material),
    };
    disposeTree(root);

    expect(w.ownGeo.disposed).toBe(true);
    expect(w.ownMat.disposed).toBe(true);
    expect(w.ownTex.disposed).toBe(true);
    expect(w.shaderMat.disposed).toBe(true);
    expect(w.shaderTex.disposed).toBe(true);
    expect(w.spriteMat.disposed).toBe(true);
    // shared: the kit caches live for the whole app, and three.js shares one quad among all sprites
    expect(w.cachedGeo.disposed).toBe(false);
    expect(w.cachedMat.disposed).toBe(false);
    expect(w.spriteGeo.disposed).toBe(false);
  });
});
