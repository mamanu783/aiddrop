import { evmWindowStatus } from "@qorechain/evm";
import { toQorAddress } from "@aiddrop/chain";
import { getAddress } from "viem";

/** QoreChain testnet endpoints. The public REST and EVM endpoints allow any origin, so no proxy is used. */
export const REST_URL = "https://api-testnet.qore.host";
export const EXPLORER_URL = "https://explore.qore.network";
export const COSMOS_CHAIN_ID = "qorechain-diana";

export const txLink = (hash: string) => `${EXPLORER_URL}/tx/${hash}`;
export const addressLink = (address: string) => `${EXPLORER_URL}/address/${getAddress(address)}`;

async function getJson<T>(path: string): Promise<T | null> {
  const res = await fetch(`${REST_URL}${path}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`QoreChain REST answered HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** The account's native balance in uqor. */
export async function balanceUqor(address: string): Promise<bigint> {
  const body = await getJson<{ balances?: { denom: string; amount: string }[] }>(
    `/cosmos/bank/v1beta1/balances/${toQorAddress(address)}`,
  );
  return BigInt(body?.balances?.find((b) => b.denom === "uqor")?.amount ?? "0");
}

/** Whether the account has registered a post-quantum key (QoreX does this with its first transaction). */
export async function hasPqcKey(address: string): Promise<boolean> {
  const body = await getJson<{ found?: boolean }>(`/qorechain/pqc/v1/account/${toQorAddress(address)}`);
  return body?.found === true;
}

/** The account's EVM authorisation window. */
export function evmWindow(address: string) {
  return evmWindowStatus({ rest: REST_URL, address: toQorAddress(address) });
}

/** One payment the agent's linked key asked for from the payer account (`MsgExecuteEVM`). */
export interface AgentExecution {
  txHash: string;
  time: string;
  success: boolean;
  reason: string;
  to: string;
  valueWei: bigint;
  /** The household named by `payGrant(address)`, if that was the call. */
  household?: string;
}

const PAY_GRANT_SELECTOR = "6dd97ed5";
const PAGE_SIZE = 100;
const MAX_PAGES = 50;

function payGrantHousehold(dataBase64: string): string | undefined {
  const hex = Array.from(atob(dataBase64), (c) => c.charCodeAt(0).toString(16).padStart(2, "0")).join("");
  return hex.startsWith(PAY_GRANT_SELECTOR) && hex.length >= 8 + 64 ? getAddress(`0x${hex.slice(8 + 24, 8 + 64)}`) : undefined;
}

interface TxPage {
  total?: string;
  tx_responses?: {
    txhash: string;
    timestamp: string;
    tx: { body: { messages: { to?: string; value?: string; data?: string }[] } };
    events: { type: string; attributes: { key: string; value: string }[] }[];
  }[];
}

/**
 * The agent's executions against this campaign, newest first. They run inside a native transaction, so
 * their EVM events are not returned by `eth_getLogs`; the REST transaction search finds them by relayer
 * instead. Every page is read, executions that name another contract are left out, and a failed page
 * fails the whole read: a partial list is never returned as if it were the whole.
 */
export async function agentExecutions(agentAccount: string, campaign: string): Promise<{ items: AgentExecution[]; complete: boolean }> {
  const query = `message.action='/qorechain.abstractaccount.v1.MsgExecuteEVM' AND message.sender='${toQorAddress(agentAccount)}'`;
  const items: AgentExecution[] = [];
  let complete = true;
  for (let page = 1; ; page++) {
    const body = await getJson<TxPage>(`/cosmos/tx/v1beta1/txs?query=${encodeURIComponent(query)}&order_by=ORDER_BY_DESC&limit=${PAGE_SIZE}&page=${page}`);
    if (body === null) throw new Error("QoreChain's transaction search found nothing to answer with.");
    for (const t of body.tx_responses ?? []) {
      const msg = t.tx.body.messages[0] ?? {};
      if ((msg.to ?? "").toLowerCase() !== campaign.toLowerCase()) continue;
      const failed = t.events.find((e) => e.type === "abstractaccount_execution_failed");
      items.push({
        txHash: t.txhash,
        time: t.timestamp,
        success: !failed,
        reason: failed?.attributes.find((a) => a.key === "reason")?.value ?? "",
        to: msg.to ?? "",
        valueWei: BigInt(msg.value ?? "0"),
        household: msg.data ? payGrantHousehold(msg.data) : undefined,
      });
    }
    if (page * PAGE_SIZE >= Number(body.total ?? "0")) break;
    if (page >= MAX_PAGES) {
      complete = false;
      break;
    }
  }
  return { items, complete };
}
