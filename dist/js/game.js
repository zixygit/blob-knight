/* ============================================================
   BLOB KNIGHT — game state, flow, input, loop
   ============================================================ */
"use strict";

const $ = id => document.getElementById(id);
const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/* ---------- global state ---------- */
const G = {
  phase: "menu",          // menu | play | paused | shop | won | dead
  name: "HERO",
  hp: 100, maxHp: 100, atk: 10, def: 4,
  gold: 0, potions: 2, sword: 1, armor: 1, kills: 0, crit: 0,
  bombs: 0, turrets: 0, traps: 0,   // tool inventory (F/G/T)
  godMode: false,
  mute: false,
  slowT: 0,
  invulnT: 0,             // idea 4: post-hit invincibility window
  hitStop: 0,             // idea 1: freeze frames on hit
  combo: 0, comboT: 0,    // idea 10: kill streak combo
  xp: 0, playerLevel: 1,  // idea 11: XP + level-ups
  stamina: STAMINA.max,   // idea 14
  shield: 0, shieldMax: 0, shieldRegenT: 0,   // idea 18
  lifesteal: 0, thorns: 0, revives: 0,        // ideas 17/16
  knockMult: 1, goldMult: 1, asMult: 1,       // perk multipliers
  perks: [], artifact: null,                  // ideas 12/16
  wLevels: { sword: 1, wave: 1, crossbow: 1, staff: 1 }, // idea 13
  chargeT: 0, charging: false,                // idea 15: charged heavy
  className: "KNIGHT",                        // idea 20
  meta: { essence: 0, lvls: { hp: 0, atk: 0, gold: 0, potion: 0, crit: 0 } }, // idea 19
  slowmoT: 0,                                 // idea 31: boss phase cinematics
  camera: {                                     // view centre in world space
    x: WORLD.W / 2, y: WORLD.H / 2,
    t: 0.15,                                    // smoothing time constant
    offsetX: 0, offsetY: 0
  },
  dmgTaken: 0,                                // idea 38: boss grade
  bossRush: false,                            // idea 36
  doubleBoss: false,                          // idea 37
  aoeZones: [],                               // idea 34: ground AOE patterns
  difficulty: "normal",                       // idea 59
  runSeed: 1, daily: false, ngPlus: false,    // ideas 61/60
  modifiers: [], mod: {},                     // replayability: optional run modifiers
  syn: [], weaponVoucher: 0,                  // replayability: discovered synergies / trial rewards
  playtime: 0,                                // idea 62
  chainCd: 0, chainPull: null,                 // base chain ability — R: hook + pull + exile AOE
  level: 1, door: null, loot: [], bossSpawned: false, minionsLeft: 0, loreNotes: [],
};

function canIncreaseMaxHp() { return !(G.difficulty === "extreme" && G.extremeMaxLocked); }

/* big-map camera — view centre clamped to the arena, smoothed with real time */
function cameraTarget(p) {
  const hw = CFG.W / 2, hh = CFG.H / 2;
  const w = worldW(), h = worldH();
  return {
    x: clamp(p.x + (p.mvx || 0) * 0.16, hw, Math.max(hw, w - hw)),
    y: clamp(p.y + (p.mvy || 0) * 0.16, hh, Math.max(hh, h - hh)),
  };
}
function snapCamera() {
  const cam = G.camera;
  const t = game.player ? cameraTarget(game.player) : { x: worldW() / 2, y: worldH() / 2 };
  cam.x = t.x; cam.y = t.y;
  cam.offsetX = 0; cam.offsetY = 0;
}
function updateCamera(dt) {
  const p = game.player;
  if (!p) return;
  const cam = G.camera;
  const t = cameraTarget(p);
  const k = 1 - Math.exp(-Math.max(0, dt) / Math.max(0.01, cam.t || 0.15));
  cam.x += (t.x - cam.x) * k;
  cam.y += (t.y - cam.y) * k;
  cam.offsetX = (p.mvx || 0) * 0.16;
  cam.offsetY = (p.mvy || 0) * 0.16;
}

// God Run perk system — unlock order 3 → 4 → 1 → 2, only active in God Run
const GODRUN_PERKS = {
  3: { name: "SWORD BOUNCE", desc: "Sword projectiles bounce off walls/enemies", icon: "🔄", order: 1 },
  4: { name: "FAST ATTACKS", desc: "+35% attack speed", icon: "⚡", order: 2 },
  1: { name: "ONE-HIT SHIELD", desc: "1 shield every 5s, absorbs one hit", icon: "🛡️", order: 3 },
  2: { name: "360° SLASH", desc: "Full surrounding sword attack", icon: "🌀", order: 4 },
};
const GODRUN_ORDER = [3,4,1,2];
const GODRUN_KEY = "blobknight.godperks";
function loadGodPerks(){ try{ const r=localStorage.getItem(GODRUN_KEY); if(r) return JSON.parse(r);}catch(e){} return {unlocked:[], level:0}; }
let GOD_PERKS = loadGodPerks();
function saveGodPerks(){ try{ localStorage.setItem(GODRUN_KEY, JSON.stringify(GOD_PERKS)); }catch(e){} }
function isGodPerkUnlocked(id){ return GOD_PERKS.unlocked.includes(id); }
function nextGodPerk(){ return GODRUN_ORDER[GOD_PERKS.unlocked.length] || null; }

const game = {
  G,
  player: null,
  enemies: [],
  projectiles: [],   // player bolts + enemy shots
  waves: [],         // wave blade shockwaves
  hazardZones: [],   // chapter two: acid pools, silk webs, forge heat
  loot: G.loot,
  effects: [],
  arcs: [],          // idea 7: slash afterimages
  bombs: 0,          // idea 52
  deployables: [],   // idea 53
  burnZones: [],     // idea 49
  orbits: [],        // idea 50
  time: 0,
  shake: 0,
  weapon: "sword",        // primary hand — melee weapons (sword by default)
  secondary: null,        // secondary hand — ranged weapons (crossbow/staff/...)
  weapons: ["sword"],     // owned weapons
  gravityWells: [],       // gravity orb: brief pull zones
  chain: null,            // active chain pull state {target, t, total, start}
  chainFx: null,          // chain beam fx {x0,y0,x1,y1,t}
};

/* ---------- input ---------- */
const keys = {};
const KM = () => SETTINGS.keymap;
let lastGp = null, gpPollT = 0;                 // perf: throttled gamepad polling
addEventListener("keydown", e => {
  if (e.target && e.target.tagName === "INPUT") return;   // typing a hero name
  const k = e.key.toLowerCase();
  SFX.unlock();
  if (!SFX.musicOn) { SFX.musicOn = true; SFX._mTimer = 0.2; }  // idea 75: music starts on first input
  keys[k] = true;
  const km = KM();
  const isAction = Object.values(km).includes(k);
  if (isAction) e.preventDefault();
  if (k === km.attack && !e.repeat) { G.charging = true; G.chargeT = 0; }   // charge starts on press; attack fires on release
  if ((km.chain && k === km.chain || (!km.chain && k === "r")) && !e.repeat) tryChainAbility();
  if (k === km.secondary && !e.repeat) secondaryAttack(game);
  if (k === km.potion && !e.repeat) drinkPotion();
  if (k === km.weapon && !e.repeat) cycleWeapon();
  if (k === km.primary && !e.repeat) cyclePrimary();
  if (k >= "1" && k <= "4" && !e.repeat) selectWeapon(Number(k));
  if (k === km.dash && !e.repeat) tryDash();
  if ((k === km.pause || k === "escape") && !e.repeat) togglePause();
  if (k === km.mute && !e.repeat) toggleMute();
  if (k === km.bomb && !e.repeat) throwBomb(game);
  if (k === km.turret && !e.repeat) deployTurretKey();
  if (k === km.trap && !e.repeat) deployTrapKey();
  /* ENTER skips any interstitial screen (shop / branch / level-clear) or starts from the menu */
  if (k === "enter" && !e.repeat) {
    const ob = typeof overlayButtons !== "undefined" ? overlayButtons() : [];
    const focusedOverlayBtn = ob.length && document.activeElement && ob.includes(document.activeElement);
    if (focusedOverlayBtn) { /* overlay handler will click the focused button */ }
    else if (G.phase === "shop") nextLevel();
    else if (G.phase === "branch") { G.branchBonus = "combat"; nextLevel(); }
    else if (G.phase === "clear") nextLevel();
    else if (G.phase === "menu") beginGame();
  }
});
addEventListener("keyup", e => {
  keys[e.key.toLowerCase()] = false;
  if (e.key.toLowerCase() === KM().attack && G.charging) {
    G.charging = false;
    const heavy = G.chargeT >= 0.6;
    G.chargeT = 0;
    queuePrimary(heavy);
  }
});
addEventListener("pointerdown", () => SFX.unlock(), { once: true });
/* right-click fires the secondary weapon */
addEventListener("contextmenu", e => {
  e.preventDefault();
  if (G.phase === "play") secondaryAttack(game);
});

/* ---------- level setup ---------- */
/* chapter two: shared minion spawner — used by level setup AND wave reinforcements */
function eliteChance() {
  const dark = G.mod && G.mod.eliteMult ? G.mod.eliteMult : 1;
  return Math.min(0.32, (0.08 + G.level * 0.006 + (G.ngPlus ? 0.06 : 0)) * dark * CHALLENGE.elite);
}
function spawnMinionList(list) {
  for (const m of list) {
    const base = Object.assign({}, ENEMY_TYPES[m.type], m);
    for (let i = 0; i < (m.count || 1); i++) {
      let x, y;
      do {
        x = rand(60, worldW() - 60);
        y = rand(60, worldH() - 60);
      } while (dist({ x, y }, game.player) < 100);
      const def = Object.assign({}, base);
      /* idea 30: elite rolls — rare behavior-tinted champions with guaranteed loot.
         Level defs may still force a specific elite (named mini-boss hunts). */
      const forced = m.elite && ELITE_MODS.find(mo => mo.name === m.elite);
      if (forced) {
        forced.apply(def);
        def.eliteMod = forced.name;
        def.hp = Math.round(def.hp * 1.5);
        def.r += 3;
        def.name = (m.name || "FOE") + " " + forced.name;
      } else if (m.type !== "guard" && m.type !== "swarm" && Math.random() < eliteChance()) {
        const mod = ELITE_MODS[rand(0, ELITE_MODS.length - 1)];
        mod.apply(def);
        def.eliteMod = mod.name;
        def.hp = Math.round(def.hp * 1.5);
        def.r += 3;
        def.name = (m.name || def.name || "FOE") + " " + mod.name;
        game.flash(`✦ A champion emerges: ${def.name}`, "#ffb45e");   // rare elites announce themselves
      }
      /* idea 59/60: difficulty + New Game+ scaling */
      const diff = DIFFICULTIES[G.difficulty] || DIFFICULTIES.normal;
      if (diff.mult > 1) def.hp = Math.round(def.hp * (1 + (diff.mult - 1) * 0.5));
      if (G.ngPlus) { def.hp = Math.round(def.hp * 1.4); def.speed = Math.round(def.speed * 1.1); }
      /* global challenge: the whole realm hits harder, moves quicker, lasts longer */
      def.hp = Math.max(1, Math.round(def.hp * CHALLENGE.hp));
      def.speed = Math.round(def.speed * CHALLENGE.speed);
      /* run modifiers: SWARM thins their ranks, PARADOX IDOL quickens their feet */
      if (G.mod && G.mod.foeHpMult) def.hp = Math.max(1, Math.round(def.hp * G.mod.foeHpMult));
      if (G.foeSpeedMult) def.speed = Math.round(def.speed * G.foeSpeedMult);
      const e = new Enemy(def, x, y);
      if (m.proj) e.proj = m.proj;
      game.enemies.push(e);
      seeEnemy(e.kind);   // idea 63: bestiary tracking
      game.G.minionsLeft++;
    }
  }
}

/* ---------- dynamic encounters ----------
   Depth 1-2 stay fully authored (readable). After that each level keeps a
   signature foe from its authored list plus 1-3 hand-designed archetype
   squads rolled from the run seed — the seed picks squads, never invents them. */
function availKinds(level, role) {
  return ENC_ROLES[role].kinds.filter(k => (ENC_UNLOCK[k] || 99) <= level);
}
function squadEntry(rng, level, role) {
  const pool = availKinds(level, role);
  if (!pool.length) return null;
  const kind = rngPick(rng, pool);
  const t = ENEMY_TYPES[kind];
  /* dynamic squads run deeper than the authored spine (challenge dial) */
  const count = kind === "swarm" || kind === "imp"
    ? rngInt(rng, 2, Math.max(3, Math.round(3 * CHALLENGE.count)))
    : rngInt(rng, 1, Math.max(2, Math.round(2 * CHALLENGE.count)));
  return { name: t.name, type: kind, count };
}
function buildEncounter(n) {
  const rng = runRng(1, n);
  const L = LEVELS[n];
  const out = { waves: null, list: null, miniboss: null };
  /* count scaling: modifiers + NG+ thicken every roster */
  const countMult = (G.mod && G.mod.countMult) || 1;
  const scale = e => Object.assign({}, e, { count: Math.max(1, Math.round((e.count || 1) * countMult)) });

  if (L.waves) {
    /* authored wave levels (12-16): keep the designed spine, roll one extra squad into later waves */
    out.waves = L.waves.map((w, wi) => {
      const list = w.map(scale);
      if (n >= 3 && wi >= 1) {
        const arch = rngPick(rng, ENC_ARCHETYPES.filter(a => a.minLv <= n));
        for (const [role, cnt] of Object.entries(arch.roles)) {
          for (let i = 0; i < cnt; i++) { const en = squadEntry(rng, n, role); if (en) list.push(en); }
        }
      }
      return list;
    });
    out.list = out.waves[0];
  } else if (n <= 2) {
    out.list = (L.minions || []).map(scale);
  } else {
    /* the authored roster keeps the level's identity (and its lesson)… */
    const list = (L.minions || []).map(scale);
    /* …and designed squads bring the variety on top */
    const squads = 1 + Math.floor((n - 3) / 4) + (rng() < 0.4 ? 1 : 0) + (G.ngPlus ? 1 : 0);
    const usable = ENC_ARCHETYPES.filter(a => a.minLv <= n);
    const picked = rngShuffle(rng, usable).slice(0, squads);
    let total = list.reduce((s, e) => s + e.count, 0);
    for (const arch of picked) {
      for (const [role, cnt] of Object.entries(arch.roles)) {
        for (let i = 0; i < cnt; i++) {
          const en = squadEntry(rng, n, role);
          if (en && total < 18) { list.push(en); total += en.count; }
        }
      }
    }
    out.list = list;
    /* roaming mini-boss: rare, depth-gated, strategy-countering */
    if (n >= 4 && rng() < 0.12 + (G.ngPlus ? 0.08 : 0) + (n >= 8 ? 0.05 : 0)) {
      const pool = MINI_BOSSES.filter(mb => mb.minLv <= n);
      if (pool.length) out.miniboss = rngPick(rng, pool);
    }
  }
  return out;
}

function spawnMiniboss(mb) {
  const def = Object.assign({}, mb.def, {
    name: mb.name,
    hp: Math.round(mb.def.hp * (1 + Math.max(0, G.level - mb.minLv) * 0.08) * CHALLENGE.hp),
    isBoss: false,   // a mid-level threat, not a throne-holder — the level keeps flowing
  });
  const e = new Enemy(def, rand(CFG.MARGIN + 60, worldW() - CFG.MARGIN - 60), rand(CFG.MARGIN + 60, worldH() - CFG.MARGIN - 60));
  e.miniBossId = mb.id;
  e.isMiniBoss = true;
  game.enemies.push(e);
  game.G.minionsLeft++;
  seeEnemy(e.kind);
  game.flash(`⚠ ${mb.name} prowls — ${mb.counter}`, "#ff7847");
  game.shake = Math.max(game.shake, 0.15);
}

/* ---------- secret rooms: a crack in the wall, sometimes ---------- */
function placeSecrets(n) {
  game.secrets = [];
  const rng = runRng(2, n);
  const chance = 0.32 * ((G.mod && G.mod.secretMult) || 1);
  if (n < 2 || rng() > chance) return;
  const side = rngInt(rng, 0, 3);
  const along = () => rand(90, (side < 2 ? worldW() : worldH()) - 90);
  const pos = side === 0 ? { x: along(), y: 20 } : side === 1 ? { x: along(), y: worldH() - 20 }
    : side === 2 ? { x: 20, y: along() } : { x: worldW() - 20, y: along() };
  game.secrets.push({ x: pos.x, y: pos.y, found: false, seed: rngInt(rng, 1, 1e6) });
}
function openSecret(s) {
  if (s.found) return;
  s.found = true;
  STATS.secretsFound = (STATS.secretsFound || 0) + 1;
  saveStats();
  SFX.teleport();
  game.shake = Math.max(game.shake, 0.2);
  game.effects.push({ type: "ring", x: s.x, y: s.y, r: 60, t: 0.6, color: "#ffd166" });
  const rng = mulberry32(s.seed);
  const roll = rng();
  const gx = clamp(s.x + (s.x < worldW() / 2 ? 60 : -60), 60, worldW() - 60);
  const gy = clamp(s.y + (s.y < worldH() / 2 ? 60 : -60), 60, worldH() - 60);
  if (roll < 0.28) {
    flash("SECRET VAULT — gold spills out!", "#ffd166");
    for (let i = 0; i < rngInt(rng, 3, 5); i++) game.G.loot.push(new Pickup("gold", gx + rand(-30, 30), gy + rand(-24, 24), rand(35, 70)));
  } else if (roll < 0.50) {
    flash("SECRET CACHE — gear hoard!", "#8fd4ff");
    game.G.loot.push(new Pickup("rune", gx, gy));
    game.G.loot.push(new Pickup("herb", gx + 18, gy + 8));
    game.G.loot.push(new Pickup("charm", gx - 18, gy - 6));
  } else if (roll < 0.64) {
    const owned = G.cursedOwned || [];
    const pool = CURSED_ITEMS.filter(c => !owned.includes(c.id) && (!c.ngPlusOnly || G.ngPlus));
    if (pool.length) {
      const c = rngPick(rng, pool);
      c.apply();
      G.cursedOwned = owned.concat(c.id);
      flash(`SECRET PACT — ${c.name}: +${c.benefit} / -${c.drawback} (free)`, "#c084fc");
    } else {
      game.G.loot.push(new Pickup("gold", gx, gy, 80));
    }
  } else if (roll < 0.80) {
    flash("SECRET AMBUSH — they were waiting!", "#ff7847");
    const kinds = availKinds(G.level, "brawler");
    for (let i = 0; i < 3; i++) {
      const t = ENEMY_TYPES[rngPick(rng, kinds)];
      const e = new Enemy(Object.assign({}, t, { name: "AMBUSHER " + t.name, hp: Math.round(t.hp * 1.2 * CHALLENGE.hp) }), gx + rand(-40, 40), gy + rand(-40, 40));
      if (i === 0) { e.eliteMod = "AUREATE"; e.hp = Math.round(e.hp * 1.5); e.r += 3; }
      game.enemies.push(e);
      game.G.minionsLeft++;
      seeEnemy(e.kind);
    }
  } else if (roll < 0.90 && G.level >= 4) {
    const pool = MINI_BOSSES.filter(mb => mb.minLv <= G.level);
    if (pool.length) { flash("SECRET DOOR — something waits beyond", "#c2553d"); spawnMiniboss(rngPick(rng, pool)); }
    else game.G.loot.push(new Pickup("gold", gx, gy, 60));
  } else {
    if (!game.weapons.includes("echo")) {
      flash("✦ A blade hums in the dark…", "#c0a8f0");
      game.G.loot.push(new Pickup("secretweapon", gx, gy, "echo"));
    } else {
      flash("SECRET VAULT — gold spills out!", "#ffd166");
      for (let i = 0; i < 3; i++) game.G.loot.push(new Pickup("gold", gx + rand(-24, 24), gy + rand(-20, 20), 50));
    }
  }
}

