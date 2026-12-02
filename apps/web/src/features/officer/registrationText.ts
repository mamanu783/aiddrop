import { signedText } from "@aiddrop/chain";
import type { Address, Hex } from "viem";

/** `aiddrop-v1|register|9800|<registry>|<officer>|<household>|<idHash>|<nonce>|<expiry>` */
export function registrationText(registry: Address, officer: Address, household: Address, idHash: Hex, nonce: bigint, expiry: bigint): string {
  return signedText("aiddrop-v1", "register", [{ address: registry }, { address: officer }, { address: household }, { bytes32: idHash }, { uint: nonce }, { uint: expiry }]);
}
