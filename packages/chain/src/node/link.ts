import { linkAuthenticatorMsgs, signAuthenticatorLinkPhantom, type AuthenticatorWallet } from "@qorechain/sdk";

import { ChainRefusal, refusalFromError } from "./refusals.js";
import type { AccountSigner } from "./signer.js";

/** The longest link the chain accepts, measured from the block time of the link. */
export const MAX_LINK_SECONDS = 2_592_000;

export interface LinkRule {
  /** The one contract the key may call. */
  contract: string;
  /** The function selectors it may call there, each `0x` and 8 hex digits. */
  selectors: readonly string[];
  perTxUqor: bigint;
  dailyUqor: bigint;
  /** Unix seconds, at most 30 days away. */
  expiryUnix: number;
  label?: string;
}

/** Checks a rule and returns what goes on chain: `contract/selector` pairs and the limits. */
export function checkLinkRule(rule: LinkRule, nowUnix = Math.floor(Date.now() / 1000)): { allowedEvmCalls: string[] } {
  if (rule.perTxUqor <= 0n || rule.dailyUqor <= 0n) throw new ChainRefusal("The rule needs a per-payment and a daily limit above zero.", "invalid-input");
  if (rule.perTxUqor > rule.dailyUqor) throw new ChainRefusal("The per-payment limit can't be above the daily limit.", "invalid-input");
  if (!/^0x[0-9a-fA-F]{40}$/.test(rule.contract)) throw new ChainRefusal(`"${rule.contract}" is not a 0x contract address.`, "invalid-input");
  if (rule.selectors.length === 0) throw new ChainRefusal("The rule must allow at least one function.", "invalid-input");
  const allowedEvmCalls = [
    ...new Set(
      rule.selectors.map((s) => {
        if (!/^0x[0-9a-fA-F]{8}$/.test(s)) throw new ChainRefusal(`"${s}" is not a function selector.`, "invalid-input");
        return `${rule.contract.toLowerCase()}/${s.toLowerCase()}`;
      }),
    ),
  ];
  if (rule.expiryUnix <= nowUnix) throw new ChainRefusal("The link's expiry must be in the future.", "invalid-input");
  if (rule.expiryUnix - nowUnix > MAX_LINK_SECONDS) throw new ChainRefusal("The link's expiry is more than 30 days away, which the chain refuses.", "invalid-input");
  return { allowedEvmCalls };
}

/**
 * Links the agent key to the owner's account for `evm`, with the rule, in one transaction the owner
 * signs. The rule replaces every rule the account had. Stops unless agents are enabled on the network.
 */
export async function linkKey(input: { rest: string; chainId: string; owner: AccountSigner; agentKey: AuthenticatorWallet; rule: LinkRule; memo?: string }) {
  const { allowedEvmCalls } = checkLinkRule(input.rule);
  const config = await fetch(`${input.rest.replace(/\/+$/, "")}/qorechain/abstractaccount/v1/config`);
  if (!config.ok) throw new ChainRefusal(`The agent module's settings couldn't be read (HTTP ${config.status}).`, "chain");
  if (((await config.json()) as { config?: { enabled?: unknown } }).config?.enabled !== true) {
    throw new ChainRefusal("Agents are switched off on this network.", "disabled", 9, "abstractaccount");
  }
  const proof = await signAuthenticatorLinkPhantom({ chainId: input.chainId, account: input.owner.address, wallet: input.agentKey });
  const messages = linkAuthenticatorMsgs({
    owner: input.owner.address,
    chainId: input.chainId,
    ...proof,
    permissions: ["evm"],
    expiryUnix: BigInt(input.rule.expiryUnix),
    label: input.rule.label ?? "agent",
    spendingRule: {
      id: "agent",
      enabled: true,
      perTxLimit: input.rule.perTxUqor.toString(),
      dailyLimit: input.rule.dailyUqor.toString(),
      allowedDenoms: ["uqor"],
      allowedEvmCalls,
    },
  });
  let tx;
  try {
    tx = await input.owner.signAndBroadcast(messages, input.memo ?? "link agent");
  } catch (err) {
    throw refusalFromError(err);
  }
  if (tx.code !== 0) throw refusalFromError({ code: tx.code, codespace: tx.codespace, rawLog: tx.rawLog ?? tx.raw_log });
  return { txHash: tx.transactionHash ?? tx.txhash ?? "", expiryUnix: BigInt(input.rule.expiryUnix), allowedEvmCalls };
}

