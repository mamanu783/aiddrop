import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { artifacts, network } from "hardhat";
import { getAddress, keccak256, parseEther, toHex, type Address, type Hex } from "viem";
import { createTestSigner, installPqcDoubles } from "../../helpers/pqcDoubles.js";

const CHAIN = "qorechain-diana";
const GRANT = parseEther("5");
const DAY = 86_400n;
const vectors = JSON.parse(readFileSync(new URL("../vectors/texts.json", import.meta.url), "utf8"));
const seed = (b: number) => new Uint8Array(32).fill(b);
const idHash = (n: number): Hex => keccak256(toHex(`id-${n}`));

async function setup() {
  const { viem, provider, networkHelpers } = await network.create();
  await installPqcDoubles(provider, artifacts);
  const [ngo, officer, agent, outsider, h1, h2, stranger, payer] = await viem.getWalletClients();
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
  const officerKey = await createTestSigner({ writer: ngo, signer: officer.account.address, seed: seed(21) });
  const ngoKey = await createTestSigner({ writer: ngo, signer: ngo.account.address, seed: seed(22) });
  const outsiderKey = await createTestSigner({ writer: ngo, signer: outsider.account.address, seed: seed(23) });

  for (const [i, h] of [h1, h2].entries()) {
    const text = await registry.read.registrationText([officer.account.address, h.account.address, idHash(i), BigInt(i), endTime]);
    const sig = (await officerKey.sign(CHAIN, text)).signatureHex;
    await registry.write.register([h.account.address, idHash(i), BigInt(i), endTime, sig], { account: officer.account });
  }

  const balance = (a: Address) => publicClient.getBalance({ address: a });
  const exceptionSig = async (key: typeof ngoKey, household: Address, amount: bigint, nonce: bigint, expiry: bigint) =>
    (await key.sign(CHAIN, await campaign.read.exceptionText([household, amount, nonce, expiry]))).signatureHex;
  const pauseSig = async (key: typeof ngoKey, paused: boolean, nonce: bigint, expiry: bigint) =>
    (await key.sign(CHAIN, await campaign.read.pauseText([paused, nonce, expiry]))).signatureHex;

  return {
    viem, networkHelpers, registry, campaign, ngo, agent, outsider, h1, h2, stranger, payer,
    ngoKey, outsiderKey, endTime, balance, exceptionSig, pauseSig,
  };
}

describe("Campaign: grants", async () => {
  it("forwards exactly one grant to a registered household and leaves the reserve alone", async () => {
    const { viem, campaign, h1, balance, payer } = await setup();
    await campaign.write.deposit({ value: parseEther("10") });
    const before = await balance(h1.account.address);
    await viem.assertions.emitWithArgs(
      campaign.write.payGrant([h1.account.address], { value: GRANT, account: payer.account }),
      campaign,
      "GrantPaid",
      [getAddress(h1.account.address), GRANT],
    );
    assert.equal((await balance(h1.account.address)) - before, GRANT);
    assert.equal(await balance(campaign.address), parseEther("10"));
    assert.equal(await campaign.read.totalPaid(), GRANT);
    assert.equal(await campaign.read.paid([h1.account.address]), true);
  });

  it("pays each household once", async () => {
    const { viem, campaign, h1, payer } = await setup();
    await campaign.write.payGrant([h1.account.address], { value: GRANT, account: payer.account });
    await viem.assertions.revertWithCustomError(
      campaign.write.payGrant([h1.account.address], { value: GRANT, account: payer.account }),
      campaign,
      "AlreadyPaid",
    );
  });

  it("accepts only the exact grant size", async () => {
    const { viem, campaign, h1, payer } = await setup();
    for (const value of [GRANT - 1n, GRANT + 1n, 0n, GRANT * 2n]) {
      await viem.assertions.revertWithCustomError(
        campaign.write.payGrant([h1.account.address], { value, account: payer.account }),
        campaign,
        "WrongAmount",
      );
    }
  });

  it("refuses an unregistered address", async () => {
    const { viem, campaign, stranger, payer } = await setup();
    await viem.assertions.revertWithCustomError(
      campaign.write.payGrant([stranger.account.address], { value: GRANT, account: payer.account }),
      campaign,
      "NotRegistered",
    );
  });

  it("accepts payGrant only from the payer account, not from the NGO", async () => {
    const { viem, campaign, ngo, agent, outsider, h1 } = await setup();
    for (const who of [ngo, agent, outsider, h1]) {
      await viem.assertions.revertWithCustomError(
        campaign.write.payGrant([h1.account.address], { value: GRANT, account: who.account }),
        campaign,
        "NotPayer",
      );
    }
  });

  it("refuses grants from the end date on", async () => {
    const { viem, networkHelpers, campaign, h1, endTime, payer } = await setup();
    await networkHelpers.time.increaseTo(endTime);
    await viem.assertions.revertWithCustomError(
      campaign.write.payGrant([h1.account.address], { value: GRANT, account: payer.account }),
      campaign,
      "CampaignOver",
    );
  });
});

