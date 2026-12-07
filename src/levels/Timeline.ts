/**
 * A level is a list of events keyed by rail distance. As the sleigh passes each `at`, the event fires once.
 * Pure logic (no Three.js) so ordering and checkpoint-skip behaviour are unit-testable.
 */
export interface TimedEvent {
  at: number;
  type: string;
}

export class Timeline<E extends TimedEvent> {
  readonly events: E[];
  private i = 0;

  constructor(events: E[]) {
    // stable sort by distance so same-distance events keep authoring order
    this.events = events
      .map((e, idx) => ({ e, idx }))
      .sort((a, b) => a.e.at - b.e.at || a.idx - b.idx)
      .map((x) => x.e);
  }

  /**
   * Jump to distance d (checkpoint restart). Events before d are skipped, except the most recent
   * event of each "sticky" type (e.g. environment sections), which is returned so it can be re-applied.
   */
  startAt(d: number, sticky: string[] = ['section']): E[] {
    this.i = 0;
    const last = new Map<string, E>();
    while (this.i < this.events.length && this.events[this.i].at < d) {
      const e = this.events[this.i];
      if (sticky.includes(e.type)) last.set(e.type, e);
      this.i++;
    }
    return [...last.values()];
  }

  /** Return events whose distance has been reached since the last call. */
  advance(d: number): E[] {
    const out: E[] = [];
    while (this.i < this.events.length && this.events[this.i].at <= d) out.push(this.events[this.i++]);
    return out;
  }

  get done() {
    return this.i >= this.events.length;
  }
}
