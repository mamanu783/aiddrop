import { randomBytes } from "node:crypto";
import { generateMnemonic } from "@qorechain/sdk";

import { addPayer, agentAccount, agentKey, payerAccount, readSecrets, secretsExist, secretsPath, writeSecrets, type AgentSecrets } from "../secretsFile.js";

function printPublic(secrets: AgentSecrets, path: string, agent: { evm: string; cosmos: string }, payer: { evm: string; cosmos: string }): void {
  console.log(`secrets file:        ${path} (readable only by you)`);
  console.log(`agent key (ed25519): ${agentKey(secrets.agentKeySeed).publicKeyHex}`);
  console.log(`agent account:       ${agent.evm}`);
  console.log(`                     ${agent.cosmos}`);
  console.log(`payer account:       ${payer.evm}`);
  console.log(`                     ${payer.cosmos}`);
  console.log("Next: deploy the contracts with the agent and payer accounts, fund both, then run \"register\" and \"link\".");
  console.log("Fund the payer with only what the NGO accepts to lose in a day: a stolen agent key can move all of it.");
}

/**
 * Makes the agent key, the agent account and the payer account, offline, and prints only their public
 * values. On a file from the first version it adds the payer and keeps the agent's key and account.
 */
export async function init(): Promise<void> {
  const path = secretsPath();
  if (secretsExist(path)) {
    let existing: AgentSecrets | undefined;
    try {
      existing = readSecrets(path);
    } catch {
      existing = undefined;
    }
    if (existing) throw new Error(`${path} already exists. Use "status" to see its public values.`);
    const secrets = addPayer(generateMnemonic(256), path);
    printPublic(secrets, path, await agentAccount(secrets), await payerAccount(secrets));
    return;
  }
  const secrets: AgentSecrets = {
    version: 2,
    network: "qorechain-diana",
    agentKeySeed: randomBytes(32).toString("hex"),
    agentMnemonic: generateMnemonic(256),
    payerMnemonic: generateMnemonic(256),
  };
  writeSecrets(secrets, path);
  printPublic(secrets, path, await agentAccount(secrets), await payerAccount(secrets));
}
