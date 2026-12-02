import { readFileSync } from "node:fs";
import { fetchAuthenticators, fetchEvmWindow, fetchPqcStatus, fetchSpendingRules } from "@qorechain/sdk";
import { toQorAddress } from "@aiddrop/chain";
import { createPublicClient, formatEther, getAddress, http, isAddress, parseAbi, type Address } from "viem";

import { NETWORK, agentAccount, agentKey, payerAccount, readSecrets } from "../secretsFile.js";

const abi = parseAbi([
  "function ngo() view returns (address)",
  "function grantSize() view returns (uint256)",
  "function agentAccount() view returns (address)",
  "function payer() view returns (address)",
]);

/** The campaign from CAMPAIGN_ADDRESS, or else from the addresses the contracts' export wrote into the web app. */
export function campaignAddress(): Address {
  const fromEnv = process.env.CAMPAIGN_ADDRESS;
  if (fromEnv && isAddress(fromEnv)) return getAddress(fromEnv);
  const generated = readFileSync(new URL("../../../web/src/chain/generated/contracts.ts", import.meta.url), "utf8");
  const found = generated.match(/CAMPAIGN_ADDRESS = "(0x[0-9a-fA-F]{40})"/)?.[1];
  if (!found) throw new Error("Set CAMPAIGN_ADDRESS, or deploy and run `pnpm --filter contracts export:abi` first.");
  return getAddress(found);
}

export function registryAddress(): Address | undefined {
  const fromEnv = process.env.REGISTRY_ADDRESS;
  if (fromEnv && isAddress(fromEnv)) return getAddress(fromEnv);
  const generated = readFileSync(new URL("../../../web/src/chain/generated/contracts.ts", import.meta.url), "utf8");
  const found = generated.match(/REGISTRY_ADDRESS = "(0x[0-9a-fA-F]{40})"/)?.[1];
  return found ? getAddress(found) : undefined;
}

export const evmClient = () => createPublicClient({ transport: http(NETWORK.evmRpc) });

export async function campaignInfo() {
  const address = campaignAddress();
  const client = evmClient();
  const [ngo, grantWei, agent, payer] = await Promise.all([
    client.readContract({ address, abi, functionName: "ngo" }),
    client.readContract({ address, abi, functionName: "grantSize" }),
    client.readContract({ address, abi, functionName: "agentAccount" }),
    client.readContract({ address, abi, functionName: "payer" }),
  ]);
  return { address, ngo, grantWei, agentAccount: agent, payer };
}

async function balance(qor1: string): Promise<string> {
  const body = (await (await fetch(`${NETWORK.rest}/cosmos/bank/v1beta1/balances/${qor1}`)).json()) as { balances?: { denom: string; amount: string }[] };
  return body.balances?.find((b) => b.denom === "uqor")?.amount ?? "0";
}

/** Public values only: the agent's key and account, the campaign, the link and its rule, the window. */
export async function status(): Promise<void> {
  const secrets = readSecrets();
  const key = agentKey(secrets.agentKeySeed);
  const acc = await agentAccount(secrets);
  const campaign = await campaignInfo();
  const payerAcc = await payerAccount(secrets);
  const payer = toQorAddress(campaign.payer);
  console.log(`agent key (ed25519): ${key.publicKeyHex}`);
  console.log(`agent account:       ${acc.evm}  ${acc.cosmos}`);
  console.log(`  balance:           ${await balance(acc.cosmos)} uqor`);
  console.log(`  ML-DSA key:        ${(await fetchPqcStatus({ rest: NETWORK.rest, address: acc.cosmos })).registered ? "registered" : "not registered (run: register)"}`);
  console.log(`  matches campaign:  ${campaign.agentAccount.toLowerCase() === acc.evm.toLowerCase()}`);
  console.log(`payer account:       ${payerAcc.evm}  ${payerAcc.cosmos}`);
  console.log(`  balance:           ${await balance(payerAcc.cosmos)} uqor (the most a stolen agent key could move)`);
  console.log(`  matches campaign:  ${campaign.payer.toLowerCase() === payerAcc.evm.toLowerCase()}`);
  console.log(`campaign:            ${campaign.address}, grant ${formatEther(campaign.grantWei)} QOR, NGO ${campaign.ngo}, payer ${campaign.payer}`);

  const links = await fetchAuthenticators({ rest: NETWORK.rest, address: payer });
  const link = links.find((l) => l.pubkeyHex.toLowerCase().replace(/^0x/, "") === key.publicKeyHex.slice(2));
  console.log(
    link
      ? `link:                ${link.revoked ? "revoked" : "active"}, permissions ${link.permissions.join(",")}, expires ${new Date(Number(link.expiryUnix) * 1000).toISOString()}`
      : "link:                none (run: link)",
  );
  for (const rule of (await fetchSpendingRules({ rest: NETWORK.rest, address: payer })).rules) {
    console.log(`rule ${rule.id}:          enabled ${rule.enabled}, per tx ${rule.perTxLimit} uqor, per day ${rule.dailyLimit} uqor, denoms ${rule.allowedDenoms.join(",")}, calls ${rule.allowedEvmCalls.join(",")}`);
  }
  const w = await fetchEvmWindow({ rest: NETWORK.rest, address: acc.cosmos });
  console.log(
    w.found
      ? `window:              ${w.live ? "live" : "not usable"}; ${w.remainingBlocks} blocks, ${w.remainingTxs} txs, ${w.remainingValue} uqor left; targets ${w.allowedTargets.join(",")}`
      : "window:              none (run: window)",
  );
}
