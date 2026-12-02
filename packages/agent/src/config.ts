import { getAddress, isAddress, type Address } from "viem";

/** Everything the agent needs, read once from the environment and checked. Values are never logged. */
export interface AgentConfig {
  agentKeySeed: string;
  agentMnemonic: string;
  aiEndpoint: string;
  aiKey: string;
  aiModel?: string;
  campaign: Address;
  registry: Address;
  chainId: string;
  rest: string;
  rpc: string;
  evmRpc: string;
}

export class ConfigError extends Error {
  constructor(readonly missing: string[]) {
    super(`The agent isn't configured: check ${missing.join(", ")}.`);
    this.name = "ConfigError";
  }
}

const DEFAULTS = {
  QORE_CHAIN_ID: "qorechain-diana",
  QORE_REST: "https://api-testnet.qore.host",
  QORE_RPC: "https://rpc-testnet.qore.host",
  QORE_EVM_RPC: "https://evm-testnet.qore.host",
};

const isUrl = (v: string) => {
  try {
    return ["https:", "http:"].includes(new URL(v).protocol);
  } catch {
    return false;
  }
};

/** Reads and checks every setting; the error names the bad settings, never their values. */
export function loadConfig(env: Record<string, string | undefined> = process.env): AgentConfig {
  const v = (name: string) => env[name]?.trim() ?? "";
  const bad: string[] = [];
  const need = (name: string, ok: (x: string) => boolean) => {
    if (!ok(v(name))) bad.push(name);
    return v(name);
  };
  const withDefault = (name: keyof typeof DEFAULTS, ok: (x: string) => boolean) => {
    const value = v(name) || DEFAULTS[name];
    if (!ok(value)) bad.push(name);
    return value;
  };

  const config = {
    agentKeySeed: need("AGENT_KEY_SEED", (x) => /^(0x)?[0-9a-fA-F]{64}$/.test(x)).replace(/^0x/, ""),
    agentMnemonic: need("AGENT_MNEMONIC", (x) => [12, 15, 18, 21, 24].includes(x.split(/\s+/).length)),
    aiEndpoint: need("AI_ENDPOINT", isUrl).replace(/\/+$/, ""),
    aiKey: need("AI_KEY", (x) => x.length > 0),
    aiModel: v("AI_MODEL") || undefined,
    campaign: need("CAMPAIGN_ADDRESS", isAddress) as Address,
    registry: need("REGISTRY_ADDRESS", isAddress) as Address,
    chainId: withDefault("QORE_CHAIN_ID", (x) => x.length > 0),
    rest: withDefault("QORE_REST", isUrl).replace(/\/+$/, ""),
    rpc: withDefault("QORE_RPC", isUrl),
    evmRpc: withDefault("QORE_EVM_RPC", isUrl),
  };
  if (bad.length) throw new ConfigError(bad);
  return { ...config, campaign: getAddress(config.campaign), registry: getAddress(config.registry) };
}
