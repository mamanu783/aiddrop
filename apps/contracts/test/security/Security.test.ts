import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { artifacts, network } from "hardhat";
import { getAddress, keccak256, parseEther, toHex, type Address, type Hex } from "viem";
import { createTestSigner, installPqcDoubles } from "../../helpers/pqcDoubles.js";

const CHAIN = "qorechain-diana";
const GRANT = parseEther("5");
const DAY = 86_400n;
const seed = (b: number) => new Uint8Array(32).fill(b);
const idHash = (n: number): Hex => keccak256(toHex(`id-${n}`));

async function setup() {
  const { viem, provider, networkHelpers } = await network.create();
  await installPqcDoubles(provider, artifacts);
  const [ngo, officer, officer2, agent, payer, outsider, h1, h2, h3] = await viem.getWalletClients();
  const publicClient = await viem.getPublicClient();
  const now = BigInt(await networkHelpers.time.latest());
  const endTime = now + 30n * DAY;
  const registry = await viem.deployContract("BeneficiaryRegistry", [ngo.account.address]);
  const campaign = await viem.deployContract("Campaign", [
    ngo.account.address,
    registry.address,
    agent.account.address,
    payer.account.address,
    GRANT,
    endTime,
  ]);
  await registry.write.addOfficer([officer.account.address]);
  await registry.write.addOfficer([officer2.account.address]);
  const officerKey = await createTestSigner({ writer: ngo, signer: officer.account.address, seed: seed(31) });
  const officer2Key = await createTestSigner({ writer: ngo, signer: officer2.account.address, seed: seed(32) });

  async function register(who: typeof officer, key: typeof officerKey, household: Address, hash: Hex, nonce: bigint, expiry = endTime) {
    const text = await registry.read.registrationText([who.account.address, household, hash, nonce, expiry]);
    const sig = (await key.sign(CHAIN, text)).signatureHex;
    return registry.write.register([household, hash, nonce, expiry, sig], { account: who.account });
  }
  return { viem, networkHelpers, publicClient, registry, campaign, ngo, officer, officer2, agent, payer, outsider, h1, h2, h3, officerKey, officer2Key, endTime, register };
}

describe("Registry: ending an officer's or a household's access", async () => {
  it("lets the NGO remove an officer, who can then register no one", async () => {
    const { viem, registry, ngo, officer, h1, officerKey, register } = await setup();
    await viem.assertions.emitWithArgs(registry.write.removeOfficer([officer.account.address], { account: ngo.account }), registry, "OfficerRemoved", [getAddress(officer.account.address)]);
    assert.equal(await registry.read.isOfficer([officer.account.address]), false);
    await viem.assertions.revertWithCustomError(register(officer, officerKey, h1.account.address, idHash(1), 1n), registry, "NotOfficer");
  });

  it("lets only the NGO remove an officer", async () => {
    const { viem, registry, outsider, officer } = await setup();
    await viem.assertions.revertWithCustomError(registry.write.removeOfficer([officer.account.address], { account: outsider.account }), registry, "NotNGO");
    assert.equal(await registry.read.isOfficer([officer.account.address]), true);
  });

  it("lets the NGO revoke a household, frees its ID hash, and lets only the NGO do it", async () => {
    const { viem, registry, campaign, ngo, officer, outsider, h1, h2, officerKey, register, payer } = await setup();
    await register(officer, officerKey, h1.account.address, idHash(1), 1n);
    await viem.assertions.revertWithCustomError(registry.write.revokeHousehold([h1.account.address], { account: outsider.account }), registry, "NotNGO");
    await viem.assertions.emitWithArgs(registry.write.revokeHousehold([h1.account.address], { account: ngo.account }), registry, "HouseholdRevoked", [getAddress(h1.account.address), idHash(1)]);
    assert.equal(await registry.read.isRegistered([h1.account.address]), false);
    assert.equal(await registry.read.usedIdHash([idHash(1)]), false);
    await viem.assertions.revertWithCustomError(campaign.write.payGrant([h1.account.address], { value: GRANT, account: payer.account }), campaign, "NotRegistered");
    await viem.assertions.revertWithCustomError(registry.write.revokeHousehold([h2.account.address], { account: ngo.account }), registry, "NotRegistered");
  });
});

