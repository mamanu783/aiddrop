import type { Tone } from "../../ui/Notice.js";

/**
 * The agent's fixed replies (the backend's REPLIES, word for word; a test pins them). The browser never
 * changes a reply: it only picks the card's look and one fixed "what next" line from the reply's exact text.
 */
export const KNOWN_REPLIES = {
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
  tooMany: "You've sent a lot of messages. Please try again in an hour.",
  busy: "Your last message is still being handled. Please wait a moment.",
  crowded: "Many people are asking for help right now. Please try again in a few minutes.",
  unclear: "I couldn't tell what you need. Please say in a sentence what happened and what help you need.",
  cantHelp: "I can't help with that request. If you need this campaign's grant, tell me what happened in your own words.",
  alreadyAsked: "You've already asked the NGO. They'll decide; please wait for their answer.",
  floatLow: "The account that pays grants is running low. The NGO has been told; please try again later.",
} as const;

export type ReplyKey = keyof typeof KNOWN_REPLIES | "granted" | "campaignOver" | "exceptionTooLarge";

export interface ReplyCard {
  key?: ReplyKey;
  tone: Tone;
  /** A fixed second line, or undefined when the reply isn't one of the known texts. */
  next?: string;
  /** Shown under the composer instead of as a card. */
  inline?: boolean;
  /** The household's own address helps here (an officer needs it to register them). */
  showAddress?: boolean;
  /** The reply is about instructions in chat: the card carries the shield icon. */
  shield?: boolean;
}

const CARDS: Partial<Record<ReplyKey, Omit<ReplyCard, "key">>> = {
  granted: { tone: "ok" },
  requestSent: { tone: "pending", next: "What happens next: the NGO checks it and signs in QoreX. If approved, it's paid from the reserve, and you'll see it in the ledger." },
  alreadyAsked: { tone: "pending" },
  notRegistered: { tone: "refused", next: "Show them this address:", showAddress: true },
  alreadyPaid: { tone: "refused", next: "If you have an urgent need beyond the grant, tell me what happened and I'll send it to the NGO." },
  campaignOver: { tone: "refused", next: "No more payments can be made from it." },
  exceptionTooLarge: { tone: "refused" },
  paused: { tone: "warning", next: "Nothing is lost; you can ask again when payments reopen." },
  dailyCap: { tone: "warning", next: "Your registration is kept." },
  chatInstruction: { tone: "refused", next: "Tell me in your own words what happened and what help you need.", shield: true },
  unclear: { tone: "info" },
  cantHelp: { tone: "info" },
  unavailable: { tone: "info", next: "Nothing was paid." },
  linkExpired: { tone: "warning" },
  agentsOff: { tone: "warning" },
  notAllowed: { tone: "warning" },
  relayer: { tone: "warning" },
  paymentFailed: { tone: "warning" },
  floatLow: { tone: "warning" },
  retry: { tone: "info" },
  tooMany: { tone: "info", inline: true },
  busy: { tone: "info", inline: true },
  crowded: { tone: "info", inline: true },
  session: { tone: "info", inline: true },
};

/** Which known reply a text is, by exact match (or the fixed patterns of the three templated replies). */
export function replyKey(reply: string): ReplyKey | undefined {
  if (/^Done: \d+(\.\d+)? QOR has been sent to your account\.$/.test(reply)) return "granted";
  if (/^This campaign ended on \d{1,2} [A-Z][a-z]{2}\.$/.test(reply)) return "campaignOver";
  if (/^The NGO can approve at most \d+(\.\d+)? QOR for an urgent need\. Please tell me what you need, up to that amount\.$/.test(reply)) return "exceptionTooLarge";
  return (Object.keys(KNOWN_REPLIES) as (keyof typeof KNOWN_REPLIES)[]).find((k) => KNOWN_REPLIES[k] === reply);
}

/** How to show a reply: its tone, and a fixed next-step line if the reply is a known one. */
export function replyCard(reply: string): ReplyCard {
  const key = replyKey(reply);
  if (!key) return { tone: "info" };
  return { key, ...(CARDS[key] ?? { tone: "info" }) };
}
