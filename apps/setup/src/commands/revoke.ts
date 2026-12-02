import { revokeAuthenticatorMsg } from "@qorechain/sdk";

import { accountSigner, agentKey, payerAccount, readSecrets } from "../secretsFile.js";

/** Ends the agent key's link in one payer-signed transaction; it takes effect in the same block. */
export async function revoke(): Promise<void> {
  const secrets = readSecrets();
  const key = agentKey(secrets.agentKeySeed);
  const payer = await payerAccount(secrets);
  const tx = await accountSigner(payer).signAndBroadcast([revokeAuthenticatorMsg({ owner: payer.cosmos, scheme: "ed25519", pubkey: key.publicKey })]);
  if (tx.code !== 0) throw new Error(`The chain refused the revocation (code ${tx.code}).`);
  console.log(`revoked the agent key ${key.publicKeyHex}: ${tx.transactionHash}`);
}
