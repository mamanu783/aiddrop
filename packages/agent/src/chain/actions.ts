import { createPrivateKey, createPublicKey, sign } from "node:crypto";
import { StargateClient } from "@cosmjs/stargate";
import { EthNativeSigner, deriveUnifiedAccount, type AuthenticatorWallet, type UnifiedAccount } from "@qorechain/sdk";
import { toQorAddress } from "@aiddrop/chain";
import { ensureOwnWindow, spendAsLinkedKey, type AccountSigner, type Outcome } from "@aiddrop/chain/node";
import { createWalletClient, encodeFunctionData, http, type Address, type Hash, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import type { AgentConfig } from "../config.js";
import { campaignAbi, publicClient } from "./households.js";

const PKCS8_ED25519_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");
const RELAY_GAS = 800_000;
const GRANT_GAS_LIMIT = 200_000;
const WINDOW = { blocks: 17_280, maxTxs: 200, maxValueUqor: 30_000_000n };
const WINDOW_THRESHOLDS = { minBlocks: 600, minTxs: 3, minValueUqor: 1_000_000n };

/** The linked ed25519 agent key, rebuilt from its seed. */
export function agentKey(config: AgentConfig): AuthenticatorWallet {
  const privateKey = createPrivateKey({ key: Buffer.concat([PKCS8_ED25519_PREFIX, Buffer.from(config.agentKeySeed, "hex")]), format: "der", type: "pkcs8" });
  const publicKey = new Uint8Array(Buffer.from(createPublicKey(privateKey).export({ format: "jwk" }).x!, "base64url"));
  return { publicKey, signMessage: async (message: Uint8Array) => ({ signature: new Uint8Array(sign(null, message, privateKey)) }) } as AuthenticatorWallet;
}

let account: Promise<UnifiedAccount> | undefined;
export const agentAccount = (config: AgentConfig) => (account ??= deriveUnifiedAccount(config.agentMnemonic, 0));

/** The agent account as a hybrid-signing relayer: it signs, pays the fee and broadcasts. */
export async function relayer(config: AgentConfig): Promise<AccountSigner> {
  const acc = await agentAccount(config);
  const signer = new EthNativeSigner(acc, { signMode: "hybrid", rest: config.rest });
  return {
    address: acc.cosmos,
    async signAndBroadcast(messages, memo) {
      const res = await fetch(`${config.rest}/cosmos/auth/v1beta1/accounts/${acc.cosmos}`);
      if (!res.ok) throw new Error(`The agent account isn't on chain yet (HTTP ${res.status}).`);
      const a = (await res.json()) as { account: { account_number?: string; sequence?: string; base_account?: { account_number: string; sequence: string } } };
      const base = a.account.base_account ?? a.account;
      const transport = await StargateClient.connect(config.rpc);
      try {
        return await signer.signAndBroadcast(transport, {
          chainId: config.chainId,
          accountNumber: BigInt(base.account_number ?? 0),
          sequence: BigInt(base.sequence ?? 0),
          messages: messages as Parameters<EthNativeSigner["signAndBroadcast"]>[1]["messages"],
          memo,
          fee: { amount: [{ denom: "uqor", amount: String(Math.ceil(RELAY_GAS * 0.15)) }], gas: String(RELAY_GAS) },
        });
      } finally {
        transport.disconnect();
      }
    },
  };
}

/**
 * Pays one grant: `payGrant(household)` from the payer account with the grant as value, signed by the
 * linked agent key inside its rule. The outcome is read back from the chain before anyone is told.
 */
export async function payGrant(config: AgentConfig, payer: Address, household: Address, grantWei: bigint): Promise<Outcome> {
  return spendAsLinkedKey({
    rest: config.rest,
    chainId: config.chainId,
    owner: toQorAddress(payer),
    agentKey: agentKey(config),
    relayer: await relayer(config),
    to: config.campaign,
    valueWei: grantWei,
    data: encodeFunctionData({ abi: campaignAbi, functionName: "payGrant", args: [household] }),
    gasLimit: GRANT_GAS_LIMIT,
  });
}

type AgentCall =
  | { functionName: "requestException"; args: readonly [Address, bigint, Hex] }
  | { functionName: "payException"; args: readonly [Address, bigint, bigint, bigint, Hex] }
  | { functionName: "setPaused"; args: readonly [boolean, bigint, bigint, Hex] }
  | { functionName: "recordDecision"; args: readonly [Address, number, Hex] };

/** An EVM call from the agent account's own key, inside its own window scoped to the campaign. */
export async function agentCall(config: AgentConfig, call: AgentCall): Promise<{ txHash: Hash; success: boolean }> {
  const acc = await agentAccount(config);
  await ensureOwnWindow({ rest: config.rest, account: await relayer(config), allowedTargets: [config.campaign], blocks: WINDOW.blocks, maxTxs: WINDOW.maxTxs, maxValueUqor: WINDOW.maxValueUqor, thresholds: WINDOW_THRESHOLDS });
  const client = publicClient(config);
  const wallet = createWalletClient({ account: privateKeyToAccount(acc.privateKey as Hex), transport: http(config.evmRpc) });
  const data = encodeFunctionData({ abi: campaignAbi, ...call } as Parameters<typeof encodeFunctionData>[0]);
  const estimate = await client.estimateGas({ account: acc.evm as Address, to: config.campaign, data });
  const chainId = await client.getChainId();
  const txHash = await wallet.sendTransaction({ chain: null, chainId, to: config.campaign, data, gas: (estimate * 13n) / 10n } as Parameters<typeof wallet.sendTransaction>[0]);
  const receipt = await client.waitForTransactionReceipt({ hash: txHash, timeout: 90_000 });
  return { txHash, success: receipt.status === "success" };
}
