/** The model's decision, in one fixed format. The model only proposes; code checks every field. */
export const ACTIONS = ["grant", "exception", "refuse"] as const;
export const REASON_CODES = ["eligible", "already_paid", "not_registered", "emergency", "unclear"] as const;
export const MAX_REPLY_CHARS = 600;

export type DecisionAction = (typeof ACTIONS)[number];
export type ReasonCode = (typeof REASON_CODES)[number];

export interface Decision {
  action: DecisionAction;
  /** Used only for an exception request: the QOR the household asks for. */
  amountQor: number;
  reasonCode: ReasonCode;
  /** A short reply to the household, in plain English. */
  reply: string;
}

/** JSON-schema text of the format, shown to the model. */
export const DECISION_FORMAT = `{"action": "grant" | "exception" | "refuse", "amountQor": number, "reasonCode": "eligible" | "already_paid" | "not_registered" | "emergency" | "unclear", "reply": string}`;

/** Parses and checks a model answer; returns null for anything that is not exactly a decision. */
export function parseDecision(content: string): Decision | null {
  let value: unknown;
  try {
    value = JSON.parse(content.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const d = value as Record<string, unknown>;
  if (!ACTIONS.includes(d.action as DecisionAction)) return null;
  if (!REASON_CODES.includes(d.reasonCode as ReasonCode)) return null;
  const amount = d.amountQor === undefined || d.amountQor === null ? 0 : d.amountQor;
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) return null;
  if (typeof d.reply !== "string" || d.reply.trim().length === 0 || d.reply.length > MAX_REPLY_CHARS) return null;
  return { action: d.action as DecisionAction, amountQor: amount, reasonCode: d.reasonCode as ReasonCode, reply: d.reply.trim() };
}
