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
  const sx = ax * c + az * s;
  const sz = -ax * s + az * c;
  const sy = a.y - box.cy;
  span.t0 = 0;
  span.t1 = 1;
  if (!clipSlab(sx, bx * c + bz * s - sx, box.hx + r)) return null;
  if (!clipSlab(sy, b.y - box.cy - sy, box.hy + r)) return null;
  if (!clipSlab(sz, -bx * s + bz * c - sz, box.hz + r)) return null;
  return span.t0;
}

/** The part of the segment still inside every slab clipped so far (reused: called per bolt per box). */
const span = { t0: 0, t1: 1 };

/** Clip span to where start + d*t lies within [-half, half] on one axis. False once nothing is left. */
function clipSlab(start: number, d: number, half: number): boolean {
  if (Math.abs(d) < 1e-9) return Math.abs(start) <= half;
  let lo = (-half - start) / d;
  let hi = (half - start) / d;
  if (lo > hi) [lo, hi] = [hi, lo];
  if (lo > span.t0) span.t0 = lo;
  if (hi < span.t1) span.t1 = hi;
  return span.t0 <= span.t1;
}

/**
 * Where a point moving from a to b first comes within r of p, as a fraction of the way (0..1),
 * or null if it never does. 0 when it starts inside.
 */
export function segmentSphereT(a: P3, b: P3, p: P3, r: number): number | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  const fx = a.x - p.x;
  const fy = a.y - p.y;
  const fz = a.z - p.z;
  const c = fx * fx + fy * fy + fz * fz - r * r;
  if (c <= 0) return 0;
  const aa = dx * dx + dy * dy + dz * dz;
  const bb = fx * dx + fy * dy + fz * dz;
  const disc = bb * bb - aa * c;
  if (aa === 0 || disc < 0) return null;
  // nearer root of |f + d t|^2 = r^2; starting outside, both roots share a sign
  const t = (-bb - Math.sqrt(disc)) / aa;
  return t >= 0 && t <= 1 ? t : null;
}

/** Does the segment a->b pass within r of point p? Used for fast bolts so they don't tunnel. */
export function segmentSphere(a: P3, b: P3, p: P3, r: number): boolean {
  return segmentSphereT(a, b, p, r) !== null;
}