describe("Campaign: pause", async () => {
  it("pauses and resumes with the NGO's signature, relayed by the agent account", async () => {
    const { viem, campaign, agent, h1, pauseSig, ngoKey, endTime, payer } = await setup();
    const sig = await pauseSig(ngoKey, true, 1n, endTime);
    await viem.assertions.emitWithArgs(
      campaign.write.setPaused([true, 1n, endTime, sig], { account: agent.account }),
      campaign,
      "Paused",
      [true],
    );
    await viem.assertions.revertWithCustomError(
      campaign.write.payGrant([h1.account.address], { value: GRANT, account: payer.account }),
      campaign,
      "IsPaused",
    );
    const resume = await pauseSig(ngoKey, false, 2n, endTime);
    await campaign.write.setPaused([false, 2n, endTime, resume]);
    assert.equal(await campaign.read.paused(), false);
    await campaign.write.payGrant([h1.account.address], { value: GRANT, account: payer.account });
  });

  it("refuses a forged, replayed, expired or unrelayable pause", async () => {
    const { viem, networkHelpers, campaign, agent, outsider, pauseSig, ngoKey, outsiderKey, endTime } = await setup();
    const forged = await pauseSig(outsiderKey, true, 1n, endTime);
    await viem.assertions.revertWithCustomError(
      campaign.write.setPaused([true, 1n, endTime, forged], { account: agent.account }),
      campaign,
      "BadSignature",
    );
    const resumeSig = await pauseSig(ngoKey, false, 1n, endTime);
    await viem.assertions.revertWithCustomError(
      campaign.write.setPaused([true, 1n, endTime, resumeSig], { account: agent.account }),
      campaign,
      "BadSignature",
    );
    const good = await pauseSig(ngoKey, true, 1n, endTime);
    await viem.assertions.revertWithCustomError(
      campaign.write.setPaused([true, 1n, endTime, good], { account: outsider.account }),
      campaign,
      "NotAgent",
    );
    await campaign.write.setPaused([true, 1n, endTime, good], { account: agent.account });
    await viem.assertions.revertWithCustomError(
      campaign.write.setPaused([true, 1n, endTime, good], { account: agent.account }),
      campaign,
      "NonceUsed",
    );
    const now = BigInt(await networkHelpers.time.latest());
    const late = await pauseSig(ngoKey, false, 3n, now + 60n);
    await networkHelpers.time.increaseTo(now + 61n);
    await viem.assertions.revertWithCustomError(
      campaign.write.setPaused([false, 3n, now + 60n, late], { account: agent.account }),
      campaign,
      "Expired",
    );
  });
});

