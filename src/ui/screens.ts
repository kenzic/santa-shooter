import type { LevelDef } from '../levels/LevelDef';
import type { MissionResult } from '../core/World';
import type { SaveData, Medal } from '../core/save';
import { CAST } from './Radio';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export const MEDAL_ICON: Record<Medal, string> = { none: '', bronze: '★', silver: '★', gold: '★' };

export function titleHtml(touch: boolean) {
  return `
    <h1>SLEIGH<br><span>SQUADRON</span></h1>
    <div class="tagline">NIGHT BEFORE KRAMPUS</div>
    <div class="blink">${touch ? 'TAP TO START' : 'PRESS ENTER TO START'}</div>
    <div class="about">
      Created by <a href="https://card.christophermckenzie.com" target="_blank" rel="noopener">Chris McKenzie</a>
      · <a href="https://github.com/kenzic/santa-shooter" target="_blank" rel="noopener">Source on GitHub</a>
    </div>`;
}

const PINS = [
  { x: 360, y: 70 },
  { x: 470, y: 230 },
  { x: 205, y: 360 },
];

export function mapHtml(levels: LevelDef[], save: SaveData, selected: number) {
  const pins = levels
    .map((l, i) => {
      const p = PINS[i];
      const locked = l.id > save.unlocked;
      const best = save.best[l.id];
      const medal = best ? `<text x="${p.x}" y="${p.y + 6}" text-anchor="middle" font-size="18" fill="${medalColor(best.medal)}">★</text>` : '';
      return `
      <g class="map-pin ${locked ? 'locked' : ''} ${l.id === selected ? 'sel' : ''}" data-id="${l.id}">
        <circle class="pin-ring" cx="${p.x}" cy="${p.y}" r="22" fill="${locked ? '#3a4560' : '#c8102e'}" stroke="#fff" stroke-width="3"/>
        ${medal || `<text x="${p.x}" y="${p.y + 7}" text-anchor="middle" font-size="20" font-weight="900" fill="#fff">${locked ? '🔒' : l.id}</text>`}
        <text x="${p.x}" y="${p.y + 44}" text-anchor="middle" font-size="16" font-weight="800" fill="#fff" stroke="#0b1026" stroke-width="4" paint-order="stroke">${esc(l.place)}</text>
      </g>`;
    })
    .join('');
  const sel = levels[selected - 1];
  const best = save.best[selected];
  return `
    <h2>MISSION MAP</h2>
    <div class="map-wrap">
      <svg viewBox="0 0 640 440" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#16305e"/><stop offset="1" stop-color="#0b1a3a"/>
          </linearGradient>
          <pattern id="waves" width="40" height="16" patternUnits="userSpaceOnUse">
            <path d="M0 8 Q10 2 20 8 T40 8" fill="none" stroke="#2b4c86" stroke-width="2"/>
          </pattern>
        </defs>
        <rect width="640" height="440" fill="url(#sea)"/>
        <rect width="640" height="440" fill="url(#waves)" opacity="0.5"/>
        <path d="M0 0 H640 V70 Q560 120 470 90 Q400 130 330 100 Q250 140 170 95 Q90 120 0 80 Z" fill="#eaf4ff"/>
        <path d="M0 0 H640 V40 Q520 70 420 50 Q330 80 230 55 Q120 70 0 45 Z" fill="#ffffff"/>
        <path d="M520 130 Q590 110 640 150 V260 Q600 240 560 250 Q520 200 520 130 Z" fill="#dfeaf2" opacity="0.8"/>
        <path d="M0 250 Q60 230 120 270 Q160 300 190 300 Q240 320 250 360 Q260 400 300 440 H0 Z" fill="#2d5a3a"/>
        <path d="M0 250 Q60 230 120 270 Q160 300 190 300 Q240 320 250 360 Q260 400 300 440" fill="none" stroke="#e8f0d8" stroke-width="3"/>
        <text x="40" y="420" font-size="15" fill="#cfe8c0" font-weight="800">EAST COAST, USA</text>
        <text x="455" y="330" font-size="15" fill="#7fa4e0" font-weight="800" letter-spacing="3">ATLANTIC</text>
        <text x="40" y="30" font-size="14" fill="#7a8fb8" font-weight="800" letter-spacing="3">ARCTIC</text>
        <path d="M${PINS[0].x} ${PINS[0].y} Q520 120 ${PINS[1].x} ${PINS[1].y} Q400 330 ${PINS[2].x} ${PINS[2].y}"
          fill="none" stroke="#ffd34d" stroke-width="4" stroke-dasharray="4 12" stroke-linecap="round"/>
        ${pins}
      </svg>
    </div>
    <div class="map-info">MISSION ${sel.id}: <b>${esc(sel.title)}</b>
      ${best ? `<span class="medal-inline" style="color:${medalColor(best.medal)}">★ ${best.score.toLocaleString()}</span>` : ''}
    </div>`;
}

