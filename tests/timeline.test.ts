import { describe, expect, it } from 'vitest';
import { Timeline } from '../src/levels/Timeline';

type E = { at: number; type: string; id: string };

describe('Timeline', () => {
  const events: E[] = [
    { at: 300, type: 'spawn', id: 'c' },
    { at: 0, type: 'section', id: 'village' },
    { at: 100, type: 'spawn', id: 'a' },
    { at: 100, type: 'radio', id: 'b' },
    { at: 250, type: 'section', id: 'canyon' },
    { at: 500, type: 'spawn', id: 'd' },
  ];

  it('fires events in distance order, keeping authoring order for ties', () => {
    const t = new Timeline(events);
    expect(t.advance(0).map((e) => e.id)).toEqual(['village']);
    expect(t.advance(120).map((e) => e.id)).toEqual(['a', 'b']);
    expect(t.advance(120)).toEqual([]);
    expect(t.advance(1000).map((e) => e.id)).toEqual(['canyon', 'c', 'd']);
    expect(t.done).toBe(true);
  });

  it('skips past events on checkpoint restart but returns the latest sticky section', () => {
    const t = new Timeline(events);
    const sticky = t.startAt(400);
    expect(sticky.map((e) => e.id)).toEqual(['canyon']);
    expect(t.advance(450)).toEqual([]);
    expect(t.advance(500).map((e) => e.id)).toEqual(['d']);
  });

  it('can restart from an earlier checkpoint', () => {
    const t = new Timeline(events);
    t.advance(1000);
    t.startAt(100);
    expect(t.advance(100).map((e) => e.id)).toEqual(['a', 'b']);
  });
});
