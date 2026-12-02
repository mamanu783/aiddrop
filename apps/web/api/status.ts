import { REPLIES, agentStatus, allowCaller, loadConfig, reply } from "@aiddrop/agent";

export default {
  async fetch(request: Request) {
    if (!allowCaller("status", request)) return reply({ ok: false, reply: REPLIES.tooMany }, 429);
    try {
      return reply({ ok: true, ...(await agentStatus(loadConfig())) });
    } catch (err) {
      console.error(JSON.stringify({ event: "aiddrop.status_failed", error: err instanceof Error ? err.name : "unknown" }));
      return reply({ ok: false, reply: "The agent's status can't be read right now." }, 503);
    }
  },
};
