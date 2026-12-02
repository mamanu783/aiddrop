import type { MessageSignature } from "@qorechain/qoresign";
import { verifyMessageWithChain } from "@qorechain/qoresign/network";

import { toQorAddress } from "../address.js";
import { EVM_CHAIN_ID, checkSignableText } from "../text.js";
import { ChainRefusal } from "./refusals.js";

type Verify = (opts: { rest: string; chainId: string; signer: string; data: string; signature: MessageSignature; requirePq?: boolean }) => Promise<{ possessionProven: boolean }>;

export interface SignedInstruction {
  signer: string;
  app: string;
  action: string;
  /** Every field after the chain id, the expiry (the last) included. */
  fields: string[];
  expiryUnix: bigint;
}

/**
 * Checks a text a person signed in QoreX: both signature layers against the key the signer has
 * registered on chain (proof of possession required), then the app, the action, chain 9800, and an
 * expiry in the future. The caller checks the nonce is unused and bounds how far ahead the expiry may be.
 */
export async function checkSignedInstruction(input: {
  rest: string;
  chainId: string;
  signer: string;
  text: string;
  signature: MessageSignature;
  app: string;
  action: string;
  nowUnix?: number;
  verify?: Verify;
}): Promise<SignedInstruction> {
  try {
    checkSignableText(input.text);
  } catch (err) {
    throw new ChainRefusal((err as Error).message, "invalid-input");
  }
  const signer = toQorAddress(input.signer);
  const verify = input.verify ?? (verifyMessageWithChain as Verify);
  let proven: boolean;
  try {
    ({ possessionProven: proven } = await verify({ rest: input.rest, chainId: input.chainId, signer, data: input.text, signature: input.signature, requirePq: true }));
  } catch (err) {
    throw new ChainRefusal("The signature does not check out against the signer's key on chain.", "not-allowed");
  }
  if (!proven) throw new ChainRefusal("The signer's post-quantum key has no proof of possession on chain.", "not-allowed");

  const [app, action, chain, ...fields] = input.text.split("|");
  if (app !== input.app || action !== input.action) throw new ChainRefusal("The signed text is for another app or action.", "not-allowed");
  if (chain !== EVM_CHAIN_ID) throw new ChainRefusal(`The signed text is for chain ${chain}, not ${EVM_CHAIN_ID}.`, "not-allowed");
  const expiry = fields.at(-1);
  if (expiry === undefined || !/^\d+$/.test(expiry)) throw new ChainRefusal("The signed text has no expiry where one is expected.", "invalid-input");
  const expiryUnix = BigInt(expiry);
  if (expiryUnix <= BigInt(input.nowUnix ?? Math.floor(Date.now() / 1000))) throw new ChainRefusal("The signed text has expired.", "expired");
  return { signer, app: app!, action: action!, fields, expiryUnix };
}
