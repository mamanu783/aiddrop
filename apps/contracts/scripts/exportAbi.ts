/**
 * Writes the deployed addresses and ABIs into apps/web/src/chain/generated/contracts.ts, the only
 * writer of that folder.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const chainId = process.env.AIDDROP_CHAIN_ID ?? "9800";
const deployment = join(here, "..", "ignition", "deployments", `chain-${chainId}`);
const out = join(here, "..", "..", "web", "src", "chain", "generated", "contracts.ts");

const addresses = JSON.parse(readFileSync(join(deployment, "deployed_addresses.json"), "utf8")) as Record<string, string>;
const abiOf = (name: string) =>
  JSON.parse(readFileSync(join(here, "..", "artifacts", "contracts", name.startsWith("Bene") ? "registry" : "campaign", `${name}.sol`, `${name}.json`), "utf8")).abi;

const firstBlock = readFileSync(join(deployment, "journal.jsonl"), "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line) as { type: string; futureId?: string; receipt?: { blockNumber: number } })
  .filter((e) => e.type === "TRANSACTION_CONFIRM" && e.receipt)
  .reduce((min, e) => Math.min(min, e.receipt!.blockNumber), Number.MAX_SAFE_INTEGER);

const registry = addresses["AidDropModule#BeneficiaryRegistry"];
const campaign = addresses["AidDropModule#Campaign"];
if (!registry || !campaign) throw new Error(`No AidDrop deployment in ${deployment}`);

mkdirSync(dirname(out), { recursive: true });
writeFileSync(
  out,
  `// Written by apps/contracts/scripts/exportAbi.ts. Do not edit.\n` +
    `export const CHAIN_ID = ${chainId};\n` +
    `export const REGISTRY_ADDRESS = "${registry}" as const;\n` +
    `export const CAMPAIGN_ADDRESS = "${campaign}" as const;\n` +
    `export const DEPLOY_BLOCK = ${firstBlock}n;\n` +
    `export const registryAbi = ${JSON.stringify(abiOf("BeneficiaryRegistry"), null, 2)} as const;\n` +
    `export const campaignAbi = ${JSON.stringify(abiOf("Campaign"), null, 2)} as const;\n`,
);
console.log(`wrote ${out}\n  BeneficiaryRegistry ${registry}\n  Campaign            ${campaign}`);
