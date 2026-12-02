import { createPrivateKey, createPublicKey, sign } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { StargateClient } from "@cosmjs/stargate";
import { EthNativeSigner, deriveUnifiedAccount, type UnifiedAccount } from "@qorechain/sdk";
import type { AccountSigner } from "@aiddrop/chain/node";

/** The agent's secrets. They never leave this file except through `env`, which the owner runs. */
export interface AgentSecrets {
  version: 2;
  network: "qorechain-diana";
  /** 32-byte ed25519 seed of the agent key, hex. */
  agentKeySeed: string;
  /** BIP-39 mnemonic of the agent's own account. */
  agentMnemonic: string;
  /** BIP-39 mnemonic of the payer account the agent key is linked to. It stays on this machine: `env` never prints it. */
  payerMnemonic: string;
}

export function secretsPath(): string {
  return process.env.AIDDROP_SECRETS ?? join(homedir(), ".aiddrop", "agent-secrets.json");
}

export function secretsExist(path = secretsPath()): boolean {
  return existsSync(path);
}

/** Writes a new secrets file readable only by the current user; refuses to overwrite one. */
export function writeSecrets(secrets: AgentSecrets, path = secretsPath()): void {
  if (existsSync(path)) throw new Error(`${path} already exists; it is never overwritten.`);
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, JSON.stringify(secrets, null, 2) + "\n", { mode: 0o600, flag: "wx" });
  chmodSync(path, 0o600);
}

/** Reads the file without ever putting its text in an error: a parse error would quote part of it. */
function readRaw(path: string): Record<string, unknown> {
  if (!existsSync(path)) throw new Error(`No secrets file at ${path}. Run "init" first.`);
  if (process.platform !== "win32" && (statSync(path).mode & 0o077) !== 0) {
    throw new Error(`${path} can be read by other users. Run: chmod 600 "${path}"`);
  }
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // Fall through: the message below names the file, never its text.
  }
  throw new Error(`${path} is not an AidDrop secrets file.`);
}

const validAgentPart = (p: Record<string, unknown>) => /^[0-9a-f]{64}$/.test(String(p.agentKeySeed ?? "")) && typeof p.agentMnemonic === "string" && p.agentMnemonic.length > 0;

export function readSecrets(path = secretsPath()): AgentSecrets {
  const parsed = readRaw(path);
  if (parsed.version === 1 && validAgentPart(parsed)) {
    throw new Error(`${path} is from an earlier version and has no payer account. Run "init" to add one; the agent's key and account are kept.`);
  }
  if (parsed.version !== 2 || !validAgentPart(parsed) || typeof parsed.payerMnemonic !== "string" || !parsed.payerMnemonic) {
    throw new Error(`${path} is not an AidDrop secrets file.`);
  }
  return parsed as unknown as AgentSecrets;
}

/** Adds the payer account to a version-1 file, keeping the agent's key and account, readable only by the user. */
export function addPayer(payerMnemonic: string, path = secretsPath()): AgentSecrets {
  const parsed = readRaw(path);
  if (parsed.version !== 1 || !validAgentPart(parsed)) throw new Error(`${path} can't be upgraded: it is not a version-1 AidDrop secrets file.`);
  const upgraded = { ...parsed, version: 2, payerMnemonic } as unknown as AgentSecrets;
  const next = `${path}.new`;
  writeFileSync(next, JSON.stringify(upgraded, null, 2) + "\n", { mode: 0o600, flag: "wx" });
  chmodSync(next, 0o600);
  renameSync(next, path);
  return upgraded;
}

const PKCS8_ED25519_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");

/** The agent key (ed25519) rebuilt from its 32-byte seed. */
export function agentKey(seedHex: string) {
  const privateKey = createPrivateKey({
    key: Buffer.concat([PKCS8_ED25519_PREFIX, Buffer.from(seedHex, "hex")]),
    format: "der",
    type: "pkcs8",
  });
  const publicKey = new Uint8Array(Buffer.from(createPublicKey(privateKey).export({ format: "jwk" }).x!, "base64url"));
  return {
    publicKey,
    publicKeyHex: `0x${Buffer.from(publicKey).toString("hex")}`,
    sign: (message: Uint8Array) => new Uint8Array(sign(null, message, privateKey)),
    wallet: { publicKey, signMessage: async (message: Uint8Array) => ({ signature: new Uint8Array(sign(null, message, privateKey)) }) },
  };
}

export function agentAccount(secrets: AgentSecrets): Promise<UnifiedAccount> {
  return deriveUnifiedAccount(secrets.agentMnemonic, 0);
}

/** The payer account: the float the agent key spends from. */
export function payerAccount(secrets: AgentSecrets): Promise<UnifiedAccount> {
  return deriveUnifiedAccount(secrets.payerMnemonic, 0);
}

export const NETWORK = {
  chainId: process.env.QORE_CHAIN_ID ?? "qorechain-diana",
  rest: process.env.QORE_REST ?? "https://api-testnet.qore.host",
  rpc: process.env.QORE_RPC ?? "https://rpc-testnet.qore.host",
  evmRpc: process.env.QORE_EVM_RPC ?? "https://evm-testnet.qore.host",
};

/** Signs with an account's keys (hybrid, or classical for its one ML-DSA registration) and broadcasts. */
export function accountSigner(account: UnifiedAccount, mode: "hybrid" | "classical" = "hybrid", gas = 600_000): AccountSigner {
  const signer = new EthNativeSigner(account, { signMode: mode, rest: NETWORK.rest });
  return {
    address: account.cosmos,
    async signAndBroadcast(messages, memo) {
      const res = await fetch(`${NETWORK.rest}/cosmos/auth/v1beta1/accounts/${account.cosmos}`);
      if (!res.ok) throw new Error(`${account.cosmos} isn't on chain yet: send it some QOR first.`);
      const a = (await res.json()) as { account: { account_number?: string; sequence?: string; base_account?: { account_number: string; sequence: string } } };
      const base = a.account.base_account ?? a.account;
      const transport = await StargateClient.connect(NETWORK.rpc);
      try {
        return await signer.signAndBroadcast(transport, {
          chainId: NETWORK.chainId,
          accountNumber: BigInt(base.account_number ?? 0),
          sequence: BigInt(base.sequence ?? 0),
          messages: messages as Parameters<EthNativeSigner["signAndBroadcast"]>[1]["messages"],
          memo,
          fee: { amount: [{ denom: "uqor", amount: String(Math.ceil(gas * 0.15)) }], gas: String(gas) },
        });
      } finally {
        transport.disconnect();
      }
    },
  };
}
