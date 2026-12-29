(function (global) {
  'use strict';

  let ctx = null;
  let bus = null; // { dry, wet, whiteBuf, pinkBuf, satCurve }
  let muted = false;
  let currentStyle = 'classic'; // 'classic' (19th C. Sail + Black-Powder Cannon) | 'modern' (Steel Warship + Rifled Turret)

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

  function buildWhiteNoiseBuffer(audioCtx, durationSec) {
    const len = Math.max(1, Math.floor(audioCtx.sampleRate * durationSec));
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  /**
   * Paul Kellet pink-weighted noise (~ -3 dB/octave): far warmer and more natural
   * than raw white noise for black-powder blasts, timber splintering, explosions,
   * fire roar, and ocean water plumes.
   */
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

  /**
   * Subtle outdoor open-ocean acoustic reflection impulse response (1.15 s):
   * gives cannon fire and ordnance detonations horizon weight without indoor room ring.
   */
  function buildOceanReverbIR(audioCtx) {
    const sr = audioCtx.sampleRate;
    const dur = 1.15;
    const len = Math.max(1, Math.floor(sr * dur));
    const buf = audioCtx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // Brief sea-surface early slap + smooth dark horizon tail
        const env = Math.pow(1 - t, 2.8) * (i < sr * 0.018 ? 0.35 : 1.0);
        const w = Math.random() * 2 - 1;
        lp = lp * 0.78 + w * 0.22;
        data[i] = lp * env * 0.65;
      }
    }
    return buf;
  }

  function buildSaturationCurve(drive) {
    const n = 1024;
    const curve = new Float32Array(n);
    const k = drive || 2.6;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(x * k);
    }
    return curve;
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
      dry.gain.value = 0.92;

      if (typeof ctx.createDynamicsCompressor === 'function') {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -13;
        comp.knee.value = 18;
        comp.ratio.value = 4.2;
        comp.attack.value = 0.003;
        comp.release.value = 0.16;
        dry.connect(comp);
        comp.connect(ctx.destination);
      } else {
        dry.connect(ctx.destination);
      }

      let wet = null;
      if (typeof ctx.createConvolver === 'function') {
        try {
          const convolver = ctx.createConvolver();
          convolver.buffer = buildOceanReverbIR(ctx);
          const wetFilter = ctx.createBiquadFilter();
          wetFilter.type = 'lowpass';
          wetFilter.frequency.value = 1350;
          const wetGain = ctx.createGain();
          wetGain.gain.value = 0.34;
          wet = ctx.createGain();
          wet.gain.value = 1.0;
          wet.connect(convolver);
          convolver.connect(wetFilter);
          wetFilter.connect(wetGain);
          wetGain.connect(dry);
        } catch (_) {
          wet = null;
        }
      }

      bus = {
        dry,
        wet,
        whiteBuf: buildWhiteNoiseBuffer(ctx, 2.0),
        pinkBuf: buildPinkNoiseBuffer(ctx, 2.2),
        satCurve: buildSaturationCurve(2.8)
      };
    }
    return ctx;
  }

  function routeOutput(node, wetLevel) {
    if (!bus) return;
    node.connect(bus.dry);
    if (bus.wet && wetLevel > 0) {
      const send = ctx.createGain();
      send.gain.value = wetLevel;
      node.connect(send);
      send.connect(bus.wet);
    }
  }

  function createSaturator(audioCtx) {
    if (typeof audioCtx.createWaveShaper !== 'function' || !bus) return null;
    const shaper = audioCtx.createWaveShaper();
    shaper.curve = bus.satCurve;
    shaper.oversample = '2x';
    return shaper;
  }

  function playNoiseBurst(audioCtx, opts) {
    const src = audioCtx.createBufferSource();
    const useWhite = opts.color === 'white';
    const buf = useWhite ? bus.whiteBuf : bus.pinkBuf;
    src.buffer = buf;

    const filter = audioCtx.createBiquadFilter();
    filter.type = opts.filterType || 'lowpass';
    filter.frequency.setValueAtTime(opts.freqStart, opts.start);
    if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.freqEnd),
        opts.start + (opts.freqDur || opts.dur)
      );
    }
    if (opts.Q) filter.Q.value = opts.Q;

    const gain = audioCtx.createGain();
    const atk = opts.attack || 0.004;
    const peak = Math.max(0.001, opts.gain);
    gain.gain.setValueAtTime(0.0008, opts.start);
    gain.gain.linearRampToValueAtTime(peak, opts.start + atk);
    gain.gain.exponentialRampToValueAtTime(0.0008, opts.start + opts.dur);

    let chain = src;
    chain.connect(filter);
    chain = filter;
    if (opts.saturate) {
      const sat = createSaturator(audioCtx);
      if (sat) {
        chain.connect(sat);
        chain = sat;
      }
    }
    chain.connect(gain);
    routeOutput(gain, opts.wet || 0);

    const maxOffset = Math.max(0, buf.duration - opts.dur - 0.05);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
    src.start(opts.start, offset, opts.dur + 0.03);
    src.stop(opts.start + opts.dur + 0.04);
  }

  function playToneDrop(audioCtx, opts) {
    const osc = audioCtx.createOscillator();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freqStart, opts.start);
    if (opts.freqEnd && opts.freqEnd !== opts.freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(16, opts.freqEnd),
        opts.start + (opts.freqDur || opts.dur)
      );
    }

    const gain = audioCtx.createGain();
    const atk = opts.attack || 0.004;
    gain.gain.setValueAtTime(0.0008, opts.start);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, opts.gain), opts.start + atk);
    gain.gain.exponentialRampToValueAtTime(0.0008, opts.start + opts.dur);

    let chain = osc;
    if (opts.lowpass) {
      const lp = audioCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(opts.lowpass, opts.start);
      chain.connect(lp);
      chain = lp;
    }
    if (opts.saturate) {
      const sat = createSaturator(audioCtx);
      if (sat) {
        chain.connect(sat);
        chain = sat;
      }
    }
    chain.connect(gain);
    routeOutput(gain, opts.wet || 0);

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
    } catch (_) {
      // Ignore storage errors
    }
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
    const now = audioCtx.currentTime;
    playToneDrop(audioCtx, {
      type: 'triangle',
      freqStart: 230,
      freqEnd: 92,
      start: now,
      dur: 0.09,
      gain: 0.2
    });
  }

  function playRotate() {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    playToneDrop(audioCtx, {
      type: 'sine',
      freqStart: 420,
      freqEnd: 560,
      start: now,
      dur: 0.06,
      gain: 0.09
    });
  }

  /* ========================================================================
     1. FIRING — DISTINCT CLASSIC BLACK-POWDER CANNON vs. MODERN NAVAL TURRET
     ======================================================================== */

  function playCannonFire(styleArg, opts) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const style = resolveStyle(styleArg);
    const scale = opts && typeof opts.intensity === 'number' ? opts.intensity : 1.0;
    const jitter = randRange(0.94, 1.06);
    const now = audioCtx.currentTime;

    if (style === 'modern') {
      // --- MODERN HIGH-VELOCITY RIFLED NAVAL TURRET (5"/16" CORDITE BLAST) ---
      // 1. Blistering supersonic muzzle crack (instant 2ms transient)
      playNoiseBurst(audioCtx, {
        color: 'white',
        filterType: 'highpass',
        freqStart: 1350 * jitter,
        freqEnd: 520,
        start: now,
        dur: 0.055,
        attack: 0.0015,
        gain: 0.62 * scale,
        saturate: true,
        wet: 0.24
      });

      // 2. High-pressure cordite chest shockwave (fast tight sub-bass punch)
      playToneDrop(audioCtx, {
        type: 'sine',
        freqStart: 215 * jitter,
        freqEnd: 31,
        start: now,
        dur: 0.27,
        freqDur: 0.22,
        attack: 0.002,
        gain: 0.68 * scale,
        saturate: true,
        wet: 0.16
      });

      // 3. Propellant overpressure blast wave (tight mid-high -> deep rumble)
      playNoiseBurst(audioCtx, {
        color: 'pink',
        filterType: 'lowpass',
        freqStart: 2700 * jitter,
        freqEnd: 155,
        start: now + 0.003,
        dur: 0.48,
        attack: 0.003,
        gain: 0.56 * scale,
        saturate: true,
        wet: 0.34
      });

      // 4. Rifled steel barrel ring & hydraulic breech recoil clank
      const ringFreqs = [610, 1140, 1860];
      for (let i = 0; i < ringFreqs.length; i++) {
        playToneDrop(audioCtx, {
          type: 'triangle',
          freqStart: ringFreqs[i] * jitter,
          freqEnd: ringFreqs[i] * jitter * 0.96,
          start: now + 0.005,
          dur: 0.11 + i * 0.025,
          attack: 0.002,
          gain: (0.075 / (i + 1)) * scale,
          wet: 0.1
        });
      }
      // Mechanical breech-block recoil clack
      playNoiseBurst(audioCtx, {
        color: 'white',
        filterType: 'bandpass',
        freqStart: 2250 * jitter,
        freqEnd: 1500,
        Q: 4.5,
        start: now + 0.085,
        dur: 0.04,
        attack: 0.002,
        gain: 0.14 * scale
      });
      return;
    }

    // --- CLASSIC 19TH-CENTURY CAST-IRON BLACK-POWDER CANNON ---
    // 1. Brief touch-hole fuse spark / powder flash just before full ignition
    playNoiseBurst(audioCtx, {
      color: 'white',
      filterType: 'bandpass',
      freqStart: 3400 * jitter,
      freqEnd: 1800,
      Q: 1.8,
      start: now,
      dur: 0.036,
      attack: 0.003,
      gain: 0.22 * scale
    });

    const boomAt = now + 0.018;

    // 2. Deep, round, boomy black-powder "WHOOM" sub-thump (longer & warmer than modern)
    playToneDrop(audioCtx, {
      type: 'sine',
      freqStart: 112 * jitter,
      freqEnd: 24,
      start: boomAt,
      dur: 0.56,
      freqDur: 0.48,
      attack: 0.01,
      gain: 0.72 * scale,
      saturate: true,
      wet: 0.28
    });

    // 3. Cast-iron barrel cavity resonance (warm low-mid punch)
    playNoiseBurst(audioCtx, {
      color: 'pink',
      filterType: 'bandpass',
      freqStart: 320 * jitter,
      freqEnd: 105,
      Q: 1.35,
      start: boomAt,
      dur: 0.42,
      attack: 0.008,
      gain: 0.62 * scale,
      saturate: true,
      wet: 0.32
    });

    // 4. Rolling black-powder smoke roar & horizon ocean thunder tail
    playNoiseBurst(audioCtx, {
      color: 'pink',
      filterType: 'lowpass',
      freqStart: 980 * jitter,
      freqEnd: 88,
      start: boomAt + 0.006,
      dur: 0.84,
      attack: 0.014,
      gain: 0.52 * scale,
      wet: 0.45
    });

    // 5. Heavy oak gun-carriage recoil thud on wooden deck planks
    playToneDrop(audioCtx, {
      type: 'triangle',
      freqStart: 165 * jitter,
      freqEnd: 58,
      start: boomAt + 0.045,
      dur: 0.14,
      attack: 0.006,
      gain: 0.22 * scale,
      lowpass: 420
    });
  }

  /* ========================================================================
     FLIGHT WHISTLE — HEAVY IRON CANNONBALL WHOOSH vs. ARTILLERY SHELL WHINE
     ======================================================================== */

  function playWhistle(durationMs, styleArg) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const style = resolveStyle(styleArg);
    const now = audioCtx.currentTime;
    const dur = Math.max(0.25, (durationMs || 650) / 1000);

    if (style === 'modern') {
      // Pointed supersonic shell Doppler whine + sharp rushing air
      playToneDrop(audioCtx, {
        type: 'sine',
        freqStart: 1120,
        freqEnd: 380,
        start: now + 0.04,
        dur: dur * 0.92,
        attack: dur * 0.22,
        gain: 0.048
      });
      playNoiseBurst(audioCtx, {
        color: 'white',
        filterType: 'bandpass',
        freqStart: 1950,
        freqEnd: 620,
        Q: 2.6,
        start: now + 0.04,
        dur: dur * 0.9,
        attack: dur * 0.25,
        gain: 0.055
      });
      return;
    }

    // Classic heavy iron ball hollow air-whoosh (no sharp modern shriek)
    playNoiseBurst(audioCtx, {
      color: 'pink',
      filterType: 'bandpass',
      freqStart: 620,
      freqEnd: 240,
      Q: 2.2,
      start: now + 0.05,
      dur: dur * 0.88,
      attack: dur * 0.26,
      gain: 0.095
    });
  }

  /* ========================================================================
     2. HITTING — OAK TIMBER SPLINTERING (CLASSIC) vs. STEEL HE BLAST (MODERN)
     ======================================================================== */

  function playHit(styleArg, opts) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const style = resolveStyle(styleArg);
    const scale = opts && typeof opts.intensity === 'number' ? opts.intensity : 1.0;
    const jitter = randRange(0.93, 1.07);
    const now = audioCtx.currentTime;

    if (style === 'modern') {
      // --- MODERN ARMOR-PIERCING HE SHELL STRIKING STEEL WARSHIP ---
      // 1. Instant steel-on-steel armor penetration clang (0-25ms)
      const metalPartials = [780, 1340, 2190, 3360];
      for (let i = 0; i < metalPartials.length; i++) {
        playToneDrop(audioCtx, {
          type: i % 2 === 0 ? 'square' : 'triangle',
          freqStart: metalPartials[i] * jitter,
          freqEnd: metalPartials[i] * jitter * 0.89,
          start: now,
          dur: 0.09 + i * 0.02,
          attack: 0.0015,
          gain: (0.095 / (i + 1)) * scale,
          lowpass: 4200,
          wet: 0.14
        });
      }

      // 2. High-explosive warhead detonation 22ms after armor punch
      const detAt = now + 0.022;
      playToneDrop(audioCtx, {
        type: 'sawtooth',
        freqStart: 148 * jitter,
        freqEnd: 20,
        start: detAt,
        dur: 0.56,
        freqDur: 0.45,
        attack: 0.003,
        gain: 0.52 * scale,
        lowpass: 290,
        saturate: true,
        wet: 0.34
      });

      // 3. Ferocious HE overpressure shockwave & tearing bulkhead crunch
      playNoiseBurst(audioCtx, {
        color: 'pink',
        filterType: 'lowpass',
        freqStart: 3100 * jitter,
        freqEnd: 115,
        start: detAt,
        dur: 0.68,
        attack: 0.004,
        gain: 0.64 * scale,
        saturate: true,
        wet: 0.42
      });

      // 4. Shrapnel & shearing steel debris bursts
      for (let s = 0; s < 4; s++) {
        const st = detAt + 0.03 + s * randRange(0.032, 0.06);
        playNoiseBurst(audioCtx, {
          color: 'white',
          filterType: 'bandpass',
          freqStart: randRange(2100, 4400) * jitter,
          freqEnd: randRange(1200, 2200),
          Q: 3.4,
          start: st,
          dur: randRange(0.035, 0.075),
          attack: 0.002,
          gain: randRange(0.11, 0.18) * scale,
          wet: 0.15
        });
      }

      // 5. Fuel / hull fire flare-up roar
      playNoiseBurst(audioCtx, {
        color: 'pink',
        filterType: 'bandpass',
        freqStart: 540,
        freqEnd: 260,
        Q: 0.9,
        start: detAt + 0.1,
        dur: 0.62,
        attack: 0.06,
        gain: 0.24 * scale,
        wet: 0.22
      });
      return;
    }

    // --- CLASSIC 19TH-CENTURY IRON CANNONBALL SMASHING OAK TIMBER HULL ---
    // 1. Heavy kinetic wooden hull smash & hollow deck cavity boom
    playToneDrop(audioCtx, {
      type: 'triangle',
      freqStart: 138 * jitter,
      freqEnd: 34,
      start: now,
      dur: 0.34,
      freqDur: 0.28,
      attack: 0.003,
      gain: 0.58 * scale,
      lowpass: 380,
      saturate: true,
      wet: 0.22
    });
    // Hollow wooden ship hull knock resonance
    playToneDrop(audioCtx, {
      type: 'triangle',
      freqStart: 245 * jitter,
      freqEnd: 118,
      start: now + 0.004,
      dur: 0.13,
      attack: 0.002,
      gain: 0.28 * scale,
      lowpass: 720
    });

    // 2. Crisp oak plank SMASH broadband burst
    playNoiseBurst(audioCtx, {
      color: 'pink',
      filterType: 'bandpass',
      freqStart: 1250 * jitter,
      freqEnd: 260,
      Q: 0.95,
      start: now,
      dur: 0.24,
      attack: 0.003,
      gain: 0.56 * scale,
      saturate: true,
      wet: 0.26
    });

    // 3. Signature WOOD SPLINTERING & TIMBER CRACKING cascade (7 sharp snaps!)
    const snapCount = 7;
    for (let i = 0; i < snapCount; i++) {
      const snapAt = now + 0.014 + i * randRange(0.022, 0.048);
      const snapFreq = randRange(950, 3100) * jitter;
      playNoiseBurst(audioCtx, {
        color: 'white',
        filterType: 'bandpass',
        freqStart: snapFreq,
        freqEnd: snapFreq * 0.48,
        Q: randRange(3.2, 6.2),
        start: snapAt,
        dur: randRange(0.018, 0.042),
        attack: 0.0015,
        gain: randRange(0.16, 0.31) * (1 - i * 0.08) * scale,
        saturate: true,
        wet: 0.14
      });
    }

    // 4. Deck fire ignition whoosh & crackling timber embers
    playNoiseBurst(audioCtx, {
      color: 'pink',
      filterType: 'lowpass',
      freqStart: 860,
      freqEnd: 180,
      start: now + 0.07,
      dur: 0.58,
      attack: 0.045,
      gain: 0.3 * scale,
      wet: 0.28
    });
  }

  /* ========================================================================
     3. MISSING — REALISTIC MULTI-STAGE OCEAN PLUNGE & WATER GEYSER SPLASH
     ======================================================================== */

  function playMiss(styleArg, opts) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const style = resolveStyle(styleArg);
    const scale = opts && typeof opts.intensity === 'number' ? opts.intensity : 1.0;
    const jitter = randRange(0.92, 1.08);
    const now = audioCtx.currentTime;
    const isModern = style === 'modern';

    // 1. Hydrodynamic surface-entry plunge thump (heavy dull plunge for cannonball, sharper slap for modern shell)
    playToneDrop(audioCtx, {
      type: 'sine',
      freqStart: (isModern ? 240 : 175) * jitter,
      freqEnd: isModern ? 54 : 42,
      start: now,
      dur: isModern ? 0.095 : 0.13,
      attack: 0.003,
      gain: (isModern ? 0.22 : 0.28) * scale,
      lowpass: 480
    });

    // 2. Primary ocean water-column geyser burst (wide frothy splash)
    playNoiseBurst(audioCtx, {
      color: 'pink',
      filterType: 'bandpass',
      freqStart: (isModern ? 2100 : 1550) * jitter,
      freqEnd: 340,
      Q: 0.72,
      start: now + 0.012,
      dur: 0.44,
      attack: 0.018,
      gain: 0.38 * scale,
      wet: 0.22
    });

    // 3. Crisp high-frequency white-spray mist hiss
    playNoiseBurst(audioCtx, {
      color: 'white',
      filterType: 'highpass',
      freqStart: 2200 * jitter,
      freqEnd: 1150,
      start: now + 0.016,
      dur: 0.32,
      attack: 0.02,
      gain: 0.16 * scale,
      wet: 0.16
    });

    // 4. Falling water-plume droplet cascade & settling surf bubbles
    for (let d = 0; d < 5; d++) {
      const dt = now + 0.18 + d * randRange(0.055, 0.095);
      playNoiseBurst(audioCtx, {
        color: 'white',
        filterType: 'bandpass',
        freqStart: randRange(1300, 3200) * jitter,
        freqEnd: randRange(700, 1400),
        Q: 2.4,
        start: dt,
        dur: randRange(0.035, 0.075),
        attack: 0.005,
        gain: randRange(0.045, 0.09) * scale,
        wet: 0.12
      });
    }
  }

  /* ========================================================================
     4. SINKING — ERA-MATCHED CATASTROPHIC VESSEL DESTRUCTION
     ======================================================================== */

  function playSunk(styleArg) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const style = resolveStyle(styleArg);
    const now = audioCtx.currentTime + 0.06;

    if (style === 'modern') {
      // --- MODERN WARSHIP MAGAZINE DETONATION, BUCKLING STEEL & NAVAL KLAXON ---
      // 1. Massive secondary magazine detonation
      playToneDrop(audioCtx, {
        type: 'sawtooth',
        freqStart: 120,
        freqEnd: 19,
        start: now,
        dur: 0.85,
        freqDur: 0.72,
        attack: 0.006,
        gain: 0.48,
        lowpass: 280,
        saturate: true,
        wet: 0.45
      });
      playNoiseBurst(audioCtx, {
        color: 'pink',
        filterType: 'lowpass',
        freqStart: 2200,
        freqEnd: 95,
        start: now,
        dur: 0.92,
        attack: 0.01,
        gain: 0.56,
        saturate: true,
        wet: 0.48
      });

      // 2. Groaning twisting steel hull buckling
      playToneDrop(audioCtx, {
        type: 'sawtooth',
        freqStart: 188,
        freqEnd: 112,
        start: now + 0.18,
        dur: 0.78,
        attack: 0.09,
        gain: 0.14,
        lowpass: 540,
        wet: 0.3
      });

      // 3. Urgent double naval sinking klaxon blast
      [233.08, 174.61].forEach((freq, idx) => {
        const t = now + 0.16 + idx * 0.25;
        playToneDrop(audioCtx, {
          type: 'sawtooth',
          freqStart: freq,
          freqEnd: freq * 0.87,
          start: t,
          dur: 0.38,
          attack: 0.035,
          gain: 0.16,
          lowpass: 680,
          wet: 0.25
        });
      });

      // 4. Underwater implosion & foaming vortex rush
      playNoiseBurst(audioCtx, {
        color: 'pink',
        filterType: 'bandpass',
        freqStart: 920,
        freqEnd: 150,
        Q: 1.5,
        start: now + 0.28,
        dur: 1.0,
        attack: 0.12,
        gain: 0.34,
        wet: 0.3
      });
      return;
    }

    // --- CLASSIC 19TH-CENTURY POWDER MAGAZINE BLAST, SNAPPING MASTS & SHIP BELL ---
    // 1. Deep rolling powder-magazine explosion
    playToneDrop(audioCtx, {
      type: 'sine',
      freqStart: 98,
      freqEnd: 20,
      start: now,
      dur: 0.88,
      freqDur: 0.74,
      attack: 0.012,
      gain: 0.56,
      saturate: true,
      wet: 0.48
    });
    playNoiseBurst(audioCtx, {
      color: 'pink',
      filterType: 'lowpass',
      freqStart: 1200,
      freqEnd: 85,
      start: now,
      dur: 0.96,
      attack: 0.015,
      gain: 0.52,
      saturate: true,
      wet: 0.48
    });

    // 2. Massive oak mainmast snapping & timber hull collapsing
    for (let i = 0; i < 6; i++) {
      const st = now + 0.08 + i * randRange(0.055, 0.095);
      playNoiseBurst(audioCtx, {
        color: 'white',
        filterType: 'bandpass',
        freqStart: randRange(750, 2400),
        freqEnd: randRange(320, 900),
        Q: 4.0,
        start: st,
        dur: randRange(0.035, 0.075),
        attack: 0.002,
        gain: randRange(0.18, 0.28),
        saturate: true,
        wet: 0.2
      });
    }

    // 3. Solemn low brass ship's bell / foghorn double toll
    [196.0, 146.83].forEach((freq, idx) => {
      const t = now + 0.2 + idx * 0.28;
      playToneDrop(audioCtx, {
        type: 'triangle',
        freqStart: freq,
        freqEnd: freq * 0.92,
        start: t,
        dur: 0.48,
        attack: 0.03,
        gain: 0.2,
        lowpass: 620,
        wet: 0.35
      });
    });

    // 4. Engulfing ocean surf rush as hull goes under
    playNoiseBurst(audioCtx, {
      color: 'pink',
      filterType: 'bandpass',
      freqStart: 780,
      freqEnd: 140,
      Q: 1.3,
      start: now + 0.32,
      dur: 1.05,
      attack: 0.14,
      gain: 0.32,
      wet: 0.3
    });
  }

  function playVictory() {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const now = audioCtx.currentTime + 0.08;
    const notes = [261.63, 329.63, 392.0, 523.25];
    notes.forEach((freq, i) => {
      const t = now + i * 0.13;
      const dur = i === notes.length - 1 ? 0.58 : 0.19;
      playToneDrop(audioCtx, {
        type: 'triangle',
        freqStart: freq,
        freqEnd: freq,
        start: t,
        dur,
        attack: 0.018,
        gain: 0.18,
        wet: 0.22
      });
    });
  }

  global.Battleship = global.Battleship || {};
  global.Battleship.Audio = {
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
