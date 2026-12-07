import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Input } from './Input';
import { World, type MissionResult, type Quality } from './World';
import { AudioBus, Sfx } from '../audio/Sfx';
import { Music } from '../audio/Music';
import { HUD } from '../ui/HUD';
import { Radio } from '../ui/Radio';
import { Menus } from '../ui/Menus';
import { TouchControls } from '../ui/TouchControls';
import { TitleScene } from '../ui/TitleScene';
import * as screens from '../ui/screens';
import { LEVELS } from '../levels';
import { applyResult, loadSave, writeSave, type SaveData } from './save';
import { Bot } from './Bot';

type State = 'title' | 'map' | 'briefing' | 'playing' | 'paused' | 'debrief' | 'gameover' | 'ending';

/** Top-level state machine: menus, mission lifecycle, rendering. */
export class Game {
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private input: Input;
  private bus = new AudioBus();
  private sfx: Sfx;
  private music: Music;
  private hud: HUD;
  private radio: Radio;
  private menus: Menus;
  private touch: TouchControls;
  private title: TitleScene;
  private world: World | null = null;
  private state: State = 'title';
  private save: SaveData;
  private selected = 1;
  private quality: Quality;
  private params = new URLSearchParams(location.search);
  private last = 0;
  private isTouch: boolean;
  private rotateHint: HTMLDivElement;
  private bot: Bot | null = null;

