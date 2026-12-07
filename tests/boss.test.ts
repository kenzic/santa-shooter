import { describe, expect, it } from 'vitest';
import { BossCore } from '../src/bosses/BossCore';

describe('BossCore phases', () => {
  const make = () =>
    new BossCore([
      { id: 'cannonL', hp: 10, phase: 0 },
      { id: 'cannonR', hp: 10, phase: 0 },
      { id: 'mouth', hp: 20, phase: 1 },
      { id: 'core', hp: 30, phase: 2 },
    ]);

  it('only damages parts in the current phase', () => {
    const b = make();
    expect(b.damage('mouth', 50).applied).toBe(0);
    expect(b.damage('cannonL', 4).applied).toBe(4);
    expect(b.fraction()).toBeCloseTo(66 / 70);
  });

  it('advances phase when every part of the phase is destroyed', () => {
    const b = make();
    expect(b.damage('cannonL', 10).phaseCleared).toBe(false);
    const r = b.damage('cannonR', 99);
    expect(r.applied).toBe(10);
    expect(r.destroyed).toBe(true);
    expect(r.phaseCleared).toBe(true);
    expect(b.phase).toBe(1);
    expect(b.active('mouth')).toBe(true);
    expect(b.active('cannonL')).toBe(false);
  });

  it('is defeated after the last phase', () => {
    const b = make();
    b.damage('cannonL', 10);
    b.damage('cannonR', 10);
    b.damage('mouth', 20);
    const r = b.damage('core', 30);
    expect(r.defeated).toBe(true);
    expect(b.defeated).toBe(true);
    expect(b.fraction()).toBe(0);
    expect(b.damage('core', 5).applied).toBe(0);
  });
});
