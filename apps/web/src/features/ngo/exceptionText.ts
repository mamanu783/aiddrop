import { signedText } from "@aiddrop/chain";
import type { Address } from "viem";

/** `aiddrop-v1|exception|9800|<campaign>|<household>|<amount>|<nonce>|<expiry>`, amount in wei. */
export function exceptionText(campaign: Address, household: Address, amountWei: bigint, nonce: bigint, expiry: bigint): string {
  return signedText("aiddrop-v1", "exception", [{ address: campaign }, { address: household }, { uint: amountWei }, { uint: nonce }, { uint: expiry }]);
}

/** `aiddrop-v1|pause|9800|<campaign>|<1 or 0>|<nonce>|<expiry>` */
export function pauseText(campaign: Address, paused: boolean, nonce: bigint, expiry: bigint): string {
  return signedText("aiddrop-v1", "pause", [{ address: campaign }, { literal: paused ? "1" : "0" }, { uint: nonce }, { uint: expiry }]);
}

/** A fresh nonce for an NGO approval: milliseconds plus randomness, so two tabs never collide. */
export function newNonce(): bigint {
  return BigInt(Date.now()) * 1_000_000n + BigInt(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000);
}
