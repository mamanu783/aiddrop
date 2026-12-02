import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { WalletError, qorexStatus, signWithQorex } from "../src/index.js";

const SIGNER = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const text = "aiddrop-v1|session|9800|x";
const base64 = (n: number) => Buffer.alloc(n, 7).toString("base64");
const install = (native: unknown) => ((globalThis as { qorex?: unknown }).qorex = { native });
afterEach(() => delete (globalThis as { qorex?: unknown }).qorex);

describe("QoreX detection", () => {
  it("reports no QoreX when the page has none", () => {
    assert.deepEqual(qorexStatus(), { present: false, canSignText: false });
  });
  it("reads the declared capabilities, and falls back to the method when none are declared", () => {
    install({ capabilities: ["signAndBroadcast"], signArbitrary: async () => ({}) });
    assert.equal(qorexStatus().canSignText, false);
    install({ signArbitrary: async () => ({}) });
    assert.equal(qorexStatus().canSignText, true);
  });
});

describe("signing text with QoreX", () => {
  it("returns the 4,627-byte ML-DSA-87 signature as hex, and the whole answer", async () => {
    const raw = { pq: { signature: base64(4627) } };
    let asked: unknown[] = [];
    install({ signArbitrary: async (...args: unknown[]) => ((asked = args), raw) });
    const out = await signWithQorex({ chainId: "qorechain-diana", signer: SIGNER, text });
    assert.equal(out.pqSignatureHex.length, 2 + 4627 * 2);
    assert.equal(out.raw, raw);
    assert.equal(asked[0], "qorechain-diana");
    assert.match(String(asked[1]), /^qor1/);
    assert.equal(asked[2], text);
  });
  it("refuses a signature of the wrong size, a missing one, and a text QoreX can't sign", async () => {
    install({ signArbitrary: async () => ({ pq: { signature: base64(100) } }) });
    await assert.rejects(signWithQorex({ chainId: "c", signer: SIGNER, text }), WalletError);
    install({ signArbitrary: async () => ({}) });
    await assert.rejects(signWithQorex({ chainId: "c", signer: SIGNER, text }), /post-quantum signature/);
    await assert.rejects(signWithQorex({ chainId: "c", signer: SIGNER, text: "qorechain-x" }));
  });
  it("says in plain English when the person declines or QoreX has no key yet", async () => {
    install({ signArbitrary: async () => Promise.reject(Object.assign(new Error("User rejected"), { code: 4001 })) });
    await assert.rejects(signWithQorex({ chainId: "c", signer: SIGNER, text }), /declined/);
    install({ signArbitrary: async () => Promise.reject(Object.assign(new Error("x"), { reason: "pqc-key-missing" })) });
    await assert.rejects(signWithQorex({ chainId: "c", signer: SIGNER, text }), /registered/);
  });
  it("refuses when QoreX is not installed", async () => {
    await assert.rejects(signWithQorex({ chainId: "c", signer: SIGNER, text }), /isn't installed/);
  });
});
