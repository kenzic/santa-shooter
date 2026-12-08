import type { Input } from '../core/Input';
import type { Sfx } from '../audio/Sfx';

export interface MenuButton {
  label: string;
  action: () => void;
  disabled?: boolean;
}

export interface Screen {
  id: string;
  html: string;
  buttons: MenuButton[];
  className?: string;
  /** Left/right handler (e.g. mission select on the map). */
  onNavX?: (dir: number) => void;
  onBack?: () => void;
  /** Any key / tap anywhere activates the first button (title screen). */
  anyKey?: boolean;
  /** Called after the DOM is built so the screen can wire extra listeners. */
  mount?: (root: HTMLElement) => void;
}

/** Overlay screens with keyboard (arrows + Enter/Esc) and touch/click navigation. */
export class Menus {
  readonly el: HTMLDivElement;
  private screen: Screen | null = null;
  private focus = 0;
  private buttons: HTMLButtonElement[] = [];
  private shownAt = 0;

  constructor(parent: HTMLElement, private sfx: Sfx) {
    this.el = document.createElement('div');
    this.el.className = 'menu hidden';
    parent.appendChild(this.el);
  }

  get current() {
    return this.screen?.id ?? null;
  }

  show(s: Screen) {
    this.screen = s;
    this.shownAt = performance.now();
    this.el.className = `menu ${s.className ?? ''}`;
    this.el.innerHTML = `<div class="menu-inner">${s.html}<div class="menu-buttons"></div></div>`;
    const bar = this.el.querySelector('.menu-buttons')!;
    this.buttons = s.buttons.map((b, i) => {
      const el = document.createElement('button');
      el.className = 'mbtn';
      el.textContent = b.label;
      el.disabled = !!b.disabled;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (b.disabled) return;
        this.focus = i;
        this.activate();
      });
      el.addEventListener('pointerenter', () => {
        if (!b.disabled) this.setFocus(i);
      });
      bar.appendChild(el);
      return el;
    });
    if (s.anyKey) {
      const onDown = (e: PointerEvent) => {
        // links on the screen (the title's credits) open without starting the game
        if ((e.target as Element | null)?.closest('a')) return;
        this.el.removeEventListener('pointerdown', onDown);
        if (this.screen === s) {
          this.focus = 0;
          this.activate();
        }
      };
      this.el.addEventListener('pointerdown', onDown);
    }
    this.focus = Math.max(0, s.buttons.findIndex((b) => !b.disabled));
    this.setFocus(this.focus);
    s.mount?.(this.el);
  }

  hide() {
    this.screen = null;
    this.el.className = 'menu hidden';
    this.el.innerHTML = '';
  }

  private setFocus(i: number) {
    this.focus = i;
    this.buttons.forEach((b, j) => b.classList.toggle('focus', j === i));
  }

  private activate() {
    const s = this.screen;
    if (!s) return;
    const b = s.buttons[this.focus];
    if (!b || b.disabled) return;
    this.sfx.play('select');
    b.action();
  }

  update(input: Input) {
    const s = this.screen;
    if (!s) return;
    // ignore the keypress that opened this screen
    if (performance.now() - this.shownAt < 150) return;
    if (s.anyKey && (input.confirm || input.firePressed)) {
      this.focus = 0;
      this.activate();
      return;
    }
    if (input.navY !== 0 && this.buttons.length > 1) {
      let i = this.focus;
      for (let k = 0; k < this.buttons.length; k++) {
        i = (i + input.navY + this.buttons.length) % this.buttons.length;
        if (!s.buttons[i].disabled) break;
      }
      this.setFocus(i);
      this.sfx.play('menu');
    }
    if (input.navX !== 0) {
      if (s.onNavX) {
        s.onNavX(input.navX);
        this.sfx.play('menu');
      } else if (this.buttons.length > 1) {
        let i = this.focus;
        for (let k = 0; k < this.buttons.length; k++) {
          i = (i + input.navX + this.buttons.length) % this.buttons.length;
          if (!s.buttons[i].disabled) break;
        }
        this.setFocus(i);
        this.sfx.play('menu');
      }
    }
    if (input.confirm) this.activate();
    else if (input.back && s.onBack) {
      this.sfx.play('menu');
      s.onBack();
    }
  }
}
