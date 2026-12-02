import { afterEach, describe, expect, it, vi } from "vitest";

import { agentExecutions } from "../src/chain/rest.js";

const AGENT = "0xD2F058766D1ce3b6b692AAAcfe6eE62D6ADDB357";
const CAMPAIGN = "0xe9Da390c514cB4623cA02C1A89B6d8D6687e9A94";
const OLD_CAMPAIGN = "0x9824f86FA31c5DF13003E45E69c627bFe197E6ae";
const HOUSEHOLD = "0x8A8420d125Bf70EC4E66Ca248e9eA8bdE1A4e021";

const payGrantData = () => {
  const hex = `6dd97ed5${"0".repeat(24)}${HOUSEHOLD.slice(2).toLowerCase()}`;
  return btoa(String.fromCharCode(...hex.match(/../g)!.map((h) => parseInt(h, 16))));
};
const tx = (hash: string, to: string, failed = false) => ({
  txhash: hash,
  timestamp: "2026-12-01T10:00:00Z",
  tx: { body: { messages: [{ to, value: "5000000000000000000", data: payGrantData() }] } },
  events: failed ? [{ type: "abstractaccount_execution_failed", attributes: [{ key: "reason", value: "spending limit exceeded" }] }] : [],
});

function serve(pages: Record<number, unknown>, total: number) {
  vi.stubGlobal("fetch", async (url: string) => {
    const page = Number(new URL(url).searchParams.get("page"));
    const body = pages[page];
    if (body === undefined) return new Response("{}", { status: 500 });
    return new Response(JSON.stringify({ tx_responses: body, total: String(total) }), { status: 200 });
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("the agent's executions on the donor page", () => {
  it("leaves out executions that name another contract, such as an earlier deployment", async () => {
    serve({ 1: [tx("A1", CAMPAIGN), tx("B1", OLD_CAMPAIGN)] }, 2);
    const { items, complete } = await agentExecutions(AGENT, CAMPAIGN);
    expect(items.map((i) => i.txHash)).toEqual(["A1"]);
    expect(complete).toBe(true);
  });

  it("reads every page, not only the newest hundred", async () => {
    const page = (prefix: string) => Array.from({ length: 100 }, (_, i) => tx(`${prefix}${i}`, CAMPAIGN));
    serve({ 1: page("a"), 2: page("b"), 3: [tx("c0", CAMPAIGN, true)] }, 201);
    const { items } = await agentExecutions(AGENT, CAMPAIGN);
    expect(items).toHaveLength(201);
    expect(items.at(-1)).toMatchObject({ txHash: "c0", success: false, household: HOUSEHOLD });
  });

  it("fails as a whole when one page can't be read, instead of showing the pages it got", async () => {
    serve({ 1: Array.from({ length: 100 }, (_, i) => tx(`a${i}`, CAMPAIGN)) }, 150);
    await expect(agentExecutions(AGENT, CAMPAIGN)).rejects.toThrow(/HTTP 500/);
  });
});
