(function (global) {
  'use strict';

  function detectLowPowerDevice() {
    try {
      const nav = global.navigator || {};
      const mem = Number(nav.deviceMemory || 0);
      const cores = Number(nav.hardwareConcurrency || 0);
      const isCoarse =
        typeof global.matchMedia === 'function' &&
        global.matchMedia('(pointer: coarse)').matches;
      if ((mem > 0 && mem <= 4) || (cores > 0 && cores <= 4)) return true;
      if (isCoarse && (global.devicePixelRatio || 1) >= 2 && cores > 0 && cores <= 6) return true;
    } catch (_) {}
    return false;
  }

  /**
   * Living photorealistic ocean FX renderer for New Battleships (20x20 Salvo).
   * Renders strictly beneath ships, pegs, and plot pins (completely independent of shipGrid):
   *  1. Up to 5 distinct localized curling ocean waves (1-2 grid squares wide) via pure GPU translate3d
   *  2. 2-3 bobbing maritime navigation buoys with blinking beacons & concentric water ripples
   *  3. Occasional richly shaded breaching dolphins & surfacing whales with water mist spouts
   */
  function createSeaAmbientController(canvases) {
    const list = (canvases || []).filter(Boolean);
    if (list.length === 0) {
      return { resize() {}, start() {}, stop() {}, setPaused() {}, setStyle() {}, getStyle() { return 'classic'; } };
    }

    const lowPower = detectLowPowerDevice();
    let rafId = null;
    let running = false;
    let paused = false;
    let lastFrameTime = 0;
    let eraStyle = 'classic'; // 'classic' (19th C. wooden/brass buoys) | 'modern' (steel LED buoys)

    const MAX_ACTIVE_WAVES = lowPower ? 3 : 5;
    const FRAME_STEP_MS = lowPower ? 55 : 38;
    const WAVE_VARIANTS = ['assets/wave.gif', 'assets/wave-2.gif', 'assets/wave-3.gif'];

    function createIdleWaveSlot(slotIndex, el) {
      return {
        slotIndex,
        active: false,
        xPct: 50,
        yPct: 50,
        wPct: 7.5,
        driftXPct: 0,
        driftYPct: 0,
        flip: 1,
        tiltDeg: 0,
        age: 0,
        maxLife: 10000,
        peakOpacity: 0.65,
        el: el || null
      };
    }

    function activateWaveSlot(slot, activeWaves, initialProgress) {
      const spanCells = 1.25 + Math.random() * 0.72; // 1.25 to 1.97 grid squares wide
      const maxLife = 7500 + Math.random() * 6000; // Calm 7.5s - 13.5s open-ocean swell cycle
      const flip = Math.random() < 0.45 ? -1 : 1;

      // Pick a random spot nicely separated from other currently active waves
      let xPct = 8 + Math.random() * 82;
      let yPct = 8 + Math.random() * 82;
      for (let tries = 0; tries < 14; tries++) {
        const cx = 8 + Math.random() * 82;
        const cy = 8 + Math.random() * 82;
        const farEnough = activeWaves.every(
          (o) => !o.active || Math.hypot(o.xPct - cx, o.yPct - cy) >= 16
        );
        xPct = cx;
        yPct = cy;
        if (farEnough) break;
      }

      slot.active = true;
      slot.xPct = xPct;
      slot.yPct = yPct;
      slot.wPct = spanCells * 5; // 20x20 grid -> 5% per square
      slot.driftXPct = (0.45 + Math.random() * 0.6) * flip;
      slot.driftYPct = (Math.random() - 0.5) * 0.35;
      slot.flip = flip;
      slot.tiltDeg = (Math.random() - 0.5) * 7;
      slot.maxLife = maxLife;
      slot.age = typeof initialProgress === 'number' ? initialProgress * maxLife : 0;
      slot.peakOpacity = 0.58 + Math.random() * 0.14;

      if (slot.el) {
        // Assign one of 3 distinct wave variants + fixed per-slot query lazily on first activation
        // so all 5 slots keep independent GIF clocks & varied wave silhouettes with zero repeated fetches.
        if (!slot.el.dataset.slotSrc) {
          const variant = WAVE_VARIANTS[slot.slotIndex % WAVE_VARIANTS.length];
          slot.el.dataset.slotSrc = `${variant}?slot=${slot.slotIndex}`;
          slot.el.src = slot.el.dataset.slotSrc;
        }
        // Set width strictly ONCE on spawn (never inside per-frame loop -> zero layout thrashing!)
        slot.el.style.width = `${slot.wPct.toFixed(2)}%`;
        slot.el.style.opacity = '0';
      }
    }

    function nextWaveSpawnDelay(activeCount) {
      if (activeCount <= 1) return 650 + Math.random() * 950;   // Keep ocean continuously alive
      if (activeCount <= 3) return 1400 + Math.random() * 1900; // Organic staggered rhythm
      return 2300 + Math.random() * 2600;                       // Gentle ebb near max 5 cap
    }

    function ensureWaveGifLayer(sea) {
      if (sea.wavesLayer || typeof document === 'undefined' || !sea.canvas.parentElement) return;
      const layer = document.createElement('div');
      layer.className = 'sea-waves-layer';
      layer.setAttribute('aria-hidden', 'true');
      sea.canvas.parentElement.insertBefore(layer, sea.canvas);
      sea.wavesLayer = layer;

      sea.waves = [];
      for (let i = 0; i < MAX_ACTIVE_WAVES; i++) {
        const img = document.createElement('img');
        img.className = 'sea-wave-gif';
        img.alt = '';
        img.draggable = false;
        img.decoding = 'async';
        img.style.opacity = '0';
        layer.appendChild(img);
        const slot = createIdleWaveSlot(i, img);
        sea.waves.push(slot);
      }

      // Seed 2-3 staggered initial waves at spread-out phases so motion is continuous immediately
      const seedPhases = [0.22, 0.58, 0.82];
      const seedCount = Math.random() < 0.5 ? 2 : 3;
      for (let i = 0; i < seedCount; i++) {
        activateWaveSlot(sea.waves[i], sea.waves, seedPhases[i]);
      }
      sea.nextWaveInMs = 900 + Math.random() * 1400;
    }

    function updateWaveGifSlots(sea, dtMs) {
      if (!sea.waves || sea.waves.length === 0) return;

      let activeCount = 0;
      for (let i = 0; i < sea.waves.length; i++) {
        const wv = sea.waves[i];
        if (!wv.active) continue;
        wv.age += dtMs;
        if (wv.age >= wv.maxLife) {
          wv.active = false;
          if (wv.el) wv.el.style.opacity = '0';
          continue;
        }
        activeCount++;
        if (!wv.el) continue;
        const p = wv.age / wv.maxLife;
        const env = Math.sin(p * Math.PI);
        const curXPx = (wv.xPct + wv.driftXPct * p) * 0.01 * sea.w;
        const curYPx = (wv.yPct + wv.driftYPct * p) * 0.01 * sea.h;
        // Compositor-only transform + opacity (zero CSS left/top/width layout recalculations!)
        wv.el.style.opacity = (env * wv.peakOpacity).toFixed(3);
        wv.el.style.transform =
          `translate3d(${curXPx.toFixed(1)}px, ${curYPx.toFixed(1)}px, 0) ` +
          `translate(-50%, -50%) scaleX(${wv.flip}) rotate(${wv.tiltDeg.toFixed(1)}deg)`;
      }

      // Independent random-interval wave spawner (strictly capped at MAX_ACTIVE_WAVES = 5 per sea)
      if (activeCount < MAX_ACTIVE_WAVES) {
        sea.nextWaveInMs -= dtMs;
        if (sea.nextWaveInMs <= 0) {
          const idleSlot = sea.waves.find((s) => !s.active);
          if (idleSlot) {
            activateWaveSlot(idleSlot, sea.waves, 0);
            activeCount++;
          }
          sea.nextWaveInMs = nextWaveSpawnDelay(activeCount);
        }
      } else {
        // Once all 5 slots are active, wait a fresh random beat after one finishes
        sea.nextWaveInMs = Math.max(sea.nextWaveInMs, 800 + Math.random() * 1400);
      }
    }

    function createBuoys(w, h) {
      const cell = w / 20;
      const count = w < 360 ? 2 : 3;
      const out = [];
      const styles = ['red', 'yellow', 'green'];
      const minSep = w * 0.28;

      for (let i = 0; i < count; i++) {
        let bx = w * 0.5;
        let by = h * 0.5;
        for (let tries = 0; tries < 25; tries++) {
          const cx = cell * 2 + Math.random() * Math.max(10, w - cell * 4);
          const cy = cell * 2 + Math.random() * Math.max(10, h - cell * 4);
          const ok = out.every((b) => Math.hypot(b.x - cx, b.y - cy) >= minSep);
          bx = cx;
          by = cy;
          if (ok) break;
        }
        out.push({
          x: bx,
          y: by,
          kind: styles[i % styles.length],
          phase: Math.random() * Math.PI * 2,
          blinkPeriod: 2400 + i * 750,
          blinkOffset: Math.random() * 2400
        });
      }
      return out;
    }

    const seas = list.map((canvas, idx) => ({
      canvas,
      ctx: canvas.getContext('2d'),
      wavesLayer: null,
      w: 0,
      h: 0,
      dpr: 1,
      waves: [],
      nextWaveInMs: 1200 + idx * 900,
      buoys: [],
      creature: null,
      nextCreatureAt: 5500 + idx * 8000 + Math.random() * 9000
    }));

    function resizeSea(sea) {
      ensureWaveGifLayer(sea);
      const rect = sea.canvas.parentElement
        ? sea.canvas.parentElement.getBoundingClientRect()
        : { width: 0, height: 0 };
      if (rect.width <= 4 || rect.height <= 4) return;
      const dpr = lowPower ? 1 : Math.min(global.devicePixelRatio || 1, 1.5);
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (sea.w === w && sea.h === h && sea.dpr === dpr) return;

      sea.w = w;
      sea.h = h;
      sea.dpr = dpr;
      sea.canvas.width = Math.floor(w * dpr);
      sea.canvas.height = Math.floor(h * dpr);
      sea.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      sea.buoys = createBuoys(w, h);
    }

    function resize() {
      for (let i = 0; i < seas.length; i++) {
        resizeSea(seas[i]);
      }
    }

    function spawnCreature(sea) {
      if (sea.w < 120 || sea.h < 120) return;
      const kind = Math.random() < 0.56 ? 'dolphin' : 'whale';
      const pad = Math.max(42, sea.w * 0.14);
      const x = pad + Math.random() * Math.max(10, sea.w - pad * 2);
      const y = pad + Math.random() * Math.max(10, sea.h - pad * 2);
      const dir = Math.random() < 0.5 ? 1 : -1;
      const scale = Math.max(0.75, Math.min(1.45, sea.w / 430));

      sea.creature = {
        kind,
        x,
        y,
        dir,
        scale,
        age: 0,
        duration: kind === 'dolphin' ? 5400 : 10800
      };
    }

    /**
     * Draws an authentic 19th-century maritime buoy matching the Classic sailing era:
     *  - 'red'    -> Iron-hooped weathered oak cask buoy with spar pole & fluttering crimson pennant
     *  - 'yellow' -> Riveted bronze/iron Bell Buoy with wrought-iron belfry & swinging antique brass bell
     *  - 'green'  -> Tarred-oak & oxidized-brass channel buoy with warm flickering oil-lamp lantern
     */
    function drawClassicBuoy(ctx, b, cellSize, elapsedMs) {
      const s = Math.max(0.55, Math.min(1.18, cellSize / 24));
      const bobY = Math.sin(elapsedMs * 0.0024 + b.phase) * 1.9 * s;
      const tilt = Math.sin(elapsedMs * 0.0018 + b.phase * 1.4) * 0.16;
      const rippleP = ((elapsedMs * 0.0004 + b.phase) % 1 + 1) % 1;

      ctx.save();
      ctx.translate(b.x, b.y);

      // Concentric surface water ripple
      ctx.beginPath();
      ctx.ellipse(0, 4 * s, (6.5 + rippleP * 13) * s, (2.5 + rippleP * 5.2) * s, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(232, 248, 255, ${(1 - rippleP) * 0.4})`;
      ctx.lineWidth = 1.15 * s;
      ctx.stroke();

      // Drop shadow on water
      ctx.beginPath();
      ctx.ellipse(1.5 * s, 4.5 * s, 7.2 * s, 3 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(4, 20, 40, 0.44)';
      ctx.fill();

      ctx.translate(0, bobY);
      ctx.rotate(tilt);

      if (b.kind === 'red') {
        // 1. Iron-Hooped Oak Cask Buoy + Wooden Spar & Fluttering Pennant
        const woodGrad = ctx.createLinearGradient(-7 * s, 0, 7 * s, 0);
        woodGrad.addColorStop(0, '#3D220E');
        woodGrad.addColorStop(0.35, '#8F5B32');
        woodGrad.addColorStop(0.7, '#6B3F1E');
        woodGrad.addColorStop(1, '#2E1708');

        // Bulging oak barrel body
        ctx.beginPath();
        ctx.moveTo(-6.4 * s, 3.4 * s);
        ctx.quadraticCurveTo(-7.6 * s, 0.2 * s, -5.6 * s, -3.2 * s);
        ctx.quadraticCurveTo(0, -4.4 * s, 5.6 * s, -3.2 * s);
        ctx.quadraticCurveTo(7.6 * s, 0.2 * s, 6.4 * s, 3.4 * s);
        ctx.quadraticCurveTo(0, 5.4 * s, -6.4 * s, 3.4 * s);
        ctx.closePath();
        ctx.fillStyle = woodGrad;
        ctx.fill();
        ctx.strokeStyle = 'rgba(22, 11, 4, 0.8)';
        ctx.lineWidth = 0.9 * s;
        ctx.stroke();

        // Blackened wrought-iron barrel hoops
        ctx.strokeStyle = '#1E242B';
        ctx.lineWidth = 1.35 * s;
        ctx.beginPath();
        ctx.moveTo(-6.5 * s, 1.4 * s);
        ctx.quadraticCurveTo(0, 2.7 * s, 6.5 * s, 1.4 * s);
        ctx.moveTo(-6.1 * s, -1.5 * s);
        ctx.quadraticCurveTo(0, -0.3 * s, 6.1 * s, -1.5 * s);
        ctx.stroke();

        // Oak spar mast + fluttering weathered crimson/gold maritime pennant
        ctx.strokeStyle = '#4A2B13';
        ctx.lineWidth = 1.5 * s;
        ctx.beginPath();
        ctx.moveTo(0, -3.4 * s);
        ctx.lineTo(0, -13.2 * s);
        ctx.stroke();

        const flutter = Math.sin(elapsedMs * 0.0055 + b.phase) * 1.4 * s;
        ctx.beginPath();
        ctx.moveTo(0.6 * s, -12.6 * s);
        ctx.quadraticCurveTo(4.6 * s, -12.9 * s + flutter * 0.6, 8.8 * s, -11.4 * s + flutter);
        ctx.lineTo(6.6 * s, -10.3 * s + flutter * 0.8);
        ctx.lineTo(8.5 * s, -9.1 * s + flutter);
        ctx.quadraticCurveTo(4.2 * s, -9.6 * s + flutter * 0.4, 0.6 * s, -9.2 * s);
        ctx.closePath();
        ctx.fillStyle = '#B91C1C';
        ctx.fill();
        ctx.strokeStyle = '#F3CF78';
        ctx.lineWidth = 0.6 * s;
        ctx.stroke();
      } else if (b.kind === 'yellow') {
        // 2. 19th-Century Riveted Iron & Antique Brass Bell Buoy
        const ironGrad = ctx.createLinearGradient(-7 * s, 0, 7 * s, 0);
        ironGrad.addColorStop(0, '#26292E');
        ironGrad.addColorStop(0.35, '#686E75');
        ironGrad.addColorStop(0.72, '#43484F');
        ironGrad.addColorStop(1, '#1A1D21');

        // Wide low riveted iron hull float with oxidized bronze rim
        ctx.beginPath();
        ctx.moveTo(-7.2 * s, 3.2 * s);
        ctx.quadraticCurveTo(0, 5.6 * s, 7.2 * s, 3.2 * s);
        ctx.lineTo(5.6 * s, -1.6 * s);
        ctx.quadraticCurveTo(0, -3.2 * s, -5.6 * s, -1.6 * s);
        ctx.closePath();
        ctx.fillStyle = ironGrad;
        ctx.fill();
        ctx.strokeStyle = '#14171A';
        ctx.lineWidth = 0.9 * s;
        ctx.stroke();

        // Aged copper/brass band
        ctx.strokeStyle = '#C99642';
        ctx.lineWidth = 1.4 * s;
        ctx.beginPath();
        ctx.moveTo(-6.2 * s, 0.8 * s);
        ctx.quadraticCurveTo(0, 2.2 * s, 6.2 * s, 0.8 * s);
        ctx.stroke();

        // Arched wrought-iron belfry frame
        ctx.strokeStyle = '#2B3036';
        ctx.lineWidth = 1.3 * s;
        ctx.beginPath();
        ctx.moveTo(-4.4 * s, -1.6 * s);
        ctx.quadraticCurveTo(-4.2 * s, -11.2 * s, 0, -11.8 * s);
        ctx.quadraticCurveTo(4.2 * s, -11.2 * s, 4.4 * s, -1.6 * s);
        ctx.stroke();

        // Swinging antique gleaming brass ship's bell inside the arch
        const bellSwing = -tilt * 1.45;
        ctx.save();
        ctx.translate(0, -10.5 * s);
        ctx.rotate(bellSwing);
        const bellGrad = ctx.createLinearGradient(-3 * s, 0, 3 * s, 0);
        bellGrad.addColorStop(0, '#8A5E18');
        bellGrad.addColorStop(0.4, '#F7D774');
        bellGrad.addColorStop(0.8, '#C88D2A');
        bellGrad.addColorStop(1, '#6E4810');
        ctx.beginPath();
        ctx.moveTo(-1.4 * s, 0.5 * s);
        ctx.quadraticCurveTo(-2.2 * s, 3.6 * s, -3.5 * s, 5.4 * s);
        ctx.lineTo(3.5 * s, 5.4 * s);
        ctx.quadraticCurveTo(2.2 * s, 3.6 * s, 1.4 * s, 0.5 * s);
        ctx.closePath();
        ctx.fillStyle = bellGrad;
        ctx.fill();
        ctx.strokeStyle = '#3E2708';
        ctx.lineWidth = 0.7 * s;
        ctx.stroke();
        // Bell clapper dot
        ctx.beginPath();
        ctx.arc(0, 5.8 * s, 0.9 * s, 0, Math.PI * 2);
        ctx.fillStyle = '#3E2708';
        ctx.fill();
        ctx.restore();
      } else {
        // 3. 19th-Century Tarred-Oak & Brass Oil-Lantern Channel Buoy
        const hullGrad = ctx.createLinearGradient(-6 * s, 0, 6 * s, 0);
        hullGrad.addColorStop(0, '#2A180B');
        hullGrad.addColorStop(0.35, '#784824');
        hullGrad.addColorStop(0.75, '#4F2D14');
        hullGrad.addColorStop(1, '#211207');

        ctx.beginPath();
        ctx.moveTo(-6.2 * s, 3.3 * s);
        ctx.quadraticCurveTo(0, 5.5 * s, 6.2 * s, 3.3 * s);
        ctx.lineTo(4.6 * s, -2.5 * s);
        ctx.quadraticCurveTo(0, -4.0 * s, -4.6 * s, -2.5 * s);
        ctx.closePath();
        ctx.fillStyle = hullGrad;
        ctx.fill();
        ctx.strokeStyle = '#1B0E05';
        ctx.lineWidth = 0.9 * s;
        ctx.stroke();

        // Brass collar + wrought-iron oil-lantern cage
        ctx.fillStyle = '#C99642';
        ctx.fillRect(-4.4 * s, -2.4 * s, 8.8 * s, 1.5 * s);

        ctx.strokeStyle = '#2B2118';
        ctx.lineWidth = 1.15 * s;
        ctx.beginPath();
        ctx.moveTo(-2.8 * s, -2.5 * s);
        ctx.lineTo(-1.8 * s, -10.2 * s);
        ctx.moveTo(2.8 * s, -2.5 * s);
        ctx.lineTo(1.8 * s, -10.2 * s);
        ctx.moveTo(0, -2.5 * s);
        ctx.lineTo(0, -10.2 * s);
        ctx.stroke();

        // Copper lantern dome cap
        ctx.beginPath();
        ctx.moveTo(-3.2 * s, -10.2 * s);
        ctx.quadraticCurveTo(0, -13.2 * s, 3.2 * s, -10.2 * s);
        ctx.closePath();
        ctx.fillStyle = '#9C6B28';
        ctx.fill();
        ctx.strokeStyle = '#2B1B0A';
        ctx.lineWidth = 0.7 * s;
        ctx.stroke();

        // Warm, gently flickering candlelight oil-lamp glow (no harsh modern LED strobe)
        const oilFlicker = 0.68 + 0.28 * Math.sin(elapsedMs * 0.0085 + b.phase * 3.1);
        const glow = ctx.createRadialGradient(0, -7.8 * s, 0.4 * s, 0, -7.8 * s, 6.2 * s);
        glow.addColorStop(0, `rgba(255, 240, 175, ${(0.95 * oilFlicker).toFixed(3)})`);
        glow.addColorStop(0.45, `rgba(251, 146, 60, ${(0.55 * oilFlicker).toFixed(3)})`);
        glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, -7.8 * s, 6.2 * s, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, -7.8 * s, 1.35 * s, 0, Math.PI * 2);
        ctx.fillStyle = '#FEF3C7';
        ctx.fill();
      }

      // Crisp white waterline foam collar
      ctx.beginPath();
      ctx.ellipse(0, 3.8 * s, 7 * s, 2.2 * s, 0, 0, Math.PI);
      ctx.strokeStyle = 'rgba(240, 250, 255, 0.62)';
      ctx.lineWidth = 1.1 * s;
      ctx.stroke();

      ctx.restore();
    }

    /**
     * Draws a realistic bobbing steel maritime navigation buoy (Modern era) with water ripples,
     * metallic shading, cage mast, and softly blinking navigation lantern.
     */
    function drawBuoy(ctx, b, cellSize, elapsedMs) {
      if (eraStyle === 'classic') {
        drawClassicBuoy(ctx, b, cellSize, elapsedMs);
        return;
      }
      const s = Math.max(0.55, Math.min(1.15, cellSize / 24));
      const bobY = Math.sin(elapsedMs * 0.0028 + b.phase) * 1.8 * s;
      const tilt = Math.sin(elapsedMs * 0.0021 + b.phase * 1.4) * 0.14;
      const rippleP = ((elapsedMs * 0.00045 + b.phase) % 1 + 1) % 1;

      const palette =
        b.kind === 'red'
          ? { hi: '#F87171', mid: '#DC2626', lo: '#7F1D1D', light: '#FEF08A' }
          : b.kind === 'yellow'
            ? { hi: '#FDE047', mid: '#EAB308', lo: '#854D0E', light: '#FFFFFF' }
            : { hi: '#4ADE80', mid: '#16A34A', lo: '#14532D', light: '#BBF7D0' };

      ctx.save();
      ctx.translate(b.x, b.y);

      // Gentle expanding surface water ripple around buoy float
      ctx.beginPath();
      ctx.ellipse(0, 4 * s, (6 + rippleP * 13) * s, (2.5 + rippleP * 5.5) * s, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(232, 248, 255, ${(1 - rippleP) * 0.42})`;
      ctx.lineWidth = 1.2 * s;
      ctx.stroke();

      // Drop shadow on water
      ctx.beginPath();
      ctx.ellipse(1.5 * s, 4.5 * s, 6.5 * s, 2.8 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(4, 20, 40, 0.42)';
      ctx.fill();

      // Bobbing & tilting buoy body
      ctx.translate(0, bobY);
      ctx.rotate(tilt);

      // Floating steel hull drum
      const hullGrad = ctx.createLinearGradient(-6 * s, 0, 6 * s, 0);
      hullGrad.addColorStop(0, palette.lo);
      hullGrad.addColorStop(0.35, palette.hi);
      hullGrad.addColorStop(0.75, palette.mid);
      hullGrad.addColorStop(1, palette.lo);

      ctx.beginPath();
      ctx.moveTo(-6.2 * s, 3.2 * s);
      ctx.quadraticCurveTo(0, 5.4 * s, 6.2 * s, 3.2 * s);
      ctx.lineTo(5 * s, -2.2 * s);
      ctx.quadraticCurveTo(0, -3.5 * s, -5 * s, -2.2 * s);
      ctx.closePath();
      ctx.fillStyle = hullGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.lineWidth = 0.9 * s;
      ctx.stroke();

      // White reflective maritime safety band
      ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
      ctx.fillRect(-5.2 * s, -0.4 * s, 10.4 * s, 1.8 * s);

      // Steel lattice beacon tower
      ctx.strokeStyle = palette.mid;
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(-3 * s, -2.4 * s);
      ctx.lineTo(-1.1 * s, -10.5 * s);
      ctx.moveTo(3 * s, -2.4 * s);
      ctx.lineTo(1.1 * s, -10.5 * s);
      ctx.moveTo(-2.1 * s, -6.2 * s);
      ctx.lineTo(2.1 * s, -6.2 * s);
      ctx.stroke();

      // Top lantern cap + periodic soft beacon blink
      ctx.fillStyle = '#334155';
      ctx.fillRect(-2 * s, -11.5 * s, 4 * s, 1.6 * s);

      const blinkPhase = ((elapsedMs + b.blinkOffset) % b.blinkPeriod) / b.blinkPeriod;
      const isLit = blinkPhase < 0.22;
      if (isLit) {
        const glow = ctx.createRadialGradient(0, -12.2 * s, 0.5 * s, 0, -12.2 * s, 7 * s);
        glow.addColorStop(0, palette.light);
        glow.addColorStop(0.45, 'rgba(254, 240, 138, 0.55)');
        glow.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, -12.2 * s, 7 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(0, -12.2 * s, 1.5 * s, 0, Math.PI * 2);
      ctx.fillStyle = isLit ? '#FFFFFF' : 'rgba(226, 232, 240, 0.55)';
      ctx.fill();

      // Crisp white foam ring right at the waterline
      ctx.beginPath();
      ctx.ellipse(0, 3.6 * s, 6.8 * s, 2.2 * s, 0, 0, Math.PI);
      ctx.strokeStyle = 'rgba(240, 250, 255, 0.65)';
      ctx.lineWidth = 1.1 * s;
      ctx.stroke();

      ctx.restore();
    }

    /**
     * Richly shaded photorealistic breaching dolphin with wet specular sheen,
     * counter-shaded pale belly, water splash spray droplets & concentric rings.
     */
    function drawDolphin(ctx, cr) {
      const p = cr.age / cr.duration;
      const s = cr.scale;

      ctx.save();
      ctx.translate(cr.x, cr.y);

      // Launch & re-entry foaming splash rings
      if (p < 0.55) {
        const rp = p / 0.55;
        ctx.beginPath();
        ctx.ellipse(-20 * cr.dir * s, 5 * s, (5 + rp * 20) * s, (2 + rp * 8) * s, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(235, 250, 255, ${(1 - rp) * 0.55})`;
        ctx.lineWidth = 1.6 * s;
        ctx.stroke();
      }
      if (p > 0.48) {
        const rp = (p - 0.48) / 0.52;
        ctx.beginPath();
        ctx.ellipse(22 * cr.dir * s, 5 * s, (4 + rp * 24) * s, (2 + rp * 9) * s, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(240, 252, 255, ${(1 - rp) * 0.62})`;
        ctx.lineWidth = 1.8 * s;
        ctx.stroke();

        // Re-entry water spray droplets
        if (rp < 0.55) {
          const sp = rp / 0.55;
          ctx.fillStyle = `rgba(248, 253, 255, ${(1 - sp) * 0.72})`;
          for (let d = -2; d <= 2; d++) {
            const sx = (22 * cr.dir + d * 4.5 * sp) * s;
            const sy = (4 - Math.sin(sp * Math.PI) * (9 - Math.abs(d) * 2)) * s;
            ctx.beginPath();
            ctx.arc(sx, sy, 1.3 * s, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Parabolic breach body
      if (p >= 0.08 && p <= 0.84) {
        const u = (p - 0.08) / 0.76;
        const dx = (-22 + u * 44) * cr.dir * s;
        const dy = -Math.sin(u * Math.PI) * 21 * s;
        const pitch = Math.cos(u * Math.PI) * -0.72 * cr.dir;
        const alpha = Math.min(1, Math.sin(u * Math.PI) * 1.45) * 0.82;

        // Soft underwater shadow
        ctx.beginPath();
        ctx.ellipse(dx, 6 * s, 11 * s, 3.6 * s, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(4, 24, 48, ${alpha * 0.4})`;
        ctx.fill();

        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(pitch);
        ctx.scale(cr.dir * s, s);
        ctx.globalAlpha = alpha;

        // Realistic counter-shaded marine-slate back to silver-white belly gradient
        const bodyGrad = ctx.createLinearGradient(0, -10, 0, 5);
        bodyGrad.addColorStop(0, '#1E3A54');
        bodyGrad.addColorStop(0.36, '#4E7A9C');
        bodyGrad.addColorStop(0.66, '#93B8D2');
        bodyGrad.addColorStop(1, '#E2F1FA');

        ctx.beginPath();
        ctx.moveTo(16, 0.5); // Sleek bottlenose rostrum
        ctx.quadraticCurveTo(11, -3.5, 4, -5.8); // Melon forehead
        ctx.quadraticCurveTo(0, -11.5, -4.5, -10.5); // Swept falcate dorsal fin
        ctx.quadraticCurveTo(-2.8, -5.4, -8, -3.4); // Tapered peduncle
        ctx.lineTo(-16, -5.4); // Upper tail fluke
        ctx.lineTo(-13, 0);
        ctx.lineTo(-16, 5.2); // Lower tail fluke
        ctx.quadraticCurveTo(-7, 3.5, 2, 3.6); // Silver belly
        ctx.quadraticCurveTo(10, 3.2, 16, 0.5);
        ctx.closePath();
        ctx.fillStyle = bodyGrad;
        ctx.fill();

        // Pectoral flipper
        ctx.beginPath();
        ctx.moveTo(4, 2.2);
        ctx.quadraticCurveTo(0, 7.5, -3.5, 6.2);
        ctx.quadraticCurveTo(-1, 3.5, 1, 2.4);
        ctx.closePath();
        ctx.fillStyle = '#335978';
        ctx.fill();

        // Wet sunlit specular highlight along dorsal ridge
        ctx.beginPath();
        ctx.moveTo(10, -2.5);
        ctx.quadraticCurveTo(3, -5.2, -5, -3.5);
        ctx.strokeStyle = 'rgba(240, 250, 255, 0.65)';
        ctx.lineWidth = 1.3;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.restore();
      }

      ctx.restore();
    }

    /**
     * Richly shaded photorealistic surfacing whale: submerged silhouette gliding
     * below the swells, gleaming wet back with mist spout, and sculpted diving fluke.
     */
    function drawWhale(ctx, cr) {
      const p = cr.age / cr.duration;
      const s = cr.scale;

      ctx.save();
      ctx.translate(cr.x, cr.y);

      const driftX = (-16 + p * 32) * cr.dir * s;
      const shadowAlpha = Math.sin(p * Math.PI) * 0.34;

      ctx.save();
      ctx.translate(driftX, 0);
      ctx.scale(cr.dir * s, s);

      // Deep submerged whale shadow beneath the ocean texture
      const subGrad = ctx.createRadialGradient(0, 2, 4, 0, 2, 28);
      subGrad.addColorStop(0, `rgba(4, 22, 46, ${shadowAlpha})`);
      subGrad.addColorStop(1, 'rgba(4, 22, 46, 0)');
      ctx.fillStyle = subGrad;
      ctx.beginPath();
      ctx.ellipse(0, 2, 28, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Gleaming wet whale back surfacing + foaming waterline + realistic misty blow spout
      if (p >= 0.14 && p <= 0.64) {
        const u = (p - 0.14) / 0.5;
        const alpha = Math.min(1, Math.sin(u * Math.PI) * 1.4) * 0.72;

        const backGrad = ctx.createLinearGradient(0, -9, 0, 5);
        backGrad.addColorStop(0, '#4E708B');
        backGrad.addColorStop(0.35, '#223D57');
        backGrad.addColorStop(1, '#0F2338');

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(-17, 3);
        ctx.quadraticCurveTo(2, -9.5, 19, 1.5);
        ctx.quadraticCurveTo(2, 5.2, -17, 3);
        ctx.closePath();
        ctx.fillStyle = backGrad;
        ctx.fill();

        // Wet sunlit sheen along whale spine & seafoam collar
        ctx.beginPath();
        ctx.moveTo(-9, -1.8);
        ctx.quadraticCurveTo(3, -6.8, 13, -1.5);
        ctx.strokeStyle = 'rgba(218, 240, 255, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.ellipse(1, 3.2, 18, 3.5, 0, 0, Math.PI);
        ctx.strokeStyle = 'rgba(240, 252, 255, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();

        // V-shaped realistic ocean mist blow-spout
        if (u > 0.16 && u < 0.8) {
          const sp = (u - 0.16) / 0.64;
          const spAlpha = Math.sin(sp * Math.PI) * 0.62;
          const h = 6 + sp * 17;
          ctx.strokeStyle = `rgba(242, 251, 255, ${spAlpha})`;
          ctx.lineWidth = 1.8;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(11, -3.2);
          ctx.quadraticCurveTo(11.5, -3 - h, 5.5, -3 - h * 0.92);
          ctx.moveTo(11, -3.2);
          ctx.quadraticCurveTo(12.5, -3 - h, 17.5, -3 - h * 0.88);
          ctx.stroke();

          // Soft vapor cloud at apex
          ctx.fillStyle = `rgba(245, 253, 255, ${spAlpha * 0.48})`;
          ctx.beginPath();
          ctx.arc(6.5, -3 - h * 0.92, 3.5 * sp + 1.5, 0, Math.PI * 2);
          ctx.arc(16.5, -3 - h * 0.88, 3.5 * sp + 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Sculpted diving whale tail fluke with wet sheen & concentric dive ring
      if (p >= 0.56 && p <= 0.97) {
        const u = (p - 0.56) / 0.41;
        const alpha = Math.min(1, Math.sin(u * Math.PI) * 1.4) * 0.76;
        const lift = Math.sin(u * Math.PI) * 16;

        ctx.save();
        ctx.globalAlpha = alpha;
        const flukeGrad = ctx.createLinearGradient(-28, 2 - lift * 1.2, -3, 3);
        flukeGrad.addColorStop(0, '#5A7D99');
        flukeGrad.addColorStop(0.5, '#1D3750');
        flukeGrad.addColorStop(1, '#0E1F33');

        ctx.beginPath();
        ctx.moveTo(-12, 2.5);
        ctx.lineTo(-14.5, 2 - lift * 0.78);
        ctx.quadraticCurveTo(-24, 2 - lift * 1.2, -28, 2 - lift * 0.82);
        ctx.quadraticCurveTo(-20, 2 - lift * 0.52, -14.5, 2 - lift * 0.42);
        ctx.quadraticCurveTo(-9, 2 - lift * 0.52, -2, 2 - lift * 0.84);
        ctx.quadraticCurveTo(-5.5, 2 - lift * 1.2, -14.5, 2 - lift * 0.78);
        ctx.closePath();
        ctx.fillStyle = flukeGrad;
        ctx.fill();
        ctx.restore();

        // Dive ripple
        ctx.beginPath();
        ctx.ellipse(-14.5, 3.5, 6 + u * 21, 2.5 + u * 8, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(235, 250, 255, ${(1 - u) * 0.52})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      ctx.restore();
      ctx.restore();
    }

    function updateAndDrawSea(sea, dtMs, elapsedMs) {
      if (sea.w <= 4 || sea.h <= 4) {
        resizeSea(sea);
        if (sea.w <= 4) return;
      }
      const ctx = sea.ctx;
      const cellSize = sea.w / 20;
      ctx.clearRect(0, 0, sea.w, sea.h);

      // 1. 5 realistic animated wave.gif whitecaps (1-2 squares wide) drifting at random spots
      updateWaveGifSlots(sea, dtMs);

      // 2. Floating maritime navigation buoys (bobbing gently with blinking beacons)
      for (let i = 0; i < sea.buoys.length; i++) {
        drawBuoy(ctx, sea.buoys[i], cellSize, elapsedMs);
      }

      // 3. Occasional random dolphin or whale (completely independent of ship locations)
      if (!sea.creature && elapsedMs >= sea.nextCreatureAt) {
        spawnCreature(sea);
      }
      if (sea.creature) {
        sea.creature.age += dtMs;
        if (sea.creature.age >= sea.creature.duration) {
          sea.creature = null;
          sea.nextCreatureAt = elapsedMs + 11000 + Math.random() * 13000;
        } else if (sea.creature.kind === 'dolphin') {
          drawDolphin(ctx, sea.creature);
        } else {
          drawWhale(ctx, sea.creature);
        }
      }
    }

    const originTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

    function tick(now) {
      if (!running) return;
      if (paused) {
        lastFrameTime = now;
        rafId = null;
        return;
      }
      const dtMs = now - lastFrameTime;
      if (dtMs >= FRAME_STEP_MS) {
        lastFrameTime = now;
        const clampedDt = Math.min(120, dtMs);
        const elapsedMs = now - originTime;
        for (let i = 0; i < seas.length; i++) {
          if (seas[i].canvas.offsetParent !== null) {
            updateAndDrawSea(seas[i], clampedDt, elapsedMs);
          }
        }
      }
      rafId = global.requestAnimationFrame(tick);
    }

    function setPaused(flag) {
      const next = Boolean(flag);
      if (next === paused) return;
      paused = next;
      if (!paused && running && rafId === null) {
        lastFrameTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
        rafId = global.requestAnimationFrame(tick);
      }
    }

    function start() {
      if (running) return;
      running = true;
      resize();
      lastFrameTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (!paused) {
        rafId = global.requestAnimationFrame(tick);
      }
    }

    function stop() {
      running = false;
      if (rafId !== null) {
        global.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function setStyle(style) {
      eraStyle = style === 'modern' ? 'modern' : 'classic';
      return eraStyle;
    }

    function getStyle() {
      return eraStyle;
    }

    return { resize, start, stop, setPaused, setStyle, getStyle };
  }

  /**
   * Single-canvas RGBA fire sprite-atlas renderer for Salvo 20x20.
   * Replaces up to 33 simultaneous animated WebP DOM <img> decoders with ONE
   * pre-decoded 16-frame WebP atlas blitted via Canvas2D drawImage at ~18 FPS,
   * automatically sleeping completely (0 rAF overhead) whenever no cells are burning!
   */
  function createFireAtlasController(canvases) {
    const list = (canvases || []).filter(Boolean);
    const noop = { resize() {}, setFlames() {}, addFlame() {}, clearFlames() {}, stop() {}, getFlameCount() { return 0; } };
    if (list.length === 0) return noop;

    const lowPower = detectLowPowerDevice();
    const NUM_FRAMES = 16;
    const FRAME_MS = lowPower ? 66 : 55; // ~15-18 FPS smooth volumetric fire flicker

    let atlasImg = null;
    let atlasReady = false;
    let frameW = 64;
    let frameH = 73;

    const boards = {
      1: list[0] ? { canvas: list[0], ctx: list[0].getContext('2d'), w: 0, h: 0, dpr: 1, flames: new Map() } : null,
      2: list[1] ? { canvas: list[1], ctx: list[1].getContext('2d'), w: 0, h: 0, dpr: 1, flames: new Map() } : null
    };

    let rafId = null;
    let lastDrawTime = 0;
    const originTime = typeof performance !== 'undefined' ? performance.now() : Date.now();

    function totalFlameCount() {
      return (boards[1] ? boards[1].flames.size : 0) + (boards[2] ? boards[2].flames.size : 0);
    }

    function resizeBoard(b) {
      if (!b || !b.canvas) return;
      const rect = b.canvas.parentElement
        ? b.canvas.parentElement.getBoundingClientRect()
        : { width: 0, height: 0 };
      if (rect.width <= 4 || rect.height <= 4) return;
      const dpr = lowPower ? 1 : Math.min(global.devicePixelRatio || 1, 1.5);
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (b.w === w && b.h === h && b.dpr === dpr) return;
      b.w = w;
      b.h = h;
      b.dpr = dpr;
      b.canvas.width = Math.floor(w * dpr);
      b.canvas.height = Math.floor(h * dpr);
      b.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function resize() {
      resizeBoard(boards[1]);
      resizeBoard(boards[2]);
      if (totalFlameCount() > 0) {
        drawAll(typeof performance !== 'undefined' ? performance.now() : Date.now());
      }
    }

    function drawBoard(b, baseFrame) {
      if (!b || !b.ctx) return;
      if (b.w <= 4 || b.h <= 4) {
        resizeBoard(b);
        if (b.w <= 4) return;
      }
      const ctx = b.ctx;
      ctx.clearRect(0, 0, b.w, b.h);
      if (b.flames.size === 0 || !atlasReady || !atlasImg || typeof ctx.drawImage !== 'function') return;

      const cell = b.w / 20;
      const canDraw = b.canvas.offsetParent !== null;
      if (!canDraw) return;

      b.flames.forEach((f) => {
        const fi = (baseFrame + f.phase) & 15;
        const sx = fi * frameW;
        const cx = (f.col + 0.5) * cell;
        const cy = (f.row + 0.5) * cell;
        const dw = cell * (f.sunk ? 1.0 : 0.9);
        const dh = cell * (f.sunk ? 1.2 : 1.06);
        const dx = cx - dw * 0.5;
        const dy = cy - dh * (f.sunk ? 0.66 : 0.62);
        ctx.drawImage(atlasImg, sx, 0, frameW, frameH, dx, dy, dw, dh);
      });
    }

    function drawAll(now) {
      const baseFrame = Math.floor((now - originTime) / FRAME_MS) & 15;
      drawBoard(boards[1], baseFrame);
      drawBoard(boards[2], baseFrame);
    }

    if (typeof Image !== 'undefined') {
      atlasImg = new Image();
      atlasImg.decoding = 'async';
      atlasImg.onload = () => {
        atlasReady = atlasImg.naturalWidth >= NUM_FRAMES && atlasImg.naturalHeight > 0;
        if (atlasReady) {
          frameW = atlasImg.naturalWidth / NUM_FRAMES;
          frameH = atlasImg.naturalHeight;
          if (totalFlameCount() > 0) {
            drawAll(typeof performance !== 'undefined' ? performance.now() : Date.now());
          }
        }
      };
      atlasImg.src = 'assets/fire-atlas.webp';
    }

    function tick(now) {
      if (totalFlameCount() === 0) {
        rafId = null;
        return;
      }
      if (now - lastDrawTime >= FRAME_MS) {
        lastDrawTime = now;
        drawAll(now);
      }
      rafId = global.requestAnimationFrame(tick);
    }

    function ensureLoop() {
      const count = totalFlameCount();
      if (count > 0 && rafId === null) {
        lastDrawTime = 0;
        rafId = global.requestAnimationFrame(tick);
      } else if (count === 0 && rafId !== null) {
        global.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function setFlames(playerId, listOfCells) {
      const b = boards[playerId];
      if (!b) return;
      b.flames.clear();
      if (Array.isArray(listOfCells)) {
        for (let i = 0; i < listOfCells.length; i++) {
          const item = listOfCells[i];
          const key = `${item.row},${item.col}`;
          b.flames.set(key, {
            row: item.row,
            col: item.col,
            sunk: Boolean(item.sunk),
            phase: (item.row * 7 + item.col * 13) & 15
          });
        }
      }
      if (b.flames.size === 0 && b.ctx && b.w > 0) {
        b.ctx.clearRect(0, 0, b.w, b.h);
      } else {
        drawBoard(b, Math.floor(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - originTime) / FRAME_MS) & 15);
      }
      ensureLoop();
    }

    function addFlame(playerId, row, col, sunk) {
      const b = boards[playerId];
      if (!b) return;
      const key = `${row},${col}`;
      b.flames.set(key, {
        row,
        col,
        sunk: Boolean(sunk),
        phase: (row * 7 + col * 13) & 15
      });
      drawBoard(b, Math.floor(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - originTime) / FRAME_MS) & 15);
      ensureLoop();
    }

    function clearFlames(playerId) {
      setFlames(playerId, []);
    }

    function stop() {
      if (rafId !== null) {
        global.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    return { resize, setFlames, addFlame, clearFlames, stop, getFlameCount: totalFlameCount };
  }

  const SalvoSeaFX = {
    createSeaAmbientController,
    createFireAtlasController
  };

  global.Battleship = global.Battleship || {};
  global.Battleship.SalvoSeaFX = SalvoSeaFX;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SalvoSeaFX;
  }
})(typeof window !== 'undefined' ? window : globalThis);
