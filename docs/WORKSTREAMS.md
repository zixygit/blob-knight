# Workstreams

How the work is split so multiple agents can run at the same time without
producing an unmergeable mess.

The single most important rule: **`js/game.js` is a single-writer file.**
It is the orchestration layer that every feature wants to touch. Only one
workstream may edit it at a time. Everyone else queues.

## The seven tracks

| WS | Track | Owns (exclusive) | May read | Branch |
|----|-------|------------------|----------|--------|
| **A** | Feel & Animation | `js/render.js`, `css/style.css`, `index.html` (HUD markup) | everything | `feat/feel` |
| **B** | Enemy AI | `js/entities.js` | `config.js` | `feat/ai` |
| **C** | Environment | `js/world.js` | `config.js`, `render.js` | `feat/world` |
| **D** | Content & Progression | `js/weapons.js`, `js/config.js` (item/weapon/perk tables) | `game.js` shop | `feat/content` |
| **E** | Audio | `js/sfx.js` | everything | `feat/audio` |
| **F** | Platform & Release | `js/steam.js`, `src-tauri/`, `tools/build/`, `.github/`, `docs/press/` | everything | `feat/platform` |
| **G** | QA & Tooling | `tests/`, `tools/perf/`, `tools/verify.mjs`, `docs/` | everything | `chore/qa` |

### Section ownership inside shared files

`js/config.js` is read by everyone but written by three tracks. Stay inside
your block:

| Block in `js/config.js` | Owner |
|---|---|
| `CFG`, `MAX_LEVEL`, `CHALLENGE`, `ENEMY_TYPES`, `ELITE_MODS` | **B** |
| `LEVELS`, `ELEMENT_WEAKNESS`, `ELEMENTS` | **C** |
| `WEAPONS`, `BOMB`, `CHAIN_ABILITY`, `DEPLOYABLES`, `CURSED_ITEMS`, `ENC_*`, `MINI_BOSSES`, `GILDED_MIMIC`, `MODIFIERS`, `SYNERGIES`, `TRIALS`, `SECRET_WEAPONS`, `SHOP_STOCK_RULES`, `ITEM_SETS`, `XP_NEED`, `PERKS`, `ARTIFACTS`, `CLASSES`, `META_UPGRADES`, `STAMINA` | **D** |
| `SETTINGS`, `SETTINGS_KEY`, `SCREEN_SIZES`, `DEFAULT_SETTINGS`, `CB_PALETTES` | **A** |

`js/render.js` split: **A** owns `draw()`, `drawPlayer`, `drawEffects`,
`drawChain`, `drawHUD`-adjacent helpers. **C** owns `drawWorld`-adjacent code
(background, obstacles, hazards, secrets, door). If you need to touch the other
half, open a `P2` task instead of editing across the line.

## Why worktrees

Every track works in its own git worktree, so a half-finished branch never
blocks another track:

```powershell
# from the repo root
git worktree add ../bk-feel   -b feat/feel   main
git worktree add ../bk-ai     -b feat/ai     main
git worktree add ../bk-world  -b feat/world  main
git worktree add ../bk-content -b feat/content main
git worktree add ../bk-audio  -b feat/audio  main
git worktree add ../bk-platform -b feat/platform main
```

Each worktree needs `npm install` once. Tests and the perf probe run per
worktree without interfering.

## Merge order (fixed)

Merges happen **one at a time**, always into `main`, always with the gate
below. The order minimises conflict surface:

```
1. G  chore/qa      â†’ tooling, CI, tests           (no gameplay risk)
2. A  feat/feel     â†’ touches render.js + game.js  (needs the game.js token)
3. B  feat/ai       â†’ entities.js only
4. C  feat/world    â†’ world.js + LEVELS
5. D  feat/content  â†’ weapons.js + data tables
6. E  feat/audio    â†’ sfx.js only
7. F  feat/platform    â†’ isolated, can merge any time after G
```

Rationale: G lands the safety net first. A lands before B/C because it changes
the frame loop and renderer that the others build on. D lands after C because
content references level themes. F is orthogonal and can slip anywhere.

## The merge gate

Run in the worktree before every merge request:

```powershell
npm run build
npm test                                   # must be 39+ passed
node tools/perf/probe.mjs --compare        # no p95 regression > 0.5 ms
```

Then, in `main`:

```powershell
git switch main
git merge --no-ff feat/<track>
npm test
```

If the merge breaks a test, **fix forward in the merge commit** â€” do not revert
the track. If the break is architectural, stop and escalate to the lead.

## The `game.js` token

`js/game.js` edits are serialized with a lightweight claim:

1. Before editing, append to `docs/workstreams/LOCK.md`:
   ```
   - 2026-12-07 14:02  A  feat/feel  loop()+update() player block  (until merge)
   ```
2. Do the edit, run the gate, merge.
3. Remove your line.

No tooling enforces this. It's a coordination contract â€” respect it.

## Workstream briefs

Each track gets a short brief so an agent can start cold. Briefs live in
`docs/workstreams/<track>.md` and contain:

- **Goal** â€” one sentence
- **Scope** â€” files and sections you may touch
- **Out of scope** â€” what to hand off instead
- **Acceptance** â€” measurable done criteria
- **Read first** â€” the docs a cold agent must load
- **Open questions** â€” decisions the lead must make

## Agent roster

| Role | Who | Responsibility |
|---|---|---|
| Lead | primary session | Owns `main`, the merge gate, the `game.js` token, and the backlog order. Reviews every track before merge. |
| Track agent | one subagent per workstream | Executes the brief end-to-end in its worktree. Produces branch + report. Does not merge. |
| Reviewer | a second subagent, read-only | Audits a finished track against `CONVENTIONS.md` + `ARCHITECTURE.md` before the lead merges. |

Parallelism is limited by the `game.js` token and the merge order â€” not by the
number of agents. Running seven agents at once on seven branches is fine;
running two agents that both need `game.js` is not.

## Report format

Every track ends with `docs/workstreams/<track>.md` updated with:

```markdown
## Status: <in progress | ready for review | merged>

### Done
- â€¦

### Changed files
- â€¦

### Verification
- npm test â†’ NN passed
- probe --compare â†’ no regression / <delta>

### Follow-ups discovered
- â€¦

### Decisions needed
- â€¦
```
