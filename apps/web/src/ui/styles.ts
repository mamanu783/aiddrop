/** Shared class lists, so every page uses the same buttons, cards and labels. */

const control = "inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55";

export const ui = {
  /** The one main action on a screen: ink, white label. */
  primary: `${control} min-h-12 px-6 bg-ink text-surface hover:bg-black`,
  /** A quieter action: white with a control-strength border. */
  secondary: `${control} min-h-11 px-5 border border-control bg-surface text-ink hover:border-ink`,
  /** A consequential action (pause, remove, revoke): white with a red border and label. */
  danger: `${control} min-h-11 px-5 border border-refused bg-surface text-refused hover:bg-refused-soft`,
  /** A link styled as text. */
  link: "font-semibold underline decoration-1 underline-offset-4 hover:decoration-2",
  card: "rounded-[var(--radius-card)] border border-hairline bg-surface shadow-[var(--shadow-card)]",
  /** Small uppercase label above a heading or a figure. */
  eyebrow: "text-[11px] font-bold uppercase tracking-[0.16em] text-ink-muted",
  h1: "font-serif text-[2rem] leading-[1.12] sm:text-[2.6rem] font-medium tracking-tight text-ink",
  h2: "font-serif text-[1.75rem] leading-[1.15] sm:text-[2.15rem] font-medium text-ink",
  h3: "font-serif text-xl sm:text-[1.4rem] leading-snug font-medium text-ink",
  input: "w-full min-h-12 rounded-[var(--radius-control)] border border-control bg-surface px-3.5 text-base text-ink placeholder:text-ink-muted focus:border-ink",
  label: "text-sm font-semibold text-ink",
  section: "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8",
} as const;
