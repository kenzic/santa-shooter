import { describe, expect, it } from 'vitest';
import { applyResult, computeMedal, emptySave } from '../src/core/save';

describe('medals', () => {
  const th = { silver: 10000, gold: 20000 };
  it('needs the secondary objective and a high score for gold', () => {
    expect(computeMedal(25000, true, th)).toBe('gold');
    expect(computeMedal(25000, false, th)).toBe('silver');
    expect(computeMedal(5000, true, th)).toBe('silver');
    expect(computeMedal(5000, false, th)).toBe('bronze');
  });
});

describe('applyResult', () => {
  it('unlocks the next mission and keeps the best score and medal', () => {
    let s = emptySave();
    s = applyResult(s, 1, 12000, 'silver');
    expect(s.unlocked).toBe(2);
    expect(s.best[1]).toEqual({ score: 12000, medal: 'silver' });
    s = applyResult(s, 1, 9000, 'gold');
    expect(s.best[1]).toEqual({ score: 12000, medal: 'gold' });
    s = applyResult(s, 1, 15000, 'bronze');
    expect(s.best[1]).toEqual({ score: 15000, medal: 'gold' });
    expect(s.unlocked).toBe(2);
  });

  it('caps unlocks at the last mission and marks the game finished', () => {
    let s = emptySave();
    s = applyResult(s, 1, 1, 'bronze');
    s = applyResult(s, 2, 1, 'bronze');
    s = applyResult(s, 3, 1, 'bronze');
    expect(s.unlocked).toBe(3);
    expect(s.finished).toBe(true);
  });

  it('does not mutate the previous save', () => {
    const s = emptySave();
    applyResult(s, 1, 100, 'bronze');
    expect(s.unlocked).toBe(1);
    expect(s.best).toEqual({});
  });
});