describe("Registry: the registration text names the officer and expires", async () => {
  it("refuses an expired registration", async () => {
    const { viem, networkHelpers, registry, officer, h1, officerKey, register } = await setup();
    const expiry = BigInt(await networkHelpers.time.latest()) + 100n;
    await networkHelpers.time.increaseTo(expiry + 10n);
    await viem.assertions.revertWithCustomError(register(officer, officerKey, h1.account.address, idHash(1), 1n, expiry), registry, "Expired");
  });

  it("refuses another officer's copy of a signed registration", async () => {
    const { viem, registry, officer, officer2, h1, officerKey, endTime } = await setup();
    const text = await registry.read.registrationText([officer.account.address, h1.account.address, idHash(1), 1n, endTime]);
    const sig = (await officerKey.sign(CHAIN, text)).signatureHex;
    await viem.assertions.revertWithCustomError(registry.write.register([h1.account.address, idHash(1), 1n, endTime, sig], { account: officer2.account }), registry, "BadSignature");
  });

  it("builds the text with the officer and the expiry", async () => {
    const { registry, officer, h1, endTime } = await setup();
    const text = await registry.read.registrationText([officer.account.address, h1.account.address, idHash(1), 7n, endTime]);
    const parts = text.split("|");
    assert.equal(parts.length, 9);
    assert.deepEqual(parts.slice(0, 3), ["aiddrop-v1", "register", "9800"]);
    assert.equal(parts[3], registry.address.toLowerCase());
    assert.equal(parts[4], officer.account.address.toLowerCase());
    assert.equal(parts[8], endTime.toString());
  });
});

describe("Campaign: the payer account", async () => {
  it("accepts payGrant only from the payer, not from the NGO or the agent account", async () => {
    const { viem, registry, campaign, ngo, agent, payer, officer, h1, officerKey, register, publicClient } = await setup();
    await register(officer, officerKey, h1.account.address, idHash(1), 1n);
    for (const who of [ngo, agent, h1]) {
      await viem.assertions.revertWithCustomError(campaign.write.payGrant([h1.account.address], { value: GRANT, account: who.account }), campaign, "NotPayer");
    }
    const before = await publicClient.getBalance({ address: h1.account.address });
    await campaign.write.payGrant([h1.account.address], { value: GRANT, account: payer.account });
    assert.equal((await publicClient.getBalance({ address: h1.account.address })) - before, GRANT);
    assert.equal(getAddress(await campaign.read.payer()), getAddress(payer.account.address));
    assert.ok(registry.address);
  });

  it("refuses a deployment where the NGO, the agent account and the payer are not three different accounts", async () => {
    const { viem, registry, ngo, agent, payer, endTime } = await setup();
    const zero = "0x0000000000000000000000000000000000000000" as Address;
    const deploy = (n: Address, a: Address, p: Address, g = GRANT) => viem.deployContract("Campaign", [n, registry.address, a, p, g, endTime]);
    await assert.rejects(deploy(ngo.account.address, agent.account.address, ngo.account.address), /SameAccount/);
    await assert.rejects(deploy(ngo.account.address, agent.account.address, agent.account.address), /SameAccount/);
    await assert.rejects(deploy(ngo.account.address, ngo.account.address, payer.account.address), /SameAccount/);
    await assert.rejects(deploy(ngo.account.address, agent.account.address, zero), /ZeroAddress/);
    await assert.rejects(deploy(ngo.account.address, agent.account.address, payer.account.address, GRANT + 1n), /WrongAmount/);
  });

  it("pays one grant per ID even if the household is revoked and registered again under a new address", async () => {
    const { viem, registry, campaign, ngo, payer, officer, h1, h2, officerKey, register } = await setup();
    await register(officer, officerKey, h1.account.address, idHash(1), 1n);
    await campaign.write.payGrant([h1.account.address], { value: GRANT, account: payer.account });
    await registry.write.revokeHousehold([h1.account.address], { account: ngo.account });
    await register(officer, officerKey, h2.account.address, idHash(1), 2n);
    await viem.assertions.revertWithCustomError(campaign.write.payGrant([h2.account.address], { value: GRANT, account: payer.account }), campaign, "AlreadyPaid");
  });
});

describe("Campaign: amounts the chain can carry", async () => {
  it("refuses an exception request that is not a whole number of uqor", async () => {
    const { viem, campaign, agent, officer, h1, officerKey, register } = await setup();
    await register(officer, officerKey, h1.account.address, idHash(1), 1n);
    await viem.assertions.revertWithCustomError(campaign.write.requestException([h1.account.address, parseEther("5") + 1n, keccak256(toHex("why"))], { account: agent.account }), campaign, "WrongAmount");
    await campaign.write.requestException([h1.account.address, parseEther("5") + 10n ** 12n, keccak256(toHex("why"))], { account: agent.account });
  });
});
