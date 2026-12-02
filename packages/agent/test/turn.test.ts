import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseEther, type Address } from "viem";

import type { HouseholdFacts } from "../src/chain/households.js";
import type { AgentConfig } from "../src/config.js";
import type { ModelResult } from "../src/decide/callModel.js";
import { Allowance, createGuards, nextUtcMidnight } from "../src/limits.js";
import { reasonHash, safeError } from "../src/privacy.js";
import { REPLIES } from "../src/replies.js";
import { pickLink } from "../src/status.js";
import { helpTurn, type TurnDeps } from "../src/turn.js";

const HOUSEHOLD = "0x8A8420d125Bf70EC4E66Ca248e9eA8bdE1A4e021" as Address;
const config = { agentKeySeed: "11".repeat(32) } as AgentConfig;
const baseFacts: HouseholdFacts = {
  household: HOUSEHOLD,
  ngo: "0xA5F562589e883CCe7392C5820a30Fd87B8A0b803",
  payer: "0x31adE01422288996730609df1A1dDd61915c36E7",
  registered: true,
  paid: false,
  paused: false,
  over: false,
  endTime: 1798761599n,
  grantWei: parseEther("5"),
  grantQor: 5,
  reserveWei: parseEther("10"),
  maxExceptionWei: parseEther("25"),
};
const session = { household: HOUSEHOLD, nonce: "1", expiry: "1", signature: {} };
const decision = (action: string, amountQor = 0, reasonCode = "eligible"): ModelResult => ({ decision: { action, amountQor, reasonCode, reply: "model words" } as ModelResult["decision"], ms: 1 });

function harness(facts: Partial<HouseholdFacts> = {}, model: ModelResult = decision("grant"), clock = { t: 1_000_000 }) {
  const calls = { model: 0, agent: [] as string[], grants: 0 };
  let release: (() => void) | undefined;
  const hold = { grant: false };
  const deps: TurnDeps = {
    verifySession: async () => HOUSEHOLD,
    readFacts: async () => ({ ...baseFacts, ...facts }),
    callModel: async () => ((calls.model += 1), model),
    agentCall: (async (_c: unknown, call: { functionName: string }) => (calls.agent.push(call.functionName), { txHash: "0xabc", success: true })) as TurnDeps["agentCall"],
    payGrant: (async () => {
      calls.grants += 1;
      if (hold.grant) await new Promise<void>((r) => (release = r));
      return { success: true, txHash: "0xdef" };
    }) as unknown as TurnDeps["payGrant"],
    now: () => clock.t,
  };
  return { deps, calls, hold, release: () => release?.(), clock };
}

describe("an account no officer registered costs the agent nothing", () => {
  it("answers with fixed text and sends no transaction, however many times it writes", async () => {
    const h = harness({ registered: false });
    const guards = createGuards();
    for (let i = 0; i < 15; i++) {
      const r = await helpTurn(config, { session, message: `hello ${i}` }, h.deps, guards);
      assert.equal(r.reply, REPLIES.notRegistered);
    }
    assert.deepEqual(h.calls.agent, []);
    assert.equal(h.calls.model, 0);
  });
});

describe("a registered household cannot spend the agent's fees or the AI key's credit without limit", () => {
  it("records at most three refusals an hour", async () => {
    const h = harness({ paid: true }, decision("refuse", 0, "already_paid"));
    const guards = createGuards();
    for (let i = 0; i < 10; i++) await helpTurn(config, { session, message: `again ${i}` }, h.deps, guards);
    assert.equal(h.calls.agent.filter((f) => f === "recordDecision").length, 3);
  });

  it("answers at most twenty turns an hour, then makes no model call", async () => {
    const h = harness({ paid: true }, decision("refuse", 0, "already_paid"));
    const guards = createGuards();
    let last = "";
    for (let i = 0; i < 25; i++) last = (await helpTurn(config, { session, message: `again ${i}` }, h.deps, guards)).reply;
    assert.equal(h.calls.model, 20);
    assert.equal(last, REPLIES.tooMany);
  });

  it("sends at most two exception requests an hour", async () => {
    const h = harness({}, decision("exception", 10, "emergency"));
    const guards = createGuards();
    const replies: string[] = [];
    for (let i = 0; i < 5; i++) replies.push((await helpTurn(config, { session, message: "my child needs medicine" }, h.deps, guards)).reply);
    assert.equal(h.calls.agent.filter((f) => f === "requestException").length, 2);
    assert.equal(replies[4], REPLIES.alreadyAsked);
  });

  it("makes no more model calls than the whole campaign's hourly allowance", async () => {
    const h = harness({}, decision("refuse", 0, "unclear"));
    const guards = createGuards();
    guards.model = new Allowance(2, 3_600_000);
    const replies: string[] = [];
    for (const who of ["0x1", "0x2", "0x3"]) {
      h.deps.verifySession = async () => who as Address;
      replies.push((await helpTurn(config, { session, message: "hi" }, h.deps, guards)).reply);
    }
    assert.equal(h.calls.model, 2);
    assert.equal(replies[2], REPLIES.crowded);
  });
});

