# Roadmap to release

Current build: **v0.0.5** — 16 levels, 34 enemy types, 12 bosses, shop,
meta-progression, achievements, save/continue, mobile + gamepad, Tauri wrapper.

**Release target: free web release (GitHub Pages) + itch.io listing.** No Steam
Direct fee, no store approval, no depot pipeline. A Tauri desktop build stays
available as an optional extra for players who want an offline exe.

The gap to a release worth playing is four things:

1. **Feel** — the game runs at 1.3 ms/frame but still *feels* stiff.
2. **Density** — systems exist, rooms still feel empty.
3. **Presentation** — environment, audio, and UI polish.
4. **QA** — save safety, device coverage, a build that doesn't break.

---

## Phase 0 — Foundation

*Goal: make every later change verifiable.*

| Item | Why |
|---|---|
| Perf probe + baseline | Turns "smoothness" into a number. **Done.** |
| Architecture + conventions docs | Lets cold agents contribute safely. **Done.** |
| CI on every push | Catches regressions before merge. **Done.** |
| Save schema version | Content work will change `G`; saves must survive. |
| Lockfile / `dist/` hygiene | Removes a class of confusing bugs. |
| Worktrees + merge gate | Enables parallel tracks. **Done.** |

**Gate:** CI green, save migration tested, baseline recorded.

---

## Phase 1 — Feel

*Goal: the game should feel good before it gets bigger.*

The measured frame cost is ~0.5 ms in a normal room. So "lacks smoothness" is
**not** a framerate problem. It is:

- **Linear movement** — no acceleration, no turn easing, no squash/stretch.
- **Flat attack timing** — windup → active → recovery exists in data but the
  *visuals* don't sell it.
- **Camera is static** — no lookahead, no smoothing, no zoom punch.
- **Transitions are instant** — level change, menu open, death all snap.
- **Input has no buffer** — a press during recovery is dropped.

Work items (detail in `BACKLOG.md` §P1):

1. Player movement: acceleration, deceleration, turn lean, dust.
2. Camera: smoothed follow, aim lookahead, shake decay curve.
3. Attack: anticipation pose, arc trail, hit-stop tuning, follow-through.
4. Input buffering: attack queue, dash coyote time.
5. Screen transitions: fade/slide between levels and menus.
6. Hit feedback: directional flash, knockback curve, damage number easing.
7. Sub-pixel rendering + devicePixelRatio.
8. Enemy death and boss-kill presentation.
9. Fixed timestep + interpolation — only if 1–8 still judder.

**Gate:** side-by-side 60 fps capture before/after; no perf regression; new
`tests/feel.spec.cjs` covers interpolation and input buffer.

---

## Phase 2 — Environment

*Goal: each of the 16 depths should be recognisable in a screenshot.*

- **Biome identity** — palette, silhouette, ambient particles, weather per depth
  (forest / hollow / lava / ice / void / forge).
- **Layered parallax** — 3+ layers per biome, slow drift, depth fog.
- **Props and decor** — non-colliding set dressing: roots, bones, crystals,
  chains, braziers. Seeded placement so layouts stay reproducible.
- **Interactive scenery** — destructible crates (exists), explosive barrels,
  breakable walls hiding secrets.
- **Lighting** — vignette, torch pools, emissive accents, boss-room tint.
- **Room variety** — 4–6 layout archetypes per biome instead of one generator.
- **Floor/edge treatment** — tile texture, wall depth, drop shadows.

**Gate:** screenshot of each of the 16 levels; perf probe within budget at 200
enemies; no unreachable layout in a 100-seed fuzz.

---

## Phase 3 — Enemy AI depth

*Goal: fights should read like decisions, not collisions.*

Current AI is 34 `behave*` methods — each is a self-contained pattern. What's
missing is **coordination** and **fairness signalling**.

- **Perception** — line-of-sight, aggro radius, alert propagation. Currently
  enemies always know where you are.
- **Group roles** — flanker / pressure / artillery / support, assigned per
  encounter so packs surround instead of clumping.
- **Telegraph clarity** — every attack gets a distinct windup colour + shape.
- **Counterplay** — each archetype needs one clean answer (dodge, parry, range,
  interrupt). Document the matrix.