/* ---------- trial stones: optional risk for guaranteed reward ---------- */
function placeTrialStone(n) {
  game.trialStone = null;
  G.trial = null;
  if (n < 3) return;
  const rng = runRng(3, n);
  if (rng() > 0.55) return;
  const pool = TRIALS.filter(t => t.minLv <= n);
  game.trialStone = { x: rand(120, worldW() - 120), y: rand(120, worldH() - 120), trial: rngPick(rng, pool), offered: false };
}
function offerTrial() {
  const stone = game.trialStone;
  if (!stone || stone.used) return;
  stone.used = true;
  const t = stone.trial;
  G.phase = "shop";   // freeze the arena behind the offer
  showOverlay(`⚔ ${t.name}`, `The stone hums.<br><b>${t.desc}</b><br><br><span class="merchant">Reward: gold + a weapon voucher (next weapon, free)</span>`, null, null, [
    { label: "⚔ ACCEPT THE TRIAL", fn: () => startTrial(t), primary: true },
    { label: "🚶 WALK AWAY", fn: resumePlay },
  ]);
}
function startTrial(t) {
  hideOverlay();
  G.phase = "play";
  setTouchUI(true);
  G.trial = { type: t.id, name: t.name, phase: "active", t: 0, kills: 0, needKills: 0, spawned: 0, wave: 0, nextSpawn: 0 };
  if (t.id === "time") { G.trial.t = 45; G.trial.needKills = 8; G.trial.nextSpawn = 0; }
  if (t.id === "nodmg") { G.trial.needKills = 8; G.trial.nextSpawn = 0; }
  if (t.id === "glass") {
    G.trial.needKills = 8; G.trial.nextSpawn = 0;
    G.trial.savedHp = G.hp; G.trial.savedMax = G.maxHp; G.trial.savedAtk = G.atkMult || 1;
    G.maxHp = 10; G.hp = 10; G.atkMult = (G.atkMult || 1) * 3;
    flash("GLASS CANNON — 10 HP, triple damage!", "#8fd4ff");
  }
  if (t.id === "swarmtrial") { G.trial.needKills = 20; G.trial.nextSpawn = 0; }
  if (t.id === "horde") { G.trial.nextSpawn = 0; }
  renderHUD();
  game.flash(`⚔ ${t.name} — BEGIN!`, "#ffd166");
}
function trialFoe(def, near) {
  const p = game.player;
  /* spawn trial foes within the player's current screen, not across the whole arena */
  const ang = Math.random() * Math.PI * 2, rr = rand(140, 280);
  const x = clamp(p.x + Math.cos(ang) * rr, 80, worldW() - 80);
  const y = clamp(p.y + Math.sin(ang) * rr, 80, worldH() - 80);
  const e = new Enemy(Object.assign({}, def, { hp: Math.max(1, Math.round(def.hp * CHALLENGE.hp)) }), x, y);
  e.summoned = true;      // trial foes never count toward the level's door
  e.trialFoe = true;
  game.enemies.push(e);
  seeEnemy(e.kind);
  return e;
}
function trialTick(combatDt) {
  const tr = G.trial;
  if (!tr || tr.phase !== "active") return;
  const lv = G.level;
  const chaserDef = () => Object.assign({}, ENEMY_TYPES.chaser, { name: "TRIAL FOE" });
  if (tr.type === "horde") {
    tr.nextSpawn -= combatDt;
    const alive = game.enemies.filter(e => e.trialFoe && !e.dead).length;
    if (alive === 0 && tr.nextSpawn <= 0) {
      tr.wave++;
      if (tr.wave > 3) return winTrial();
      game.flash(`⚔ WAVE ${tr.wave}/3!`, "#ff7847");
      const n = 3 + Math.floor(lv / 2);
      for (let i = 0; i < n; i++) trialFoe(chaserDef());
      if (tr.wave === 3) for (let i = 0; i < 2; i++) trialFoe(Object.assign({}, ENEMY_TYPES.brute, { name: "TRIAL BRUTE" }));
      tr.nextSpawn = 6;   // pace even if the player stalls
    }
  } else if (tr.type === "time" || tr.type === "nodmg" || tr.type === "glass") {
    if (tr.type === "time") {
      tr.t -= combatDt;
      if (tr.t <= 0) return failTrial("The sand ran out…");
    }
    tr.nextSpawn -= combatDt;
    const alive = game.enemies.filter(e => e.trialFoe && !e.dead).length;
    if (alive < 5 && tr.spawned < tr.needKills + 3 && tr.nextSpawn <= 0) {
      tr.nextSpawn = 1.6;
      tr.spawned++;
      trialFoe(chaserDef());
    }
    if (tr.kills >= tr.needKills) return winTrial();
  } else if (tr.type === "swarmtrial") {
    tr.nextSpawn -= combatDt;
    if (tr.spawned < 20 && tr.nextSpawn <= 0) {
      tr.nextSpawn = 0.35;
      tr.spawned++;
      trialFoe(Object.assign({}, ENEMY_TYPES.swarm, { name: "TRIAL MOTE" }));
    }
    if (tr.kills >= 20) return winTrial();
  }
}
function winTrial() {
  const tr = G.trial;
  const gold = 60 + G.level * 15;
  G.gold += gold;
  G.weaponVoucher = (G.weaponVoucher || 0) + 1;
  STATS.trialsWon = (STATS.trialsWon || 0) + 1;
  saveStats();
  checkAchievements();
  flash(`⚔ TRIAL COMPLETE! +${gold}g + WEAPON VOUCHER`, "#6bff9a");
  SFX.levelup();
  endTrial();
  renderHUD();
}
function failTrial(why) {
  flash(`⚔ TRIAL FAILED — ${why}`, "#9a90b8");
  G.gold += 15;   // the stone keeps a little pity coin
  endTrial();
}
function endTrial() {
  const tr = G.trial;
  if (tr && tr.type === "glass") { G.maxHp = tr.savedMax; G.hp = Math.min(tr.savedHp, tr.savedMax); G.atkMult = tr.savedAtk; }
  G.trial = null;
  for (const e of [...game.enemies]) if (e.trialFoe && !e.dead) killEnemy(e, true);
  renderHUD();
}


function setupLevel(n) {
  G.level = n;
  const L = LEVELS[n];
  STATS.deepest = Math.max(STATS.deepest || 1, n);   // replayability: unlock meter
  saveStats();
  const ww = worldW(), wh = worldH();
  game.player = new Player(n === 3 ? ww / 2 : CFG.MARGIN + 30, wh / 2);
  game.player.dropT = 0.9;          // idea 9: drop-in animation
  game.player.dropY = game.player.y - 260;   // just above the opening viewport
  game.player.dropLandY = game.player.y;
  snapCamera();
  game.enemies = [];
  game.projectiles = [];
  game.waves = [];
  game.effects = [];
game.arcs = [];
  game.orbits = [];
  game.deployables = [];
  game.burnZones = [];
  game.gravityWells = [];
  game.G.loot = [];
  game.G.door = { x: worldW() - 36, y: worldH() / 2, r: 14, open: false };
game.G.bossSpawned = false;
  game.G.minionsLeft = 0;
  game.G.aoeZones = [];
  game.hazardZones = [];        /* chapter two: acid pools, silk webs, forge heat */
  G.branchChosen = false;
  G.levelWaves = null;          /* chapter two: multi-wave encounters */
  G.waveIdx = 0;

  /* ideas 39-48: build the world (obstacles, hazards, traps, crates, shrine) */
  const world = buildWorld(n, G.runSeed || (G.level * 7919 + 13));
  Object.assign(game, {
    obstacles: world.obstacles, hazards: world.hazards, traps: world.traps, crates: world.crates, shrine: world.shrine,
  });
  // Previous bosses as NPCs in later stages — only after defeating.
  // Always re-read: kills write through to storage, so this stays fresh.
  try{
    G.defeatedBosses = JSON.parse(localStorage.getItem("blobknight.defeated") || "[]");
    if (G.level > 1 && G.defeatedBosses.length > 0) {
      const candidates = G.defeatedBosses.filter(k => !k.startsWith(`${n}:`)).slice(-2);
      for (const key of candidates) {
        const lvl = parseInt(key.split(":")[0]);
        const bossDef = LEVELS[lvl] ? LEVELS[lvl].boss : null;
        if (bossDef) {
          // NPC size: 55% of boss, preserve original for combat transition
          const npcR = Math.max(10, Math.round(bossDef.r * 0.55));
          const npcDef = Object.assign({}, bossDef, { name: bossDef.name + " (Ally)", isBoss: false, hp: 1, maxHp: 1, speed: 55, r: npcR, color: bossDef.color });
          const npc = new Enemy(npcDef, world.shrine ? world.shrine.x + rand(-60,60) : rand(120, worldW()-120), world.shrine ? world.shrine.y + rand(-40,40) : rand(120, worldH()-120));
          npc.isNPC = true;
          npc.npcName = bossDef.name;
          npc.originalBoss = Object.assign({}, bossDef);
          npc.originalR = bossDef.r;
          npc.originalColor = bossDef.color;
          npc.npcHostile = false;
          // NPC behavior: idle → wander → stop → idle (believable, not random)
          npc.npcState = "idle";
          npc.npcTimer = rand(1, 2);
          npc.npcDir = Math.random() * Math.PI * 2;
          game.enemies.push(npc);
        }
      }
      if (candidates.length > 0) flash(`Allies from past victories appear`, "#6bff9a");
    }
  }catch(e){}
  /* idea 48: combat path bonus — drop loot on entry */
  if (G.branchBonus === "combat" && n >= 3) {
    for (let i = 0; i < 3; i++) {
      game.G.loot.push(new Pickup(wpick(["gold", "herb", "stone", "charm", "rune"]), worldW() / 2 + rand(-80, 80), worldH() / 2 + rand(-60, 60)));
    }
    G.branchBonus = null;
    flash("COMBAT PATH: +LOOT", "#ffd166");
  }

  /* idea 36: boss rush — skip minions, boss right away */
  if (G.bossRush) {
    spawnBoss();
    flash(`BOSS RUSH — LEVEL ${n}/${MAX_LEVEL}`, "#ff7847");
    renderHUD();
    saveGame();
    return;
  }

  /* dynamic encounters — authored signature + seed-rolled archetype squads.
     Wave levels keep their spine; later waves gain a rolled squad. */
  const enc = buildEncounter(n);
  G.levelWaves = enc.waves || null;
  G.waveIdx = 0;
  spawnMinionList(enc.list);
  if (enc.miniboss) spawnMiniboss(enc.miniboss);
  placeSecrets(n);
  placeTrialStone(n);
  game.gildedMimicSpawned = false;
  flash(`LEVEL ${n}/${MAX_LEVEL}: ${L.name} — slay all foes`, "#9a90b8");
  renderHUD();
  saveGame();
}

/* idea 87: boss taunts (reuse flash system) */
const BOSS_TAUNTS = [
  "You carry death in your pocket…",
  "The forest remembers every trespasser.",
  "Your light is borrowed, little ember.",
  "Rust your sword — you'll need the weight.",
  "The crypts have been hungry for a century.",
  "Molten gods spit at your kind.",
  "We are the shadow at the end of all flames.",
  /* chapter two: the sundered depths */
  "The maw is patient. The maw is hungry.",
  "Every shard of me will remember your face.",
  "The storm already knows where you will stand.",
  "Iron does not bleed. You will.",
  "You climbed so deep just to burn.",
  "I am the first fire. You are kindling.",
];
const DESPERATION_TAUNTS = [
  "IMPOSSIBLE —",
  "My crown is slipping…",
  "ENOUGH!",
  "Even the void weeps for you…",
];

/* New Game+: bosses return with EXTRA KIT, not just bigger numbers —
   missing patterns get injected, volleys widen, and each lord keeps a
   hidden SECOND CROWN: once, near death, it mends and guards itself. */
function enrichBossNG(b) {
  if (!G.ngPlus) return b;
  const nb = Object.assign({}, b);
  nb.volley = b.volley ? Object.assign({}, b.volley, { count: b.volley.count + 1 }) : null;
  if (!nb.radial) nb.radial = { count: 12, speed: 230, dmg: [7, 10], color: "#ff8b3d" };
  if (!nb.spiral) nb.spiral = { count: 3, step: 0.22, twist: 0.6, speed: 210, dmg: [7, 10], color: "#ffb45e" };
  if (!nb.laser) nb.laser = { speed: 430, dmg: [10, 14], color: "#ff5a2a", sweep: 2.4, cd: 7 };
  if (!nb.despair) nb.despair = { count: 22, speed: 300, dmg: [10, 14], color: "#ff2a6a" };
  nb.volleyCd = (nb.volleyCd || 2.4) * 0.9;
  nb.secondCrown = true;
  return nb;
}

function spawnBoss() {
  const b = enrichBossNG(LEVELS[G.level].boss);
  const boss = new Enemy(b, worldW() - 120, worldH() / 2);
  boss.maxHp = Math.max(1, Math.round(boss.maxHp * CHALLENGE.bossHp));   // the challenge dial
  boss.hp = boss.maxHp;
  boss.setBossState("intro", 1.2);   // the arrival beat: banner time, no offense yet
  game.enemies.push(boss);
  game.G.bossSpawned = true;
  game.shake = Math.max(game.shake, 0.25);
  /* idea 32: boss intro banner */
  const banner = $("bossBanner");
  if (banner) {
    banner.textContent = `⚔️ ${b.name} ⚔️`;
    banner.classList.add("show");
    setTimeout(() => banner.classList.remove("show"), 2600);
  }
  flash(`⚔️ ${b.name} has arrived!`, "#ff7847");
  /* idea 87: boss taunt one-liners via the flash system */
  setTimeout(() => flash(`“${BOSS_TAUNTS[G.level] || BOSS_TAUNTS[0]}”`, "#c2553d"), 1100);
  SFX.boss();
  /* idea 37: double-boss secret level */
  if (G.doubleBoss) {
    const second = new Enemy(b, CFG.MARGIN + 90, worldH() / 2);
    second.x = worldW() - 220; second.y = worldH() - 90;
    second.maxHp = boss.maxHp;   // same challenge-scaled pool
    second.hp = second.maxHp;
    second.setBossState("intro", 1.6);   // the twin commits a beat later
    game.enemies.push(second);
    flash("THE TWINS DESCEND!", "#ff2a6a");
  }
}

/* ---------- combat helpers ---------- */
function playerDamage() {
  const crit = Math.random() < (0.1 + G.crit);
  const w = game.lastWeapon || game.weapon || "sword";
  const wl = G.wLevels[w] || 1;                          // idea 13: per-weapon scaling
  const base = Math.round(G.atk * (1 + (wl - 1) * 0.5) * (G.atkMult || 1) * (G.tempAtkT > 0 ? 1.4 : 1));
  /* idea 7: combo timing — chained hits ramp damage up to x12 */
  const comb = Math.min(G.combo || 0, 12);
  const dmg = Math.round(rand(base, base + 5) * (crit ? 2 + (G.critDmg || 0) : 1) * (1 + comb * 0.04));
  return { d: dmg, crit };
}

/* input buffering: a press during recovery is remembered briefly and fires
   the moment the cooldown clears, instead of being dropped */
const ATTACK_BUFFER = 0.2;
function queuePrimary(heavy) {
  const p = game.player;
  if (!p || G.phase !== "play") return;
  if ((G.attackLockT || 0) > 0) return;                 // disabled by a curse
  if (p.attackCd <= 0) { if (heavy) tryHeavy(); else weaponAttack(game); return; }
  p.bufferT = ATTACK_BUFFER;
  p.bufferHeavy = heavy;
}

/* idea 15: charged heavy attack */
function tryHeavy() {
  if (G.phase !== "play" || !game.player || game.player.attackCd > 0) return;
  if ((G.attackLockT || 0) > 0) { flash("ATTACK DISABLED — GLASS EDGE", "#ff8b3d"); return; }
  if (G.chargeT < 0.6) return;   // not charged enough
  G.phase = "charging";          // no-op guard; handled inline below
  G.phase = "play";
  const p = game.player;
  p.attackCd = 1.0 * (G.asMult || 1);
  p.swing = 0.45;
  game.arcs = game.arcs || [];
  game.arcs.push({ ang: p.dir, t: 0.5 });
  const dmg = Math.round((G.atk * 2.2) * (G.chargeT / 0.6));
  game.shake = Math.max(game.shake, 0.25);
  SFX.boom();
  for (const e of [...game.enemies]) {
    const d = dist(p, e);
    if (d < CFG.SWORD_RANGE * 1.6 + e.r) {
      const ang = Math.atan2(e.y - p.y, e.x - p.x);
      const hit = playerDamage();
      hurtEnemy(e, dmg + hit.d,
        Math.cos(p.dir) * 18, Math.sin(p.dir) * 18,
        { knock: 0.6, crit: hit.crit, color: "#ffd166", hitStop: 0.08 });
    }
  }
  /* idea: heavy slam destroys incoming projectiles */
  for (let i = game.projectiles ? game.projectiles.length - 1 : -1; i >= 0; i--) {
    const pr = game.projectiles[i];
    if (pr.team !== "player" && dist(p, pr) < CFG.SWORD_RANGE * 1.6 + pr.r) {
      game.projectiles.splice(i, 1);
      game.effects.push({ type: "spark", x: pr.x, y: pr.y, vx: (Math.random() - 0.5) * 160, vy: -rand(30, 90), t: 0.35, color: "#ffd166" });
    }
  }
  flash("HEAVY SLAM!", "#ffd166");
  G.chargeT = 0;
}

/* idea 11: level-up — auto-apply a random blessing, no popup (keeps the flow going) */
function checkLevelUp() {
  const need = XP_NEED[G.playerLevel - 1];
  if (!need || G.xp < need) return;
  G.xp -= need;
  G.playerLevel++;
  const cards = [
    { label: "💪 +5 ATK", fn: () => { G.atk += 5; } },
    { label: "❤️ +25 MAX HP", fn: () => { if (!canIncreaseMaxHp()) { flash("Max HP locked on EXTREME", "#9a90b8"); return; } G.maxHp += 25; G.hp += 25; } },
    { label: "🍀 +5% CRIT", fn: () => { G.crit += 0.05; } },
    { label: "⚡ +30 STAMINA", fn: () => { STAMINA.max += 30; } },
    { label: "🛡️ +3 DEF", fn: () => { G.def += 3; } },
    { label: "💨 -25% DASH COOLDOWN", fn: () => { CFG.DASH_CD *= 0.75; } },
  ];
  const c = cards[Math.floor(Math.random() * cards.length)];
  c.fn();
  flash(`⬆ LEVEL ${G.playerLevel}: ${c.label}`, "#ffd166");
  SFX.levelup();
  renderHUD();
}

/* single place where enemies take damage: flash, knockback, kill */
function hurtEnemy(e, dmg, kx, ky, opts = {}) {
  if (e.dead) return;
  /* a former lord stung awake — the first blow restores the real fight */
  if (e.isNPC) { e.wakeFromNpc(game); return; }
  /* idea 18: boss shield windows block all frontal damage */
  if (e.shieldT > 0 && !opts.ignoreShield) {
    e.hurtT = 0.08;
    game.effects.push({ type: "hit", x: e.x, y: e.y - 12, t: 0.3, txt: "BLOCKED", color: "#c8c8e8" });
    SFX.shield();
    return;
  }
  /* idea 23: shielder blocks frontal damage */
  if (e.kind === "shielder" && !opts.ignoreShield && e.isShielded(game.player)) {
    e.hurtT = 0.08;
    game.effects.push({ type: "hit", x: e.x, y: e.y - 12, t: 0.3, txt: "BLOCKED", color: "#c8c8e8" });
    SFX.hit();
    return;
  }
  /* chapter two: a phased assassin can't be struck — wait for the red ring */
  if (e.phased) {
    game.effects.push({ type: "hit", x: e.x, y: e.y - 12, t: 0.25, txt: "PHASED", color: "#b06fd4" });
    return;
  }
  e.hp -= dmg;
  /* cursed PYRE HEART: every wound you deal catches fire */
  if (G.pyreHeart && !e.isNPC) { e.burnT = Math.max(e.burnT || 0, 1.5); e.burnDps = 3; }
  /* idea 51: elemental weakness — +30% damage vs weak enemies */
  const weakness = ELEMENT_WEAKNESS[G.level];
  if (weakness && opts.element === weakness) {
    e.hp -= Math.round(dmg * 0.3);
    game.effects.push({ type: "hit", x: e.x, y: e.y - 14, t: 0.3, txt: "WEAK!", color: ELEMENTS[weakness] });
  }
  e.hurtT = 0.12;
  e.knock = opts.knock || 0.2;
  e.kx = kx; e.ky = ky;
  /* chapter two: FLEETING elites blink away from the blade */
  if (e.eliteMod === "FLEETING" && !e.isBoss && Math.random() < 0.3) {
    const a = Math.random() * Math.PI * 2;
    game.effects.push({ type: "boom", x: e.x, y: e.y, t: 0.3 });
    e.x = clamp(e.x + Math.cos(a) * 90, CFG.MARGIN, worldW() - CFG.MARGIN);
    e.y = clamp(e.y + Math.sin(a) * 90, CFG.MARGIN, worldH() - CFG.MARGIN);
    e.knock = 0;
    game.effects.push({ type: "boom", x: e.x, y: e.y, t: 0.3 });
  }
  G.hitStop = Math.max(G.hitStop, opts.hitStop || 0.045);      // idea 1: hit-stop freeze
  const dcol = opts.color || (e.isBoss ? "#ff7847" : "#fff");
  game.effects.push({ type: "hit", x: e.x, y: e.y, t: 0.3, txt: dmg, crit: opts.crit, color: dcol });
  for (let i = 0; i < 6; i++) {                                 // idea 4: directional sparks
    const a = Math.atan2(ky || 1, kx || 1) + (Math.random() - 0.5) * 1.4;
    const sp = rand(60, 190);
    game.effects.push({ type: "spark", x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0.28, color: e.color });
  }
  if (opts.crit) { flash(`CRITICAL ${dmg}!`, "#ffd166"); SFX.crit(); }
  else SFX.hit();
  if (e.hp <= 0) killEnemy(e);
}

