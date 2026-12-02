import { fetchEvmWindow, openEvmWindowMsg } from "@qorechain/sdk";

import { ChainRefusal, refusalFromError } from "./refusals.js";
import type { AccountSigner } from "./signer.js";

/** What the chain allows in one window. */
export const MAX_WINDOW_BLOCKS = 17_280;
export const MAX_WINDOW_TXS = 1_000;
export const MAX_WINDOW_TARGETS = 16;

export type OwnWindow = Awaited<ReturnType<typeof fetchEvmWindow>>;
export type RenewalReason = "missing" | "expired" | "targets-changed" | "few-blocks" | "few-txs" | "little-value";

export interface RenewalThresholds {
  minBlocks: number;
  minTxs: number;
  /** uqor; a window counts each transaction's value plus its largest possible fee. */
  minValueUqor: bigint;
}

const DEFAULT_THRESHOLDS: RenewalThresholds = { minBlocks: 100, minTxs: 2, minValueUqor: 100_000n };

/** 1 to 16 distinct 0x addresses, lowercase. A window is never opened with no targets. */
export function checkTargets(targets: readonly string[]): string[] {
  if (targets.length === 0) throw new ChainRefusal("A window needs at least one allowed target.", "invalid-input");
  if (targets.length > MAX_WINDOW_TARGETS) throw new ChainRefusal(`A window allows at most ${MAX_WINDOW_TARGETS} targets.`, "invalid-input");
  const lower = targets.map((t) => {
    if (!/^0x[0-9a-fA-F]{40}$/.test(t)) throw new ChainRefusal(`"${t}" is not a 0x address.`, "invalid-input");
    return t.toLowerCase();
  });
  if (new Set(lower).size !== lower.length) throw new ChainRefusal("A target is listed twice.", "invalid-input");
  return lower;
}

/** Whether `window` must be replaced to serve `targets`, and why; reads nothing. */
export function renewalReason(window: OwnWindow, targets: readonly string[], thresholds: RenewalThresholds = DEFAULT_THRESHOLDS): RenewalReason | null {
  const wanted = checkTargets(targets);
  if (!window.found) return "missing";
  if (!window.live) return "expired";
  const have = new Set(window.allowedTargets.map((t) => t.toLowerCase()));
  if (window.nativeOnly || have.size !== wanted.length || !wanted.every((t) => have.has(t))) return "targets-changed";
  if (window.remainingBlocks < BigInt(thresholds.minBlocks)) return "few-blocks";
  if (window.remainingTxs < BigInt(thresholds.minTxs)) return "few-txs";
  if (window.remainingValue < thresholds.minValueUqor) return "little-value";
  return null;
}

/**
 * Opens a window on the account's own address, limited to `allowedTargets`, when it has none, it
 * ended, it is for other targets or it is nearly used up. A new window replaces the old one and
 * advances the account's EVM nonce.
 */
export async function ensureOwnWindow(input: {
  rest: string;
  account: AccountSigner;
  allowedTargets: readonly string[];
  blocks: number;
  maxTxs: number;
  maxValueUqor: bigint;
  thresholds?: RenewalThresholds;
}): Promise<{ renewed: RenewalReason | null; txHash?: string; window: OwnWindow }> {
  const targets = checkTargets(input.allowedTargets);
  if (!Number.isInteger(input.blocks) || input.blocks < 1 || input.blocks > MAX_WINDOW_BLOCKS) throw new ChainRefusal(`blocks must be 1 to ${MAX_WINDOW_BLOCKS}.`, "invalid-input");
  if (!Number.isInteger(input.maxTxs) || input.maxTxs < 1 || input.maxTxs > MAX_WINDOW_TXS) throw new ChainRefusal(`maxTxs must be 1 to ${MAX_WINDOW_TXS}.`, "invalid-input");
  if (input.maxValueUqor <= 0n) throw new ChainRefusal("maxValueUqor must be above zero.", "invalid-input");

  const current = await fetchEvmWindow({ rest: input.rest, address: input.account.address });
  const renewed = renewalReason(current, targets, input.thresholds);
  if (!renewed) return { renewed, window: current };

  const message = openEvmWindowMsg({ sender: input.account.address, blocks: input.blocks, maxTxs: input.maxTxs, maxValue: input.maxValueUqor.toString(), allowedTargets: targets });
  let tx;
  try {
    tx = await input.account.signAndBroadcast([message], "open agent window");
  } catch (err) {
    throw refusalFromError(err);
  }
  if (tx.code !== 0) throw refusalFromError({ code: tx.code, codespace: tx.codespace, rawLog: tx.rawLog ?? tx.raw_log });
  const window = await fetchEvmWindow({ rest: input.rest, address: input.account.address });
  return { renewed, txHash: tx.transactionHash ?? tx.txhash, window };
}
