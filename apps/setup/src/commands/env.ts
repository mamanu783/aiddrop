import { agentKey, readSecrets, NETWORK } from "../secretsFile.js";
import { campaignAddress, registryAddress } from "./status.js";

/**
 * Prints the settings to paste into Vercel's environment variables. It prints the agent's secrets, but
 * never the payer account's: the payer's mnemonic stays on this machine. Run it only in your own
 * terminal, never where the output is saved or shared.
 */
export async function env(): Promise<void> {
  const secrets = readSecrets();
  console.error("These lines include secrets. Paste them into Vercel and clear your terminal afterwards.");
  console.error(`Agent key (public): ${agentKey(secrets.agentKeySeed).publicKeyHex}`);
  console.log(`AGENT_KEY_SEED=${secrets.agentKeySeed}`);
  console.log(`AGENT_MNEMONIC=${secrets.agentMnemonic}`);
  console.log(`CAMPAIGN_ADDRESS=${campaignAddress()}`);
  console.log(`REGISTRY_ADDRESS=${registryAddress() ?? ""}`);
  console.log(`QORE_CHAIN_ID=${NETWORK.chainId}`);
  console.log(`QORE_REST=${NETWORK.rest}`);
  console.log(`QORE_RPC=${NETWORK.rpc}`);
  console.log(`QORE_EVM_RPC=${NETWORK.evmRpc}`);
  console.log("AI_ENDPOINT=<your AI endpoint>");
  console.log("AI_KEY=<your AI key>");
  console.log("AI_MODEL=<optional; empty uses the endpoint's first model>");
}
