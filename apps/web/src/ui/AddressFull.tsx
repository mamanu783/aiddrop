import { addressLink } from "../chain/rest.js";

/** A full 0x address in groups of four, so people can compare it character by character. */
export function AddressFull({ address, link = true }: { address: string; link?: boolean }) {
  const body = address.slice(2).match(/.{1,4}/g)?.join(" ") ?? "";
  const text = <code style={{ wordBreak: "break-all" }}>0x {body}</code>;
  return link ? (
    <a href={addressLink(address)} target="_blank" rel="noreferrer">
      {text}
    </a>
  ) : (
    text
  );
}
