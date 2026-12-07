import type { LevelDef, LevelEvent, Speaker } from './LevelDef';
import { commonSpawners } from '../entities/enemies/common';
import { oceanEnemies } from '../entities/enemies/ocean';
import { oceanObstacles } from '../entities/obstacles/ocean';
import { buildOceanEnv } from '../env/ocean';
import { Kraken } from '../bosses/kraken';

function timeline(): LevelEvent[] {
  const ev: LevelEvent[] = [];
  const S = (at: number, kind: string, x?: number, y?: number, extra: Partial<Extract<LevelEvent, { type: 'spawn' }>> = {}) =>
    ev.push({ at, type: 'spawn', kind, x, y, ...extra });
  const R = (at: number, who: Speaker, text: string, dur?: number) => ev.push({ at, type: 'radio', who, text, dur });

  ev.push({ at: 0, type: 'section', name: 'storm' });
  R(30, 'mrs', "You're over the open Atlantic, dear. Krampus's coal fleet is crossing ahead — and this storm is only getting worse.", 4.5);
  R(330, 'santa', 'A little rain never stopped a Christmas Eve. Ho ho!');

  // ---- Open sea: the coal fleet ----
  S(300, 'gulls', 0, 8, { n: 7 });
  R(560, 'tinsel', 'Ships and subs are present targets! Those coal tankers fuel his fleet — sink all four!', 4);
  S(620, 'frigate', -14);
  S(780, 'gulls', 6, 4, { n: 6 });
  S(900, 'buoys', 4, 0, { n: 3 });
  S(960, 'sack', 4, 2);
  S(1100, 'tanker', 10);
  S(1180, 'cocoa', -6, 2);
  S(1300, 'wisps', 0, 2, { n: 3 });
  R(1320, 'dasher', 'Lightning wisps! Their beams link up — fly over or under the line!');
  S(1500, 'iceberg', -13);
  S(1600, 'iceberg', 14);
  S(1700, 'uboat', -6);
  R(1760, 'tinsel', 'U-boats can only be hit while they are surfaced. Time your present!');
  S(1900, 'blimp', 0, 9);
  S(2050, 'gulls', -4, 6, { n: 7 });
  S(2150, 'bell', 0, 2);
  R(2230, 'dasher', 'Lightning! Watch for the glowing rings on the water and steer clear!');
  S(2260, 'storm', 0, 0, { n: 4 });
  S(2500, 'frigate', 13);
  S(2560, 'gulls', 0, 10, { n: 6 });
  S(2620, 'sack', -6, 2);
  S(2700, 'tanker', -12);
  S(2760, 'buoys', 8, 0, { n: 2 });
  R(2870, 'tinsel', 'Hollow iceberg dead ahead! Thread the needle — low and through the middle!', 3.6);
  S(2900, 'hollowBerg', 0);
  S(3150, 'wisps', 0, -4, { n: 2 });
  S(3300, 'waterspouts', 0, 0, { n: 2 });
  S(3500, 'uboat', 8);
  S(3560, 'uboat', -10);
  S(3800, 'gulls', 0, 6, { n: 8 });
  S(3900, 'bell', 0, 0);

  // ---- Fog bank ----
  ev.push({ at: 4000, type: 'section', name: 'fog' });
  R(4010, 'mrs', "Fog bank ahead — I can barely see you on the scope! Keep your wits about you.", 3.6);
  S(4050, 'mines', 0, 0, { n: 6, ahead: 220 });
  S(4250, 'buoys', -6, 0, { n: 3, ahead: 200 });
  S(4400, 'iceberg', 12, 0, { ahead: 220 });
  S(4420, 'wisps', 0, 4, { n: 3, ahead: 220 });
  S(4440, 'sack', 4, 0, { ahead: 200 });
  S(4500, 'tanker', 6, 0, { ahead: 240 });
  S(4600, 'cocoa', -8, 0, { ahead: 200 });
  S(4650, 'mines', -4, 2, { n: 5, ahead: 200 });
  S(4750, 'iceberg', -12, 0, { ahead: 220 });

  // ---- Storm returns ----
  ev.push({ at: 4850, type: 'section', name: 'storm' });
  R(4870, 'mrs', "You're out of the fog! Oh my... that's a big wave.", 2.8);
  R(5000, 'dasher', 'ROGUE WAVE! Climb, climb, climb!', 2.6);
  S(5000, 'rogueWave', 0);
  S(5200, 'frigate', -14);
  S(5230, 'frigate', 14);
  S(5400, 'gulls', 0, 8, { n: 9 });
  S(5600, 'waterspouts', 0, 0, { n: 3 });
  S(5650, 'storm', 0, 0, { n: 3, ahead: 260 });
  S(5760, 'sack', -4, 2);
  S(5900, 'tanker', -8);
  S(6000, 'blimp', 6, 10);
  S(6100, 'sack', 0, 0);
  S(6150, 'cocoa', 6, 4);
  S(6300, 'hollowBerg', 0);
  S(6500, 'wisps', 0, 0, { n: 4 });
  S(6800, 'uboat', -6);
  S(6830, 'uboat', 8);
  S(6900, 'gulls', 0, 4, { n: 7 });
  R(6980, 'dasher', 'Another wall of water!');
  S(7000, 'rogueWave', 0);
  S(7250, 'icebergs', 0, 0, { n: 4 });
  S(7500, 'storm', 0, 0, { n: 5 });
  S(7600, 'buoys', 0, 0, { n: 3 });
  S(7700, 'gulls', 0, 8, { n: 10 });
  S(7900, 'cocoa', -4, 2);
  S(7950, 'sack', 4, 2);
  S(8000, 'bell', 0, 0);
  R(8100, 'tinsel', "The sea's... boiling? Something ENORMOUS is coming up under us!", 3.6);
  return ev;
}

export const mission2: LevelDef = {
  id: 2,
  title: 'Across the Atlantic',
  subtitle: 'Through the storm',
  place: 'Atlantic',
  railPoints: [
    [0, 24, 0],
    [0, 24, -900],
    [-120, 24, -1900],
    [-40, 24, -2900],
    [110, 24, -3900],
    [60, 24, -4900],
    [-80, 24, -5900],
    [-20, 24, -6900],
    [70, 24, -7900],
    [0, 24, -8900],
    [0, 24, -9900],
    [0, 24, -22000],
  ],
  railSpeed: 58,
  bossAt: 8400,
  checkpoints: [4300],
  music: 'm2',
  bossMusic: 'boss2',
  briefing: [
    "You made it out of the North Pole! Now you're over the open Atlantic, in the worst storm I've seen in a century.",
    "Krampus's coal fleet is crossing the ocean ahead of you: pirate frigates, U-boats, and tankers full of coal.",
    'Sink all four coal tankers with presents and his whole fleet runs out of fuel. Mind the lightning, dear!',
  ],
  primary: 'Cross the Atlantic and defeat whatever is lurking beneath the storm.',
  secondary: { label: 'Coal tankers sunk', tag: 'tanker', target: 4 },
  medals: { silver: 17000, gold: 28000 },
  fog: { color: 0x1e2a38, near: 110, far: 580 },
  background: 0x1e2a38,
  buildEnv: buildOceanEnv,
  buildTimeline: timeline,
  spawners: { ...commonSpawners, ...oceanEnemies, ...oceanObstacles },
  createBoss: (w) => new Kraken(w),
  outro: [
    { who: 'santa', text: 'Back to the deep with you, you overgrown calamari!' },
    { who: 'mrs', text: "The storm's breaking up and I can see the coastline lights. Krampus is waiting over the East Coast, dear." },
  ],
};