function damagePlayer(d, sx, sy, fx) {
  if (G.godMode || G.phase !== "play") return;
  /* God Run perk 1: One-Hit Shield — absorbs one attack, 5s cooldown */
  if (G.difficulty === "godrun" && typeof isGodPerkUnlocked === "function" && isGodPerkUnlocked(1) && G.godShield > 0) {
    G.godShield = 0;
    G.godShieldCd = 5.0;
    flash("🛡️ SHIELD BLOCKED!", "#6fc3ff");
    game.effects.push({ type: "hit", x: game.player.x, y: game.player.y - 14, t: 0.4, txt: "BLOCKED", color: "#6fc3ff" });
    SFX.shield();
    return;
  }
  /* idea 4: post-hit invincibility — brief grace window so clusters don't stunlock */
  if (G.invulnT > 0) return;
  if (game.player.dashT > 0) return;                       // dash i-frames
  /* idea 49: sword parry — negate the hit */
  if (game.parryT > 0) {
    game.parryT = 0;
    game.effects.push({ type: "boom", x: game.player.x, y: game.player.y, t: 0.35 });
    flash("PARRY!", "#6bff9a");
    SFX.dash();
    return;
  }
  if (G.dmgTakenMult) d = Math.round(d * G.dmgTakenMult);  // idea 54: cursed downside
  d = applyDifficultyMult(d);                              // idea 59: difficulty
  let mitigated = Math.max(1, d - Math.min(d - 1, Math.round(G.def * 0.6)));
  /* idea 18: shield layer absorbs damage first */
  if (G.shield > 0) {
    const absorbed = Math.min(G.shield, mitigated);
    G.shield -= absorbed;
    mitigated -= absorbed;
    game.effects.push({ type: "hit", x: game.player.x, y: game.player.y - 14, t: 0.3, txt: `🛡${absorbed}`, color: "#8fd4ff" });
    if (mitigated <= 0) return;
  }
  G.shieldRegenT = 4;   // pause shield regen after being hit
  G.hp -= mitigated;
  G.dmgTaken += mitigated;   // idea 38: boss grade tracking
  G.invulnT = 0.6;           // idea 4: grace window after a real hit
  /* TRIAL OF THE UNTOUCHED: one graze ends it */
  if (G.trial && G.trial.phase === "active" && G.trial.type === "nodmg") failTrial("you were touched");
  /* cursed GLASS EDGE: the wound numbs your hands — no attacks for a beat */
  if (G.glassEdge) { G.attackLockT = 3; flash("GLASS EDGE — attacks disabled 3s!", "#ff8b3d"); }
  game.player.hurtT = 0.25;
  game.shake = Math.max(game.shake, 0.18);
  game.effects.push({ type: "hurt", x: game.player.x, y: game.player.y, t: 0.3 });
  const ang = Math.atan2(game.player.y - sy, game.player.x - sx);
  game.player.x = clamp(game.player.x + Math.cos(ang) * 6, CFG.MARGIN, worldW() - CFG.MARGIN);
  game.player.y = clamp(game.player.y + Math.sin(ang) * 6, CFG.MARGIN, worldH() - CFG.MARGIN);
  /* idea 16: thorns reflect */
  if (G.thorns > 0) {
    const src = game.enemies.find(e => dist(e, game.player) < 60);
    if (src) hurtEnemy(src, Math.round(mitigated * G.thorns), 0, 0, { knock: 0.2, color: "#c084fc" });
  }
  if (fx === "slow") {
    const wasChilled = G.slowT > 0.3;
    G.slowT = 2.6;
    if (!wasChilled) flash("CHILLED!", "#7fd4e8");
  }
  SFX.hurt();
  renderHUD();
  if (G.hp <= 0) die();
}

function explode(x, y, r, dmg) {
  game.effects.push({ type: "boom", x, y, t: 0.4 });
  game.shake = Math.max(game.shake, 0.15);
  SFX.boom();
  if (dist({ x, y }, game.player) < r + game.player.r) {
    damagePlayer(rand(dmg[0], dmg[1]), x, y);
  }
}

/* chapter two: persistent floor hazards — acid pools burn in pulses, webs drag you slow.
   Bounded (26 max) so big encounters can't tank the framerate. */
function spawnHazardZone(x, y, cfg) {
  game.hazardZones = game.hazardZones || [];
  game.hazardZones.push({ x, y, r: cfg.r || 40, t: cfg.life || 3, max: cfg.life || 3, dps: cfg.dps || 0, web: !!cfg.web, color: cfg.color || "#8fc04d" });
  if (game.hazardZones.length > 26) game.hazardZones.shift();
}

/* ember staff detonation: area damage from player attack */
function explodePlayer(x, y, r, dmg) {
  game.effects.push({ type: "boom", x, y, t: 0.4 });
  game.shake = Math.max(game.shake, 0.15);
  SFX.boom();
  const collapse = (G.syn || []).includes("collapse");   // synergy: wells focus the blast
  for (const e of [...game.enemies]) {
    if (dist({ x, y }, e) < r + e.r) {
      const hit = game.playerDamage();
      const inWell = collapse && (game.gravityWells || []).some(w => dist(w, e) < w.r + e.r);
      const ang = Math.atan2(e.y - y, e.x - x);
      let d = Math.round((dmg ? rand(dmg[0], dmg[1]) : hit.d * 0.9 + 2));
      if (inWell) { d = Math.round(d * 1.5); game.effects.push({ type: "hit", x: e.x, y: e.y - 16, t: 0.35, txt: "COLLAPSE!", color: "#a88cff" }); }
      hurtEnemy(e, d, Math.cos(ang) * 10, Math.sin(ang) * 10,
        { knock: 0.3, crit: hit.crit, color: dmg ? "#ffb45e" : undefined });
    }
  }
  /* a bomb blast cracks open nearby secrets */
  for (const s of game.secrets || []) {
    if (!s.found && dist({ x, y }, s) < r + 30) openSecret(s);
  }
}

function killEnemy(e, silent) {
  if (e.dead) return;
  e.dead = true;
  /* idea 63: bestiary */
  seeEnemy(e.kind || (e.isBoss ? "boss" : null));
  /* idea 22: splitter spawns imps before dying */
  if (e.kind === "splitter" && !e.split) {
    e.split = true;
    const def = Object.assign({}, ENEMY_TYPES.imp, { name: e.name + " SHARD" });
    for (let i = 0; i < 2; i++) {
      const m = new Enemy(def, e.x + (i ? 14 : -14), e.y + (i ? 10 : -10));
      m.summoned = true;
      game.enemies.push(m);
      game.effects.push({ type: "boom", x: m.x, y: m.y, t: 0.3 });
    }
    flash(`${e.name} splits!`, "#8fd4c8");
  }
  const idx = game.enemies.indexOf(e);
  if (idx >= 0) game.enemies.splice(idx, 1);
  G.kills++;
  /* active trial: every trial foe felled counts toward the oath */
  if (G.trial && G.trial.phase === "active" && e.trialFoe) G.trial.kills++;
  /* idea 7: combo timing — kills & sword hits chain within the window */
  if (G.comboT > 0) G.combo = Math.min(12, G.combo + 1);
  else G.combo = 1;
  G.comboT = 1.6;
  /* idea 11: XP */
  if (!e.summoned || e.isBoss) {
    const xpGain = Math.round((e.maxHp || 20) / 6) + (e.isBoss ? 25 : 0);
    G.xp += Math.round(xpGain * (G.xpMult || 1));
    game.effects.push({ type: "heal", x: e.x, y: e.y - 14, t: 0.5, txt: `+${xpGain} XP`, color: "#c9b458" });
    checkLevelUp();
  }
  /* idea 17: lifesteal */
  if (G.lifesteal > 0) {
    const heal = Math.max(1, Math.round((e.maxHp || 20) * G.lifesteal));
    G.hp = Math.min(G.maxHp, G.hp + heal);
    game.effects.push({ type: "heal", x: game.player.x, y: game.player.y - 16, t: 0.5, txt: `+${heal}`, color: "#ff6b6b" });
  }
  /* idea 8: colored death shard burst */
  const col = e.color || "#ff7847";
  for (let i = 0; i < (e.isBoss ? 16 : 8); i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = rand(80, e.isBoss ? 260 : 200);
    game.effects.push({ type: "shard", x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, t: 0.5, color: col });
  }
  if (!silent) { game.effects.push({ type: "boom", x: e.x, y: e.y, t: 0.4 }); SFX.boom(); }
  /* chapter two: behavior elite mods + acid corpses fight back from the grave */
  if (!e.isBoss) {
    if (e.eliteMod === "DEATHBURST") {
      flash(`${e.name} erupts!`, "#ff8b3d");
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        game.projectiles.push(new Projectile("enemy", e.x, e.y, Math.cos(a) * 240, Math.sin(a) * 240, 5, rand(e.dmg[0], e.dmg[1]), "#ff8b3d"));
      }
    }
    if (e.eliteMod === "AUREATE") {
      game.G.loot.push(new Pickup("perk", e.x, e.y));
      game.G.loot.push(new Pickup("gold", e.x + 14, e.y + 6, rand(40, 80)));
      flash("GILDED FOE — riches spill!", "#ffd166");
    }
    /* rare elites always pay: a champion's hoard + a shot at a perk */
    if (e.eliteMod) {
      STATS.elitesSlain = (STATS.elitesSlain || 0) + 1;
      if (e.eliteMod !== "AUREATE") {
        game.G.loot.push(new Pickup("gold", e.x, e.y, rand(25, 60)));
        if (Math.random() < 0.20) game.G.loot.push(new Pickup("perk", e.x + 12, e.y + 8));
      }
    }
    /* mini-bosses bank a weapon voucher — the shop honours it */
    if (e.isMiniBoss) {
      STATS.minibossesSlain = (STATS.minibossesSlain || 0) + 1;
      G.weaponVoucher = (G.weaponVoucher || 0) + 1;
      game.G.loot.push(new Pickup("voucher", e.x, e.y));
      flash(`${e.name} falls — WEAPON VOUCHER earned!`, "#ffd166");
    }
    if (e.kind === "gilded_mimic") {
      for (let i = 0; i < 5; i++) game.G.loot.push(new Pickup("gold", e.x + rand(-20, 20), e.y + rand(-16, 16), rand(20, 45)));
      flash("The mimic bursts into riches!", "#ffd166");
    }
    if (e.kind === "acid") {
      spawnHazardZone(e.x, e.y, { r: 40, life: 2.6, dps: 8, color: "#8fc04d" });
      spawnHazardZone(e.x + rand(-34, 34), e.y + rand(-34, 34), { r: 32, life: 2.2, dps: 6, color: "#8fc04d" });
    }
  }
  /* idea 62: stats tracking */
  STATS.kills++;
  if (G.combo > STATS.bestCombo) STATS.bestCombo = G.combo;
  if (G.gold > (STATS.bestGold || 0)) STATS.bestGold = G.gold;
  saveStats();
  checkAchievements();
  if (e.isBoss) {
    G.gold += LEVELS[G.level].bossReward;
    // track defeated bosses for NPCs in later stages
    G.defeatedBosses = G.defeatedBosses || [];
    const bossKey = `${G.level}:${e.name}`;
    if (!G.defeatedBosses.includes(bossKey)) {
      G.defeatedBosses.push(bossKey);
      try{ localStorage.setItem("blobknight.defeated", JSON.stringify(G.defeatedBosses)); }catch(e){}
    }
    game.G.door.open = true;
    game.G.loot.push(new Pickup("potion", e.x, e.y));
    game.shake = Math.max(game.shake, 0.3);
    flash(`BOSS SLAIN! +${LEVELS[G.level].bossReward} gold`, "#ffd166");
    /* idea 38: post-fight grade card by damage taken */
    const ratio = G.dmgTaken / Math.max(1, G.maxHp);
    const grade = ratio < 0.5 ? "S" : ratio < 1 ? "A" : ratio < 1.8 ? "B" : "C";
    G.grade = grade;    // idea 86: epilogue varies by performance
    const gradeCol = grade === "S" ? "#ffd166" : grade === "A" ? "#6bff9a" : grade === "B" ? "#8fd4ff" : "#ff8b3d";
    flash(`FIGHT GRADE: ${grade} — ${Math.round(ratio * 100)}% HP lost`, gradeCol);
    const bar = $("bossBar");
    if (bar) bar.classList.remove("show");
  } else if (!e.summoned) {
    game.G.minionsLeft--;
    dropLoot(e.x, e.y, false);
    if (game.G.minionsLeft <= 0 && !game.G.bossSpawned) {
      /* chapter two: wave encounters — reinforcements arrive before the boss */
      if (G.levelWaves && G.waveIdx < G.levelWaves.length - 1) {
        G.waveIdx++;
        flash("⚔ ANOTHER WAVE APPROACHES!", "#ff7847");
        game.shake = Math.max(game.shake, 0.15);
        SFX.boss();
        spawnMinionList(G.levelWaves[G.waveIdx]);
      } else spawnBoss();
    }
  } else if (Math.random() < 0.15) {
    game.G.loot.push(new Pickup("gold", e.x, e.y, rand(5, 15)));
  }
  renderHUD();
}

function dropLoot(x, y, isBoss) {
  if (isBoss) { G.gold += 25; return; }
  if (Math.random() < 0.90) return; // exactly 10% orb drop — 90% no drop
  const r = Math.random();
  if (r < 0.30) game.G.loot.push(new Pickup("gold", x, y, rand(15, 40)));
  else if (r < 0.45) game.G.loot.push(new Pickup("potion", x, y));
  else if (r < 0.58) game.G.loot.push(new Pickup("herb", x, y));
  else if (r < 0.70) game.G.loot.push(new Pickup("stone", x, y));
  else if (r < 0.80) game.G.loot.push(new Pickup("charm", x, y));
  else if (r < 0.90) game.G.loot.push(new Pickup("rune", x, y));
  else game.G.loot.push(new Pickup("perk", x, y));          // idea 12: rare perk drop
}

function pickup(l) {
  switch (l.type) {
    case "gold":   G.gold += Math.round(l.v * (G.goldMult || 1)); flash(`+${l.v} gold`, "#ffd166"); break;
    case "potion": G.potions++; flash("+1 potion", "#6bff9a"); break;
    case "herb":   if (!canIncreaseMaxHp()) { flash("Max HP locked on EXTREME", "#9a90b8"); break; } G.maxHp += 8; G.hp += 8; flash("Max HP +8", "#6bff9a"); break;
    case "stone":  {                                    // idea 13: upgrades the equipped weapon
      const w = game.secondary || "sword";
      G.wLevels[w] = (G.wLevels[w] || 1) + 1;
      G.sword++;
      flash(`${WEAPONS[w].icon} ${WEAPONS[w].name} LV ${G.wLevels[w]}!`, "#ffd166");
      break;
    }
    case "charm":  G.crit += 0.05; G.sword++; flash("CRIT CHARM! +5% crit", "#c084fc"); break;
    case "rune":   G.def += 1; G.armor++; flash("GUARD RUNE! DEF +1", "#8fd4ff"); break;
    case "lore":   addLoreNote(l.v); break;    // idea 85: collectible lore notes
    case "voucher":
      G.weaponVoucher = (G.weaponVoucher || 0) + 1;
      flash("⚔ WEAPON VOUCHER — next weapon is free!", "#c084fc");
      break;
    case "secretweapon": {
      const w = l.v || "echo";
      if (SECRET_WEAPONS[w] && !game.weapons.includes(w)) {
        game.weapons.push(w);
        WEAPONS[w] = WEAPONS[w] || SECRET_WEAPONS[w];
        equipWeapon(w);
        flash(`✦ SECRET WEAPON: ${WEAPONS[w].icon} ${WEAPONS[w].name}!`, "#c0a8f0");
        STATS.unlocked["secret_" + w] = true;
        saveStats();
        checkSynergies();
      }
      break;
    }
    case "perk": {
      const p = PERKS[rand(0, PERKS.length - 1)];
      p.apply();
      G.perks.push(p.name);
      flash(`PERK: ${p.name} — ${p.desc}`, "#c084fc");
      break;
    }
  }
  SFX.pickup();
  renderHUD();
}

function drinkPotion() {
  if (G.phase !== "play" || G.potions <= 0 || G.hp >= G.maxHp) return;
  G.potions--;
  const heal = CFG.PLAYER.potionHeal;
  G.hp = Math.min(G.maxHp, G.hp + heal);
  game.effects.push({ type: "heal", x: game.player.x, y: game.player.y, t: 0.4, txt: `+${heal}` });
  SFX.potion();
  renderHUD();
}

/* ---------- dash ---------- */
function tryDash() {
  if (G.phase !== "play" || !game.player) return;
  const p = game.player;
  if (p.dashT > 0 || p.dashCd > 0) {
    /* remember the press if the dash is nearly ready again */
    if (p.dashCd > 0 && G.stamina >= STAMINA.dashCost) p.dashBufferT = 0.12;
    return;
  }
  if (G.stamina < STAMINA.dashCost) { flash("TOO TIRED — stamina low", "#9a90b8"); return; }  // idea 14
  G.stamina -= STAMINA.dashCost;
  p.dashT = CFG.DASH_TIME;
  p.dashCd = CFG.DASH_CD;
  p.dashAng = p.dir;
  game.effects.push({ type: "waveflash", x: p.x, y: p.y, t: 0.3 });
  /* kick up dust behind the dash so the burst has weight */
  for (let i = 0; i < 5; i++) {
    game.effects.push({
      type: "spark",
      x: p.x - Math.cos(p.dashAng) * p.r * 0.5,
      y: p.y - Math.sin(p.dashAng) * p.r * 0.5,
      vx: -Math.cos(p.dashAng) * rand(30, 90) + (Math.random() - 0.5) * 40,
      vy: -Math.sin(p.dashAng) * rand(30, 90) + (Math.random() - 0.5) * 40,
      t: 0.3,
      color: "#6fc3ff",
    });
  }
  SFX.dash();
}

/* ---------- base chain ability — R: hook the farthest foe, drag him in, then exile everything with a great blade ---------- */
let chainHudCache = "";
function syncChainHud() {
  const el = $("hChain");
  if (!el) return;
  const cd = G.chainCd || 0;
  const txt = cd > 0 ? `⛓️ ${cd.toFixed(1)}s` : "⛓️ READY";
  if (txt !== chainHudCache) {
    chainHudCache = txt;
    el.textContent = txt;
    el.classList.toggle("ready", cd <= 0);
  }
}
function chainSlam(cx, cy) {
  const p = game.player;
  if (!p) return;
  const R = CHAIN_ABILITY.aoeR;
  const baseDmg = rand(CHAIN_ABILITY.aoeDmg[0], CHAIN_ABILITY.aoeDmg[1]) + Math.round(G.atk * 0.7);
  game.effects.push({ type: "ring", x: cx, y: cy, r: R, t: 0.35, color: "#c8c8e8" });
  game.effects.push({ type: "ring", x: cx, y: cy, r: R * 0.65, t: 0.22, color: "#ffd166" });
  game.arcs.push({ ang: p.dir, t: 0.45, arc: Math.PI * 2, r: R - 12, color: "#c8c8e8" });
  if (game.arcs.length > 5) game.arcs.shift();
  game.shake = Math.max(game.shake, 0.28);
  SFX.boom();
  let hit = 0;
  for (const e of [...game.enemies]) {
    if (e.isNPC || e.dead) continue;
    const d = dist({ x: cx, y: cy }, e);
    if (d < R + e.r) {
      const ang = Math.atan2(e.y - cy, e.x - cx);
      const dmg = Math.round(baseDmg * (e === game._chainPulled ? 1.25 : 1));
      hurtEnemy(e, dmg, Math.cos(ang) * 16, Math.sin(ang) * 16, { knock: CHAIN_ABILITY.pushKnock, color: "#c8c8e8", hitStop: 0.06 });
      const push = 42;
      e.x = clamp(e.x + Math.cos(ang) * push, CFG.MARGIN, worldW() - CFG.MARGIN);
      e.y = clamp(e.y + Math.sin(ang) * push, CFG.MARGIN, worldH() - CFG.MARGIN);
      hit++;
    }
  }
  if (hit) flash(`⛓️ EXILE! ${hit} foe${hit > 1 ? "s" : ""} scattered`, "#c8c8e8");
  else flash("⛓️ SLAM!", "#c8c8e8");
  game.effects.push({ type: "boom", x: cx, y: cy, t: 0.4 });
  game.chain = null;
  game._chainPulled = null;
  if (game.chainFx) game.chainFx.t = 0;
  renderHUD();
}
function updateChainPull(dt) {
  if (!game.chain || !game.chain.target) return;
  const p = game.player;
  if (!p) { game.chain = null; return; }
  const tgt = game.chain.target;
  if (tgt.dead || tgt.isNPC) {
    const cx = tgt.x, cy = tgt.y;
    game.chain = null;
    chainSlam(cx, cy);
    return;
  }
  tgt.knock = Math.max(tgt.knock || 0, 0.12);
  tgt.hurtT = Math.max(tgt.hurtT || 0, 0.08);
  const d = dist(tgt, p);
  if (d < CHAIN_ABILITY.pullGap) {
    tgt.x = clamp(p.x + Math.cos(p.dir) * 22, CFG.MARGIN, worldW() - CFG.MARGIN);
    tgt.y = clamp(p.y + Math.sin(p.dir) * 22, CFG.MARGIN, worldH() - CFG.MARGIN);
    game._chainPulled = tgt;
    chainSlam(p.x, p.y);
    return;
  }
  const ang = Math.atan2(p.y - tgt.y, p.x - tgt.x);
  const need = d - CHAIN_ABILITY.pullGap;
  const total = game.chain.total || CHAIN_ABILITY.pullTime;
  const remain = Math.max(0.05, game.chain.t);
  const pullSpeed = Math.max(CHAIN_ABILITY.speed * 0.85, (need / remain) * 1.05);
  tgt.x = clamp(tgt.x + Math.cos(ang) * pullSpeed * dt, CFG.MARGIN, worldW() - CFG.MARGIN);
  tgt.y = clamp(tgt.y + Math.sin(ang) * pullSpeed * dt, CFG.MARGIN, worldH() - CFG.MARGIN);
  game.chain.t -= dt;
  game.chainFx = { x0: p.x, y0: p.y, x1: tgt.x, y1: tgt.y, t: 0.12, color: "#c8c8e8" };
  game.effects.push({ type: "spark", x: tgt.x, y: tgt.y, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, t: 0.2, color: "#c8c8e8" });
  if (game.chain.t <= 0) {
    game._chainPulled = tgt;
    chainSlam(tgt.x, tgt.y);
  }
}
function tryChainAbility() {
  if (G.phase !== "play" || !game.player) return;
  if ((G.chainCd || 0) > 0) { flash(`⛓️ CHAIN ⏳ ${G.chainCd.toFixed(1)}s`, "#9a90b8"); SFX.hit(); return; }
  if (game.chain) return;
  const p = game.player;
  G.chainCd = CHAIN_ABILITY.cd;
  chainHudCache = "";
  const ang = p.dir;
  const proj = new Projectile("player", p.x + Math.cos(ang) * 16, p.y + Math.sin(ang) * 16,
    Math.cos(ang) * CHAIN_ABILITY.speed, Math.sin(ang) * CHAIN_ABILITY.speed, 7, 0, "#c8c8e8", { chain: true });
  proj.ttl = CHAIN_ABILITY.range / CHAIN_ABILITY.speed;
  proj.chain = true;
  game.projectiles.push(proj);
  game.effects.push({ type: "muzzle", x: p.x + Math.cos(ang) * 18, y: p.y + Math.sin(ang) * 18, dir: ang, t: 0.08, color: "#c8c8e8" });
  game.effects.push({ type: "beam", x1: p.x, y1: p.y, x2: p.x + Math.cos(ang) * 22, y2: p.y + Math.sin(ang) * 22, t: 0.14, color: "#c8c8e8" });
  SFX.hit();
  flash("⛓️ CHAIN LAUNCHED!", "#c8c8e8");
  renderHUD();
}

