(function (global) {
  'use strict';

  let ctx = null;
  let bus = null; // { dry, pinkBuf, satCurve }
  let muted = false;
  let currentStyle = 'classic'; // 'classic' (19th C. Wooden Fleet) | 'modern' (Steel Warships)

  const SAMPLE_KEYS = Object.freeze([
    'classicFire',
    'classicBass',
    'modernFire',
    'modernCrack',
    'classicHitBoom',
    'shipHit',
    'woodCrash',
    'metalCrash',
    'waterSplash',
    'sunkBoom'
  ]);

  const sampleBuffers = {};
  const decodePromises = {};
  let decodeStarted = false;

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

  function base64ToArrayBuffer(b64) {
    let bin;
    if (typeof global.atob === 'function') {
      bin = global.atob(b64);
    } else if (typeof Buffer !== 'undefined') {
      const nodeBuf = Buffer.from(b64, 'base64');
      return nodeBuf.buffer.slice(nodeBuf.byteOffset, nodeBuf.byteOffset + nodeBuf.byteLength);
    } else {
      return null;
    }
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes.buffer;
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

  /**
   * Decodes all pre-bundled Base64 audio recordings directly in memory (zero fetch(),
   * zero CORS failures under file://, instant availability on HTTPS, PWA & Android APK).
   */
  function startDecodingBundledSFX(audioCtx) {
    if (decodeStarted) return;
    if (typeof audioCtx.decodeAudioData !== 'function') return;
    const sfxData = global.Battleship && global.Battleship.SFX_DATA;
    if (!sfxData) return;
    decodeStarted = true;

    SAMPLE_KEYS.forEach((key) => {
      const b64 = sfxData[key];
      if (!b64) return;
      const ab = base64ToArrayBuffer(b64);
      if (!ab) return;

      decodePromises[key] = new Promise((resolve) => {
        try {
          const maybePromise = audioCtx.decodeAudioData(
            ab,
            (decoded) => {
              if (decoded) sampleBuffers[key] = decoded;
              resolve(decoded || null);
            },
            () => resolve(null)
          );
          if (maybePromise && typeof maybePromise.then === 'function') {
            maybePromise
              .then((decoded) => {
                if (decoded) sampleBuffers[key] = decoded;
                resolve(decoded || null);
              })
              .catch(() => resolve(null));
          }
        } catch (_) {
          resolve(null);
        }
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

      // Gentle master dynamics compressor keeps overlapping full-duration salvo sounds punchy without clipping
      if (typeof ctx.createDynamicsCompressor === 'function') {
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -10;
        comp.knee.value = 20;
        comp.ratio.value = 4.5;
        comp.attack.value = 0.002;
        comp.release.value = 0.18;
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
    startDecodingBundledSFX(ctx);
    return ctx;
  }

  // Pre-warm audio context & decode bundled clips immediately on first user gesture
  if (typeof global.addEventListener === 'function') {
    const warmOnce = () => {
      if (!muted) ensureContext();
      global.removeEventListener('pointerdown', warmOnce, true);
      global.removeEventListener('keydown', warmOnce, true);
    };
    global.addEventListener('pointerdown', warmOnce, true);
    global.addEventListener('keydown', warmOnce, true);
  }

  function triggerBufferNode(audioCtx, buffer, opts) {
    if (!buffer || !bus) return false;
    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    if (opts && opts.rate && src.playbackRate) {
      src.playbackRate.value = opts.rate;
    }

    let chain = src;
    if (opts && opts.lowshelfGain) {
      const ls = audioCtx.createBiquadFilter();
      ls.type = 'lowshelf';
      ls.frequency.value = opts.lowshelfFreq || 140;
      if (ls.gain) ls.gain.value = opts.lowshelfGain;
      chain.connect(ls);
      chain = ls;
    }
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
    const delay = (opts && opts.delay) || 0;
    const t0 = audioCtx.currentTime + delay;
    const vol = opts && typeof opts.gain === 'number' ? opts.gain : 0.92;
    gain.gain.setValueAtTime(Math.max(0.001, vol), t0);

    if (opts && opts.fadeStart && opts.duration) {
      gain.gain.setValueAtTime(Math.max(0.001, vol), t0 + opts.fadeStart);
      if (opts.fadeTau && typeof gain.gain.setTargetAtTime === 'function') {
        // True natural acoustic exponential decay (zero abrupt cutoff regardless of playbackRate!)
        gain.gain.setTargetAtTime(0.0001, t0 + opts.fadeStart, opts.fadeTau);
      } else {
        gain.gain.exponentialRampToValueAtTime(0.0008, t0 + opts.duration);
      }
    }

    chain.connect(gain);
    gain.connect(bus.dry);

    src.start(t0, opts && opts.offset ? opts.offset : 0);
    if (opts && opts.duration) {
      // Stop in wall-clock AudioContext time strictly AFTER the fade finishes (immune to playbackRate!)
      src.stop(t0 + opts.duration + 0.05);
    }
    return true;
  }

  /**
   * Plays a pre-decoded studio clip immediately; if decoding is still finishing its
   * ~5 ms promise on the very first interaction, waits for it instead of falling back!
   */
  function playSample(audioCtx, key, opts, fallbackFn) {
    if (sampleBuffers[key]) {
      return triggerBufferNode(audioCtx, sampleBuffers[key], opts);
    }
    if (decodePromises[key]) {
      decodePromises[key].then((decoded) => {
        if (muted) return;
        if (decoded) {
          triggerBufferNode(audioCtx, decoded, opts);
        } else if (typeof fallbackFn === 'function') {
          fallbackFn();
        }
      });
      return true;
    }
    if (typeof fallbackFn === 'function') fallbackFn();
    return false;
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
    gain.gain.setValueAtTime(0.0008, opts.start);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, opts.gain), opts.start + (opts.attack || 0.005));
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
     1. FIRING — FULL-DURATION BLACK-POWDER CANNON vs. MODERN NAVAL TURRET
     ======================================================================== */

  function playCannonFire(styleArg, opts) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const style = resolveStyle(styleArg);
    const scale = opts && typeof opts.intensity === 'number' ? opts.intensity : 1.0;

    if (style === 'modern') {
      // Crisp, blistering high-velocity modern naval turret crack-boom
      playSample(
        audioCtx,
        'modernFire',
        {
          gain: 0.9 * scale,
          rate: randRange(1.03, 1.11),
          fadeStart: 1.05,
          duration: 1.24
        },
        () => {
          playSample(audioCtx, 'shipHit', {
            gain: 0.78 * scale,
            rate: randRange(1.22, 1.34)
          });
        }
      );
      playSample(audioCtx, 'modernCrack', {
        gain: 0.56 * scale,
        rate: randRange(0.98, 1.08)
      });
      return;
    }

    // Classic: heavy, deep-bass 19th-century 36-pounder black-powder cannon roar (ZERO pistol snap!)
    playSample(
      audioCtx,
      'classicFire',
      {
        gain: 0.94 * scale,
        rate: randRange(0.76, 0.84),
        lowshelfFreq: 145,
        lowshelfGain: 8.5,
        lowpass: 1450,
        fadeStart: 1.36,
        duration: 1.62
      },
      () => {
        playSample(audioCtx, 'shipHit', {
          gain: 0.84 * scale,
          rate: randRange(0.78, 0.86),
          lowpass: 1200
        });
      }
    );
    // Chest-rattling black-powder sub-bass cannon punch (universal WAV!)
    playSample(audioCtx, 'classicBass', {
      gain: 0.62 * scale,
      rate: randRange(0.92, 1.04),
      lowpass: 650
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
        freqStart: 940,
        freqEnd: 350,
        start: now + 0.07,
        dur: dur * 0.84,
        attack: dur * 0.24,
        gain: 0.032
      });
      return;
    }

    playFilteredNoise(audioCtx, {
      filterType: 'bandpass',
      freqStart: 520,
      freqEnd: 210,
      Q: 2.0,
      start: now + 0.07,
      dur: dur * 0.82,
      attack: dur * 0.25,
      gain: 0.068
    });
  }

  /* ========================================================================
     2. HITTING — WOODEN SHIP EXPLOSION vs. METALLIC WARSHIP EXPLOSION
     ======================================================================== */

  function playHit(styleArg, opts) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const style = resolveStyle(styleArg);
    const scale = opts && typeof opts.intensity === 'number' ? opts.intensity : 1.0;

    if (style === 'modern') {
      // Heavy steel hull impact + full 2.22s real naval ship explosion (universal WAV!)
      playSample(audioCtx, 'metalCrash', {
        gain: 0.92 * scale,
        rate: randRange(0.92, 1.08)
      });
      playSample(audioCtx, 'shipHit', {
        delay: 0.015,
        gain: 0.95 * scale,
        rate: randRange(0.96, 1.06)
      });
      return;
    }

    // Classic: real shattering oak timbers + full crackling wooden-ship small explosion
    playSample(audioCtx, 'woodCrash', {
      gain: 1.0 * scale,
      rate: randRange(0.92, 1.08)
    });
    playSample(
      audioCtx,
      'classicHitBoom',
      {
        delay: 0.016,
        gain: 0.92 * scale,
        rate: randRange(0.92, 1.04),
        lowpass: 2600,
        fadeStart: 0.78,
        fadeTau: 0.24,
        duration: 1.65
      },
      () => {
        // Universal WAV fallback for iOS Safari
        playSample(audioCtx, 'shipHit', {
          delay: 0.016,
          gain: 0.82 * scale,
          rate: randRange(0.84, 0.94),
          lowpass: 1800,
          fadeStart: 0.82,
          fadeTau: 0.24,
          duration: 1.65
        });
      }
    );
  }

  /* ========================================================================
     3. MISSING — GLORIOUS FULL-DURATION HEAVY OCEAN WATER SPLASH (WAV!)
     ======================================================================== */

  function playMiss(styleArg, opts) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const style = resolveStyle(styleArg);
    const scale = opts && typeof opts.intensity === 'number' ? opts.intensity : 1.0;
    const rate = style === 'modern' ? randRange(0.99, 1.08) : randRange(0.88, 0.97);

    // Full 1.36s universal WAV glorious heavy cannonball-in-the-ocean splash!
    playSample(
      audioCtx,
      'waterSplash',
      {
        gain: 0.96 * scale,
        rate
      },
      () => {
        playFilteredNoise(audioCtx, {
          filterType: 'lowpass',
          freqStart: 1200,
          freqEnd: 240,
          Q: 0.8,
          start: audioCtx.currentTime,
          dur: 0.85,
          attack: 0.025,
          gain: 0.55 * scale
        });
      }
    );
  }

  /* ========================================================================
     4. SINKING — MASSIVE FULL-DURATION MAGAZINE BLAST, HULL COLLAPSE & OCEAN SURGE
     ======================================================================== */

  function playSunk(styleArg) {
    const audioCtx = ensureContext();
    if (!audioCtx) return;
    const style = resolveStyle(styleArg);
    const isModern = style === 'modern';
    const now = audioCtx.currentTime + 0.06;

    // 1. Massive 2.7s thunderous magazine detonation (with universal WAV fallback)
    playSample(
      audioCtx,
      'sunkBoom',
      {
        delay: 0.06,
        gain: 0.96,
        rate: isModern ? 1.0 : 0.92
      },
      () => {
        playSample(audioCtx, 'shipHit', { delay: 0.06, gain: 0.95, rate: 0.72 });
      }
    );

    // 2. Era-matched collapsing hull (shattering masts vs steel buckling)
    playSample(audioCtx, isModern ? 'metalCrash' : 'woodCrash', {
      delay: 0.14,
      gain: 0.88,
      rate: 0.82
    });

    // 3. Slow, heavy ocean engulfing splash as the vessel goes under
    playSample(audioCtx, 'waterSplash', {
      delay: 0.36,
      gain: 0.82,
      rate: 0.72
    });

    // 4. Solemn double naval horn / ship bell toll
    const hornNotes = isModern ? [233.08, 174.61] : [196.0, 146.83];
    hornNotes.forEach((freq, idx) => {
      const t = now + 0.24 + idx * 0.28;
      const osc = audioCtx.createOscillator();
      osc.type = isModern ? 'sawtooth' : 'triangle';
      const lp = audioCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(isModern ? 620 : 520, t);
      const gain = audioCtx.createGain();
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.linearRampToValueAtTime(freq * 0.89, t + 0.44);
      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.48);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(bus.dry);
      osc.start(t);
      osc.stop(t + 0.5);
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
    SAMPLE_KEYS,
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
