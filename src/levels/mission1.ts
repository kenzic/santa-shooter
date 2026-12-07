import type { LevelDef, LevelEvent, Speaker } from './LevelDef';
import { commonSpawners } from '../entities/enemies/common';
import { northPoleEnemies } from '../entities/enemies/northpole';
import { northPoleObstacles } from '../entities/obstacles/northpole';
import { buildNorthPoleEnv } from '../env/northpole';
import { NutcrackerColossus } from '../bosses/nutcracker';

function timeline(): LevelEvent[] {
  const ev: LevelEvent[] = [];
  const S = (at: number, kind: string, x?: number, y?: number, extra: Partial<Extract<LevelEvent, { type: 'spawn' }>> = {}) =>
    ev.push({ at, type: 'spawn', kind, x, y, ...extra });
  const R = (at: number, who: Speaker, text: string, dur?: number) => ev.push({ at, type: 'radio', who, text, dur });

  ev.push({ at: 0, type: 'section', name: 'village' });
  R(30, 'mrs', 'Nicholas! Krampus has seized the workshop and turned the toys against us! Get the sleigh out of the North Pole!', 4.5);
  R(300, 'santa', 'Ho ho — hold on, team! Dasher, take us up!');

  // ---- Workshop village ----
  S(340, 'imps', 0, 2, { n: 5 });
  R(560, 'tinsel', 'Tap FIRE for peppermint bolts. Hold it to charge a Star Topper — it homes in!', 4);
  S(640, 'biplanes', 0, 4, { n: 5 });
  S(860, 'snowman', -10);
  S(890, 'snowman', 12);
  R(780, 'tinsel', "Rudolph's nose is wired up! Press R (or NOSE) for three seconds of nose laser — then he needs to recharge.", 4.5);
  R(930, 'tinsel', 'Presents are bombs! Throw one and watch the landing ring — green means a hit.', 4);
  S(1000, 'cage', 0);
  R(1080, 'dasher', 'An elf cage down there! Drop a present right on it!');
  S(1150, 'candyTower', -8);
  S(1200, 'candyTower', 10);
  S(1260, 'imps', 6, 4, { n: 6 });
  S(1350, 'cocoa', 0, 0);
  S(1380, 'sack', 6, 2);
  S(1450, 'catapult', -14);
  S(1500, 'snowman', 8);
  S(1600, 'biplanesFlyby', 0, 6, { n: 4 });
  S(1750, 'cage', 10);
  S(1770, 'snowman', -6);
  S(1900, 'crane', -1);
  S(2000, 'imps', -4, 0, { n: 5 });
  S(2100, 'crane', 1);
  S(2160, 'bell', 0, 2);

  // ---- Ice canyon ----
  ev.push({ at: 2250, type: 'section', name: 'canyon' });
  R(2260, 'mrs', 'Into the Ice Canyon! Icicles hang from every ledge, dear — keep your eyes up.', 3.6);
  S(2300, 'catapult', 12);
  S(2360, 'bats', 0, 0, { n: 6 });
  S(2450, 'pillars', 0, 0, { n: 3 });
  S(2600, 'icicles', 0, 0, { n: 4 });
  S(2700, 'sentry', -14);
  S(2750, 'sentry', 14);
  S(2850, 'bats', 0, 4, { n: 5 });
  S(2950, 'cage', -8);
  S(3050, 'arch', 0);
  S(3150, 'crystal', -6, 4, { p: { drop: 'sack' } });
  S(3170, 'crystal', 8, -4);
  R(3250, 'dasher', 'Blizzard winds ahead — hold steady!');
  S(3300, 'gust', 1, 0, { ahead: 80, p: { len: 380 } });
  S(3350, 'imps', 0, 4, { n: 5 });
  S(3500, 'icicles', -4, 0, { n: 4 });
  S(3650, 'pillars', 2, 0, { n: 4 });
  S(3800, 'sack', 0, 0);
  S(3900, 'biplanesHover', 0, 3, { n: 3 });
  R(4120, 'tinsel', "Halfway through the canyon! The sleigh's holding together — mostly.");
  S(4200, 'arch', 0);
  S(4260, 'snowman', -12);
  S(4400, 'cage', 6);
  S(4420, 'catapult', -12);
  S(4550, 'gust', -1, 0, { ahead: 80, p: { len: 320 } });
  S(4600, 'bats', 0, 0, { n: 8 });
  S(4750, 'icicles', 2, 0, { n: 5 });
  S(4900, 'sentry', 12);
  S(4950, 'sentry', -12);
  S(5050, 'rings', 0, 2, { n: 5 });
  S(5150, 'sack', 0, 4);
  S(5250, 'arch', 0);
  S(5320, 'pillars', -2, 0, { n: 2 });
  S(5450, 'crystal', 0, 2, { p: { drop: 'bell' } });

  // ---- Glacier field ----
  ev.push({ at: 5600, type: 'section', name: 'glacier' });
  R(5610, 'mrs', "You're out of the canyon! The glacier gate is just ahead — and so is the rest of Krampus's toy army.", 4.2);
  S(5700, 'crows', 0, 6, { n: 7 });
  S(5900, 'biplanes', -6, 4, { n: 5 });
  S(6000, 'biplanes', 6, 0, { n: 5 });
  S(6100, 'catapult', -10);
  S(6120, 'snowman', 12);
  S(6150, 'snowman', -16);
  S(6300, 'imps', 0, 2, { n: 6 });
  S(6400, 'cage', 0);
  S(6420, 'candyTower', -12);
  S(6440, 'candyTower', 12);
  S(6600, 'bell', 0, 0);
  S(6250, 'sack', -6, 0);
  S(6700, 'crows', 4, 2, { n: 7 });
  S(6850, 'biplanesFlyby', 0, 4, { n: 4 });
  S(7000, 'sentry', -14);
  S(7050, 'sentry', 14);
  S(7060, 'impsHover', 0, 3, { n: 4 });
  S(7300, 'crows', -4, 6, { n: 9 });
  S(7500, 'cocoa', -4, 0);
  S(7550, 'sack', 4, 0);
  R(7650, 'tinsel', "Wait... the ground's shaking. Something HUGE is marching out of the gate!", 3.6);
  S(7800, 'snowman', -10);
  S(7820, 'snowman', 10);
  return ev;
}

