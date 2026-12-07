# ENEMY AUDIT

**BLOB KNIGHT** — 34 enemy kinds + 5 bosses

| kind | display name | role | movement | attacks | telegraph | counterplay | notes |
|------|-------------|------|----------|---------|-----------|-------------|-------|
| chaser | SPINED GOBLIN | melee chase | direct pursuit | touch damage, speed burst | **no** (visually obvious) | dodge / maintain distance | Basic ground mob |
| brute | MOSS TROLL | melee tank | slow charge | contact damage, high knockback | **no** (visually obvious) | timing / block | High HP, low speed |
| shooter | PINE THROWER | kiting ranged | keep distance, fire projectiles | fireball projectile | **partial** (charge windup) | dodge / destroy projectiles | Ammunition-limited |
| bomber | BOMB MUSHROOM | suicide attacker | short range then explode | explosion on death | **partial** (glow before explode) | move away / kill before close | Self-damage risk |
| charger | SKULL CHARGER | charge attacker | dash toward player | dash impale | **partial** (dash windup) | sidestep / stun | Can pass through player |
| elite | ANCIENT | melee elite | direct pursuit + frenzy | enhanced contact damage | **yes** (frantic doubling) | high damage / kill fast | Frenzy doubles tempo |
| freezer | FROST ACOLYTE | ranged chill | kiting, slowing shots | ice projectile (chill) | **partial** (freeze windup) | dodge / fire resistance | Chill slows player |
| phantom | SHADE WRAITH | ghost melee | teleport + chase | touch damage + drain | **yes** (telegraph timer) | damage during teleport invuln | Teleports short range |
| summoner | BONE CALLER | support spawner | stay back, summon adds | summon minions | **yes** (summon windup) | kill summoner first | Summons scale with level |
| imp | IMP | swarm melee | fast small groups | contact damage | **no** (visually obvious) | swarm management | Low HP, high count |
| splitter | BONE SPLITTER | melee split | split into two on death | contact damage | **no** | kill before split | Two smaller enemies |
| shielder | GLAZED SHIELDER | melee tank + guard | block-facing charge | contact damage, shield | **partial** (shield direction) | hit from flank / rear | Has directional shield |
| healer | COURT HEALER | support heal | stay back, heal allies | heal projectile | **yes** (heal windup) | interrupt heal / kill healer | Restores HP over time |
| burrower | FROST BURROWER | melee digger | underground, emerge | contact damage, slow | **partial** (emerge windup) | hit on emergence | Burrows underground, reappears |
| sniper | SPECTRAL SNIPER | ranged long-distance | stationary, far away | sniper shot | **yes** (charge windup) | dodge / take cover | High damage, long range |
| swarm | VOID SWARM | swarm melee | large group, overlap | contact damage (many) | **no** (visually obvious) | area attacks / crowd control | 8 HP each, many count |
| guard | CRYPT WATCHER | melee guard | stationary block + swipe | contact damage, parry | **partial** (parry window) | hit during parry recovery | Has guard state that parries |
| acid | FEN SPITTER | ranged poison | spit acid projectiles | poison cloud | **yes** (spit windup) | dodge / cleanser | Poison damages over time |
| drone | GLASS HORNET | fast flyer | aerial, fast dart | projectile, sting | **yes** (dart windup) | dodge / shoot down | High speed, low HP |
| assassin | DUSK STALKER | melee assassin | dash + backstab | high damage contact | **yes** (telegraph before dash) | dodge dash / iframe | Teleports behind player |
| gazer | RIFT EYE | turret mage | stationary, orbit | projectile bursts | **yes** (charge windup) | destroy core / move | Fires burst of projectiles |
| berserker | MAW BRUTE | melee rampage | speed increases with HP % | enhanced contact damage | **yes** (enrage windup) | kill before enrage | Enrage at 50% / 33% HP |
| hunter | PREY SEEKER | chase + mark | pursue + mark prediction | projectile + mark | **yes** (mark windup) | destroy mark / dodge marks | Marks player location |
| commander | BANNER WARDEN | support buff | stay back, buff allies | rally aura | **yes** (rally windup) | interrupt buff / kill commander | Increases ally damage |
| tentacle | RIFT TENDRIL | control enemy | immobilize + damage over time | slam attack | **yes** (slam windup) | destroy tentacle / kite | Immobilizes player briefly |
| trapper | SILK WEAVER | control enemy | webs + slow | slow projectiles | **partial** (web windup) | clear webs / fire resistance | Slows player movement |
| blink_assassin | DUSK STALKER (blink) | melee assassin | teleport + backstab | high damage contact | **yes** (telegraph + blink) | iframe during blink | Blinks short distance |
| siege_drone | SIEGE DRONE | ranged support | stay back, mortar | mortar projectile | **yes** (charge windup) | dodge / destroy drone | Fires arcing mortar shells |
| mimic_knight | GILDED MIMIC | mimic treasure | appear as chest, ambush | contact damage | **no** (visibly mimics chest) | detect mimic / attack chest | Appears as treasure chest |
| plague_crawler | PLAGUE CRAWLER | poison melee | contact + poison over time | poison damage | **partial** (poison windup) | antidote / dodge | Poison ticks over time |
| rift_mage | RIFT MAGE | spellcaster | range, elemental | elemental projectiles | **yes** (cast windup) | interrupt / magic resist | 4 elemental types (fire/ice/lightning/void) |
| executioner | EXECUTIONER | elite melee | high damage, enrage | heavy slam, contact | **yes** (slam windup) | dodge enrage phase | Enrages at HP threshold |
| chain_beast | CHAIN BEAST | chain attacker | throw chain, drag | chain damage | **yes** (chain windup) | break chain / kite | Chain restricts movement |
| bolt_eater | BOLT EATER | elemental eater | absorb elements, fire back | elemental damage | **partial** (absorption windup) | wait for absorption end | Absorbs element, fires back |

### Gaps (priority order)

1. **Telegraph standardization** — Only ~15/34 enemy kinds have visible telegraphs. Many damage deals with no warning (especially contact damage from chargers, shamers, etc.). Standardizing a minimum windup (0.25s at normal difficulty, scaled by difficulty) would make combat readably fair.

2. **Counterplay matrix** — Only ~6/34 enemy kinds have a clearly documented counterplay (dodge, parry, range, interrupt). The rest are "contact damage" with no stated counter. Documenting a counterplay matrix per kind would greatly improve player skill ceiling.

3. **Flank / surround behavior** — Currently most melee enemies charge directly at the player, leading to clumping. Adding flocking/steering so packs surround rather than charge straight would improve readability and fairness.

4. **Ranged kiting balance** — Sniper, gazer, and healer keep distance indefinitely. A "pressure" counter (e.g., faster movement when far away, or enrage at range) would give the player meaningful choices.

5. **Telegraph for chaser contact** — Currently `behaveChaser` has no `this.telegraph` assignment. While visually obvious, adding a brief windup (0.15s) would make frame-perfect dodges possible and tie into the telegraph system.

### Recommended next steps

1. Add `this.telegraph` assignment to all `behave*` paths that deal damage (priority: ones without it yet)
2. Document a counterplay matrix (dodge / parry / range / interrupt) per enemy kind
3. Add `flankSide` and offset steering to melee kinds (as begun in the AI workstream)
4. Add telegraph to `behaveChaser` as a design consistency measure

---

**Generated from**: AI workstream analysis on `bk-ai/feat/ai` branch  
**Commit reference**: `75c78b7` — feat(ai): obstacle avoidance + flocking for melee enemies
