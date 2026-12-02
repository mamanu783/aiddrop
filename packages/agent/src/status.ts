import { fetchAuthenticators, fetchEvmWindow, fetchSpendingRules } from "@qorechain/sdk";
import { toQorAddress } from "@aiddrop/chain";
import type { Address } from "viem";

import { agentAccount, agentKey } from "./chain/actions.js";
import { campaignAbi, publicClient } from "./chain/households.js";
import type { AgentConfig } from "./config.js";

const CACHE_MS = 15_000;
let cached: { at: number; value: Promise<AgentStatus> } | undefined;

type Balances = { balances?: { denom: string; amount: string }[] };

async function balanceUqor(rest: string, qor1: string): Promise<string> {
  const res = await fetch(`${rest}/cosmos/bank/v1beta1/balances/${qor1}`);
  if (!res.ok) throw new Error(`The balance of an account couldn't be read (HTTP ${res.status}).`);
  return ((await res.json()) as Balances).balances?.find((b) => b.denom === "uqor")?.amount ?? "0";
}

interface LinkEntry {
  pubkeyHex: string;
  revoked: boolean;
  expiryUnix: bigint | number | string;
  permissions: string[];
}

/**
 * The agent key's live link on the payer account: not revoked, not expired, the latest expiry if there
 * are several (a re-link leaves the older entries behind). `several` is true when more than one is live.
 */
export function pickLink<T extends LinkEntry>(links: T[], keyHex: string, nowUnix: number): { link: T | undefined; several: boolean } {
  const live = links.filter((l) => l.pubkeyHex.toLowerCase().replace(/^0x/, "") === keyHex.toLowerCase() && !l.revoked && BigInt(l.expiryUnix) > BigInt(nowUnix));
  live.sort((a, b) => (BigInt(b.expiryUnix) > BigInt(a.expiryUnix) ? 1 : -1));
  return { link: live[0], several: live.length > 1 };
}

async function read(config: AgentConfig) {
  const acc = await agentAccount(config);
  const client = publicClient(config);
  const [ngo, payer] = await Promise.all([
    client.readContract({ address: config.campaign, abi: campaignAbi, functionName: "ngo" }),
    client.readContract({ address: config.campaign, abi: campaignAbi, functionName: "payer" }),
  ]);
  const payerNative = toQorAddress(payer);
  const pub = agentKey(config).publicKey;
  const keyHex = Buffer.from(pub instanceof Uint8Array ? pub : pub.toBytes()).toString("hex");
  const [links, rules, window, agentBalance, payerBalance] = await Promise.all([
    fetchAuthenticators({ rest: config.rest, address: payerNative }),
    fetchSpendingRules({ rest: config.rest, address: payerNative }),
    fetchEvmWindow({ rest: config.rest, address: acc.cosmos }),
    balanceUqor(config.rest, acc.cosmos),
    balanceUqor(config.rest, payerNative),
  ]);
  const { link, several } = pickLink(links, keyHex, Math.floor(Date.now() / 1000));
  const rule = rules.rules.find((r) => r.enabled);
  const status = {
    agentAccount: acc.evm,
    agentKey: `0x${keyHex}`,
    ngo: ngo as Address,
    payer: payer as Address,
    link: link ? { expiryUnix: String(link.expiryUnix), permissions: link.permissions } : null,
    severalLinks: several,
    rule: rule ? { perTxUqor: rule.perTxLimit, dailyUqor: rule.dailyLimit, allowedEvmCalls: rule.allowedEvmCalls } : null,
    window: window.found
      ? { live: window.live, remainingBlocks: String(window.remainingBlocks), remainingTxs: String(window.remainingTxs), allowedTargets: window.allowedTargets }
      : null,
    agentBalanceUqor: agentBalance,
    payerBalanceUqor: payerBalance,
  };
  return JSON.parse(JSON.stringify(status, (_key, value) => (typeof value === "bigint" ? value.toString() : value))) as typeof status;
}

export type AgentStatus = Awaited<ReturnType<typeof read>>;

/**
 * Public facts about the agent for the dashboards: the payer account's rule and link expiry, the
 * agent's window and the two balances. Read at most once every 15 seconds; a failed read is never kept.
 */
export function agentStatus(config: AgentConfig): Promise<AgentStatus> {
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  const value = read(config);
  cached = { at: Date.now(), value };
  value.catch(() => {
    if (cached?.value === value) cached = undefined;
  });
  return value;
}
