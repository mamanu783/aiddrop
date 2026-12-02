import { keccak256, stringToHex, type Address } from "viem";

import { agentCall, payGrant } from "./chain/actions.js";
import { readFacts, type HouseholdFacts } from "./chain/households.js";
import { DECISION_CODES, checkDecision, precheck, type Plan } from "./checks/grantChecks.js";
import type { AgentConfig } from "./config.js";
import { callModel, type ModelResult } from "./decide/callModel.js";
import { buildMessages } from "./decide/prompt.js";
import { defaultGuards, nextUtcMidnight, type Guards } from "./limits.js";
import { reasonHash, safeError } from "./privacy.js";
import { REPLIES, granted, replyForAgentError } from "./replies.js";
import { verifySession, type SessionInput } from "./session.js";

export interface TurnResult {
  ok: boolean;
  reply: string;
  txHash?: string;
  action?: Plan["kind"];
}

export const MAX_MESSAGE_CHARS = 500;
const CAP_REACHED_CODE = 5;

/** Everything a turn reaches outside the program; tests replace these. */
export interface TurnDeps {
  verifySession: typeof verifySession;
  readFacts: (config: AgentConfig, household: Address) => Promise<HouseholdFacts>;
  callModel: (config: AgentConfig, messages: ReturnType<typeof buildMessages>) => Promise<ModelResult>;
  agentCall: typeof agentCall;
  payGrant: typeof payGrant;
  now: () => number;
}

export const realDeps: TurnDeps = { verifySession, readFacts, callModel, agentCall, payGrant, now: Date.now };

/** Writes a refusal on chain, only for a registered household and within the hourly allowances. */
async function record(config: AgentConfig, guards: Guards, deps: TurnDeps, facts: HouseholdFacts, code: number, detail: unknown): Promise<string | undefined> {
  if (!facts.registered) return undefined;
  if (!guards.recordPerHousehold.take(facts.household) || !guards.recordAll.take() || !guards.chain.take()) return undefined;
  try {
    const decisionHash = keccak256(stringToHex(JSON.stringify({ code, detail })));
    return (await deps.agentCall(config, { functionName: "recordDecision", args: [facts.household, code, decisionHash] })).txHash;
  } catch (err) {
    console.error(JSON.stringify({ event: "aiddrop.record_failed", code, error: safeError(err) }));
    return undefined;
  }
}

/** One help turn: session check, allowances, chain facts, at most one model call, code checks, then the chain. */
export async function helpTurn(
  config: AgentConfig,
  input: { session: SessionInput; message: string },
  deps: TurnDeps = realDeps,
  guards: Guards = defaultGuards,
): Promise<TurnResult> {
  let household: Address;
  try {
    household = await deps.verifySession(config, input.session);
  } catch {
    return { ok: false, reply: REPLIES.session };
  }
  const key = household.toLowerCase();
  if (!guards.turn.take(key)) return { ok: false, reply: REPLIES.tooMany };
  if (guards.busy.has(key)) return { ok: false, reply: REPLIES.busy };
  guards.busy.add(key);
  try {
    return await run(config, input.message.trim().slice(0, MAX_MESSAGE_CHARS), household, deps, guards);
  } finally {
    guards.busy.delete(key);
  }
}

async function run(config: AgentConfig, message: string, household: Address, deps: TurnDeps, guards: Guards): Promise<TurnResult> {
  const facts = await deps.readFacts(config, household);
  let plan = precheck(facts, message);
  let decision: unknown = null;
  if (!plan) {
    if (!guards.model.take()) return { ok: true, reply: REPLIES.crowded };
    const model = await deps.callModel(config, buildMessages(facts, message));
    if (!model.decision) return { ok: true, reply: REPLIES.unavailable };
    decision = model.decision;
    plan = checkDecision(model.decision, facts);
  }

  switch (plan.kind) {
    case "reply":
      return { ok: true, reply: plan.reply, action: "reply" };
    case "refuse": {
      const txHash = await record(config, guards, deps, facts, plan.code, decision);
      return { ok: true, reply: plan.reply, txHash, action: "refuse" };
    }
    case "exception": {
      if (!guards.request.take(facts.household) || !guards.chain.take()) return { ok: true, reply: REPLIES.alreadyAsked };
      const sent = await deps.agentCall(config, { functionName: "requestException", args: [facts.household, plan.amountWei, reasonHash(config, facts.household, message)] });
      return sent.success ? { ok: true, reply: REPLIES.requestSent, txHash: sent.txHash, action: "exception" } : { ok: true, reply: REPLIES.unavailable, txHash: sent.txHash };
    }
    case "grant": {
      if (guards.capUntil > deps.now()) return { ok: true, reply: REPLIES.dailyCap, action: "refuse" };
      if (!guards.chain.take()) return { ok: true, reply: REPLIES.crowded };
      const outcome = await deps.payGrant(config, facts.payer, facts.household, facts.grantWei);
      if (outcome.success) return { ok: true, reply: granted(facts.grantQor), txHash: outcome.txHash, action: "grant" };
      console.error(JSON.stringify({ event: "aiddrop.grant_refused", txHash: outcome.txHash, kind: outcome.refusal?.kind, code: outcome.refusal?.code }));
      if (outcome.refusal?.code === CAP_REACHED_CODE || outcome.refusal?.kind === "limit") guards.capUntil = nextUtcMidnight(deps.now());
      await record(config, guards, deps, facts, DECISION_CODES.chainRefused, { txHash: outcome.txHash, kind: outcome.refusal?.kind });
      const lowFloat = /insufficient balance/i.test(`${outcome.reason ?? ""} ${outcome.chainReason ?? ""}`);
      return { ok: true, reply: lowFloat ? REPLIES.floatLow : replyForAgentError(outcome.refusal), txHash: outcome.txHash, action: "refuse" };
    }
  }
}
