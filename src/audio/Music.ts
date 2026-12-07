import type { AudioBus } from './Sfx';

/**
 * A tiny step sequencer that plays chiptune arrangements of public-domain carols:
 * Deck the Halls, Jingle Bells (1857), God Rest Ye Merry Gentlemen, Shchedryk / Carol of the Bells (1916),
 * and We Wish You a Merry Christmas. Melodies are written as "Note:beats" tokens.
 */
export type SongId =
  | 'title' | 'map' | 'm1' | 'm2' | 'm3' | 'boss1' | 'boss2' | 'boss3' | 'victory' | 'gameover' | 'ending';

interface Song {
  bpm: number;
  beatsPerBar: number;
  melody: string;
  /** Chord roots with durations, looped independently: "C:4 G:4". */
  chords: string;
  lead: OscillatorType;
  drums: 'drive' | 'march' | 'waltz' | 'none';
  jingle?: boolean;
  transpose?: number;
  minor?: boolean;
  loop?: boolean;
  leadVol?: number;
}

const DECK = `
G4:1.5 F4:.5 E4:1 D4:1 C4:1 D4:1 E4:1 C4:1 D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 C4:1 B3:1 C4:2
G4:1.5 F4:.5 E4:1 D4:1 C4:1 D4:1 E4:1 C4:1 D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 C4:1 B3:1 C4:2
D4:1.5 E4:.5 F4:1 D4:1 E4:1.5 F4:.5 G4:1 D4:1 E4:.5 F#4:.5 G4:1 A4:.5 B4:.5 C5:1 B4:1 A4:1 G4:2
G4:1.5 F4:.5 E4:1 D4:1 C4:1 D4:1 E4:1 C4:1 A4:.5 A4:.5 A4:.5 A4:.5 G4:1.5 F4:.5 E4:1 D4:1 C4:2`;
const DECK_CH = 'C:4 C:2 G:2 G:2 C:2 G:2 C:2 C:4 C:2 G:2 G:2 C:2 G:2 C:2 G:4 C:2 G:2 C:2 D:2 G:4 C:4 C:2 G:2 F:2 C:2 G:2 C:2';

const JINGLE_VERSE = `
G3:1 E4:1 D4:1 C4:1 G3:3 G3:.5 G3:.5 G3:1 E4:1 D4:1 C4:1 A3:4 A3:1 F4:1 E4:1 D4:1 B3:4 G4:1 G4:1 F4:1 D4:1 E4:4
G3:1 E4:1 D4:1 C4:1 G3:4 G3:1 E4:1 D4:1 C4:1 A3:3 A3:1 A3:1 F4:1 E4:1 D4:1 G4:1 G4:1 G4:1 G4:1 A4:1 G4:1 F4:1 D4:1 C4:2 G4:2`;
const JINGLE_CHORUS = `
E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:.5 E4:4
F4:1 F4:1 F4:1.5 F4:.5 F4:1 E4:1 E4:1 E4:.5 E4:.5 E4:1 D4:1 D4:1 E4:1 D4:2 G4:2
E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:.5 E4:4
F4:1 F4:1 F4:1.5 F4:.5 F4:1 E4:1 E4:1 E4:.5 E4:.5 G4:1 G4:1 F4:1 D4:1 C4:4`;
const JINGLE_CH = 'C:4 C:4 C:4 F:4 F:4 G:4 G:4 C:4 C:4 C:4 C:4 F:4 F:4 G:4 G:4 C:4 C:4 C:4 C:4 C:4 F:4 C:4 D:4 G:4 C:4 C:4 C:4 C:4 F:4 C:4 G:4 C:4';

const GODREST = `
E4:1 E4:1 B4:1 B4:1 A4:1 G4:1 F#4:1 E4:1 D4:1 E4:1 F#4:1 G4:1 A4:1 B4:3
E4:1 E4:1 B4:1 B4:1 A4:1 G4:1 F#4:1 E4:1 D4:1 E4:1 F#4:1 G4:1 A4:1 B4:3
B4:1 C5:1 A4:1 B4:1 C5:1 D5:1 E5:1 B4:1 A4:1 G4:1 E4:1 F#4:1 G4:1 A4:3
G4:1 A4:1 B4:2 C5:1 B4:1 A4:1 G4:1 F#4:2 E4:2 G4:1 F#4:1 E4:2
A4:1 G4:1 A4:1 B4:1 C5:1 B4:1 A4:1 G4:1 F#4:2 E4:2 E4:4`;
const GODREST_CH = 'E:4 C:4 D:4 B:4';

