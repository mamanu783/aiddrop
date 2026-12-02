import { TOO_LARGE, REPLIES, allowCaller, instruct, loadConfig, readJson, reply, type PauseInstruction } from "@aiddrop/agent";

const refuse = (text: string, status = 400) => reply({ ok: false, reply: text }, status);
const isDigits = (v: unknown) => typeof v === "string" && /^\d{1,78}$/.test(v);

export default {
  async fetch(request: Request) {
    if (request.method !== "POST") return refuse("Send the instruction with POST.", 405);
    if (!allowCaller("instruct", request)) return refuse(REPLIES.tooMany, 429);
    const raw = await readJson(request);
    if (raw === TOO_LARGE) return refuse(REPLIES.tooLarge, 413);
    const body = raw as Partial<PauseInstruction> | null;
    if (!body || typeof body.paused !== "boolean" || !isDigits(body.nonce) || !isDigits(body.expiry) || !body.signature) {
      return refuse(REPLIES.approvalInvalid);
    }
    try {
      const result = await instruct(loadConfig(), body as PauseInstruction);
      return reply(result, result.ok ? 200 : 400);
    } catch (err) {
      console.error(JSON.stringify({ event: "aiddrop.instruct_failed", error: err instanceof Error ? err.name : "unknown" }));
      return refuse(REPLIES.paymentFailed, 503);
    }
  },
};
