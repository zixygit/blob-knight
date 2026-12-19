const { test, expect } = require("@playwright/test");

test.describe("big map", () => {
  test("arenas are 2x2 screens with a clamped, scrolling camera; tutorial stays one screen", async ({ page }) => {
    const errs = [];
    page.on("pageerror", e => errs.push(e.message));
    await page.goto("http://localhost:8123/index.html");

    const out = await page.evaluate(() => {
      STATS.runs = 1;
      beginGame();
      game.player.dropT = 0;
      const r = { world: [worldW(), worldH()], level: G.level };
      const lvl = G.level;
      G.level = 0;
      r.tutorial = [worldW(), worldH()];
      G.level = lvl;

      snapCamera();
      r.start = { cam: { x: G.camera.x, y: G.camera.y }, view: cameraView(game) };
      r.spawn = { x: game.player.x, y: game.player.y };
      r.door = { x: G.door.x, y: G.door.y };

      game.player.x = worldW() - 60;
      game.player.y = worldH() / 2;
      snapCamera();
      r.end = { cam: { x: G.camera.x, y: G.camera.y }, view: cameraView(game) };
      r.endScreen = { px: game.player.x - r.end.view.x, dx: G.door.x - r.end.view.x, py: game.player.y - r.end.view.y };
      draw(game);
      r.transform = [ctx.getTransform().a, ctx.getTransform().d, ctx.getTransform().e, ctx.getTransform().f];
      return r;
    });

    expect(out.world).toEqual([1600, 1200]);
    expect(out.tutorial).toEqual([800, 600]);
    expect(out.spawn.x).toBeLessThan(150);
    expect(out.door.x).toBeGreaterThan(1500);
    expect(out.start.view.x).toBe(0);
    expect(out.end.cam.x).toBeGreaterThan(1000);
    expect(out.end.cam.y).toBeGreaterThanOrEqual(300);
    // both player and exit door are on screen once the camera reaches the far wall
    expect(out.endScreen.px).toBeGreaterThan(0);
    expect(out.endScreen.px).toBeLessThan(800);
    expect(out.endScreen.dx).toBeGreaterThan(0);
    expect(out.endScreen.dx).toBeLessThan(800);
    expect(out.endScreen.py).toBeGreaterThan(0);
    expect(out.endScreen.py).toBeLessThan(600);
    expect(out.transform).toEqual([1, 1, 0, 0]);
    expect(errs).toEqual([]);
  });

  test("player can cross the old 800px boundary and the camera follows in real updates", async ({ page }) => {
    const errs = [];
    page.on("pageerror", e => errs.push(e.message));
    await page.goto("http://localhost:8123/index.html");

    const out = await page.evaluate(() => {
      STATS.runs = 1;
      beginGame();
      game.enemies = [];
      game.obstacles = []; game.hazards = []; game.traps = []; game.crates = []; game.projectiles = [];
      G.phase = "play"; G.bossSpawned = true; G.minionsLeft = 5; G.godMode = true;
      game.player.x = 700; game.player.y = 600; game.player.mvx = 0; game.player.mvy = 0; game.player.dropT = 0;
      snapCamera();
      const before = { x: game.player.x, cx: G.camera.x, viewX: cameraView(game).x };
      keys["d"] = true;
      for (let i = 0; i < 90; i++) update(1 / 60);
      keys["d"] = false;
      const after = { x: game.player.x, cx: G.camera.x, viewX: cameraView(game).x };
      return { before, after, phase: G.phase };
    });

    expect(out.phase).toBe("play");
    expect(out.before.x).toBe(700);
    expect(out.after.x).toBeGreaterThan(800);
    expect(out.after.cx).toBeGreaterThan(out.before.cx + 100);
    expect(out.after.viewX).toBeGreaterThan(400);
    expect(Number.isFinite(out.after.cx)).toBe(true);
    expect(errs).toEqual([]);
  });

  test("world generation scales up and keeps spawn and exit clear", async ({ page }) => {
    const errs = [];
    page.on("pageerror", e => errs.push(e.message));
    await page.goto("http://localhost:8123/index.html");

    const out = await page.evaluate(() => {
      STATS.runs = 1;
      G.runSeed = 4242;
      G.mod = {};
      G.phase = "play";
      G.bossRush = false;
      setupLevel(12);
      const near = (x, y, pad, list) => list.every(o =>
        o.x + (o.w || 0) + pad < x || o.x - pad > x || o.y + (o.h || 0) + pad < y || o.y - pad > y);
      const allIn = list => list.every(o => {
        const w = o.w || 0, h = o.h || 0;
        return o.x >= 0 && o.y >= 0 && o.x + w <= worldW() && o.y + h <= worldH();
      });
      const r = {
        obstacles: game.obstacles.length,
        hazards: game.hazards.length,
        crates: game.crates.length,
        traps: game.traps.length,
        spawnClear: near(game.player.x, game.player.y, 20, game.obstacles) && near(game.player.x, game.player.y, 20, game.crates) &&
                    near(game.player.x, game.player.y, 20, game.traps) && near(game.player.x, game.player.y, 20, game.hazards),
        doorClear: near(G.door.x, G.door.y, 20, game.obstacles) && near(G.door.x, G.door.y, 20, game.crates) &&
                   near(G.door.x, G.door.y, 20, game.traps) && near(G.door.x, G.door.y, 20, game.hazards),
        inBounds: allIn(game.obstacles) && allIn(game.hazards),
        enemiesInBounds: game.enemies.every(e => e.x >= 0 && e.y >= 0 && e.x <= worldW() && e.y <= worldH()),
      };
      setupLevel(1);
      r.lvl1Obstacles = game.obstacles.length;
      r.lvl1Crates = game.crates.length;
      return r;
    });

    expect(out.obstacles).toBeGreaterThanOrEqual(12);
    expect(out.hazards).toBeGreaterThanOrEqual(8);
    expect(out.crates).toBeGreaterThanOrEqual(7);
    expect(out.traps).toBeGreaterThanOrEqual(6);
    expect(out.lvl1Obstacles).toBeGreaterThanOrEqual(5);
    expect(out.lvl1Crates).toBeGreaterThanOrEqual(4);
    expect(out.spawnClear).toBe(true);
    expect(out.doorClear).toBe(true);
    expect(out.inBounds).toBe(true);
    expect(out.enemiesInBounds).toBe(true);
    expect(errs).toEqual([]);
  });
});