const CAROL = `
A#4:1 A4:.5 A#4:.5 G4:1 A#4:1 A4:.5 A#4:.5 G4:1 A#4:1 A4:.5 A#4:.5 G4:1 A#4:1 A4:.5 A#4:.5 G4:1
D5:1 C5:.5 D5:.5 A#4:1 D5:1 C5:.5 D5:.5 A#4:1 D5:1 C5:.5 D5:.5 A#4:1 D5:1 C5:.5 D5:.5 A#4:1
G5:.5 G5:.5 G5:.5 F5:.5 D#5:.5 D5:.5 C5:.5 C5:.5 C5:.5 A#4:.5 A4:.5 G4:.5
G5:.5 G5:.5 G5:.5 F5:.5 D#5:.5 D5:.5 C5:.5 C5:.5 C5:.5 A#4:.5 A4:.5 G4:.5
D4:1 E4:1 F#4:1 G4:1 A4:1 A#4:1 C5:1 A4:1 F#4:1 G4:3
A#4:1 A4:.5 A#4:.5 G4:1 A#4:1 A4:.5 A#4:.5 G4:1 A#4:1 A4:.5 A#4:.5 G4:1 A#4:1 A4:.5 A#4:.5 G4:1`;
const CAROL_CH = 'G:3 G:3 F:3 F:3 D#:3 D#:3 D:3 D:3';

const WISH = `
G4:1 C5:1 C5:.5 D5:.5 C5:.5 B4:.5 A4:1 A4:1 A4:1 D5:1 D5:.5 E5:.5 D5:.5 C5:.5 B4:1 G4:1 G4:1
E5:1 E5:.5 F5:.5 E5:.5 D5:.5 C5:1 A4:1 G4:.5 G4:.5 A4:1 D5:1 B4:1 C5:3`;
const WISH_CH = 'G:1 C:3 F:3 D:3 G:3 E:3 A:3 D:1.5 G:1.5 C:3';

const GAMEOVER = 'E4:1 D#4:1 D4:1 C#4:3 R:2';

