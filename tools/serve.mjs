#!/usr/bin/env node
/* Standalone static server for local play + ad-hoc Playwright runs.
   The test suite hardcodes http://localhost:8123, so keep the default port. */
import { fileURLToPath } from "node:url";
import { createStaticServer } from "./lib/static-server.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const port = Number(process.env.PORT) || 8123;

const { url } = await createStaticServer(ROOT, { port });
console.log(`serving ${ROOT}`);
console.log(`→ ${url}/index.html`);

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => process.exit(0));
}
