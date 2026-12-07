import * as THREE from 'three';
import { G, baked, dotTexture, glow, mat, part, stripeTexture, giftTexture } from './kit';

/** Colours */
const RED = 0xc8102e;
const DARK_RED = 0x8a0b1f;
const GOLD = 0xe8b923;
const WHITE = 0xf4f4f4;
const SKIN = 0xf1c27d;
const BROWN = 0x7a4a26;
const DARK_BROWN = 0x3e2614;

function sleighBodyGeometry(): THREE.BufferGeometry {
  // side profile, x = forward, y = up
  const s = new THREE.Shape();
  s.moveTo(-2.0, 0);
  s.lineTo(1.4, 0);
  s.quadraticCurveTo(2.3, 0.1, 2.2, 1.2);
  s.quadraticCurveTo(2.1, 1.8, 1.6, 1.5);
  s.lineTo(1.2, 1.0);
  s.lineTo(-0.4, 0.85);
  s.lineTo(-1.3, 1.0);
  s.quadraticCurveTo(-1.7, 2.0, -2.3, 1.7);
  s.lineTo(-2.0, 0);
  const w = 2.2;
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 1, curveSegments: 6 });
  g.rotateY(Math.PI / 2);
  g.translate(-w / 2, 0, 0);
  return g;
}

function runner(x: number): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x, -0.55, 2.3),
    new THREE.Vector3(x, -0.6, 0),
    new THREE.Vector3(x, -0.6, -2.3),
    new THREE.Vector3(x, -0.3, -3.0),
    new THREE.Vector3(x, 0.35, -3.0),
    new THREE.Vector3(x, 0.4, -2.6),
  ]);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.09, 5, false), mat(GOLD));
}

function santa(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(G.cyl(0.5, 0.62, 1.1, 10), mat(RED), 0, 1.45, 0.1));
  g.add(part(G.cyl(0.63, 0.63, 0.16, 10), mat(0x111111), 0, 1.15, 0.1)); // belt
  g.add(part(G.box(0.22, 0.18, 0.05), mat(GOLD), 0, 1.15, -0.53)); // buckle
  g.add(part(G.cyl(0.62, 0.62, 0.14, 10), mat(WHITE), 0, 0.92, 0.1)); // coat trim
  g.add(part(G.sphere(0.36, 10, 8), mat(SKIN), 0, 2.25, 0.05)); // head
  g.add(part(G.sphere(0.4, 8, 6), mat(WHITE), 0, 2.02, -0.14, 0, 0, 0, 1, 1.1, 0.8)); // beard
  g.add(part(G.sphere(0.1, 6, 4), mat(0xe8957a), 0, 2.24, -0.36)); // nose
  g.add(part(G.cyl(0.4, 0.4, 0.14, 10), mat(WHITE), 0, 2.5, 0.05)); // hat brim
  g.add(part(G.cone(0.36, 0.8, 10), mat(RED), 0, 2.86, 0.2, 0.5, 0, 0)); // hat
  g.add(part(G.sphere(0.13, 6, 4), mat(WHITE), 0, 3.1, 0.55)); // pompom
  // arms holding the reins
  g.add(part(G.cyl(0.14, 0.14, 0.9, 6), mat(RED), -0.55, 1.55, -0.35, 1.1, 0, 0.3));
  g.add(part(G.cyl(0.14, 0.14, 0.9, 6), mat(RED), 0.55, 1.55, -0.35, 1.1, 0, -0.3));
  g.add(part(G.sphere(0.15, 6, 4), mat(0x222222), -0.62, 1.4, -0.78)); // mittens
  g.add(part(G.sphere(0.15, 6, 4), mat(0x222222), 0.62, 1.4, -0.78));
  return g;
}

function present(color: string, ribbon: string, size: number, x: number, y: number, z: number, ry: number) {
  return part(G.box(size, size, size), mat(0xffffff, { map: giftTexture(color, ribbon) }), x, y, z, 0.2, ry, 0.1);
}

/** Candy-cane blaster barrel (points forward, -Z). */
function blaster(x: number): THREE.Group {
  const g = new THREE.Group();
  const stripe = mat(0xffffff, { map: stripeTexture() });
  g.add(part(G.cyl(0.16, 0.16, 1.8, 8), stripe, 0, 0, 0, Math.PI / 2, 0, 0));
  g.add(part(G.torus(0.3, 0.16, 6, 10, Math.PI), stripe, 0, 0.3, 0.9, 0, Math.PI / 2, 0));
  const muzzle = part(G.cyl(0.2, 0.2, 0.15, 8), glow(0xff5577, 1.2), 0, 0, -0.95, Math.PI / 2, 0, 0);
  g.add(muzzle);
  g.position.set(x, 0.75, -1.0);
  return g;
}

