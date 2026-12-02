import { checkSignableText } from "./text.js";
import { toQorAddress } from "./address.js";

/** A problem with the wallet, in a sentence a person can act on. */
export class WalletError extends Error {
  constructor(message: string, readonly code?: number) {
    super(message);
    this.name = "WalletError";
  }
}

interface QorexNative {
  capabilities?: readonly string[];
  signArbitrary?(chainId: string, signer: string, data: string): Promise<unknown>;
}

const nativeOf = (): QorexNative | undefined => (globalThis as { qorex?: { native?: QorexNative } }).qorex?.native;

/** Whether QoreX is in this browser and offers text signing. */
export function qorexStatus(): { present: boolean; canSignText: boolean } {
  const native = nativeOf();
  if (!native) return { present: false, canSignText: false };
  const declared = native.capabilities;
  const canSignText = declared && declared.length > 0 ? declared.includes("signArbitrary") : typeof native.signArbitrary === "function";
  return { present: true, canSignText };
}

const PQ_SIGNATURE_BYTES = 4627;

function explain(error: unknown): WalletError {
  if (error instanceof WalletError) return error;
  const e = (error ?? {}) as { code?: unknown; reason?: unknown; message?: unknown; cause?: { code?: unknown; reason?: unknown } };
  const code = typeof e.code === "number" ? e.code : typeof e.cause?.code === "number" ? e.cause.code : undefined;
  const reason = typeof e.reason === "string" ? e.reason : typeof e.cause?.reason === "string" ? e.cause.reason : "";
  const message = typeof e.message === "string" ? e.message : "";
  if (code === 4001) return new WalletError("You declined the signature in QoreX.", code);
  if (reason === "pqc-key-missing" || /pqc-key-missing/i.test(message)) {
    return new WalletError("Send one transaction from QoreX first, so your post-quantum key is registered.", code);
  }
  if (/coin 118|evm lane/i.test(message)) {
    return new WalletError("This QoreX account can't send on the EVM lane. Use an account imported from MetaMask.", code);
  }
  if (code === 4100) return new WalletError("QoreX couldn't authorise this. Unlock QoreX and check the account and network.", code);
  if (code === 4902) return new WalletError("QoreX doesn't sign for this network.", code);
  return new WalletError("QoreX couldn't sign this text. Please try again.", code);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value.trim());
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

/** What QoreX returned for a signed text. */
export interface QorexSignature {
  /** The ML-DSA-87 signature, as `0x…` hex, ready for a contract call. */
  pqSignatureHex: `0x${string}`;
  /** The whole object QoreX returned (both signature layers), for the backend to check. */
  raw: unknown;
}

/** Asks QoreX to sign `text` with the signer's classical and ML-DSA-87 keys. */
export async function signWithQorex(args: { chainId: string; signer: string; text: string }): Promise<QorexSignature> {
  checkSignableText(args.text);
  const native = nativeOf();
  if (!native || typeof native.signArbitrary !== "function") throw new WalletError("QoreX isn't installed in this browser, or can't sign text.");
  let raw: unknown;
  try {
    raw = await native.signArbitrary(args.chainId, toQorAddress(args.signer), args.text);
  } catch (error) {
    throw explain(error);
  }
  const encoded = (raw as { pq?: { signature?: unknown } } | null)?.pq?.signature;
  if (typeof encoded !== "string" || encoded.length === 0) throw new WalletError("QoreX didn't return a post-quantum signature.");
  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(encoded);
  } catch {
    throw new WalletError("QoreX returned a signature that can't be read.");
  }
  if (bytes.length !== PQ_SIGNATURE_BYTES) throw new WalletError("QoreX returned a post-quantum signature of the wrong size.");
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return { pqSignatureHex: `0x${hex}`, raw };
}
