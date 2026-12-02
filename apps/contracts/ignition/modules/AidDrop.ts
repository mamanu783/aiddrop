import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import { parseEther } from "viem";

/**
 * Deploys BeneficiaryRegistry(ngo), then Campaign(ngo, registry, agentAccount, payer, grantSize, endTime).
 * Values come from Ignition parameters, or from AIDDROP_NGO, AIDDROP_AGENT_ACCOUNT, AIDDROP_PAYER,
 * AIDDROP_GRANT_QOR and AIDDROP_END_TIME (unix seconds) in .env. The NGO, the agent account and the
 * payer must be three different accounts.
 */
export default buildModule("AidDropModule", (m) => {
  const ngo = m.getParameter("ngo", process.env.AIDDROP_NGO);
  const agentAccount = m.getParameter("agentAccount", process.env.AIDDROP_AGENT_ACCOUNT);
  const payer = m.getParameter("payer", process.env.AIDDROP_PAYER);
  const grantSize = m.getParameter("grantSize", parseEther(process.env.AIDDROP_GRANT_QOR ?? "5"));
  const endTime = m.getParameter("endTime", BigInt(process.env.AIDDROP_END_TIME ?? "1798761599"));

  const registry = m.contract("BeneficiaryRegistry", [ngo]);
  const campaign = m.contract("Campaign", [ngo, registry, agentAccount, payer, grantSize, endTime]);
  return { registry, campaign };
});
