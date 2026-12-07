import type { Speaker } from '../levels/LevelDef';
import type { Sfx } from '../audio/Sfx';

export const CAST: Record<Speaker, { name: string; face: string; color: string }> = {
  santa: { name: 'Santa', face: '🎅', color: '#ff5b6b' },
  mrs: { name: 'Mrs. Claus', face: '🤶', color: '#ffb3c7' },
  tinsel: { name: 'Tinsel', face: '🧝', color: '#7dffa8' },
  dasher: { name: 'Dasher', face: '🦌', color: '#e8c39a' },
  krampus: { name: 'Krampus', face: '👹', color: '#ff6a3d' },
};

interface Msg {
  who: Speaker;
  text: string;
  dur: number;
  delay: number;
}

/** In-flight comm panel: portrait + typewriter text, queued. */
export class Radio {
  readonly el: HTMLDivElement;
  private face: HTMLDivElement;
  private who: HTMLDivElement;
  private text: HTMLDivElement;
  private queue: Msg[] = [];
  private cur: Msg | null = null;
  private t = 0;
  private shown = 0;

  constructor(parent: HTMLElement, private sfx: Sfx) {
    this.el = document.createElement('div');
    this.el.className = 'radio hidden';
    this.el.innerHTML = `<div class="radio-face"></div><div class="radio-body"><div class="radio-who"></div><div class="radio-text"></div></div>`;
    parent.appendChild(this.el);
    this.face = this.el.querySelector('.radio-face')!;
    this.who = this.el.querySelector('.radio-who')!;
    this.text = this.el.querySelector('.radio-text')!;
  }

  say(who: Speaker, text: string, dur = 3.4, delay = 0) {
    // don't stack the same line twice
    if (this.cur?.text === text || this.queue.some((q) => q.text === text)) return;
    if (this.queue.length > 3) this.queue.shift();
    this.queue.push({ who, text, dur, delay });
  }

  clear() {
    this.queue = [];
    this.cur = null;
    this.el.classList.add('hidden');
  }

  update(dt: number) {
    if (!this.cur) {
      const next = this.queue[0];
      if (!next) return;
      if (next.delay > 0) {
        next.delay -= dt;
        return;
      }
      this.cur = this.queue.shift()!;
      this.t = 0;
      this.shown = 0;
      const c = CAST[this.cur.who];
      this.face.textContent = c.face;
      this.who.textContent = c.name;
      this.who.style.color = c.color;
      this.text.textContent = '';
      this.el.classList.remove('hidden');
      this.el.classList.toggle('villain', this.cur.who === 'krampus');
      this.sfx.play('radio');
    }
    const m = this.cur;
    this.t += dt;
    const chars = Math.min(m.text.length, Math.floor(this.t * 55));
    if (chars !== this.shown) {
      this.shown = chars;
      this.text.textContent = m.text.slice(0, chars);
    }
    const total = Math.max(m.dur, m.text.length / 55 + 1.2);
    if (this.t > total) {
      this.cur = null;
      if (this.queue.length === 0) this.el.classList.add('hidden');
    }
  }
}
