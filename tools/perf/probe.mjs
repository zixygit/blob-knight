#!/usr/bin/env node
/* ============================================================
   BLOB KNIGHT — performance probe
   ------------------------------------------------------------
   Measures the real cost of one simulated frame (update + draw,
   including rasterisation) at several entity counts.

   Why batches: headless performance.now() is clamped to ~100µs,
   so single-frame timings are mostly noise. Each sample times a
   batch of frames and divides, then forces a raster flush with a
   1x1 getImageData so canvas commands are actually executed.

   The scene is deterministic (seeded RNG) and immortal (huge HP),
   so before/after numbers are directly comparable.

   Usage:
     node tools/perf/probe.mjs              # print table
     node tools/perf/probe.mjs --json       # machine output
     node tools/perf/probe.mjs --save       # also write baseline.json
     node tools/perf/probe.mjs --compare    # diff against baseline.json
   ============================================================ */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createStaticServer } from "../lib/static-server.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const OUT = fileURLToPath(new URL("./baseline.json", import.meta.url));

/* entity counts chosen to bracket real play: a normal room is 8-20 foes,
   a boss room with adds peaks around 40, and 200 is a stress ceiling. */
const SCENES = [
  { name: "empty", enemies: 0, projectiles: 0 },
  { name: "light", enemies: 20, projectiles: 40 },
  { name: "normal", enemies: 50, projectiles: 100 },
  { name: "heavy", enemies: 100, projectiles: 200 },
  { name: "stress", enemies: 200, projectiles: 400 },
];

const WARMUP_BATCHES = 3;
const SAMPLE_BATCHES = 30;
const BATCH = 10;

/* Absolute ceilings are a sanity check only — headless raster differs from a
   real GPU. Regressions are detected with --compare against baseline.json. */
const BUDGET = { p95: 8.0, max: 16.67 };

/* ---------- in-page measurement ---------- */
/* Self-contained: page.evaluate cannot close over Node scope. */
async function measure(page, scene, mode) {
  return page.evaluate(
    ({ scene, mode, warmupBatches, sampleBatches, batch }) => {
      /* deterministic RNG so every run builds the same scene */
      let seed = 0x9e3779b9;
      const rnd = () => {
        seed |= 0;
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      const realRandom = Math.random;
      Math.random = rnd;

      const clear = (a) => { a.length = 0; };

      try {
        /* reset to a clean, immortal run */
        clear(game.enemies); clear(game.projectiles); clear(game.effects);
        clear(game.waves); clear(game.hazardZones); clear(game.loot);
        clear(game.deployables); clear(game.burnZones); clear(game.orbits);
        clear(game.gravityWells); clear(game.arcs);
        G.phase = "play";
        G.hp = 1e9; G.maxHp = 1e9;
        G.minionsLeft = 9999;
        G.invulnT = 1e9;
        game.player.x = CFG.W / 2;
        game.player.y = CFG.H / 2;
        game.player.vx = 0;
        game.player.vy = 0;

        /* stable composition: every non-boss kind appears in rotation */
        const kinds = Object.keys(ENEMY_TYPES)
          .filter((k) => !ENEMY_TYPES[k].isBoss)
          .sort();

        for (let i = 0; i < scene.enemies; i++) {
          const def = ENEMY_TYPES[kinds[i % kinds.length]];
          const e = new Enemy(def, 40 + rnd() * (CFG.W - 80), 40 + rnd() * (CFG.H - 80));
          e.hp = 1e9; e.maxHp = 1e9;
          game.enemies.push(e);
        }

        /* enemy shots in flight — they dominate real combat frames */
        const COLORS = ["#ff8b3d", "#7fd4e8", "#d4a8ff", "#c9d96a"];
        for (let i = 0; i < scene.projectiles; i++) {
          const ang = rnd() * Math.PI * 2;
          const sp = 80 + rnd() * 220;
          const pr = new Projectile(
            "enemy",
            40 + rnd() * (CFG.W - 80),
            40 + rnd() * (CFG.H - 80),
            Math.cos(ang) * sp,
            Math.sin(ang) * sp,
            3 + rnd() * 4,
            5,
            COLORS[i % COLORS.length]
          );
          pr.ttl = 1e9;          /* never expire during the run */
          game.projectiles.push(pr);
        }

        const dt = 1 / 60;
        const ctx2d = document.getElementById("game").getContext("2d");
        const flush = () => ctx2d.getImageData(0, 0, 1, 1);

        const runBatch = () => {
          const t0 = performance.now();
          for (let i = 0; i < batch; i++) {
            if (mode === "update" || mode === "combined") update(dt);
            if (mode === "draw" || mode === "combined") draw(game);
          }
          flush();
          return (performance.now() - t0) / batch;
        };

        for (let i = 0; i < warmupBatches; i++) runBatch();

        const samples = [];
        for (let i = 0; i < sampleBatches; i++) samples.push(runBatch());

        samples.sort((a, b) => a - b);
        const pick = (q) => samples[Math.min(samples.length - 1, Math.floor(samples.length * q))];
        const mean = samples.reduce((a, b) => a + b, 0) / samples.length;

        return {
          samples: samples.length,
          frames: sampleBatches * batch,
          mean: +mean.toFixed(3),
          p50: +pick(0.5).toFixed(3),
          p95: +pick(0.95).toFixed(3),
          p99: +pick(0.99).toFixed(3),
          max: +samples[samples.length - 1].toFixed(3),
        };
      } finally {
        Math.random = realRandom;
      }
    },
    { scene, mode, warmupBatches: WARMUP_BATCHES, sampleBatches: SAMPLE_BATCHES, batch: BATCH }
  );
}

/* ---------- formatting ---------- */
const pad = (s, n) => String(s).padEnd(n);
const num = (v, n = 7) => String(v).padStart(n);

function table(rows) {
  const head =
    pad("scene", 9) + pad("mode", 10) + num("mean") + num("p50") + num("p95") + num("p99") + num("max") + "  verdict";
  const lines = [head, "-".repeat(head.length)];
  for (const r of rows) {
    const bad = r.p95 > BUDGET.p95 || r.max > BUDGET.max;
    lines.push(
      pad(r.scene, 9) + pad(r.mode, 10) + num(r.mean) + num(r.p50) + num(r.p95) + num(r.p99) + num(r.max) +
        "  " + (bad ? "OVER" : "ok")
    );
  }
  return lines.join("\n");
}

/* ---------- main ---------- */
const argv = new Set(process.argv.slice(2));
const { server: srv, port } = await createStaticServer(ROOT);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });

