# Backlog

Atomic, ordered tasks. Each one is sized to be completed by a single agent in
one sitting, with a testable acceptance criterion.

**Status legend:** `todo` · `doing` · `review` · `done` · `blocked`

Pick tasks from the top of the current phase. Do not start a later phase task
while an earlier phase gate is unmet.

---

## Phase 0 — Foundation

### P0-01 · CI workflow — `todo` · WS-G
**Files:** `.github/workflows/ci.yml`
**Do:** GitHub Actions on push/PR: install Node 20, `npm ci`, install Playwright
chromium, start a static server, run `npm test`, run `node tools/perf/probe.mjs`.
Upload the perf table as a job summary.
**Accept:** a red test fails the check; a green run completes under 5 min.
**Size:** S

### P0-02 · Sync lockfile identity — `todo` · WS-G
**Files:** `package-lock.json`
**Do:** the lockfile still declares `emberquest-2d@1.0.0` while `package.json`
says `blob-knight@0.0.5`. Regenerate cleanly (`rm package-lock.json && npm install`)
and commit only the identity fields if the diff is noisy.
**Accept:** `npm ci` succeeds; `head package-lock.json` shows `blob-knight`.
**Size:** XS

### P0-03 · Decide `dist/` policy — `todo` · WS-G
**Files:** `.gitignore`, `dist/`, `README.md`
**Do:** `dist/` is committed and stale. Either (a) commit to rebuilding it on
every release and document that, or (b) untrack it and deploy via CI to GitHub
Pages. Recommend (b).
**Accept:** documented decision in `README.md`; no stale build can be served.
**Size:** S

### P0-04 · Save schema version + migration — `todo` · WS-G
**Files:** `js/meta.js`, `js/game.js` (`saveGame`/`loadGame`)
**Do:** add `G.schema = 1` to defaults and to `saveGame()`. On load, if the
stored schema is missing or older, run an ordered migration chain. Unknown or
corrupt saves fall back to defaults instead of throwing.
**Accept:** a save written with `schema` deleted still loads; a corrupt JSON
string loads defaults and logs once. New spec `tests/save.spec.cjs`.
**Size:** M

### P0-05 · One-command verification — `todo` · WS-G
**Files:** `tools/verify.mjs`, `package.json`
**Do:** `npm run verify` starts a static server if :8123 is free, runs
Playwright, runs the perf probe with `--compare`, then `npm run build`.
Non-zero exit on any failure.
**Accept:** `npm run verify` on a clean checkout passes; breaking a test makes
it fail with a readable message.
**Size:** S

### P0-06 · Workstream briefs — `todo` · WS-G
**Files:** `docs/workstreams/{feel,ai,world,content,audio,steam,qa}.md`
**Do:** one file per track following the template in `WORKSTREAMS.md`.
**Accept:** a cold agent can start from the brief alone.
**Size:** S

**Phase 0 gate:** CI green · `npm run verify` passes · save migration tested ·
baseline committed.

---

## Phase 1 — Feel

*Owner: WS-A. Needs the `game.js` token for P1-01, P1-04, P1-05.*

The game already runs fast. These tasks are about **how motion reads**, not
frame cost. Measure the result with a 10-second 60 fps screen capture, before
and after.

### P1-01 · Player movement feel — `todo` · WS-A
**Files:** `js/game.js` (update player block), `js/config.js` (`CFG.PLAYER`)
**Do:** replace instant velocity with acceleration/deceleration:
- accel to full speed in ~90 ms, decel in ~70 ms
- sharper turnaround than acceleration (feels responsive)
- a small lean/squash on direction change
- dust puffs on hard turns and dash start
**Accept:** hold a direction from rest → speed ramps; release → glides briefly.
Spec asserts velocity is below max on frame 1 and at max by frame 6 at 60 Hz.
**Size:** M

### P1-02 · Camera follow + lookahead — `todo` · WS-A
**Files:** `js/game.js` (camera state), `js/render.js` (apply transform)
**Do:** add a camera with exponential smoothing toward a target offset by
player velocity (lookahead ~40 px), clamped to the arena. Shake becomes an
additive offset with a decay curve instead of a raw random jitter.
**Accept:** camera never snaps; at rest it settles in < 300 ms. No test
regressions in `smoke.spec.cjs`.
**Size:** M

