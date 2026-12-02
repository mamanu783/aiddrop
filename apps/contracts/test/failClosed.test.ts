import { describe, it } from "node:test";

import { artifacts, network } from "hardhat";
import { keccak256, parseEther, toHex } from "viem";
import { PQC_KEY_STATUS_ADDRESS, PQC_VERIFY_ADDRESS, createTestSigner, installPqcDoubles } from "../helpers/pqcDoubles.js";

// One household is registered with the test doubles in place; then their code is removed, so 0x…0a01
// and 0x…0a02 answer with empty return data, as an inactive precompile does on chain. Every signed
// action must then revert.
const FAKE_SIG = toHex(new Uint8Array(4627).fill(7));

describe("Fail closed without active precompiles", async () => {
  const { viem, networkHelpers, provider } = await network.create();
  await installPqcDoubles(provider, artifacts);
  const [ngo, officer, agent, h1, payer] = await viem.getWalletClients();
  const endTime = BigInt(await networkHelpers.time.latest()) + 86_400n;
  const registry = await viem.deployContract("BeneficiaryRegistry", [ngo.account.address]);
  const campaign = await viem.deployContract("Campaign", [
    ngo.account.address,
    registry.address,
    agent.account.address,
    payer.account.address,
    parseEther("5"),
    endTime,
  ]);
  await registry.write.addOfficer([officer.account.address]);
  await campaign.write.deposit({ value: parseEther("10") });
  const officerKey = await createTestSigner({ writer: ngo, signer: officer.account.address });
  const id = keccak256(toHex("registered"));
  const text = await registry.read.registrationText([officer.account.address, h1.account.address, id, 0n, endTime]);
  const sig = (await officerKey.sign("qorechain-diana", text)).signatureHex;
  await registry.write.register([h1.account.address, id, 0n, endTime, sig], { account: officer.account });
  for (const address of [PQC_VERIFY_ADDRESS, PQC_KEY_STATUS_ADDRESS]) {
    await provider.request({ method: "hardhat_setCode", params: [address, "0x"] });
  }

  it("refuses a registration", async () => {
    await viem.assertions.revertWithCustomErrorWithArgs(
      registry.write.register([ngo.account.address, keccak256(toHex("id")), 1n, endTime, FAKE_SIG], { account: officer.account }),
      registry,
      "PrecompileInactive",
      ["0x0000000000000000000000000000000000000A02"],
    );
  });

  it("refuses a pause", async () => {
    await viem.assertions.revertWithCustomError(
      campaign.write.setPaused([true, 1n, endTime, FAKE_SIG], { account: agent.account }),
      campaign,
      "PrecompileInactive",
    );
  });

  it("refuses an exception payment", async () => {
    await viem.assertions.revertWithCustomError(
      campaign.write.payException([h1.account.address, parseEther("5"), 1n, endTime, FAKE_SIG], { account: agent.account }),
      campaign,
      "PrecompileInactive",
    );
  });
});