describe("one payment at a time per household", () => {
  it("lets a second message wait instead of sending a second payment", async () => {
    const h = harness();
    h.hold.grant = true;
    const guards = createGuards();
    const first = helpTurn(config, { session, message: "we need food" }, h.deps, guards);
    await new Promise((r) => setTimeout(r, 20));
    const second = await helpTurn(config, { session, message: "we need food" }, h.deps, guards);
    assert.equal(second.reply, REPLIES.busy);
    h.release();
    assert.equal((await first).action, "grant");
    assert.equal(h.calls.grants, 1);
  });
});

describe("a used-up daily cap stops further payments until 00:00 UTC", () => {
  it("sends no payment once the chain has said the cap is reached", async () => {
    const h = harness();
    h.deps.payGrant = (async () => ({ success: false, txHash: "0x1", refusal: { kind: "limit", code: 5 } })) as unknown as TurnDeps["payGrant"];
    const guards = createGuards();
    let grants = 0;
    const counted = h.deps.payGrant;
    h.deps.payGrant = ((...a: Parameters<TurnDeps["payGrant"]>) => ((grants += 1), counted(...a))) as TurnDeps["payGrant"];
    const first = await helpTurn(config, { session, message: "help" }, h.deps, guards);
    assert.equal(first.reply, REPLIES.dailyCap);
    const second = await helpTurn(config, { session, message: "help" }, h.deps, guards);
    assert.equal(second.reply, REPLIES.dailyCap);
    assert.equal(grants, 1);
    assert.equal(guards.capUntil, nextUtcMidnight(1_000_000));
  });
});

describe("a payer account that has run out", () => {
  it("tells the household in plain English instead of a generic failure", async () => {
    const h = harness();
    h.deps.payGrant = (async () => ({ success: false, txHash: "0x1", reason: "The chain refused the agent's transaction: insufficient balance for transfer", refusal: { kind: "chain" } })) as unknown as TurnDeps["payGrant"];
    const r = await helpTurn(config, { session, message: "help" }, h.deps, createGuards());
    assert.equal(r.reply, REPLIES.floatLow);
  });
});

describe("what goes on chain about a message", () => {
  it("keys the message hash, so nobody can test a guess against it", () => {
    const a = reasonHash(config, HOUSEHOLD, "I need insulin");
    const b = reasonHash({ agentKeySeed: "22".repeat(32) } as AgentConfig, HOUSEHOLD, "I need insulin");
    assert.match(a, /^0x[0-9a-f]{64}$/);
    assert.notEqual(a, b);
    assert.equal(a, reasonHash(config, HOUSEHOLD.toLowerCase() as Address, "I need insulin"));
  });
  it("logs an error without a web address", () => {
    const line = safeError(new Error("fetch failed for https://rpc.example/v1/SECRETKEY123 and more"));
    assert.ok(!line.includes("SECRETKEY123"), line);
  });
});

describe("Allowance", () => {
  it("lets a key through again once its window has passed", () => {
    let t = 0;
    const a = new Allowance(2, 1000, () => t);
    assert.deepEqual([a.take("k"), a.take("k"), a.take("k")], [true, true, false]);
    assert.equal(a.take("other"), true);
    t = 1001;
    assert.equal(a.take("k"), true);
  });
});

describe("the agent key's link as the dashboards show it", () => {
  const entry = (expiryUnix: number, revoked = false, pubkeyHex = "0xAB") => ({ pubkeyHex, revoked, expiryUnix: BigInt(expiryUnix), permissions: ["evm"] });
  it("shows the live link, not an older expired or revoked one that comes first", () => {
    const { link, several } = pickLink([entry(100), entry(5000, true), entry(9000)], "ab", 1000);
    assert.equal(link?.expiryUnix, 9000n);
    assert.equal(several, false);
  });
  it("warns when two links are live, and shows the later", () => {
    const { link, several } = pickLink([entry(8000), entry(9000)], "ab", 1000);
    assert.equal(link?.expiryUnix, 9000n);
    assert.equal(several, true);
  });
  it("shows no link when the only one has expired", () => {
    assert.equal(pickLink([entry(100)], "ab", 1000).link, undefined);
  });
  it("ignores other keys", () => {
    assert.equal(pickLink([entry(9000, false, "0xCD")], "ab", 1000).link, undefined);
  });
});
