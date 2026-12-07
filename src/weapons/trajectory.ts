/** Present-bomb ballistics, shared by the live projectile and the landing predictor so they agree. */

export const PRESENT_GRAVITY = 40;
export const PRESENT_THROW_SPEED = 60;
export const PRESENT_THROW_UP = 8;

export interface V3 {
  x: number;
  y: number;
  z: number;
}

/** Semi-implicit Euler step, in place. */
export function stepBallistic(p: V3, v: V3, g: number, dt: number) {
  v.y -= g * dt;
  p.x += v.x * dt;
  p.y += v.y * dt;
  p.z += v.z * dt;
}

export interface PredictTarget {
  x: number;
  y: number;
  z: number;
  r: number;
  /** velocity of the target (rail-locked bosses move with the rail) */
  vx: number;
  vy: number;
  vz: number;
}

export interface Prediction {
  x: number;
  y: number;
  z: number;
  t: number;
  /** index into targets, or -1 when the present lands on the ground */
  target: number;
  /** sampled points along the arc for the dotted guide */
  path: V3[];
}

export function predictLanding(
  p0: V3,
  v0: V3,
  g: number,
  groundY: (x: number, z: number) => number,
  targets: PredictTarget[],
  maxT = 4,
  dt = 1 / 60,
  pathEvery = 6,
): Prediction {
  const p = { x: p0.x, y: p0.y, z: p0.z };
  const v = { x: v0.x, y: v0.y, z: v0.z };
  const path: V3[] = [];
  let t = 0;
  let step = 0;
  while (t < maxT) {
    stepBallistic(p, v, g, dt);
    t += dt;
    step++;
    if (step % pathEvery === 0) path.push({ x: p.x, y: p.y, z: p.z });
    for (let i = 0; i < targets.length; i++) {
      const tg = targets[i];
      const dx = p.x - (tg.x + tg.vx * t);
      const dy = p.y - (tg.y + tg.vy * t);
      const dz = p.z - (tg.z + tg.vz * t);
      if (dx * dx + dy * dy + dz * dz <= tg.r * tg.r) return { x: p.x, y: p.y, z: p.z, t, target: i, path };
    }
    const gy = groundY(p.x, p.z);
    if (p.y <= gy) return { x: p.x, y: gy, z: p.z, t, target: -1, path };
  }
  return { x: p.x, y: p.y, z: p.z, t, target: -1, path };
}