const consoleErrors = [];
page.on("pageerror", (e) => consoleErrors.push(String(e)));

try {
  await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: "load" });
  await page.evaluate(() => {
    STATS.runs = 1;
    beginGame();
  });
  await page.waitForTimeout(300);

  const rows = [];
  for (const scene of SCENES) {
    for (const mode of ["combined", "update", "draw"]) {
      const r = await measure(page, scene, mode);
      rows.push({ scene: scene.name, mode, ...r });
    }
  }

  const result = {
    generatedAt: new Date().toISOString(),
    viewport: "1280x720",
    batch: BATCH,
    sampleBatches: SAMPLE_BATCHES,
    budget: BUDGET,
    rows,
  };

  if (argv.has("--json")) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log("\nBLOB KNIGHT perf probe — ms per simulated frame (1280x720, headless, raster flushed)\n");
    console.log(table(rows));
    console.log(`\nsanity ceiling: p95 <= ${BUDGET.p95} ms, max <= ${BUDGET.max} ms`);
    const over = rows.filter((r) => r.p95 > BUDGET.p95 || r.max > BUDGET.max);
    if (over.length) {
      console.log(`\n${over.length} scene/mode combination(s) over the sanity ceiling:`);
      for (const r of over) console.log(`  ${r.scene}/${r.mode}  p95=${r.p95} max=${r.max}`);
    } else {
      console.log("all scenes under the sanity ceiling.");
    }
  }

  if (consoleErrors.length) {
    console.log("\npage errors:");
    for (const e of consoleErrors) console.log("  " + e);
  }

  if (argv.has("--save")) {
    await writeFile(OUT, JSON.stringify(result, null, 2) + "\n", "utf8");
    console.log(`\nsaved → ${OUT}`);
  }

  if (argv.has("--compare")) {
    const base = JSON.parse(await readFile(OUT, "utf8"));
    console.log("\ndelta vs baseline.json (p95, ms):");
    for (const r of rows) {
      const b = base.rows.find((x) => x.scene === r.scene && x.mode === r.mode);
      if (!b) continue;
      const d = r.p95 - b.p95;
      const pct = b.p95 ? ((d / b.p95) * 100).toFixed(1) : "0.0";
      const flag = d > 0.5 ? "REGRESSION" : d < -0.5 ? "improved" : "~";
      console.log(`  ${pad(r.scene + "/" + r.mode, 20)} ${num(b.p95)} → ${num(r.p95)}  ${d >= 0 ? "+" : ""}${d.toFixed(2)} ms (${pct}%)  ${flag}`);
    }
  }

  if (consoleErrors.length) process.exitCode = 1;
} finally {
  await browser.close();
  srv.close();
}