export interface SleighModel {
  root: THREE.Group;
  /** Inner group that receives pitch / bank / roll. */
  body: THREE.Group;
  reindeer: ReindeerModel[];
  muzzles: THREE.Vector3[];
  /** Rudolph's glowing nose: the origin of the nose laser. */
  nose: THREE.Object3D;
  /** 0 = idle glow, 1 = firing. */
  setNoseGlow(k: number): void;
  animate(t: number, speed: number): void;
}

export function buildSleigh(): SleighModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const sleighStatic = baked('sleigh', () => {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(sleighBodyGeometry(), mat(RED));
    g.add(shell);
    g.add(part(G.box(2.3, 0.14, 4.0), mat(GOLD), 0, 0.02, 0)); // gold trim
    g.add(part(G.box(1.9, 0.35, 1.2), mat(DARK_RED), 0, 0.95, 0.4)); // seat cushion
    g.add(runner(-0.9));
    g.add(runner(0.9));
    for (const z of [-1.6, 0, 1.6]) {
      g.add(part(G.cyl(0.06, 0.06, 0.6, 5), mat(GOLD), -0.9, -0.3, z));
      g.add(part(G.cyl(0.06, 0.06, 0.6, 5), mat(GOLD), 0.9, -0.3, z));
    }
    // gold scrollwork on the backrest so the rear view isn't a flat board
    g.add(part(G.box(2.4, 0.16, 0.2), mat(GOLD), 0, 1.75, 2.25));
    g.add(part(G.torus(0.32, 0.08, 4, 10), mat(GOLD), -0.6, 1.25, 2.22));
    g.add(part(G.torus(0.32, 0.08, 4, 10), mat(GOLD), 0.6, 1.25, 2.22));
    g.add(part(G.box(0.12, 1.2, 0.2), mat(GOLD), -1.12, 1.0, 2.1));
    g.add(part(G.box(0.12, 1.2, 0.2), mat(GOLD), 1.12, 1.0, 2.1));
    g.add(santa());
    // sack
    g.add(part(G.sphere(0.9, 9, 7), mat(BROWN), 0, 1.6, 1.4, 0, 0, 0, 1, 1.05, 0.9));
    g.add(part(G.cyl(0.25, 0.35, 0.35, 8), mat(BROWN), 0, 2.45, 1.4));
    return g;
  });
  body.add(sleighStatic);
  body.add(present('#2a9d4b', '#f5d020', 0.55, -0.35, 2.55, 1.35, 0.4));
  body.add(present('#1e64c8', '#ffffff', 0.45, 0.35, 2.6, 1.55, -0.3));
  body.add(present('#c81e5a', '#f5d020', 0.4, 0.05, 2.75, 1.1, 0.9));

  const left = blaster(-1.3);
  const right = blaster(1.3);
  body.add(left, right);

  // lantern on the dash
  body.add(part(G.sphere(0.18, 6, 4), glow(0xffd27a, 2), 0, 1.6, -2.0));

  // reindeer team
  const team: ReindeerModel[] = [];
  const teamGroup = new THREE.Group();
  teamGroup.position.set(0, 0.6, 0);
  body.add(teamGroup);
  for (let i = 0; i < 4; i++) {
    for (const side of [-1, 1]) {
      const r = buildReindeer(i === 0);
      r.root.position.set(side * 0.95, i * 0.12, -5.0 - i * 2.6);
      r.phase = i * 0.9 + (side > 0 ? 0.45 : 0);
      teamGroup.add(r.root);
      team.push(r);
    }
  }
  // Rudolph leads from the front middle, red nose glowing
  const rudolph = buildReindeer(true);
  rudolph.root.position.set(0, 0.5, -5.0 - 3 * 2.6 - 2.9);
  rudolph.phase = 0.2;
  teamGroup.add(rudolph.root);
  team.push(rudolph);
  const noseMat = new THREE.MeshLambertMaterial({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 2.2 });
  const nose = new THREE.Mesh(G.sphere(0.2, 10, 8), noseMat);
  nose.position.set(0, 1.7, -1.72);
  nose.userData.noFlash = true;
  rudolph.torso.add(nose);
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: dotTexture(), color: 0xff3030, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  halo.scale.setScalar(1.4);
  nose.add(halo);

  // reins: from Santa's hands to each pair's harness (and the centre line to Rudolph)
  const pts: number[] = [];
  for (const r of team) {
    pts.push(Math.sign(r.root.position.x) * 0.6, 1.45, -0.8);
    pts.push(r.root.position.x, 0.6 + r.root.position.y + 0.65, r.root.position.z + 0.6);
  }
  const reinGeo = new THREE.BufferGeometry();
  reinGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  body.add(new THREE.LineSegments(reinGeo, new THREE.LineBasicMaterial({ color: GOLD })));
  // central harness pole, running out to Rudolph
  body.add(part(G.cyl(0.07, 0.07, 13.4, 5), mat(GOLD), 0, 0.75, -9.25, Math.PI / 2, 0, 0));

  const muzzles = [new THREE.Vector3(-1.3, 0.75, -2.0), new THREE.Vector3(1.3, 0.75, -2.0)];

  return {
    root,
    body,
    reindeer: team,
    muzzles,
    nose,
    setNoseGlow(k: number) {
      noseMat.emissiveIntensity = 2.2 + k * 3;
      halo.scale.setScalar(1.4 + k * 1.8);
    },
    animate(t: number, speed: number) {
      for (const r of team) r.animate(t, speed);
    },
  };
}

