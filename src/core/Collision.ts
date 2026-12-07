/** Plain-number collision helpers (no Three.js dependency so they are easy to test). */

export interface P3 {
  x: number;
  y: number;
  z: number;
}

/** Oriented box that can only rotate around the vertical axis (good enough for buildings, pillars, masts). */
export interface OBB {
  cx: number;
  cy: number;
  cz: number;
  hx: number;
  hy: number;
  hz: number;
  /** rotation around Y in radians */
  yaw: number;
}

export function sphereSphere(a: P3, ar: number, b: P3, br: number): boolean {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  const r = ar + br;
  return dx * dx + dy * dy + dz * dz <= r * r;
}

export function dist2(a: P3, b: P3): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Sphere vs yaw-rotated box. Returns the push-out vector (world space) when overlapping, or null.
 * The push vector points from the box toward the sphere centre.
 */
export function sphereOBB(p: P3, r: number, b: OBB): P3 | null {
  const c = Math.cos(-b.yaw);
  const s = Math.sin(-b.yaw);
  const dx = p.x - b.cx;
  const dz = p.z - b.cz;
  // world -> box local
  const lx = dx * c + dz * s;
  const lz = -dx * s + dz * c;
  const ly = p.y - b.cy;
  const qx = Math.max(-b.hx, Math.min(b.hx, lx));
  const qy = Math.max(-b.hy, Math.min(b.hy, ly));
  const qz = Math.max(-b.hz, Math.min(b.hz, lz));
  let ox = lx - qx;
  let oy = ly - qy;
  let oz = lz - qz;
  const d2 = ox * ox + oy * oy + oz * oz;
  if (d2 > r * r) return null;
  if (d2 < 1e-8) {
    // centre is inside the box: push out along the shallowest axis
    const px = b.hx - Math.abs(lx);
    const py = b.hy - Math.abs(ly);
    const pz = b.hz - Math.abs(lz);
    ox = oy = oz = 0;
    if (px <= py && px <= pz) ox = Math.sign(lx || 1) * (px + r);
    else if (py <= pz) oy = Math.sign(ly || 1) * (py + r);
    else oz = Math.sign(lz || 1) * (pz + r);
  } else {
    const d = Math.sqrt(d2);
    const k = (r - d) / d;
    ox *= k;
    oy *= k;
    oz *= k;
  }
  // box local -> world (rotate by +yaw)
  const c2 = Math.cos(b.yaw);
  const s2 = Math.sin(b.yaw);
  return { x: ox * c2 + oz * s2, y: oy, z: -ox * s2 + oz * c2 };
}

/**
 * Does a sphere of radius r moving from a to b touch the box? Returns the fraction of the way
 * (0..1) where it first touches, or null. The box is grown by r on each axis, which is slightly
 * generous at edges and corners. Used for fast projectiles so they can't skip thin walls.
 */
export function segmentOBB(a: P3, b: P3, r: number, box: OBB): number | null {
  // world -> box local (same rotation as sphereOBB)
  const c = Math.cos(-box.yaw);
  const s = Math.sin(-box.yaw);
  const ax = a.x - box.cx;
  const az = a.z - box.cz;
  const bx = b.x - box.cx;
  const bz = b.z - box.cz;
  const start = [ax * c + az * s, a.y - box.cy, -ax * s + az * c];
  const end = [bx * c + bz * s, b.y - box.cy, -bx * s + bz * c];
  const half = [box.hx + r, box.hy + r, box.hz + r];
  let t0 = 0;
  let t1 = 1;
  for (let i = 0; i < 3; i++) {
    const d = end[i] - start[i];
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(start[i]) > half[i]) return null;
      continue;
    }
    let lo = (-half[i] - start[i]) / d;
    let hi = (half[i] - start[i]) / d;
    if (lo > hi) [lo, hi] = [hi, lo];
    if (lo > t0) t0 = lo;
    if (hi < t1) t1 = hi;
    if (t0 > t1) return null;
  }
  return t0;
}

/** Does the segment a->b pass within r of point p? Used for fast bolts so they don't tunnel. */
export function segmentSphere(a: P3, b: P3, p: P3, r: number): boolean {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const apx = p.x - a.x;
  const apy = p.y - a.y;
  const apz = p.z - a.z;
  const len2 = abx * abx + aby * aby + abz * abz;
  let t = len2 > 0 ? (apx * abx + apy * aby + apz * abz) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const cx = a.x + abx * t - p.x;
  const cy = a.y + aby * t - p.y;
  const cz = a.z + abz * t - p.z;
  return cx * cx + cy * cy + cz * cz <= r * r;
}