export const mission1: LevelDef = {
  id: 1,
  title: 'Escape the North Pole',
  subtitle: 'The workshop has fallen',
  place: 'North Pole',
  railPoints: [
    [0, 24, 0],
    [0, 24, -800],
    [110, 24, -1800],
    [40, 24, -2800],
    [-90, 24, -3800],
    [-60, 24, -4800],
    [70, 24, -5800],
    [60, 24, -6800],
    [-30, 24, -7800],
    [0, 24, -8800],
    [0, 24, -9800],
    [0, 24, -20000],
  ],
  railSpeed: 55,
  bossAt: 8200,
  checkpoints: [4050],
  music: 'm1',
  bossMusic: 'boss1',
  briefing: [
    'Krampus slipped into the North Pole tonight and turned the workshop toys against us.',
    'Fly out through the village and the Ice Canyon, then break past the glacier gate.',
    "His goons have caged some of our elves. Drop presents on the cages to set them free!",
  ],
  primary: 'Escape the North Pole and defeat whatever guards the glacier gate.',
  secondary: { label: 'Elves freed', tag: 'cage', target: 5 },
  medals: { silver: 14000, gold: 22000 },
  fog: { color: 0x22335a, near: 140, far: 700 },
  background: 0x22335a,
  buildEnv: buildNorthPoleEnv,
  buildTimeline: timeline,
  spawners: { ...commonSpawners, ...northPoleEnemies, ...northPoleObstacles },
  createBoss: (w) => new NutcrackerColossus(w),
  outro: [
    { who: 'santa', text: "Ho ho HO! That's one nutcracker that's been cracked!" },
    { who: 'mrs', text: "You're clear of the North Pole, dear. Next stop: the open Atlantic." },
  ],
};
