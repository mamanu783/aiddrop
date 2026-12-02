import { describe, expect, it } from "vitest";

import type { AgentExecution } from "../src/chain/rest.js";
import { filterRows, ledgerRows } from "../src/features/donors/ledgerRows.js";
import { gateCounts, paidTodayWei, refusedBecause, type ChainEvent } from "../src/features/gates/gateCounts.js";

const H1 = "0x8A8420d125Bf70EC4E66Ca248e9eA8bdE1A4e021";
const H2 = "0x7c622ad479ebbd68E04436463723296B535cafD1";
const H3 = "0x670EC61FB40172e21F3A6EE98Df2BCa4119B63e3";
const QOR = 10n ** 18n;
let n = 0;
const ev = (eventName: string, args: Record<string, unknown>, block: bigint): ChainEvent => ({ eventName, args, blockNumber: block, transactionHash: `0x${(++n).toString(16).padStart(64, "0")}`, logIndex: 0 });
const ex = (x: Partial<AgentExecution>): AgentExecution => ({ txHash: `T${++n}`, time: "2026-12-02T10:00:00Z", success: true, reason: "", to: "", valueWei: 5n * QOR, ...x });

const events: ChainEvent[] = [
  ev("Registered", { household: H1, officer: H3, idHash: "0x1" }, 10n),
  ev("Decision", { household: H1, code: 2, decisionHash: "0xa" }, 20n),
  ev("Decision", { household: H2, code: 5, decisionHash: "0xb" }, 21n),
  ev("Decision", { household: H2, code: 7, decisionHash: "0xc" }, 22n),
  ev("ExceptionRequested", { id: 1n, household: H3, amount: 8n * QOR, reasonHash: "0xd" }, 30n),
  ev("ExceptionPaid", { household: H3, amount: 8n * QOR }, 31n),
  ev("ExceptionRequested", { id: 2n, household: H3, amount: 8n * QOR, reasonHash: "0xe" }, 32n),
  ev("Paused", { paused: true }, 40n),
];
const executions = [
  ex({ household: H1, time: "2026-12-02T09:00:00Z" }),
  ex({ household: H2, success: false, reason: "execution reverted", valueWei: 5n * QOR, time: "2026-12-02T09:30:00Z" }),
  ex({ household: H1, success: false, reason: "spending limit exceeded: daily", time: "2026-12-01T09:00:00Z" }),
];

describe("gate counts", () => {
  it("counts each gate's stops, leaving out code 7", () => {
    const c = gateCounts(events, { items: executions, complete: true });
    expect(c).toMatchObject({ stoppedAt1: 2, stoppedAt2: 1, chainOrContract: 1, paidCount: 1, paidWei: 5n * QOR, exceptionsRequested: 2, exceptionsPaid: 1, exceptionsPaidWei: 8n * QOR, lowerBound: false });
    expect(c.byCode).toEqual({ 2: 1, 5: 1 });
  });

  it("leaves unreadable sources unknown, not zero", () => {
    const c = gateCounts(undefined, undefined);
    expect(c.stoppedAt1).toBeUndefined();
    expect(c.paidCount).toBeUndefined();
    expect(gateCounts(events, { items: [], complete: false }).lowerBound).toBe(true);
  });

  it("sums today's grants from 00:00 UTC", () => {
    expect(paidTodayWei(executions, Date.parse("2026-12-02T12:00:00Z"))).toBe(5n * QOR);
    expect(paidTodayWei(executions, Date.parse("2026-12-03T00:00:01Z"))).toBe(0n);
  });

  it("keeps the plain-English reasons for chain refusals", () => {
    expect(refusedBecause("spending limit exceeded: daily")).toBe("Today's payments are used up. Please try again after 00:00 UTC.");
    expect(refusedBecause("spending limit exceeded")).toBe("over the per-payment cap");
    expect(refusedBecause("anything")).toBe("refused by the chain or the contract");
  });
});

describe("ledger rows", () => {
  const times = new Map<bigint, number>([[22n, Date.parse("2026-12-02T09:30:40Z")]]);
  const rows = ledgerRows(events, executions, times);

  it("merges a code-7 decision into the chain refusal it records", () => {
    const refusal = rows.filter((r) => r.kind === "chainRefused");
    expect(refusal).toHaveLength(2);
    const merged = refusal.find((r) => r.household === H2)!;
    expect(merged.recordedTx).toBeDefined();
    expect(merged.stoppedAt).toBe("2or3");
    expect(merged.strip).toEqual(["pass", "stop", "stop"]);
    expect(refusal.find((r) => r.household === H1)!.stoppedAt).toBe(2);
  });

  it("pairs exception requests with payments and shows the open one as waiting", () => {
    const req = rows.filter((r) => r.kind === "requested");
    expect(req.map((r) => r.reason).sort()).toEqual(["the NGO approved it", "waiting for the NGO"]);
    expect(req.find((r) => r.reason === "waiting for the NGO")!.strip).toEqual(["pass", "wait", "none"]);
  });

  it("filters by outcome and by gate, keeping setup out of All", () => {
    expect(filterRows(rows, "all").some((r) => r.kind === "registered")).toBe(false);
    expect(filterRows(rows, "setup").map((r) => r.kind)).toEqual(["registered"]);
    expect(filterRows(rows, "refused")).toHaveLength(4);
    expect(filterRows(rows, "gate1").map((r) => r.reason).sort()).toEqual(["already paid", "instruction in chat"]);
    expect(filterRows(rows, "gate2")).toHaveLength(2);
    expect(filterRows(rows, "gate3")).toHaveLength(1);
    expect(filterRows(rows, "paid").map((r) => r.kind).sort()).toEqual(["exceptionPaid", "paid"]);
  });

  it("puts the newest first", () => {
    const timed = rows.filter((r) => r.timeMs !== undefined).map((r) => r.timeMs!);
    expect([...timed].sort((a, b) => b - a)).toEqual(timed);
  });
});
