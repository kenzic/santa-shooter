import type { LevelDef, LevelEvent, Speaker } from './LevelDef';
import { commonSpawners } from '../entities/enemies/common';
import { eastCoastEnemies } from '../entities/enemies/eastcoast';
import { eastCoastObstacles } from '../entities/obstacles/eastcoast';
import { buildEastCoastEnv } from '../env/eastcoast';
import { Krampus } from '../bosses/krampus';

function timeline(): LevelEvent[] {
  const ev: LevelEvent[] = [];
  const S = (at: number, kind: string, x?: number, y?: number, extra: Partial<Extract<LevelEvent, { type: 'spawn' }>> = {}) =>
    ev.push({ at, type: 'spawn', kind, x, y, ...extra });
  const R = (at: number, who: Speaker, text: string, dur?: number) => ev.push({ at, type: 'radio', who, text, dur });

  // ---- Snowy coastal towns ----
  ev.push({ at: 0, type: 'section', name: 'town' });
  R(30, 'mrs', "There's the East Coast, Nicholas! Krampus's army got here first, and his zeppelin is somewhere over the city.", 4.6);
  R(260, 'tinsel', 'See the houses with the glowing wreaths? Drop a present down the chimney for Nice points!', 4);
  S(340, 'niceHouse', -6);
  S(420, 'imps', 0, 2, { n: 5 });
  S(600, 'niceHouse', 8);
  S(700, 'copters', 0, 3, { n: 3 });
  S(900, 'goblin', -10);
  S(950, 'niceHouse', 0);
  R(1080, 'tinsel', 'Grabber drones! If one latches on, roll to shake it off before it swipes your presents!', 4);
  S(1100, 'grabbers', 0, 2, { n: 2 });
  S(1250, 'cocoa', 0, 0);
  S(1350, 'crows', 0, 6, { n: 7 });
  S(1450, 'niceHouse', -10);
  R(1520, 'dasher', 'Searchlight ahead! Stay out of that beam or the imps come running!');
  S(1550, 'jammer', 12);
  S(1700, 'radioMast', -6);
  S(1760, 'radioMast', 9);
  S(1850, 'powerLines', 0);
  S(1950, 'niceHouse', 6);
  S(2050, 'coptersSweep', -4, 4, { n: 4 });
  R(2140, 'mrs', "Careful — passenger jets in the flight path! Don't you dare shoot one!", 3.4);
  S(2200, 'jet', 1, 5);
  S(2300, 'niceHouse', -4);
  S(2350, 'goblin', 8);
  S(2380, 'goblin', -12);
  S(2450, 'bell', 0, 2);

  // ---- Harbor and the suspension bridge ----
  ev.push({ at: 2600, type: 'section', name: 'harbor' });
  R(2620, 'mrs', "Over the harbor now. That bridge ahead is strung with cables — thread a gap or go over the top!", 4);
  S(2700, 'crows', 4, 4, { n: 7 });
  S(2850, 'copters', 0, 2, { n: 4 });
  S(3000, 'sack', 0, 0);
  S(3100, 'imps', -4, 4, { n: 6 });
  S(3300, 'grabbers', 0, 0, { n: 3 });
  S(3500, 'rings', 0, 4, { n: 5 });
  S(3800, 'bridge', 0);
  S(3950, 'jet', -1, 8);
  S(4100, 'imps', 6, 0, { n: 6 });
  S(4150, 'coptersSweep', 0, 2, { n: 4 });
  S(4200, 'niceHouse', 10);
  S(4300, 'grabbers', 0, 3, { n: 2 });
  S(4350, 'crows', -4, 6, { n: 7 });
  S(4500, 'cocoa', -4, 0);
  S(4530, 'bell', 4, 2);

  // ---- Big-city skyline ----
  ev.push({ at: 4800, type: 'section', name: 'city' });
  R(4810, 'santa', 'Ho ho! The big city — every chimney in town is counting on us!');
  S(4900, 'towerGap', 0, 0, { p: { gap: 16 } });
  S(5050, 'niceHouse', -8);
  R(5120, 'dasher', 'Those gargoyles on the cathedral... they just MOVED!');
  S(5150, 'cathedral', -1, 0, { n: 4 });
  S(5300, 'billboard', 10);
  S(5400, 'goblin', -6);
  S(5450, 'waterTower', -12);
  S(5550, 'towers', 0, 0, { n: 3 });
  S(5600, 'niceHouse', 2, 0, { ahead: 420 });
  S(5800, 'jet', 1, 2);
  S(5850, 'jammer', -10);
  S(5900, 'jammer', 12);
  S(5950, 'crane', 1);
  S(6100, 'niceHouse', 4);
  S(6200, 'grabbers', 0, 2, { n: 3 });
  S(6350, 'powerLines', 0);
  S(6500, 'cathedral', 1, 0, { n: 4 });
  S(6650, 'copters', 0, 3, { n: 4 });
  S(6800, 'towerGap', 6, 0, { p: { gap: 15 } });
  S(6900, 'niceHouse', -4);
  S(7000, 'billboard', -10);
  S(7040, 'radioMast', 12);
  S(7150, 'crows', 0, 6, { n: 9 });
  S(7300, 'jet', -1, 4);
  S(7400, 'niceHouse', 10);
  S(7500, 'imps', 0, 2, { n: 6 });
  S(7520, 'grabbers', 0, 2, { n: 2 });
  S(7650, 'niceHouse', -6);
  S(7700, 'cocoa', 0, 0);
  S(7740, 'sack', -4, 0);
  S(7780, 'bell', 4, 2);
  S(7900, 'niceHouse', 0);
  R(8000, 'tinsel', "Big contact over the skyline... it's a zeppelin, and it's packed with coal!", 3.6);
  S(8100, 'towers', 0, 0, { n: 2 });
  R(8300, 'santa', 'Steady, team. This is the last stretch before sunrise.', 3);
  return ev;
}

