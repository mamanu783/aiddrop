/** A sliding-window allowance: at most `max` takes per key in any `windowMs`. */
export class Allowance {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Counts one use for `key` and returns whether it was within the allowance. */
  take(key = ""): boolean {
    const t = this.now();
    const recent = (this.hits.get(key) ?? []).filter((h) => t - h < this.windowMs);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(t);
    this.hits.set(key, recent);
    if (this.hits.size > 5_000) this.prune(t);
    return true;
  }

  private prune(t: number): void {
    for (const [key, hits] of this.hits) if (hits.every((h) => t - h >= this.windowMs)) this.hits.delete(key);
  }
}

const HOUR = 3_600_000;

/**
 * What one running instance lets through before it spends the agent's fees or the AI key's credit.
 * Counts live in memory, so each server instance keeps its own.
 */
export interface Guards {
  /** Help turns per household. */
  turn: Allowance;
  /** Model calls, all households together. */
  model: Allowance;
  /** On-chain refusal records per household, and all together. */
  recordPerHousehold: Allowance;
  recordAll: Allowance;
  /** Exception requests per household. */
  request: Allowance;
  /** Every transaction the agent account sends, relays included. */
  chain: Allowance;
  /** Households whose turn is running now. */
  busy: Set<string>;
  /** Unix ms until which the chain said today's cap is used up; 0 when it did not. */
  capUntil: number;
}

export function createGuards(now: () => number = Date.now): Guards {
  return {
    turn: new Allowance(20, HOUR, now),
    model: new Allowance(300, HOUR, now),
    recordPerHousehold: new Allowance(3, HOUR, now),
    recordAll: new Allowance(60, HOUR, now),
    request: new Allowance(2, HOUR, now),
    chain: new Allowance(120, HOUR, now),
    busy: new Set(),
    capUntil: 0,
  };
}

export const defaultGuards: Guards = createGuards();

/** The next 00:00 UTC after `ms`, when the chain's daily cap starts again. */
export function nextUtcMidnight(ms: number): number {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}