/* ---------- boss attacks ---------- */
function bossVolley(boss, cfg) {
  const p = game.player;
  let base = Math.atan2(p.y - boss.y, p.x - boss.x);
  /* chapter two: VOLDRIC leads your movement — dodge sideways, not backward */
  if (cfg.lead) base = Math.atan2(p.y + (p.vy || 0) * 0.35 - boss.y, p.x + (p.vx || 0) * 0.35 - boss.x);
  const spread = cfg.spread || 0.4;
  for (let i = 0; i < cfg.count; i++) {
    const ang = base + (i - (cfg.count - 1) / 2) * spread;
    const shot = new Projectile("enemy", boss.x, boss.y,
      Math.cos(ang) * cfg.speed, Math.sin(ang) * cfg.speed,
      cfg.r || 7, rand(cfg.dmg[0], cfg.dmg[1]), cfg.color || "#ff8b3d",
      { slow: cfg.slow || 0, pool: cfg.pool || null, bounce: cfg.bounce || 0 });
    if (cfg.pool) shot.ttl = Math.min(shot.ttl, 1.1);   // globs arc down at range and splash
    game.projectiles.push(shot);
  }
  /* idea 18: EMBERFANG — a volley that scorches the ground where it lands */
  if (cfg.burn) {
    game.burnZones = game.burnZones || [];
    for (let i = 0; i < 2; i++) {
      game.burnZones.push({
        x: clamp(p.x + rand(-90, 90), CFG.MARGIN, worldW() - CFG.MARGIN),
        y: clamp(p.y + rand(-90, 90), CFG.MARGIN, worldH() - CFG.MARGIN),
        t: 2.2, r: 46,
      });
      game.effects.push({ type: "ring", x: game.burnZones[game.burnZones.length - 1].x, y: game.burnZones[game.burnZones.length - 1].y, r: 46, t: 0.5, color: "#ff8b3d" });
    }
  }
  flash(`${boss.name} fires a volley!`, "#ff7847");
}

function bossRadial(boss, cfg) {
  const n = cfg.count;
  game.effects.push({ type: "ring", x: boss.x, y: boss.y, r: 26, t: 0.3, color: cfg.color || "#9a90b8" });   // idea 18: telegraph
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2;
    game.projectiles.push(new Projectile("enemy", boss.x, boss.y,
      Math.cos(ang) * cfg.speed, Math.sin(ang) * cfg.speed,
      cfg.r || 6, rand(cfg.dmg[0], cfg.dmg[1]), cfg.color || "#9a90b8", { bounce: cfg.bounce || 0 }));
  }
  flash(`${boss.name} erupts with a ring of fire!`, "#ff5a2a");
}

function bossSummon(boss, cfg) {
  const base = Object.assign({}, ENEMY_TYPES[cfg.type], { name: cfg.name || "MINION" });
  for (let i = 0; i < cfg.count; i++) {
    const ang = (i / cfg.count) * Math.PI * 2 + Math.random();
    const m = new Enemy(base,
      clamp(boss.x + Math.cos(ang) * 50, CFG.MARGIN, worldW() - CFG.MARGIN),
      clamp(boss.y + Math.sin(ang) * 50, CFG.MARGIN, worldH() - CFG.MARGIN));
    m.summoned = true;
    game.enemies.push(m);
    game.effects.push({ type: "boom", x: m.x, y: m.y, t: 0.3 });
  }
  flash(`${boss.name} summons ${cfg.name || "minions"}!`, "#c084fc");
  SFX.boss();
}

function bossSpiral(boss, cfg, baseAng) {
  for (let i = 0; i < cfg.count; i++) {
    const ang = baseAng + (i / cfg.count) * Math.PI * 2;
    game.projectiles.push(new Projectile("enemy", boss.x, boss.y,
      Math.cos(ang) * cfg.speed, Math.sin(ang) * cfg.speed,
      6, rand(cfg.dmg[0], cfg.dmg[1]), cfg.color));
  }
}

/* ---------- weapons ---------- */
/* the primary hand holds melee weapons (SPACE); Q/1-4 pick the SECONDARY (ranged) */
function selectWeapon(n) {
  const ordered = Object.keys(WEAPONS).filter(w => game.weapons.includes(w) && WEAPONS[w].type !== "melee");
  if (ordered.length === 0) { flash("Only the sword — buy a ranged weapon at the shop", "#9a90b8"); return; }
  if (n >= 1 && n <= ordered.length) {
    game.secondary = ordered[n - 1];
    flash(`${WEAPONS[game.secondary].icon} ${WEAPONS[game.secondary].name} armed (R)`, "#6fc3ff");
    renderHUD();
  }
}

function cycleWeapon() {
  const ordered = Object.keys(WEAPONS).filter(w => game.weapons.includes(w) && WEAPONS[w].type !== "melee");
  if (ordered.length === 0) { flash("Only the sword — buy a ranged weapon at the shop", "#9a90b8"); return; }
  const i = ordered.indexOf(game.secondary);
  selectWeapon(((i + 1) % ordered.length) + 1);
}

/* gravity orb payload → pull zone (shared by projectile impact + expiry) */
function spawnGravityWell(x, y, cfg) {
  game.gravityWells = game.gravityWells || [];
  game.gravityWells.push({ x: clamp(x, CFG.MARGIN, worldW() - CFG.MARGIN), y: clamp(y, CFG.MARGIN, worldH() - CFG.MARGIN), r: cfg.r, t: cfg.t, max: cfg.t, dps: cfg.dps });
  if (game.gravityWells.length > 6) game.gravityWells.shift();
  game.effects.push({ type: "boom", x, y, t: 0.3 });
  SFX.teleport();
}

/* idea 53: deployable tools keyed off inventory (bought at the shop) */
function deployTurretKey() {
  if (G.phase !== "play" || !game.player) return;
  if ((G.turrets || 0) <= 0) { flash("No turrets — buy at the shop", "#9a90b8"); return; }
  G.turrets--;
  deployTurret(game);
  renderHUD();
}
function deployTrapKey() {
  if (G.phase !== "play" || !game.player) return;
  if ((G.traps || 0) <= 0) { flash("No bear traps — buy at the shop", "#9a90b8"); return; }
  G.traps--;
  deployTrap(game);
  renderHUD();
}

/* ---------- update loop ---------- */
function update(dt) {
  game.time += dt;
  game.lastDt = dt;    // frame delta for frame-rate-independent subsystems (orbits)
  capEntities();       /* idea 90 */
  SFX.musicTick(dt);   /* ideas 75/76: zone music + boss layer */
  /* idea 62: playtime (only while actively playing) */
  if (G.phase === "play") { G.playtime += dt; STATS.playtime += dt; if (Math.random() < dt / 5) saveStats(); }
  game.shake = Math.max(0, game.shake - dt);
  G.hitStop = Math.max(0, G.hitStop - dt);                    // idea 1
  G.comboT = Math.max(0, G.comboT - dt);                       // idea 10
  if (G.comboT <= 0) G.combo = 0;
  G.invulnT = Math.max(0, (G.invulnT || 0) - dt);              // idea 4: grace window tick
  // God Run perk 1: shield regen every 5s
  if (G.difficulty === "godrun" && typeof isGodPerkUnlocked === "function" && isGodPerkUnlocked(1) && G.godShieldCd > 0) {
    G.godShieldCd = Math.max(0, G.godShieldCd - dt);
    if (G.godShieldCd === 0 && G.godShield === 0) {
      G.godShield = 1;
      flash("🛡️ SHIELD READY!", "#6fc3ff");
      SFX.pickup();
      renderHUD();
    }
  }
  for (const a of game.arcs || []) a.t -= dt;                  // idea 7: slash afterimages
  game.arcs = (game.arcs || []).filter(a => a.t > 0);
  if (game.player) {
    const p = game.player;
    p.attackCd = Math.max(0, p.attackCd - dt);
    p.swing = Math.max(0, p.swing - dt);
    p.hurtT = Math.max(0, p.hurtT - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.lavaT = Math.max(0, (p.lavaT || 0) - dt);
    p.bufferT = Math.max(0, (p.bufferT || 0) - dt);
    p.dashBufferT = Math.max(0, (p.dashBufferT || 0) - dt);
    /* buffered inputs fire the moment the cooldown clears */
    if (G.phase === "play" && p.bufferT > 0 && p.attackCd <= 0) {
      const heavy = p.bufferHeavy;
      p.bufferT = 0; p.bufferHeavy = false;
      if (heavy) tryHeavy(); else weaponAttack(game);
    }
    if (G.phase === "play" && p.dashBufferT > 0 && p.dashCd <= 0) {
      p.dashBufferT = 0;
      tryDash();
    }
    /* big-map camera: follow only while the arena is live */
    if (G.phase === "play") updateCamera(dt);
  }
  G.slowT = Math.max(0, G.slowT - dt);
  G.chainCd = Math.max(0, (G.chainCd || 0) - dt);
  if (game.chainFx) { game.chainFx.t -= dt; if (game.chainFx.t <= 0) game.chainFx = null; }
  /* shop consumables + cursed drawbacks tick in real time */
  G.tempAtkT = Math.max(0, (G.tempAtkT || 0) - dt);
  G.tempSpdT = Math.max(0, (G.tempSpdT || 0) - dt);
  G.attackLockT = Math.max(0, (G.attackLockT || 0) - dt);
  G.voidBuffT = Math.max(0, (G.voidBuffT || 0) - dt);
  if (G.voidStreakT > 0) { G.voidStreakT -= dt; if (G.voidStreakT <= 0) G.voidStreak = 0; }
  /* idea 14: stamina regen */
  if (G.stamina < STAMINA.max) G.stamina = Math.min(STAMINA.max, G.stamina + STAMINA.regen * dt);
  /* idea 15: charging heavy — hold the attack button, release to slam */
  if (G.charging && G.phase === "play" && game.player) {
    G.chargeT = Math.min(2, G.chargeT + dt);
    if (G.chargeT > 0.6 && G.chargeT - dt <= 0.6) flash("HEAVY READY — RELEASE!", "#ffd166");
  }
  /* idea 18: regenerating shield */
  G.shieldRegenT = Math.max(0, G.shieldRegenT - dt);
  if (G.shieldMax > 0 && G.shieldRegenT <= 0 && G.shield < G.shieldMax) {
    G.shield = Math.min(G.shieldMax, G.shield + 6 * dt);
  }
  for (const f of game.effects) { f.t -= dt; if (f.vx !== undefined) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 300 * dt; } }
  game.effects = game.effects.filter(f => f.t > 0);

  if (G.phase !== "play") return;

  /* idea 73: tutorial room runs its own flow */
  if (G.level === 0) { updateTutorial(); }

  /* idea 31: slow-mo cinematic scales down combat dt */
  let slowFactor = 1;
  if (G.slowmoT > 0) { G.slowmoT -= dt; slowFactor = 0.3; }
  const combatDt = (G.hitStop > 0 ? 0 : dt) * slowFactor;

  /* base chain — hook, pull, exile */
  updateChainPull(combatDt);

  /* idea 34: ground AOE zones tick down then explode */
  for (const z of [...G.aoeZones]) {
    z.t -= combatDt;
    if (z.t <= 0) {
      explode(z.x, z.y, z.r, z.dmg);
      game.G.aoeZones.splice(game.G.aoeZones.indexOf(z), 1);
    }
  }

  /* chapter two: floor hazards — pools pulse burn, webs drag you slow */
  for (let i = game.hazardZones.length - 1; i >= 0; i--) {
    const z = game.hazardZones[i];
    z.t -= combatDt;
    const pl = game.player;
    if (pl && dist(z, pl) < z.r + pl.r * 0.5) {
      if (z.web) G.slowT = Math.max(G.slowT, 0.5);
      if (z.dps > 0) {
        z.tickT = (z.tickT || 0) - combatDt;
        if (z.tickT <= 0) { z.tickT = 0.55; damagePlayer(Math.max(1, Math.round(z.dps * 0.55)), z.x, z.y); }
      }
    }
    if (z.t <= 0) game.hazardZones.splice(i, 1);
  }

  /* movement: dash overrides input; chill slows */
  const p = game.player;
  const px0 = p.x, py0 = p.y;   /* chapter two: velocity sample for predictive foes */
  let dx = 0, dy = 0;
  const km = KM();
  if (keys[km.up] || keys["arrowup"]) dy -= 1;
  if (keys[km.down] || keys["arrowdown"]) dy += 1;
  if (keys[km.left] || keys["arrowleft"]) dx -= 1;
  if (keys[km.right] || keys["arrowright"]) dx += 1;
  /* idea 69: gamepad axes — throttled poll, getGamepads() allocates each call */
  gpPollT -= dt;
  if (gpPollT <= 0 || !lastGp) {
    gpPollT = 0.2;
    lastGp = navigator.getGamepads ? navigator.getGamepads().find(g => g && g.connected) || null : null;
  }
  const gp = lastGp;
  if (gp) {
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    if (Math.abs(ax) > 0.2) dx = Math.round(ax * 2) / 2;
    if (Math.abs(ay) > 0.2) dy = Math.round(ay * 2) / 2;
  }
  /* idea 70: touch joystick */
  if (joy.active) { dx = joy.dx; dy = joy.dy; }
  /* idea 74: low-HP vignette + heartbeat */
  const lowHp = G.hp / G.maxHp < 0.3;
  const vig = $("vignette");
  if (vig) {
    vig.classList.toggle("show", lowHp && G.phase === "play");
    if (lowHp && Math.random() < dt / 2.5) SFX.heartbeat();
  }
  if (dx || dy) {
    const len = Math.hypot(dx, dy);
    p.dir = Math.atan2(dy / len, dx / len);
  }
  /* idea 9: drop-in animation — fall from above, land with dust */
  if (p.dropT > 0) {
    p.dropT -= dt;
    const landY = p.dropLandY !== undefined ? p.dropLandY : worldH() / 2;
    p.y = clamp(p.dropY + (landY - p.dropY) * (1 - p.dropT / 0.9), CFG.MARGIN, worldH() - CFG.MARGIN);
    if (p.dropT <= 0) {
      for (let i = 0; i < 8; i++) {
        game.effects.push({ type: "spark", x: p.x, y: p.y + p.r, vx: (Math.random() - 0.5) * 160, vy: -rand(20, 90), t: 0.35, color: "#c9b458" });
      }
      game.shake = Math.max(game.shake, 0.08);
    }
    syncDashHud(); syncChainHud();
    return;
  }
  /* movement feel: accelerate into a direction, glide out of it.
     Dash overrides input and drops back to run speed when it ends. */
  const maxSp = CFG.PLAYER.speed * (G.spdMult || 1) * (G.tempSpdT > 0 ? 1.3 : 1) * (G.slowT > 0 ? 0.55 : 1);
  if (p.dashT > 0) {
    p.dashT -= combatDt;
    const sp = CFG.PLAYER.speed * CFG.DASH_SPEED;
    p.mvx = Math.cos(p.dashAng) * sp;
    p.mvy = Math.sin(p.dashAng) * sp;
    if (p.dashT <= 0) {
      /* dash ends: keep the direction, shed the burst speed */
      const spd = Math.hypot(p.mvx, p.mvy) || 1;
      const k = Math.min(1, maxSp / spd);
      p.mvx *= k; p.mvy *= k;
    }
  } else if (dx || dy) {
    const len = Math.hypot(dx, dy);
    const tx = (dx / len) * maxSp, ty = (dy / len) * maxSp;
    /* turning around is snappier than starting from rest */
    const reversing = tx * p.mvx + ty * p.mvy < 0;
    const step = (maxSp / (reversing ? 0.055 : 0.09)) * combatDt;
    const dvx = tx - p.mvx, dvy = ty - p.mvy;
    const dv = Math.hypot(dvx, dvy);
    if (dv > 0) {
      const k = dv <= step ? 1 : step / dv;
      p.mvx += dvx * k;
      p.mvy += dvy * k;
    }
  } else {
    /* release: coast to a stop in ~50 ms */
    const spd = Math.hypot(p.mvx, p.mvy);
    if (spd > 0) {
      const k = Math.max(0, 1 - ((maxSp / 0.05) * combatDt) / spd);
      p.mvx *= k; p.mvy *= k;
      if (spd < 4) { p.mvx = 0; p.mvy = 0; }
    }
  }
  {
    const nx = p.x + p.mvx * combatDt;
    const ny = p.y + p.mvy * combatDt;
    const cx = clamp(nx, CFG.MARGIN, worldW() - CFG.MARGIN);
    const cy = clamp(ny, CFG.MARGIN, worldH() - CFG.MARGIN);
    if (cx !== nx) p.mvx = 0;
    if (cy !== ny) p.mvy = 0;
    p.x = cx; p.y = cy;
  }
  /* footstep dust while running — throttled, so it costs nothing */
  p.dustT = Math.max(0, (p.dustT || 0) - combatDt);
  {
    const spd = Math.hypot(p.mvx, p.mvy);
    if (spd > maxSp * 0.55 && p.dustT <= 0) {
      p.dustT = 0.16;
      game.effects.push({
        type: "spark",
        x: p.x - p.mvx * 0.015,
        y: p.y + p.r * 0.65,
        vx: -p.mvx * 0.10 + (Math.random() - 0.5) * 14,
        vy: -8 - Math.random() * 12,
        t: 0.3,
        color: "#6b6478",
      });
    }
  }

  /* idea 69: gamepad buttons (A=attack, B=dash, X=potion, LB=pause) */
  if (gp) {
    if (gp.buttons[0] && gp.buttons[0].pressed && !game._gpA && p.attackCd <= 0) weaponAttack(game);
    if (gp.buttons[5] && gp.buttons[5].pressed && !game._gpRb && p.attackCd <= 0) secondaryAttack(game);
    if (gp.buttons[1] && gp.buttons[1].pressed && !game._gpB) tryDash();
    if (gp.buttons[2] && gp.buttons[2].pressed && !game._gpX) drinkPotion();
    if ((gp.buttons[4] && gp.buttons[4].pressed && !game._gpLb)) togglePause();
    game._gpA = gp.buttons[0] && gp.buttons[0].pressed;
    game._gpRb = gp.buttons[5] && gp.buttons[5].pressed;
    game._gpB = gp.buttons[1] && gp.buttons[1].pressed;
    game._gpX = gp.buttons[2] && gp.buttons[2].pressed;
    game._gpLb = gp.buttons[4] && gp.buttons[4].pressed;
  }

  /* attack fires on release (quick tap or charged heavy) — nothing here */

  /* idea 39: circle-vs-rect obstacle collision for the player */
  for (const o of game.obstacles || []) {
    if (circleRect(p.x, p.y, p.r, o)) {
      const nx = Math.max(o.x, Math.min(p.x, o.x + o.w));
      const ny = Math.max(o.y, Math.min(p.y, o.y + o.h));
      const dxp = p.x - nx, dyp = p.y - ny;
      const d = Math.hypot(dxp, dyp) || 1;
      p.x = nx + dxp / d * (p.r + 1);
      p.y = ny + dyp / d * (p.r + 1);
    }
  }

  /* chapter two: real velocity — hunters and the Storm Hunter aim where you're GOING */
  p.vx = combatDt > 0.0001 ? (p.x - px0) / combatDt : 0;
  p.vy = combatDt > 0.0001 ? (p.y - py0) / combatDt : 0;

  /* idea 41: hazard tiles — ice/lava/void */
  for (const h of game.hazards || []) {
    if (p.x > h.x && p.x < h.x + h.w && p.y > h.y && p.y < h.y + h.h) {
      if (h.type === "ice") { const s = 0.55; p.x += dx * -s * combatDt; p.y += dy * -s * combatDt; }
      else if (h.type === "lava") {
        G.slowT = Math.max(G.slowT, 0.8);
        if ((p.lavaT || 0) <= 0) { p.lavaT = 0.35; damagePlayer(4, p.x, p.y); }
        if (Math.random() < 0.05) flash("LAVA!", "#ff5a2a");
      }
      else if (h.type === "void") { G.slowT = Math.max(G.slowT, 1.4); }
    }
  }

  /* idea 46: spike traps cycle active/inactive */
  for (const t of game.traps || []) {
    t.t += combatDt;
    t.active = Math.sin(t.t * (Math.PI * 2) / t.cycle) > 0.15;
    if (t.active && dist(p, t) < p.r + t.r) damagePlayer(rand(6, 9), t.x, t.y);
  }

  /* idea 40: destructible crates */
  for (let i = game.crates ? game.crates.length - 1 : -1; i >= 0; i--) {
    const c = game.crates[i];
    if (c.hp <= 0) {
      dropLoot(c.x, c.y, false);
      /* replayability: rarely, the crate itself bolts with the treasure */
      if (!game.gildedMimicSpawned && Math.random() < 0.02) {
        game.gildedMimicSpawned = true;
        const m = new Enemy(Object.assign({}, GILDED_MIMIC), c.x, c.y);
        game.enemies.push(m);
        seeEnemy(m.kind);
        flash("✦ The treasure has LEGS!", "#ffd166");
      }
      game.effects.push({ type: "boom", x: c.x, y: c.y, t: 0.3 });
      game.crates.splice(i, 1);
    }
  }

  /* enemies */
  for (const e of game.enemies) e.update(combatDt, game);
  /* idea 39: keep enemies out of obstacles */
  for (const e of game.enemies) {
    for (const o of game.obstacles || []) {
      if (circleRect(e.x, e.y, e.r, o)) {
        const nx = Math.max(o.x, Math.min(e.x, o.x + o.w));
        const ny = Math.max(o.y, Math.min(e.y, o.y + o.h));
        const dxe = e.x - nx, dye = e.y - ny;
        const d = Math.hypot(dxe, dye) || 1;
        e.x = nx + dxe / d * (e.r + 1);
        e.y = ny + dye / d * (e.r + 1);
      }
    }
  }

  /* keep foes from stacking into one blob */
  for (let i = 0; i < game.enemies.length; i++) {
    for (let j = i + 1; j < game.enemies.length; j++) {
      const a = game.enemies[i], b = game.enemies[j];
      const d = dist(a, b), min = a.r + b.r;
      if (d > 0 && d < min) {
        const push = (min - d) / 2 / d;
        const ox = (a.x - b.x) * push, oy = (a.y - b.y) * push;
        a.x += ox; a.y += oy;
        b.x -= ox; b.y -= oy;
      }
    }
  }
  for (const e of game.enemies) e.clamp();

  /* projectiles */
  game.projectiles = game.projectiles.filter(pr => !pr.update(combatDt, game));

  /* waves */
  game.waves = game.waves.filter(w => !w.update(combatDt, game));

  /* idea 53: deployables — turrets fire, traps hold foes */
  game.deployables = game.deployables || [];
  for (let i = game.deployables.length - 1; i >= 0; i--) {
    const d = game.deployables[i];
    if (d.kind === "turret") {
      d.ttl -= combatDt;
      let target = null, best = 1e9;
      for (const e of game.enemies) {
        const dd = dist(d, e);
        if (dd < 260 && dd < best) { best = dd; target = e; }
      }
      if (target) {
        d.rate = (d.rate === undefined ? 0 : d.rate) - combatDt;
        if (d.rate <= 0) {
          d.rate = 0.35;
          const ang = Math.atan2(target.y - d.y, target.x - d.x);
          game.projectiles.push(new Projectile("player", d.x, d.y, Math.cos(ang) * 380, Math.sin(ang) * 380, 4, 5, "#8fd4ff"));
        }
      }
      if (d.ttl <= 0) game.deployables.splice(i, 1);
    } else if (d.kind === "trap" && !d.hitOnce) {
      for (const e of game.enemies) {
        if (dist(d, e) < e.r + 14) {
          e.hp -= d.dmg;
          e.hurtT = 0.2;
          e.knock = 0;
          d.hitOnce = true;
          game.effects.push({ type: "hit", x: e.x, y: e.y - 10, t: 0.3, txt: d.dmg, color: "#e8d17a" });
          if (e.hp <= 0) killEnemy(e);
          flash("TRAP!", "#e8d17a");
          break;
        }
      }
    }
  }

  /* idea 49: staff burning ground */
  game.burnZones = game.burnZones || [];
  for (let i = game.burnZones.length - 1; i >= 0; i--) {
    const z = game.burnZones[i];
    z.t -= combatDt;
    for (const e of [...game.enemies]) {
      if (dist({ x: z.x, y: z.y }, e) < z.r + e.r) {
        e.hp -= 2 * combatDt;
        e.hurtT = 0.1;
        if (e.hp <= 0) killEnemy(e);
      }
    }
    game.effects.push({ type: "spark", x: z.x + (Math.random() - 0.5) * z.r * 2, y: z.y + (Math.random() - 0.5) * z.r * 2, vx: 0, vy: -rand(20, 60), t: 0.3, color: "#ff8b3d" });
    if (z.t <= 0) game.burnZones.splice(i, 1);
  }

  /* gravity orb: collapsed wells drag foes to the centre and grind them */
  game.gravityWells = game.gravityWells || [];
  for (let i = game.gravityWells.length - 1; i >= 0; i--) {
    const w = game.gravityWells[i];
    w.t -= combatDt;
    for (const e of [...game.enemies]) {
      if (e.isNPC || e.dead) continue;
      const d = dist(w, e);
      if (d < w.r + e.r && d > 3) {
        const ang = Math.atan2(w.y - e.y, w.x - e.x);
        const pull = (170 * (1 - d / (w.r + e.r)) + 55) * (e.isBoss ? 0.3 : 1);   // bosses barely budge
        const step = Math.min(pull * combatDt, d - 3);   // converge onto the centre, never slingshot through it
        e.x += Math.cos(ang) * step;
        e.y += Math.sin(ang) * step;
        e.hp -= w.dps * combatDt;
        e.hurtT = Math.max(e.hurtT || 0, 0.06);
        if (e.hp <= 0) {
          /* hidden synergy WELLS DRINK: kills inside wells feed the wielder */
          if ((G.syn || []).includes("welldrink") && G.hp < G.maxHp) {
            G.hp = Math.min(G.maxHp, G.hp + 3);
            game.effects.push({ type: "heal", x: game.player.x, y: game.player.y - 16, t: 0.4, txt: "+3", color: "#ff6b6b" });
          }
          killEnemy(e);
        }
      }
    }
    if (Math.random() < 0.5) {
      const a = Math.random() * Math.PI * 2, rr = w.r * (0.4 + Math.random() * 0.6);
      game.effects.push({ type: "spark", x: w.x + Math.cos(a) * rr, y: w.y + Math.sin(a) * rr, vx: -Math.cos(a) * 90, vy: -Math.sin(a) * 90, t: 0.2, color: "#a88cff" });
    }
    if (w.t <= 0) game.gravityWells.splice(i, 1);
  }

  /* idea 49: sword parry window — negate contact damage */
  game.parryT = Math.max(0, (game.parryT || 0) - combatDt);

  /* pickups */
  for (const l of game.G.loot) l.t += dt;
  for (let i = game.G.loot.length - 1; i >= 0; i--) {
    if (dist(game.G.loot[i], p) < 26) { pickup(game.G.loot[i]); game.G.loot.splice(i, 1); }
  }

  /* replayability: secret wall cracks open on touch, trial stones offer their bargain */
  for (const s of game.secrets || []) {
    if (!s.found && dist(s, p) < 30) openSecret(s);
  }
  if (game.trialStone && !game.trialStone.used && !G.trial && dist(game.trialStone, p) < 30) offerTrial();

  /* active trials tick with the fight */
  trialTick(combatDt);

  /* door — level clear. Level 2 offers a path choice; every level offers an OPTIONAL shop.
     No screen-blocking reward popup: the player opts in or presses on.
     idea 19: phase guard — dying on the same frame must never trigger the clear screen. */
  const d = game.G.door;
  if (G.phase === "play" && d && d.open && G.level !== 0 && dist(p, d) < 34) {
    if (G.level === 2 && !G.branchChosen) {
      G.branchChosen = true;
      d.open = false;
      G.phase = "branch";
      showOverlay("🌳 THE PATH DIVIDES", "Two ways forward:", null, null, [
        { label: "⚔️ COMBAT PATH — +LOOT, harder", fn: () => { G.branchBonus = "combat"; nextLevel(); } },
        { label: "🛒 SHOP PATH — merchant ahead", fn: () => { G.branchBonus = "shop"; nextLevel(); openShop(); } },
      ]);
    } else {
      G.phase = "clear";
      showOverlay("⚑ LEVEL CLEAR", "The door is open.", null, null, [
        { label: "➡️ NEXT LEVEL", fn: nextLevel, primary: true },
        { label: "🛒 VISIT SHOP", fn: () => { G.phase = "play"; openShop(); } },
      ]);
    }
    return;
  }

  /* idea 47: shrine — pay HP for buff / gamble gold */
  const sh = game.shrine;
  if (sh && !sh.used && dist(p, sh) < 40 && keys["e"]) {
    sh.used = true;
    if (G.gold >= 50 && Math.random() < 0.5) {
      G.gold -= 50; G.atk += 2; flash("SHRINE: +2 ATK", "#ffd166");
    } else if (G.gold >= 50) {
      G.gold -= 50; flash("SHRINE: -50G", "#ff8b3d");
    } else {
      G.hp = Math.max(1, G.hp - 15); if (canIncreaseMaxHp()) { G.maxHp += 10; flash("SHRINE: -15 HP → +10 MAX", "#6bff9a"); } else { flash("Max HP locked on EXTREME", "#9a90b8"); }
    }
    game.effects.push({ type: "boom", x: sh.x, y: sh.y, t: 0.5 });
    renderHUD();
  }

  syncDashHud(); syncChainHud();
  updateBossBar();
  updateObjHint();
}

