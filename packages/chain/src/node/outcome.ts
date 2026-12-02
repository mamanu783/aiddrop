import { decodeAuthenticatorExecutions, type AuthenticatorExecutionResult } from "@qorechain/sdk";

import { ChainRefusal, refusalFrom } from "./refusals.js";
import type { DeliveredTx } from "./signer.js";

/** What a transaction that carried agent executions came to. */
export interface Outcome {
  txHash: string;
  /** True only when the transaction and every execution in it succeeded. */
  success: boolean;
  /** A sentence for a refusal; empty on success. */
  reason: string;
  /** The chain's own words for a refusal; empty on success. */
  chainReason: string;
  refusal?: ChainRefusal;
  executions: AuthenticatorExecutionResult[];
}

const malformed = () => new ChainRefusal("The transaction's result could not be read.", "chain");

function readVarint(buf: Uint8Array, at: number): [number, number] {
  let value = 0;
  for (let shift = 0, pos = at; shift <= 28; shift += 7, pos++) {
    if (pos >= buf.length) throw malformed();
    const byte = buf[pos]!;
    value |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) return [value >>> 0, pos + 1];
  }
  throw malformed();
}

/** The length-delimited fields of one protobuf message; other wire types are skipped when they are plain varints. */
function lengthDelimited(buf: Uint8Array): Array<{ field: number; bytes: Uint8Array }> {
  const out: Array<{ field: number; bytes: Uint8Array }> = [];
  let pos = 0;
  while (pos < buf.length) {
    const [tag, afterTag] = readVarint(buf, pos);
    if ((tag & 7) === 0) {
      pos = readVarint(buf, afterTag)[1];
    } else if ((tag & 7) === 2) {
      const [length, start] = readVarint(buf, afterTag);
      if (start + length > buf.length) throw malformed();
      out.push({ field: tag >>> 3, bytes: buf.subarray(start, start + length) });
      pos = start + length;
    } else {
      throw malformed();
    }
  }
  return out;
}

/** The `msg_responses` inside a REST transaction's hex `data` (a `TxMsgData`). */
function responsesFromData(hex: string): Array<{ typeUrl: string; value: Uint8Array }> {
  const clean = hex.replace(/^0x/i, "");
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) throw malformed();
  const buf = Uint8Array.from(clean.match(/../g) ?? [], (h) => parseInt(h, 16));
  return lengthDelimited(buf)
    .filter((f) => f.field === 2)
    .map((any) => {
      const parts = lengthDelimited(any.bytes);
      return {
        typeUrl: new TextDecoder().decode(parts.find((p) => p.field === 1)?.bytes ?? new Uint8Array()),
        value: parts.find((p) => p.field === 2)?.bytes ?? new Uint8Array(),
      };
    });
}

/**
 * Reads a delivered transaction. A transaction with code 0 whose agent execution reports failure is a
 * refusal, never a success; a transaction with no execution in it is an error.
 */
export function outcomeFrom(tx: DeliveredTx): Outcome {
  const txHash = tx.transactionHash ?? tx.txhash ?? "";
  if (tx.code !== 0) {
    const chainReason = tx.rawLog ?? tx.raw_log ?? "";
    const refusal = refusalFrom({ code: tx.code, codespace: tx.codespace, reason: chainReason });
    return { txHash, success: false, reason: refusal.message, chainReason, refusal, executions: [] };
  }
  const msgResponses = tx.msgResponses ?? (tx.data ? responsesFromData(tx.data) : []);
  const executions = decodeAuthenticatorExecutions({
    msgResponses: [...msgResponses],
    events: (tx.events ?? []).map((e) => ({ type: e.type, attributes: [...e.attributes] })),
  });
  if (executions.length === 0) throw new ChainRefusal(`Transaction ${txHash} holds no agent execution.`, "invalid-input");
  const failed = executions.find((x) => !x.success);
  if (!failed) return { txHash, success: true, reason: "", chainReason: "", executions };
  const chainReason = failed.reason || failed.vmError || "execution failed";
  const refusal = refusalFrom({ reason: chainReason });
  return { txHash, success: false, reason: refusal.message, chainReason, refusal, executions };
}

/** Asks REST for a transaction until it is there (15 tries, 2 s apart) and reads it with {@link outcomeFrom}. */
export async function readOutcome(input: { rest: string; txHash: string; attempts?: number; intervalMs?: number }): Promise<Outcome> {
  const url = `${input.rest.replace(/\/+$/, "")}/cosmos/tx/v1beta1/txs/${encodeURIComponent(input.txHash)}`;
  const attempts = input.attempts ?? 15;
  for (let i = 0; i < attempts; i++) {
    const res = await fetch(url);
    if (res.ok) {
      const body = (await res.json()) as { tx_response?: DeliveredTx };
      if (body.tx_response) return outcomeFrom(body.tx_response);
    }
    if (i + 1 < attempts) await new Promise((r) => setTimeout(r, input.intervalMs ?? 2000));
  }
  throw new ChainRefusal(`Transaction ${input.txHash} was not found.`, "chain");
}
