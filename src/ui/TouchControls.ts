import type { Input } from '../core/Input';

/**
 * On-screen controls for phones/tablets: a floating joystick on the left half,
 * action buttons on the right. Feeds the shared Input.
 */
export class TouchControls {
  readonly el: HTMLDivElement;
  private stickBase: HTMLDivElement;
  private stickKnob: HTMLDivElement;
  private stickId: number | null = null;
  private origin = { x: 0, y: 0 };
  private lastX = 0;
  private lastXTime = 0;
  enabled = false;

  constructor(parent: HTMLElement, private input: Input) {
    this.el = document.createElement('div');
    this.el.className = 'touch hidden';
    this.el.innerHTML = `
      <div class="touch-stick-zone"></div>
      <div class="touch-stick"><div class="touch-knob"></div></div>
      <div class="touch-buttons">
        <button class="tb tb-fire" data-b="fire">FIRE<small>hold to charge</small></button>
        <button class="tb tb-bomb" data-b="bomb">🎁</button>
        <button class="tb tb-roll" data-b="roll">ROLL</button>
        <button class="tb tb-laser" data-b="laser">NOSE</button>
        <button class="tb tb-boost" data-b="boost">BOOST</button>
        <button class="tb tb-brake" data-b="brake">BRAKE</button>
      </div>
      <button class="tb tb-pause" data-b="pause">❚❚</button>`;
    parent.appendChild(this.el);
    this.stickBase = this.el.querySelector('.touch-stick')!;
    this.stickKnob = this.el.querySelector('.touch-knob')!;
    const zone = this.el.querySelector<HTMLDivElement>('.touch-stick-zone')!;

    zone.addEventListener('pointerdown', (e) => {
      if (this.stickId !== null) return;
      e.preventDefault();
      this.stickId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      this.origin = { x: e.clientX, y: e.clientY };
      this.stickBase.style.left = `${e.clientX}px`;
      this.stickBase.style.top = `${e.clientY}px`;
      this.stickBase.classList.add('active');
      this.moveStick(e.clientX, e.clientY);
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stickId) this.moveStick(e.clientX, e.clientY);
    });
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = null;
      this.input.touchX = this.input.touchY = 0;
      this.stickKnob.style.transform = 'translate(-50%, -50%)';
      this.stickBase.classList.remove('active');
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);

    // iOS Safari ignores user-scalable=no, and touch-action alone doesn't stop it zooming when one
    // thumb holds the stick while the other taps FIRE. Cancelling the touch events does. The
    // controls run on pointer events, which still arrive. Only while the controls are up, so
    // menus can still scroll and take taps.
    const block = (e: Event) => {
      if (e.cancelable && !this.el.classList.contains('hidden')) e.preventDefault();
    };
    for (const type of ['touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange']) {
      parent.addEventListener(type, block, { passive: false });
    }

    this.el.querySelectorAll<HTMLButtonElement>('.tb').forEach((b) => {
      const kind = b.dataset.b!;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        b.classList.add('down');
        switch (kind) {
          case 'fire':
            this.input.touchFireDown();
            break;
          case 'bomb':
            this.input.touchBomb();
            break;
          case 'laser':
            this.input.touchLaser();
            break;
          case 'roll':
            this.input.touchRoll(this.input.touchX < -0.2 ? -1 : 1);
            break;
          case 'boost':
            this.input.touchBoost = true;
            break;
          case 'brake':
            this.input.touchBrake = true;
            break;
          case 'pause':
            this.input.touchPause();
            break;
        }
      });
      const up = () => {
        b.classList.remove('down');
        if (kind === 'fire') this.input.touchFireUp();
        if (kind === 'boost') this.input.touchBoost = false;
        if (kind === 'brake') this.input.touchBrake = false;
      };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
    });
  }

  private moveStick(x: number, y: number) {
    const max = 60;
    let dx = x - this.origin.x;
    let dy = y - this.origin.y;
    const len = Math.hypot(dx, dy);
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    this.stickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    const nx = dx / max;
    const ny = -dy / max;
    // flick to the edge quickly = roll
    const now = performance.now();
    if (Math.abs(nx) > 0.95 && Math.abs(this.lastX) < 0.3 && now - this.lastXTime < 140) {
      this.input.touchRoll(nx < 0 ? -1 : 1);
    }
    if (Math.abs(nx) < 0.3) this.lastXTime = now;
    this.lastX = nx;
    // small dead zone
    this.input.touchX = Math.abs(nx) < 0.08 ? 0 : nx;
    this.input.touchY = Math.abs(ny) < 0.08 ? 0 : ny;
    this.input.lastDevice = 'touch';
  }

  private lastLaser = -1;
  /** Fill the NOSE button with Rudolph's charge (0..1); glows when ready. */
  setLaser(charge: number, firing: boolean) {
    const k = firing ? 2 : Math.round(charge * 20) / 20;
    if (k === this.lastLaser) return;
    this.lastLaser = k;
    const b = this.el.querySelector<HTMLButtonElement>('.tb-laser')!;
    b.style.setProperty('--charge', `${Math.min(1, k) * 100}%`);
    b.classList.toggle('ready', k >= 1);
  }

  show(v: boolean) {
    this.el.classList.toggle('hidden', !v || !this.enabled);
    if (!v) {
      this.input.touchX = this.input.touchY = 0;
      this.input.touchFireUp();
      this.input.touchBoost = this.input.touchBrake = false;
    }
  }
}
