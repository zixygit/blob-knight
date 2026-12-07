
# CONTENT PLAN

**BLOB KNIGHT** — Phase 4: Content Density

**Goal**: A 30-minute run should never repeat a room composition. Every level should feel distinct and threaten the player with new challenges.

### Ranking by player-visible impact per hour of work

| Rank | Content addition | Files touched | Estimated time | Impact | Cheap win / Large feature |
|------|----------------|---------------|----------------|--------|---------------------------|
| 1 | **Authored encounter scripts per level** — replace random squads with 2–3 hand-crafted encounters per level with unique layouts, hazards, and pacing | `js/config.js` (LEVELS), `js/game.js` (buildEncounter), `js/world.js` (prop placement) | 8–12 hours | **High** — immediately changes every run's feel; each level has a "set piece" the player remembers | **Cheap win** — data-driven, no new systems |
| 2 | **Weapon evolutions at max level** — weapons that evolve or gain secondary fire at max level, + new weapon types (spear, crossbow) | `js/config.js` (WEAPONS), `js/weapons.js` (new weapon types), `js/game.js` (weapon switching) | 6–10 hours | **High** — new toys to find and use; changes combat flow | **Cheap win** — reuses existing combat code |
| 3 | **Synergy UI panel** — make the existing `SYNERGIES` data visible in-game with descriptions and unlock conditions | `js/config.js` (SYNERGIES), `js/game.js` (perk application), `js/render.js` (new HUD panel) | 4–6 hours | **Medium-High** — gives player agency over build choices; clear UI feedback | **Cheap win** — data already exists, only UI needed |
| 4 | **Event rooms** — cursed shrine (choose: risk HP for buff), gambler (bet gold for random potion), ambush room (surprise elite wave), treasure vault (guarded chest) | `js/config.js` (ENC_ROLES, ENC_UNLOCK), `js/game.js` (event handling), `js/render.js` (new room types) | 10–15 hours | **Medium** | **Large feature** — new room types + AI tweaks |
| 5 | **Endless mode + daily seed** — infinite mode with leaderboard + daily seed for community challenges | `js/config.js` (ENDLESS_MODE, DAILY_SEED), `js/game.js` (endless loop), `js/meta.js` (persistent stats) | 12–18 hours | **Medium** | **Large feature** | new game mode + persistence |
| 6 | **Bestiary completion rewards** — unlockable icons, title, or stat bonuses for killing every enemy type | `js/config.js` (ARTIFACTS, META_UPGRADES), `js/game.js` (tracking + rewards) | 6–8 hours | **Medium** | **Medium feature** | new progression carrots |
| 7 | **Meta unlock tree depth** — deeper shrine upgrades, permanent stat increases, permanent unlocks between runs | `js/config.js` (META_UPGRADES), `js/game.js` (meta persistence), `js/render.js` (new HUD) | 8–10 hours | **Medium** | **Medium feature** | new progression layer |

### Cheap wins (can be done in ≤ 8 hours each)

| Content | Impact | Why it's cheap |
|---------|--------|---------------|
| **Authored encounter 1 per level** | **High** | Only need to hand-craft 1 encounter per level; the rest can use existing random generation |
| **Weapon evolution at max level** | **High** | Reuses existing weapon code; just adds a new condition and effect |
| **Synergy UI panel** | **Medium-High** | Existing `SYNERGIES` data just needs UI; no new mechanics |
| **Bestiary completion rewards** | **Medium** | Mostly tracking code + small reward; existing `META_UPGRADES` can be extended |

### Large features (10+ hours each)

| Content | What it adds | Why it's larger |
|---------|-------------|---------------|
| **Event rooms** | 4 new room types with unique mechanics | Requires new room generation, event logic, UI, and balancing |
| **Endless mode + daily seed** | Infinite run + community challenge | Requires new game mode, persistence, leaderboard, seed validation |
| **Meta unlock tree depth** | Permanent progression between runs | Requires new persistence system, upgrade definitions, UI |

### Prioritized roadmap for Phase 4

| Priority | Content | Why first | Time estimate |
|----------|---------|-----------|---------------|
| **1** | Authored encounter scripts per level | Immediate impact on every run; players notice level design changes fastest | 8–12 hours |
| **2** | Weapon evolutions at max level | New gear goals give players long-term goals; reuses existing code | 6–10 hours |
| **3** | Synergy UI panel | Makes existing buildcrafting visible; clear player agency | 4–6 hours |
| **4** | Event rooms | Adds variety and RNG spice to runs; high player delight | 10–15 hours |
| **5** | Bestiary completion rewards | Progression carrots between runs; moderate effort | 6–8 hours |
| **6** | Endless mode + daily seed | New game mode for replayability; highest development time | 12–18 hours |
| **7** | Meta unlock tree depth | Permanent progression; good for retention but can wait | 8–10 hours |

### Why this ranking

- **Cheap wins** deliver immediate player-visible changes with minimal development time
- **Large features** deliver systemic changes that fundamentally alter gameplay but require more time
- The ranking assumes a solo developer with AI assistance; a team could parallelize these differently
- All content additions are designed to work with the existing systems (no new engines, no new frameworks)

---

**Generated from**: Design audit workstream on `bk-design` branch  
**Commit reference**: Analysis pending commit — to be created on `docs/design` branch
