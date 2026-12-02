import { ensureOwnWindow } from "@aiddrop/chain/node";

import { NETWORK, accountSigner, agentAccount, readSecrets } from "../secretsFile.js";
import { campaignAddress } from "./status.js";

/** The same window the backend keeps: the campaign only, at most 17,280 blocks, fees only. */
export const AGENT_WINDOW = { blocks: 17_280, maxTxs: 200, maxValueUqor: 30_000_000n };
export const AGENT_WINDOW_THRESHOLDS = { minBlocks: 600, minTxs: 3, minValueUqor: 1_000_000n };

/** Opens the agent account's own window, scoped to the campaign, unless the current one still serves. */
export async function window(): Promise<void> {
  const acc = await agentAccount(readSecrets());
  const result = await ensureOwnWindow({
    rest: NETWORK.rest,
    account: accountSigner(acc),
    allowedTargets: [campaignAddress()],
    blocks: AGENT_WINDOW.blocks,
    maxTxs: AGENT_WINDOW.maxTxs,
    maxValueUqor: AGENT_WINDOW.maxValueUqor,
    thresholds: AGENT_WINDOW_THRESHOLDS,
  });
  const w = result.window;
  console.log(result.renewed ? `opened a window (${result.renewed}): ${result.txHash}` : "the current window still serves");
  if (w.found) console.log(`window: ${w.remainingBlocks} blocks, ${w.remainingTxs} txs, ${w.remainingValue} uqor left; targets ${w.allowedTargets.join(",")}`);
}