### P1-03 · Attack anticipation and follow-through — `todo` · WS-A
**Files:** `js/render.js` (`drawPlayer`), `js/game.js` (`tryHeavy`, swing state)
**Do:** visual phases driven by existing timers:
- windup: player pulls back, sword glints
- active: arc trail with tapered alpha
- recovery: sword settles, brief squash
- heavy slam: ground crack + dust ring on impact
**Accept:** a normal swing shows three distinct visual phases; heavy slam spawns
an impact effect at the hit point. New spec `tests/feel.spec.cjs`.
**Size:** M

### P1-04 · Input buffering + coyote time — `todo` · WS-A
**Files:** `js/game.js` (input handling, `tryDash`, attack entry)
**Do:** buffer an attack press for 120 ms and a dash press for 100 ms so they
fire the moment the cooldown ends. Allow a dash within 80 ms after walking off
an obstacle edge.
**Accept:** pressing attack during recovery queues exactly one swing. Spec
asserts a buffered press produces a swing when `attackCd` reaches 0.
**Size:** S

### P1-05 · Screen transitions — `todo` · WS-A
**Files:** `js/game.js` (`nextLevel`, `beginGame`, `die`), `css/style.css`
**Do:** fade-to-black between levels (180 ms out, 180 ms in), a short slow-mo on
death before the overlay, and a slide-in for menu panels. Respect a
`SETTINGS.reduceMotion` toggle.
**Accept:** no instant cuts remain between levels; `reduceMotion` disables all
of them.
**Size:** M

### P1-06 · Hit feedback polish — `todo` · WS-A
**Files:** `js/game.js` (`hurtEnemy`, `damagePlayer`), `js/render.js`
**Do:** directional hit flash (tint from the impact side), knockback eased over
time instead of linear, damage numbers that rise and fade with easing, and a
2-frame hit-stop only on heavy hits (not every tick).
**Accept:** hitting an enemy from the left tints the left edge; damage numbers
use easing. Perf probe unchanged.
**Size:** M

### P1-07 · Sub-pixel rendering + DPR — `todo` · WS-A
**Files:** `js/render.js` (canvas setup), `index.html`
**Do:** render at `devicePixelRatio` (capped at 2) with a matching CSS size, and
keep positions fractional so slow movement doesn't snap to whole pixels.
**Accept:** slow diagonal movement is smooth on a 1× and 2× display; perf probe
p95 stays under 8 ms at the `normal` scene.
**Size:** S

### P1-08 · Enemy death and spawn presentation — `todo` · WS-A/WS-B
**Files:** `js/game.js` (`killEnemy`), `js/render.js` (`drawEnemies`)
**Do:** death dissolves the sprite into particles over ~250 ms instead of
popping out; elites leave a brief shockwave; bosses get a 0.6 s slow-mo and a
screen-wide flash before the reward drop.
**Accept:** no enemy disappears without a transition; boss kill sequence is
visible in a capture.
**Size:** M

### P1-09 · Fixed timestep + interpolation — `todo` · WS-A · *optional*
**Files:** `js/game.js` (`loop`, `update`), `js/entities.js` (prev positions)
**Do:** only if P1-01…P1-08 still judder at 40–50 fps. Accumulator at 120 Hz,
render interpolates between the last two simulation states.
**Accept:** motion is smooth in a 40 fps throttled capture; no perf regression.
**Size:** L — do not start without the lead's approval.

**Phase 1 gate:** before/after captures · `tests/feel.spec.cjs` green ·
perf probe unchanged · `reduceMotion` respected everywhere.

---

## Phase 2 — Environment

*Owner: WS-C. `render.js` background section only.*

### P2-01 · Biome identity table — `todo`
Add a `BIOMES` table in `config.js`: palette, ambient particle type, parallax
layers, prop set, fog colour. Map all 16 levels to a biome.
**Accept:** `LEVELS[n].biome` exists for every n; unknown biome falls back safely.

### P2-02 · Layered parallax — `todo`
Three scrolling layers per biome driven by camera offset, with different scroll
factors (0.2 / 0.5 / 0.8) and a depth fog overlay.
**Accept:** camera movement visibly shifts layers at different rates; perf probe
unchanged.

