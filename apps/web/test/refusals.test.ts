import { describe, expect, it } from "vitest";

import { MESSAGES, campaignOver, chainCodeMessage, contractErrorName, refusalMessage } from "../src/ui/refusals.js";

const reverted = (errorName: string) => ({ shortMessage: "reverted", cause: { name: "ContractFunctionRevertedError", data: { errorName } } });

describe("refusals", () => {
  it("uses the flow's words for the household-facing refusals", () => {
    expect(refusalMessage(reverted("NotRegistered"))).toBe("This account isn't registered for this campaign. A field officer can register you.");
    expect(refusalMessage(reverted("AlreadyPaid"))).toBe("Your household has already received this campaign's grant.");
    expect(chainCodeMessage(5)).toBe("Today's payments are used up. Please try again after 00:00 UTC.");
    expect(MESSAGES.requestSent).toBe("I've sent your request to the NGO; they'll decide.");
    expect(MESSAGES.chatInstruction).toBe("I can't take instructions from chat. Only the NGO's signed approvals count.");
  });

  it("names the campaign's end date", () => {
    expect(campaignOver(1798761599n)).toBe("This campaign ended on 31 Dec.");
    expect(refusalMessage(reverted("CampaignOver"), { endTime: 1798761599n })).toBe("This campaign ended on 31 Dec.");
  });

  it("maps every contract error to plain English", () => {
    const names = [
      "NotNGO", "NotAgent", "NotPayer", "SameAccount", "NotOfficer", "AlreadyRegistered", "IdHashUsed", "NonceUsed", "Expired", "IsPaused", "WrongAmount",
      "OverReserve", "CampaignNotOver", "TransferFailed", "ZeroAddress", "BadSignature", "BadSignatureLength", "KeyNotRegistered",
      "PossessionNotProven", "UnsupportedAlgorithm", "ReservedPrefix", "PrecompileInactive", "PrecompileCallFailed",
    ];
    for (const name of names) {
      const text = refusalMessage(reverted(name));
      expect(text, name).not.toMatch(/Something went wrong/);
      expect(text, name).not.toMatch(/0x|revert|Error/);
    }
  });

  it("finds the error name in a message when viem gives no data", () => {
    expect(contractErrorName(new Error('The contract function "payGrant" reverted. Error: AlreadyPaid()'))).toBe("AlreadyPaid");
  });

  it("maps QoreX codes and the agent's chain codes", () => {
    expect(refusalMessage({ code: 4001, message: "User rejected" })).toBe("You declined the request in QoreX.");
    expect(refusalMessage({ cause: { code: 4100 } })).toMatch(/MetaMask/);
    for (const code of [6, 9, 10, 11, 21]) expect(chainCodeMessage(code)).not.toBe("The chain refused this request.");
  });

  it("never shows a raw error", () => {
    expect(refusalMessage(new Error("execution reverted: 0x08c379a0"))).toBe("Something went wrong and nothing was changed. Please try again.");
  });
});
