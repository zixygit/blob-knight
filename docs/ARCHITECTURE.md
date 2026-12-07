# Architecture

BLOB KNIGHT is a vanilla-JS canvas action RPG. No engine, no framework, no
module system. Understanding the load order and the two global state objects is
the whole job.

## Load order (index.html)

Classic `<script>` tags, executed in this exact order. Every file shares one
global lexical scope — later files can call functions from earlier ones.

| # | File | Lines | Role |
|---|------|-------|------|
| 1 | `js/config.js` | 756 | All data tables + `SETTINGS`. No logic. |
| 2 | `js/sfx.js` | 100 | Procedural WebAudio synth (`SFX`). |
| 3 | `js/world.js` | 94 | Seeded level generation: obstacles, hazards, traps, crates, shrine. |
| 4 | `js/entities.js` | 2021 | `Player`, `Enemy` (+ all `behave*` AI), `Projectile`, `Wave`, `Pickup`. |
| 5 | `js/weapons.js` | 502 | Weapon firing logic, projectile spawners, secondary hand. |
| 6 | `js/render.js` | 809 | All canvas drawing (`draw()`, `drawEnemies()`, …). |
| 7 | `js/game.js` | 2944 | Run orchestration: `game` scene object, `update()`, combat, shop, HUD, menus. |
| 8 | `js/meta.js` | 203 | `G` defaults, save/load, stats, achievements, `boot()`. |
| 9 | `js/steam.js` | 35 | Steamworks bridge stub, feature-flagged. |

`vite.config.js` does **not** bundle these — it copies `js/*.js` verbatim into
`dist/js/` so `dist/` stays runnable. There is no tree-shaking. If you add a
file, add it to `JS_FILES` in `vite.config.js` **and** to `index.html`.

## Two state objects — know which one you're touching

```
G      → the RUN (persisted to localStorage)
         hp, maxHp, gold, level, xp, potions, bombs, weapons[], atk, def,
         difficulty, mod, kills, playtime, achievements flags, meta upgrades
         Lives in js/game.js:12, defaults in js/meta.js

game   → the SCENE (rebuilt every level, never persisted)
         player, enemies[], projectiles[], effects[], loot[], waves[],
         hazardZones[], deployables[], arcs[], gravityWells[], chain,
         time, shake, weapon, secondary
         Lives in js/game.js (right after G)
```

Rule: **anything the player should keep across levels goes in `G`; anything
that resets on level entry goes in `game`.**

`game.G === G` — both names point at the same object.

## Frame loop

```js
// js/game.js:3054
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);   // clamp at 20 fps
  last = now;
  update(dt);        // simulation
  draw(game);        // canvas
  requestAnimationFrame(loop);
}
```

- **Variable timestep**, clamped to 50 ms. No fixed step, no interpolation.
  At 60 fps `dt ≈ 0.0167`; a 144 Hz monitor gives `dt ≈ 0.0069`.
- `update(dt)` is one giant function (`js/game.js:1286`) that ticks every
  subsystem in sequence. Grep for the `/* idea NN */` comments to find sections.
- `draw(game)` is stateless apart from `game.embers` (menu) and reads `game`
  plus `LEVELS[G.level]`.

## Enemy AI dispatch

```js
class Enemy {                          // js/entities.js:23
  update(dt, game) {                   // js/entities.js:68
    // timers, status effects, then:
    switch (this.kind) {
      case "chaser": this.behaveChaser(dt, game, p); break;
      // …34 kinds
      case "boss":   this.updateBoss(dt, game); break;
    }
  }
}
```

Each `behave*` method is self-contained: read `this`, `game.player`, push
projectiles with `game.projectiles.push(new Projectile(...))`, call
`game.damagePlayer(...)`. Bosses use a state machine in `updateBoss()`
(`intro → chase → attack → recovery → phase`) plus `runMech()` for signature
mechanics.

