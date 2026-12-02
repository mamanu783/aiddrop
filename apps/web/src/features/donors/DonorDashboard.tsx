import { useQuery } from "@tanstack/react-query";
import { formatEther, type Address, type Hex, type Log } from "viem";
import { usePublicClient, useReadContracts } from "wagmi";

import { CAMPAIGN_ADDRESS, DEPLOY_BLOCK, REGISTRY_ADDRESS, campaignAbi, registryAbi } from "../../chain/generated/contracts.js";
import { agentExecutions, txLink } from "../../chain/rest.js";
import { chainCodeMessage } from "../../ui/refusals.js";
import { AddressFull } from "../../ui/AddressFull.js";
import { Notice } from "../../ui/Notice.js";

const LOG_SPAN = 10_000n;

/** Decision codes recorded on chain by the agent account. */
export const DECISION_CODES: Record<number, string> = {
  1: "not registered",
  2: "already paid",
  3: "campaign over",
  4: "payments paused",
  5: "instruction in chat",
  6: "unclear request",
  7: "payment refused by the chain",
  8: "asked for more than an exception allows",
};

/** The campaign's settings and totals. */
export function useCampaign() {
  const c = { address: CAMPAIGN_ADDRESS, abi: campaignAbi } as const;
  const { data, refetch } = useReadContracts({
    contracts: [
      { ...c, functionName: "ngo" },
      { ...c, functionName: "grantSize" },
      { ...c, functionName: "endTime" },
      { ...c, functionName: "reserve" },
      { ...c, functionName: "paused" },
      { ...c, functionName: "totalPaid" },
      { ...c, functionName: "exceptionsPaid" },
      { ...c, functionName: "agentAccount" },
      { ...c, functionName: "maxException" },
    ],
    query: { refetchInterval: 15_000 },
  });
  const v = (i: number) => data?.[i]?.result;
  return {
    loaded: data !== undefined,
    ngo: v(0) as Address | undefined,
    grantSize: v(1) as bigint | undefined,
    endTime: v(2) as bigint | undefined,
    reserve: v(3) as bigint | undefined,
    paused: v(4) as boolean | undefined,
    totalPaid: v(5) as bigint | undefined,
    exceptionsPaid: v(6) as bigint | undefined,
    agentAccount: v(7) as Address | undefined,
    maxException: v(8) as bigint | undefined,
    refetch,
  };
}

export type CampaignLog = Log & { eventName: string; args: Record<string, unknown> };

/** Every event of the campaign and the registry since deployment, read in spans the RPC accepts. */
export function useCampaignEvents() {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["campaign-events", CAMPAIGN_ADDRESS],
    enabled: Boolean(client),
    refetchInterval: 20_000,
    queryFn: async () => {
      const latest = await client!.getBlockNumber();
      const spans: [bigint, bigint][] = [];
      for (let from = DEPLOY_BLOCK; from <= latest; from += LOG_SPAN) spans.push([from, from + LOG_SPAN - 1n > latest ? latest : from + LOG_SPAN - 1n]);
      const logs: CampaignLog[] = [];
      for (let i = 0; i < spans.length; i += 6) {
        const batch = await Promise.all(
          spans.slice(i, i + 6).flatMap(([fromBlock, toBlock]) => [
            client!.getContractEvents({ address: CAMPAIGN_ADDRESS, abi: campaignAbi, fromBlock, toBlock }),
            client!.getContractEvents({ address: REGISTRY_ADDRESS, abi: registryAbi, fromBlock, toBlock }),
          ]),
        );
        logs.push(...(batch.flat() as unknown as CampaignLog[]));
      }
      return logs.sort((a, b) => Number((a.blockNumber ?? 0n) - (b.blockNumber ?? 0n)));
    },
  });
}

interface AgentStatus {
  ok: boolean;
  agentAccount?: string;
  payer?: string;
  payerBalanceUqor?: string;
  link?: { expiryUnix: string } | null;
  severalLinks?: boolean;
  rule?: { perTxUqor: string; dailyUqor: string; allowedEvmCalls: string[] } | null;
  window?: { live: boolean; remainingBlocks: string; remainingTxs: string } | null;
  agentBalanceUqor?: string;
}