describe("Campaign: exceptions", async () => {
  it("records a request and pays it from the reserve with the NGO's signature", async () => {
    const { viem, campaign, agent, h1, balance, exceptionSig, ngoKey, endTime } = await setup();
    await campaign.write.deposit({ value: parseEther("30") });
    const amount = parseEther("12");
    const reason = keccak256(toHex("medical emergency"));
    await viem.assertions.emitWithArgs(
      campaign.write.requestException([h1.account.address, amount, reason], { account: agent.account }),
      campaign,
      "ExceptionRequested",
      [1n, getAddress(h1.account.address), amount, reason],
    );
    const sig = await exceptionSig(ngoKey, h1.account.address, amount, 1n, endTime);
    const before = await balance(h1.account.address);
    await viem.assertions.emitWithArgs(
      campaign.write.payException([h1.account.address, amount, 1n, endTime, sig], { account: agent.account }),
      campaign,
      "ExceptionPaid",
      [getAddress(h1.account.address), amount],
    );
    assert.equal((await balance(h1.account.address)) - before, amount);
    assert.equal(await balance(campaign.address), parseEther("18"));
    assert.equal(await campaign.read.exceptionsPaid(), amount);
  });

  it("refuses forged, replayed and expired approvals", async () => {
    const { viem, networkHelpers, campaign, agent, h1, h2, exceptionSig, ngoKey, outsiderKey, endTime } = await setup();
    await campaign.write.deposit({ value: parseEther("30") });
    const amount = parseEther("10");
    const forged = await exceptionSig(outsiderKey, h1.account.address, amount, 1n, endTime);
    await viem.assertions.revertWithCustomError(
      campaign.write.payException([h1.account.address, amount, 1n, endTime, forged], { account: agent.account }),
      campaign,
      "BadSignature",
    );
    const sig = await exceptionSig(ngoKey, h1.account.address, amount, 1n, endTime);
    await viem.assertions.revertWithCustomError(
      campaign.write.payException([h2.account.address, amount, 1n, endTime, sig], { account: agent.account }),
      campaign,
      "BadSignature",
    );
    await viem.assertions.revertWithCustomError(
      campaign.write.payException([h1.account.address, amount + 10n ** 12n, 1n, endTime, sig], { account: agent.account }),
      campaign,
      "BadSignature",
    );
    await campaign.write.payException([h1.account.address, amount, 1n, endTime, sig], { account: agent.account });
    await viem.assertions.revertWithCustomError(
      campaign.write.payException([h1.account.address, amount, 1n, endTime, sig], { account: agent.account }),
      campaign,
      "NonceUsed",
    );
    const now = BigInt(await networkHelpers.time.latest());
    const late = await exceptionSig(ngoKey, h1.account.address, amount, 2n, now + 60n);
    await networkHelpers.time.increaseTo(now + 61n);
    await viem.assertions.revertWithCustomError(
      campaign.write.payException([h1.account.address, amount, 2n, now + 60n, late], { account: agent.account }),
      campaign,
      "Expired",
    );
  });

  it("refuses more than the reserve and more than five grants", async () => {
    const { viem, campaign, agent, h1, exceptionSig, ngoKey, endTime } = await setup();
    await campaign.write.deposit({ value: parseEther("8") });
    const sig = await exceptionSig(ngoKey, h1.account.address, parseEther("9"), 1n, endTime);
    await viem.assertions.revertWithCustomError(
      campaign.write.payException([h1.account.address, parseEther("9"), 1n, endTime, sig], { account: agent.account }),
      campaign,
      "OverReserve",
    );
    const tooMuch = GRANT * 5n + 1n;
    await viem.assertions.revertWithCustomError(
      campaign.write.requestException([h1.account.address, tooMuch, toHex(0, { size: 32 })], { account: agent.account }),
      campaign,
      "WrongAmount",
    );
    await campaign.write.deposit({ value: parseEther("30") });
    const big = await exceptionSig(ngoKey, h1.account.address, tooMuch, 2n, endTime);
    await viem.assertions.revertWithCustomError(
      campaign.write.payException([h1.account.address, tooMuch, 2n, endTime, big], { account: agent.account }),
      campaign,
      "WrongAmount",
    );
  });

  it("accepts exception calls and decisions only from the agent account", async () => {
    const { viem, campaign, ngo, outsider, h1, exceptionSig, ngoKey, endTime } = await setup();
    await campaign.write.deposit({ value: parseEther("10") });
    const sig = await exceptionSig(ngoKey, h1.account.address, GRANT, 1n, endTime);
    for (const who of [ngo, outsider]) {
      await viem.assertions.revertWithCustomError(
        campaign.write.requestException([h1.account.address, GRANT, toHex(0, { size: 32 })], { account: who.account }),
        campaign,
        "NotAgent",
      );
      await viem.assertions.revertWithCustomError(
        campaign.write.payException([h1.account.address, GRANT, 1n, endTime, sig], { account: who.account }),
        campaign,
        "NotAgent",
      );
      await viem.assertions.revertWithCustomError(
        campaign.write.recordDecision([h1.account.address, 1, toHex(0, { size: 32 })], { account: who.account }),
        campaign,
        "NotAgent",
      );
    }
  });

  it("stops exception payments while paused", async () => {
    const { viem, campaign, agent, h1, exceptionSig, pauseSig, ngoKey, endTime } = await setup();
    await campaign.write.deposit({ value: parseEther("10") });
    await campaign.write.setPaused([true, 9n, endTime, await pauseSig(ngoKey, true, 9n, endTime)]);
    const sig = await exceptionSig(ngoKey, h1.account.address, GRANT, 1n, endTime);
    await viem.assertions.revertWithCustomError(
      campaign.write.payException([h1.account.address, GRANT, 1n, endTime, sig], { account: agent.account }),
      campaign,
      "IsPaused",
    );
  });

  it("records a decision from the agent account", async () => {
    const { viem, campaign, agent, h1 } = await setup();
    const hash = keccak256(toHex("refuse|already_paid"));
    await viem.assertions.emitWithArgs(
      campaign.write.recordDecision([h1.account.address, 2, hash], { account: agent.account }),
      campaign,
      "Decision",
      [getAddress(h1.account.address), 2, hash],
    );
  });
});

