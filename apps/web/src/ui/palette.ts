/**
 * The colour palette, shared by the stylesheet's tokens (`global.css`), the wallet button's theme and
 * the contrast test. Every text pair meets WCAG 2.2 AA (4.5:1) and every control boundary or meaningful
 * graphic meets 3:1; `test/palette.test.ts` measures each pair the interface uses.
 */
export const PALETTE = {
  page: "#F5F4F0",
  surface: "#FFFFFF",
  sunken: "#EFEDE6",
  ink: "#1F1F1E",
  inkMuted: "#575652",
  hairline: "#E2E0D8",
  control: "#858279",
  gold: "#F9D367",
  goldHover: "#F4C84A",
  goldSoft: "#FCF3D6",
  goldLine: "#9C7A1E",
  paid: "#17693D",
  paidFill: "#2E7D4F",
  paidSoft: "#E6F1EA",
  pending: "#8A5300",
  pendingSoft: "#FBEFD9",
  refused: "#A8261E",
  refusedSoft: "#F9E9E7",
} as const;

export type PaletteName = keyof typeof PALETTE;

/** Pairs the interface uses, with the minimum ratio each must meet: [foreground, background, minimum]. */
export const PAIRS: [PaletteName, PaletteName, number][] = [
  ["ink", "page", 4.5],
  ["ink", "surface", 4.5],
  ["ink", "sunken", 4.5],
  ["ink", "gold", 4.5],
  ["ink", "goldSoft", 4.5],
  ["inkMuted", "page", 4.5],
  ["inkMuted", "surface", 4.5],
  ["inkMuted", "sunken", 4.5],
  ["inkMuted", "goldSoft", 4.5],
  ["inkMuted", "gold", 4.5],
  ["surface", "ink", 4.5],
  ["gold", "ink", 4.5],
  ["paid", "surface", 4.5],
  ["paid", "paidSoft", 4.5],
  ["paid", "page", 4.5],
  ["pending", "surface", 4.5],
  ["pending", "pendingSoft", 4.5],
  ["pending", "page", 4.5],
  ["refused", "surface", 4.5],
  ["refused", "refusedSoft", 4.5],
  ["refused", "page", 4.5],
  ["surface", "paidFill", 4.5],
  ["surface", "refused", 4.5],
  ["control", "surface", 3],
  ["control", "page", 3],
  ["goldLine", "surface", 3],
  ["goldLine", "goldSoft", 3],
  ["paidFill", "surface", 3],
  ["paidFill", "sunken", 3],
  ["ink", "gold", 3],
];

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.2 contrast ratio of two hex colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
