import { describe, expect, it } from 'vitest';
import { segmentOBB, segmentSphere, segmentSphereT, sphereOBB, sphereSphere } from '../src/core/Collision';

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

describe('segmentOBB', () => {
  // a thin wall across the bolt's path: 1 unit thick along Z
  const wall = { cx: 0, cy: 0, cz: 0, hx: 5, hy: 5, hz: 0.5, yaw: 0 };

  it('catches a bolt that jumps clean over a thin wall in one step', () => {
    const a = { x: 0, y: 0, z: -10 };
    const b = { x: 0, y: 0, z: 10 };
    // the endpoint is far past the wall, so a sphere test at b alone misses it
    expect(sphereOBB(b, 0.6, wall)).toBeNull();
    const t = segmentOBB(a, b, 0.6, wall)!;
    expect(t).not.toBeNull();
    // first contact is on the near face, grown by the bolt radius: z = -0.5 - 0.6
    expect(a.z + (b.z - a.z) * t).toBeCloseTo(-1.1);
  });

  it('misses paths that pass beside the wall or stop short of it', () => {
    expect(segmentOBB({ x: 7, y: 0, z: -10 }, { x: 7, y: 0, z: 10 }, 0.6, wall)).toBeNull();
    expect(segmentOBB({ x: 0, y: 0, z: -10 }, { x: 0, y: 0, z: -2 }, 0.6, wall)).toBeNull();
  });

  it('returns 0 when the path starts inside the box', () => {
    expect(segmentOBB({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 10 }, 0.6, wall)).toBe(0);
  });

  it('respects yaw rotation', () => {
    // turned 90 degrees, the wall runs along Z and blocks paths along X instead
    const rotated = { ...wall, yaw: Math.PI / 2 };
    expect(segmentOBB({ x: -10, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, 0.6, rotated)).not.toBeNull();
    expect(segmentOBB({ x: -10, y: 0, z: 3 }, { x: 10, y: 0, z: 3 }, 0.6, rotated)).not.toBeNull();
    expect(segmentOBB({ x: 3, y: 0, z: -10 }, { x: 3, y: 0, z: 10 }, 0.6, rotated)).toBeNull();
  });
});

describe('segmentSphereT', () => {
  const a = { x: 0, y: 0, z: -10 };
  const b = { x: 0, y: 0, z: 10 };

  it('returns where the path first enters the sphere', () => {
    // sphere at z=0 radius 2: entered at z=-2, 8/20 of the way along
    expect(segmentSphereT(a, b, { x: 0, y: 0, z: 0 }, 2)).toBeCloseTo(0.4);
  });

  it('returns 0 when the path starts inside, null when it misses or the sphere is behind', () => {
    expect(segmentSphereT(a, b, { x: 0, y: 0, z: -9 }, 2)).toBe(0);
    expect(segmentSphereT(a, b, { x: 3, y: 0, z: 0 }, 2)).toBeNull();
    expect(segmentSphereT(a, b, { x: 0, y: 0, z: -15 }, 2)).toBeNull();
    expect(segmentSphereT(a, b, { x: 0, y: 0, z: 15 }, 2)).toBeNull();
  });
});