/* idea 15: live objective chip — foes left / boss name, cached to avoid DOM churn */
let objCache = "";
function updateObjHint() {
  const el = $("objHint");
  if (!el) return;
  let txt = "";
  if (G.phase === "play" && G.level > 0) {
    const boss = game.enemies.find(e => e.isBoss && !e.dead);
    if (boss) txt = `👑 ${boss.name}`;
    else if (game.G.bossSpawned) txt = "👑 BOSS INCOMING";
    else if (game.G.minionsLeft > 0) txt = `☠ FOES LEFT: ${game.G.minionsLeft}`;
  }
  if (txt !== objCache) { objCache = txt; el.textContent = txt; el.classList.toggle("show", !!txt); }
}

/* idea 33: boss HP bar pinned to top of HUD */
let bossBarNameCache = "";                                    // perf: skip redundant DOM writes
function updateBossBar() {
  const bar = $("bossBar");
  if (!bar) return;
  const boss = game.enemies.find(e => e.isBoss && !e.dead);
  const fill = $("bossBarFill");
  if (!boss) { bar.classList.remove("show"); return; }
  bar.classList.add("show");
  if (boss.name !== bossBarNameCache) { bossBarNameCache = boss.name; $("bossBarName").textContent = boss.name; }
  fill.style.width = Math.max(0, boss.hp / boss.maxHp * 100) + "%";
}

/* ---------- flow ---------- */
function die() {
  /* PHOENIX GEM: rise once per run — the artifact finally keeps its promise */
  if (G.revives > 0) {
    G.revives--;
    G.hp = G.maxHp;
    G.invulnT = 2.5;
    G.shield = G.shieldMax;
    flash("🔮 PHOENIX GEM — you rise again!", "#ff8b3d");
    SFX.levelup && SFX.levelup();
    game.shake = Math.max(game.shake, 0.3);
    game.effects.push({ type: "ring", x: game.player.x, y: game.player.y, r: 60, t: 0.8, color: "#ff8b3d" });
    renderHUD();
    return;
  }
  G.phase = "dead";
  STATS.deaths++;
  recordDeath();      /* idea 99: opt-in telemetry */
  saveStats();
  /* idea 19: earn ember essence on death, spend at the shrine */
  G.meta.essence += Math.max(1, Math.floor(G.kills / 3));
  saveGame();
  showOverlay("☠️ YOU FELL", `You felled <b>${G.kills}</b> foes. The embers fade... but the story can be relived.<br>Earned <b style="color:#c084fc">${G.meta.essence} ember essence</b>.`, null, null, [
    { label: "🔄 TRY AGAIN", fn: restartRun, primary: true },   // continuing the run comes FIRST — never below a meta menu
    { label: "🕯️ VISIT THE EMBER SHRINE", fn: openShrine },
    { label: "🏠 MAIN MENU", fn: resetGame },
  ]);
}

/* idea 19: shrine — spend ember essence on permanent meta-upgrades */
function openShrine() {
  const lvls = G.meta.lvls;
  const buttons = META_UPGRADES.map(u => {
    const cur = lvls[u.key] || 0;
    const cost = Math.round(u.cost * (1 + cur * 0.6));
    const disabled = cur >= u.max || G.meta.essence < cost;
    return { label: `🕯️ ${u.name} — ${u.desc} (Lv${cur}/${u.max})`, disabled,
      note: disabled ? (cur >= u.max ? "MAXED" : `${cost} essence needed`) : `${cost} essence`,
      fn: () => { G.meta.essence -= cost; lvls[u.key] = cur + 1; flash(`${u.name} Lv${cur + 1}!`, "#c084fc"); saveGame(); openShrine(); } };
  });
  buttons.push({ label: "↩️ CLOSE SHRINE", fn: () => { G.phase = "menu"; resetGame(); } });
  G.phase = "shop";
  showOverlay("🕯️ THE EMBER SHRINE", `Permanent blessings for every future run.<br><b style="color:#c084fc">Essence: ${G.meta.essence}</b>`, null, null, buttons);
}

