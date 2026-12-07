import { describe, expect, it } from 'vitest';
import { PRESENT_GRAVITY, predictLanding, stepBallistic } from '../src/weapons/trajectory';

const flat = () => 0;

describe('present landing predictor', () => {
  it('matches the analytic landing point on flat ground', () => {
    const p0 = { x: 0, y: 24, z: 0 };
    const v0 = { x: 0, y: 8, z: -115 };
    const pred = predictLanding(p0, v0, PRESENT_GRAVITY, flat, [], 5, 1 / 240);
    // y(t) = 24 + 8t - 20t^2 = 0
    const t = (8 + Math.sqrt(64 + 4 * 20 * 24)) / 40;
    expect(pred.target).toBe(-1);
    expect(pred.t).toBeCloseTo(t, 1);
    expect(pred.z).toBeCloseTo(-115 * t, -1);
    expect(pred.y).toBe(0);
  });

  it('agrees with the live projectile integrated at a different frame rate', () => {
    const p0 = { x: 3, y: 30, z: 0 };
    const v0 = { x: 4, y: 20, z: -100 };
    const pred = predictLanding(p0, v0, PRESENT_GRAVITY, flat, [], 5, 1 / 45);
    const p = { ...p0 };
    const v = { ...v0 };
    for (let i = 0; i < 2000 && p.y > 0; i++) stepBallistic(p, v, PRESENT_GRAVITY, 1 / 60);
    const dist = Math.hypot(p.x - pred.x, p.z - pred.z);
    expect(dist).toBeLessThan(4); // within the 11-unit blast radius with plenty of margin
  });

  it('reports a moving target hit before the ground', () => {
    const p0 = { x: 0, y: 30, z: 0 };
    const v0 = { x: 0, y: 0, z: -100 };
    // a rail-locked target moving with the player at 55 u/s, 40 units ahead and 15 lower:
    // closing speed 45 -> reaches it at t~0.89s, when the present has dropped ~16 units
    const target = { x: 0, y: 15, z: -40, r: 4, vx: 0, vy: 0, vz: -55 };
    const pred = predictLanding(p0, v0, PRESENT_GRAVITY, flat, [target], 5, 1 / 120);
    expect(pred.target).toBe(0);
    expect(pred.y).toBeGreaterThan(0);
  });

  it('follows uneven ground such as rooftops', () => {
    const roof = (_x: number, z: number) => (z < -50 && z > -90 ? 20 : 0);
    const pred = predictLanding({ x: 0, y: 40, z: 0 }, { x: 0, y: 0, z: -60 }, PRESENT_GRAVITY, roof, [], 5, 1 / 120);
    expect(pred.y).toBe(20);
  });
});