/** The agent's chain-enforced limits, from the backend's public status route. */
function useAgentStatus() {
  return useQuery({
    queryKey: ["agent-status"],
    refetchInterval: 60_000,
    queryFn: async () => {
      const res = await fetch("/api/status");
      if (!res.ok) throw new Error(`status ${res.status}`);
      return (await res.json()) as AgentStatus;
    },
  });
}

const uqor = (v?: string) => (v === undefined ? "…" : `${Number(v) / 1e6} QOR`);

function AgentLimits() {
  const { data, error } = useAgentStatus();
  if (error || (data && !data.ok)) return <p>The agent's status can't be read right now.</p>;
  if (!data) return <p>Reading the agent's limits…</p>;
  return (
    <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "0.3rem 1rem" }}>
      <dt>Spends from</dt>
      <dd>{data.payer ? <AddressFull address={data.payer} /> : "…"} ({uqor(data.payerBalanceUqor)} in this account: the most the agent could ever move)</dd>
      <dt>Per payment</dt>
      <dd>{data.rule ? uqor(data.rule.perTxUqor) : "no rule: the agent can't pay"}</dd>
      <dt>Per day (UTC)</dt>
      <dd>{data.rule ? uqor(data.rule.dailyUqor) : "…"}</dd>
      <dt>May call</dt>
      <dd>{data.rule ? <code>{data.rule.allowedEvmCalls.join(", ")}</code> : "…"} (payGrant on this campaign only)</dd>
      <dt>Permission expires</dt>
      <dd>
        {data.link ? new Date(Number(data.link.expiryUnix) * 1000).toUTCString() : "not linked"}
        {data.severalLinks ? " (the agent key has more than one live link: the NGO should revoke and link again)" : ""}
      </dd>
      <dt>Agent's own window</dt>
      <dd>{data.window ? `${data.window.live ? "open" : "closed"}: ${data.window.remainingBlocks} blocks, ${data.window.remainingTxs} transactions left` : "none"}</dd>
      <dt>Agent account</dt>
      <dd>{data.agentAccount ? <AddressFull address={data.agentAccount} /> : "…"} ({uqor(data.agentBalanceUqor)} for fees)</dd>
    </dl>
  );
}

const qor = (wei?: bigint) => (wei === undefined ? "…" : `${formatEther(wei)} QOR`);

function TxLink({ hash }: { hash?: Hex | null }) {
  return hash ? (
    <a href={txLink(hash)} target="_blank" rel="noreferrer">
      transaction
    </a>
  ) : null;
}

/** The grants the agent's linked key paid or tried to pay, read from the chain's transaction index. */
export function useAgentExecutions(agentAccount?: Address) {
  return useQuery({
    queryKey: ["agent-executions", agentAccount, CAMPAIGN_ADDRESS],
    enabled: Boolean(agentAccount),
    refetchInterval: 20_000,
    queryFn: () => agentExecutions(agentAccount!, CAMPAIGN_ADDRESS),
  });
}

const refusedBecause = (reason: string) => {
  if (/spending limit exceeded/.test(reason)) return /daily/.test(reason) ? chainCodeMessage(5) : "over the per-payment cap";
  if (/expired/.test(reason)) return chainCodeMessage(6);
  if (/not permitted|permission denied/.test(reason)) return "a call the agent's rule doesn't allow";
  return "refused by the chain or the contract";
};

