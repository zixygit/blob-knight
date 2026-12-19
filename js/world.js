/* ============================================================
   BLOB KNIGHT — world building: obstacles, hazards, traps,
   destructibles, shrines, minimap (roadmap ideas 39-48)
   ============================================================ */
"use strict";

/* seeded RNG (idea 45) — same seed = same level layout per run */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let worldRng = mulberry32(1);
function wrand(a, b) { return a + worldRng() * (b - a); }
function wrandi(a, b) { return Math.floor(wrand(a, b + 1)); }
function wpick(arr) { return arr[Math.floor(worldRng() * arr.length)]; }

function circleRect(cx, cy, cr, r) {
  const nx = Math.max(r.x, Math.min(cx, r.x + r.w));
  const ny = Math.max(r.y, Math.min(cy, r.y + r.h));
  return Math.hypot(cx - nx, cy - ny) < cr;
}

/* build the obstacles/hazards/traps/crates/shrine for a level */
function buildWorld(n, seed) {
  worldRng = mulberry32(seed || (n * 7919 + 13));
  const ob = [], haz = [], traps = [], crates = [];
  const M = CFG.MARGIN, ww = worldW(), wh = worldH();
  const spawnX = n === 3 ? ww / 2 : M + 30, spawnY = wh / 2;
  const doorX = ww - 36, doorY = wh / 2;
  /* idea 47: shrines — pay HP for buff / gamble gold */
  const shrine = (n === 2 || n === 4) ? { x: ww - 90, y: wh - 80, r: 20, used: false } : null;
  const avoid = (x, y, r) => {
    if (Math.hypot(x - spawnX, y - spawnY) < 110 + r) return true;   // player start
    if (Math.hypot(x - doorX, y - doorY) < 85 + r) return true;      // exit door
    if (shrine && Math.hypot(x - shrine.x, y - shrine.y) < 55 + r) return true;
    for (const o of ob) if (o.x < x + r && o.x + o.w > x - r && o.y < y + r && o.y + o.h > y - r) return true;
    return false;
  };

  /* idea 39: tile rooms — pillars/walls/cover rects, scaled for the 2×2-screen arena */
  const nOb = n >= 12 ? 14 : n >= 3 ? 10 : 7;
  for (let i = 0; i < nOb; i++) {
    let x, y, w, h, tries = 0;
    do {
      w = wrandi(32, 90); h = wrandi(32, 90);
      x = wrand(M + 20, ww - M - 20 - w);
      y = wrand(M + 20, wh - M - 20 - h);
      tries++;
    } while (avoid(x + w / 2, y + h / 2, Math.max(w, h) / 2 + 28) && tries < 50);
    if (tries < 50) ob.push({ x, y, w, h });
  }

  /* idea 41: themed hazard tiles (chapter two depths 12-16) */
  const themes = { 3: "lava", 4: "ice", 5: "void", 6: "void", 7: "lava", 8: "ice", 9: "lava", 10: "void",
                   12: "void", 13: "ice", 14: "ice", 15: "lava", 16: "void" };
  const theme = themes[n];
  if (theme && n >= 3) {
    const count = n >= 12 ? 10 : n >= 5 ? 7 : 5;
    for (let i = 0; i < count; i++) {
      const w = wrandi(55, 110), h = wrandi(22, 34);
      let x, y, tries = 0;
      do {
        x = wrand(M + 20, ww - M - 20 - w);
        y = wrand(M + 20, wh - M - 20 - h);
        tries++;
      } while (avoid(x + w / 2, y + h / 2, Math.max(w, h) / 2 + 20) && tries < 35);
      if (tries < 35) haz.push({ x, y, w, h, type: theme });
    }
  }

  /* idea 40: destructible barrels/crates */
  const nCr = n >= 12 ? 9 : n >= 3 ? 7 : 5;
  for (let i = 0; i < nCr; i++) {
    let x, y, tries = 0;
    do { x = wrand(M + 30, ww - M - 30); y = wrand(M + 30, wh - M - 30); tries++; }
    while (avoid(x, y, 40) && tries < 35);
    if (tries < 35) crates.push({ x, y, r: 11, hp: 8, maxHp: 8 });
  }

  /* idea 46: environmental traps — spike traps that retract */
  if (n >= 2) {
    const nTr = n >= 12 ? 8 : n >= 4 ? 6 : 4;
    for (let i = 0; i < nTr; i++) {
      let x, y, tries = 0;
      do { x = wrand(M + 30, ww - M - 30); y = wrand(M + 30, wh - M - 30); tries++; }
      while (avoid(x, y, 55) && tries < 35);
      if (tries < 35) traps.push({ x, y, r: 16, cycle: wrand(1.5, 3.5), t: wrand(0, 2), active: false });
    }
  }

  return { obstacles: ob, hazards: haz, traps, crates, shrine };
}

/* idea 43: minimap data — normalized positions */
function minimapData(game) {
  const pts = [];
  for (const e of game.enemies) pts.push({ x: e.x, y: e.y, c: e.isBoss ? "#ff5a2a" : e.color });
  for (const l of game.G.loot) pts.push({ x: l.x, y: l.y, c: "#ffd166" });
  if (game.trialStone && !game.trialStone.used) pts.push({ x: game.trialStone.x, y: game.trialStone.y, c: "#6fc3ff" });
  for (const s of game.shrine ? [game.shrine] : []) if (!s.used) pts.push({ x: s.x, y: s.y, c: "#c084fc" });
  const d = game.G.door;
  if (d) pts.push({ x: d.x, y: d.y, c: d.open ? "#6bff9a" : "#3b2f5e" });
  return pts;
}