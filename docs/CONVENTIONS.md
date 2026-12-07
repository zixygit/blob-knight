# Conventions

Rules for every contributor — human or AI. They exist so six parallel agents
can produce code that merges without arguments.

## Non-negotiables

1. **No new runtime dependencies.** No React, no Pixi, no physics library, no
   lodash. The game ships as static files. Dev-only tooling (`playwright`,
   `vite`) is the only allowed category, and needs a note in the PR.
2. **No module syntax in `js/`.** Keep classic scripts and the shared global
   scope. `import`/`export` will silently break the load order.
3. **Every new file goes in two places:** `index.html` (script tag) and
   `JS_FILES` in `vite.config.js`.
4. **`npm test` must be green.** If you changed behavior, add or update a spec
   in the same commit.
5. **No p95 performance regression above 0.5 ms** in
   `node tools/perf/probe.mjs --compare`.
6. **Never commit secrets, tokens, or `.env` files.**

## Code style

Match what is already there — the codebase is consistent and dense.

```js
/* section header in this exact style */
/* ---------- player ---------- */

const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;

function behaveCharger(dt, game, p) {
  this.chargeT -= dt;
  if (this.chargeT <= 0) { /* … */ }
}
```

- 2-space indent, double quotes, semicolons, trailing commas in multiline literals.
- Arrow functions for one-liners, `function` declarations for anything reused.
- Comment *why*, not *what*. The `/* idea NN */` tags are historical roadmap
  ids — leave them alone, don't invent new ones.
- Keep functions under ~80 lines. `update()` and `draw()` are already too long;
  don't make them longer — extract instead.

## Naming

| Thing | Convention | Example |
|---|---|---|
| Enemy kind key | `snake_case` | `blink_assassin` |
| Behavior method | `behave<PascalCase>` | `behaveBlinkAssassin` |
| Config table | `SCREAMING_SNAKE` | `ENEMY_TYPES`, `ENC_ROLES` |
| Run state field | `camelCase` on `G` | `G.maxHp`, `G.chainCd` |
| Scene field | `camelCase` on `game` | `game.hazardZones` |
| DOM id | `camelCase`, `h`-prefixed for HUD | `hWeapon`, `bossBarFill` |
| Test file | `<area>.spec.cjs` | `ai.spec.cjs` |

## Where code goes

| You're adding… | Put it in |
|---|---|
| A tunable number | `js/config.js` — never inline a magic number |
| A new enemy type | `ENEMY_TYPES` + `behave*` in `entities.js` + a `LEVELS` entry |
| A new weapon | `WEAPONS` in `config.js` + a case in `weapons.js` |
| A new level | `LEVELS` in `config.js`; geometry comes from `world.js` |
| A new visual effect | `game.effects.push({...})` + a case in `drawEffects()` |
| A new HUD element | `index.html` + `css/style.css` + a cached `sync*` helper |
| A new save field | `G` default in `meta.js` + `saveGame()` + **bump the save schema** |
| A new meta upgrade | `META_UPGRADES` in `config.js` + apply in `meta.js` |

## Performance rules

Measured baseline: `tools/perf/baseline.json`. The game is **not** CPU-bound
(~1.3 ms/frame at 200 enemies + 400 projectiles), so the risk is death by a
thousand small allocations, not one big renderer.

- **No allocations in the frame loop.** No `.map()`, `.filter()`, `[...]`,
  object literals, or template strings inside `update()` / `draw()` unless the
  result is genuinely new data. Reuse arrays and mutate in place.
  - Known offenders: `game.arcs = game.arcs.filter(a => a.t > 0)` in `update()`.
    Convert to an in-place compaction when you touch that section.
- **No DOM writes per frame.** Use the `sync*` cached helpers.
- **No `getBoundingClientRect()` / `offsetWidth` in the frame loop** — forces
  layout.
- **Cap new entity types** in `capEntities()` (`js/game.js:2425`).
- Run `node tools/perf/probe.mjs --compare` before every merge.

## Testing rules

- A behavior change needs a spec that **fails before** the change.
- Tests drive the game through globals, not UI clicks, when the UI is incidental:
  ```js
  await page.evaluate(() => { STATS.runs = 1; beginGame(); });
  ```
- Tests may not depend on wall-clock timing. Advance the simulation by calling
  `update(dt)` directly inside `page.evaluate`.
- Assert **presence**, not exact counts, for anything a feature might extend.
- Tests must pass at `1280×720` and `812×375` if they touch layout.

## Commit format

Conventional Commits, imperative mood, ≤ 72 char subject:

```
feat(ai): flanking coordination for chaser packs
fix(feel): remove one-frame camera jitter on dash cancel
perf(render): compact arcs array in place
test(mobile): assert chain button presence instead of count
docs(arch): document save schema
chore(deps): sync lockfile name with package.json
```

Body: what changed and **why**, plus the verification you ran
(`npm test` → 39 passed, `probe --compare` → no regression).

## Branch and merge protocol

See `WORKSTREAMS.md`. Short version:

- One branch per workstream: `feat/feel`, `feat/ai`, `feat/world`,
  `feat/content`, `feat/audio`, `feat/steam`, `chore/qa`.
- Never commit directly to `main`.
- Rebase on `main` before requesting merge; resolve conflicts **in your
  workstream's files only**.
- Merge order is fixed (see WORKSTREAMS) so conflict resolution is predictable.

## Definition of Done

A task is done only when all of these are true:

- [ ] `npm run build` succeeds
- [ ] `npm test` green (39+ specs)
- [ ] `node tools/perf/probe.mjs --compare` shows no p95 regression > 0.5 ms
- [ ] New/changed behavior has a spec
- [ ] No new runtime dependency
- [ ] Touched files stay within their workstream's ownership
- [ ] `docs/` updated if architecture or data shape changed
- [ ] Commit message follows the format above
