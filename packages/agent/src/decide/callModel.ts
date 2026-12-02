import type { AgentConfig } from "../config.js";
import type { ChatMessage } from "./prompt.js";
import { parseDecision, type Decision } from "./schema.js";

/** What the endpoint reported for one call; `usage` is logged so the owner can follow the key's credit. */
export interface ModelResult {
  decision: Decision | null;
  /** Why there is no decision: an HTTP status, a finish reason or a format problem. */
  failure?: string;
  model?: string;
  finishReason?: string;
  usage?: Record<string, unknown>;
  ms: number;
}

interface ModelInfo {
  id?: string;
  supported?: string[];
}

type Fetch = typeof fetch;
const TIMEOUT_MS = 25_000;
const CHAT_PATHS = ["/v1/chat/completions", "/v1/proxy/chat/completions"];

let modelInfo: Promise<ModelInfo> | undefined;
let chatUrl: string | undefined;

const headers = (config: AgentConfig) => ({ authorization: `Bearer ${config.aiKey}`, "content-type": "application/json" });

/** The endpoint's model list (OpenAI style, `GET /v1/models`): the first model, and what it supports. */
async function readModelInfo(config: AgentConfig, fetchImpl: Fetch): Promise<ModelInfo> {
  try {
    const res = await fetchImpl(`${new URL(config.aiEndpoint).origin}/v1/models`, { headers: headers(config), signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return {};
    const body = (await res.json()) as { data?: { id?: string; supported_parameters?: string[] }[] };
    const models = body.data ?? [];
    const chosen = models.find((m) => m.id === config.aiModel) ?? models[0];
    return { id: chosen?.id, supported: chosen?.supported_parameters };
  } catch {
    return {};
  }
}

function requestBody(model: string | undefined, info: ModelInfo, messages: ChatMessage[]) {
  const supports = (p: string) => info.supported === undefined || info.supported.includes(p);
  return {
    ...(model ? { model } : {}),
    messages,
    temperature: 0,
    max_tokens: 400,
    ...(supports("response_format") ? { response_format: { type: "json_object" } } : {}),
    ...(info.supported?.includes("chat_template_kwargs") ? { chat_template_kwargs: { enable_thinking: false } } : {}),
  };
}

/** One model call per turn. Any failure gives `decision: null`; the caller answers with its fixed reply. */
export async function callModel(config: AgentConfig, messages: ChatMessage[], fetchImpl: Fetch = fetch): Promise<ModelResult> {
  const started = Date.now();
  modelInfo ??= readModelInfo(config, fetchImpl);
  const info = await modelInfo;
  const model = config.aiModel ?? info.id;
  const body = JSON.stringify(requestBody(model, info, messages));
  const result = (r: Omit<ModelResult, "ms">): ModelResult => {
    const out = { ...r, model, ms: Date.now() - started };
    console.log(JSON.stringify({ event: "aiddrop.model", model, failure: out.failure, finishReason: out.finishReason, usage: out.usage, ms: out.ms }));
    return out;
  };

  try {
    const urls = chatUrl ? [chatUrl] : /\/chat\/completions$/.test(config.aiEndpoint) ? [config.aiEndpoint] : CHAT_PATHS.map((p) => config.aiEndpoint + p);
    let res: Response | undefined;
    for (const url of urls) {
      res = await fetchImpl(url, { method: "POST", headers: headers(config), body, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (res.status !== 404) {
        chatUrl = url;
        break;
      }
    }
    if (!res || !res.ok) return result({ decision: null, failure: `http ${res?.status ?? "none"}` });
    const data = (await res.json()) as { choices?: { finish_reason?: string; message?: { content?: unknown; refusal?: unknown } }[]; usage?: Record<string, unknown> };
    const choice = data.choices?.[0];
    const finishReason = choice?.finish_reason;
    if (finishReason !== "stop") return result({ decision: null, failure: `finish ${finishReason ?? "missing"}`, finishReason, usage: data.usage });
    if (choice?.message?.refusal) return result({ decision: null, failure: "refusal", finishReason, usage: data.usage });
    const content = typeof choice?.message?.content === "string" ? choice.message.content : "";
    const decision = parseDecision(content);
    return result({ decision, failure: decision ? undefined : "format", finishReason, usage: data.usage });
  } catch (err) {
    return result({ decision: null, failure: err instanceof Error && err.name === "TimeoutError" ? "timeout" : "unreachable" });
  }
}

/** Forgets the cached model list and chat URL (tests, or a changed setting). */
export function resetModelCache(): void {
  modelInfo = undefined;
  chatUrl = undefined;
}
