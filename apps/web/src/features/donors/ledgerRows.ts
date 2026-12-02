import type { AgentExecution } from "../../chain/rest.js";
import { CHAIN_REFUSED_CODE, DECISION_CODES, isRuleReason, refusedBecause, type ChainEvent } from "../gates/gateCounts.js";

/** One dot per gate (① AidDrop's checks, ② QoreChain's rule, ③ the campaign contract). */
export type Dot = "pass" | "stop" | "wait" | "none";
export type RowKind = "paid" | "chainRefused" | "refused" | "requested" | "exceptionPaid" | "paused" | "resumed" | "registered" | "revoked" | "officerAdded" | "officerRemoved";
export type Filter = "all" | "paid" | "refused" | "exceptions" | "pauses" | "setup" | "gate1" | "gate2" | "gate3";

export interface LedgerRow {
  id: string;
  kind: RowKind;
  outcome: string;
  reason: string;
  amountWei?: bigint;
  household?: string;
  officer?: string;
  strip: [Dot, Dot, Dot] | null;
  /** Where the attempt stopped: gate 1, gate 2, or "2or3" when the chain's answer doesn't say which. */
  stoppedAt?: 1 | 2 | "2or3";
  timeMs?: number;
  block?: bigint;
  txHash: string;
  code?: number;
  decisionHash?: string;
  rawReason?: string;
  /** The agent's own record of a chain refusal (a code-7 decision), merged into the refusal's row. */
  recordedTx?: string;
}

const MERGE_WINDOW_MS = 120_000;
const MONEY: RowKind[] = ["paid", "chainRefused", "refused", "requested", "exceptionPaid", "paused", "resumed"];

const lower = (v: unknown) => String(v).toLowerCase();

/**
 * Every grant, refusal, exception and pause as one list, newest first. Executions come from the chain's
 * transaction index; events from the contracts. A code-7 decision joins the failed execution it records
 * (same household, within two minutes) so one chain refusal is one row.
 */