### P2-03 · Seeded prop scattering — `todo`
Non-colliding decor per biome placed with `wrand`, avoiding spawn, door, and
obstacle rects. Props must not affect collision.
**Accept:** same level number → identical prop layout; no prop overlaps an
obstacle.

### P2-04 · Interactive scenery — `todo`
Explosive barrels (chain damage), breakable walls hiding a secret room, and
braziers that light the room when hit.
**Accept:** each has a spec; barrels chain-react; breakable wall reveals a room.

### P2-05 · Lighting pass — `todo`
Vignette, torch pools around braziers, emissive accents on hazards, and a boss
room tint.
**Accept:** toggleable in settings; measured perf cost < 1 ms at `normal`.

### P2-06 · Room archetypes — `todo`
Replace the single generator with 4–6 seeded archetypes per biome (pillar hall,
pit ring, corridor, arena, vault).
**Accept:** each archetype appears across a 20-seed sample; no unreachable door.

**Phase 2 gate:** screenshot of all 16 levels · perf within budget · no
unreachable layouts in a 100-seed fuzz.

---

## Phase 3 — Enemy AI

*Owner: WS-B. `entities.js` only.*

### P3-01 · Perception model
Line-of-sight against obstacle rects, aggro radius, and a short "alert" state
before full chase. Alert propagates to allies within 180 px.
**Accept:** an enemy behind a wall does not track the player; alert spreads.

### P3-02 · Encounter roles
Assign each spawned enemy a role (flanker / pressure / artillery / support) from
`ENC_ROLES`. Flankers path to the player's sides; artillery keeps distance.
**Accept:** a 6-enemy pack surrounds the player within 4 s instead of clumping.

### P3-03 · Telegraph standard
Every damaging attack gets a windup with a unique colour and shape, minimum
250 ms at normal difficulty (scaled by difficulty).
**Accept:** a spec iterates all 34 kinds and asserts a telegraph exists before
damage.

### P3-04 · Steering and obstacle avoidance
Replace direct-line chase with simple steering: seek + separation + obstacle
avoidance. No pathfinding graph needed.
**Accept:** enemies route around a pillar instead of pressing into it.

### P3-05 · Counterplay matrix
Document, per archetype, the intended answer (dodge / parry / range /
interrupt). Implement missing answers.
**Accept:** `docs/design/COUNTERPLAY.md` complete; each archetype has one.

### P3-06 · Boss inter-phase transitions
Arena change, add wave, or mechanic swap between phases, with a readable tell.
**Accept:** every boss has ≥2 distinct phases with a visible transition.

**Phase 3 gate:** `tests/ai.spec.cjs` extended · no zero-telegraph damage ·
counterplay doc complete.

---

## Phase 4 — Content

*Owner: WS-D.*

- P4-01 Authored encounter scripts per level (replace random squads)
- P4-02 Weapon evolutions at max level
- P4-03 Synergy UI panel (data exists in `SYNERGIES`)
- P4-04 Event rooms: cursed shrine, gambler, ambush, vault
- P4-05 Endless mode + daily seed
- P4-06 Bestiary completion rewards
- P4-07 Meta unlock tree depth

## Phase 5 — Audio

*Owner: WS-E.* Music per biome · adaptive layers · full SFX coverage · mixer
with buses and ducking · volume sliders.

## Phase 6 — Release

*Owner: WS-F.*

- `dist/` policy + GitHub Pages deploy on tag
- Version bump + changelog per release
- `?debug` overlay (perf + hitboxes)
- Browser matrix: Chrome / Firefox / Safari / Edge
- Viewport matrix: 1080p / 1440p / 1280×800 / iPad / 812×375
- itch.io listing: cover 630×500, 3–5 screenshots, browser embed + zip download
- Optional `tauri build` Windows installer
- Press kit in `docs/press/`
- Crash guard: catch uncaught errors, offer reload instead of a black screen

## Phase 7 — QA

*Owner: WS-G.*

- Save migration matrix across every schema version
- 2-hour soak: memory stable, no leak
- Accessibility: remappable keys, text scale, reduce-motion, reduced flashing
- Localization scaffolding: externalise strings, ship EN
- Release checklist + rollback plan
