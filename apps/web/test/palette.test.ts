import { describe, expect, it } from "vitest";

import { PAIRS, PALETTE, contrast } from "../src/ui/palette.js";

describe("palette", () => {
  it("measures white on black as 21:1", () => {
    expect(contrast("#FFFFFF", "#000000")).toBeCloseTo(21, 5);
  });

  it("meets WCAG 2.2 AA for every pair the interface uses", () => {
    const report = PAIRS.map(([fg, bg, min]) => ({ pair: `${fg} on ${bg}`, ratio: Number(contrast(PALETTE[fg], PALETTE[bg]).toFixed(2)), min }));
    console.log(report.map((r) => `${r.pair}: ${r.ratio} (needs ${r.min})`).join("\n"));
    for (const r of report) expect(r.ratio, r.pair).toBeGreaterThanOrEqual(r.min);
  });

  it("keeps the stylesheet's tokens in step with the palette", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync(new URL("../src/ui/global.css", import.meta.url), "utf8");
    for (const [name, hex] of Object.entries(PALETTE)) {
      const token = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      expect(css, token).toContain(`--color-${token}: ${hex};`);
    }
  });
});
