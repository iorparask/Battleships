(function (global) {
  'use strict';

  /**
   * Subtle ambient living-ocean renderer for New Battleships (20x20 Salvo).
   * Draws gentle drifting wavelets and occasional decorative dolphins / whales
   * strictly beneath ships, pegs, and plot pins — completely independent of shipGrid.
   */
  function createSeaAmbientController(canvases) {
    const list = (canvases || []).filter(Boolean);
    if (list.length === 0) {
      return { resize() {}, start() {}, stop() {} };
    }

    let rafId = null;
    let running = false;
    let lastFrameTime = 0;

    function makeWave(w, h, randomPhase) {
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        len: 12 + Math.random() * 20,
        amp: 1.4 + Math.random() * 1.8,
        speed: 4 + Math.random() * 6,
        phase: randomPhase ? Math.random() * Math.PI * 2 : 0,
        life: 0,
        maxLife: 4500 + Math.random() * 5500,
        maxAlpha: 0.12 + Math.random() * 0.15
      };
    }

    const seas = list.map((canvas, idx) => ({
      canvas,
      ctx: canvas.getContext('2d'),
      w: 0,
      h: 0,
      dpr: 1,
      waves: [],
      creature: null,
      // Stagger initial wildlife sighting cleanly across the two seas (8-19s)
      nextCreatureAt: 7000 + idx * 9000 + Math.random() * 11000
    }));

    function resizeSea(sea) {
      const rect = sea.canvas.parentElement
        ? sea.canvas.parentElement.getBoundingClientRect()
        : { width: 0, height: 0 };
      if (rect.width <= 4 || rect.height <= 4) return;
      const dpr = Math.min(global.devicePixelRatio || 1, 2);
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (sea.w === w && sea.h === h && sea.dpr === dpr) return;

      sea.w = w;
      sea.h = h;
      sea.dpr = dpr;
      sea.canvas.width = Math.floor(w * dpr);
      sea.canvas.height = Math.floor(h * dpr);
      sea.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Seed subtle wavelets proportional to board dimensions
      const count = w < 380 ? 22 : 34;
      sea.waves = [];
      for (let i = 0; i < count; i++) {
        const wv = makeWave(w, h, true);
        wv.life = Math.random() * wv.maxLife;
        sea.waves.push(wv);
      }
    }

    function resize() {
      for (let i = 0; i < seas.length; i++) {
        resizeSea(seas[i]);
      }
    }

    function spawnCreature(sea) {
      if (sea.w < 120 || sea.h < 120) return;
      const kind = Math.random() < 0.58 ? 'dolphin' : 'whale';
      const pad = Math.max(36, sea.w * 0.14);
      const x = pad + Math.random() * Math.max(10, sea.w - pad * 2);
      const y = pad + Math.random() * Math.max(10, sea.h - pad * 2);
      const dir = Math.random() < 0.5 ? 1 : -1;
      const scale = Math.max(0.65, Math.min(1.25, sea.w / 460));

      sea.creature = {
        kind,
        x,
        y,
        dir,
        scale,
        age: 0,
        duration: kind === 'dolphin' ? 2300 : 4700
      };
    }

    function drawDolphin(ctx, cr) {
      const p = cr.age / cr.duration; // 0..1
      const s = cr.scale;

      ctx.save();
      ctx.translate(cr.x, cr.y);

      // Entry & exit water ripples
      if (p < 0.55) {
        const rp = p / 0.55;
        ctx.beginPath();
        ctx.ellipse(-18 * cr.dir * s, 4 * s, (6 + rp * 18) * s, (2.5 + rp * 7) * s, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(220, 245, 255, ${(1 - rp) * 0.34})`;
        ctx.lineWidth = 1.4 * s;
        ctx.stroke();
      }
      if (p > 0.48) {
        const rp = (p - 0.48) / 0.52;
        ctx.beginPath();
        ctx.ellipse(20 * cr.dir * s, 4 * s, (5 + rp * 20) * s, (2 + rp * 8) * s, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(225, 247, 255, ${(1 - rp) * 0.38})`;
        ctx.lineWidth = 1.5 * s;
        ctx.stroke();
      }

      // Graceful parabolic breach arc across p in [0.08 .. 0.82]
      if (p >= 0.08 && p <= 0.82) {
        const u = (p - 0.08) / 0.74;
        const dx = (-20 + u * 40) * cr.dir * s;
        const dy = -Math.sin(u * Math.PI) * 18 * s;
        const pitch = Math.cos(u * Math.PI) * -0.68 * cr.dir;
        const alpha = Math.sin(u * Math.PI) * 0.55;

        // Soft shadow on water below dolphin
        ctx.beginPath();
        ctx.ellipse(dx, 5 * s, 9 * s, 3 * s, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(6, 28, 52, ${alpha * 0.38})`;
        ctx.fill();

        ctx.save();
        ctx.translate(dx, dy);
        ctx.rotate(pitch);
        ctx.scale(cr.dir * s, s);

        // Sleek dolphin silhouette (rostrum, arched back, curved dorsal fin, forked fluke)
        ctx.beginPath();
        ctx.moveTo(14, 0); // Snout
        ctx.quadraticCurveTo(9, -4.5, 2, -5.5); // Forehead
        ctx.quadraticCurveTo(-1, -10, -4.5, -9.5); // Dorsal fin tip
        ctx.quadraticCurveTo(-3, -5, -7, -3.2); // Back toward tail
        ctx.lineTo(-14, -4.5); // Upper fluke
        ctx.lineTo(-11.5, 0);
        ctx.lineTo(-14, 4.5); // Lower fluke
        ctx.quadraticCurveTo(-6, 3.2, 2, 3.2); // Belly
        ctx.quadraticCurveTo(9, 2.8, 14, 0);
        ctx.closePath();
        ctx.fillStyle = `rgba(170, 214, 240, ${alpha})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(24, 66, 104, ${alpha * 0.7})`;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
    }

    function drawWhale(ctx, cr) {
      const p = cr.age / cr.duration; // 0..1
      const s = cr.scale;

      ctx.save();
      ctx.translate(cr.x, cr.y);

      // Slow drifting underwater shadow beneath the surface throughout [0..1]
      const shadowAlpha = Math.sin(p * Math.PI) * 0.24;
      const driftX = (-14 + p * 28) * cr.dir * s;
      ctx.save();
      ctx.translate(driftX, 0);
      ctx.scale(cr.dir * s, s);
      ctx.beginPath();
      ctx.ellipse(0, 2, 24, 8.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(7, 30, 56, ${shadowAlpha})`;
      ctx.fill();

      // Surfacing whale back + delicate misty twin water spout during [0.15 .. 0.62]
      if (p >= 0.15 && p <= 0.62) {
        const u = (p - 0.15) / 0.47;
        const backAlpha = Math.sin(u * Math.PI) * 0.46;

        // Smooth rounded whale back emerging through foam
        ctx.beginPath();
        ctx.moveTo(-14, 2);
        ctx.quadraticCurveTo(2, -7.5, 16, 1);
        ctx.quadraticCurveTo(2, 4.5, -14, 2);
        ctx.closePath();
        ctx.fillStyle = `rgba(28, 72, 112, ${backAlpha})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(215, 242, 255, ${backAlpha * 0.75})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Twin fine sea-mist spout plumes from blowhole
        if (u > 0.18 && u < 0.78) {
          const sp = (u - 0.18) / 0.6;
          const spAlpha = Math.sin(sp * Math.PI) * 0.42;
          const h = (5 + sp * 14) * 1;
          ctx.strokeStyle = `rgba(232, 248, 255, ${spAlpha})`;
          ctx.lineWidth = 1.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(9, -3);
          ctx.quadraticCurveTo(10, -3 - h, 5, -3 - h * 0.9);
          ctx.moveTo(9, -3);
          ctx.quadraticCurveTo(11, -3 - h, 15, -3 - h * 0.85);
          ctx.stroke();
        }
      }

      // Majestic whale tail fluke lifting and diving during [0.56 .. 0.96]
      if (p >= 0.56 && p <= 0.96) {
        const u = (p - 0.56) / 0.4;
        const tailAlpha = Math.sin(u * Math.PI) * 0.48;
        const lift = Math.sin(u * Math.PI) * 14;

        ctx.beginPath();
        ctx.moveTo(-12, 2);
        ctx.lineTo(-14, 2 - lift * 0.75);
        ctx.quadraticCurveTo(-23, 2 - lift * 1.15, -26, 2 - lift * 0.78);
        ctx.quadraticCurveTo(-18, 2 - lift * 0.55, -14, 2 - lift * 0.45);
        ctx.quadraticCurveTo(-10, 2 - lift * 0.55, -3, 2 - lift * 0.82);
        ctx.quadraticCurveTo(-6, 2 - lift * 1.15, -14, 2 - lift * 0.75);
        ctx.closePath();
        ctx.fillStyle = `rgba(22, 62, 100, ${tailAlpha})`;
        ctx.fill();

        // Dive ripple ring
        ctx.beginPath();
        ctx.ellipse(-14, 3, 6 + u * 18, 2.5 + u * 7, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(220, 245, 255, ${(1 - u) * 0.34})`;
        ctx.lineWidth = 1.3;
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
      ctx.clearRect(0, 0, sea.w, sea.h);

      // 1. Discreet animated wave crests & sunlit sea shimmer
      ctx.lineCap = 'round';
      for (let i = 0; i < sea.waves.length; i++) {
        const wv = sea.waves[i];
        wv.life += dtMs;
        wv.x += (wv.speed * dtMs) / 1000;
        if (wv.life >= wv.maxLife || wv.x - wv.len > sea.w) {
          sea.waves[i] = makeWave(sea.w, sea.h, false);
          continue;
        }
        const p = wv.life / wv.maxLife;
        const fade = Math.sin(p * Math.PI);
        const alpha = wv.maxAlpha * fade;
        if (alpha <= 0.01) continue;

        const bob = Math.sin(elapsedMs * 0.0018 + wv.phase) * wv.amp;
        const half = wv.len * 0.5;
        ctx.beginPath();
        ctx.moveTo(wv.x - half, wv.y + bob);
        ctx.quadraticCurveTo(wv.x - half * 0.35, wv.y - wv.amp + bob, wv.x, wv.y + bob * 0.6);
        ctx.quadraticCurveTo(wv.x + half * 0.35, wv.y + wv.amp + bob, wv.x + half, wv.y + bob);
        ctx.strokeStyle = `rgba(224, 245, 255, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      // 2. Occasional random dolphin or whale (independent of ship locations)
      if (!sea.creature && elapsedMs >= sea.nextCreatureAt) {
        spawnCreature(sea);
      }
      if (sea.creature) {
        sea.creature.age += dtMs;
        if (sea.creature.age >= sea.creature.duration) {
          sea.creature = null;
          sea.nextCreatureAt = elapsedMs + 13000 + Math.random() * 14000;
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
      // Throttle gracefully to ~24 FPS to stay ultra-light on mobile batteries
      const dtMs = now - lastFrameTime;
      if (dtMs >= 40) {
        lastFrameTime = now;
        const clampedDt = Math.min(120, dtMs);
        const elapsedMs = now - originTime;
        for (let i = 0; i < seas.length; i++) {
          // Skip hidden seas (e.g., non-active sea on portrait mobile)
          if (seas[i].canvas.offsetParent !== null) {
            updateAndDrawSea(seas[i], clampedDt, elapsedMs);
          }
        }
      }
      rafId = global.requestAnimationFrame(tick);
    }

    function start() {
      if (running) return;
      running = true;
      resize();
      lastFrameTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
      rafId = global.requestAnimationFrame(tick);
    }

    function stop() {
      running = false;
      if (rafId !== null) {
        global.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    return { resize, start, stop };
  }

  const SalvoSeaFX = {
    createSeaAmbientController
  };

  global.Battleship = global.Battleship || {};
  global.Battleship.SalvoSeaFX = SalvoSeaFX;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SalvoSeaFX;
  }
})(typeof window !== 'undefined' ? window : globalThis);
