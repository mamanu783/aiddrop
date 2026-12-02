// Bundles the agent into one ES module for the web app's API routes (Vercel Functions). Every dependency is inlined,
// so nothing is loaded with require() at run time: some dependencies ship only as ES modules, which a function
// runtime's CommonJS loader can't require.
import { build } from "esbuild";

await build({
  entryPoints: ["dist/index.js"],
  outfile: "dist/index.bundle.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  // optional native speed-ups that ws loads only if present
  external: ["bufferutil", "utf-8-validate"],
  banner: { js: "import { createRequire as __agentCreateRequire } from 'node:module'; const require = __agentCreateRequire(import.meta.url);" },
  logLevel: "warning",
});
