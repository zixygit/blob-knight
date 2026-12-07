#!/usr/bin/env node
/* ============================================================
   BLOB KNIGHT — one-command verification gate

   Runs, in order:
     1. Playwright suite      (against a server on :8123)
     2. Perf probe --compare  (regression check vs baseline.json)
     3. Production build

   Usage:
     node tools/verify.mjs              # full gate
     node tools/verify.mjs --skip-perf  # tests + build only
     node tools/verify.mjs --skip-build # tests + perf only

   Exits non-zero on the first failure.
   ============================================================ */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createStaticServer, isUp } from "./lib/static-server.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PORT = 8123;
const BASE = `http://127.0.0.1:${PORT}`;

const argv = new Set(process.argv.slice(2));
const steps = [];
if (!argv.has("--skip-tests")) steps.push("tests");
if (!argv.has("--skip-perf")) steps.push("perf");
if (!argv.has("--skip-build")) steps.push("build");

const C = { red: "\x1b[31m", green: "\x1b[32m", dim: "\x1b[2m", bold: "\x1b[1m", reset: "\x1b[0m" };
const log = (s) => process.stdout.write(s + "\n");

function run(cmd, args, label) {
  return new Promise((ok) => {
    log(`\n${C.bold}▶ ${label}${C.reset} ${C.dim}(${cmd} ${args.join(" ")})${C.reset}`);
    const child = spawn(cmd, args, { cwd: ROOT, shell: true, stdio: "inherit", env: process.env });
    child.on("close", (code) => ok(code ?? 1));
    child.on("error", (e) => {
      log(`${C.red}spawn failed: ${e.message}${C.reset}`);
      ok(1);
    });
  });
}

/* ---- server ---- */
let ownServer = null;
if (steps.includes("tests") || steps.includes("perf")) {
  if (await isUp(BASE + "/index.html")) {
    log(`${C.dim}reusing existing server on ${BASE}${C.reset}`);
  } else {
    const { server } = await createStaticServer(ROOT, { port: PORT });
    ownServer = server;
    log(`${C.dim}started static server on ${BASE}${C.reset}`);
  }
}

const results = [];
try {
  if (steps.includes("tests")) {
    const code = await run("npx", ["playwright", "test", "--reporter=line"], "Playwright suite");
    results.push(["tests", code]);
  }

  if (steps.includes("perf")) {
    const code = await run("node", ["tools/perf/probe.mjs", "--compare"], "Performance probe");
    results.push(["perf", code]);
  }

  if (steps.includes("build")) {
    const code = await run("npm", ["run", "build"], "Production build");
    results.push(["build", code]);
  }
} finally {
  if (ownServer) ownServer.close();
}

/* ---- summary ---- */
log(`\n${C.bold}── verify summary ──${C.reset}`);
for (const [name, code] of results) {
  const mark = code === 0 ? `${C.green}PASS${C.reset}` : `${C.red}FAIL${C.reset}`;
  log(`  ${name.padEnd(8)} ${mark}`);
}

const failed = results.filter(([, code]) => code !== 0);
if (failed.length) {
  log(`\n${C.red}${failed.length} step(s) failed.${C.reset}`);
  process.exit(1);
}
log(`\n${C.green}all steps passed.${C.reset}`);
