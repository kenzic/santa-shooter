export type Medal = 'none' | 'bronze' | 'silver' | 'gold';

export interface MissionRecord {
  score: number;
  medal: Medal;
}

export interface SaveData {
  /** Highest mission number the player may start (1..3). */
  unlocked: number;
  best: Record<number, MissionRecord>;
  /** Beat mission 3 at least once. */
  finished: boolean;
}

const KEY = 'sleigh-squadron-save-v1';
const MEDAL_RANK: Record<Medal, number> = { none: 0, bronze: 1, silver: 2, gold: 3 };

export function emptySave(): SaveData {
  return { unlocked: 1, best: {}, finished: false };
}

export function computeMedal(
  score: number,
  secondaryDone: boolean,
  thresholds: { silver: number; gold: number },
): Medal {
  if (secondaryDone && score >= thresholds.gold) return 'gold';
  if (secondaryDone || score >= thresholds.silver) return 'silver';
  return 'bronze';
}

/** Pure: returns a new save with the result of a completed mission folded in. */
export function applyResult(save: SaveData, mission: number, score: number, medal: Medal, totalMissions = 3): SaveData {
  const prev = save.best[mission];
  const best = { ...save.best };
  best[mission] = {
    score: Math.max(prev?.score ?? 0, score),
    medal: MEDAL_RANK[medal] > MEDAL_RANK[prev?.medal ?? 'none'] ? medal : (prev?.medal ?? medal),
  };
  return {
    unlocked: Math.min(totalMissions, Math.max(save.unlocked, mission + 1)),
    best,
    finished: save.finished || mission === totalMissions,
  };
}

export function loadSave(): SaveData {
  try {
    if (typeof localStorage === 'undefined') return emptySave();
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptySave();
    const data = JSON.parse(raw) as Partial<SaveData>;
    return {
      unlocked: Math.max(1, Math.min(3, Number(data.unlocked) || 1)),
      best: data.best ?? {},
      finished: !!data.finished,
    };
  } catch {
    return emptySave();
  }
}

export function writeSave(data: SaveData): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* storage may be unavailable (private mode); progress just won't persist */
  }
}
