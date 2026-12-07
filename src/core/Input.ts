/**
 * Unifies keyboard and touch into one action state.
 * "Held" values persist; "pressed" edges are cleared by endFrame() after each update.
 */
export class Input {
  steerX = 0;
  steerY = 0;
  fire = false;
  boost = false;
  brake = false;

  firePressed = false;
  fireReleased = false;
  bombPressed = false;
  laserPressed = false;
  rollLeft = false;
  rollRight = false;
  pausePressed = false;

  // menu edges
  confirm = false;
  back = false;
  navX = 0;
  navY = 0;

  invertY = false;
  /** Last input device used, so the UI can show matching prompts. */
  lastDevice: 'keyboard' | 'touch' = 'keyboard';

  private keys = new Set<string>();
  private lastTap: Record<string, number> = {};
  // touch-fed state
  touchX = 0;
  touchY = 0;
  touchFire = false;
  touchBoost = false;
  touchBrake = false;

  constructor(target: Window = window) {
    target.addEventListener('keydown', (e) => this.onKey(e, true));
    target.addEventListener('keyup', (e) => this.onKey(e, false));
    target.addEventListener('blur', () => {
      this.keys.clear();
      this.touchFire = this.touchBoost = this.touchBrake = false;
      this.touchX = this.touchY = 0;
    });
    try {
      this.invertY = localStorage.getItem('sleigh-invert-y') === '1';
    } catch {
      /* ignore */
    }
  }

  setInvertY(v: boolean) {
    this.invertY = v;
    try {
      localStorage.setItem('sleigh-invert-y', v ? '1' : '0');
    } catch {
      /* ignore */
    }
  }

  private onKey(e: KeyboardEvent, down: boolean) {
    const k = e.code;
    const gameKeys = [
      'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Tab',
    ];
    if (gameKeys.includes(k)) e.preventDefault();
    this.lastDevice = 'keyboard';
    if (down) {
      if (this.keys.has(k)) return; // ignore auto-repeat
      const wasFiring = this.fireHeld();
      this.keys.add(k);
      const now = performance.now();
      switch (k) {
        case 'Space':
        case 'KeyJ':
          // fire edges follow the combined fire state, so a second fire key (or touch) isn't a new press
          if (!wasFiring) this.firePressed = true;
          break;
        case 'KeyK':
        case 'KeyB':
          this.bombPressed = true;
          break;
        case 'KeyR':
          this.laserPressed = true;
          break;
        case 'KeyQ':
          this.rollLeft = true;
          break;
        case 'KeyE':
          this.rollRight = true;
          break;
        case 'Escape':
        case 'KeyP':
          this.pausePressed = true;
          break;
      }
      if (k === 'Enter' || k === 'Space' || k === 'NumpadEnter') this.confirm = true;
      if (k === 'Escape' || k === 'Backspace') this.back = true;
      if (k === 'ArrowLeft' || k === 'KeyA') {
        this.navX = -1;
        if (now - (this.lastTap.left ?? 0) < 260) this.rollLeft = true;
        this.lastTap.left = now;
      }
      if (k === 'ArrowRight' || k === 'KeyD') {
        this.navX = 1;
        if (now - (this.lastTap.right ?? 0) < 260) this.rollRight = true;
        this.lastTap.right = now;
      }
      if (k === 'ArrowUp' || k === 'KeyW') this.navY = -1;
      if (k === 'ArrowDown' || k === 'KeyS') this.navY = 1;
    } else {
      this.keys.delete(k);
      if ((k === 'Space' || k === 'KeyJ') && !this.fireHeld()) this.fireReleased = true;
    }
  }

  /** Call once per frame before the game update. */
  poll() {
    const kx = (this.has('ArrowRight', 'KeyD') ? 1 : 0) - (this.has('ArrowLeft', 'KeyA') ? 1 : 0);
    let ky = (this.has('ArrowUp', 'KeyW') ? 1 : 0) - (this.has('ArrowDown', 'KeyS') ? 1 : 0);
    if (this.invertY) ky = -ky;
    const ty = this.invertY ? -this.touchY : this.touchY;
    this.steerX = Math.max(-1, Math.min(1, kx + this.touchX));
    this.steerY = Math.max(-1, Math.min(1, ky + ty));
    this.fire = this.fireHeld();
    this.boost = this.has('ShiftLeft', 'ShiftRight') || this.touchBoost;
    this.brake = this.has('KeyC', 'KeyX') || this.touchBrake;
  }

  endFrame() {
    this.firePressed = this.fireReleased = this.bombPressed = this.laserPressed = false;
    this.rollLeft = this.rollRight = this.pausePressed = false;
    this.confirm = this.back = false;
    this.navX = this.navY = 0;
  }

  /** Is any fire input (either key or the touch button) held? */
  private fireHeld() {
    return this.has('Space', 'KeyJ') || this.touchFire;
  }

  private has(...codes: string[]) {
    for (const c of codes) if (this.keys.has(c)) return true;
    return false;
  }

  // ---- touch feed ----
  touchFireDown() {
    this.lastDevice = 'touch';
    if (!this.fireHeld()) this.firePressed = true;
    this.touchFire = true;
  }
  touchFireUp() {
    if (!this.touchFire) return;
    this.touchFire = false;
    if (!this.fireHeld()) this.fireReleased = true;
  }
  touchBomb() {
    this.lastDevice = 'touch';
    this.bombPressed = true;
  }
  touchLaser() {
    this.lastDevice = 'touch';
    this.laserPressed = true;
  }
  touchRoll(dir: -1 | 1) {
    this.lastDevice = 'touch';
    if (dir < 0) this.rollLeft = true;
    else this.rollRight = true;
  }
  touchPause() {
    this.pausePressed = true;
  }
}
