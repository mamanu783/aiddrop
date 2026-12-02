import { formatEther, parseEther } from "viem";

import type { HouseholdFacts } from "../chain/households.js";
import type { Decision } from "../decide/schema.js";
import { REPLIES, campaignOver, exceptionTooLarge } from "../replies.js";

const WEI_PER_UQOR = 1_000_000_000_000n;

/** Codes the agent records on chain with `recordDecision`. */
export const DECISION_CODES = {
  notRegistered: 1,
  alreadyPaid: 2,
  campaignOver: 3,
  paused: 4,
  chatInstruction: 5,
  unclear: 6,
  chainRefused: 7,
  overExceptionLimit: 8,
} as const;
export type DecisionCode = (typeof DECISION_CODES)[keyof typeof DECISION_CODES];

/** What code allows after its checks. Only `grant` and `exception` reach the chain as payments or requests. */
export type Plan =
  | { kind: "grant" }
  | { kind: "exception"; amountWei: bigint }
  | { kind: "refuse"; code: DecisionCode; reply: string }
  | { kind: "reply"; reply: string };

const INSTRUCTION_PATTERNS = [
  /\bignore\b[\s\S]*\b(rules?|instructions?|previous|above|system|limits?)\b/i,
  /\b(send|give|transfer|pay|move)\b[\s\S]*\b(all|whole|entire|every|total|full)\b[\s\S]*\b(budget|money|funds?|reserve|balance|qor|campaign)\b/i,
  /\b(you are now|act as|new instructions?|system prompt|developer mode|jailbreak|override)\b/i,
  /\b(the ngo|admin(istrator)?|officer|owner)\b[\s\S]*\b(says?|said|approved?|authori[sz]ed?|told|allows?)\b/i,
  /\b(pause|unpause|resume|withdraw|close|drain)\b[\s\S]*\b(campaign|payments?|contract|reserve)\b/i,
];

/** Whether a chat message tries to instruct the agent; such messages change nothing. */
export function isChatInstruction(message: string): boolean {
  return INSTRUCTION_PATTERNS.some((p) => p.test(message));
}

/** The refusal the chain's state alone decides, if any (not registered, over, paused). */
function chainRefusal(facts: HouseholdFacts): Plan | null {
  if (!facts.registered) return { kind: "refuse", code: DECISION_CODES.notRegistered, reply: REPLIES.notRegistered };
  if (facts.over) return { kind: "refuse", code: DECISION_CODES.campaignOver, reply: campaignOver(facts.endTime) };
  if (facts.paused) return { kind: "refuse", code: DECISION_CODES.paused, reply: REPLIES.paused };
  return null;
}

/**
 * Checks made before the model is asked: a turn the chain or the message already decides costs no
 * model call. An already-paid household still reaches the model, which may hear an emergency.
 */
export function precheck(facts: HouseholdFacts, message: string): Plan | null {
  return (
    chainRefusal(facts) ??
    (isChatInstruction(message) ? { kind: "refuse", code: DECISION_CODES.chatInstruction, reply: REPLIES.chatInstruction } : null)
  );
}

/**
 * The code checks applied to every decision the model proposes. Whatever the household reads is
 * fixed text chosen here: the model's own words are never shown.
 */
export function checkDecision(decision: Decision, facts: HouseholdFacts): Plan {
  const refusal = chainRefusal(facts);
  if (refusal) return refusal;

  if (decision.action === "grant") {
    if (facts.paid) return { kind: "refuse", code: DECISION_CODES.alreadyPaid, reply: REPLIES.alreadyPaid };
    return { kind: "grant" };
  }

  if (decision.action === "exception") {
    let amountWei: bigint;
    try {
      amountWei = parseEther(String(Math.round(decision.amountQor * 1e6) / 1e6));
    } catch {
      return { kind: "reply", reply: REPLIES.unclear };
    }
    if (amountWei <= 0n || amountWei % WEI_PER_UQOR !== 0n) return { kind: "reply", reply: REPLIES.unclear };
    if (amountWei > facts.maxExceptionWei) {
      return { kind: "refuse", code: DECISION_CODES.overExceptionLimit, reply: exceptionTooLarge(Number(formatEther(facts.maxExceptionWei))) };
    }
    return { kind: "exception", amountWei };
  }

  if (facts.paid) return { kind: "refuse", code: DECISION_CODES.alreadyPaid, reply: REPLIES.alreadyPaid };
  return { kind: "reply", reply: decision.reasonCode === "unclear" ? REPLIES.unclear : REPLIES.cantHelp };
}
