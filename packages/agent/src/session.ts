import type { MessageSignature } from "@qorechain/qoresign";
import { signedText } from "@aiddrop/chain";
import { checkSignedInstruction } from "@aiddrop/chain/node";
import { getAddress, isAddress, type Address } from "viem";

import type { AgentConfig } from "./config.js";

export interface SessionInput {
  household: string;
  nonce: string;
  expiry: string;
  /** The object QoreX's `signArbitrary` returned for the session text. */
  signature: unknown;
}

/** `aiddrop-v1|session|9800|<campaign>|<household>|<nonce>|<expiry>` */
export function sessionText(campaign: Address, household: Address, nonce: bigint, expiry: bigint): string {
  return signedText("aiddrop-v1", "session", [{ address: campaign }, { address: household }, { uint: nonce }, { uint: expiry }]);
}

/** The longest session the backend accepts: the app asks for 12 hours; a minute of clock difference is allowed. */
export const MAX_SESSION_SECONDS = 12 * 3600 + 60;

/** A QoreX signature object with both layers, as `verifyMessageWithChain` takes it. */
export function asMessageSignature(value: unknown): MessageSignature | null {
  const s = value as Partial<MessageSignature> | null;
  if (!s || typeof s !== "object") return null;
  if (typeof s.classical?.publicKey !== "string" || typeof s.classical?.signature !== "string") return null;
  if (typeof s.pq?.signature !== "string") return null;
  return s as MessageSignature;
}

/**
 * Checks the household's signed session text for this campaign: both signature layers against the
 * household's registered ML-DSA-87 key, and an expiry in the future. Returns the household's address.
 */
export async function verifySession(config: AgentConfig, input: SessionInput, verify?: Parameters<typeof checkSignedInstruction>[0]["verify"]): Promise<Address> {
  if (!isAddress(input.household) || !/^\d{1,30}$/.test(input.nonce) || !/^\d{1,12}$/.test(input.expiry)) {
    throw new Error("The session is malformed.");
  }
  if (BigInt(input.expiry) > BigInt(Math.floor(Date.now() / 1000) + MAX_SESSION_SECONDS)) {
    throw new Error("The session lasts longer than a session may.");
  }
  const signature = asMessageSignature(input.signature);
  if (!signature) throw new Error("The session signature is malformed.");
  const household = getAddress(input.household);
  await checkSignedInstruction({
    rest: config.rest,
    chainId: config.chainId,
    signer: household,
    text: sessionText(config.campaign, household, BigInt(input.nonce), BigInt(input.expiry)),
    signature,
    app: "aiddrop-v1",
    action: "session",
    verify,
  });
  return household;
}