/* ---------- save / load (idea 57) ---------- */
const SAVE_KEY = "blobknight.save";
function saveGame() {
  try {
    const save = {
      name: G.name, className: G.className, meta: G.meta,
      level: G.level, hp: G.hp, maxHp: G.maxHp, atk: G.atk, def: G.def,
      gold: G.gold, potions: G.potions, sword: G.sword, armor: G.armor,
      crit: G.crit, perks: G.perks, artifact: G.artifact, wLevels: G.wLevels,
      weapons: game.weapons, weapon: game.weapon, secondary: game.secondary,
      bombs: G.bombs, turrets: G.turrets, traps: G.traps,
      /* cursed items + shop upgrades */
      atkMult: G.atkMult || 1, critDmg: G.critDmg || 0, spdMult: G.spdMult || 1,
      enemyDmgMult: G.enemyDmgMult || 1, dmgTakenMult: G.dmgTakenMult || 1,
      goldMult: G.goldMult || 1, asMult: G.asMult || 1, knockMult: G.knockMult || 1,
      glassEdge: !!G.glassEdge, cursedOwned: G.cursedOwned || [],
      lifestones: G.lifestones || 0, thornMail: !!G.thornMail,
      lifesteal: G.lifesteal || 0, thorns: G.thorns || 0,
      shield: G.shield || 0, shieldMax: G.shieldMax || 0,
      /* replayability: seed, chosen modifiers, synergies, vouchers */
      runSeed: G.runSeed || 1, modifiers: G.modifiers || [],
      syn: G.syn || [], weaponVoucher: G.weaponVoucher || 0,
      foeSpeedMult: G.foeSpeedMult || 1, pyreHeart: !!G.pyreHeart,
    };
    /* idea 96: cloud save when Steam is present, else localStorage */
    if (!STEAM.save(JSON.stringify(save))) localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch (e) { /* storage unavailable — degrade silently */ }
}
function loadGame() {
  try {
    let raw = typeof STEAM !== "undefined" && STEAM.available ? STEAM.load() : null;
    if (!raw) raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const s = JSON.parse(raw);
    Object.assign(G, s);
    game.weapons = s.weapons || ["sword"];
    game.weapon = s.weapon || "sword";
    game.secondary = s.secondary || null;
    return true;
  } catch (e) { return false; }
}
function continueRun() {
  if (!loadGame()) { flash("No saved run found", "#9a90b8"); resetGame(); return; }
  SFX.unlock();
  hideOverlay();
  setTouchUI(true);
  G.keepSeed = true;   // a continued run replays its own world
  shopStock = null; stockSalt = 0;
  setupLevel(G.level);
  G.phase = "play";
  renderHUD();
}

/* idea 65: credits */
function showCredits() {
  showOverlay("ℹ️ CREDITS", `<b>${CFG.TITLE}</b> — a ${MAX_LEVEL}-depth action RPG (v${CFG.VERSION})<br>Made with vanilla JavaScript + Canvas.<br>Code, design, and synth SFX by you.<br>Music: procedural synth loops.<br><br>Thanks for playing!`, "⬅ BACK", resetGame);
}

/* dedicated help / info panel — long-form text lives here, off the HUD */
function showHelp() {
  const back = G.phase === "paused" ? openPauseMenu : resetGame;
  showOverlay("❓ HELP", `
    <b>KEYBOARD</b><br>
    Move <span class="kbd">WASD</span> / arrows · Melee <span class="kbd">SPACE</span> (hold = heavy) · Cycle melee <span class="kbd">C</span> · Ranged <span class="kbd">R</span>/right-click · Dash <span class="kbd">SHIFT</span> · Potion <span class="kbd">E</span> · Bomb <span class="kbd">F</span> · Turret <span class="kbd">G</span> · Trap <span class="kbd">T</span> · Cycle ranged <span class="kbd">Q</span>/<span class="kbd">1-4</span> · Pause <span class="kbd">P</span> · Sound <span class="kbd">M</span><br><br>
    <b>TOUCH</b><br>
    Drag the joystick to move. Buttons: melee, ranged, bomb, dash, potion, cycle, pause.<br><br>
    <b>TIPS</b><br>
    • Hold SPACE to charge a HEAVY SLAM.<br>
    • A well-timed sword swing PARRYS contact damage.<br>
    • Melee weapons swing on <span class="kbd">SPACE</span>; ranged weapons fire on <span class="kbd">R</span> — the merchant's stock changes every run.<br>
    • Cursed items are powerful but always take something back. Read the red text.<br>
    • Some weapon PAIRS wake a synergy — check ✦ SYNERGIES in the pause menu.<br>
    • Cracks in the wall hide vaults, ambushes, and stranger things. Bombs open them too.<br>
    • Trial stones offer risk for reward: clear one, earn a weapon voucher.<br>
    • MODIFIERS at the menu stack risk onto a run — two at most.<br>
    • Certain lands fear fire, ice, or lightning — pick weapons to match.<br>
    • Smash crates: they hide gold, loot, and lore scrolls.<br><br>
    <b>THE ${MAX_LEVEL} DEPTHS</b><br>
    Slay every foe to open the door, then spend gold at the merchant. Clear all ${MAX_LEVEL} depths.`,
    "⬅ BACK", back);
}

/* idea 73: tutorial room 0 with floating prompts */
const TUTORIAL_STEPS = [
  "MOVE — walk to the dummies",
  "KILL BOTH DUMMIES",
];
function runTutorial() {
  hideOverlay();
  setTouchUI(true);
  G.phase = "play";
  G.level = 0;
  game.player = new Player(CFG.MARGIN + 60, worldH() / 2);
  game.player.dropT = 0;
  snapCamera();
  game.enemies = [];
  game.projectiles = []; game.waves = []; game.effects = []; game.arcs = [];
  game.G.loot = [];
  game.G.bossSpawned = true;   // no boss spawn for dummies
  game.G.minionsLeft = 2;
  const dummy = Object.assign({}, ENEMY_TYPES.brute, { name: "TRAINING DUMMY", hp: 14, maxHp: 14, speed: 0, dmg: [1, 1] });
  const d1 = new Enemy(Object.assign({}, dummy), worldW() / 2 - 40, worldH() / 2);
  const d2 = new Enemy(Object.assign({}, dummy), worldW() / 2 + 50, worldH() / 2 + 20);
  game.enemies.push(d1, d2);
  game.tutStep = 0;
  updateTutHint();
}
function updateTutHint() {
  const el = $("tutHint");
  if (!el) return;
  el.textContent = TUTORIAL_STEPS[Math.min(game.tutStep, TUTORIAL_STEPS.length - 1)];
  el.classList.add("show");
}
function updateTutorial() {
  const p = game.player;
  if (!p) return;
  if (game.tutStep === 0 && game.player.dashT <= 0 && (keys[KM().right] || keys["arrowright"] || keys["d"] || joy.dx !== 0)) game.tutStep = 1;
  /* end as soon as both dummies are slain */
  if (game.tutStep === 1 && game.G.minionsLeft <= 0 && G.kills >= 2) {
    G.level = 1;
    beginGame();
    return;
  }
  updateTutHint();
}

function winGame() {
  G.phase = "won";
  STATS.wins++;
  if (G.bossRush) STATS.unlocked["bossrush"] = true;
  saveStats();
  checkAchievements();
  // God Run perk unlock — Normal wins unlock in order 3 → 4 → 1 → 2, only for God Run
  if (G.difficulty === "normal") {
    const next = nextGodPerk();
    if (next) {
      GOD_PERKS.unlocked.push(next);
      saveGodPerks();
      const perk = GODRUN_PERKS[next];
      flash(`🏆 GOD RUN PERK UNLOCKED: ${perk.icon} ${perk.name}!`, "#ffd166");
      SFX.levelup();
    }
  }
  /* idea 86: ending epilogue varies by performance */
  const grade = G.grade || "C";
  const tier =
    grade === "S" ? ["the Sovereign falls with barely a scratch. Chroniclers will call it a legend.",
                    "The Emberfell spark kindles anew — the world remembers you as its brightest fire."]
    : grade === "A" ? ["the throne shatters, though the fight left its mark. Bards argue over the details.",
                       "The realms rebuild, warmed by a stubborn little flame."]
    : grade === "B" ? ["the Sovereign is cast down — a hard-won victory, stitched and scarred.",
                       "The realms rebuild slowly, but they rebuild."]
    : ["the Sovereign falls, and you limp from the throne with more ash than pride.",
       "Even dim embers can win the day. The realms hold on."];
  if (G.ngPlus) {
    showOverlay("🏆 BLOB KNIGHT COMPLETE — NEW GAME +",
      `Grade <b>${grade}</b> · ${G.kills} foes felled.<br>${tier[0]}<br>${tier[1]}<br><br>🜂 A <b>SECRET DOOR</b> creaks open beyond the throne…`, null, null, [
        { label: "🜂 ENTER THE VOID THRONE", fn: startVoidThrone, primary: true },
        { label: "🏠 MAIN MENU", fn: resetGame },
      ]);
  } else {
    showOverlay("🏆 BLOB KNIGHT COMPLETE",
      `Grade <b>${grade}</b> · ${G.kills} foes felled.<br>${tier[0]}<br>${tier[1]}`, null, null, [
        { label: "🏆 PLAY AGAIN", fn: resetGame, primary: true },
        { label: "🏠 MAIN MENU", fn: resetGame },
      ]);
  }
}

/* idea 88: post-credits secret 7th level — unlocked after a New Game+ victory */
function startVoidThrone() {
  STATS.unlocked["voidthrone"] = true;
  saveStats();
  G.ngPlus = true;
  G.victories = (G.victories || 0) + 1;
  setupLevel(11);
  G.phase = "play";
  hideOverlay();
  flash("🜂 VOID THRONE — the true ending awaits", "#c2553d");
}

/* ============================================================
   SHOP — six clean categories, one readable card per item:
   POTION | HEALTH | ARMOUR | RANGED WEAPON | WEAPON | CURSED ITEM
   ============================================================ */
const SHOP_TABS = [
  { id: "potion", label: "🧪 POTION" },
  { id: "health", label: "❤️ HEALTH" },
  { id: "armour", label: "🛡️ ARMOUR" },
  { id: "ranged", label: "🏹 RANGED WEAPON" },
  { id: "weapon", label: "⚔️ WEAPON" },
  { id: "cursed", label: "☠️ CURSED ITEM" },
];
let shopTab = "potion";
let shopStock = null;   // rolled per run/visit — the merchant travels light

/* Stock roll: seeded by run + depth, so daily runs stock identically.
   Guarantees: a healing option, a ranged weapon, and the sword card
   are ALWAYS present; everything else rotates. */
function ensureShopStock() {
  const key = `${G.runSeed || 1}:${G.level}:${G.ngPlus ? 1 : 0}:${stockSalt}`;
  if (shopStock && shopStock.key === key) return shopStock;
  const rng = runRng(5, G.level * 31 + (G.ngPlus ? 7 : 0) + stockSalt * 613);
  const R = SHOP_STOCK_RULES;
  const lv = G.level + 1;   // shop sits between levels
  const availW = t => Object.keys(WEAPONS).filter(w => WEAPONS[w].type === t && !WEAPONS[w].secret && (WEAPONS[w].unlock || 1) <= lv);
  const notOwned = arr => arr.filter(w => !game.weapons.includes(w));
  const pickN = (pool, n) => rngShuffle(rng, pool).slice(0, Math.min(n, pool.length));

  const potion = ["potion"].concat(pickN(R.potionPool, R.potionPicks));
  const health = ["heal"].concat(pickN(R.healthPool, R.healthPicks));
  const armour = pickN(R.armourPool, R.armourPicks);
  const ranged = pickN(notOwned(availW("ranged")), Math.max(1, Math.min(R.rangedPicks, notOwned(availW("ranged")).length)));
  const weapon = pickN(notOwned(availW("melee")), R.weaponPicks);
  const cursedPool = CURSED_ITEMS.filter(c => (!c.ngPlusOnly || G.ngPlus) && !(G.cursedOwned || []).includes(c.id));
  const cursed = pickN(cursedPool.map(c => c.id), R.cursedPicks);

  shopStock = { key, potion, health, armour, ranged, weapon, cursed, sale: null };

  /* one flashing SALE per visit — never on the always-stocked basics */
  const salePool = [["potion", ...potion.slice(1)], ["health", ...health.slice(1)], ["armour", ...armour],
    ["ranged", ...ranged], ["weapon", ...weapon], ["cursed", ...cursed]].flatMap(([tab, ...keys]) => keys.map(k2 => ({ tab, key: k2 })));
  if (salePool.length) shopStock.sale = rngPick(rng, salePool);
  return shopStock;
}
/* final shelf price: stock sale beats the reroll discount */
function stockPrice(tab, key, base) {
  if (shopStock && shopStock.sale && shopStock.sale.tab === tab && shopStock.sale.key === key)
    return Math.round(base * (1 - SHOP_STOCK_RULES.saleOff));
  return shopPrice(base);
}
const onSale = (tab, key) => !!shopStock && !!shopStock.sale && shopStock.sale.tab === tab && shopStock.sale.key === key;

function openShop() {
  G.phase = "shop";
  checkSetBonus();   // idea 55
  ensureShopStock();
  const o = $("overlay");
  const merchantLine = MERCHANT_LINES[rand(0, MERCHANT_LINES.length - 1)];   // idea 84
  o.classList.remove("main-menu");
  o.innerHTML = `
    <h2>🛒 CAMPFIRE MERCHANT</h2>
    <p>DEPTH ${G.level}/${MAX_LEVEL} · <b class="gold-txt">${G.gold}g</b>${rerolled ? ' · <span style="color:#6bff9a">25% OFF</span>' : ""}${(G.weaponVoucher || 0) > 0 ? ` · <span style="color:#c084fc">⚔ VOUCHER ×${G.weaponVoucher}</span>` : ""}<br><span class="merchant">“${merchantLine}”</span></p>
    <div class="shop-tabs"></div>
    <div class="shop-list"></div>
    <div class="shop-foot"></div>`;
  o.style.display = "flex";
  const tabs = o.querySelector(".shop-tabs");
  for (const t of SHOP_TABS) {
    const b = document.createElement("button");
    b.className = "btn shop-tab" + (shopTab === t.id ? " on" : "");
    b.textContent = t.label;
    b.onclick = () => { shopTab = t.id; openShop(); };
    tabs.appendChild(b);
  }
  const list = o.querySelector(".shop-list");
  for (const it of shopItems(shopTab)) list.appendChild(shopCard(it));
  const foot = o.querySelector(".shop-foot");
  const reroll = document.createElement("button");
  reroll.className = "btn";
  reroll.textContent = "🔀 REROLL — 30g · 25% off";
  reroll.disabled = G.gold < 30;
  reroll.style.opacity = reroll.disabled ? ".4" : "1";
  reroll.onclick = rerollShop;
  const next = document.createElement("button");
  next.className = "btn";
  next.textContent = "➡️ NEXT DOOR";
  next.style.background = "#3a2c5a";
  next.onclick = nextLevel;
  const back = document.createElement("button");
  back.className = "btn";
  back.textContent = "⬅️ BACK";
  back.onclick = resumePlay;
  foot.append(reroll, next, back);
  o.dataset.nav = "1";
  const navBtns = [...o.querySelectorAll("button.btn")].filter(b => !b.disabled);
  if (navBtns[0]) navBtns[0].focus();
}

/* one purchasable object per card: name · category · effect · price · state */
function shopCard(it) {
  const card = document.createElement("div");
  card.className = "shop-item" + (it.state === "locked" ? " locked" : "");
  card.innerHTML = `
    <div class="si-main">
      <div class="si-title"><span class="si-icon">${it.icon}</span><span class="si-name">${it.name}</span><span class="si-cat">${it.cat}</span></div>
      <div class="si-desc">${it.desc}</div>
      ${it.note ? `<div class="si-note">${it.note}</div>` : ""}
    </div>
    <div class="si-side">
      <div class="si-price ${it.price == null ? "owned" : ""}">${it.price != null ? it.price + "g" : "OWNED"}${it.sale ? ' <span class="si-sale">SALE −35%</span>' : ""}</div>
      <button class="btn si-buy">${it.btn}</button>
    </div>`;
  const b = card.querySelector("button");
  b.disabled = !it.fn;
  b.style.opacity = b.disabled ? ".45" : "1";
  b.style.cursor = b.disabled ? "not-allowed" : "pointer";
  if (it.fn) b.onclick = it.fn;
  return card;
}

/* stock for the selected category — only what the merchant carried today */
function shopItems(tab) {
  ensureShopStock();
  const stock = shopStock;
  const items = [];
  const priced = (icon, name, cat, desc, base, key, buyFn, opts = {}) => {
    const price = stockPrice(tab, key, base);
    const sale = onSale(tab, key);
    let btn = "BUY", fn = null, priceShown = price;
    if (opts.forceBtn) { btn = opts.forceBtn; priceShown = null; }
    else if (G.gold >= price) fn = () => buyFn(price);
    else btn = "NOT ENOUGH GOLD";
    items.push({ icon, name, cat, desc, price: priceShown, btn, fn, note: opts.note, sale });
  };

  if (tab === "potion") {
    if (stock.potion.includes("potion")) priced("🧪", "HEALTH POTION", "CONSUMABLE", "Restores 40 HP · drink with <span class='kbd'>E</span>", 40, "potion", buyPotion);
    if (stock.potion.includes("power")) priced("💪", "POWER POTION", "CONSUMABLE", "+40% attack damage for 30s", 50, "power", buyPowerPotion);
    if (stock.potion.includes("swift")) priced("💨", "SWIFT POTION", "CONSUMABLE", "+30% move speed for 30s", 50, "swift", buySwiftPotion);
    if (stock.potion.includes("bombs")) priced("💣", "BOMBS ×3", "CONSUMABLE", "Throw with <span class='kbd'>F</span> · wide blast", 60, "bombs", buyBombs);
    if (stock.potion.includes("turret")) priced("🤖", "TURRET", "CONSUMABLE", "Deploy with <span class='kbd'>G</span> · fires 8s", 140, "turret", buyTurret);
    if (stock.potion.includes("trap")) priced("🪤", "BEAR TRAP", "CONSUMABLE", "Set with <span class='kbd'>T</span> · holds a foe", 90, "trap", buyTrap);
  } else if (tab === "health") {
    if (stock.health.includes("heal")) priced("🍵", "FULL HEAL", "HEALTH", "HP restored to max", 30, "heal", buyHeal, { note: G.hp >= G.maxHp ? "ALREADY AT FULL HP" : null });
    if (stock.health.includes("maxhp")) priced("❤️", "MAX HP +25", "HEALTH", "Raises your health ceiling — this run", 90, "maxhp", buyMaxHp,
      { note: canIncreaseMaxHp() ? null : "LOCKED ON EXTREME — heals 25 instead" });
    if (stock.health.includes("lifestone")) {
      const stones = G.lifestones || 0;
      priced("🔮", "LIFESTONE", "HEALTH", "+3% lifesteal on every kill", 150, "lifestone", buyLifestone,
        { note: stones >= 3 ? "MAXED — 3 STONES" : stones > 0 ? `OWNED ×${stones} · stacks to ×3` : null, forceBtn: stones >= 3 ? "MAXED" : null });
    }
  } else if (tab === "armour") {
    if (stock.armour.includes("def")) priced("🛡️", "DEF +2", "ARMOUR", "Less damage from every blow", 100, "def", buyArmor);
    if (stock.armour.includes("aegis")) priced("🔷", "AEGIS SHARD", "ARMOUR", "+25 shield · regenerates out of combat", 120, "aegis", buyShield,
      { note: G.shieldMax > 0 ? `SHIELD ${Math.round(G.shield)}/${Math.round(G.shieldMax)} · stacks` : null });
    if (stock.armour.includes("thorns")) priced("🌵", "THORN MAIL", "ARMOUR", "Reflect 20% of damage taken", 130, "thorns", buyThorns,
      { note: G.thornMail ? "OWNED" : null, forceBtn: G.thornMail ? "OWNED" : null });
    if (stock.armour.includes("artifact")) items.push({
      icon: "📜", name: "ARTIFACT", cat: "TRINKET", desc: G.artifact ? `Carrying: ${G.artifact}` : "One passive trinket — your pick",
      price: G.artifact ? null : stockPrice(tab, "artifact", 180),
      btn: G.artifact ? "OWNED" : G.gold >= stockPrice(tab, "artifact", 180) ? "BUY" : "NOT ENOUGH GOLD",
      fn: G.artifact || G.gold < stockPrice(tab, "artifact", 180) ? null : buyArtifact,
      sale: onSale(tab, "artifact"),
    });
  } else if (tab === "ranged" || tab === "weapon") {
    const type = tab === "weapon" ? "melee" : "ranged";
    const stocked = tab === "weapon" ? stock.weapon : stock.ranged;
    if (type === "melee") items.push(weaponShopItem("sword"));   // the old reliable never leaves the shelf
    for (const w of stocked) items.push(weaponShopItem(w));
    /* owned-but-stowed weapons stay reachable from the shop for easy equipping */
    for (const w of Object.keys(WEAPONS)) {
      if (WEAPONS[w].type !== type || WEAPONS[w].secret || !game.weapons.includes(w) || stocked.includes(w)) continue;
      if (type === "melee" && w === "sword") continue;
      items.push(weaponShopItem(w));
    }
  } else if (tab === "cursed") {
    for (const id of stock.cursed) {
      const c = CURSED_ITEMS.find(x => x.id === id);
      if (!c) continue;
      items.push({
        icon: c.icon, name: c.name, cat: c.ngPlusOnly ? "CURSED · NG+" : "CURSED",
        desc: `<span style="color:#6bff9a">+ ${c.benefit}</span> · <span style="color:#ff6b6b">− ${c.drawback}</span>`,
        price: stockPrice(tab, id, c.cost),
        btn: G.gold >= stockPrice(tab, id, c.cost) ? "BUY" : "NOT ENOUGH GOLD",
        fn: G.gold >= stockPrice(tab, id, c.cost) ? () => buyCursedItem(c) : null,
        sale: onSale(tab, id),
      });
    }
  }
  return items;
}

/* weapons: owned/equip/buy states; a voucher makes any shelf weapon free */
function weaponShopItem(w) {
  const def = WEAPONS[w];
  const owned = game.weapons.includes(w);
  const equipped = def.type === "melee" ? game.weapon === w : game.secondary === w;
  const tab = def.type === "melee" ? "weapon" : "ranged";
  const it = { icon: def.icon, name: def.name, cat: def.type === "melee" ? "MELEE · SPACE" : "RANGED · R", desc: def.desc };
  if (owned && equipped) {
    it.price = null;
    it.note = def.type === "melee" ? "In your primary hand" : "In your ranged hand";
    it.btn = "EQUIPPED";
    return it;
  }
  if (owned) {
    it.price = null;
    it.btn = "EQUIP";
    it.fn = () => { equipWeapon(w); openShop(); };
    return it;
  }
  const price = stockPrice(tab, w, def.cost);
  it.price = price;
  it.sale = onSale(tab, w);
  const voucher = (G.weaponVoucher || 0) > 0;
  if (voucher) {
    it.btn = "BUY";
    it.note = "VOUCHER — free";
    it.fn = () => buyWeapon(w);
  } else {
    it.btn = G.gold >= price ? "BUY" : "NOT ENOUGH GOLD";
    it.fn = G.gold >= price ? () => buyWeapon(w, price) : null;
  }
  return it;
}

function equipWeapon(w) {
  const def = WEAPONS[w];
  if (!def) return;
  if (def.type === "melee") selectPrimary(w);
  else { game.secondary = w; flash(`${def.icon} ${def.name} — ranged hand (R)`, "#6fc3ff"); renderHUD(); }
}

/* idea 56: reroll — restocks the shelf AND knocks 25% off next visit */
let rerolled = false;
let stockSalt = 0;
function rerollShop() {
  G.gold -= 30;
  rerolled = true;
  stockSalt++;
  shopStock = null;
  flash("REROLL: NEW STOCK + 25% OFF", "#6bff9a");
  openShop();
}
function shopPrice(cost) { return Math.round(cost * (rerolled ? 0.75 : 1)); }

function buyPotion(price) { G.gold -= price != null ? price : shopPrice(40); G.potions++; SFX.buy(); flash("Bought potion"); renderHUD(); saveGame(); openShop(); }
function buyHeal(price)   { G.gold -= price != null ? price : shopPrice(30); G.hp = G.maxHp; SFX.buy(); flash("Fully healed!", "#6bff9a"); renderHUD(); saveGame(); openShop(); }
function buyPowerPotion(price) { G.gold -= price != null ? price : shopPrice(50); G.tempAtkT = 30; SFX.buy(); flash("POWER POTION — +40% ATK for 30s!", "#ffd166"); renderHUD(); saveGame(); openShop(); }
function buySwiftPotion(price) { G.gold -= price != null ? price : shopPrice(50); G.tempSpdT = 30; SFX.buy(); flash("SWIFT POTION — +30% speed for 30s!", "#8fd4ff"); renderHUD(); saveGame(); openShop(); }
function buyMaxHp(price) {
  G.gold -= price != null ? price : shopPrice(90);
  if (canIncreaseMaxHp()) { G.maxHp += 25; G.hp += 25; flash("MAX HP +25!", "#6bff9a"); }
  else { G.hp = Math.min(G.maxHp, G.hp + 25); flash("Healed 25 (max HP locked)", "#9a90b8"); }
  SFX.buy(); renderHUD(); saveGame(); openShop();
}
function buyLifestone(price) {
  if ((G.lifestones || 0) >= 3) return;
  G.gold -= price != null ? price : shopPrice(150);
  G.lifestones = (G.lifestones || 0) + 1;
  G.lifesteal = (G.lifesteal || 0) + 0.03;
  SFX.buy(); flash(`LIFESTONE ×${G.lifestones} — +3% lifesteal`, "#ff6b6b"); renderHUD(); saveGame(); openShop();
}
function buyShield(price) { G.gold -= price != null ? price : shopPrice(120); G.shieldMax += 25; G.shield += 25; SFX.buy(); flash("AEGIS SHARD — +25 shield!", "#8fd4ff"); renderHUD(); saveGame(); openShop(); }
function buyThorns(price) { if (G.thornMail) return; G.gold -= price != null ? price : shopPrice(130); G.thornMail = true; G.thorns = Math.max(G.thorns || 0, 0.2); SFX.buy(); flash("THORN MAIL — reflect 20%!", "#7ac74f"); renderHUD(); saveGame(); openShop(); }
function buyAttack(price) { G.gold -= price != null ? price : shopPrice(80); G.atk += 2; G.sword++; SFX.buy(); flash("ATK +2"); renderHUD(); saveGame(); openShop(); }
function buyArmor(price)  { G.gold -= price != null ? price : shopPrice(100); G.def += 2; G.armor++; SFX.buy(); flash("DEF +2"); renderHUD(); saveGame(); openShop(); }
function buyBombs(price)  { G.gold -= price != null ? price : shopPrice(60); G.bombs = (G.bombs || 0) + 3; SFX.buy(); flash("+3 bombs (F)"); renderHUD(); saveGame(); openShop(); }
function buyTurret(price) { G.gold -= price != null ? price : shopPrice(140); G.turrets = (G.turrets || 0) + 1; SFX.buy(); flash("+1 turret (G)"); renderHUD(); saveGame(); openShop(); }
function buyTrap(price)   { G.gold -= price != null ? price : shopPrice(90); G.traps = (G.traps || 0) + 1; SFX.buy(); flash("+1 bear trap (T)"); renderHUD(); saveGame(); openShop(); }
function buyCursedItem(c) {
  const price = stockPrice("cursed", c.id, c.cost);
  if (G.gold < price || (G.cursedOwned || []).includes(c.id)) return;
  G.gold -= price;
  c.apply();
  G.cursedOwned = (G.cursedOwned || []).concat(c.id);
  SFX.buy();
  flash(`CURSED: ${c.name} — ${c.benefit} / ${c.drawback}`, "#c084fc");
  renderHUD(); saveGame();
  openShop();
}

/* idea 55: set bonus check */
function checkSetBonus() {
  const owned = game.weapons;
  const hasCharm = G.perks.includes("REAPER") || G.crit > 0.1;
  for (const s of ITEM_SETS) {
    const haveAll = s.items.every(it => it === "charm" ? hasCharm : owned.includes(it));
    if (haveAll && !s.active) {
      s.active = true;
      if (s.id === "ember") G.crit += 0.15;
      if (s.id === "frost") G.def += 2;
      flash(`SET BONUS: ${s.bonus}`, "#ffd166");
    }
  }
}

/* weapon synergies: discovered the moment both halves are owned */
function checkSynergies() {
  const owned = new Set(game.weapons);
  for (const s of SYNERGIES) {
    if (!(G.syn || []).includes(s.id) && s.test(owned)) {
      G.syn = (G.syn || []).concat(s.id);
      STATS.synergiesFound = (STATS.synergiesFound || 0) + 1;
      saveStats();
      checkAchievements();
      game.shake = Math.max(game.shake, 0.15);
      SFX.levelup();
      flash(`✦ SYNERGY${s.hidden ? "…?" : ""}: ${s.name} — ${s.desc}`, "#c0a8f0");
    }
  }
}

function buyArtifact() {
  const opts = ARTIFACTS.filter(a => a.name !== G.artifact);
  showOverlay("🔮 CHOOSE AN ARTIFACT", "One passive trinket to carry you through the realm:", null, null,
    opts.map(a => ({ label: `${a.name} — ${a.desc}`, fn: () => { G.gold -= shopPrice(180); G.artifact = a.name; a.apply(); SFX.buy(); flash(`ARTIFACT: ${a.name}!`, "#c084fc"); renderHUD(); saveGame(); openShop(); } })));
}

function buyWeapon(w, price) {
  if (game.weapons.includes(w)) return;
  const def = WEAPONS[w];
  const cost = price != null ? price : stockPrice(def.type === "melee" ? "weapon" : "ranged", w, def.cost);
  if ((G.weaponVoucher || 0) > 0) {
    G.weaponVoucher--;
    flash("⚔ VOUCHER redeemed — the merchant grumbles", "#c084fc");
  } else {
    if (G.gold < cost) return;
    G.gold -= cost;
  }
  game.weapons.push(w);
  equipWeapon(w);
  SFX.buy();
  saveGame();
  checkSynergies();
  flash(`UNLOCKED ${def.icon} ${def.name}!`, "#6fc3ff");
  renderHUD();
  openShop();
}

function nextLevel() {
  hideOverlay();
  setTouchUI(true);
  rerolled = false;   // merchant discount lasts one visit
  const n = G.level + 1;
  if (n > MAX_LEVEL) return winGame();
  G.sword++; G.atk += 3; if (canIncreaseMaxHp()) { G.maxHp += 20; G.hp = G.maxHp; } else { G.hp = Math.min(G.maxHp, G.hp + 20); } G.potions++;
  G.slowT = 0;
  setupLevel(n);
  G.phase = "play";
  SFX.levelup();
  flash(`LEVEL CLEAR! ⚔️+1 ❤️+20 🧪+1`, "#6bff9a");
}

function resumePlay() { hideOverlay(); G.phase = "play"; setTouchUI(true); }

/* ---------- options menu (ideas 65-68, 71-72) — also the menu hub ---------- */
function openOptions() {
  G.phase = G.phase === "paused" ? "paused" : "options";
  /* idea 20: class picker lives here (menu stays minimal) */
  const classBtns = CLASSES.map(c => ({
    label: `${c.icon} ${c.name} — ${c.desc}`, primary: c.name === G.className,
    fn: () => { G.className = c.name; flash(`Class: ${c.name}`, "#6fc3ff"); openOptions(); },
  }));
  const extras = [
    { label: "💀 BOSS RUSH", fn: startBossRush, note: `${MAX_LEVEL} bosses back to back` },    // idea 36
    { label: "☀️ DAILY CHALLENGE", fn: startDaily, note: "Seeded run of the day" },              // idea 61
    { label: "📊 STATS", fn: showStats },                                                        // idea 62
    { label: "📖 BESTIARY", fn: showBestiary },                                                  // idea 63
    { label: "🏅 ACHIEVEMENTS", fn: showAchievements },                                          // idea 64
    { label: "📜 JOURNAL", fn: showJournal, note: `${G.loreNotes.length}/${LORE_NOTES.length} notes` },  // idea 85
    { label: "☠️ TELEMETRY", fn: showTelemetry },                                               // idea 99
    { label: "❓ HELP", fn: showHelp },
    { label: "ℹ️ CREDITS", fn: showCredits },                                                   // idea 65
  ];
  if (G.doubleBossUnlocked) extras.unshift({ label: "⚔️ DOUBLE BOSS", fn: startDoubleBoss, note: "Twins challenge" });  // idea 37
  const zoomOpt = () => `${SCREEN_SIZES[SETTINGS.zoom] ? SCREEN_SIZES[SETTINGS.zoom].label : SETTINGS.zoom}`;
  showOverlay("⚙️ SETTINGS", "Settings apply immediately.", null, null, [
    { label: `🔊 VOLUME: ${Math.round(SETTINGS.vol * 100)}%`, fn: () => { SETTINGS.vol = Math.round((SETTINGS.vol + 0.1) * 10) / 10; if (SETTINGS.vol > 1) SETTINGS.vol = 0; saveSettings(); SFX.pickup(); openOptions(); } },
    { label: `💥 SCREEN SHAKE: ${SETTINGS.shake ? "ON" : "OFF"}`, fn: () => { SETTINGS.shake = SETTINGS.shake ? 0 : 1; saveSettings(); openOptions(); } },
    { label: `🔍 SCREEN SIZE: ${zoomOpt()}`, fn: () => { const ks = Object.keys(SCREEN_SIZES); const i = Math.max(0, ks.indexOf(String(SETTINGS.zoom))); SETTINGS.zoom = Number(ks[(i + 1) % ks.length]); saveSettings(); applyZoom(); openOptions(); } },
    { label: `⌨️ REBIND: ATTACK (${SETTINGS.keymap.attack.toUpperCase()})`, fn: () => { flash("Press a key to rebind ATTACK...", "#6fc3ff"); window._rebind = "attack"; hideOverlay(); } },
    { label: `⌨️ REBIND: RANGED (${SETTINGS.keymap.secondary.toUpperCase()})`, fn: () => { flash("Press a key to rebind RANGED...", "#6fc3ff"); window._rebind = "secondary"; hideOverlay(); } },
    { label: `⌨️ REBIND: DASH (${SETTINGS.keymap.dash.toUpperCase()})`, fn: () => { flash("Press a key to rebind DASH...", "#6fc3ff"); window._rebind = "dash"; hideOverlay(); } },
    ...classBtns,
    ...extras,
    { label: `⬅️ BACK`, fn: G.phase === "paused" ? openPauseMenu : resetGame },
  ]);
}
function showGodPerks() {
  const order = GODRUN_ORDER;
  const rows = order.map(id => {
    const perk = GODRUN_PERKS[id];
    const unlocked = isGodPerkUnlocked(id);
    const next = nextGodPerk();
    const isNext = next === id && !unlocked;
    const status = unlocked ? "UNLOCKED" : isNext ? "NEXT" : "LOCKED";
    const statusIcon = unlocked ? "✅" : isNext ? "🔓" : "🔒";
    const statusColor = unlocked ? "#6bff9a" : isNext ? "#ffd166" : "#9a90b8";
    const req = isNext ? "Complete Normal Mode" : unlocked ? "Active in God Run" : `Unlock ${GODRUN_PERKS[next]?.name || "previous"} first`;
    const active = unlocked && G.difficulty === "godrun" ? `<br><span style="color:#6fc3ff; font-size:11px;">● ACTIVE NOW</span>` : "";
    return `<div style="text-align:center; padding:10px 0; border-bottom:1px solid #1e1a33; margin:0 12px;">
      <div style="font-weight:bold; letter-spacing:1px;">${perk.icon} ${perk.name}</div>
      <div style="color:#c8c0d8; font-size:12px; margin:2px 0;">${perk.desc}</div>
      <div style="color:${statusColor}; font-weight:bold; font-size:11px; letter-spacing:1.5px;">${statusIcon} ${status}</div>
      <div style="color:#9a90b8; font-size:11px;">${req}</div>${active}
    </div>`;
  }).join("");
  const progress = `<div style="text-align:center; margin-bottom:14px; color:#9a90b8; font-size:12px; letter-spacing:1px;">Progress: ${GOD_PERKS.unlocked.length}/4 — Order: 3 → 4 → 1 → 2</div>`;
  showOverlay("🌀 GOD RUN PERKS", progress + `<div style="display:flex; flex-direction:column; gap:2px;">${rows}</div>`, "⬅ BACK", resetGame);
}
function openPauseMenu() {
  showOverlay("⏸ PAUSED", "", null, null, [
    { label: "▶ RESUME", fn: resumePaused, primary: true },
    { label: "🔄 RESTART LEVEL", fn: () => { setupLevel(G.level); resumePaused(); } },
    { label: "🔄 RESTART RUN", fn: restartRun },
    { label: "✦ SYNERGIES", fn: showSynergies },
    { label: "🌀 GOD RUN PERKS", fn: showGodPerks },
    { label: "⚙️ OPTIONS", fn: openOptions },
    { label: "⚙️ DIFFICULTY", fn: openDifficultyMenu },
    { label: "❓ HELP", fn: showHelp },
    { label: "🏠 QUIT TO MENU", fn: resetGame },
  ]);
}

/* idea 68: key rebinding capture */
addEventListener("keydown", ev => {
  if (window._rebind) {
    const action = window._rebind;
    window._rebind = null;
    const k = ev.key.toLowerCase();
    if (k !== "escape") { SETTINGS.keymap[action] = k; saveSettings(); flash(`Rebound ${action.toUpperCase()} → ${k.toUpperCase()}`, "#6bff9a"); }
    openOptions();
    ev.preventDefault();
  }
});

/* idea 84: campfire merchant dialogue */
const MERCHANT_LINES = [
  "Gold spent is gold remembered.",
  "Found a spear in the last crypt — barely used it. Honest.",
  "I've seen your kind before. They don't come back.",
  "That cursed trinket? It pays the rent. Try it if you dare.",
  "Fresh potions. The mushrooms were VERY cooperative.",
  "The void's prices only go up, friend.",
  "Rumor says a hidden door waits beyond the throne…",
];

/* idea 85: collectible lore notes → journal */
const LORE_NOTES = [
  { id: "emberfell", title: "The Emberfell", text: "A burning star fell in the first age. Where it struck, the ten depths grew. Its last spark still smoulders beneath the Void Throne." },
  { id: "goblin", title: "Goblin of Fangmoor", text: "The Chieftain claims the forest by tooth and torch. His kin fear the deep woods — he does not. That is why he rules." },
  { id: "cave", title: "Echo of the Caves", text: "Cave singers learned to shape stone with song. Their final chord collapsed the gates behind the Hollow Warden." },
  { id: "ruins", title: "Ruin of the First Order", text: "The First Order built the throne to contain the Sovereign. They forgot that thrones can be seized, not just built." },
  { id: "crypt", title: "Crypt Keeper's Vow", text: "I, Keeper Vess, vow to hold the dead below the dead. The Grand Reaper reminds me nightly of this promise." },
  { id: "molten", title: "Molten Heart", text: "The Volcano is the Emberfell's echo, not its source. What thrashes inside is older — and far less patient." },
  { id: "void", title: "Sealed Epitaph", text: "Here lies the last door. Beyond it, the throne. Do not knock politely — the Sovereign answers." },
];
function addLoreNote(id) {
  const n = LORE_NOTES.find(x => x.id === id);
  if (!n || G.loreNotes.includes(id)) return;
  G.loreNotes.push(id);
  flash(`📜 LORE FOUND: ${n.title}`, "#ffd166");
  SFX.pickup();
}
function showJournal() {
  const rows = G.loreNotes.length === 0
    ? "The pages are blank. Lore scrolls hide inside crates — smash them all."
    : G.loreNotes.map(id => {
        const n = LORE_NOTES.find(x => x.id === id);
        return `<b>📜 ${n.title}</b><br><span class="merchant">${n.text}</span><br><br>`;
      }).join("");
  showOverlay("📖 JOURNAL", rows, "⬅ BACK", resetGame);
}

/* idea 89: auto-pause when the tab loses focus */
document.addEventListener("visibilitychange", () => {
  if (document.hidden && G.phase === "play") togglePause();
});

/* idea 90: entity caps so low-end machines hold 60fps */
const CAPS = { enemies: 55, projectiles: 220, effects: 320 };
function capEntities() {
  /* idea 90: entity caps so low-end machines hold 60fps */
  if (game.enemies.length > CAPS.enemies) {
    /* drop non-bosses first — never cull a boss mid-fight */
    const keep = game.enemies.filter(e => e.isBoss);
    const drop = game.enemies.filter(e => !e.isBoss);
    drop.length = Math.max(0, CAPS.enemies - keep.length);
    game.enemies = keep.concat(drop);
  }
  if (game.projectiles.length > CAPS.projectiles) game.projectiles.length = CAPS.projectiles;
  if (game.effects.length > CAPS.effects) game.effects.length = CAPS.effects;
  if (game.G.loot.length > 80) game.G.loot.length = 80;
}

/* idea 92: global error handler with a friendly overlay */
window.addEventListener("error", ev => {
  const o = $("overlay");
  if (o) {
    o.innerHTML = `<h2>💥 THE BLOB BURST</h2>
      <p>Something crashed the game. Sorry, hero.<br>
      <span class="merchant">${String(ev.message || ev.error).slice(0, 180)}</span></p>`;
    const b = document.createElement("button");
    b.className = "btn"; b.textContent = "↻ RESTART";
    b.onclick = () => location.reload();
    o.appendChild(b);
    o.style.display = "flex";
  }
});

/* ---------- pause & sound ---------- */
function togglePause() {
  if (G.phase === "play") {
    G.phase = "paused";
    saveGame();
    openPauseMenu();
  } else if (G.phase === "paused") {
    resumePaused();
  }
}

/* idea 59: difficulty settings */
function openDifficultyMenu() {
  const returnToMenu = G.phase === "menu";
  showOverlay("⚙️ DIFFICULTY", "Enemy power scaling:", null, null,
    Object.entries(DIFFICULTIES).map(([key, d]) => ({
      label: `${d.name} — ${d.desc}`, primary: G.difficulty === key,
      fn: () => { G.difficulty = key; flash(`Difficulty: ${d.name}`, "#6fc3ff"); if (returnToMenu) resetGame(); else togglePause(); },
    })));
}
function resumePaused() { hideOverlay(); G.phase = "play"; setTouchUI(true); }

function toggleMute() {
  G.mute = !G.mute;
  flash(G.mute ? "🔇 SOUND OFF" : "🔊 SOUND ON", "#9a90b8");
}

/* menu panels: opening one folds the other — the menu never crowds itself */
function closeMenuPanels() {
  const o = $("overlay");
  for (const id of ["diffPanel", "modPanel"]) {
    const p = document.getElementById(id);
    if (p) p.style.display = "none";
  }
  if (o) o.scrollTop = 0;
}
function toggleMenuPanel(id, siblingId) {
  const p = document.getElementById(id);
  if (!p) return;
  const hidden = getComputedStyle(p).display === "none" || p.style.display === "none";
  const opening = hidden;
  // close sibling if we are opening
  const sib = document.getElementById(siblingId);
  if (sib && opening) sib.style.display = "none";
  p.style.display = opening ? "flex" : "none";
  const o = $("overlay");
  if (opening) {
    // let the newly opened panel scroll into view so options are reachable
    requestAnimationFrame(() => {
      p.scrollIntoView({ behavior: "smooth", block: "nearest" });
      if (o) o.scrollTop = Math.max(0, o.scrollHeight - o.clientHeight - 4);
    });
  } else if (o) {
    o.scrollTop = 0;
  }
}

/* browsers block window.close() for tabs they opened — leave on a farewell, not a dead flash */
function showFarewell() {
  showOverlay("🕯️ FAREWELL, KNIGHT", "The depths will wait.<br>Come back when the blade calls.", null, null, [
    { label: "🚪 CLOSE THE TAB", fn: () => { flash("Thanks for playing BLOB KNIGHT!", "#ffd166"); setTimeout(() => { try { window.close(); } catch (e) { /* tab stays — that's the browser's call */ } }, 300); } },
    { label: "⬅️ STAY", fn: resetGame, primary: true },
  ]);
}

function resetGame() {
  const meta = G.meta;
  const cls = G.className;
  Object.assign(G, {
    phase: "menu", hp: 100, maxHp: 100, atk: 10, def: 4, gold: 0, potions: 2,
    sword: 1, armor: 1, kills: 0, crit: 0, godMode: false, slowT: 0, level: 1,
    bombs: 0, turrets: 0, traps: 0, invulnT: 0,
    door: null, loot: [], bossSpawned: false, minionsLeft: 0, hitStop: 0, combo: 0, comboT: 0,
    xp: 0, playerLevel: 1, stamina: STAMINA.max, shield: 0, shieldMax: 0, shieldRegenT: 0,
    lifesteal: 0, thorns: 0, revives: 0, knockMult: 1, goldMult: 1, asMult: 1,
    atkMult: 1, critDmg: 0, spdMult: 1, enemyDmgMult: 1, dmgTakenMult: 1,
    tempAtkT: 0, tempSpdT: 0, attackLockT: 0, voidBuffT: 0, voidStreak: 0, voidStreakT: 0,
    glassEdge: false, cursedOwned: [], lifestones: 0, thornMail: false,
    lifesteal: 0, thorns: 0, foeSpeedMult: 1, pyreHeart: false,
    syn: [], weaponVoucher: 0, mod: {}, trial: null,
    perks: [], artifact: null, wLevels: { sword: 1, wave: 1, crossbow: 1, staff: 1 },
    chargeT: 0, charging: false,
    chainCd: 0,
  });
  G.meta = meta || { essence: 0, lvls: { hp: 0, atk: 0, gold: 0, potion: 0, crit: 0 } };
  G.className = cls || "KNIGHT";
  Object.assign(game, { player: null, enemies: [], projectiles: [], waves: [], effects: [], arcs: [], time: 0, shake: 0, weapon: "sword", secondary: null, weapons: ["sword"],
    obstacles: [], hazards: [], traps: [], crates: [], shrine: null,
    orbits: [], deployables: [], burnZones: [], hazardZones: [], gravityWells: [],
    secrets: [], trialStone: null, gildedMimicSpawned: false,
    chain: null, chainFx: null, _chainPulled: null });
  rerolled = false;
  shopStock = null; stockSalt = 0;
  G.aoeZones = []; G.dmgTaken = 0; G.slowmoT = 0; G.branchChosen = false;
  snapCamera();
  function statsRuns() { try { return STATS.runs || 0; } catch (e) { return 0; } }
  const firstRun = statsRuns() === 0;
  const buttons = [
    { label: "▶ PLAY", fn: () => firstRun ? runTutorial() : beginGame(), primary: true, note: firstRun ? "First run: quick tutorial" : undefined },
    { label: "⚔️ DIFFICULTY", fn: () => { toggleMenuPanel("diffPanel", "modPanel"); }, note: DIFFICULTIES[G.difficulty].name },
    { label: "✦ MODIFIERS", fn: () => { toggleMenuPanel("modPanel", "diffPanel"); }, note: `${(G.modifiers || []).length}/2 active` },
    { label: "🌀 GOD RUN PERKS", fn: showGodPerks, note: `${GOD_PERKS.unlocked.length}/4 unlocked` },
    { label: "⚙️ SETTINGS", fn: openOptions },
    { label: "🚪 EXIT", fn: showFarewell },
  ];
  showOverlay("BLOB <span>KNIGHT</span>", `Clear ${MAX_LEVEL} depths. Claim the throne.`, null, null, buttons, true);
  // Wrap main menu buttons in centered container for proper vertical centering
  const overlayEl = $("overlay");
  const menuCenter = document.createElement("div");
  menuCenter.className = "main-menu-center";
  [...overlayEl.querySelectorAll("button.btn")].forEach(btn => menuCenter.appendChild(btn));
  overlayEl.appendChild(menuCenter);
  /* difficulty panel — hidden until DIFFICULTY is clicked, expands directly underneath DIFFICULTY */
  const dh = document.createElement("div");
  dh.className = "menu-diff";
  dh.id = "diffPanel";
  dh.style.display = "none";
  dh.style.flexDirection = "column";
  dh.style.alignItems = "center";
  dh.style.width = "100%";
  dh.style.maxWidth = "340px";
  dh.style.gap = "6px";
  dh.style.marginTop = "6px";
  dh.style.marginBottom = "6px";
  for (const [key, d] of Object.entries(DIFFICULTIES)) {
    const b = document.createElement("button");
    b.className = "btn diff-chip" + (G.difficulty === key ? " on" : "");
    b.textContent = `${d.name} — ${d.desc}`;
    b.style.width = "100%";
    b.style.fontSize = "11px";
    b.style.justifyContent = "center";
    b.style.padding = "8px 12px";
    b.onclick = () => {
      G.difficulty = key;
      flash(`Difficulty: ${d.name} — ${d.desc}`, "#6fc3ff");
      [...dh.querySelectorAll("button")].forEach(btn => btn.classList.toggle("on", btn.textContent.startsWith(d.name)));
      const diffBtn = [...menuCenter.querySelectorAll("button.btn")].find(btn => btn.textContent.includes("DIFFICULTY"));
      if (diffBtn) diffBtn.textContent = `⚔️ DIFFICULTY — ${d.name}`;
      dh.style.display = "none";   // a choice made — the panel folds itself
      const o = $("overlay");
      if (o) o.scrollTop = 0;
      if (diffBtn) { diffBtn.focus(); diffBtn.scrollIntoView({ behavior: "smooth", block: "center" }); }
    };
    dh.appendChild(b);
  }
  const diffBtnEl = [...menuCenter.querySelectorAll("button.btn")].find(b => b.textContent.includes("DIFFICULTY"));
  if (diffBtnEl) diffBtnEl.insertAdjacentElement("afterend", dh);
  else menuCenter.appendChild(dh);
  /* modifiers panel — risk/reward toggles for the next run (unlocks via feats, never grind) */
  const mh = document.createElement("div");
  mh.className = "menu-diff";
  mh.id = "modPanel";
  mh.style.display = "none";
  mh.style.flexDirection = "column";
  mh.style.alignItems = "center";
  mh.style.width = "100%";
  mh.style.maxWidth = "340px";
  mh.style.gap = "6px";
  mh.style.marginTop = "6px";
  mh.style.marginBottom = "6px";
  const syncModButton = () => {
    const b = [...menuCenter.querySelectorAll("button.btn")].find(btn => btn.textContent.includes("MODIFIERS"));
    if (b) b.textContent = `✦ MODIFIERS — ${(G.modifiers || []).length}/2 active`;
  };
  for (const mod of MODIFIERS) {
    const unlocked = mod.unlock();
    const active = (G.modifiers || []).includes(mod.id);
    const b = document.createElement("button");
    b.className = "btn diff-chip" + (active ? " on" : "");
    b.textContent = unlocked ? `${mod.icon} ${mod.name} — ${mod.desc}` : `🔒 ${mod.name} — unlock: ${mod.hint}`;
    b.style.width = "100%";
    b.style.fontSize = "11px";
    b.style.justifyContent = "center";
    b.style.padding = "8px 12px";
    if (!unlocked) { b.style.opacity = ".45"; b.style.cursor = "not-allowed"; }
    b.onclick = () => {
      if (!unlocked) { flash(`${mod.name}: ${mod.hint}`, "#9a90b8"); return; }
      const cur = G.modifiers || (G.modifiers = []);
      const i = cur.indexOf(mod.id);
      if (i >= 0) cur.splice(i, 1);
      else if (cur.length >= 2) { flash("At most two modifiers per run", "#9a90b8"); return; }
      else cur.push(mod.id);
      b.classList.toggle("on", cur.includes(mod.id));
      syncModButton();
      mh.style.display = "none";   // a choice made — the panel folds itself
      const o = $("overlay");
      if (o) o.scrollTop = 0;
      const mBtn = [...menuCenter.querySelectorAll("button.btn")].find(btn => btn.textContent.includes("MODIFIERS"));
      if (mBtn) { mBtn.focus(); mBtn.scrollIntoView({ behavior: "smooth", block: "center" }); }
    };
    mh.appendChild(b);
  }
  const modBtnEl = [...menuCenter.querySelectorAll("button.btn")].find(b => b.textContent.includes("MODIFIERS"));
  if (modBtnEl) modBtnEl.insertAdjacentElement("afterend", mh);
  else menuCenter.appendChild(mh);
}

/* discovered + known synergies (hidden pairs stay hidden until found) */
function showSynergies() {
  const syn = G.syn || [];
  const rows = SYNERGIES.filter(s => !s.hidden || syn.includes(s.id)).map(s => {
    const found = syn.includes(s.id);
    return `<div style="padding:8px 0;border-bottom:1px solid #1e1a33;margin:0 12px;text-align:left;">
      <div style="font-weight:bold;letter-spacing:1px;color:${found ? "#c0a8f0" : "#9a90b8"}">${found ? "✦" : "🔒"} ${found ? s.name : "???"} <span style="font-weight:normal;font-size:11px;color:#9a90b8">· ${s.pair}</span></div>
      <div style="color:#c8c0d8;font-size:12px;">${found ? s.desc : "not yet discovered"}</div>
    </div>`;
  }).join("");
  showOverlay("✦ SYNERGIES", `<div style="color:#9a90b8;font-size:12px;margin-bottom:8px;">Some weapon pairs are worth more than the sum of their parts. Buy both halves to wake them.</div>${rows}`, "⬅ BACK", openPauseMenu);
}

/* idea 36: boss rush — clear each level's boss directly */
function startBossRush() {
  G.bossRush = true;
  G.doubleBoss = false;
  resetRunStart();
  beginGame();
}
/* idea 37: double-boss challenge */
function startDoubleBoss() {
  G.doubleBoss = true;
  G.bossRush = false;
  resetRunStart();
  beginGame();
}
function resetRunStart() {
  G.meta.essence = 0;
  G.xp = 0; G.playerLevel = 1; G.hp = 100; G.maxHp = 100; G.atk = 10; G.def = 4;
  G.gold = 0; G.potions = 2; G.sword = 1; G.armor = 1; G.kills = 0; G.crit = 0;
  G.stamina = STAMINA.max; G.shield = 0; G.shieldMax = 0;
  G.perks = []; G.artifact = null; G.wLevels = { sword: 1, wave: 1, crossbow: 1, staff: 1 };
  /* cursed items + shop consumables never survive a retry */
  G.atkMult = 1; G.critDmg = 0; G.spdMult = 1; G.enemyDmgMult = 1; G.dmgTakenMult = 1;
  G.tempAtkT = 0; G.tempSpdT = 0; G.attackLockT = 0; G.voidBuffT = 0; G.voidStreak = 0; G.voidStreakT = 0;
  G.glassEdge = false; G.cursedOwned = []; G.lifestones = 0; G.thornMail = false;
  G.lifesteal = 0; G.thorns = 0;
  G.atkMult = 1; G.foeSpeedMult = 1; G.pyreHeart = false; G.syn = []; G.weaponVoucher = 0;
  G.mod = {}; G.trial = null;
  shopStock = null; stockSalt = 0;
  game.weapon = "sword";
}
/* idea: instant retry — skip the menu entirely so deaths never break the flow */
function restartRun() {
  G.bossRush = false; G.daily = false; G.ngPlus = false; G.branchChosen = false;
  resetRunStart();
  beginGame();
}

/* ---------- overlays ---------- */
function showOverlay(title, body, btnLabel, btnFn, buttons, addName) {
  resetJoy();   // drop any stuck joystick input while a menu is up
  setTouchUI(false);   // idea 104: never let the joystick/buttons block menu taps
  const o = $("overlay");
  o.innerHTML = `<h2>${title}</h2><p>${body}</p>`;
  o.classList.toggle("main-menu", !!addName);
  o.style.display = "flex";
  const list = (buttons || []).slice();
  if (btnLabel && btnFn) list.push({ label: btnLabel, fn: btnFn, primary: true });
  for (const b of list) {
    const el = document.createElement("button");
    el.className = "btn";
    el.textContent = (b.note ? `${b.label} — ${b.note}` : b.label);
    el.disabled = !!b.disabled;
    el.style.background = b.primary ? "#3a2c5a" : "";
    el.style.opacity = b.disabled ? ".4" : "1";
    el.style.cursor = b.disabled ? "not-allowed" : "pointer";
    el.onclick = b.fn;
    el.tabIndex = b.disabled ? -1 : 0;
    o.appendChild(el);
  }
  o.dataset.nav = "1";
  const navBtns = [...o.querySelectorAll("button.btn")].filter(b => !b.disabled);
  if (navBtns[0]) navBtns[0].focus();
}

function overlayButtons() {
  const o = $("overlay");
  if (!o || o.dataset.nav !== "1") return [];
  return [...o.querySelectorAll("button.btn")].filter(b => {
    if (b.disabled) return false;
    // only visible buttons — hidden difficulty/modifier options should not block navigation
    if (b.offsetParent === null) return false;
    const cs = getComputedStyle(b);
    if (cs.display === "none" || cs.visibility === "hidden" || cs.opacity === "0") return false;
    // also check parent panels visibility (both difficulty and modifiers)
    for (const pid of ["diffPanel", "modPanel"]) {
      const panel = document.getElementById(pid);
      if (panel && panel.contains(b)) {
        const pcs = getComputedStyle(panel);
        if (pcs.display === "none" || panel.style.display === "none") return false;
      }
    }
    return true;
  });
}
function overlayFocusMove(dir) {
  const btns = overlayButtons();
  if (!btns.length) return;
  let idx = btns.indexOf(document.activeElement);
  if (idx < 0) idx = 0;
  idx = (idx + dir + btns.length) % btns.length;
  btns[idx].focus();
}
addEventListener("keydown", e => {
  // if a difficulty/modifier panel is open, ESC folds it first — and scrolling back up is always allowed
  const diffP = document.getElementById("diffPanel");
  const modP = document.getElementById("modPanel");
  const anyPanelOpen = (diffP && getComputedStyle(diffP).display !== "none" && diffP.style.display !== "none") || (modP && getComputedStyle(modP).display !== "none" && modP.style.display !== "none");
  if (e.key.toLowerCase() === "escape" && anyPanelOpen) {
    e.preventDefault(); e.stopPropagation();
    closeMenuPanels();
    // return focus to the trigger that owned the panel
    const fallback = [...document.querySelectorAll("#overlay .main-menu-center button.btn")].find(b => /DIFFICULTY|MODIFIERS/.test(b.textContent));
    if (fallback) fallback.focus();
    return;
  }
  const btns = overlayButtons();
  if (!btns.length) return;
  const k = e.key.toLowerCase();
  if (k === "arrowup" || k === "arrowleft") { e.preventDefault(); e.stopPropagation(); overlayFocusMove(-1); }
  else if (k === "arrowdown" || k === "arrowright") { e.preventDefault(); e.stopPropagation(); overlayFocusMove(1); }
  else if (k === "enter" || k === " ") {
    const cur = document.activeElement;
    if (cur && btns.includes(cur)) { e.preventDefault(); e.stopPropagation(); cur.click(); }
  } else if (k === "escape") {
    const back = btns.find(b => /back|cancel|close|resume/i.test(b.textContent));
    if (back) { e.preventDefault(); e.stopPropagation(); back.click(); }
  }
}, true);
// click on the dimmed overlay background (outside the centered menu) also folds any open panel — user can "scroll back up and tap empty space to close"
addEventListener("click", e => {
  const o = $("overlay");
  if (!o || o.style.display === "none") return;
  const center = o.querySelector(".main-menu-center");
  const diffP = document.getElementById("diffPanel");
  const modP = document.getElementById("modPanel");
  const anyOpen = (diffP && getComputedStyle(diffP).display !== "none" && diffP.style.display !== "none") || (modP && getComputedStyle(modP).display !== "none" && modP.style.display !== "none");
  if (!anyOpen || !center) return;
  // if the click landed directly on the overlay but outside the centered menu/button cluster, close panels
  if (e.target === o || (e.target instanceof HTMLElement && !center.contains(e.target) && !e.target.closest(".menu-diff"))) {
    // don't interfere when clicking a real menu button
    closeMenuPanels();
  }
}, true);

function hideOverlay() { const o=$("overlay"); if(o){ o.innerHTML=""; o.style.display="none"; o.dataset.nav=""; } if(document.activeElement&&document.activeElement.blur) document.activeElement.blur(); }

/* modifiers are chosen at the menu and bind the run at its start */
function applyModifier(id) {
  const m = G.mod || (G.mod = {});
  const mul = (k, v) => { m[k] = (m[k] || 1) * v; };
  if (id === "bloodmoon") { mul("countMult", 1.5); G.goldMult = (G.goldMult || 1) * 1.5; }
  if (id === "swarmmod") { mul("countMult", 1.8); m.foeHpMult = 0.6; }
  if (id === "frenzy") { m.frenzy = true; G.goldMult = (G.goldMult || 1) * 1.4; }
  if (id === "glass") { m.hpMult = 0.4; m.atkMult = 1.6; }
  if (id === "dark") { m.dark = true; m.eliteMult = 2; m.secretMult = 2; }
}

function beginGame() {
  /* name entry removed — the hero keeps their name across runs (idea: no menu detour after death) */
  setTouchUI(true);
  const th = $("tutHint"); if (th) th.classList.remove("show");
  /* idea 62: track runs */
  if (typeof STATS !== "undefined" && !G.fromContinue) { STATS.runs++; saveStats(); }
  G.fromContinue = false;
  /* idea 20: apply starting class + meta-upgrades */
  const cls = CLASSES.find(c => c.name === G.className) || CLASSES[0];
  cls.apply();
  const meta = G.meta.lvls;
  G.maxHp += meta.hp * 15; G.hp += meta.hp * 15;
  G.atk += meta.atk * 2;
  G.gold += meta.gold * 50;
  G.potions += meta.potion;
  G.crit += meta.crit * 0.05;
  /* second-last difficulty (extreme) — fixed 30 HP, no max increase; godrun — 2 HP */
  if (G.difficulty === "extreme") { G.maxHp = 30; G.hp = 30; G.extremeMaxLocked = true; }
  else if (G.difficulty === "godrun") { G.maxHp = 2; G.hp = 2; }
  /* replayability: a fresh seed each run (the daily keeps its own), modifiers bind now */
  if (!G.daily && !G.keepSeed) G.runSeed = (Math.random() * 2 ** 31) | 0;
  G.keepSeed = false;
  G.mod = {};
  for (const id of G.modifiers || []) {
    const mod = MODIFIERS.find(x => x.id === id);
    if (mod && mod.unlock()) applyModifier(id);
  }
  if (G.mod.atkMult) G.atkMult = (G.atkMult || 1) * G.mod.atkMult;
  if (G.mod.hpMult) { G.maxHp = Math.max(10, Math.round(G.maxHp * G.mod.hpMult)); G.hp = Math.min(G.hp, G.maxHp); }
  if ((G.modifiers || []).length) flash(`MODIFIERS: ${G.modifiers.map(id => (MODIFIERS.find(m => m.id === id) || {}).name || id).join(" + ")}`, "#c084fc");
  shopStock = null; stockSalt = 0;
  G.syn = []; G.weaponVoucher = 0;
  checkSynergies();
  // God Run perks — only active if unlocked, in order 3→4→1→2
  if (G.difficulty === "godrun") {
    if (isGodPerkUnlocked(4)) G.asMult = (G.asMult || 1) * 0.65; // Fast Attacks: 35% faster
    if (isGodPerkUnlocked(1)) { G.godShield = 1; G.godShieldCd = 0; G.godShieldMax = 1; }
    if (isGodPerkUnlocked(2)) G.has360Slash = true;
    // Sword Bounce (3) handled in projectile update
  }
  renderHUD();
  SFX.unlock();
  SFX.levelup();
  hideOverlay();
  setupLevel(1);
  G.phase = "play";
  renderHUD();
}

function flash(msg, color) {
  const t = $("toast");
  t.textContent = msg;
  t.style.color = color || "#ffd166";
  t.classList.add("show");
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove("show"), 2200);
}

