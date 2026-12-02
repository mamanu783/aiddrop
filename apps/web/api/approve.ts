import { TOO_LARGE, REPLIES, allowCaller, approveException, loadConfig, readJson, reply, type ExceptionApproval } from "@aiddrop/agent";

const refuse = (text: string, status = 400) => reply({ ok: false, reply: text }, status);
const isDigits = (v: unknown) => typeof v === "string" && /^\d{1,78}$/.test(v);

export default {
  async fetch(request: Request) {
    if (request.method !== "POST") return refuse("Send the approval with POST.", 405);
    if (!allowCaller("approve", request)) return refuse(REPLIES.tooMany, 429);
    const raw = await readJson(request);
    if (raw === TOO_LARGE) return refuse(REPLIES.tooLarge, 413);
    const body = raw as Partial<ExceptionApproval> | null;
    if (!body || typeof body.household !== "string" || !isDigits(body.amount) || !isDigits(body.nonce) || !isDigits(body.expiry) || !body.signature) {
      return refuse(REPLIES.approvalInvalid);
    }
    try {
      const result = await approveException(loadConfig(), body as ExceptionApproval);
      return reply(result, result.ok ? 200 : 400);
    } catch (err) {
      console.error(JSON.stringify({ event: "aiddrop.approve_failed", error: err instanceof Error ? err.name : "unknown" }));
      return refuse(REPLIES.paymentFailed, 503);
    }
  },
};
