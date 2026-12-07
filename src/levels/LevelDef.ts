import type * as THREE from 'three';
import type { World } from '../core/World';
import type { Boss } from '../bosses/Boss';
import type { SongId } from '../audio/Music';

export type Speaker = 'santa' | 'mrs' | 'tinsel' | 'dasher' | 'krampus';

export interface SpawnEvent {
  at: number;
  type: 'spawn';
  kind: string;
  /** rail-local lateral offset */
  x?: number;
  /** rail-local vertical offset (for air units) */
  y?: number;
  /** how far ahead of the player to place it (default 320) */
  ahead?: number;
  /** count for formations */
  n?: number;
  /** free-form extra params for the spawner */
  p?: Record<string, number | string | boolean>;
}

export type LevelEvent =
  | SpawnEvent
  | { at: number; type: 'radio'; who: Speaker; text: string; dur?: number }
  | { at: number; type: 'checkpoint' }
  | { at: number; type: 'boss' }
  | { at: number; type: 'section'; name: string }
  | { at: number; type: 'banner'; text: string; sub?: string };

export type Spawner = (w: World, ev: SpawnEvent) => void;

/** Level scenery: sky, ground/sea/city, weather. Built once per mission. */
export interface Env {
  update(dt: number, w: World): void;
  /** Height of the ground / sea / rooftops under (x, z). */
  groundY(x: number, z: number): number;
  /** Called by 'section' events (e.g. entering the ice canyon) and on checkpoint restart. */
  setSection?(name: string, w: World): void;
  /** Called when restarting from a checkpoint. */
  reset?(w: World): void;
  /** Switch scenery for the arena loop (mission 3). */
  enterArena?(w: World): void;
  dispose(): void;
}

export interface LevelDef {
  id: number;
  title: string;
  subtitle: string;
  /** shown on the mission map pin */
  place: string;
  railPoints: [number, number, number][];
  railSpeed: number;
  /** distance at which the boss appears; a checkpoint is added a little before it */
  bossAt: number;
  checkpoints: number[];
  music: SongId;
  bossMusic: SongId;
  briefing: string[];
  primary: string;
  secondary: { label: string; tag: string; target: number };
  medals: { silver: number; gold: number };
  fog: { color: number; near: number; far: number };
  background: number;
  playerBox?: { x: number; yMin: number; yMax: number };
  buildEnv(w: World, scene: THREE.Scene): Env;
  buildTimeline(): LevelEvent[];
  spawners: Record<string, Spawner>;
  createBoss(w: World): Boss;
  /** radio lines after the boss falls */
  outro: { who: Speaker; text: string }[];
}
