import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ChainRefusal, checkLinkRule, checkSignedInstruction, checkTargets, outcomeFrom, refusalFrom, renewalReason } from "../src/node/index.js";
import { signedText } from "../src/index.js";

const SIGNER = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const CAMPAIGN = "0xe9Da390c514cB4623cA02C1A89B6d8D6687e9A94";
const NOW = 1_800_000_000;
const sig = { classical: { publicKey: "a", signature: "b" }, pq: { signature: "c" } } as never;
const text = (action: string, expiry: number) => signedText("aiddrop-v1", action, [{ address: CAMPAIGN }, { uint: 1 }, { uint: expiry }]);
const base = { rest: "http://127.0.0.1:1", chainId: "qorechain-diana", signer: SIGNER, signature: sig, app: "aiddrop-v1", nowUnix: NOW };
const ok = async () => ({ possessionProven: true });
const kind = (p: Promise<unknown>) => p.then(() => "accepted", (e: ChainRefusal) => e.kind);

describe("checkSignedInstruction", () => {
  it("accepts a text for this app and action that has not expired", async () => {
    const r = await checkSignedInstruction({ ...base, text: text("pause", NOW + 60), action: "pause", verify: ok });
    assert.equal(r.expiryUnix, BigInt(NOW + 60));
    assert.equal(r.fields.length, 3);
  });
  it("refuses an expired text, another action, another app and another chain", async () => {
    assert.equal(await kind(checkSignedInstruction({ ...base, text: text("pause", NOW), action: "pause", verify: ok })), "expired");
    assert.equal(await kind(checkSignedInstruction({ ...base, text: text("pause", NOW + 60), action: "exception", verify: ok })), "not-allowed");
    assert.equal(await kind(checkSignedInstruction({ ...base, app: "other-v1", text: text("pause", NOW + 60), action: "pause", verify: ok })), "not-allowed");
    assert.equal(await kind(checkSignedInstruction({ ...base, text: text("pause", NOW + 60).replace("|9800|", "|1|"), action: "pause", verify: ok })), "not-allowed");
  });
  it("refuses a signature the chain's check rejects, and a key without proof of possession", async () => {
    const t = text("pause", NOW + 60);
    assert.equal(await kind(checkSignedInstruction({ ...base, text: t, action: "pause", verify: async () => Promise.reject(new Error("bad")) })), "not-allowed");
    assert.equal(await kind(checkSignedInstruction({ ...base, text: t, action: "pause", verify: async () => ({ possessionProven: false }) })), "not-allowed");
  });
  it("refuses a text with no numeric expiry and one QoreX could not sign", async () => {
    assert.equal(await kind(checkSignedInstruction({ ...base, text: "aiddrop-v1|pause|9800|x", action: "pause", verify: ok })), "invalid-input");
    assert.equal(await kind(checkSignedInstruction({ ...base, text: "", action: "pause", verify: ok })), "invalid-input");
  });
});

describe("chain refusals", () => {
  it("are recognised by code and codespace, or by the chain's registered text", () => {
    assert.equal(refusalFrom({ code: 5, codespace: "abstractaccount" }).kind, "limit");
    assert.equal(refusalFrom({ reason: "agent: authenticator not permitted for this action" }).kind, "not-allowed");
    assert.equal(refusalFrom({ code: 21, codespace: "pqc" }).kind, "relayer-signature");
    const other = refusalFrom({ code: 99, codespace: "x", reason: "odd" });
    assert.equal(other.kind, "chain");
    assert.match(other.message, /odd/);
  });
  it("turn a transaction with a non-zero code into a failed outcome, and refuse a transaction with no execution", () => {
    const o = outcomeFrom({ code: 10, codespace: "abstractaccount", rawLog: "denied", txhash: "AB" });
    assert.equal(o.success, false);
    assert.equal(o.refusal?.kind, "not-allowed");
    assert.throws(() => outcomeFrom({ code: 0, txhash: "AB" }), /no agent execution/);
  });
});

describe("checkLinkRule", () => {
  const rule = { contract: CAMPAIGN, selectors: ["0x6dd97ed5"], perTxUqor: 5_000_000n, dailyUqor: 50_000_000n, expiryUnix: NOW + 86_400 };
  it("returns contract/selector pairs in lowercase", () => {
    assert.deepEqual(checkLinkRule(rule, NOW).allowedEvmCalls, [`${CAMPAIGN.toLowerCase()}/0x6dd97ed5`]);
  });
  it("refuses a rule with no limit, a per-payment limit above the daily one, a bad selector, no selector, a past expiry and one over 30 days", () => {
    for (const bad of [
      { perTxUqor: 0n },
      { perTxUqor: 60_000_000n },
      { selectors: ["0x12"] },
      { selectors: [] },
      { expiryUnix: NOW - 1 },
      { expiryUnix: NOW + 31 * 86_400 },
      { contract: "0x12" },
    ]) assert.throws(() => checkLinkRule({ ...rule, ...bad }, NOW), JSON.stringify(bad, (_k, x) => (typeof x === "bigint" ? String(x) : x)));
  });
});

describe("windows", () => {
  const live = { found: true, live: true, nativeOnly: false, allowedTargets: [CAMPAIGN], remainingBlocks: 5000n, remainingTxs: 100n, remainingValue: 5_000_000n } as never;
  it("are kept while they serve and renewed for the right reason", () => {
    assert.equal(renewalReason(live, [CAMPAIGN]), null);
    assert.equal(renewalReason({ found: false } as never, [CAMPAIGN]), "missing");
    assert.equal(renewalReason({ ...(live as object), live: false } as never, [CAMPAIGN]), "expired");
    assert.equal(renewalReason(live, [SIGNER]), "targets-changed");
    assert.equal(renewalReason({ ...(live as object), nativeOnly: true } as never, [CAMPAIGN]), "targets-changed");
    assert.equal(renewalReason({ ...(live as object), remainingBlocks: 50n } as never, [CAMPAIGN]), "few-blocks");
    assert.equal(renewalReason({ ...(live as object), remainingTxs: 1n } as never, [CAMPAIGN]), "few-txs");
    assert.equal(renewalReason({ ...(live as object), remainingValue: 10n } as never, [CAMPAIGN]), "little-value");
  });
  it("are never opened without targets, with a repeated target, or with more than sixteen", () => {
    assert.throws(() => checkTargets([]));
    assert.throws(() => checkTargets([CAMPAIGN, CAMPAIGN.toLowerCase()]));
    assert.throws(() => checkTargets(Array.from({ length: 17 }, (_, i) => `0x${String(i).padStart(40, "0")}`)));
    assert.deepEqual(checkTargets([CAMPAIGN]), [CAMPAIGN.toLowerCase()]);
  });
});