/* ---------- HUD ---------- */
let dashHudCache = "";
function syncDashHud() {
  const p = game.player;
  if (!p) return;
  const txt = p.dashT > 0 ? "💨 DASH!" : p.dashCd > 0 ? `💨 ${p.dashCd.toFixed(1)}s` : "💨 READY";
  if (txt !== dashHudCache) {
    dashHudCache = txt;
    const el = $("hDash");
    el.textContent = txt;
    el.classList.toggle("ready", txt === "💨 READY");
  }
}

function renderHUD() {
  /* idea: GOD RUN — 2 HP forever; no blessing, shrine or herb may ever grow it */
  if (G.difficulty === "godrun") { G.maxHp = 2; G.hp = Math.min(G.hp, 2); }
  $("hName").textContent = G.name;
  $("hHpText").textContent = Math.max(0, Math.round(G.hp)) + "/" + G.maxHp;
  $("hpFill").style.width = Math.max(0, G.hp / G.maxHp * 100) + "%";
  $("hGold").textContent = G.gold + "g";
  $("hPot").textContent = "🧪 " + G.potions;
  $("hKills").textContent = "☠ " + G.kills;
  $("hLevel").textContent = G.level + "/" + MAX_LEVEL;
  $("hPLevel").textContent = "⬆" + G.playerLevel;
  $("hBomb").textContent = "💣 " + (G.bombs || 0);
  $("hTurret").textContent = "🤖 " + (G.turrets || 0);
  $("hTrap").textContent = "🪤 " + (G.traps || 0);
  const pri = WEAPONS[game.weapon] || WEAPONS.sword;
  $("hWeapon").textContent = pri.icon + " " + pri.name;
  $("hWeapon").title = "Primary hand — SPACE";
  const sec = game.secondary && WEAPONS[game.secondary] ? WEAPONS[game.secondary] : null;
  $("hSecondary").textContent = sec ? `${sec.icon} ${sec.name}` : "—";
  $("hSecondary").classList.toggle("on", !!sec);
  const comboEl = $("hCombo");
  if (comboEl) {
    comboEl.textContent = G.combo >= 2 ? `🔥 x${G.combo}` : "";
    comboEl.classList.toggle("active", G.combo >= 2);
  }
  const stEl = $("stamFill"), stT = $("hStamText");
  if (stEl) { stEl.style.width = Math.max(0, G.stamina / STAMINA.max * 100) + "%"; stT.textContent = "⚡ " + Math.round(G.stamina); }
  const shWrap = $("shieldWrap"), shF = $("shieldFill"), shT = $("hShieldText");
  if (shWrap) {
    shWrap.style.display = G.shieldMax > 0 ? "" : "none";
    shF.style.width = Math.max(0, G.shield / G.shieldMax * 100) + "%";
    shT.textContent = "🛡 " + Math.round(G.shield);
  }
  const classEl = $("hClass");
  if (classEl) classEl.textContent = (G.className || "KNIGHT").slice(0, 1) + (G.className || "KNIGHT").slice(1);
  updateHintKeys();
  dashHudCache = "";   // force refresh next frame
}

