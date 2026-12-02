import { buildPhantomExecuteEvm, fetchAuthNonce, type AuthenticatorWallet } from "@qorechain/sdk";

import { readOutcome, type Outcome } from "./outcome.js";
import { ChainRefusal, refusalFromError } from "./refusals.js";
import type { AccountSigner } from "./signer.js";

export interface SpendRequest {
  rest: string;
  chainId: string;
  /** The `qor1…` account the linked key spends from. */
  owner: string;
  /** The linked ed25519 key; it signs the request. */
  agentKey: AuthenticatorWallet;
  /** The agent's own account: it signs the transaction, pays the fee and broadcasts. */
  relayer: AccountSigner;
  /** The contract (or account) to call. */
  to: string;
  valueWei?: bigint;
  data: `0x${string}`;
  /** The EVM gas limit, bound into what the linked key signs. */
  gasLimit: number;
  memo?: string;
}

function bytesOf(hex: `0x${string}`): Uint8Array {
  const body = hex.slice(2);
  if (body.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(body)) throw new ChainRefusal("The call data is not hex.", "invalid-input");
  return Uint8Array.from(body.match(/../g) ?? [], (h) => parseInt(h, 16));
}

/**
 * Makes one call from the owner's account as the linked key and reads what came of it from the chain.
 * A refusal by the key's rule comes back as `success: false`; a stale nonce is read again and retried once.
 */
export async function spendAsLinkedKey(request: SpendRequest): Promise<Outcome> {
  if (!/^0x[0-9a-fA-F]{40}$/.test(request.to)) throw new ChainRefusal(`"${request.to}" is not a 0x address.`, "invalid-input");
  if (!Number.isInteger(request.gasLimit) || request.gasLimit <= 0) throw new ChainRefusal("The gas limit must be above zero.", "invalid-input");
  const value = request.valueWei ?? 0n;
  if (value < 0n) throw new ChainRefusal("The value must not be negative.", "invalid-input");
  const data = bytesOf(request.data);
  const pubkey = request.agentKey.publicKey instanceof Uint8Array ? request.agentKey.publicKey : request.agentKey.publicKey.toBytes();

  const once = async (): Promise<Outcome> => {
    const { nonce } = await fetchAuthNonce({ rest: request.rest, address: request.owner, pubkey });
    const message = await buildPhantomExecuteEvm({
      wallet: request.agentKey,
      relayer: request.relayer.address,
      chainId: request.chainId,
      account: request.owner,
      to: request.to,
      value: value.toString(),
      data,
      gasLimit: request.gasLimit,
      nonce,
      digestVersion: "v2",
    });
    const tx = await request.relayer.signAndBroadcast([message], request.memo ?? "agent call");
    if (tx.code !== 0) throw refusalFromError({ code: tx.code, codespace: tx.codespace, rawLog: tx.rawLog ?? tx.raw_log });
    return readOutcome({ rest: request.rest, txHash: tx.transactionHash ?? tx.txhash ?? "" });
  };

  try {
    return await once();
  } catch (err) {
    if (refusalFromError(err).kind !== "stale-nonce") throw refusalFromError(err);
  }
  try {
    return await once();
  } catch (err) {
    throw refusalFromError(err);
  }
}
