import { describe, expect, it } from "vitest";

import { groupedAddress, qorFromUqor, qorFromWei, shortAddress, timeAgo, utcDate, utcDateTime } from "../src/ui/format.js";

describe("format", () => {
  it("writes amounts in QOR", () => {
    expect(qorFromWei(5_000_000_000_000_000_000n)).toBe("5 QOR");
    expect(qorFromWei(undefined)).toBeUndefined();
    expect(qorFromUqor("50000000")).toBe("50 QOR");
    expect(qorFromUqor("2592666")).toBe("2.59 QOR");
    expect(qorFromUqor(null)).toBeUndefined();
  });

  it("writes UTC dates the same way everywhere", () => {
    expect(utcDateTime(1798761599n)).toBe("31 Dec 2026, 23:59 UTC");
    expect(utcDate(1798761599)).toBe("31 Dec 2026");
  });

  it("writes relative times", () => {
    const now = 1_000_000_000;
    expect(timeAgo(now - 2_000, now)).toBe("just now");
    expect(timeAgo(now - 12_000, now)).toBe("12 s ago");
    expect(timeAgo(now - 5 * 60_000, now)).toBe("5 min ago");
    expect(timeAgo(now - 3 * 3_600_000, now)).toBe("3 h ago");
    expect(timeAgo(now - 4 * 86_400_000, now)).toBe("4 days ago");
    expect(timeAgo(now + 9_000, now)).toBe("just now");
  });

  it("shortens and groups addresses", () => {
    const a = "0x8A8420d125Bf70EC4E66Ca248e9eA8bdE1A4e021";
    expect(shortAddress(a)).toBe("0x8A84…e021");
    expect(groupedAddress(a)).toBe("0x 8A84 20d1 25Bf 70EC 4E66 Ca24 8e9e A8bd E1A4 e021");
  });
});
