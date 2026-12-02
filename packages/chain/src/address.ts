import { parseAddress } from "@qorechain/qoresign";

/** The `qor1…` form of a `0x…` or `qor1…` address (the same 20 bytes). */
export function toQorAddress(address: string): string {
  return parseAddress(address).bech32;
}

/** The checksummed `0x…` form of a `0x…` or `qor1…` address (the same 20 bytes). */
export function toEvmAddress(address: string): `0x${string}` {
  return parseAddress(address).hex as `0x${string}`;
}
