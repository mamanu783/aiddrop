import type { Hex } from "viem";

/** Rounds of PBKDF2-HMAC-SHA256: about a tenth of a second a guess, for the officer and for an attacker alike. */
export const ID_ITERATIONS = 600_000;
const DOMAIN = "aiddrop-v2-id|";

/**
 * One spelling for one ID: width and case folded, spaces and the usual separators dropped, letters and
 * digits only. "ng-0001", "NG 0001" and "ＮＧ０００１" are the same household.
 */
export function canonicalId(id: string): string {
  const canonical = id.normalize("NFKC").replace(/[\s\-–—./_]/g, "").toUpperCase();
  if (!/^[A-Z0-9]{4,40}$/.test(canonical)) {
    throw new Error("Enter the household's ID number using letters and digits only (4 to 40 characters).");
  }
  return canonical;
}

const bytesOf = (hex: Hex) => Uint8Array.from(hex.slice(2).match(/../g)!, (h) => parseInt(h, 16));
const hexOf = (bytes: Uint8Array) => `0x${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}` as Hex;

/**
 * The ID hash stored on chain: PBKDF2-HMAC-SHA256 of the canonical ID, keyed by the campaign salt,
 * computed in the browser; the ID and the salt never leave it. The slow derivation is what limits
 * anyone who holds the salt (every officer) from trying likely ID numbers against the public hashes.
 */
export async function idHash(salt: Hex, id: string): Promise<Hex> {
  if (!/^0x[0-9a-fA-F]{64}$/.test(salt)) throw new Error("The campaign salt must be 0x followed by 64 hex characters.");
  const canonical = canonicalId(id);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(canonical), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", iterations: ID_ITERATIONS, salt: new Uint8Array([...new TextEncoder().encode(DOMAIN), ...bytesOf(salt)]) },
    key,
    256,
  );
  return hexOf(new Uint8Array(bits));
}

/** A new campaign salt: 32 random bytes from the browser. */
export function newSalt(): Hex {
  return hexOf(crypto.getRandomValues(new Uint8Array(32)));
}
