(function (global) {
  'use strict';

  let ctx = null;
  let bus = null; // { dry, pinkBuf, satCurve }
  let muted = false;
  let currentStyle = 'classic'; // 'classic' (19th C. Wooden Fleet) | 'modern' (Steel Warships)

  const SAMPLE_URLS = Object.freeze({
    classicFire: 'assets/sfx/classic-fire.ogg',
    modernFire: 'assets/sfx/modern-fire.ogg',
    explosion: 'assets/sfx/explosion.ogg',
    woodCrash: 'assets/sfx/wood-crash.ogg',
    metalCrash: 'assets/sfx/metal-crash.ogg',
    waterSplash: 'assets/sfx/water-splash.ogg'
  });

  const sampleBuffers = {};
  let preloadStarted = false;

  try {
    const savedMute = localStorage.getItem('battleships_muted');
    if (savedMute === 'true') muted = true;
    const savedStyle =
      localStorage.getItem('battleships_fleet_style') ||
      localStorage.getItem('battleships_cannon_style');
    if (savedStyle === 'modern' || savedStyle === 'classic') {
      currentStyle = savedStyle;
    }
  } catch (_) {
    // Ignore storage errors under file:// or private mode
  }

  function resolveStyle(styleArg) {
    if (styleArg === 'modern' || styleArg === 'classic') return styleArg;
    return currentStyle;
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function buildPinkNoiseBuffer(audioCtx, durationSec) {
    const len = Math.max(1, Math.floor(audioCtx.sampleRate * durationSec));
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
    return buf;
  }

  function buildSaturationCurve(drive) {
    const n = 1024;
    const curve = new Float32Array(n);
    const k = drive || 2.2;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(x * k);
    }
    return curve;
  }

  function preloadSamples(audioCtx) {
    if (preloadStarted || typeof global.fetch !== 'function') return;
    if (typeof audioCtx.decodeAudioData !== 'function') return;
    preloadStarted = true;

    Object.keys(SAMPLE_URLS).forEach((key) => {
      const url = SAMPLE_URLS[key];
      global
        .fetch(url)
        .then((res) => (res && res.ok ? res.arrayBuffer() : null))
        .then((ab) => {
          if (!ab) return null;
          return new Promise((resolve) => {
            try {
              const maybePromise = audioCtx.decodeAudioData(
                ab,
                (decoded) => resolve(decoded),
                () => resolve(null)
              );
              if (maybePromise && typeof maybePromise.then === 'function') {
                maybePromise.then(resolve).catch(() => resolve(null));
              }
            } catch (_) {
              resolve(null);
            }
          });
        })
        .then((decoded) => {
          if (decoded) sampleBuffers[key] = decoded;
        })
        .catch(() => {
          // Silently fall back to Web Audio synthesis if offline/file:// or unsupported codec
        });
    });
  }

  function ensureContext() {
    if (muted) return null;
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      bus = null;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!bus) {
      const dry = ctx.createGain();
      dry.gain.value = 0.94;

      if (typeof ctx.createDynamicsCompressor === 'function') {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -12;
        comp.knee.value = 18;
        comp.ratio.value = 4.0;
        comp.attack.value = 0.003;
        comp.release.value = 0.16;
        dry.connect(comp);
        comp.connect(ctx.destination);
      } else {
        dry.connect(ctx.destination);
      }

      bus = {
        dry,
        pinkBuf: buildPinkNoiseBuffer(ctx, 2.0),
        satCurve: buildSaturationCurve(2.2)
      };
    }
    preloadSamples(ctx);
    return ctx;
  }

  // Pre-warm audio context & decode real CC0 SFX clips on the user's first tap/click
  if (typeof global.addEventListener === 'function') {
    const warmOnce = () => {
      if (!muted) ensureContext();
      global.removeEventListener('pointerdown', warmOnce, true);
      global.removeEventListener('keydown', warmOnce, true);
    };
    global.addEventListener('pointerdown', warmOnce, true);
    global.addEventListener('keydown', warmOnce, true);
  }

  /**
   * Plays a pre-decoded real studio-recorded AudioBuffer through the master bus.
   * Returns true if played, false if not yet decoded (caller falls back cleanly).
   */
  function playSample(audioCtx, key, opts) {
    const buffer = sampleBuffers[key];
    if (!buffer || !bus) return false;

    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    if (opts && opts.rate && src.playbackRate) {
      src.playbackRate.value = opts.rate;
    }

    let chain = src;
    if (opts && opts.lowpass) {
      const lp = audioCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = opts.lowpass;
      chain.connect(lp);
      chain = lp;
    }
    if (opts && opts.highpass) {
      const hp = audioCtx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = opts.highpass;
      chain.connect(hp);
      chain = hp;
    }

    const gain = audioCtx.createGain();
    const t0 = (opts && opts.start) || audioCtx.currentTime;
    const vol = opts && typeof opts.gain === 'number' ? opts.gain : 0.9;
    gain.gain.setValueAtTime(Math.max(0.001, vol), t0);
    if (opts && opts.fadeOutDur) {
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + opts.fadeOutDur);
    }

    chain.connect(gain);
    gain.connect(bus.dry);

    if (opts && opts.duration) {
      src.start(t0, opts.offset || 0, opts.duration);
    } else {
      src.start(t0, opts && opts.offset ? opts.offset : 0);
    }
    return true;
  }

  function playFilteredNoise(audioCtx, opts) {
    const src = audioCtx.createBufferSource();
    src.buffer = bus.pinkBuf;

    const filter = audioCtx.createBiquadFilter();
    filter.type = opts.filterType || 'lowpass';
    filter.frequency.setValueAtTime(opts.freqStart, opts.start);
    if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(24, opts.freqEnd),
        opts.start + (opts.freqDur || opts.dur)
      );
    }
    if (opts.Q) filter.Q.value = opts.Q;

    const gain = audioCtx.createGain();
    const atk = opts.attack || 0.004;
    gain.gain.setValueAtTime(0.0008, opts.start);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, opts.gain), opts.start + atk);
    gain.gain.exponentialRampToValueAtTime(0.0008, opts.start + opts.dur);

    let chain = src;
    chain.connect(filter);
    chain = filter;
    if (opts.saturate && typeof audioCtx.createWaveShaper === 'function') {
      const sat = audioCtx.createWaveShaper();
      sat.curve = bus.satCurve;
      chain.connect(sat);
      chain = sat;
    }
    chain.connect(gain);
    gain.connect(bus.dry);

    const maxOff = Math.max(0, bus.pinkBuf.duration - opts.dur - 0.05);
    src.start(opts.start, maxOff > 0 ? Math.random() * maxOff : 0, opts.dur + 0.03);
    src.stop(opts.start + opts.dur + 0.04);
  }

  function playSimpleTone(audioCtx, opts) {
    const osc = audioCtx.createOscillator();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freqStart, opts.start);
    if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.freqEnd),
        opts.start + (opts.freqDur || opts.dur)
      );
    }
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0008, opts.start);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, opts.gain), opts.start + (opts.attack || 0.006));
    gain.gain.exponentialRampToValueAtTime(0.0008, opts.start + opts.dur);
    osc.connect(gain);
    gain.connect(bus.dry);
    osc.start(opts.start);
    osc.stop(opts.start + opts.dur + 0.03);
  }

  /* ========================================================================
     PUBLIC SETTINGS
     ======================================================================== */

  function isMuted() {
    return muted;
  }

  function setMuted(value) {
    muted = Boolean(value);
    try {
      localStorage.setItem('battleships_muted', String(muted));
    } catch (_) {}
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function setStyle(style) {
    currentStyle = style === 'modern' ? 'modern' : 'classic';
    return currentStyle;
  }

  function getStyle() {
    return currentStyle;
  }

  /* ========================================================================
     UI PLACEMENT SOUNDS
     ======================================================================== */

  function playPlace() {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    playSimpleTone(audioCtx, {
      type: 'triangle',
      freqStart: 230,
      freqEnd: 95,
      start: audioCtx.currentTime,
      dur: 0.085,
      gain: 0.2
    });
  }

  function playRotate() {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    playSimpleTone(audioCtx, {
      type: 'sine',
      freqStart: 420,
      freqEnd: 560,
      start: audioCtx.currentTime,
      dur: 0.055,
      gain: 0.09
    });
  }

  /* ========================================================================
     1. FIRING — REAL RECORDED BLACK-POWDER CANNON vs. MODERN NAVAL ARTILLERY
     ======================================================================== */

  function playCannonFire(styleArg, opts) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const style = resolveStyle(styleArg);
    const scale = opts && typeof opts.intensity === 'number' ? opts.intensity : 1.0;
    const now = audioCtx.currentTime;

    if (style === 'modern') {
      // Real recorded sharp supersonic modern artillery crack-boom
      if (
        playSample(audioCtx, 'modernFire', {
          start: now,
          gain: 0.92 * scale,
          rate: randRange(0.96, 1.05)
        })
      ) {
        return;
      }
      // Clean non-drum noise fallback (for iOS Safari / file://)
      playFilteredNoise(audioCtx, {
        filterType: 'bandpass',
        freqStart: 1900,
        freqEnd: 220,
        Q: 0.65,
        start: now,
        dur: 0.36,
        attack: 0.002,
        gain: 0.72 * scale,
        saturate: true
      });
      playFilteredNoise(audioCtx, {
        filterType: 'lowpass',
        freqStart: 420,
        freqEnd: 75,
        start: now + 0.005,
        dur: 0.55,
        attack: 0.004,
        gain: 0.6 * scale,
        saturate: true
      });
      return;
    }

    // Classic: real recorded 19th-century black-powder cannon roar
    if (
      playSample(audioCtx, 'classicFire', {
        start: now,
        gain: 0.96 * scale,
        rate: randRange(0.93, 1.04)
      })
    ) {
      return;
    }
    // Clean non-drum noise fallback
    playFilteredNoise(audioCtx, {
      filterType: 'lowpass',
      freqStart: 780,
      freqEnd: 68,
      start: now,
      dur: 0.82,
      attack: 0.012,
      gain: 0.76 * scale,
      saturate: true
    });
  }

  /* ========================================================================
     FLIGHT WHISTLE — SUBTLE IRON CANNONBALL WHOOSH vs. SHELL AIR WHINE
     ======================================================================== */

  function playWhistle(durationMs, styleArg) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const style = resolveStyle(styleArg);
    const now = audioCtx.currentTime;
    const dur = Math.max(0.25, (durationMs || 650) / 1000);

    if (style === 'modern') {
      playSimpleTone(audioCtx, {
        type: 'sine',
        freqStart: 960,
        freqEnd: 360,
        start: now + 0.06,
        dur: dur * 0.86,
        attack: dur * 0.24,
        gain: 0.036
      });
      return;
    }

    playFilteredNoise(audioCtx, {
      filterType: 'bandpass',
      freqStart: 540,
      freqEnd: 220,
      Q: 2.0,
      start: now + 0.06,
      dur: dur * 0.84,
      attack: dur * 0.25,
      gain: 0.075
    });
  }

  /* ========================================================================
     2. HITTING — SMALL WOODEN SHIP EXPLOSION vs. METALLIC WARSHIP EXPLOSION
     ======================================================================== */

  function playHit(styleArg, opts) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const style = resolveStyle(styleArg);
    const scale = opts && typeof opts.intensity === 'number' ? opts.intensity : 1.0;
    const now = audioCtx.currentTime;

    if (style === 'modern') {
      // Real armored steel hull crash + real crisp small HE explosion!
      const playedMetal = playSample(audioCtx, 'metalCrash', {
        start: now,
        gain: 0.88 * scale,
        rate: randRange(0.92, 1.08)
      });
      const playedExpl = playSample(audioCtx, 'explosion', {
        start: now + 0.018,
        gain: 0.84 * scale,
        rate: randRange(0.96, 1.08)
      });
      if (playedMetal || playedExpl) return;

      // Non-drum fallback: metallic ring + explosive noise burst
      playFilteredNoise(audioCtx, {
        filterType: 'bandpass',
        freqStart: 2200,
        freqEnd: 950,
        Q: 4.5,
        start: now,
        dur: 0.14,
        attack: 0.002,
        gain: 0.42 * scale,
        saturate: true
      });
      playFilteredNoise(audioCtx, {
        filterType: 'lowpass',
        freqStart: 2400,
        freqEnd: 95,
        start: now + 0.015,
        dur: 0.6,
        attack: 0.004,
        gain: 0.72 * scale,
        saturate: true
      });
      return;
    }

    // Classic: real shattering oak planks + warm small black-powder hull blast!
    const playedWood = playSample(audioCtx, 'woodCrash', {
      start: now,
      gain: 0.94 * scale,
      rate: randRange(0.92, 1.08)
    });
    const playedExpl = playSample(audioCtx, 'explosion', {
      start: now + 0.014,
      gain: 0.74 * scale,
      rate: randRange(0.86, 0.98),
      lowpass: 2200
    });
    if (playedWood || playedExpl) return;

    // Non-drum fallback: sharp woody cracks + warm blast
    for (let i = 0; i < 4; i++) {
      playFilteredNoise(audioCtx, {
        filterType: 'bandpass',
        freqStart: randRange(900, 1900),
        freqEnd: 420,
        Q: 3.5,
        start: now + i * 0.028,
        dur: 0.04,
        attack: 0.002,
        gain: 0.34 * scale,
        saturate: true
      });
    }
    playFilteredNoise(audioCtx, {
      filterType: 'lowpass',
      freqStart: 1200,
      freqEnd: 95,
      start: now + 0.01,
      dur: 0.56,
      attack: 0.006,
      gain: 0.64 * scale,
      saturate: true
    });
  }

  /* ========================================================================
     3. MISSING — REAL RECORDED CANNONBALL / SHELL PLUNGING INTO THE SEA
     ======================================================================== */

  function playMiss(styleArg, opts) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const style = resolveStyle(styleArg);
    const scale = opts && typeof opts.intensity === 'number' ? opts.intensity : 1.0;
    const now = audioCtx.currentTime;

    // Real recorded heavy ocean plunge & liquid splash (zero cymbal hiss!)
    const rate = style === 'modern' ? randRange(1.02, 1.12) : randRange(0.86, 0.97);
    if (
      playSample(audioCtx, 'waterSplash', {
        start: now,
        gain: 0.92 * scale,
        rate
      })
    ) {
      return;
    }

    // Wet, low-mid liquid fallback (strictly NO high-passed white noise cymbals!)
    playFilteredNoise(audioCtx, {
      filterType: 'lowpass',
      freqStart: 880,
      freqEnd: 220,
      Q: 1.1,
      start: now,
      dur: 0.44,
      attack: 0.016,
      gain: 0.46 * scale
    });
    // Rising underwater bubble glug
    [0.02, 0.09, 0.17].forEach((delay, idx) => {
      playSimpleTone(audioCtx, {
        type: 'sine',
        freqStart: 190 + idx * 45,
        freqEnd: 460 + idx * 75,
        start: now + delay,
        dur: 0.075,
        attack: 0.006,
        gain: 0.11 * scale
      });
    });
  }

  /* ========================================================================
     4. SINKING — LAYERED SECONDARY DETONATION, HULL COLLAPSE & OCEAN ENGULF
     ======================================================================== */

  function playSunk(styleArg) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const style = resolveStyle(styleArg);
    const now = audioCtx.currentTime + 0.06;
    const isModern = style === 'modern';

    // 1. Heavy secondary magazine detonation (pitched-down real explosion)
    const playedExpl = playSample(audioCtx, 'explosion', {
      start: now,
      gain: 0.95,
      rate: isModern ? 0.78 : 0.68
    });
    // 2. Era-matched hull collapse (shattering masts vs steel buckling)
    playSample(audioCtx, isModern ? 'metalCrash' : 'woodCrash', {
      start: now + 0.08,
      gain: 0.85,
      rate: 0.82
    });
    // 3. Deep engulfing ocean rush (slow heavy water surge)
    playSample(audioCtx, 'waterSplash', {
      start: now + 0.28,
      gain: 0.78,
      rate: 0.66,
      lowpass: 1400
    });

    if (!playedExpl) {
      playFilteredNoise(audioCtx, {
        filterType: 'lowpass',
        freqStart: isModern ? 1800 : 1000,
        freqEnd: 80,
        start: now,
        dur: 0.92,
        attack: 0.012,
        gain: 0.68,
        saturate: true
      });
    }

    // 4. Solemn double naval horn / klaxon toll
    const hornNotes = isModern ? [233.08, 174.61] : [196.0, 146.83];
    hornNotes.forEach((freq, idx) => {
      const t = now + 0.18 + idx * 0.26;
      const osc = audioCtx.createOscillator();
      osc.type = isModern ? 'sawtooth' : 'triangle';
      const lp = audioCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(isModern ? 640 : 540, t);
      const gain = audioCtx.createGain();
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.linearRampToValueAtTime(freq * 0.89, t + 0.4);
      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.44);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(bus.dry);
      osc.start(t);
      osc.stop(t + 0.46);
    });
  }

  function playVictory() {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const now = audioCtx.currentTime + 0.08;
    const notes = [261.63, 329.63, 392.0, 523.25];
    notes.forEach((freq, i) => {
      const t = now + i * 0.13;
      const dur = i === notes.length - 1 ? 0.56 : 0.18;
      playSimpleTone(audioCtx, {
        type: 'triangle',
        freqStart: freq,
        freqEnd: freq,
        start: t,
        dur,
        attack: 0.018,
        gain: 0.18
      });
    });
  }

  global.Battleship = global.Battleship || {};
  global.Battleship.Audio = {
    SAMPLE_URLS,
    isMuted,
    setMuted,
    toggleMute,
    setStyle,
    getStyle,
    playPlace,
    playRotate,
    playCannonFire,
    playWhistle,
    playHit,
    playMiss,
    playSunk,
    playVictory
  };
})(typeof window !== 'undefined' ? window : globalThis);
