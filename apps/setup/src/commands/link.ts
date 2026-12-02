import { linkKey } from "@aiddrop/chain/node";
import { toFunctionSelector } from "viem";

import { NETWORK, accountSigner, agentKey, payerAccount, readSecrets } from "../secretsFile.js";
import { campaignInfo } from "./status.js";

const DAY = 86_400;
const LINK_DAYS = 7;
const DAILY_GRANTS = 10n;
const WEI_PER_UQOR = 1_000_000_000_000n;

/**
 * Links the agent key to the payer account in one payer-signed transaction: permission `evm`, only
 * `payGrant` on the campaign, per transaction one grant, per day ten grants, uqor only, for 7 days.
 * The NGO's own account is never linked, and its mnemonic is never needed. It refuses unless the
 * account derived from the secrets file is the campaign's payer.
 */
export async function link(): Promise<void> {
  const secrets = readSecrets();
  const campaign = await campaignInfo();
  const payer = await payerAccount(secrets);
  console.log(`payer account:       ${payer.evm}  ${payer.cosmos}`);
  if (payer.evm.toLowerCase() !== campaign.payer.toLowerCase()) {
    throw new Error(`The secrets file's payer is ${payer.evm}, but the campaign's payer is ${campaign.payer}. Nothing was signed.`);
  }
  const perTxUqor = campaign.grantWei / WEI_PER_UQOR;
  const result = await linkKey({
    rest: NETWORK.rest,
    chainId: NETWORK.chainId,
    owner: accountSigner(payer),
    agentKey: agentKey(secrets.agentKeySeed).wallet,
    rule: {
      contract: campaign.address,
      selectors: [toFunctionSelector("payGrant(address)")],
      perTxUqor,
      dailyUqor: perTxUqor * DAILY_GRANTS,
      expiryUnix: Math.floor(Date.now() / 1000) + LINK_DAYS * DAY,
      label: "aiddrop-agent",
    },
  });
  console.log(`linked: ${result.txHash}`);
  console.log(`rule:   ${result.allowedEvmCalls.join(",")}, per tx ${perTxUqor} uqor, per day ${perTxUqor * DAILY_GRANTS} uqor, uqor only`);
  console.log(`expiry: ${new Date(Number(result.expiryUnix) * 1000).toISOString()} (re-link before then)`);
  console.log("The key can still send plain QOR from the payer account, up to the per-day amount: keep the payer's balance to what you accept to lose in a day.");
}
