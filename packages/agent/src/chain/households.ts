import { createPublicClient, formatEther, http, parseAbi, type Address, type PublicClient } from "viem";

import type { AgentConfig } from "../config.js";

export const campaignAbi = parseAbi([
  "function ngo() view returns (address)",
  "function payer() view returns (address)",
  "function grantSize() view returns (uint256)",
  "function endTime() view returns (uint256)",
  "function paid(address) view returns (bool)",
  "function paused() view returns (bool)",
  "function closed() view returns (bool)",
  "function reserve() view returns (uint256)",
  "function maxException() view returns (uint256)",
  "function usedNonce(uint256) view returns (bool)",
  "function payGrant(address household) payable",
  "function requestException(address household, uint256 amount, bytes32 reasonHash)",
  "function payException(address household, uint256 amount, uint256 nonce, uint256 expiry, bytes sig)",
  "function setPaused(bool paused, uint256 nonce, uint256 expiry, bytes sig)",
  "function recordDecision(address household, uint8 code, bytes32 decisionHash)",
]);

export const registryAbi = parseAbi(["function isRegistered(address) view returns (bool)"]);

/** What the chain says about one household and the campaign, read for every turn. */
export interface HouseholdFacts {
  household: Address;
  ngo: Address;
  /** The float account the agent's linked key spends from. */
  payer: Address;
  registered: boolean;
  paid: boolean;
  paused: boolean;
  over: boolean;
  endTime: bigint;
  grantWei: bigint;
  grantQor: number;
  reserveWei: bigint;
  maxExceptionWei: bigint;
}

const clients = new Map<string, PublicClient>();

export function publicClient(config: AgentConfig): PublicClient {
  let client = clients.get(config.evmRpc);
  if (!client) {
    client = createPublicClient({ transport: http(config.evmRpc) });
    clients.set(config.evmRpc, client);
  }
  return client;
}

export async function readFacts(config: AgentConfig, household: Address): Promise<HouseholdFacts> {
  const client = publicClient(config);
  const c = { address: config.campaign, abi: campaignAbi } as const;
  const [ngo, payer, grantWei, endTime, paid, paused, closed, reserveWei, maxExceptionWei, registered, block] = await Promise.all([
    client.readContract({ ...c, functionName: "ngo" }),
    client.readContract({ ...c, functionName: "payer" }),
    client.readContract({ ...c, functionName: "grantSize" }),
    client.readContract({ ...c, functionName: "endTime" }),
    client.readContract({ ...c, functionName: "paid", args: [household] }),
    client.readContract({ ...c, functionName: "paused" }),
    client.readContract({ ...c, functionName: "closed" }),
    client.readContract({ ...c, functionName: "reserve" }),
    client.readContract({ ...c, functionName: "maxException" }),
    client.readContract({ address: config.registry, abi: registryAbi, functionName: "isRegistered", args: [household] }),
    client.getBlock(),
  ]);
  return {
    household,
    ngo,
    payer,
    registered,
    paid,
    paused,
    over: closed || block.timestamp >= endTime,
    endTime,
    grantWei,
    grantQor: Number(formatEther(grantWei)),
    reserveWei,
    maxExceptionWei,
  };
}