**Adding an enemy = 3 edits:**
1. `js/config.js` → `ENEMY_TYPES.<key>` (stats, color, radius, damage).
2. `js/entities.js` → a `behave<Name>(dt, game, p)` method + one `case` in `update`.
3. `js/config.js` → reference it in `LEVELS[n].minions` so it actually spawns.

## Level pipeline

```
setupLevel(n)                    js/game.js:463
  ├─ LEVELS[n]                   js/config.js:89   (name, bg, wall, minions[], boss)
  ├─ buildWorld(n, seed)         js/world.js:28    (obstacles, hazards, traps, crates, shrine)
  ├─ buildEncounter(n)           js/game.js:212    (role-based squad composition)
  ├─ placeSecrets(n)             js/game.js:278
  └─ placeTrialStone(n)          js/game.js:347
```

`buildWorld` is seeded via `mulberry32(n * 7919 + 13)` — same level number gives
the same layout. `wrand/wrandi/wpick` are the seeded helpers; **use those, not
`Math.random`, inside `world.js`.**

## Render pipeline

`draw(game)` (`js/render.js:13`) calls, in order:

```
background (per-level gradient + parallax)  →  obstacles/hazards  →  secrets
→  loot  →  door  →  waves  →  enemies  →  projectiles  →  player
→  effects  →  chain  →  minimap  →  HUD overlay (DOM, not canvas)
```

The HUD is **DOM**, not canvas (`index.html` + `css/style.css`). `renderHUD()`
rebuilds several HUD nodes — it is **not** safe to call every frame. Per-frame
HUD updates go through the cached helpers `syncDashHud()`, `syncChainHud()`,
`updateBossBar()`, `updateObjHint()` which compare against a cached string
before writing to the DOM.

## Persistence

`localStorage` keys, defined in `js/config.js`:

| Key | Contents | Owner |
|---|---|---|
| `blobknight.settings` | `SETTINGS` (keymap, zoom, colorblind, shake, audio) | `config.js` |
| `blobknight.meta` | meta upgrades, unlocked weapons, bestiary | `meta.js` |
| `blobknight.stats` | lifetime stats | `meta.js` |
| `blobknight.save` | in-progress run (`G`) | `game.js` `saveGame()` |
| `blobknight.godperks` | GOD RUN perk unlocks | `game.js` |

**No schema version field exists.** Any change to the shape of `G` risks
corrupting existing saves. See BACKLOG `P0-04`.

## Tests

Playwright, 39 specs in `tests/*.spec.cjs`, plain CommonJS. They **hardcode**
`http://localhost:8123` and drive the game through globals:

```js
await page.evaluate(() => { STATS.runs = 1; beginGame(); });
await page.evaluate(() => { game.player.x = 200; G.hp = 5; });
```

They also assert on DOM ids (`#hudGear`, `#tAttack`, `.tbtn`) and CSS layout
boxes. Changing HUD structure or touch-button count **will** break tests —
update them in the same commit.

## Known landmines

| Landmine | Why it hurts | Mitigation |
|---|---|---|
| `dist/` is committed | Stale build served on GitHub Pages if not rebuilt | Rebuild before any release commit; don't hand-edit `dist/` |
| `package-lock.json` says `emberquest-2d@1.0.0` | Misleading, breaks `npm ci` cleanliness | Fix once (P0-02) |
| Global mutable `G` | Any file can change run state; save corruption is silent | Keep mutations inside `game.js`; add schema version |
| `Math.random()` everywhere | Kills replay determinism and makes tests flaky | Use `mulberry32` in `world.js`; seed tests explicitly |
| `renderHUD()` full rebuild | DOM thrash if called per frame | Use the cached `sync*` helpers in `update()` |
| Tests depend on exact button counts | Every new touch button breaks a spec | Assert presence, not count (already done for `#tChain`) |
| No bundler for `js/` | Load order is implicit and fragile | Add new files to both `index.html` and `vite.config.js` |
