import { createHmac } from "node:crypto";
import type { Hex } from "viem";

import type { AgentConfig } from "./config.js";

/**
 * The hash recorded on chain for a household's message. It is keyed with the agent key's seed, so
 * nobody who reads the chain can test guesses against it; the NGO can still check a message it was
 * shown by computing the same value.
 */
export function reasonHash(config: AgentConfig, household: string, message: string): Hex {
  return `0x${createHmac("sha256", Buffer.from(config.agentKeySeed, "hex")).update(`${household.toLowerCase()}|${message}`).digest("hex")}`;
}

/** An error as a log line: its name and a short message with any web address removed. */
export function safeError(err: unknown): string {
  if (!(err instanceof Error)) return "unknown";
  return `${err.name}: ${err.message.replace(/\b[a-z][a-z0-9+.-]*:\/\/\S+/gi, "[address]").slice(0, 120)}`;
}
