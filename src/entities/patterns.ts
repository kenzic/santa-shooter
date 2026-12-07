import type { World } from '../core/World';
import type { Entity } from './Entity';

/**
 * Flight patterns for rail-locked enemies. They mutate `e.local` (d = distance ahead of the
 * player, x/y = offsets in the rail frame). `p` carries per-spawn parameters.
 */
export type PatternFn = (e: Entity, dt: number, w: World, p: PatternParams) => void;

export interface PatternParams {
  x0: number;
  y0: number;
  /** closing speed relative to the player (positive = coming toward you) */
  speed: number;
  amp: number;
  freq: number;
  phase: number;
  hoverD: number;
  hoverTime: number;
  [k: string]: number;
}

export const patterns: Record<string, PatternFn> = {
  /** Fly straight at the player. */
  straight(e, dt, _w, p) {
    e.local.d -= p.speed * dt;
  },

  /** Weave side to side while approaching. */
  sweep(e, dt, _w, p) {
    e.local.d -= p.speed * dt;
    e.local.x = p.x0 + Math.sin(e.t * p.freq + p.phase) * p.amp;
    e.local.y = p.y0 + Math.cos(e.t * p.freq * 0.7 + p.phase) * p.amp * 0.25;
  },

  /** Loop-de-loops (imps, bats). */
  swirl(e, dt, _w, p) {
    e.local.d -= p.speed * dt;
    const a = e.t * p.freq + p.phase;
    e.local.x = p.x0 + Math.cos(a) * p.amp;
    e.local.y = p.y0 + Math.sin(a) * p.amp * 0.7;
  },

  /** Swoop down toward where the player is, then keep going. */
  dive(e, dt, w, p) {
    e.local.d -= p.speed * dt;
    const k = Math.min(1, dt * 1.6);
    if (e.local.d > 30) {
      e.local.x += (w.player.x - e.local.x) * k * 0.8;
      e.local.y += (w.player.y - e.local.y) * k * 0.8;
    }
  },

  /** Come in, hold position in front of the sleigh and strafe, then leave upward. */
  hover(e, dt, w, p) {
    const hd = p.hoverD || 70;
    if (e.t < p.hoverTime || e.local.d > hd + 1) {
      e.local.d += (hd - e.local.d) * Math.min(1, dt * 1.5);
      e.local.x = p.x0 + Math.sin(e.t * p.freq + p.phase) * p.amp;
      e.local.y += (p.y0 + Math.sin(e.t * p.freq * 1.3) * 3 - e.local.y) * Math.min(1, dt * 2);
    } else {
      e.local.y += 30 * dt;
      e.local.d -= p.speed * 0.5 * dt;
      if (e.local.y > 70) e.alive = false;
    }
    void w;
  },

  /** Overtake from behind, then turn and attack head-on. */
  flyby(e, dt, _w, p) {
    if (p.turned === undefined) p.turned = 0;
    if (!p.turned) {
      e.local.d += 70 * dt;
      e.local.x = p.x0 + Math.sin(e.t * 1.5 + p.phase) * 4;
      if (e.local.d > 170) p.turned = 1;
    } else {
      e.local.d -= p.speed * dt;
      e.local.x += (p.x0 * -0.5 - e.local.x) * Math.min(1, dt);
    }
    e.local.y = p.y0 + Math.sin(e.t * 2 + p.phase) * 2;
  },

  /** Hang just ahead of the player, then lunge at their position (grabber drones). */
  chase(e, dt, w, p) {
    const hd = p.hoverD || 45;
    e.local.d += (hd - e.local.d) * Math.min(1, dt * 1.2);
    const k = Math.min(1, dt * (e.t > p.hoverTime ? 3 : 0.8));
    e.local.x += (w.player.x - e.local.x) * k;
    e.local.y += (w.player.y - e.local.y) * k;
    if (e.t > p.hoverTime) e.local.d -= p.speed * dt * 2;
  },
};

export function params(o: Partial<PatternParams> = {}): PatternParams {
  return {
    x0: 0,
    y0: 0,
    speed: 30,
    amp: 6,
    freq: 1.5,
    phase: Math.random() * Math.PI * 2,
    hoverD: 70,
    hoverTime: 4,
    ...o,
  } as PatternParams;
}
