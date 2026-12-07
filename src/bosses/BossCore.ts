/**
 * Pure boss bookkeeping: weak-point parts grouped into phases.
 * A phase ends when every part in it is destroyed; the boss is defeated after the last phase.
 */
export interface PartSpec {
  id: string;
  hp: number;
  phase: number;
}

export interface PartState {
  id: string;
  hp: number;
  maxHp: number;
  phase: number;
  destroyed: boolean;
}

export interface DamageResult {
  applied: number;
  destroyed: boolean;
  phaseCleared: boolean;
  defeated: boolean;
}

export class BossCore {
  readonly parts = new Map<string, PartState>();
  phase = 0;
  readonly phaseCount: number;
  private total: number;

  constructor(specs: PartSpec[]) {
    for (const s of specs) this.parts.set(s.id, { id: s.id, hp: s.hp, maxHp: s.hp, phase: s.phase, destroyed: false });
    this.phaseCount = Math.max(...specs.map((s) => s.phase)) + 1;
    this.total = specs.reduce((a, s) => a + s.hp, 0);
  }

  get defeated() {
    return this.phase >= this.phaseCount;
  }

  /** Part exists, is in the current phase and still standing. */
  active(id: string): boolean {
    const p = this.parts.get(id);
    return !!p && !p.destroyed && p.phase === this.phase && !this.defeated;
  }

  damage(id: string, amount: number): DamageResult {
    const res: DamageResult = { applied: 0, destroyed: false, phaseCleared: false, defeated: false };
    const p = this.parts.get(id);
    if (!p || amount <= 0 || !this.active(id)) return res;
    res.applied = Math.min(p.hp, amount);
    p.hp -= res.applied;
    if (p.hp <= 0) {
      p.hp = 0;
      p.destroyed = true;
      res.destroyed = true;
      if (this.phaseParts(this.phase).every((q) => q.destroyed)) {
        this.phase++;
        res.phaseCleared = true;
        res.defeated = this.defeated;
      }
    }
    return res;
  }

  phaseParts(phase: number): PartState[] {
    return [...this.parts.values()].filter((p) => p.phase === phase);
  }

  /** Remaining health across all phases, 0..1 (drives the boss bar). */
  fraction(): number {
    let hp = 0;
    for (const p of this.parts.values()) hp += p.hp;
    return this.total > 0 ? hp / this.total : 0;
  }
}
