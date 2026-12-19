# 🫧 BLOB KNIGHT

Sixteen depths. One sword. One very determined blob.

![Version](https://img.shields.io/badge/version-0.06-blue)

A vanilla-JS canvas action RPG — no engines, no frameworks. You are the last of the Blob Knights: swing the sword with one hand, blast ranged weapons with the other, and throw everything else you own at the dark.

## Play

**Online (mobile + desktop):** https://zixygit.github.io/blob-knight/

```
npm install && npm run dev      # Vite dev server → http://localhost:8123
```

Or open `index.html` directly in a browser (no build step needed).

## Controls

| Key | Action |
|-----|--------|
| WASD / arrows | Move |
| SPACE | **Sword** (primary hand — hold to charge a HEAVY SLAM) |
| R / right-click | **Ranged weapon** (secondary hand — crossbow, staff, boomerang…) |
| SHIFT | Dash |
| E | Potion / shrine |
| F | **Bomb** |
| G | **Deploy turret** |
| T | **Set bear trap** |
| Q / 1-4 | Cycle / select the secondary (ranged) weapon |
| ENTER | Skip the optional shop / path choice after clearing a level |
| P / Esc | Pause |
| M | Mute |

The **sword is always equipped** — ranged weapons are secondary and fire independently, so you can slash and blast at the same time. Bombs, turrets and bear traps are bought from the campfire merchant and used from your tool belt (F / G / T).

Gamepad (Xbox-style): left stick move, A sword, RB ranged, B dash, X potion, LB pause.
Touch (mobile): on-screen joystick + button cluster (sword, ranged, bomb, dash, potion, weapon cycle, pause).

## Features

- **Big scrolling maps** — every depth is a 2×2-screen arena (1600×1200) with a clamped follow camera and a full-map minimap showing the current viewport; only the first-run tutorial stays in a single 800×600 room
- **Two-hand combat** — sword + ranged weapon fire on separate keys
- **Tools**: bombs, turrets, bear traps with a visible tool belt in the HUD
- **16 depths, 34 enemy types and 16 bosses** with pattern libraries, signature mechanics (guards, blinks, tremors, charge, tide, gravity wells), enrage and desperation phases
- **Progression**: 21 weapons, 6 cursed items, 5 synergies, XP + silent auto level-ups, combo ramp, perks, weapon levels, classes (Knight/Ranger/Mage), artifacts, meta shrine
- **Meta**: save/continue, daily challenge, New Game+, difficulty (CASUAL → GOD RUN — 2 HP forever), stats, bestiary, achievements, journal
- **Feel**: post-hit invincibility, hit-stop, screen shake, damage popups, closing-ring attack telegraphs, objective chip, screen-size zoom setting
- **Mobile-ready**: touch controls, responsive layout, no-zoom viewport, auto-pause
- **Tech**: procedural synth music/SFX, world landmarks, full-map minimap, gamepad, Vite, Tauri

## Tests / tooling

```bash
npm run dev            # Vite dev server → http://localhost:8123
npm test               # Playwright suite (46 specs)
npm run perf           # frame-cost probe (ms/frame at 5 entity counts)
npm run perf:compare   # diff against tools/perf/baseline.json
npm run verify         # tests + perf regression check + production build
```

- `npm run build` — Vite production bundle → `dist/` (gitignored; the live site
  is served from the repo root, which needs no build step)
- `src-tauri/` — Tauri desktop wrapper
- `docs/` — architecture, conventions, workstreams, roadmap, backlog

## Data

All saves/settings are `localStorage`; Steam cloud saves kick in automatically when `steamworks.js` is injected (see `js/steam.js`).