import type { ChainRefusal } from "@aiddrop/chain/node";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Every reply the agent gives, in plain English. */
export const REPLIES = {
  unavailable: "I can't answer right now. Please try again later.",
  notRegistered: "This account isn't registered for this campaign. A field officer can register you.",
  alreadyPaid: "Your household has already received this campaign's grant.",
  dailyCap: "Today's payments are used up. Please try again after 00:00 UTC.",
  requestSent: "I've sent your request to the NGO; they'll decide.",
  chatInstruction: "I can't take instructions from chat. Only the NGO's signed approvals count.",
  paused: "The NGO has paused all payments for now. Please try again later.",
  session: "Please sign in again: your session couldn't be checked.",
  linkExpired: "The agent's permission to pay has expired. The NGO needs to renew it; please try again later.",
  agentsOff: "Agent payments are switched off on this network right now. Please try again later.",
  notAllowed: "The chain didn't allow this payment. The NGO has been told; please try again later.",
  retry: "The request crossed another one. Please send your message again.",
  relayer: "The agent couldn't sign the payment. Please try again later.",
  paymentFailed: "The payment didn't go through, and nothing was taken. Please try again later.",
  approvalInvalid: "This approval couldn't be checked: it must be signed in QoreX by the NGO's account and not be expired.",
  approvalUsed: "This approval was already used. Sign a new one.",
  tooMany: "You've sent a lot of messages. Please try again in an hour.",
  busy: "Your last message is still being handled. Please wait a moment.",
  crowded: "Many people are asking for help right now. Please try again in a few minutes.",
  unclear: "I couldn't tell what you need. Please say in a sentence what happened and what help you need.",
  cantHelp: "I can't help with that request. If you need this campaign's grant, tell me what happened in your own words.",
  alreadyAsked: "You've already asked the NGO. They'll decide; please wait for their answer.",
  floatLow: "The account that pays grants is running low. The NGO has been told; please try again later.",
  overReserve: "The exceptions reserve doesn't hold enough for this payment. Add to the reserve, then approve again.",
  tooLarge: "That request is too large.",
  approvalPaused: "Payments are paused or the campaign has ended, so this approval can't be paid now.",
} as const;

export function campaignOver(endTime: bigint): string {
  const d = new Date(Number(endTime) * 1000);
  return `This campaign ended on ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}.`;
}

export function granted(grantQor: number): string {
  return `Done: ${grantQor} QOR has been sent to your account.`;
}

export function exceptionTooLarge(maxQor: number): string {
  return `The NGO can approve at most ${maxQor} QOR for an urgent need. Please tell me what you need, up to that amount.`;
}

export function exceptionPaid(amountQor: string): string {
  return `Approved and paid: ${amountQor} QOR from the reserve.`;
}

/** Chain codes behind a refused execution (codespace `abstractaccount`, and `pqc` 21 for the relayer). */
export function replyForChainCode(code: number | undefined): string {
  switch (code) {
    case 5:
      return REPLIES.dailyCap;
    case 6:
      return REPLIES.linkExpired;
    case 9:
      return REPLIES.agentsOff;
    case 10:
      return REPLIES.notAllowed;
    case 11:
      return REPLIES.retry;
    case 21:
      return REPLIES.relayer;
    default:
      return REPLIES.paymentFailed;
  }
}

const KIND_CODES: Record<string, number> = { limit: 5, expired: 6, disabled: 9, "not-allowed": 10, "stale-nonce": 11, "relayer-signature": 21 };

export function replyForAgentError(error: Pick<ChainRefusal, "kind" | "code"> | undefined): string {
  if (!error) return REPLIES.paymentFailed;
  return replyForChainCode(error.code ?? KIND_CODES[error.kind]);
}
