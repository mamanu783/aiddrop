import { TOO_LARGE, MAX_MESSAGE_CHARS, REPLIES, allowCaller, helpTurn, loadConfig, readJson, reply, type SessionInput } from "@aiddrop/agent";

const refuse = (text: string, status = 400) => reply({ ok: false, reply: text }, status);

export default {
  async fetch(request: Request) {
    if (request.method !== "POST") return refuse("Send a message with POST.", 405);
    if (!allowCaller("chat", request)) return refuse(REPLIES.tooMany, 429);
    const raw = await readJson(request);
    if (raw === TOO_LARGE) return refuse(REPLIES.tooLarge, 413);
    const body = raw as { session?: SessionInput; message?: unknown } | null;
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    if (!body?.session || typeof body.session !== "object") return refuse(REPLIES.session, 401);
    if (!message) return refuse("Please write what you need.");
    if (message.length > MAX_MESSAGE_CHARS) return refuse(`Please keep your message under ${MAX_MESSAGE_CHARS} characters.`);
    try {
      const result = await helpTurn(loadConfig(), { session: body.session, message });
      const status = result.ok ? 200 : result.reply === REPLIES.tooMany ? 429 : result.reply === REPLIES.busy ? 409 : 401;
      return reply(result, status);
    } catch (err) {
      console.error(JSON.stringify({ event: "aiddrop.chat_failed", error: err instanceof Error ? err.name : "unknown" }));
      return refuse(REPLIES.unavailable, 503);
    }
  },
};
