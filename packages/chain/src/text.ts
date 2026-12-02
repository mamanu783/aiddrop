/** The evm chain id every AidDrop text carries in its third slot. */
export const EVM_CHAIN_ID = "9800";
/** QoreX signs at most this many UTF-8 bytes. */
export const MAX_TEXT_BYTES = 4096;
const RESERVED_PREFIX = "qorechain-";

/** One field of a signed text. Each kind is written the way the contracts write it. */
export type Field =
  | { address: string }
  | { bytes32: string }
  | { uint: bigint | number | string }
  | { literal: string };

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const BYTES32 = /^0x[0-9a-fA-F]{64}$/;
const DIGITS = /^\d+$/;

function formatField(field: Field): string {
  if ("address" in field) {
    if (!ADDRESS.test(field.address)) throw new Error(`"${field.address}" is not an address.`);
    return field.address.toLowerCase();
  }
  if ("bytes32" in field) {
    if (!BYTES32.test(field.bytes32)) throw new Error(`"${field.bytes32}" is not a 32-byte value.`);
    return field.bytes32.toLowerCase();
  }
  if ("uint" in field) {
    const text = String(field.uint);
    if (!DIGITS.test(text)) throw new Error(`"${text}" is not a whole number of zero or more.`);
    return BigInt(text).toString(10);
  }
  if (field.literal.includes("|")) throw new Error("A text field can't contain a separator.");
  return field.literal;
}

/** Throws unless QoreX can sign `text`: 1 to 4,096 UTF-8 bytes, not starting with a reserved signing domain. */
export function checkSignableText(text: string): void {
  const size = new TextEncoder().encode(text).length;
  if (size === 0) throw new Error("A signed text can't be empty.");
  if (size > MAX_TEXT_BYTES) throw new Error(`A signed text can be at most ${MAX_TEXT_BYTES} bytes; this one is ${size}.`);
  if (text.startsWith(RESERVED_PREFIX)) throw new Error(`A signed text can't start with "${RESERVED_PREFIX}".`);
}

/**
 * `app|action|9800|field|field…`: the text a person signs. The contracts build the same bytes with
 * `TextFormat`; the shared vectors in the contracts' tests keep the two in step.
 */
export function signedText(app: string, action: string, fields: readonly Field[]): string {
  const text = [app, action, EVM_CHAIN_ID, ...fields.map(formatField)].join("|");
  checkSignableText(text);
  return text;
}
