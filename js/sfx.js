/* ============================================================
   BLOB KNIGHT — sfx: tiny WebAudio synth + mixer
   ============================================================ */
"use strict";

const SFX = (() => {
  let ac = null;
  let masterGain = null;
  let sfxGain = null;
  let musicGain = null;
  let compressor = null;

  /* ---- ctx lazy init on first user gesture ---- */
  function ctx() {
    if (!ac) {
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; }
    }
    if (ac && ac.state === "suspended") ac.resume();
    return ac;
  }

  /* ---- gain nodes (mixer) ---- */
  function initMixer() {
    const ctx = ctx();
    if (!ctx) return;
    masterGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain = ctx.createGain();
    compressor = ctx.createDynamicsCompressor();
    /* soft limiter: high ratio, fast attack, moderate release */
    compressor.threshold.setValueAtTime(-20, ctx.currentTime);
    compressor.ratio.setValueAtTime(12, ctx.currentTime);
    compressor.attackTime.setValueAtTime(0.001, ctx.currentTime);
    compressor.releaseTime.setValueAtTime(0.25, ctx.currentTime);
    sfxGain.connect(compressor);
    musicGain.connect(compressor);
    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);
    /* default volumes */
    setVolumes({ master: 0.8, sfx: 0.8, music: 0.6 });
  }

  /* ---- volume from SETTINGS with fallbacks ---- */
  function getVol(key, def) {
    return (SETTINGS ? SETTINGS[key] : null) || def || 0.8;
  }
  function setVolumes(v) {
    if (masterGain) masterGain.gain.value = getVol(v.master, 0.8);
    if (sfxGain)      sfxGain.gain.value = getVol(v.sfx, 0.8);
    if (musicGain)    musicGain.gain.value = getVol(v.music, 0.6);
  }

  /* ---- internal tone synthesis ---- */
  function tone(freq, dur, type, vol, slideTo) {
    const a = ctx();
    if (!a || G.mute) return;
    try {
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = type || "square";
      o.frequency.setValueAtTime(freq, a.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), a.currentTime + dur);
      const v = (vol || 0.04) * (getVol("volumeSfx", 0.8) || 0.8);
      g.gain.setValueAtTime(v, a.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
      o.connect(g); g.connect(a.destination);
      o.start(); o.stop(a.currentTime + dur + 0.03);
    } catch (e) { /* audio is a nicety, never fatal */ }
  }

  /* ---- public API ---- */
  return {
    available: !!((typeof window !== "undefined" && window.steamworks) || null),
    /* unlock AudioContext on first user gesture */
    unlock() { const c = ctx(); return !!c; },
    /* set master/sfx/music volumes live */
    setVolume(v) { if (typeof v === "number") { setVolumes({ master: v, sfx: v, music: v }); } else if (v && typeof v === "object") { setVolumes(v); } },
    /* duck the music bus for boss spawns / heavy hits */
    duck(amount, seconds) {
      if (!musicGain) return;
      const t0 = ctx().currentTime, gain0 = musicGain.gain.value;
      musicGain.gain.value = Math.max(0, gain0 - amount);
      setTimeout(() => { if (ctx()) musicGain.gain.value = gain0; }, seconds * 1000);
    },
    /* ---- existing synth methods (unchanged signatures) ---- */
    heartbeat() { const c = ctx(); if (!c || G.mute) return; tone(70, 0.1, "sine", 0.05, 55); setTimeout(() => tone(60, 0.12, "sine", 0.045, 48), 150); },
    weapon(kind) { const c = ctx(); if (!c || G.mute) return; switch (kind) { case "sword":     tone(520, 0.09, "square", 0.035, 180); break; case "spear":     tone(340, 0.08, "square", 0.03, 120); tone(240, 0.06, "triangle", 0.02, 90); break; case "crossbow":  tone(700, 0.05, "square", 0.03, 300); tone(140, 0.1, "triangle", 0.025, 60); break; case "staff":     tone(280, 0.12, "sawtooth", 0.02, 90); tone(560, 0.1, "triangle", 0.018, 220); break; case "wave":      tone(180, 0.16, "sine", 0.03, 420); break; case "boomerang": tone(400, 0.14, "triangle", 0.025, 900); break; case "orbs":      tone(660, 0.1, "sine", 0.025, 330); break; case "chain":     tone(900, 0.2, "sawtooth", 0.03, 120); tone(1400, 0.08, "square", 0.02, 300); break; default: tone(500, 0.08, "square", 0.03, 200); } },
    hit:      () => tone(240, 0.07, "square",   0.035, 160),
    crit:     () => tone(520, 0.12, "square",   0.05,  180),
    shield:   () => tone(340, 0.09, "square",   0.045, 210),
    hurt:     () => tone(130, 0.18, "sawtooth", 0.05,  70),
    pickup:   () => tone(680, 0.08, "triangle", 0.045, 900),
    potion:   () => tone(520, 0.14, "triangle", 0.045, 780),
    dash:     () => tone(300, 0.12, "sine",     0.05,  640),
    boom:     () => tone(90,  0.25, "sawtooth", 0.06,  40),
    boss:     () => tone(70,  0.4,  "sawtooth", 0.07,  50),
    buy:      () => tone(760, 0.07, "triangle", 0.045, 620),
    teleport: () => tone(900, 0.1,  "sine",     0.035, 300),
    heal: () => { tone(520, 0.12, "sine", 0.04, 780); setTimeout(() => tone(680, 0.12, "sine", 0.04, 900), 90); },
    levelup() { tone(523, 0.1,  "triangle", 0.05); setTimeout(() => tone(659, 0.1,  "triangle", 0.05), 100); setTimeout(() => tone(784, 0.2,  "triangle", 0.05), 200); },
    /* ideas 75/76: procedural zone music with boss layer */
    musicOn: false, _mTimer: 0, _mStep: 0,
    musicTick(dt) {
      if (!this.musicOn || G.mute) return;
      const a = ctx(); if (!a) return;
      this._mTimer -= dt; if (this._mTimer > 0) return;
      const scales = {
        0: [261.63, 329.63, 392, 523.25],
        1: [220, 261.63, 329.63, 392],          // forest
        2: [174.61, 220, 261.63, 349.23],       // caves
        3: [196, 246.94, 293.66, 392],          // ruins
        4: [146.83, 185, 220, 293.66],          // crypts
        5: [130.81, 164.81, 196, 261.63],       // volcanic
        6: [110, 138.59, 164.81, 220],          // void: lowest dread
      };
      const sc = scales[G.level] || scales[1];
      const boss = !!G.bossSpawned;
      const beat = boss ? 0.17 : 0.26;
      this._mTimer = beat * (2 + (this._mStep % 3));
      const step = this._mStep++;
      const root = sc[step % sc.length];
      tone(root, beat * 2, "triangle", 0.016, root * 0.98);
      if (step % 8 === 4) tone(root * 2, beat * 1.6, "sine", 0.010);
      if (boss && step % 2 === 1) tone(root / 2, beat * 2.2, "sawtooth", 0.010);
      if (boss && step % 8 === 6) tone(root * 3, beat * 1.2, "sine", 0.008);
    },
  };
})();
