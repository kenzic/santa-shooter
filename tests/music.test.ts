import { describe, expect, it } from 'vitest';
import { noteToMidi, parseMelody } from '../src/audio/Music';

describe('music parsing', () => {
  it('converts note names to MIDI numbers', () => {
    expect(noteToMidi('A4')).toBe(69);
    expect(noteToMidi('C4')).toBe(60);
    expect(noteToMidi('F#4')).toBe(66);
    expect(noteToMidi('A#4')).toBe(70);
  });

  it('accumulates beat positions and skips rests', () => {
    const m = parseMelody('E4:1 R:1 G4:.5 C5:2');
    expect(m.length).toBe(4.5);
    expect(m.notes.map((n) => n.beat)).toEqual([0, 2, 2.5]);
  });

  it('applies a minor flavour to C-major tunes', () => {
    const m = parseMelody('E4:1 G4:1', 0, true);
    expect(m.notes[0].midi).toBe(63); // E -> Eb
    expect(m.notes[1].midi).toBe(67); // G unchanged
  });
});