export function DonorDashboard() {
  const campaign = useCampaign();
  const events = useCampaignEvents();
  const executions = useAgentExecutions(campaign.agentAccount);
  const paidGrants = (executions.data?.items ?? []).filter((x) => x.success && x.household);
  const refusedGrants = (executions.data?.items ?? []).filter((x) => !x.success);
  const unreadable = Boolean(events.error);
  const logs = events.data ?? [];
  const of = (name: string) => logs.filter((l) => l.eventName === name);
  const registered = of("Registered");

  return (
    <section>
      <h1>Flood relief campaign</h1>
      <p>
        AidDrop pays a fixed grant to households a field officer has checked. An AI agent answers requests, but only inside
        limits QoreChain enforces: it can call nothing except <code>payGrant</code>, one grant per household, within a daily cap.
        Everything below is read from the chain and holds no names or ID numbers.
      </p>
      <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "0.3rem 1rem" }}>
        <dt>Grant per household</dt>
        <dd>{qor(campaign.grantSize)}</dd>
        <dt>Paid in grants</dt>
        <dd>{qor(campaign.totalPaid)}</dd>
        <dt>Paid in exceptions</dt>
        <dd>{qor(campaign.exceptionsPaid)}</dd>
        <dt>Exceptions reserve</dt>
        <dd>{qor(campaign.reserve)}</dd>
        <dt>Ends</dt>
        <dd>{campaign.endTime ? new Date(Number(campaign.endTime) * 1000).toUTCString() : "…"}</dd>
        <dt>Payments</dt>
        <dd>{campaign.paused === undefined ? "…" : campaign.paused ? "paused by the NGO" : "open"}</dd>
        <dt>Registered households</dt>
        <dd>{events.isLoading ? "…" : unreadable ? "unknown: the chain's history couldn't be read" : registered.length}</dd>
      </dl>
      <h2>The agent's limits, enforced by QoreChain</h2>
      <AgentLimits />
      {unreadable && <Notice tone="refused">Couldn't read the campaign's history from the chain, so the lists below that come from it are unknown, not empty. It will retry.</Notice>}
      {executions.data && !executions.data.complete && <Notice tone="refused">The agent made more payments than this page reads; the lists of payments are incomplete.</Notice>}

      <h2>Households paid</h2>
      {executions.isLoading || executions.error ? <p>…</p> : paidGrants.length === 0 ? <p>None yet.</p> : (
        <ul>
          {paidGrants.map((x) => (
            <li key={x.txHash}>
              <AddressFull address={x.household!} /> {qor(x.valueWei)} · {new Date(x.time).toUTCString()} · <TxLink hash={x.txHash as Hex} />
            </li>
          ))}
        </ul>
      )}
      {executions.error && <Notice tone="refused">Couldn't read the agent's payments from the chain. It will retry.</Notice>}

      <h2>Exceptions</h2>
      {unreadable ? <p>Unknown.</p> : of("ExceptionRequested").length + of("ExceptionPaid").length === 0 ? <p>None yet.</p> : (
        <ul>
          {logs
            .filter((l) => l.eventName === "ExceptionRequested" || l.eventName === "ExceptionPaid")
            .map((l) => (
              <li key={`${l.transactionHash}-${l.logIndex}`}>
                {l.eventName === "ExceptionPaid" ? "Approved by the NGO and paid" : `Request #${String(l.args.id)}`}:{" "}
                <AddressFull address={l.args.household as string} /> {qor(l.args.amount as bigint)} · <TxLink hash={l.transactionHash} />
              </li>
            ))}
        </ul>
      )}

      <h2>Refusals and blocked attempts</h2>
      {unreadable ? <p>Unknown.</p> : of("Decision").length === 0 ? <p>None yet.</p> : (
        <ul>
          {of("Decision").map((l) => (
            <li key={`${l.transactionHash}-${l.logIndex}`}>
              {DECISION_CODES[Number(l.args.code)] ?? `code ${String(l.args.code)}`}: <AddressFull address={l.args.household as string} /> ·{" "}
              <TxLink hash={l.transactionHash} />
            </li>
          ))}
        </ul>
      )}

      <h2>Payments the chain refused</h2>
      <p>The agent's linked key asked, and QoreChain said no. Nothing was paid.</p>
      {executions.isLoading || executions.error ? <p>…</p> : refusedGrants.length === 0 ? <p>None.</p> : (
        <ul>
          {refusedGrants.map((x) => (
            <li key={x.txHash}>
              {x.household ? <AddressFull address={x.household} /> : "another call"}: {refusedBecause(x.reason)} · <TxLink hash={x.txHash as Hex} />
            </li>
          ))}
        </ul>
      )}

      <h2>Pauses</h2>
      {unreadable ? <p>Unknown.</p> : of("Paused").length === 0 ? <p>None.</p> : (
        <ul>
          {of("Paused").map((l) => (
            <li key={`${l.transactionHash}-${l.logIndex}`}>
              {l.args.paused ? "Paused" : "Resumed"} with the NGO's ML-DSA signature · <TxLink hash={l.transactionHash} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