- **Adaptive pressure** — spawn budget that reacts to player DPS and HP without
  rubber-banding.
- **Boss depth** — inter-phase transitions, arena changes, readable enrage tell.
- **Pathfinding** — steering around obstacles instead of direct-line chase.

**Gate:** `tests/ai.spec.cjs` extended with perception, flanking, and telegraph
specs; no enemy can damage the player with zero telegraph frames.

---

## Phase 4 — Content density

*Goal: a 30-minute run should never repeat a room composition.*

- **Encounter design** — authored wave scripts per level, not just random
  squads. Pacing: warmup → pressure → breather → elite → boss.
- **Weapons** — expand the secondary roster, add evolutions at max level.
- **Perks / artifacts / synergies** — more combinations, and make the synergy
  system visible in the UI.
- **Events** — cursed shrines, gambling NPCs, timed trials, ambush rooms,
  treasure vaults.
- **Secrets** — hidden walls, cracked floors, easter eggs.
- **Modes** — boss rush and double boss exist; add endless and daily seed.
- **Meta** — deeper shrine upgrades, unlock tree, bestiary completion rewards.

**Gate:** content matrix doc — every level has ≥3 authored encounters and ≥1
unique mechanic; save migration tested.

---

## Phase 5 — Audio

*Goal: silence is the loudest tell of a prototype.*

- Music: one loop per biome + boss theme + menu theme, with intensity layers.
- Adaptive mixing: combat layer fades in with enemy count, boss layer on spawn.
- SFX coverage: every weapon, every enemy attack, every pickup, UI clicks.
- Mixing: master/music/SFX buses, ducking on boss spawn, limiter.
- Settings: separate volume sliders (currently mute only).

**Gate:** audio settings persist; no clipping at max; all 34 enemies have a
distinct attack sound.

---

## Phase 6 — Release

*Goal: a build that doesn't break, on a page people can find.*

### Build and hosting
- `dist/` policy settled; GitHub Pages deploy via CI on tag.
- Version bump + changelog per release.
- `?debug` flag for the perf overlay and hitboxes.

### Compatibility
- Chrome, Firefox, Safari, Edge.
- 1080p / 1440p / Steam Deck 1280×800 / iPad / 812×375 phone.
- 60 Hz and 144 Hz.
- Keyboard, gamepad, touch.

### Optional desktop
- `tauri build` → signed Windows installer. Only if there is demand.

### itch.io listing (free)
- Cover image 630×500, 3–5 screenshots, short description.
- Playable in-browser embed plus a downloadable zip.
- No fee, no review queue.

### Store-page copy and assets
- Capsule/cover art, GIFs, feature list, system requirements.
- Press kit folder in `docs/press/`.

**Gate:** clean run on all target browsers; save survives a version upgrade;
release checklist signed off.

---

## Phase 7 — QA and polish

- Save migration across every schema version.
- Soak test: 2-hour run, memory stable, no leak.
- Accessibility: colourblind (exists), remappable keys, text scale, screen shake
  toggle (exists), reduced flashing, reduce-motion.
- Localization scaffolding: externalise strings, ship EN, structure for more.
- Crash handling: catch uncaught errors, offer a reload instead of a black screen.

---

## Critical path

```
P0 foundation
   └─→ P1 feel ──→ P3 AI ──→ P4 content ──→ P6 release ──→ P7 QA
          │            │           │
          └─→ P2 world ┘           │
                       └─→ P5 audio┘
```

P5 audio can run in parallel with P3/P4 once P0 lands, because it only touches
`js/sfx.js`. P6 release work can start as soon as P1 lands and be revisited each
phase.

## Honest estimate

For a solo dev with AI assistance, from v0.0.5 to a polished free release:

| Phase | Effort |
|---|---|
| P0 | 1–2 days |
| P1 feel | 1–2 weeks |
| P2 environment | 2–3 weeks |
| P3 AI | 1–2 weeks |
| P4 content | 3–5 weeks |
| P5 audio | 1–2 weeks |
| P6 release | 2–3 days |
| P7 QA | 1–2 weeks |

Roughly **2–3 months** of focused work. AI compresses implementation time, not
design or playtesting time.
