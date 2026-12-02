import { Allowance } from "./limits.js";

const MINUTE = 60_000;
export const MAX_BODY_BYTES = 64 * 1024;

/** One allowance per route, counted per caller, so traffic on a public route can't use up another route's. */
const PER_MINUTE = { chat: 30, approve: 10, instruct: 10, status: 60 } as const;
export type RouteName = keyof typeof PER_MINUTE;
const allowances = new Map<RouteName, Allowance>();

const HEADERS = { "cache-control": "no-store", "x-content-type-options": "nosniff" };

/** A JSON answer with the headers every route sends. */
export function reply(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: HEADERS });
}

/** The caller as the platform reports it; one shared key when it reports nothing. */
export function callerOf(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "unknown";
}

/** Whether this caller may use `route` now; counts the use. */
export function allowCaller(route: RouteName, request: Request, now: () => number = Date.now): boolean {
  let allowance = allowances.get(route);
  if (!allowance) allowances.set(route, (allowance = new Allowance(PER_MINUTE[route], MINUTE, now)));
  return allowance.take(callerOf(request));
}

/** Forgets every count (tests). */
export function resetCallerAllowances(): void {
  allowances.clear();
}

/** What `readJson` answers for a body over the limit. */
export const TOO_LARGE = Symbol("body too large");

/** Reads a JSON body of at most `maxBytes`, stopping as soon as it is too large. Null when it is missing or not JSON; `TOO_LARGE` when it is over the limit. */
export async function readJson(request: Request, maxBytes = MAX_BODY_BYTES): Promise<unknown | typeof TOO_LARGE | null> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) return TOO_LARGE;
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return TOO_LARGE;
    }
    chunks.push(value);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return null;
  }
}
