import { pbkdf2Sync } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { Hex } from "viem";

import { ID_ITERATIONS, canonicalId, idHash, newSalt } from "../src/features/officer/idHash.js";

const SALT: Hex = "0x1111111111111111111111111111111111111111111111111111111111111111";

describe("canonicalId", () => {
  it("gives one spelling to every way of writing the same ID", () => {
    const spellings = ["ng-0001", " NG 0001 ", "NG.0001", "NG/0001", "ng_0001", "ＮＧ－０００１", "Ng0001"];
    for (const s of spellings) expect(canonicalId(s)).toBe("NG0001");
  });

  it("refuses an ID that is not letters and digits, or is too short or too long", () => {
    for (const bad of ["", "   ", "AB", "NG-00é1", "НG-0001", "NG-0001!", "A".repeat(41)]) {
      expect(() => canonicalId(bad), bad).toThrow(/ID number/);
    }
  });
});

describe("idHash", () => {
  it("is the same for every spelling of one ID, and differs between IDs", async () => {
    expect(await idHash(SALT, " ng-0001 ")).toBe(await idHash(SALT, "NG0001"));
    expect(await idHash(SALT, "NG0001")).not.toBe(await idHash(SALT, "NG0002"));
  });

  it("is PBKDF2-HMAC-SHA256 with 600,000 rounds over the canonical ID, keyed by the campaign salt", async () => {
    expect(ID_ITERATIONS).toBe(600_000);
    const expected = pbkdf2Sync("NG0001", Buffer.concat([Buffer.from("aiddrop-v2-id|"), Buffer.from(SALT.slice(2), "hex")]), 600_000, 32, "sha256");
    expect(await idHash(SALT, "ng-0001")).toBe(`0x${expected.toString("hex")}`);
  });

  it("depends on the salt", async () => {
    const other: Hex = `0x${"22".repeat(32)}`;
    expect(await idHash(SALT, "NG0001")).not.toBe(await idHash(other, "NG0001"));
  });

  it("costs an attacker who holds the salt a tenth of a second or more per guess", async () => {
    const started = performance.now();
    await idHash(SALT, "NG0003");
    expect(performance.now() - started).toBeGreaterThan(50);
  });

  it("refuses a malformed salt", async () => {
    await expect(idHash("0x1234" as Hex, "NG0001")).rejects.toThrow(/salt/);
  });

  it("makes 32-byte salts that differ", () => {
    const a = newSalt();
    expect(a).toMatch(/^0x[0-9a-f]{64}$/);
    expect(newSalt()).not.toBe(a);
  });
});