const SONGS: Record<SongId, Song> = {
  title: { bpm: 126, beatsPerBar: 4, melody: DECK, chords: DECK_CH, lead: 'square', drums: 'march', jingle: true, transpose: 12, leadVol: 0.07 },
  map: { bpm: 100, beatsPerBar: 4, melody: DECK, chords: DECK_CH, lead: 'triangle', drums: 'none', jingle: true, transpose: 12, leadVol: 0.12 },
  m1: { bpm: 168, beatsPerBar: 4, melody: JINGLE_VERSE + JINGLE_CHORUS, chords: JINGLE_CH, lead: 'square', drums: 'drive', jingle: true, transpose: 12, leadVol: 0.06 },
  m2: { bpm: 150, beatsPerBar: 4, melody: GODREST, chords: GODREST_CH, lead: 'sawtooth', drums: 'drive', transpose: 0, leadVol: 0.05 },
  m3: { bpm: 176, beatsPerBar: 3, melody: CAROL, chords: CAROL_CH, lead: 'square', drums: 'waltz', jingle: true, transpose: 0, leadVol: 0.06 },
  boss1: { bpm: 186, beatsPerBar: 4, melody: JINGLE_CHORUS, chords: 'C:4 A:4 F:4 G:4', lead: 'sawtooth', drums: 'drive', transpose: 0, minor: true, leadVol: 0.05 },
  boss2: { bpm: 180, beatsPerBar: 4, melody: GODREST, chords: 'E:2 E:2 C:2 D:2', lead: 'square', drums: 'drive', transpose: -12, leadVol: 0.07 },
  boss3: { bpm: 204, beatsPerBar: 3, melody: CAROL, chords: 'G:3 F:3 D#:3 D:3', lead: 'sawtooth', drums: 'waltz', transpose: 0, leadVol: 0.05 },
  victory: { bpm: 150, beatsPerBar: 3, melody: WISH, chords: WISH_CH, lead: 'square', drums: 'waltz', jingle: true, transpose: 0, loop: false, leadVol: 0.07 },
  gameover: { bpm: 80, beatsPerBar: 4, melody: GAMEOVER, chords: 'E:4 A:4', lead: 'triangle', drums: 'none', loop: false, leadVol: 0.12 },
  ending: { bpm: 132, beatsPerBar: 3, melody: WISH + WISH, chords: WISH_CH, lead: 'square', drums: 'waltz', jingle: true, leadVol: 0.07 },
};

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function noteToMidi(n: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(n);
  if (!m) return -1;
  let v = NOTE_INDEX[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  v += (parseInt(m[3], 10) + 1) * 12;
  return v;
}

/** Natural minor flavour for C-major tunes: E->Eb, A->Ab, B->Bb. */
function toMinor(midi: number): number {
  const pc = midi % 12;
  return pc === 4 || pc === 9 || pc === 11 ? midi - 1 : midi;
}

interface NoteEv {
  beat: number;
  dur: number;
  midi: number;
}

export function parseMelody(src: string, transpose = 0, minor = false): { notes: NoteEv[]; length: number } {
  const notes: NoteEv[] = [];
  let beat = 0;
  for (const tok of src.trim().split(/\s+/)) {
    const [n, d] = tok.split(':');
    const dur = parseFloat(d);
    if (n !== 'R') {
      let midi = noteToMidi(n);
      if (minor) midi = toMinor(midi);
      notes.push({ beat, dur, midi: midi + transpose });
    }
    beat += dur;
  }
  return { notes, length: beat };
}

function parseChords(src: string, minor = false): { root: number; dur: number }[] {
  return src
    .trim()
    .split(/\s+/)
    .map((tok) => {
      const [n, d] = tok.split(':');
      let midi = noteToMidi(n + '2');
      if (minor) midi = toMinor(midi);
      return { root: midi, dur: parseFloat(d) };
    });
}

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

const DRUMS: Record<string, { kick: string; snare: string; hat: string }> = {
  drive: { kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
  march: { kick: 'x.......x.......', snare: '....x.......x..x', hat: 'x...x...x...x...' },
  waltz: { kick: 'x...........', snare: '....x...x...', hat: 'x.x.x.x.x.x.' },
};

export class Music {
  private current: SongId | null = null;
  private timer: number | null = null;
  private song: Song | null = null;
  private melody: NoteEv[] = [];
  private chords: { root: number; dur: number }[] = [];
  private chordLen = 0;
  private length = 0;
  private startTime = 0;
  private nextStep = 0;
  private stepsPerBeat = 4;
  private secPerBeat = 0.5;
  private melodyIdx = 0;
  private loopCount = 0;
  private gain: GainNode | null = null;

  constructor(private bus: AudioBus) {}

  get playing() {
    return this.current;
  }

  play(id: SongId) {
    if (this.current === id) return;
    this.stop();
    const ctx = this.bus.ctx;
    this.current = id;
    if (!ctx) return;
    const s = SONGS[id];
    this.song = s;
    const mel = parseMelody(s.melody, s.transpose ?? 0, s.minor);
    this.melody = mel.notes;
    this.length = mel.length;
    this.chords = parseChords(s.chords, s.minor);
    this.chordLen = this.chords.reduce((a, c) => a + c.dur, 0);
    this.secPerBeat = 60 / s.bpm;
    this.gain = ctx.createGain();
    this.gain.gain.value = 1;
    this.gain.connect(this.bus.musicGain);
    this.startTime = ctx.currentTime + 0.1;
    this.nextStep = 0;
    this.melodyIdx = 0;
    this.loopCount = 0;
    this.timer = window.setInterval(() => this.schedule(), 25);
    this.schedule();
  }

  /** Re-start the current song if audio was unlocked after play() was requested. */
  resumeIfPending() {
    if (this.current && !this.timer && this.bus.ctx) {
      const id = this.current;
      this.current = null;
      this.play(id);
    }
  }

  stop() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    const ctx = this.bus.ctx;
    if (this.gain && ctx) {
      const g = this.gain;
      g.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      setTimeout(() => g.disconnect(), 400);
    }
    this.gain = null;
    this.current = null;
  }

  private schedule() {
    const ctx = this.bus.ctx;
    const s = this.song;
    if (!ctx || !s || !this.gain) return;
    const ahead = ctx.currentTime + 0.15;
    const stepDur = this.secPerBeat / this.stepsPerBeat;
    while (this.startTime + this.nextStep * stepDur < ahead) {
      const stepTime = this.startTime + this.nextStep * stepDur;
      const totalBeat = this.nextStep / this.stepsPerBeat;
      const loopBeat = totalBeat - this.loopCount * this.length;
      if (loopBeat >= this.length - 1e-6) {
        if (s.loop === false) {
          window.clearInterval(this.timer!);
          this.timer = null;
          return;
        }
        this.loopCount++;
        this.melodyIdx = 0;
        continue;
      }
      // melody notes starting at this step
      while (this.melodyIdx < this.melody.length && this.melody[this.melodyIdx].beat <= loopBeat + 1e-6) {
        const n = this.melody[this.melodyIdx++];
        this.lead(stepTime, n.dur * this.secPerBeat, n.midi, s.lead, s.leadVol ?? 0.07);
      }
      // bass: root on the beat, fifth on off-beats ("oom-pah")
      const stepInBeat = this.nextStep % this.stepsPerBeat;
      if (stepInBeat === 0 || (s.drums === 'drive' && stepInBeat === 2)) {
        const root = this.chordAt(loopBeat);
        const beatInBar = Math.floor(loopBeat) % s.beatsPerBar;
        const note = stepInBeat === 2 ? root + 12 : beatInBar % 2 === 0 ? root : root + 7;
        this.bass(stepTime, this.secPerBeat * (stepInBeat === 2 ? 0.4 : 0.8), note);
      }
      if (s.drums !== 'none') {
        const pat = DRUMS[s.drums];
        const barSteps: number = s.beatsPerBar * this.stepsPerBeat;
        const i = this.nextStep % barSteps;
        if (pat.kick[i] === 'x') this.kick(stepTime);
        if (pat.snare[i] === 'x') this.snare(stepTime);
        if (pat.hat[i] === 'x') this.hat(stepTime, !!s.jingle);
      } else if (s.jingle && stepInBeat === 0) {
        this.hat(stepTime, true);
      }
      this.nextStep++;
    }
  }

  private chordAt(beat: number): number {
    let b = beat % this.chordLen;
    for (const c of this.chords) {
      if (b < c.dur) return c.root;
      b -= c.dur;
    }
    return this.chords[0].root;
  }

  private lead(t: number, dur: number, midi: number, type: OscillatorType, vol: number) {
    const ctx = this.bus.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = mtof(midi);
    const len = Math.max(0.06, dur * 0.92);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(vol * 0.55, t + Math.min(0.15, len * 0.5));
    g.gain.setValueAtTime(vol * 0.55, t + len - 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(this.gain!);
    o.start(t);
    o.stop(t + len + 0.02);
    // a quiet octave-up sparkle for a music-box feel
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    o2.type = 'sine';
    o2.frequency.value = mtof(midi + 12);
    g2.gain.setValueAtTime(vol * 0.5, t);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.4, len));
    o2.connect(g2).connect(this.gain!);
    o2.start(t);
    o2.stop(t + Math.min(0.4, len) + 0.02);
  }

  private bass(t: number, dur: number, midi: number) {
    const ctx = this.bus.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = mtof(midi);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.gain!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private kick(t: number) {
    const ctx = this.bus.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    o.connect(g).connect(this.gain!);
    o.start(t);
    o.stop(t + 0.16);
  }

  private snare(t: number) {
    this.noise(t, 0.12, 'bandpass', 1800, 0.25);
  }

  private hat(t: number, jingle: boolean) {
    this.noise(t, jingle ? 0.09 : 0.04, 'highpass', jingle ? 8000 : 7000, jingle ? 0.12 : 0.08);
    if (jingle) {
      const ctx = this.bus.ctx!;
      for (const f of [5200, 6300]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = f + Math.random() * 200;
        g.gain.setValueAtTime(0.015, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
        o.connect(g).connect(this.gain!);
        o.start(t);
        o.stop(t + 0.1);
      }
    }
  }

  private noise(t: number, dur: number, type: BiquadFilterType, freq: number, vol: number) {
    const ctx = this.bus.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.bus.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.gain!);
    src.start(t, Math.random());
    src.stop(t + dur + 0.02);
  }
}
