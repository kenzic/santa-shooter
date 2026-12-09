import * as THREE from 'three';
import type { World } from '../core/World';

const GUN_NAMES = ['Single', 'Twin', 'Tinsel Spread'];

/** DOM heads-up display layered over the canvas. Only touches the DOM when a value changes. */
export class HUD {
  readonly el: HTMLDivElement;
  private q: Record<string, HTMLElement> = {};
  private last: Record<string, string | number> = {};
  private camera: THREE.PerspectiveCamera | null = null;
  private popups: { el: HTMLDivElement; pos: THREE.Vector3; t: number }[] = [];
  private bannerTimer = 0;
  private toastTimer = 0;
  private bossFrac = 1;
  private v = new THREE.Vector3();

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'hud hidden';
    this.el.innerHTML = `
      <div class="hud-tl">
        <div class="hud-score"><span>SCORE</span><b data-k="score">0</b></div>
        <div class="hud-hits"><span>HITS</span><b data-k="hits">0</b></div>
        <div class="hud-sec" data-k="sec"></div>
      </div>
      <div class="hud-tr">
        <div class="hud-label">CHEER</div>
        <div class="bar hp"><div data-k="hp"></div></div>
        <div class="hud-lives" data-k="lives"></div>
      </div>
      <div class="hud-bl">
        <div class="hud-bombs" data-k="bombs"></div>
        <div class="hud-label">STARDUST</div>
        <div class="bar dust"><div data-k="dust"></div></div>
        <div class="hud-label hud-laser-label">RUDOLPH <span data-k="laserState"></span></div>
        <div class="bar laser" data-k="laserBar"><div data-k="laser"></div></div>
        <div class="hud-gun" data-k="gun"></div>
      </div>
      <div class="hud-boss hidden" data-k="boss">
        <div class="hud-boss-name" data-k="bossName"></div>
        <div class="bar boss"><div data-k="bossHp"></div></div>
      </div>
      <div class="hud-charge" data-k="charge"><div></div></div>
      <div class="banner" data-k="banner"><div class="banner-title"></div><div class="banner-sub"></div></div>
      <div class="toast" data-k="toast"></div>
      <div class="popups" data-k="popups"></div>
      <div class="damage" data-k="damage"></div>
      <div class="ink" data-k="ink"></div>
      <div class="fps" data-k="fps"></div>`;
    parent.appendChild(this.el);
    this.el.querySelectorAll<HTMLElement>('[data-k]').forEach((e) => (this.q[e.dataset.k!] = e));
  }

  attachWorld(w: World) {
    this.camera = w.camera;
    for (const p of this.popups) p.el.remove();
    this.popups = [];
    this.last = {};
    this.q.ink.classList.remove('show');
    this.q.damage.classList.remove('show');
  }

  show(v: boolean) {
    this.el.classList.toggle('hidden', !v);
  }

  private set(k: string, value: string | number, apply: (el: HTMLElement, v: string | number) => void) {
    if (this.last[k] === value) return;
    this.last[k] = value;
    apply(this.q[k], value);
  }

  update(dt: number, w: World) {
    const pl = w.player;
    const s = w.stats;
    this.set('score', s.score, (e, v) => (e.textContent = String(v)));
    this.set('hits', s.hits, (e, v) => (e.textContent = String(v)));
    const sec = w.level.secondary;
    this.set('sec', `${sec.label}: ${Math.min(s.secondary, sec.target)}/${sec.target}`, (e, v) => {
      e.textContent = String(v);
      e.classList.toggle('done', s.secondary >= sec.target);
    });
    const hpPct = Math.round((pl.hp / pl.maxHp) * 100);
    this.set('hp', hpPct, (e, v) => {
      e.style.width = `${v}%`;
      e.classList.toggle('low', (v as number) < 30);
    });
    this.set('lives', w.lives, (e, v) => (e.textContent = `SLEIGHS ×${Math.max(0, v as number)}`));
    this.set('bombs', pl.bombs, (e, v) => {
      e.innerHTML = '<span class="gift"></span>'.repeat(v as number) + ((v as number) === 0 ? '<i>no presents</i>' : '');
    });
    this.set('dust', Math.round(pl.stardust), (e, v) => (e.style.width = `${v}%`));
    const lw = w.weapons;
    const firing = lw.laserT > 0;
    this.set('laser', Math.round(lw.laserCharge * 100), (e, v) => (e.style.width = `${v}%`));
    const touch = w.input.lastDevice === 'touch';
    const laserState = firing ? 'FIRING!' : lw.laserCharge >= 1 ? (touch ? 'READY · NOSE' : 'READY · V') : 'charging';
    this.set('laserState', laserState, (e, v) => {
      e.textContent = String(v);
      this.q.laserBar.classList.toggle('ready', v !== 'charging');
    });
    this.set('gun', pl.gunLevel, (e, v) => (e.textContent = `BLASTERS: ${GUN_NAMES[v as number]}`));
    const ch = Math.round(w.weapons.charge * 20);
    this.set('charge', ch, (e, v) => {
      e.classList.toggle('show', (v as number) > 0);
      (e.firstElementChild as HTMLElement).style.width = `${(v as number) * 5}%`;
      e.classList.toggle('full', v === 20);
    });
    this.set('bossHp', Math.round(this.bossFrac * 200), (e, v) => (e.style.width = `${(v as number) / 2}%`));

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.q.banner.classList.remove('show');
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.q.toast.classList.remove('show');
    }
    this.updatePopups(dt);
    if (w.debug) this.set('fps', Math.round(1 / Math.max(dt, 1e-3)), (e, v) => (e.textContent = `${v} fps`));
  }

  banner(title: string, sub = '', warn = false) {
    const b = this.q.banner;
    (b.querySelector('.banner-title') as HTMLElement).textContent = title;
    (b.querySelector('.banner-sub') as HTMLElement).textContent = sub;
    b.classList.toggle('warn', warn);
    b.classList.remove('show');
    void b.offsetWidth; // restart animation
    b.classList.add('show');
    this.bannerTimer = 3.2;
  }

  toast(text: string) {
    const t = this.q.toast;
    t.textContent = text;
    t.classList.remove('show');
    void t.offsetWidth;
    t.classList.add('show');
    this.toastTimer = 2;
  }

  setBoss(name: string | null) {
    this.q.boss.classList.toggle('hidden', !name);
    if (name) this.q.bossName.textContent = name;
    this.bossFrac = 1;
  }

  setBossHealth(f: number) {
    this.bossFrac = f;
  }

  damageFlash() {
    const d = this.q.damage;
    d.classList.remove('show');
    void d.offsetWidth;
    d.classList.add('show');
  }

  inkSplat() {
    const ink = this.q.ink;
    ink.innerHTML = '';
    for (let i = 0; i < 5; i++) {
      const blob = document.createElement('div');
      blob.className = 'blob';
      blob.style.left = `${10 + Math.random() * 70}%`;
      blob.style.top = `${10 + Math.random() * 60}%`;
      const s = 18 + Math.random() * 22;
      blob.style.width = blob.style.height = `${s}vmin`;
      ink.appendChild(blob);
    }
    ink.classList.remove('show');
    void ink.offsetWidth;
    ink.classList.add('show');
  }

  flashLaser() {
    const b = this.q.laserBar;
    b.classList.remove('flash');
    void b.offsetWidth;
    b.classList.add('flash');
  }

  flashBombs() {
    const b = this.q.bombs;
    b.classList.remove('flash');
    void b.offsetWidth;
    b.classList.add('flash');
  }

  popup(text: string, at: THREE.Vector3, bad = false) {
    if (this.popups.length > 14) {
      this.popups[0].el.remove();
      this.popups.shift();
    }
    const el = document.createElement('div');
    el.className = 'popup' + (bad ? ' bad' : '');
    el.textContent = text;
    this.q.popups.appendChild(el);
    this.popups.push({ el, pos: at.clone(), t: 0 });
  }

  private updatePopups(dt: number) {
    if (!this.camera) return;
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.t += dt;
      if (p.t > 0.9) {
        p.el.remove();
        this.popups.splice(i, 1);
        continue;
      }
      this.v.copy(p.pos).project(this.camera);
      if (this.v.z > 1) {
        p.el.style.display = 'none';
        continue;
      }
      p.el.style.display = '';
      const x = (this.v.x * 0.5 + 0.5) * 100;
      const y = (-this.v.y * 0.5 + 0.5) * 100;
      p.el.style.transform = `translate(-50%, calc(-50% - ${p.t * 50}px))`;
      p.el.style.left = `${x}%`;
      p.el.style.top = `${y}%`;
      p.el.style.opacity = String(1 - p.t / 0.9);
    }
  }
}