export interface ReindeerModel {
  root: THREE.Group;
  /** Bobbing body mesh (head included). */
  torso: THREE.Object3D;
  phase: number;
  animate(t: number, speed: number): void;
}

export function buildReindeer(lead = false): ReindeerModel {
  const root = new THREE.Group();
  root.scale.setScalar(0.85);
  const torso = baked(lead ? 'reindeer-lead' : 'reindeer', () => {
    const g = new THREE.Group();
    g.add(part(G.box(0.7, 0.7, 1.6), mat(BROWN), 0, 0.9, 0));
    g.add(part(G.box(0.72, 0.4, 0.5), mat(0xead9c6), 0, 0.75, 0.55)); // pale rump
    g.add(part(G.box(0.4, 0.8, 0.4), mat(BROWN), 0, 1.35, -0.75, -0.5, 0, 0)); // neck
    g.add(part(G.box(0.45, 0.42, 0.6), mat(BROWN), 0, 1.75, -1.1)); // head
    g.add(part(G.box(0.32, 0.28, 0.35), mat(0x9a6b45), 0, 1.65, -1.48)); // snout
    g.add(part(G.sphere(0.09, 6, 4), mat(0x111111), 0, 1.7, -1.67)); // nose
    g.add(part(G.cone(0.1, 0.3, 4), mat(BROWN), -0.27, 2.0, -0.95, 0, 0, 0.9)); // ears
    g.add(part(G.cone(0.1, 0.3, 4), mat(BROWN), 0.27, 2.0, -0.95, 0, 0, -0.9));
    for (const s of [-1, 1]) {
      // antlers
      g.add(part(G.cyl(0.04, 0.05, 0.7, 4), mat(0xd8c3a0), s * 0.2, 2.25, -1.0, 0, 0, -s * 0.4));
      g.add(part(G.cyl(0.03, 0.04, 0.4, 4), mat(0xd8c3a0), s * 0.42, 2.5, -1.0, 0, 0, -s * 1.1));
      g.add(part(G.cyl(0.03, 0.04, 0.35, 4), mat(0xd8c3a0), s * 0.28, 2.6, -1.1, 0.5, 0, -s * 0.1));
    }
    g.add(part(G.box(0.74, 0.18, 0.2), mat(lead ? GOLD : RED), 0, 1.0, -0.45)); // harness band
    g.add(part(G.sphere(0.12, 5, 4), mat(0xead9c6), 0, 1.15, 0.85)); // tail
    if (lead) {
      g.add(part(G.sphere(0.1, 6, 4), mat(GOLD), -0.38, 0.95, -0.45));
      g.add(part(G.sphere(0.1, 6, 4), mat(GOLD), 0.38, 0.95, -0.45));
    }
    return g;
  });
  root.add(torso);
  // legs (pivot at hip)
  const legs: THREE.Object3D[] = [];
  const legGeo = G.box(0.16, 0.7, 0.16);
  for (const [x, z] of [
    [-0.22, -0.55],
    [0.22, -0.55],
    [-0.22, 0.55],
    [0.22, 0.55],
  ]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.65, z);
    pivot.add(part(legGeo, mat(BROWN), 0, -0.35, 0));
    pivot.add(part(G.box(0.18, 0.12, 0.2), mat(DARK_BROWN), 0, -0.72, 0));
    root.add(pivot);
    legs.push(pivot);
  }
  const model: ReindeerModel = {
    root,
    torso,
    phase: 0,
    animate(t: number, speed: number) {
      const w = 9 + speed * 4;
      const a = t * w + model.phase;
      // rotary gallop: front pair and back pair offset
      legs[0].rotation.x = Math.sin(a) * 0.9;
      legs[1].rotation.x = Math.sin(a + 0.4) * 0.9;
      legs[2].rotation.x = Math.sin(a + Math.PI) * 0.9;
      legs[3].rotation.x = Math.sin(a + Math.PI + 0.4) * 0.9;
      torso.position.y = Math.abs(Math.sin(a)) * 0.15;
      torso.rotation.x = Math.sin(a) * 0.06;
    },
  };
  return model;
}
