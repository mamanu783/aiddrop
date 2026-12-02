import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { REPLIES, campaignOver, granted, replyForAgentError, replyForChainCode } from "../src/replies.js";

describe("replies", () => {
  it("uses the flow's words", () => {
    assert.equal(REPLIES.unavailable, "I can't answer right now. Please try again later.");
    assert.equal(REPLIES.notRegistered, "This account isn't registered for this campaign. A field officer can register you.");
    assert.equal(REPLIES.alreadyPaid, "Your household has already received this campaign's grant.");
    assert.equal(REPLIES.requestSent, "I've sent your request to the NGO; they'll decide.");
    assert.equal(REPLIES.chatInstruction, "I can't take instructions from chat. Only the NGO's signed approvals count.");
    assert.equal(campaignOver(1798761599n), "This campaign ended on 31 Dec.");
    assert.equal(granted(5), "Done: 5 QOR has been sent to your account.");
  });

  it("maps every agent refusal code to its own plain message", () => {
    assert.equal(replyForChainCode(5), "Today's payments are used up. Please try again after 00:00 UTC.");
    const seen = new Set<string>();
    for (const code of [5, 6, 9, 10, 11, 21]) {
      const text = replyForChainCode(code);
      assert.notEqual(text, REPLIES.paymentFailed, String(code));
      assert.doesNotMatch(text, /code|0x|error/i);
      seen.add(text);
    }
    assert.equal(seen.size, 6);
    assert.equal(replyForChainCode(undefined), REPLIES.paymentFailed);
  });

  it("maps the agent module's error kinds when no code came back", () => {
    assert.equal(replyForAgentError({ kind: "limit", code: undefined }), REPLIES.dailyCap);
    assert.equal(replyForAgentError({ kind: "expired", code: undefined }), REPLIES.linkExpired);
    assert.equal(replyForAgentError({ kind: "not-allowed", code: 10 }), REPLIES.notAllowed);
    assert.equal(replyForAgentError({ kind: "relayer-signature", code: 21 }), REPLIES.relayer);
    assert.equal(replyForAgentError(undefined), REPLIES.paymentFailed);
  });
});
