import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { artifacts, network } from "hardhat";
import { keccak256, toHex, type Hex } from "viem";

import { createTestSigner, installPqcDoubles } from "../../helpers/pqcDoubles.js";

const CHAIN = "qorechain-diana";
const FAR = 4_000_000_000n;
const hash: Hex = keccak256(toHex("some id"));

// The registry is the simplest contract that runs the whole check; each case changes one thing.
async function setup() {
  const { viem, provider } = await network.create();
  await installPqcDoubles(provider, artifacts);
  const [ngo, officer, household] = await viem.getWalletClients();
  const registry = await viem.deployContract("BeneficiaryRegistry", [ngo.account.address]);
  await registry.write.addOfficer([officer.account.address]);
  const key = await createTestSigner({ writer: ngo, signer: officer.account.address, seed: new Uint8Array(32).fill(41) });
  const text = await registry.read.registrationText([officer.account.address, household.account.address, hash, 1n, FAR]);
  const register = (sig: Hex) => registry.write.register([household.account.address, hash, 1n, FAR, sig], { account: officer.account });
  return { viem, registry, key, text, register, ngo, officer };
}

describe("SignatureCheck", () => {
  it("accepts a signature the precompile accepts", async () => {
    const { registry, key, text, register } = await setup();
    await register((await key.sign(CHAIN, text)).signatureHex);
    assert.equal(await registry.read.usedIdHash([hash]), true);
  });

  it("refuses a signature of the wrong length before calling any precompile", async () => {
    const { viem, registry, register } = await setup();
    await viem.assertions.revertWithCustomErrorWithArgs(register("0x1234"), registry, "BadSignatureLength", [2n]);
  });

  it("refuses a signature the precompile does not accept", async () => {
    const { viem, registry, register } = await setup();
    await viem.assertions.revertWithCustomError(register(toHex(new Uint8Array(4627).fill(9))), registry, "BadSignature");
  });

  it("refuses a signature made for another chain", async () => {
    const { viem, registry, key, text, register } = await setup();
    await viem.assertions.revertWithCustomError(register((await key.sign("qorechain-vladi", text)).signatureHex), registry, "BadSignature");
  });

  it("refuses an account with no registered key, a key of another algorithm, and a key without proof of possession", async () => {
    const { viem, registry, key, text, register } = await setup();
    const sig = (await key.sign(CHAIN, text)).signatureHex;
    await key.setStatus({ registered: false });
    await viem.assertions.revertWithCustomError(register(sig), registry, "KeyNotRegistered");
    await key.setStatus({ registered: true, algorithmId: 2 });
    await viem.assertions.revertWithCustomErrorWithArgs(register(sig), registry, "UnsupportedAlgorithm", [2]);
    await key.setStatus({ algorithmId: 1, possessionProven: false });
    await viem.assertions.revertWithCustomError(register(sig), registry, "PossessionNotProven");
  });

  it("stops accepting a signature once the account's key is replaced", async () => {
    const { viem, registry, key, text, register, ngo, officer } = await setup();
    const sig = (await key.sign(CHAIN, text)).signatureHex;
    await createTestSigner({ writer: ngo, signer: officer.account.address, seed: new Uint8Array(32).fill(99) });
    await viem.assertions.revertWithCustomError(register(sig), registry, "BadSignature");
  });
});
