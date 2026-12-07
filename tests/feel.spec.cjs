/* feel.spec.cjs — movement feel guarantees.
   The game runs on a variable timestep, so these specs advance the simulation
   explicitly with update(dt) instead of waiting on real frames. */
const { test, expect } = require("@playwright/test");

test.describe("BLOB KNIGHT feel", () => {
  test("movement ramps up instead of snapping to full speed", async ({ page }) => {
    await page.goto("http://localhost:8123/index.html");

    const out = await page.evaluate(() => {
      STATS.runs = 1;
      beginGame();
      game.enemies.length = 0;
      game.projectiles.length = 0;
      game.hazardZones.length = 0;
      G.phase = "play";
      G.hitStop = 0;
      G.slowmoT = 0;
      G.hp = 100;
      G.maxHp = 100;

      const p = game.player;
      p.dropT = 0;
      p.dashT = 0;
      p.dashCd = 0;
      p.x = 300; p.y = 300;
      p.mvx = 0; p.mvy = 0;

      const maxSp = CFG.PLAYER.speed * (G.spdMult || 1);
      const dt = 1 / 60;
      const speed = () => Math.hypot(p.mvx, p.mvy);

      keys[SETTINGS.keymap.right] = true;

      const samples = [];
      for (let i = 0; i < 12; i++) {
        update(dt);
        samples.push(+speed().toFixed(2));
      }
      keys[SETTINGS.keymap.right] = false;

      return { maxSp, samples };
    });

    const { maxSp, samples } = out;

    /* frame 1 must not already be full speed */
    expect(samples[0]).toBeGreaterThan(0);
    expect(samples[0]).toBeLessThan(maxSp * 0.5);

    /* ramps monotonically */
    for (let i = 1; i < 8; i++) {
      expect(samples[i]).toBeGreaterThanOrEqual(samples[i - 1] - 0.01);
    }

    /* reaches run speed inside ~90 ms (6 frames) */
    expect(samples[5]).toBeGreaterThan(maxSp * 0.85);
    expect(samples[11]).toBeCloseTo(maxSp, 0);
  });

  test("releasing the key coasts briefly, then stops", async ({ page }) => {
    await page.goto("http://localhost:8123/index.html");

    const out = await page.evaluate(() => {
      STATS.runs = 1;
      beginGame();
      game.enemies.length = 0;
      game.projectiles.length = 0;
      game.hazardZones.length = 0;
      G.phase = "play";
      G.hitStop = 0;
      G.slowmoT = 0;
      G.hp = 100;
      G.maxHp = 100;

      const p = game.player;
      p.dropT = 0;
      p.dashT = 0;
      p.dashCd = 0;
      p.x = 300; p.y = 300;
      p.mvx = 0; p.mvy = 0;

      const dt = 1 / 60;
      const speed = () => Math.hypot(p.mvx, p.mvy);

      keys[SETTINGS.keymap.right] = true;
      for (let i = 0; i < 12; i++) update(dt);
      const full = speed();

      keys[SETTINGS.keymap.right] = false;
      update(dt);
      const afterOne = speed();
      const xAfterOne = p.x;

      for (let i = 0; i < 20; i++) update(dt);

      return { full, afterOne, xAfterOne, stopped: speed(), xFinal: p.x };
    });

    /* it does not stop dead on the frame the key is released */
    expect(out.afterOne).toBeGreaterThan(out.full * 0.5);
    expect(out.afterOne).toBeLessThan(out.full + 0.01);

    /* but it does come to rest, and it moved a little while doing so */
    expect(out.stopped).toBeLessThan(0.5);
    expect(out.xFinal).toBeGreaterThan(out.xAfterOne);
  });

  test("dash bursts, then drops back to run speed", async ({ page }) => {
    await page.goto("http://localhost:8123/index.html");

    const out = await page.evaluate(() => {
      STATS.runs = 1;
      beginGame();
      game.enemies.length = 0;
      game.projectiles.length = 0;
      game.hazardZones.length = 0;
      G.phase = "play";
      G.hitStop = 0;
      G.slowmoT = 0;
      G.hp = 100;
      G.maxHp = 100;
      G.stamina = 100;

      const p = game.player;
      p.dropT = 0;
      p.dashT = 0;
      p.dashCd = 0;
      p.x = 300; p.y = 300;
      p.mvx = 0; p.mvy = 0;
      p.dir = 0;

      const maxSp = CFG.PLAYER.speed * (G.spdMult || 1);
      const dt = 1 / 60;
      const speed = () => Math.hypot(p.mvx, p.mvy);

      tryDash();
      update(dt);            // the dash velocity is applied on the next tick
      const burst = speed();

      /* run the dash to completion plus recovery frames */
      for (let i = 0; i < 40; i++) update(dt);

      return { maxSp, burst, after: speed(), x: p.x };
    });

    /* the dash is faster than running */
    expect(out.burst).toBeGreaterThan(out.maxSp * 1.5);
    /* and it does not leave the player permanently over-speed */
    expect(out.after).toBeLessThanOrEqual(out.maxSp + 1);
    /* it actually travelled */
    expect(out.x).toBeGreaterThan(320);
  });

  test("a press during recovery is buffered, not dropped", async ({ page }) => {
    await page.goto("http://localhost:8123/index.html");

    const out = await page.evaluate(() => {
      STATS.runs = 1;
      beginGame();
      game.enemies.length = 0;
      game.projectiles.length = 0;
      game.hazardZones.length = 0;
      G.phase = "play";
      G.hitStop = 0;
      G.slowmoT = 0;
      G.attackLockT = 0;
      G.hp = 100;
      G.maxHp = 100;

      const p = game.player;
      p.dropT = 0;
      p.dashT = 0;
      p.x = 300; p.y = 300;
      p.swing = 0;

      const dt = 1 / 60;

      /* --- press lands just before the cooldown clears --- */
      p.attackCd = 0.12;
      queuePrimary(false);
      const bufferedAtPress = p.bufferT;
      for (let i = 0; i < 12; i++) update(dt);
      const afterBuffer = { swing: p.swing, attackCd: p.attackCd };

      /* --- press lands far too early: buffer must expire --- */
      p.attackCd = 0.6;
      p.swing = 0;
      p.bufferT = 0;
      queuePrimary(false);
      for (let i = 0; i < 20; i++) update(dt);   // 0.33 s — buffer is long gone
      const expiredBuffer = p.bufferT;
      for (let i = 0; i < 30; i++) update(dt);   // cooldown clears with no buffered press
      const afterExpiry = { swing: p.swing, attackCd: p.attackCd };

      return { bufferedAtPress, afterBuffer, expiredBuffer, afterExpiry };
    });

    /* the press was remembered */
    expect(out.bufferedAtPress).toBeGreaterThan(0);

    /* and it fired as soon as the cooldown cleared */
    expect(out.afterBuffer.swing).toBeGreaterThan(0.2);
    expect(out.afterBuffer.attackCd).toBeGreaterThan(0.1);

    /* a press too early expires instead of firing late */
    expect(out.expiredBuffer).toBe(0);
    expect(out.afterExpiry.swing).toBeLessThan(0.05);
    expect(out.afterExpiry.attackCd).toBe(0);
  });
});
