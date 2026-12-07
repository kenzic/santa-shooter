import { describe, expect, it } from 'vitest';
import { segmentSphere, sphereOBB, sphereSphere } from '../src/core/Collision';

describe('sphereSphere', () => {
  it('detects overlap and separation', () => {
    expect(sphereSphere({ x: 0, y: 0, z: 0 }, 1, { x: 1.5, y: 0, z: 0 }, 1)).toBe(true);
    expect(sphereSphere({ x: 0, y: 0, z: 0 }, 1, { x: 2.5, y: 0, z: 0 }, 1)).toBe(false);
  });
});

describe('sphereOBB', () => {
  const box = { cx: 0, cy: 0, cz: 0, hx: 2, hy: 5, hz: 1, yaw: 0 };

  it('returns null when apart', () => {
    expect(sphereOBB({ x: 5, y: 0, z: 0 }, 1, box)).toBeNull();
  });

  it('pushes out along the contact normal', () => {
    const push = sphereOBB({ x: 2.5, y: 0, z: 0 }, 1, box)!;
    expect(push).not.toBeNull();
    expect(push.x).toBeCloseTo(0.5);
    expect(push.y).toBeCloseTo(0);
    expect(push.z).toBeCloseTo(0);
  });

  it('respects yaw rotation', () => {
    // rotate the thin box 90 degrees: its long X axis now runs along world -Z/+Z
    const rotated = { ...box, yaw: Math.PI / 2 };
    expect(sphereOBB({ x: 0, y: 0, z: 2.5 }, 0.6, rotated)).not.toBeNull();
    expect(sphereOBB({ x: 2.5, y: 0, z: 0 }, 0.6, rotated)).toBeNull();
  });

  it('handles a centre inside the box by pushing through the nearest face', () => {
    const push = sphereOBB({ x: 0, y: 0, z: 0.5 }, 0.5, box)!;
    expect(Math.abs(push.z)).toBeGreaterThan(0.9);
    expect(push.x).toBe(0);
  });
});

describe('segmentSphere', () => {
  it('catches fast projectiles that pass through a target between frames', () => {
    const a = { x: 0, y: 0, z: -20 };
    const b = { x: 0, y: 0, z: 20 };
    expect(segmentSphere(a, b, { x: 0.5, y: 0, z: 0 }, 1)).toBe(true);
    expect(segmentSphere(a, b, { x: 3, y: 0, z: 0 }, 1)).toBe(false);
  });
});