function medalColor(m: Medal) {
  return m === 'gold' ? '#ffd34d' : m === 'silver' ? '#e6ecf5' : m === 'bronze' ? '#d08a45' : '#888';
}

/** Keyboard or touch controls legend, shared by the briefing and pause screens. */
export function controlsHtml(touch: boolean) {
  return touch
    ? `<div class="controls-grid">
        <b>Left thumb</b><span>Steer (flick sideways to roll)</span>
        <b>FIRE</b><span>Tap to shoot · hold to charge a homing Star Topper</span>
        <b>🎁</b><span>Throw a present-bomb · tap again to detonate early</span>
        <b>NOSE</b><span>Rudolph's nose laser: 3 seconds of heavy damage, then it recharges</span>
        <b>ROLL</b><span>Barrel roll: deflects shots, shakes off drones</span>
        <b>BOOST / BRAKE</b><span>Uses stardust</span>
        <b>❚❚</b><span>Pause</span></div>`
    : `<div class="controls-grid">
        <b>WASD / Arrows</b><span>Steer</span>
        <b>Space / J</b><span>Tap to shoot · hold to charge a homing Star Topper</span>
        <b>K / B</b><span>Throw a present-bomb · press again to detonate early</span>
        <b>V</b><span>Rudolph's nose laser: 3 seconds of heavy damage, then it recharges</span>
        <b>Q / E · double-tap</b><span>Reindeer roll: deflects shots, shakes off drones</span>
        <b>Shift / C</b><span>Boost / brake (uses stardust)</span>
        <b>Esc / P</b><span>Pause / resume</span></div>`;
}

export function briefingHtml(l: LevelDef, touch: boolean) {
  const c = CAST.mrs;
  return `
    <h2>MISSION ${l.id}: ${esc(l.title.toUpperCase())}</h2>
    <div class="panel">
      <div class="brief">
        <div class="radio-face">${c.face}</div>
        <div>
          <div class="radio-who" style="color:${c.color}">${c.name} — Mission Control</div>
          ${l.briefing.map((p) => `<p>${esc(p)}</p>`).join('')}
        </div>
      </div>
      <div class="objectives">
        <div><b>PRIMARY</b>${esc(l.primary)}</div>
        <div><b>SECONDARY</b>${esc(l.secondary.label)}: ${l.secondary.target}</div>
      </div>
    </div>
    <div class="panel">${controlsHtml(touch)}</div>`;
}

export function debriefHtml(l: LevelDef, r: MissionResult, newBest: boolean) {
  return `
    <h2>MISSION ${l.id} COMPLETE</h2>
    <div class="medal ${r.medal}">${MEDAL_ICON[r.medal]}</div>
    <div class="medal-label">${r.medal} star${newBest ? ' · new best!' : ''}</div>
    <div class="panel stats">
      <span>Score</span><span>${r.score.toLocaleString()}</span>
      <span>Hits</span><span>${r.hits}</span>
      <span>Accuracy</span><span>${Math.round(r.accuracy * 100)}%</span>
      <span>${esc(r.secondaryLabel)}</span><span>${r.secondary}/${r.secondaryTarget} ${r.secondaryDone ? '✔' : ''}</span>
      ${r.nice ? `<span>Nice points</span><span>${r.nice.toLocaleString()}</span>` : ''}
    </div>
    <div style="opacity:.75;font-size:14px">Gold star: finish the secondary objective and score ${l.medals.gold.toLocaleString()}+</div>`;
}

export function pauseHtml(touch: boolean) {
  return `
    <h2>PAUSED</h2>
    <div class="panel">
      <div class="panel-title">CONTROLS</div>
      ${controlsHtml(touch)}
      <div class="panel-tip">Presents: follow the dotted arc. A green ring means it will hit.</div>
    </div>`;
}

export function gameOverHtml() {
  return `
    <h2>THE SLEIGH IS DOWN</h2>
    <p class="tagline">Christmas isn't cancelled yet. Try again from the last checkpoint?</p>`;
}

export function endingHtml(totalScore: number) {
  return `
    <h1>MERRY<br><span>CHRISTMAS!</span></h1>
    <div class="panel">
      <p>Krampus is beaten, the toys are themselves again, and the sun is coming up over the East Coast.</p>
      <p>Every chimney got its presents. The elves are already planning next year's sleigh upgrades.</p>
      <p style="color:#ffd34d">Total score across missions: <b>${totalScore.toLocaleString()}</b></p>
    </div>
    <div class="tagline">THANKS FOR FLYING, SANTA</div>`;
}