  constructor(root: HTMLElement) {
    const coarse = matchMedia('(pointer: coarse)').matches;
    this.isTouch = coarse || 'ontouchstart' in window;
    const mobile = coarse || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    this.quality = { mobile, bloom: !mobile && !this.params.has('nobloom') };

    this.renderer = new THREE.WebGLRenderer({ antialias: !mobile, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    root.appendChild(this.renderer.domElement);

    this.input = new Input();
    this.sfx = new Sfx(this.bus);
    this.music = new Music(this.bus);
    this.hud = new HUD(root);
    this.radio = new Radio(root, this.sfx);
    this.touch = new TouchControls(root, this.input);
    this.touch.enabled = this.isTouch;
    this.menus = new Menus(root, this.sfx);
    this.title = new TitleScene(mobile);
    this.save = loadSave();
    this.selected = Math.min(this.save.unlocked, 3);

    this.rotateHint = document.createElement('div');
    this.rotateHint.className = 'rotate-hint';
    this.rotateHint.innerHTML = '<div>🛷<br>Turn your device sideways to fly!</div>';
    root.appendChild(this.rotateHint);

    if (this.quality.bloom) {
      this.composer = new EffectComposer(this.renderer);
      this.renderPass = new RenderPass(this.title.scene, this.title.camera);
      this.composer.addPass(this.renderPass);
      this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.65, 0.45, 0.82));
      this.composer.addPass(new OutputPass());
    }

    const unlock = () => {
      this.bus.unlock();
      this.music.resumeIfPending();
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('pointerdown', () => {
      if (this.isTouch === false && this.input.lastDevice === 'touch') this.isTouch = true;
    });
    // losing focus (another tab, another app, clicking outside) pauses play and silences all audio;
    // regaining focus brings the sound back but leaves the game paused until the player resumes
    const focusLost = () => {
      this.bus.setFocusSuspended(true);
      if (this.state === 'playing' && !this.bot) this.pause();
    };
    const focusBack = () => {
      if (!document.hidden) this.bus.setFocusSuspended(false);
    };
    window.addEventListener('blur', focusLost);
    window.addEventListener('focus', focusBack);
    document.addEventListener('visibilitychange', () => (document.hidden ? focusLost() : focusBack()));
    if (this.params.has('mute')) this.bus.muted = true;
    if (this.params.has('bot')) this.bot = new Bot();
    // test hook for automated checks (only with debug flags)
    if (this.params.has('bot') || this.params.has('debug') || this.params.has('probe')) (window as unknown as { __game: unknown }).__game = this;
    this.resize();

    // debug URL flags: anything that isn't a real mission number falls back to the title screen
    const lvl = Number(this.params.get('level'));
    if (Number.isInteger(lvl) && lvl >= 1 && lvl <= LEVELS.length) {
      const d = Number(this.params.get('d') ?? 0);
      this.startMission(lvl, this.params.has('boss') ? LEVELS[lvl - 1].bossAt - 260 : Number.isFinite(d) && d > 0 ? d : 0);
    } else {
      this.showTitle();
    }
  }

  start() {
    const loop = (t: number) => {
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0, (t - (this.last || t)) / 1000));
      this.last = t;
      this.frame(dt);
    };
    requestAnimationFrame(loop);
  }

  private frame(dt: number) {
    this.input.poll();
    const w = this.world;
    switch (this.state) {
      case 'playing':
        if (this.input.pausePressed) this.pause();
        else if (w) {
          this.bot?.drive(w, this.input, dt);
          w.update(dt);
          this.touch.setLaser(w.weapons.laserCharge, w.weapons.laserT > 0);
        }
        break;
      case 'debrief':
      case 'ending':
        w?.update(dt);
        this.menus.update(this.input);
        break;
      case 'paused':
      case 'gameover':
        this.menus.update(this.input);
        break;
      default:
        this.title.update(dt);
        this.menus.update(this.input);
    }
    this.rotateHint.classList.toggle('armed', this.state === 'playing' && this.isTouch);
    this.render();
    this.input.endFrame();
  }

  private render() {
    const useWorld = this.world && this.state !== 'title' && this.state !== 'map' && this.state !== 'briefing';
    const scene = useWorld ? this.world!.scene : this.title.scene;
    const camera = useWorld ? this.world!.camera : this.title.camera;
    if (this.composer && this.renderPass) {
      this.renderPass.scene = scene;
      this.renderPass.camera = camera;
      this.composer.render();
    } else {
      this.renderer.render(scene, camera);
    }
  }

  private resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.title.resize(w, h);
    this.world?.resize(w, h);
  }

  // ------------------------------------------------------------------ screens

  private showTitle() {
    this.endWorld();
    this.state = 'title';
    this.music.play('title');
    this.menus.show({
      id: 'title',
      className: 'clear',
      html: screens.titleHtml(this.isTouch),
      anyKey: true,
      buttons: [{ label: 'START', action: () => this.showMap() }],
    });
  }

  private showMap() {
    this.endWorld();
    this.state = 'map';
    this.music.play('map');
    const render = () =>
      this.menus.show({
        id: 'map',
        html: screens.mapHtml(LEVELS, this.save, this.selected),
        buttons: [
          { label: `FLY MISSION ${this.selected}`, action: () => this.showBriefing(), disabled: this.selected > this.save.unlocked },
          { label: 'TITLE', action: () => this.showTitle() },
        ],
        onNavX: (dir) => {
          this.selected = Math.max(1, Math.min(LEVELS.length, this.selected + dir));
          render();
        },
        onBack: () => this.showTitle(),
        mount: (el) => {
          el.querySelectorAll<SVGGElement>('.map-pin').forEach((pin) =>
            pin.addEventListener('click', () => {
              this.selected = Number(pin.dataset.id);
              this.sfx.play('menu');
              render();
            }),
          );
        },
      });
    render();
  }

  private showBriefing() {
    const l = LEVELS[this.selected - 1];
    this.state = 'briefing';
    this.menus.show({
      id: 'briefing',
      html: screens.briefingHtml(l, this.isTouch),
      buttons: [
        { label: 'LAUNCH!', action: () => this.startMission(l.id) },
        { label: 'BACK', action: () => this.showMap() },
      ],
      onBack: () => this.showMap(),
    });
  }

  private startMission(id: number, startD = 0) {
    this.endWorld();
    this.selected = id;
    this.menus.hide();
    this.radio.clear();
    const w = new World({
      level: LEVELS[id - 1],
      input: this.input,
      sfx: this.sfx,
      music: this.music,
      hud: this.hud,
      radio: this.radio,
      quality: this.quality,
      startD,
      god: this.params.has('god'),
      debug: this.params.has('debug'),
    });
    w.onFinish = (r) => this.onFinish(r);
    w.onGameOver = () => this.onGameOver();
    this.world = w;
    this.resize();
    this.state = 'playing';
    this.hud.show(true);
    this.touch.show(true);
  }

  private endWorld() {
    if (this.world) {
      this.world.dispose();
      this.world = null;
    }
    this.hud.show(false);
    this.touch.show(false);
    this.radio.clear();
    this.radio.el.style.visibility = '';
  }

  private pause() {
    if (!this.world) return;
    this.state = 'paused';
    this.touch.show(false);
    this.radio.el.style.visibility = 'hidden';
    const render = () =>
      this.menus.show({
        id: 'pause',
        html: screens.pauseHtml(this.isTouch || this.input.lastDevice === 'touch'),
        buttons: [
          { label: 'RESUME', action: () => this.resume() },
          {
            label: `INVERT Y: ${this.input.invertY ? 'ON' : 'OFF'}`,
            action: () => {
              this.input.setInvertY(!this.input.invertY);
              render();
            },
          },
          {
            label: `SOUND: ${this.bus.muted ? 'OFF' : 'ON'}`,
            action: () => {
              this.bus.unlock();
              this.bus.setMuted(!this.bus.muted);
              render();
            },
          },
          { label: 'RESTART', action: () => this.startMission(this.selected) },
          { label: 'QUIT TO MAP', action: () => this.showMap() },
        ],
        onBack: () => this.resume(),
      });
    render();
  }

  private resume() {
    this.radio.el.style.visibility = '';
    this.menus.hide();
    this.state = 'playing';
    this.touch.show(true);
  }

  private onFinish(r: MissionResult) {
    if (this.bot) console.log(`[bot] MISSION COMPLETE ${JSON.stringify(r)}`);
    const prevBest = this.save.best[r.levelId]?.score ?? 0;
    this.save = applyResult(this.save, r.levelId, r.score, r.medal, LEVELS.length);
    writeSave(this.save);
    this.state = 'debrief';
    this.touch.show(false);
    if (this.world) this.world.controlsEnabled = false;
    const l = LEVELS[r.levelId - 1];
    const last = r.levelId >= LEVELS.length;
    this.menus.show({
      id: 'debrief',
      html: screens.debriefHtml(l, r, r.score > prevBest),
      buttons: [
        last
          ? { label: 'EPILOGUE', action: () => this.showEnding() }
          : {
              label: 'NEXT MISSION',
              action: () => {
                this.selected = r.levelId + 1;
                this.showBriefing();
              },
            },
        { label: 'RETRY', action: () => this.startMission(r.levelId) },
        { label: 'MISSION MAP', action: () => this.showMap() },
      ],
    });
  }

  private onGameOver() {
    if (this.bot) console.log('[bot] GAME OVER');
    this.state = 'gameover';
    this.touch.show(false);
    this.music.play('gameover');
    this.menus.show({
      id: 'gameover',
      html: screens.gameOverHtml(),
      buttons: [
        {
          label: 'CONTINUE',
          action: () => {
            this.menus.hide();
            this.world?.continueGame();
            this.state = 'playing';
            this.touch.show(true);
          },
        },
        { label: 'RETRY MISSION', action: () => this.startMission(this.selected) },
        { label: 'MISSION MAP', action: () => this.showMap() },
      ],
    });
  }

  private showEnding() {
    this.state = 'ending';
    this.music.play('ending');
    const total = Object.values(this.save.best).reduce((a, b) => a + b.score, 0);
    this.menus.show({
      id: 'ending',
      html: screens.endingHtml(total),
      buttons: [{ label: 'BACK TO TITLE', action: () => this.showTitle() }],
    });
  }
}
