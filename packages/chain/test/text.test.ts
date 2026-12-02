import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { checkSignableText, signedText, toEvmAddress, toQorAddress } from "../src/index.js";

const vectors = JSON.parse(readFileSync(new URL("../../../apps/contracts/test/vectors/texts.json", import.meta.url), "utf8")) as {
  vectors: { name: string; action: string; contract: string; fields: Record<string, string>; expected: string }[];
};
const v = (name: string) => vectors.vectors.find((x) => x.name === name)!;
const A = { address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" };

describe("signed texts match the shared vectors the contracts are tested against", () => {
  it("registration", () => {
    const { contract, fields, expected } = v("registration");
    const text = signedText("aiddrop-v1", "register", [{ address: contract }, { address: fields.officer! }, { address: fields.household! }, { bytes32: fields.idHash! }, { uint: fields.nonce! }, { uint: fields.expiry! }]);
    assert.equal(text, expected);
  });
  it("exception", () => {
    const { contract, fields, expected } = v("exception");
    assert.equal(signedText("aiddrop-v1", "exception", [{ address: contract }, { address: fields.household! }, { uint: fields.amount! }, { uint: fields.nonce! }, { uint: fields.expiry! }]), expected);
  });
  it("pause and resume", () => {
    for (const name of ["pause", "resume"]) {
      const { contract, fields, expected } = v(name);
      assert.equal(signedText("aiddrop-v1", "pause", [{ address: contract }, { literal: fields.paused! }, { uint: fields.nonce! }, { uint: fields.expiry! }]), expected);
    }
  });
  it("session", () => {
    const { contract, fields, expected } = v("session");
    assert.equal(signedText("aiddrop-v1", "session", [{ address: contract }, { address: fields.household! }, { uint: fields.nonce! }, { uint: fields.expiry! }]), expected);
  });
});

describe("signedText", () => {
  it("writes addresses and 32-byte values in lowercase and numbers in plain decimal", () => {
    const text = signedText("a", "b", [A, { bytes32: `0x${"AB".repeat(32)}` }, { uint: 7n }, { uint: "0012" }, { uint: 0 }]);
    assert.equal(text, `a|b|9800|${A.address.toLowerCase()}|0x${"ab".repeat(32)}|7|12|0`);
  });
  it("refuses a malformed address, 32-byte value or number, and a separator inside a literal", () => {
    assert.throws(() => signedText("a", "b", [{ address: "0x12" }]));
    assert.throws(() => signedText("a", "b", [{ bytes32: "0x12" }]));
    for (const bad of ["-1", "1.5", "1e3", "", "0x10"]) assert.throws(() => signedText("a", "b", [{ uint: bad }]), bad);
    assert.throws(() => signedText("a", "b", [{ literal: "x|y" }]));
  });
  it("refuses a text QoreX can't sign: empty, over 4,096 bytes, or starting with a reserved domain", () => {
    assert.throws(() => checkSignableText(""));
    assert.throws(() => checkSignableText("x".repeat(4097)));
    assert.throws(() => checkSignableText("qorechain-msg-v1|anything"));
    checkSignableText("x".repeat(4096));
  });
});

describe("addresses", () => {
  it("converts between the two forms of the same 20 bytes", () => {
    const qor = toQorAddress(A.address);
    assert.match(qor, /^qor1[0-9a-z]+$/);
    assert.equal(toEvmAddress(qor).toLowerCase(), A.address.toLowerCase());
    assert.throws(() => toQorAddress("not an address"));
  });
});
