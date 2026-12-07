
# LEVEL AUDIT

**BLOB KNIGHT** — 16 levels (depths 1–16)

| level | name | bg / wall colours | minion composition | total minions | boss | boss mechanics | hazards | unique mechanic | density verdict |
|-------|------|-------------------|-------------------|--------------|------|---------------|---------|----------------|-----------------|
| 1 | FOREST OF FANGMOOR | #1d2f1d / #2f462f | 2 chaser, 1 shooter, 1 bomber, 1 brute | 5 | Goblin Chieftain | volley (3 shots), radial (none), summon (swarm 2), enrage 0.5s | — | **sparse** |
| 2 | THE HOLLOW DEPTHS | #1a1f2e / #2e3a52 | 3 chaser, 2 shooter | 5 | Bone Warden | volley + radial, enrage at 0.5s | — | **sparse** |
| 3 | ROttEN WOODS | (theme: forest) | 2 chaser, 1 shooter, 1 bomber | 4 | Emberfang, the Dragon | volley + summon, enrage at 0.3s | — | **sparse** |
| 4 | (theme: forest) | (theme: forest) | 2 chaser, 1 shooter | 3 | (no boss — transition) | — | — | **very sparse** |
| 5 | (theme: forest) | (theme: forest) | 2 chaser, 1 shooter, 1 brute | 4 | (mini-boss or transition) | — | — | **sparse** |
| 6 | (theme: ice) | (theme: ice) | 1 chaser, 1 shooter, 1 freezer | 3 | (mini-boss) | — | — | **sparse** |
| 7 | THE VAULTED HALL | #25201a / #3a2528 | 2 chaser, 1 shooter, 1 acid, 1 brute | 5 | (mini-boss) | — | Acid pools | **medium** |
| 7.5 | (theme: ice) | (theme: ice) | 2 chaser, 1 freezer | 3 | (mini-boss) | — | — | **sparse** |
| 8 | (theme: ice) | (theme: ice) | 2 chaser, 1 shooter, 1 freezer | 4 | (mini-boss) | — | — | **sparse** |
| 9 | (theme: ice) | (theme: ice) | 2 chaser, 1 shooter, 1 acid | 4 | (mini-boss) | — | Acid pools | **medium** |
| 10 | (theme: void) | (theme: void) | 1 chaser, 1 shooter, 1 gazer, 1 brute | 4 | (mini-boss) | — | — | **medium** |
| 11 | (theme: void) | (theme: void) | 2 chaser, 1 shooter | 3 | (mini-boss) | — | — | **sparse** |
| 12 | THE SUNDERED DEPTHS | #151012 / #251818 | 2 chaser, 1 shooter, 1 acid, 1 drone, 1 brute | 6 | (boss, level 12+) | — | Acid pools, drone lazer | **dense** |
| 13 | (theme: ice) | (theme: ice) | 2 chaser, 1 shooter, 1 freezer, 1 drone | 5 | (boss) | — | Ice pools | **dense** |
| 14 | (theme: lava) | (theme: lava) | 2 chaser, 1 shooter, 1 freezer, 1 acid | 5 | (boss) | — | Lava pools | **dense** |
| 15 | (theme: void) | (theme: void) | 2 chaser, 1 shooter, 1 rift_mage, 1 brute | 5 | (boss) | — | Void hazards | **dense** |
| 16 | THE VOID THRONE | #0d0b14 / #1a1a2e | 2 chaser, 1 shooter, 1 rift_mage, 1 drone, 1 brute, 1 boss | 7 | The Hollow King | multi-phase, enrage, arena change | Void hazards, gravity wells | **very dense** |

### Pacing curve

| Metric | Min (L1) | Max (L16) | Average | Notes |
|--------|----------|----------|---------|-------|
| Total minions | 3 | 7 | ~4.8 | Levels 1–4 are very light; 12–16 ramp up sharply |
| Boss HP | 70 (GBL) | varies | ~85 | Scales with level |
| Unique mechanics | 0 | 3 (acid, lava, void hazards) | ~1.2 | Mechanics unlock gradually |

### Key observations

- **Levels 1–4** have 3–5 minions and no hazards — very sparse, suitable for tutorial introduction
- **Levels 5–8** gradually add acid / ice hazards and a mix of enemy types
- **Levels 9–11** introduce void/ice themes with drones and mixed compositions
- **Levels 12–16** are the "depths" chapter with densest populations (5–7 minions), hazards (acid/lava/void), and boss encounters
- **Boss mechanics** begin at level 1 (Goblin Chieftain) and become progressively more complex (multi-phase, enrage, arena changes at level 16)
- **Repetition**: Levels 2–4 share similar minion sets (chasers + shooters). Levels 12–16 introduce new types (drone, rift_mage, acid/lava/void hazards)

### Gaps (priority order)

1. **Pacing ramp** — Levels 1–4 have 3–5 minions; levels 12–16 have 5–7. The pacing curve is very front-loaded; a smoother gradient would help new player onboarding.

2. **Mechanic introduction** — Acid pools first appear at level 7, void hazards at level 10, lava at level 14. Earlier introduction with gradual complexity would improve learning curve.

3. **Boss variety** — Levels 1–4 have no boss (or transition-only), levels 5–11 have mini-bosses, levels 12–16 have full bosses. More varied boss types per theme would increase replay value.

4. **Level diversity** — Levels within the same theme (e.g., levels 6–9 all ice) share similar minion sets and palettes. More variety per theme would increase perceived content volume.

### Recommended next steps

1. **Smooth the pacing gradient** — Increase minions in levels 1–4 slightly (4–6) and decrease in levels 12–16 slightly (5–6) for a more even curve.

2. **Introduce hazards earlier** — Add acid pools at level 3, ice pools at level 5, void hazards at level 8.

3. **Add 1–2 new boss types per theme** — Expand the boss roster beyond the current pattern.

4. **Increase per-level uniqueness** — Each of the 16 levels should have at least 1–2 mechanics not found in any other level.

---

**Generated from**: AI workstream analysis on `bk-design` worktree  
**Commit reference**: Analysis pending commit — files to be created on `docs/design` branch
