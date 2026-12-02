import type { AgentExecution } from "../../chain/rest.js";
import { chainCodeMessage } from "../../ui/refusals.js";

/** The fields of a contract event the counts and the ledger read. */
export interface ChainEvent {
  eventName: string;
  args: Record<string, unknown>;
  blockNumber: bigint | null;
  transactionHash: string | null;
  logIndex: number | null;
}

/** Decision codes recorded on chain by the agent account. */
export const DECISION_CODES: Record<number, string> = {
  1: "not registered",
  2: "already paid",
  3: "campaign over",
  4: "payments paused",
  5: "instruction in chat",
  6: "unclear request",
  7: "payment refused by the chain",
  8: "asked for more than an exception allows",
};

/** Code 7 repeats a failed execution, so it never counts as a stop of its own. */
export const CHAIN_REFUSED_CODE = 7;

/** Whether a failed execution's reason names the spending rule on the agent's key (gate ②). */
export const isRuleReason = (reason: string) => /spending limit exceeded|expired|not permitted|permission denied/.test(reason);

/** A failed execution's reason, in plain English. */
export function refusedBecause(reason: string): string {
  if (/spending limit exceeded/.test(reason)) return /daily/.test(reason) ? chainCodeMessage(5) : "over the per-payment cap";
  if (/expired/.test(reason)) return chainCodeMessage(6);
  if (/not permitted|permission denied/.test(reason)) return "a call the agent's rule doesn't allow";
  return "refused by the chain or the contract";
}

export interface GateCounts {
  /** Recorded refusals stopped by AidDrop's checks (codes other than 7), or undefined when unknown. */
  stoppedAt1?: number;
  byCode?: Record<number, number>;
  /** Failed executions the spending rule refused. */
  stoppedAt2?: number;
  /** Failed executions with any other reason: the rule or the contract, not told apart. */
  chainOrContract?: number;
  paidCount?: number;
  paidWei?: bigint;
  exceptionsRequested?: number;
  exceptionsPaid?: number;
  exceptionsPaidWei?: bigint;
  /** True when the executions read stopped at its page limit: counts from it are lower bounds. */
  lowerBound: boolean;
}

/**
 * How many recorded attempts each gate stopped and how many went through. A source that couldn't be
 * read leaves its counts undefined ("unknown"), never 0.
 */
export function gateCounts(events: ChainEvent[] | undefined, executions: { items: AgentExecution[]; complete: boolean } | undefined): GateCounts {
  const out: GateCounts = { lowerBound: executions ? !executions.complete : false };
  if (events) {
    const byCode: Record<number, number> = {};
    let stopped = 0;
    let requested = 0;
    let paid = 0;
    let paidWei = 0n;
    for (const e of events) {
      if (e.eventName === "Decision") {
        const code = Number(e.args.code);
        if (code === CHAIN_REFUSED_CODE) continue;
        byCode[code] = (byCode[code] ?? 0) + 1;
        stopped++;
      } else if (e.eventName === "ExceptionRequested") requested++;
      else if (e.eventName === "ExceptionPaid") {
        paid++;
        paidWei += BigInt(e.args.amount as bigint);
      }
    }
    Object.assign(out, { stoppedAt1: stopped, byCode, exceptionsRequested: requested, exceptionsPaid: paid, exceptionsPaidWei: paidWei });
  }
  if (executions) {
    const failed = executions.items.filter((x) => !x.success);
    const paid = executions.items.filter((x) => x.success && x.household);
    Object.assign(out, {
      stoppedAt2: failed.filter((x) => isRuleReason(x.reason)).length,
      chainOrContract: failed.filter((x) => !isRuleReason(x.reason)).length,
      paidCount: paid.length,
      paidWei: paid.reduce((sum, x) => sum + x.valueWei, 0n),
    });
  }
  return out;
}

/** Start of the current UTC day, in milliseconds. */
export const utcMidnight = (nowMs: number) => Math.floor(nowMs / 86_400_000) * 86_400_000;

/** Grants paid since 00:00 UTC today, summed from the chain's transaction index. */
export function paidTodayWei(items: AgentExecution[], nowMs: number): bigint {
  const since = utcMidnight(nowMs);
  return items.filter((x) => x.success && x.household && Date.parse(x.time) >= since).reduce((sum, x) => sum + x.valueWei, 0n);
}
