/** Why the chain refused something the agent tried, as a short kind the code can switch on. */
export type RefusalKind = "limit" | "expired" | "disabled" | "not-allowed" | "stale-nonce" | "relayer-signature" | "invalid-input" | "chain";

/** A refusal or failure from the chain or from our own checks, with a sentence for people. */
export class ChainRefusal extends Error {
  constructor(
    message: string,
    readonly kind: RefusalKind,
    readonly code?: number,
    readonly codespace?: string,
  ) {
    super(message);
    this.name = "ChainRefusal";
  }
}

// The codes the network registers for agent payments, and the text a refusal's reason ends with.
const KNOWN = [
  { codespace: "abstractaccount", code: 5, kind: "limit", chainText: "spending limit exceeded", sentence: "The payment is over the agent's spending limit." },
  { codespace: "abstractaccount", code: 6, kind: "expired", chainText: "session key expired", sentence: "The agent's link has expired. The account's owner must link the agent key again." },
  { codespace: "abstractaccount", code: 9, kind: "disabled", chainText: "abstract account module is disabled", sentence: "Agents are switched off on this network." },
  { codespace: "abstractaccount", code: 10, kind: "not-allowed", chainText: "authenticator not permitted for this action", sentence: "The agent is not allowed to make this call." },
  { codespace: "abstractaccount", code: 11, kind: "stale-nonce", chainText: "authenticator signature replay binding mismatch", sentence: "The agent's request used a stale nonce." },
  { codespace: "pqc", code: 21, kind: "relayer-signature", chainText: "hybrid PQC signature verification failed", sentence: "The relayer's own signature was refused." },
] as const;

/** Turns a chain code and reason into a {@link ChainRefusal}; by code and codespace first, then by the reason's registered text. */
export function refusalFrom(input: { code?: number; codespace?: string; reason?: string; cause?: unknown }): ChainRefusal {
  const text = input.reason ?? "";
  const known = KNOWN.find((k) => k.code === input.code && k.codespace === input.codespace) ?? KNOWN.find((k) => text.includes(k.chainText));
  if (known) return new ChainRefusal(known.sentence, known.kind, known.code, known.codespace);
  const label = input.code ? ` (code ${input.code}${input.codespace ? `, ${input.codespace}` : ""})` : "";
  return new ChainRefusal(`The chain refused the agent's transaction${label}: ${text || "no reason given"}`, "chain", input.code, input.codespace);
}

/** Anything a signer or the SDK throws, as a {@link ChainRefusal}. */
export function refusalFromError(err: unknown): ChainRefusal {
  if (err instanceof ChainRefusal) return err;
  const e = (err ?? {}) as { code?: unknown; codespace?: unknown; rawLog?: unknown; message?: unknown };
  const reason = [e.rawLog, e.message].filter((v): v is string => typeof v === "string").join(" ");
  return refusalFrom({
    code: typeof e.code === "number" ? e.code : undefined,
    codespace: typeof e.codespace === "string" ? e.codespace : undefined,
    reason: reason || String(err),
  });
}
