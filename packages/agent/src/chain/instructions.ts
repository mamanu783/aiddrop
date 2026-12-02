import { signedText } from "@aiddrop/chain";
import { checkSignedInstruction } from "@aiddrop/chain/node";
import { getAddress, isAddress, toHex, type Address, type Hash, type Hex } from "viem";

import type { AgentConfig } from "../config.js";
import { asMessageSignature } from "../session.js";
import { agentCall } from "./actions.js";
import { defaultGuards } from "../limits.js";
import { campaignAbi, publicClient, readFacts } from "./households.js";

export class InstructionRefused extends Error {
  constructor(readonly reason: "invalid" | "used" | "input" | "paused" | "busy" | "reserve") {
    super(reason);
    this.name = "InstructionRefused";
  }
}

export interface ExceptionApproval {
  household: string;
  amount: string;
  nonce: string;
  expiry: string;
  signature: unknown;
}

export interface PauseInstruction {
  paused: boolean;
  nonce: string;
  expiry: string;
  signature: unknown;
}

const WEI_PER_UQOR = 1_000_000_000_000n;

const uint = (v: string) => {
  if (!/^\d{1,78}$/.test(v)) throw new InstructionRefused("input");
  return BigInt(v);
};

/** Checks a text the NGO signed in QoreX (both layers, unexpired, unused nonce) and returns its ML-DSA signature. */
async function checkedNgoSignature(config: AgentConfig, action: "exception" | "pause", text: string, signature: unknown, nonce: bigint): Promise<Hex> {
  const sig = asMessageSignature(signature);
  if (!sig?.pq) throw new InstructionRefused("input");
  const client = publicClient(config);
  const ngo = await client.readContract({ address: config.campaign, abi: campaignAbi, functionName: "ngo" });
  try {
    await checkSignedInstruction({ rest: config.rest, chainId: config.chainId, signer: ngo, text, signature: sig, app: "aiddrop-v1", action });
  } catch {
    throw new InstructionRefused("invalid");
  }
  if (await client.readContract({ address: config.campaign, abi: campaignAbi, functionName: "usedNonce", args: [nonce] })) {
    throw new InstructionRefused("used");
  }
  return toHex(Buffer.from(sig.pq.signature, "base64"));
}

/** Relays an exception the NGO approved: the campaign checks the signature again and pays from the reserve. */
export async function relayException(config: AgentConfig, input: ExceptionApproval): Promise<{ txHash: Hash; success: boolean; household: Address; amount: bigint }> {
  if (!isAddress(input.household)) throw new InstructionRefused("input");
  const household = getAddress(input.household);
  const [amount, nonce, expiry] = [uint(input.amount), uint(input.nonce), uint(input.expiry)];
  const text = signedText("aiddrop-v1", "exception", [{ address: config.campaign }, { address: household }, { uint: amount }, { uint: nonce }, { uint: expiry }]);
  const pq = await checkedNgoSignature(config, "exception", text, input.signature, nonce);
  const facts = await readFacts(config, household);
  if (!facts.registered || amount === 0n || amount % WEI_PER_UQOR !== 0n || amount > facts.maxExceptionWei) throw new InstructionRefused("input");
  if (amount > facts.reserveWei) throw new InstructionRefused("reserve");
  if (facts.paused || facts.over) throw new InstructionRefused("paused");
  if (!defaultGuards.chain.take()) throw new InstructionRefused("busy");
  const sent = await agentCall(config, { functionName: "payException", args: [household, amount, nonce, expiry, pq] });
  return { ...sent, household, amount };
}

/** Relays the NGO's signed pause or resume; the campaign checks the signature on chain. */
export async function relayPause(config: AgentConfig, input: PauseInstruction): Promise<{ txHash: Hash; success: boolean }> {
  if (typeof input.paused !== "boolean") throw new InstructionRefused("input");
  const [nonce, expiry] = [uint(input.nonce), uint(input.expiry)];
  const text = signedText("aiddrop-v1", "pause", [{ address: config.campaign }, { literal: input.paused ? "1" : "0" }, { uint: nonce }, { uint: expiry }]);
  const pq = await checkedNgoSignature(config, "pause", text, input.signature, nonce);
  if (!defaultGuards.chain.take()) throw new InstructionRefused("busy");
  return agentCall(config, { functionName: "setPaused", args: [input.paused, nonce, expiry, pq] });
}
