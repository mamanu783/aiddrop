import { formatEther } from "viem";

import { InstructionRefused, relayException, relayPause, type ExceptionApproval, type PauseInstruction } from "./chain/instructions.js";
import type { AgentConfig } from "./config.js";
import { REPLIES, exceptionPaid } from "./replies.js";
import { type TurnResult } from "./turn.js";

export { ConfigError, loadConfig, type AgentConfig } from "./config.js";
export { REPLIES } from "./replies.js";
export type { SessionInput } from "./session.js";
export type { ExceptionApproval, PauseInstruction } from "./chain/instructions.js";
export { MAX_MESSAGE_CHARS, helpTurn, type TurnResult } from "./turn.js";
export { agentStatus } from "./status.js";
export { TOO_LARGE, allowCaller, readJson, reply, MAX_BODY_BYTES, resetCallerAllowances } from "./http.js";

function refusedReply(err: unknown): TurnResult {
  if (err instanceof InstructionRefused) {
    const reply = { used: REPLIES.approvalUsed, paused: REPLIES.approvalPaused, busy: REPLIES.crowded, reserve: REPLIES.overReserve, invalid: REPLIES.approvalInvalid, input: REPLIES.approvalInvalid }[err.reason];
    return { ok: false, reply };
  }
  throw err;
}

/** Relays an exception the NGO signed in QoreX. */
export async function approveException(config: AgentConfig, input: ExceptionApproval): Promise<TurnResult> {
  try {
    const sent = await relayException(config, input);
    return sent.success ? { ok: true, reply: exceptionPaid(formatEther(sent.amount)), txHash: sent.txHash } : { ok: false, reply: REPLIES.paymentFailed, txHash: sent.txHash };
  } catch (err) {
    return refusedReply(err);
  }
}

/** Relays the NGO's signed pause or resume. */
export async function instruct(config: AgentConfig, input: PauseInstruction): Promise<TurnResult> {
  try {
    const sent = await relayPause(config, input);
    if (!sent.success) return { ok: false, reply: REPLIES.paymentFailed, txHash: sent.txHash };
    return { ok: true, reply: input.paused ? "All payments are paused." : "Payments are open again.", txHash: sent.txHash };
  } catch (err) {
    return refusedReply(err);
  }
}