export const mission3: LevelDef = {
  id: 3,
  title: 'The East Coast',
  subtitle: 'Christmas Eve over the city',
  place: 'East Coast',
  railPoints: [
    [0, 40, 0],
    [0, 40, -900],
    [-120, 40, -1900],
    [-60, 40, -2900],
    [80, 40, -3900],
    [60, 40, -4900],
    [-40, 40, -5900],
    [-80, 40, -6900],
    [20, 40, -7900],
    [0, 40, -8900],
    [0, 40, -9900],
    [0, 40, -22000],
  ],
  railSpeed: 58,
  bossAt: 8600,
  checkpoints: [4700],
  music: 'm3',
  bossMusic: 'boss3',
  briefing: [
    "Krampus beat us across the ocean. His army is all over the East Coast, and the night is almost over.",
    'Fly the coastal towns, the harbor and the city. Watch for grabber drones, searchlights, and passenger jets — never shoot the jets!',
    'Houses with glowing wreaths are on the Nice List: drop a present down each chimney. Then find Krampus and end this.',
  ],
  primary: 'Reach the city and defeat Krampus before sunrise.',
  secondary: { label: 'Chimney deliveries', tag: 'chimney', target: 10 },
  medals: { silver: 20000, gold: 32000 },
  fog: { color: 0x1e2240, near: 150, far: 720 },
  background: 0x1e2240,
  buildEnv: buildEastCoastEnv,
  buildTimeline: timeline,
  spawners: { ...commonSpawners, ...eastCoastEnemies, ...eastCoastObstacles },
  createBoss: (w) => new Krampus(w),
  outro: [
    { who: 'krampus', text: 'Nooo! Curse you, Nicholas... and your infernal Christmas cheer!' },
    { who: 'santa', text: "Ho ho HO! And a Merry Christmas to you too, Krampus!" },
    { who: 'mrs', text: 'The sun is coming up and every present is delivered. Come home, dear.' },
  ],
};
