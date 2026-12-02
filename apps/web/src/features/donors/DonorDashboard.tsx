import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import type { Address, Log } from "viem";
import { usePublicClient, useReadContracts } from "wagmi";

import { CAMPAIGN_ADDRESS, DEPLOY_BLOCK, REGISTRY_ADDRESS, campaignAbi, registryAbi } from "../../chain/generated/contracts.js";
import { agentExecutions } from "../../chain/rest.js";
import { gateCounts } from "../gates/gateCounts.js";
import { ledgerRows } from "./ledgerRows.js";

export { DECISION_CODES } from "../gates/gateCounts.js";

const LOG_SPAN = 10_000n;
/** Block times are read for the newest blocks only; older rows show their block number. */
const MAX_BLOCK_TIMES = 80;

/** The campaign's settings and totals. */
export function useCampaign() {
  const c = { address: CAMPAIGN_ADDRESS, abi: campaignAbi } as const;
  const { data, refetch, isError, dataUpdatedAt } = useReadContracts({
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
    failed: isError,
    updatedAt: dataUpdatedAt,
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

export interface AgentStatus {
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
export function useAgentStatus() {
  return useQuery({
    queryKey: ["agent-status"],
    refetchInterval: 60_000,
    retry: 1,
    queryFn: async () => {
      const res = await fetch("/api/status");
      if (!res.ok) throw new Error(`status ${res.status}`);
      const body = (await res.json()) as AgentStatus;
      if (!body.ok) throw new Error("status not ok");
      return body;
    },
  });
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

/** The time of each block the newest events sit in (one read per distinct block). */
function useBlockTimes(blocks: bigint[]) {
  const client = usePublicClient();
  const wanted = [...new Set(blocks.map(String))].sort((a, b) => (BigInt(b) > BigInt(a) ? 1 : -1)).slice(0, MAX_BLOCK_TIMES);
  return useQuery({
    queryKey: ["block-times", wanted],
    enabled: Boolean(client) && wanted.length > 0,
    staleTime: Infinity,
    placeholderData: (previous) => previous,
    queryFn: async () => {
      const entries = await Promise.all(wanted.map(async (b) => [BigInt(b), Number((await client!.getBlock({ blockNumber: BigInt(b) })).timestamp) * 1000] as const));
      return new Map(entries);
    },
  });
}

/** Everything the landing page and the ledger read, with the gate counts and ledger rows derived from it. */
export function useLedgerData() {
  const campaign = useCampaign();
  const events = useCampaignEvents();
  const executions = useAgentExecutions(campaign.agentAccount);
  const status = useAgentStatus();
  const blockTimes = useBlockTimes((events.data ?? []).map((e) => e.blockNumber ?? 0n));
  const counts = useMemo(() => gateCounts(events.data, executions.data), [events.data, executions.data]);
  const rows = useMemo(
    () => (events.data && executions.data ? ledgerRows(events.data, executions.data.items, blockTimes.data) : events.data && executions.error ? ledgerRows(events.data, [], blockTimes.data) : undefined),
    [events.data, executions.data, executions.error, blockTimes.data],
  );
  const updatedAt = Math.min(...[campaign.updatedAt, events.dataUpdatedAt, executions.dataUpdatedAt].filter((t) => t > 0));
  return {
    campaign,
    events,
    executions,
    status,
    counts,
    rows,
    updatedAt: Number.isFinite(updatedAt) ? updatedAt : undefined,
    refresh: () => Promise.all([campaign.refetch(), events.refetch(), executions.refetch(), status.refetch()]),
  };
}

export type LedgerData = ReturnType<typeof useLedgerData>;
