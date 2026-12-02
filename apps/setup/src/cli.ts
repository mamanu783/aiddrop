import { env } from "./commands/env.js";
import { init } from "./commands/init.js";
import { link } from "./commands/link.js";
import { register } from "./commands/register.js";
import { revoke } from "./commands/revoke.js";
import { status } from "./commands/status.js";
import { window } from "./commands/window.js";

const commands: Record<string, () => Promise<void>> = { init, register, link, window, env, status, revoke };

const name = process.argv[2];
const run = name ? commands[name] : undefined;
if (!run) {
  console.error(`Usage: pnpm --filter setup start <${Object.keys(commands).join(" | ")}>`);
  process.exit(1);
}
run().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