/* ---------- touch controls (idea 70) ---------- */
const isTouch = "ontouchstart" in window;
let joy = { active: false, id: null, dx: 0, dy: 0 };
function resetJoy() {
  joy.active = false; joy.id = null; joy.dx = 0; joy.dy = 0;
  const k = $("joyKnob"); if (k) k.style.transform = "translate(0,0)";
  const b = $("joyBase"); if (b) { b.style.left = ""; b.style.top = ""; b.style.bottom = ""; }
}
/* hide the whole touch UI (joystick zone + buttons) while any overlay menu is up,
   so its high z-index never blocks menu buttons from being tapped */
function setTouchUI(on) {
  const tc = $("touchControls");
  if (tc) tc.style.display = on && isTouch ? "flex" : "none";
}
function initTouch() {
  if (!isTouch) { $("touchControls").style.display = "none"; return; }
  $("touchControls").style.display = "flex";
  const zone = $("joyZone"), base = $("joyBase"), knob = $("joyKnob");
  const R = () => base.offsetWidth / 2;
  zone.addEventListener("pointerdown", e => {
    if (joy.active) return;            // one stick at a time
    e.preventDefault();
    /* fixed joystick: the base stays anchored; tilt is measured from its centre */
    joy = { active: true, id: e.pointerId, dx: 0, dy: 0 };
    knob.style.transform = "translate(0,0)";
    try { zone.setPointerCapture(e.pointerId); } catch (err) { /* no-op */ }
  });
  zone.addEventListener("pointermove", e => {
    if (!joy.active || e.pointerId !== joy.id) return;
    e.preventDefault();
    const b = base.getBoundingClientRect();
    const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    let dx = (e.clientX - cx) / R(), dy = (e.clientY - cy) / R();
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    joy.dx = dx; joy.dy = dy;
    knob.style.transform = `translate(${dx * (R() - 24)}px, ${dy * (R() - 24)}px)`;
  });
  const end = e => {
    if (!joy.active || e.pointerId !== joy.id) return;
    resetJoy();
  };
  zone.addEventListener("pointerup", end);
  zone.addEventListener("pointercancel", end);
  /* pointer-based press/release with window fallback so sliding a finger off
     a button still fires the release (and never leaks across fingers) */
  const hold = (el, fn, release) => {
    let id = null;
    el.addEventListener("pointerdown", e => { e.preventDefault(); fn(); id = e.pointerId; }, { passive: false });
    if (release) {
      const r = e => { if (id !== null && e.pointerId === id) { id = null; release(); } };
      window.addEventListener("pointerup", r);
      window.addEventListener("pointercancel", r);
    }
  };
  hold($("tAttack"), () => { G.charging = true; G.chargeT = 0; },
    () => { if (G.charging) { G.charging = false; if (G.chargeT >= 0.6) tryHeavy(); else weaponAttack(game); G.chargeT = 0; } });
  hold($("tSecondary"), () => secondaryAttack(game));
  hold($("tBomb"), () => throwBomb(game));
  hold($("tDash"), () => tryDash());
  hold($("tChain"), () => tryChainAbility());
  hold($("tPotion"), () => drinkPotion());
  hold($("tCycle"), () => cycleWeapon());
  hold($("tPause"), () => togglePause());
}
initTouch();

/* contextual key hint shown in the bottom HUD strip (desktop only) */
function updateHintKeys() {
  const el = $("hintKeys");
  if (!el) return;
  const hasSec = game.secondary && WEAPONS[game.secondary];
  const hasMelee = game.weapons.filter(w => WEAPONS[w] && WEAPONS[w].type === "melee").length > 1;
  const parts = ["SPACE ⚔️"];
  if (hasMelee) parts.push("C ⚔️");
  parts.push("R ⛓️", "X 🏹", "SHIFT 💨", "E 🧪", "F 💣", "G 🤖", "T 🪤");
  // chain is always available (base kit); ranged hint only when you own one
  const base = hasSec ? parts : parts.filter(p => !p.endsWith("🏹"));
  el.textContent = base.join("  ") + "   P ⏸   M 🔇";
}
updateHintKeys();
/* ---------- easter egg 1: candle ---------- */
const candle = $("candle");
candle.addEventListener("click", () => {
  G.candleClicks = (G.candleClicks || 0) + 1;
  if (G.candleClicks === 5) {
    G.candleClicks = 0;
    G.gold += 100;
    flash("SECRET FOUND: +100 GOLD 🕯️", "#ffd166");
    renderHUD();
  } else if (G.candleClicks === 10) {
    G.candleClicks = 0;
    G.doubleBossUnlocked = true;
    flash("SECRET UNLOCKED: DOUBLE BOSS ⚔️", "#ff2a6a");
  } else if (G.candleClicks > 1) {
    flash(`The candle flickers... (${G.candleClicks}/5, ${G.candleClicks}/10)`, "#ffb45e");
  } else {
    flash("The candle flickers faintly...", "#9a90b8");
  }
});

/* ---------- easter egg 2: Konami code ---------- */
G.konami = [];
addEventListener("keydown", ev => {
  if (ev.target && ev.target.tagName === "INPUT") return;
  const key = ev.key.toLowerCase();
  G.konami.push(key);
  if (G.konami.length > KONAMI.length) G.konami.shift();
  if (G.konami.join("") === KONAMI.join("")) {
    G.konami = [];
    G.godMode = !G.godMode;
    flash(G.godMode ? "KONAMI CODE — GOD MODE ⚡" : "GOD MODE DISABLED", "#ffd166");
    if (G.godMode && game.player) {
      game.effects.push({ type: "heal", x: game.player.x, y: game.player.y, t: 1, txt: "GOD MODE" });
    }
  }
});

/* ---------- loop & boot ---------- */
/* expose combat helpers to entities/weapons modules */
game.playerDamage = playerDamage;
game.damagePlayer = damagePlayer;
game.killEnemy = killEnemy;
game.hurtEnemy = hurtEnemy;
game.flash = flash;
game.explode = explode;
game.explodePlayer = explodePlayer;
game.bossVolley = bossVolley;
game.bossRadial = bossRadial;
game.bossSummon = bossSummon;
game.bossSpiral = bossSpiral;
game.SFX = SFX;

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw(game);
  requestAnimationFrame(loop);
}

/* ---------- screen size (zoom) + resize hygiene (idea 20) ---------- */
function applyZoom() {
  const w = $("gameWrap");
  if (w) w.style.transform = `scale(${SETTINGS.zoom || 1})`;
}
addEventListener("resize", () => { resetJoy(); applyZoom(); });
document.addEventListener("orientationchange", () => { resetJoy(); applyZoom(); });

renderHUD();
/* boot: menu shown once ALL scripts loaded — index.html runs boot() after meta.js */
if (typeof boot !== "undefined") boot();
requestAnimationFrame(loop);
