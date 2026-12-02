import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { artifacts, network } from "hardhat";
import { getAddress, keccak256, toHex, type Address, type Hex } from "viem";
import { createTestSigner, installPqcDoubles } from "../../helpers/pqcDoubles.js";

const CHAIN = "qorechain-diana";
const vectors = JSON.parse(readFileSync(new URL("../vectors/texts.json", import.meta.url), "utf8"));
const seed = (b: number) => new Uint8Array(32).fill(b);
const idHash = (n: number): Hex => keccak256(toHex(`id-${n}`));

async function setup() {
  const { viem, provider } = await network.create();
  await installPqcDoubles(provider, artifacts);
  const [ngo, officer, outsider, h1, h2, h3] = await viem.getWalletClients();
  const registry = await viem.deployContract("BeneficiaryRegistry", [ngo.account.address]);
  await registry.write.addOfficer([officer.account.address]);
  const officerKey = await createTestSigner({ writer: ngo, signer: officer.account.address, seed: seed(11) });
  const outsiderKey = await createTestSigner({ writer: ngo, signer: outsider.account.address, seed: seed(12) });

  const expiry = BigInt(Math.floor(Date.now() / 1000)) + 86_400n * 365n;
  async function signed(key: typeof officerKey, household: Address, hash: Hex, nonce: bigint, by = officer) {
    const text = await registry.read.registrationText([by.account.address, household, hash, nonce, expiry]);
    return (await key.sign(CHAIN, text)).signatureHex;
  }

  return { viem, registry, ngo, officer, outsider, h1, h2, h3, officerKey, outsiderKey, signed, expiry };
}

describe("BeneficiaryRegistry", async () => {
  it("lets only the NGO add officers", async () => {
    const { viem, registry, outsider, officer } = await setup();
    assert.equal(await registry.read.isOfficer([officer.account.address]), true);
    await viem.assertions.revertWithCustomError(
      registry.write.addOfficer([outsider.account.address], { account: outsider.account }),
      registry,
      "NotNGO",
    );
    assert.equal(await registry.read.isOfficer([outsider.account.address]), false);
  });

  it("registers a household with the officer's signed text", async () => {
    const { viem, registry, officer, h1, officerKey, signed, expiry } = await setup();
    const sig = await signed(officerKey, h1.account.address, idHash(1), 1n);
    await viem.assertions.emitWithArgs(
      registry.write.register([h1.account.address, idHash(1), 1n, expiry, sig], { account: officer.account }),
      registry,
      "Registered",
      [getAddress(h1.account.address), idHash(1), getAddress(officer.account.address)],
    );
    assert.equal(await registry.read.isRegistered([h1.account.address]), true);
    const [hash, by] = await registry.read.household([h1.account.address]);
    assert.equal(hash, idHash(1));
    assert.equal(by, getAddress(officer.account.address));
  });

  it("refuses a registration sent by someone who is not an officer", async () => {
    const { viem, registry, outsider, h1, outsiderKey, signed, expiry } = await setup();
    const sig = await signed(outsiderKey, h1.account.address, idHash(1), 1n, outsider);
    await viem.assertions.revertWithCustomError(
      registry.write.register([h1.account.address, idHash(1), 1n, expiry, sig], { account: outsider.account }),
      registry,
      "NotOfficer",
    );
  });

  it("refuses a forged registration: the signature is for another household", async () => {
    const { viem, registry, officer, h1, h2, officerKey, signed, expiry } = await setup();
    const sig = await signed(officerKey, h1.account.address, idHash(1), 1n);
    await viem.assertions.revertWithCustomError(
      registry.write.register([h2.account.address, idHash(1), 1n, expiry, sig], { account: officer.account }),
      registry,
      "BadSignature",
    );
  });

  it("refuses a registration signed by another officer's key", async () => {
    const { viem, registry, officer, h1, outsiderKey, signed, expiry } = await setup();
    const sig = await signed(outsiderKey, h1.account.address, idHash(1), 1n);
    await viem.assertions.revertWithCustomError(
      registry.write.register([h1.account.address, idHash(1), 1n, expiry, sig], { account: officer.account }),
      registry,
      "BadSignature",
    );
  });

  it("refuses a replayed registration and a reused nonce", async () => {
    const { viem, registry, officer, h1, h2, officerKey, signed, expiry } = await setup();
    const sig = await signed(officerKey, h1.account.address, idHash(1), 1n);
    await registry.write.register([h1.account.address, idHash(1), 1n, expiry, sig], { account: officer.account });
    await viem.assertions.revertWithCustomError(
      registry.write.register([h1.account.address, idHash(1), 1n, expiry, sig], { account: officer.account }),
      registry,
      "AlreadyRegistered",
    );
    const sig2 = await signed(officerKey, h2.account.address, idHash(2), 1n);
    await viem.assertions.revertWithCustomError(
      registry.write.register([h2.account.address, idHash(2), 1n, expiry, sig2], { account: officer.account }),
      registry,
      "NonceUsed",
    );
  });

  it("refuses an ID hash that was already used", async () => {
    const { viem, registry, officer, h1, h2, officerKey, signed, expiry } = await setup();
    const sig = await signed(officerKey, h1.account.address, idHash(1), 1n);
    await registry.write.register([h1.account.address, idHash(1), 1n, expiry, sig], { account: officer.account });
    const sig2 = await signed(officerKey, h2.account.address, idHash(1), 2n);
    await viem.assertions.revertWithCustomError(
      registry.write.register([h2.account.address, idHash(1), 2n, expiry, sig2], { account: officer.account }),
      registry,
      "IdHashUsed",
    );
  });

  it("refuses an officer whose key has no proof of possession", async () => {
    const { viem, registry, officer, h1, officerKey, signed, expiry } = await setup();
    await officerKey.setStatus({ possessionProven: false });
    const sig = await signed(officerKey, h1.account.address, idHash(1), 1n);
    await viem.assertions.revertWithCustomError(
      registry.write.register([h1.account.address, idHash(1), 1n, expiry, sig], { account: officer.account }),
      registry,
      "PossessionNotProven",
    );
  });

  it("builds the registration text of the shared vector", async () => {
    const { registry } = await setup();
    const v = vectors.vectors.find((x: { name: string }) => x.name === "registration");
    const text = await registry.read.registrationText([v.fields.officer, v.fields.household, v.fields.idHash, BigInt(v.fields.nonce), BigInt(v.fields.expiry)]);
    assert.equal(text, v.expected.replace(v.contract.toLowerCase(), registry.address.toLowerCase()));
  });
});