export function ledgerRows(events: ChainEvent[], executions: AgentExecution[], blockTimes: Map<bigint, number> = new Map()): LedgerRow[] {
  const rows: LedgerRow[] = [];
  const timeOf = (e: ChainEvent) => (e.blockNumber !== null ? blockTimes.get(e.blockNumber) : undefined);
  const id = (e: ChainEvent) => `${e.transactionHash}-${e.logIndex}`;

  for (const x of executions) {
    const t = Date.parse(x.time);
    if (x.success) {
      if (!x.household) continue;
      rows.push({ id: x.txHash, kind: "paid", outcome: "Paid", reason: "passed all checks", amountWei: x.valueWei, household: x.household, strip: ["pass", "pass", "pass"], timeMs: t, txHash: x.txHash });
    } else {
      const rule = isRuleReason(x.reason);
      rows.push({ id: x.txHash, kind: "chainRefused", outcome: "Refused by chain", reason: refusedBecause(x.reason), household: x.household, strip: rule ? ["pass", "stop", "none"] : ["pass", "stop", "stop"], stoppedAt: rule ? 2 : "2or3", timeMs: t, txHash: x.txHash, rawReason: x.reason });
    }
  }

  const unmatched = rows.filter((r) => r.kind === "chainRefused");
  const paidQueue = new Map<string, number>();
  for (const e of events) if (e.eventName === "ExceptionPaid") paidQueue.set(`${lower(e.args.household)}-${String(e.args.amount)}`, (paidQueue.get(`${lower(e.args.household)}-${String(e.args.amount)}`) ?? 0) + 1);

  for (const e of events) {
    const base = { id: id(e), timeMs: timeOf(e), block: e.blockNumber ?? undefined, txHash: e.transactionHash ?? "" };
    const household = e.args.household !== undefined ? String(e.args.household) : undefined;
    switch (e.eventName) {
      case "Decision": {
        const code = Number(e.args.code);
        if (code === CHAIN_REFUSED_CODE) {
          const t = base.timeMs;
          const i = unmatched.findIndex((r) => lower(r.household) === lower(household) && (t === undefined || r.timeMs === undefined || Math.abs(r.timeMs - t) <= MERGE_WINDOW_MS));
          if (i >= 0) {
            unmatched[i].recordedTx = base.txHash;
            unmatched[i].code = code;
            unmatched[i].decisionHash = String(e.args.decisionHash);
            unmatched.splice(i, 1);
            break;
          }
          rows.push({ ...base, kind: "chainRefused", outcome: "Refused by chain", reason: DECISION_CODES[code], household, strip: ["pass", "stop", "stop"], stoppedAt: "2or3", code, decisionHash: String(e.args.decisionHash) });
          break;
        }
        const reason = DECISION_CODES[code] ?? `code ${code}`;
        rows.push({ ...base, kind: "refused", outcome: "Refused", reason, household, strip: ["stop", "none", "none"], stoppedAt: 1, code, decisionHash: String(e.args.decisionHash) });
        break;
      }
      case "ExceptionRequested": {
        const key = `${lower(household)}-${String(e.args.amount)}`;
        const n = paidQueue.get(key) ?? 0;
        if (n > 0) paidQueue.set(key, n - 1);
        rows.push({ ...base, kind: "requested", outcome: `Request #${String(e.args.id)}`, reason: n > 0 ? "the NGO approved it" : "waiting for the NGO", amountWei: BigInt(e.args.amount as bigint), household, strip: n > 0 ? ["pass", "pass", "pass"] : ["pass", "wait", "none"] });
        break;
      }
      case "ExceptionPaid":
        rows.push({ ...base, kind: "exceptionPaid", outcome: "Approved and paid", reason: "NGO's ML-DSA approval", amountWei: BigInt(e.args.amount as bigint), household, strip: ["pass", "pass", "pass"] });
        break;
      case "Paused":
        rows.push({ ...base, kind: e.args.paused ? "paused" : "resumed", outcome: e.args.paused ? "Paused" : "Resumed", reason: "NGO's ML-DSA signature", strip: null });
        break;
      case "Registered":
        rows.push({ ...base, kind: "registered", outcome: "Registered", reason: "by a field officer", household, officer: String(e.args.officer), strip: null });
        break;
      case "HouseholdRevoked":
        rows.push({ ...base, kind: "revoked", outcome: "Revoked", reason: "by the NGO", household, strip: null });
        break;
      case "OfficerAdded":
      case "OfficerRemoved":
        rows.push({ ...base, kind: e.eventName === "OfficerAdded" ? "officerAdded" : "officerRemoved", outcome: e.eventName === "OfficerAdded" ? "Officer added" : "Officer removed", reason: "by the NGO", officer: String(e.args.officer), strip: null });
        break;
    }
  }

  return rows.sort(newestFirst);
}

/** Newest first: by time when both are known, else by block; a row with a known time goes before one without. */
function newestFirst(a: LedgerRow, b: LedgerRow): number {
  if (a.timeMs !== undefined && b.timeMs !== undefined) return b.timeMs - a.timeMs;
  if (a.block !== undefined && b.block !== undefined) return b.block > a.block ? 1 : b.block < a.block ? -1 : 0;
  return (a.timeMs === undefined ? 1 : 0) - (b.timeMs === undefined ? 1 : 0);
}

/** The rows a filter shows. "All" is the money story; setup changes have their own filter. */
export function filterRows(rows: LedgerRow[], filter: Filter): LedgerRow[] {
  switch (filter) {
    case "all":
      return rows.filter((r) => MONEY.includes(r.kind));
    case "paid":
      return rows.filter((r) => r.kind === "paid" || r.kind === "exceptionPaid");
    case "refused":
      return rows.filter((r) => r.kind === "refused" || r.kind === "chainRefused");
    case "exceptions":
      return rows.filter((r) => r.kind === "requested" || r.kind === "exceptionPaid");
    case "pauses":
      return rows.filter((r) => r.kind === "paused" || r.kind === "resumed");
    case "setup":
      return rows.filter((r) => !MONEY.includes(r.kind));
    case "gate1":
      return rows.filter((r) => r.stoppedAt === 1);
    case "gate2":
      return rows.filter((r) => r.stoppedAt === 2 || r.stoppedAt === "2or3");
    case "gate3":
      return rows.filter((r) => r.stoppedAt === "2or3");
  }
}
