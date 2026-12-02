// The backend's own reply texts, read from its source so a changed reply fails here.
import { REPLIES, campaignOver, exceptionTooLarge, granted } from "../../../packages/agent/src/replies.js";
import { describe, expect, it } from "vitest";

import { KNOWN_REPLIES, replyCard, replyKey } from "../src/features/help/nextStep.js";

describe("next steps for chat replies", () => {
  it("knows every household-facing reply word for word", () => {
    for (const [key, text] of Object.entries(KNOWN_REPLIES)) expect(text, key).toBe(REPLIES[key as keyof typeof REPLIES]);
  });

  it("recognises the templated replies", () => {
    expect(replyKey(granted(5))).toBe("granted");
    expect(replyKey(campaignOver(1798761599n))).toBe("campaignOver");
    expect(replyKey(exceptionTooLarge(25))).toBe("exceptionTooLarge");
  });

  it("adds the planned next-step lines", () => {
    expect(replyCard(REPLIES.alreadyPaid)).toMatchObject({ tone: "refused", next: "If you have an urgent need beyond the grant, tell me what happened and I'll send it to the NGO." });
    expect(replyCard(REPLIES.notRegistered)).toMatchObject({ tone: "refused", showAddress: true });
    expect(replyCard(REPLIES.requestSent)).toMatchObject({ tone: "pending" });
    expect(replyCard(REPLIES.requestSent).next).toMatch(/^What happens next: /);
    expect(replyCard(REPLIES.dailyCap)).toMatchObject({ tone: "warning", next: "Your registration is kept." });
    expect(replyCard(REPLIES.chatInstruction)).toMatchObject({ shield: true });
    expect(replyCard(granted(5))).toEqual({ key: "granted", tone: "ok" });
    expect(replyCard(REPLIES.tooMany).inline).toBe(true);
  });

  it("adds nothing to a reply it doesn't know", () => {
    expect(replyCard("Something new from the backend.")).toEqual({ tone: "info" });
  });
});
