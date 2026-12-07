import * as THREE from 'three';

export interface Frame {
  pos: THREE.Vector3;
  fwd: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
}

export function makeFrame(): Frame {
  return { pos: new THREE.Vector3(), fwd: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3() };
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const STEP = 2; // sample spacing in world units

/**
 * The path the camera anchor follows. Distances are arc-length in world units.
 * Rail-local coordinates are (d, x, y): distance along the rail, offset right, offset up.
 */
export class Rail {
  readonly length: number;
  readonly closed: boolean;
  private n: number;
  private P: Float32Array;
  private F: Float32Array;
  private R: Float32Array;
  private U: Float32Array;

  constructor(points: [number, number, number][], closed = false) {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
      closed,
      'centripetal',
    );
    this.closed = closed;
    this.length = curve.getLength();
    this.n = Math.max(2, Math.ceil(this.length / STEP) + 1);
    this.P = new Float32Array(this.n * 3);
    this.F = new Float32Array(this.n * 3);
    this.R = new Float32Array(this.n * 3);
    this.U = new Float32Array(this.n * 3);
    const p = new THREE.Vector3();
    const f = new THREE.Vector3();
    const r = new THREE.Vector3();
    const u = new THREE.Vector3();
    for (let i = 0; i < this.n; i++) {
      const t = Math.min(1, (i * STEP) / this.length);
      curve.getPointAt(closed ? t % 1 : t, p);
      curve.getTangentAt(closed ? t % 1 : t, f).normalize();
      r.crossVectors(f, WORLD_UP).normalize();
      u.crossVectors(r, f).normalize();
      p.toArray(this.P, i * 3);
      f.toArray(this.F, i * 3);
      r.toArray(this.R, i * 3);
      u.toArray(this.U, i * 3);
    }
  }

  /** Fill `out` with the frame at distance d (wraps for closed rails, extrapolates past the ends). */
  sample(d: number, out: Frame): Frame {
    let extra = 0;
    if (this.closed) {
      d = ((d % this.length) + this.length) % this.length;
    } else if (d < 0) {
      extra = d;
      d = 0;
    } else if (d > this.length) {
      extra = d - this.length;
      d = this.length;
    }
    const fi = d / STEP;
    let i = Math.floor(fi);
    if (i >= this.n - 1) i = this.n - 2;
    const t = Math.min(1, fi - i);
    const j = this.closed && i + 1 >= this.n ? 0 : i + 1;
    lerpInto(this.P, i, j, t, out.pos);
    lerpInto(this.F, i, j, t, out.fwd).normalize();
    lerpInto(this.R, i, j, t, out.right).normalize();
    lerpInto(this.U, i, j, t, out.up).normalize();
    if (extra !== 0) out.pos.addScaledVector(out.fwd, extra);
    return out;
  }

  /** Rail-local (d, x, y) -> world position. */
  toWorld(d: number, x: number, y: number, out: THREE.Vector3, frame: Frame = tmpFrame): THREE.Vector3 {
    this.sample(d, frame);
    return out.copy(frame.pos).addScaledVector(frame.right, x).addScaledVector(frame.up, y);
  }

  /** Yaw (rotation about world Y) that aligns a model's +X with the rail's right vector at d. */
  yawAt(d: number, frame: Frame = tmpFrame): number {
    this.sample(d, frame);
    return Math.atan2(-frame.right.z, frame.right.x);
  }

  /** Quaternion that maps model space (model faces -Z, up +Y) onto the rail frame at d. */
  orientation(d: number, out: THREE.Quaternion, frame: Frame = tmpFrame): THREE.Quaternion {
    this.sample(d, frame);
    return quatFromFrame(frame, out);
  }
}

const tmpFrame = makeFrame();
const m4 = new THREE.Matrix4();
const back = new THREE.Vector3();

export function quatFromFrame(f: Frame, out: THREE.Quaternion): THREE.Quaternion {
  back.copy(f.fwd).negate();
  m4.makeBasis(f.right, f.up, back);
  return out.setFromRotationMatrix(m4);
}

function lerpInto(arr: Float32Array, i: number, j: number, t: number, out: THREE.Vector3): THREE.Vector3 {
  const a = i * 3;
  const b = j * 3;
  return out.set(
    arr[a] + (arr[b] - arr[a]) * t,
    arr[a + 1] + (arr[b + 1] - arr[a + 1]) * t,
    arr[a + 2] + (arr[b + 2] - arr[a + 2]) * t,
  );
}

/** Build a closed circular rail (used for the Krampus arena). */
export function circleRail(cx: number, cz: number, radius: number, y: number, segments = 16): Rail {
  const pts: [number, number, number][] = [];
  for (let i = 0; i < segments; i++) {
    // counter-clockwise when viewed from above, so the city centre is on the player's left
    const a = (i / segments) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * radius, y, cz - Math.sin(a) * radius]);
  }
  return new Rail(pts, true);
}
