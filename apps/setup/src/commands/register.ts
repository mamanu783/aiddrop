import { buildRegisterPqcKeyMsg, fetchPqcStatus, signProofOfPossession, type UnifiedAccount } from "@qorechain/sdk";

import { NETWORK, accountSigner, agentAccount, payerAccount, readSecrets } from "../secretsFile.js";

async function registerOne(name: string, acc: UnifiedAccount): Promise<void> {
  if ((await fetchPqcStatus({ rest: NETWORK.rest, address: acc.cosmos })).registered) {
    console.log(`the ${name} account ${acc.cosmos} already has its ML-DSA-87 key registered.`);
    return;
  }
  const proofOfPossession = signProofOfPossession({ chainId: NETWORK.chainId, account: acc.cosmos, keypair: acc.pqc });
  const msg = buildRegisterPqcKeyMsg(acc.cosmos, { pqcKeypair: acc.pqc, proofOfPossession });
  const tx = await accountSigner(acc, "classical", 800_000).signAndBroadcast([msg]);
  if (tx.code !== 0) throw new Error(`The chain refused the ${name} account's registration (code ${tx.code}).`);
  console.log(`registered the ${name} account's ML-DSA-87 key: ${tx.transactionHash}`);
}

/** Registers the ML-DSA-87 keys of the agent account and the payer account, each with its proof of possession (once, after funding). */
export async function register(): Promise<void> {
  const secrets = readSecrets();
  await registerOne("agent", await agentAccount(secrets));
  await registerOne("payer", await payerAccount(secrets));
}