describe("Campaign: reserve and close", async () => {
  it("lets only the NGO deposit and withdraw", async () => {
    const { viem, campaign, outsider, balance } = await setup();
    await campaign.write.deposit({ value: parseEther("4") });
    await viem.assertions.revertWithCustomError(
      campaign.write.deposit({ value: 1n, account: outsider.account }),
      campaign,
      "NotNGO",
    );
    await viem.assertions.revertWithCustomError(
      campaign.write.withdraw([1n], { account: outsider.account }),
      campaign,
      "NotNGO",
    );
    await campaign.write.withdraw([parseEther("1")]);
    assert.equal(await balance(campaign.address), parseEther("3"));
  });

  it("closes only after the end date and returns the reserve", async () => {
    const { viem, networkHelpers, campaign, ngo, outsider, balance, endTime } = await setup();
    await campaign.write.deposit({ value: parseEther("6") });
    await viem.assertions.revertWithCustomError(campaign.write.close(), campaign, "CampaignNotOver");
    await networkHelpers.time.increaseTo(endTime);
    await viem.assertions.revertWithCustomError(campaign.write.close({ account: outsider.account }), campaign, "NotNGO");
    const before = await balance(ngo.account.address);
    await viem.assertions.emitWithArgs(campaign.write.close(), campaign, "Closed", [parseEther("6")]);
    assert.equal(await balance(campaign.address), 0n);
    assert.ok((await balance(ngo.account.address)) > before);
    assert.equal(await campaign.read.closed(), true);
  });
});

describe("Campaign: texts", async () => {
  it("builds the exception and pause texts of the shared vectors", async () => {
    const { campaign } = await setup();
    const own = campaign.address.toLowerCase();
    for (const v of vectors.vectors) {
      const expected = v.expected.replace(v.contract.toLowerCase(), own);
      if (v.action === "exception") {
        const f = v.fields;
        assert.equal(await campaign.read.exceptionText([f.household, BigInt(f.amount), BigInt(f.nonce), BigInt(f.expiry)]), expected);
      } else if (v.action === "pause") {
        const f = v.fields;
        assert.equal(await campaign.read.pauseText([f.paused === "1", BigInt(f.nonce), BigInt(f.expiry)]), expected);
      }
    }
  });
});
