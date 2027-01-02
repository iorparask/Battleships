(function (global) {
  'use strict';

  const AudioFX = () => (global.Battleship && global.Battleship.Audio) || null;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function easeInBack(t) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return c3 * t * t * t - c1 * t * t;
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  /**
   * Shortest angular interpolation from angle a to angle b.
   */
  function lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    return a + diff * t;
  }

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

  function isCoarseTouchDevice() {
    try {
      return (
        typeof global.matchMedia === 'function' &&
        global.matchMedia('(pointer: coarse)').matches
      );
    } catch (_) {
      return false;
    }
  }

  /**
   * Builds tiny pre-rendered offscreen canvases once so active barrages never call
   * ctx.createRadialGradient() dozens of times per frame on low-end mobile GPUs.
   */
  function buildFxSprites() {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
      return null;
    }
    function makeSprite(w, h, painter) {
      const c = document.createElement('canvas');
      if (!c || typeof c.getContext !== 'function') return null;
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      if (!g) return null;
      painter(g, w, h);
      return c;
    }

    const classicBall = makeSprite(64, 64, (g, w, h) => {
      const r = 29;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const grad = g.createRadialGradient(cx - r * 0.32, cy - r * 0.32, r * 0.1, cx, cy, r);
      grad.addColorStop(0, '#A5B1BD');
      grad.addColorStop(0.3, '#3E464F');
      grad.addColorStop(0.82, '#14191E');
      grad.addColorStop(1, '#07090B');
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fillStyle = grad;
      g.fill();
      g.strokeStyle = 'rgba(255, 255, 255, 0.26)';
      g.lineWidth = 1.6;
      g.stroke();
    });

    const fireball = makeSprite(64, 64, (g, w, h) => {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const r = 30;
      const grad = g.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      grad.addColorStop(0, 'rgba(255, 252, 220, 1)');
      grad.addColorStop(0.38, 'rgba(255, 165, 40, 0.92)');
      grad.addColorStop(0.75, 'rgba(217, 43, 43, 0.7)');
      grad.addColorStop(1, 'rgba(140, 20, 15, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
    });

    const muzzleFlash = makeSprite(96, 48, (g) => {
      const grad = g.createRadialGradient(34, 24, 2, 42, 24, 46);
      grad.addColorStop(0, 'rgba(255, 255, 240, 1)');
      grad.addColorStop(0.4, 'rgba(255, 195, 70, 0.9)');
      grad.addColorStop(1, 'rgba(255, 90, 20, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.ellipse(42, 24, 44, 20, 0, 0, Math.PI * 2);
      g.fill();
    });

    const makeSmoke = (rgb) =>
      makeSprite(48, 48, (g, w, h) => {
        const cx = w * 0.5;
        const cy = h * 0.5;
        const grad = g.createRadialGradient(cx, cy, 4, cx, cy, 22);
        grad.addColorStop(0, `rgba(${rgb}, 1)`);
        grad.addColorStop(0.65, `rgba(${rgb}, 0.85)`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        g.fillStyle = grad;
        g.beginPath();
        g.arc(cx, cy, 22, 0, Math.PI * 2);
        g.fill();
      });

    if (!classicBall || !fireball || !muzzleFlash) return null;
    return {
      classicBall,
      fireball,
      muzzleFlash,
      smokeWarm: makeSmoke('245, 236, 218'),
      smokeCool: makeSmoke('208, 216, 226'),
      smokeDark: makeSmoke('64, 68, 74'),
      smokeEmber: makeSmoke('255, 130, 50')
    };
  }

  function createCannonController(canvas) {
    const ctx = canvas.getContext('2d');
    const canDrawImage = typeof ctx.drawImage === 'function';
    const fxSprites = canDrawImage ? buildFxSprites() : null;
    let lowPowerMode = detectLowPowerDevice();
    let adaptiveDownshift = false;
    let dpr = 1;
    let rafId = null;
    let activeResolve = null;
    let cannonStyle = 'classic'; // 'classic' | 'modern'
    let parked = null; // { playerId, getOriginRect, angle, baseSize }

    function getEffectiveDpr() {
      const raw = global.devicePixelRatio || 1;
      if (lowPowerMode || adaptiveDownshift) return 1;
      if (isCoarseTouchDevice()) return Math.min(raw, 1.5);
      return Math.min(raw, 2);
    }

    function clear() {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }

    function renderParked() {
      if (!parked || rafId !== null) return;
      const rect = parked.getOriginRect ? parked.getOriginRect() : null;
      if (!rect || rect.width <= 0) return;
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      parked.baseSize = clamp(rect.width * 0.42, 118, 320);
      clear();
      drawCannon(cx, cy, 1, parked.angle, 0, parked.baseSize, 1);
    }

    function resize() {
      dpr = getEffectiveDpr();
      const w = global.innerWidth;
      const h = global.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderParked();
    }

    function setLowPowerMode(flag) {
      lowPowerMode = Boolean(flag);
      resize();
      return lowPowerMode;
    }

    function isLowPowerMode() {
      return lowPowerMode || adaptiveDownshift;
    }

    function drawClassicCannonball(ballX, ballY, ballRadius, heightFactor) {
      if (fxSprites && fxSprites.classicBall) {
        const d = ballRadius * 2.08;
        ctx.drawImage(fxSprites.classicBall, ballX - d * 0.5, ballY - d * 0.5, d, d);
        return;
      }
      const ballGrad = ctx.createRadialGradient(
        ballX - ballRadius * 0.32,
        ballY - ballRadius * 0.32,
        ballRadius * 0.1,
        ballX,
        ballY,
        ballRadius
      );
      ballGrad.addColorStop(0, '#A5B1BD');
      ballGrad.addColorStop(0.3, '#3E464F');
      ballGrad.addColorStop(0.82, '#14191E');
      ballGrad.addColorStop(1, '#07090B');
      ctx.beginPath();
      ctx.arc(ballX, ballY, ballRadius, 0, Math.PI * 2);
      ctx.fillStyle = ballGrad;
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 255, 255, ${lerp(0.18, 0.34, heightFactor)})`;
      ctx.lineWidth = lerp(0.9, 1.7, heightFactor);
      ctx.stroke();
    }

    function drawParticlesBatch(particles, dt) {
      let prevAlpha = 1;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.age += dt * 1000;
        if (p.age >= p.life) {
          particles.splice(i, 1);
          continue;
        }
        const progress = p.age / p.life;

        if (p.type === 'flash') {
          const s = p.size * (1 - progress * 0.35);
          const alpha = 1 - progress;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          if (fxSprites && fxSprites.muzzleFlash) {
            ctx.globalAlpha = alpha;
            ctx.drawImage(fxSprites.muzzleFlash, -s * 0.12, -s * 0.45, s * 1.82, s * 0.9);
          } else {
            const grad = ctx.createRadialGradient(s * 0.35, 0, 2, s * 0.45, 0, s);
            grad.addColorStop(0, `rgba(255, 255, 240, ${alpha})`);
            grad.addColorStop(0.4, `rgba(255, 195, 70, ${alpha * 0.9})`);
            grad.addColorStop(1, 'rgba(255, 90, 20, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.ellipse(s * 0.42, 0, s * 0.9, s * 0.42, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          prevAlpha = 1;
        } else if (p.type === 'fireball') {
          const curR = Math.max(1, p.maxR * Math.sin(progress * Math.PI * 0.85));
          const alpha = 1 - progress;
          if (fxSprites && fxSprites.fireball) {
            ctx.globalAlpha = alpha;
            prevAlpha = alpha;
            ctx.drawImage(fxSprites.fireball, p.x - curR, p.y - curR, curR * 2, curR * 2);
          } else {
            if (prevAlpha !== 1) {
              ctx.globalAlpha = 1;
              prevAlpha = 1;
            }
            const grad = ctx.createRadialGradient(p.x, p.y, curR * 0.1, p.x, p.y, curR);
            grad.addColorStop(0, `rgba(255, 252, 220, ${alpha})`);
            grad.addColorStop(0.38, `rgba(255, 165, 40, ${alpha * 0.92})`);
            grad.addColorStop(0.75, `rgba(217, 43, 43, ${alpha * 0.7})`);
            grad.addColorStop(1, 'rgba(140, 20, 15, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(p.x, p.y, curR, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (p.type === 'smoke') {
          const dragPow = Math.pow(p.drag, dt * 60);
          p.vx *= dragPow;
          p.vy = p.vy * dragPow + p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const r = p.r + p.grow * progress;
          const a = p.alpha * (1 - progress);
          const smSprite =
            fxSprites &&
            (p.color === '64, 68, 74'
              ? fxSprites.smokeDark
              : p.color === '255, 130, 50'
                ? fxSprites.smokeEmber
                : p.color === '245, 232, 210' || p.color === '245, 238, 220'
                  ? fxSprites.smokeWarm
                  : fxSprites.smokeCool);
          if (smSprite) {
            ctx.globalAlpha = a;
            prevAlpha = a;
            ctx.drawImage(smSprite, p.x - r, p.y - r, r * 2, r * 2);
          } else {
            if (prevAlpha !== 1) {
              ctx.globalAlpha = 1;
              prevAlpha = 1;
            }
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${p.color}, ${a})`;
            ctx.fill();
          }
        } else if (p.type === 'spark' || p.type === 'droplet') {
          const dragPow = Math.pow(p.drag, dt * 60);
          p.vx *= dragPow;
          p.vy += p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const alpha = 1 - progress;
          ctx.globalAlpha = alpha;
          prevAlpha = alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * (1 - progress * 0.45), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (prevAlpha !== 1) {
        ctx.globalAlpha = 1;
      }
    }

    resize();
    global.addEventListener('resize', resize);

    function setCannonStyle(style) {
      cannonStyle = style === 'modern' ? 'modern' : 'classic';
      const audio = AudioFX();
      if (audio && typeof audio.setStyle === 'function') {
        audio.setStyle(cannonStyle);
      }
      renderParked();
      return cannonStyle;
    }

    function getCannonStyle() {
      return cannonStyle;
    }

    function aimParkedAt(targetX, targetY) {
      if (!parked || rafId !== null) return;
      const rect = parked.getOriginRect ? parked.getOriginRect() : null;
      if (!rect || rect.width <= 0) return;
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      parked.angle = Math.atan2(targetY - cy, targetX - cx);
      renderParked();
    }

    function clearParked() {
      parked = null;
      if (rafId === null) {
        clear();
      }
    }

    function cancel() {
      if (rafId !== null) {
        global.cancelAnimationFrame(rafId);
        rafId = null;
      }
      parked = null;
      clear();
      if (activeResolve) {
        const res = activeResolve;
        activeResolve = null;
        res({ cancelled: true });
      }
    }

    /**
     * Dispatches to either the Classic Naval Cannon or Modern Battleship Turret renderer.
     */
    function drawCannon(cx, cy, scale, angle, recoilPx, baseSize, emergeProgress) {
      if (cannonStyle === 'modern') {
        drawModernBattleshipTurret(cx, cy, scale, angle, recoilPx, baseSize, emergeProgress);
      } else {
        drawBigCannon(cx, cy, scale, angle, recoilPx, baseSize, emergeProgress);
      }
    }

    /**
     * Draws a top-down modern single-barrel stealth/armored battleship deck gun turret
     * (Mark 45 / modern naval gun style).
     */
    function drawModernBattleshipTurret(cx, cy, scale, angle, recoilPx, baseSize, emergeProgress) {
      if (scale <= 0.01) return;
      const s = baseSize / 150;

      ctx.save();
      ctx.translate(cx, cy);

      // Expanding white foam ring on emergence
      if (emergeProgress > 0 && emergeProgress < 1) {
        const ringR = (58 + emergeProgress * 46) * s;
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(225, 242, 255, ${(1 - emergeProgress) * 0.7})`;
        ctx.lineWidth = 4 * s;
        ctx.stroke();
      }

      ctx.scale(scale, scale);

      // Drop shadow onto the sea
      ctx.beginPath();
      ctx.arc(0, 8 * s, 60 * s, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(4, 15, 30, 0.5)';
      ctx.fill();

      // Circular armored steel barbette platform
      const barbGrad = ctx.createRadialGradient(-12 * s, -12 * s, 6 * s, 0, 0, 58 * s);
      barbGrad.addColorStop(0, '#5B6774');
      barbGrad.addColorStop(0.7, '#343E49');
      barbGrad.addColorStop(1, '#1D242C');
      ctx.beginPath();
      ctx.arc(0, 0, 57 * s, 0, Math.PI * 2);
      ctx.fillStyle = barbGrad;
      ctx.fill();
      ctx.lineWidth = 3.5 * s;
      ctx.strokeStyle = '#9BA8B6';
      ctx.stroke();

      // Inner turret bearing ring & bolts
      ctx.beginPath();
      ctx.arc(0, 0, 47 * s, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.35)';
      ctx.lineWidth = 2 * s;
      ctx.stroke();

      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 52 * s, Math.sin(a) * 52 * s, 1.8 * s, 0, Math.PI * 2);
        ctx.fillStyle = '#CBD5E1';
        ctx.fill();
      }

      // Rotate turret + single heavy modern barrel toward target
      ctx.rotate(angle);

      // Single heavy centered rifled naval gun barrel (with recoil)
      ctx.save();
      ctx.translate(-recoilPx * s, 0);

      // Barrel drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.roundRect(18 * s, -5.5 * s, 72 * s, 15 * s, 3 * s);
      ctx.fill();

      // Main tapered matte battleship-steel gun barrel
      const bGrad = ctx.createLinearGradient(0, -9 * s, 0, 9 * s);
      bGrad.addColorStop(0, '#626E7B');
      bGrad.addColorStop(0.28, '#A6B3C0');
      bGrad.addColorStop(0.62, '#4A5561');
      bGrad.addColorStop(1, '#232A32');

      ctx.beginPath();
      ctx.moveTo(16 * s, -8.2 * s);
      ctx.lineTo(82 * s, -5.6 * s);
      ctx.lineTo(84 * s, -7.2 * s); // Slotted muzzle brake rear flare
      ctx.lineTo(90 * s, -6.8 * s);
      ctx.lineTo(90 * s, 6.8 * s);
      ctx.lineTo(84 * s, 7.2 * s);
      ctx.lineTo(82 * s, 5.6 * s);
      ctx.lineTo(16 * s, 8.2 * s);
      ctx.closePath();
      ctx.fillStyle = bGrad;
      ctx.fill();
      ctx.strokeStyle = '#161C22';
      ctx.lineWidth = 1.8 * s;
      ctx.stroke();

      // Thermal shroud & mid-barrel bore evacuator / fume extractor sleeve
      ctx.fillStyle = '#556270';
      ctx.strokeStyle = '#1D242B';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.roundRect(48 * s, -8.6 * s, 16 * s, 17.2 * s, 3 * s);
      ctx.fill();
      ctx.stroke();

      // Muzzle brake vent slots
      ctx.fillStyle = '#151A20';
      ctx.fillRect(85.2 * s, -5.2 * s, 2.2 * s, 3.2 * s);
      ctx.fillRect(85.2 * s, 2.0 * s, 2.2 * s, 3.2 * s);

      // Top metallic specular ridge
      ctx.beginPath();
      ctx.moveTo(22 * s, -3.2 * s);
      ctx.lineTo(80 * s, -2.2 * s);
      ctx.strokeStyle = 'rgba(240, 248, 255, 0.4)';
      ctx.lineWidth = 2.2 * s;
      ctx.stroke();

      // Dark rifled muzzle bore
      ctx.beginPath();
      ctx.ellipse(89.5 * s, 0, 2.2 * s, 4.4 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#090C0F';
      ctx.fill();

      ctx.restore();

      // Reinforced armored gun mantlet / blast shield at turret front face
      ctx.fillStyle = '#252C34';
      ctx.strokeStyle = '#13171C';
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.roundRect(17 * s, -12.5 * s, 12 * s, 25 * s, 3.5 * s);
      ctx.fill();
      ctx.stroke();

      // Optical / radar side sensor pods
      ctx.fillStyle = '#4B5663';
      ctx.strokeStyle = '#1D242B';
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.roundRect(-22 * s, -33 * s, 13 * s, 9 * s, 2.5 * s);
      ctx.roundRect(-22 * s, 24 * s, 13 * s, 9 * s, 2.5 * s);
      ctx.fill();
      ctx.stroke();

      // Faceted stealth polygonal armored gunhouse
      const houseGrad = ctx.createLinearGradient(0, -30 * s, 0, 30 * s);
      houseGrad.addColorStop(0, '#8A97A5');
      houseGrad.addColorStop(0.26, '#A7B4C2');
      houseGrad.addColorStop(0.58, '#697684');
      houseGrad.addColorStop(1, '#3A444F');

      ctx.beginPath();
      ctx.moveTo(-40 * s, -20 * s);
      ctx.lineTo(-24 * s, -29 * s);
      ctx.lineTo(10 * s, -26 * s);
      ctx.lineTo(24 * s, -15 * s);
      ctx.lineTo(24 * s, 15 * s);
      ctx.lineTo(10 * s, 26 * s);
      ctx.lineTo(-24 * s, 29 * s);
      ctx.lineTo(-40 * s, 20 * s);
      ctx.closePath();
      ctx.fillStyle = houseGrad;
      ctx.fill();
      ctx.strokeStyle = '#1E252D';
      ctx.lineWidth = 2.4 * s;
      ctx.stroke();

      // Upper beveled stealth roof armor plate
      ctx.beginPath();
      ctx.moveTo(-31 * s, -14 * s);
      ctx.lineTo(-19 * s, -20 * s);
      ctx.lineTo(7 * s, -18 * s);
      ctx.lineTo(15 * s, -10 * s);
      ctx.lineTo(15 * s, 10 * s);
      ctx.lineTo(7 * s, 18 * s);
      ctx.lineTo(-19 * s, 20 * s);
      ctx.lineTo(-31 * s, 14 * s);
      ctx.closePath();
      ctx.fillStyle = 'rgba(215, 228, 242, 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 28, 36, 0.55)';
      ctx.lineWidth = 1.6 * s;
      ctx.stroke();

      // Naval ID stripe, crew hatches & fire-control radar dome on roof
      ctx.fillStyle = '#E0A83B';
      ctx.fillRect(-35 * s, -12 * s, 4.5 * s, 24 * s);

      ctx.fillStyle = '#38424D';
      ctx.strokeStyle = '#1B2229';
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.roundRect(-19 * s, -12.5 * s, 13 * s, 9.5 * s, 2 * s);
      ctx.roundRect(-19 * s, 3 * s, 13 * s, 9.5 * s, 2 * s);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(3 * s, 0, 6.2 * s, 0, Math.PI * 2);
      ctx.fillStyle = '#7E8C9A';
      ctx.fill();
      ctx.strokeStyle = '#222A32';
      ctx.lineWidth = 1.6 * s;
      ctx.stroke();

      ctx.restore();
    }

    /**
     * Draws a modern pointed naval artillery shell / guided projectile in top-down flight,
     * oriented along flightAngle and scaled with overhead altitude.
     */
    function drawModernProjectile(x, y, flightAngle, shellRadius, heightFactor) {
      const len = shellRadius * 2.55;
      const halfW = shellRadius * 0.52;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(flightAngle);

      // Bright glowing tracer / base-bleed exhaust cone behind the shell
      const flameLen = len * (0.48 + 0.16 * Math.sin(performance.now() * 0.04));
      const flameGrad = ctx.createLinearGradient(-len * 0.46, 0, -len * 0.46 - flameLen, 0);
      flameGrad.addColorStop(0, 'rgba(255, 250, 210, 0.95)');
      flameGrad.addColorStop(0.38, 'rgba(255, 148, 36, 0.82)');
      flameGrad.addColorStop(1, 'rgba(235, 58, 22, 0)');
      ctx.fillStyle = flameGrad;
      ctx.beginPath();
      ctx.moveTo(-len * 0.44, -halfW * 0.5);
      ctx.lineTo(-len * 0.46 - flameLen, 0);
      ctx.lineTo(-len * 0.44, halfW * 0.5);
      ctx.closePath();
      ctx.fill();

      // Finless spin-stabilized naval artillery shell (boat-tail base + ogive warhead)
      const bodyGrad = ctx.createLinearGradient(0, -halfW, 0, halfW);
      bodyGrad.addColorStop(0, '#788898');
      bodyGrad.addColorStop(0.28, '#C8D4E0');
      bodyGrad.addColorStop(0.62, '#4A5663');
      bodyGrad.addColorStop(1, '#1E252D');

      ctx.beginPath();
      ctx.moveTo(-len * 0.46, -halfW * 0.72); // Tapered boat-tail rear
      ctx.lineTo(-len * 0.34, -halfW);
      ctx.lineTo(len * 0.12, -halfW);
      ctx.quadraticCurveTo(len * 0.42, -halfW * 0.85, len * 0.62, 0); // Pointed ogive nose
      ctx.quadraticCurveTo(len * 0.42, halfW * 0.85, len * 0.12, halfW);
      ctx.lineTo(-len * 0.34, halfW);
      ctx.lineTo(-len * 0.46, halfW * 0.72);
      ctx.closePath();
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.strokeStyle = '#11161C';
      ctx.lineWidth = Math.max(1.1, shellRadius * 0.08);
      ctx.stroke();

      // Gleaming brass/titanium nose fuse tip
      ctx.beginPath();
      ctx.moveTo(len * 0.36, -halfW * 0.58);
      ctx.quadraticCurveTo(len * 0.5, -halfW * 0.34, len * 0.62, 0);
      ctx.quadraticCurveTo(len * 0.5, halfW * 0.34, len * 0.36, halfW * 0.58);
      ctx.closePath();
      ctx.fillStyle = '#E8B84B';
      ctx.fill();

      // High-explosive crimson warhead band + copper rifling driving band
      ctx.fillStyle = '#D93829';
      ctx.fillRect(len * 0.12, -halfW * 0.94, len * 0.09, halfW * 1.88);
      ctx.fillStyle = '#D9823B';
      ctx.fillRect(-len * 0.28, -halfW * 0.88, len * 0.07, halfW * 1.76);

      // Specular metallic highlight streak along upper casing
      ctx.beginPath();
      ctx.moveTo(-len * 0.36, -halfW * 0.38);
      ctx.lineTo(len * 0.3, -halfW * 0.34);
      ctx.strokeStyle = `rgba(255, 255, 255, ${lerp(0.32, 0.52, heightFactor)})`;
      ctx.lineWidth = Math.max(1.2, shellRadius * 0.1);
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.restore();
    }

    /**
     * Draws a large, symmetrical top-down classic naval deck cannon mounted
     * on a circular floating turret platform at (cx, cy).
     */
    function drawBigCannon(cx, cy, scale, angle, recoilPx, baseSize, emergeProgress) {
      if (scale <= 0.01) return;

      const s = baseSize / 150; // Normalized to 150px design size

      ctx.save();
      ctx.translate(cx, cy);

      // Expanding white foam ring around emerging cannon base
      if (emergeProgress > 0 && emergeProgress < 1) {
        const ringR = (58 + emergeProgress * 46) * s;
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(225, 242, 255, ${(1 - emergeProgress) * 0.7})`;
        ctx.lineWidth = 4 * s;
        ctx.stroke();
      }

      ctx.scale(scale, scale);

      // Deep drop shadow onto the sea
      ctx.beginPath();
      ctx.arc(0, 8 * s, 60 * s, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(4, 15, 30, 0.5)';
      ctx.fill();

      // Circular naval timber & iron turret base
      const deckGrad = ctx.createRadialGradient(-10 * s, -10 * s, 6 * s, 0, 0, 58 * s);
      deckGrad.addColorStop(0, '#4E5B68');
      deckGrad.addColorStop(0.68, '#2C3742');
      deckGrad.addColorStop(1, '#1A232C');
      ctx.beginPath();
      ctx.arc(0, 0, 57 * s, 0, Math.PI * 2);
      ctx.fillStyle = deckGrad;
      ctx.fill();
      ctx.lineWidth = 4 * s;
      ctx.strokeStyle = '#C99B49';
      ctx.stroke();

      // Inner brass compass/turret ring with rivets
      ctx.beginPath();
      ctx.arc(0, 0, 45 * s, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(218, 179, 98, 0.5)';
      ctx.lineWidth = 2 * s;
      ctx.stroke();

      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 51 * s, Math.sin(a) * 51 * s, 2.2 * s, 0, Math.PI * 2);
        ctx.fillStyle = '#E5C478';
        ctx.fill();
      }

      // Rotate carriage + barrel toward target
      ctx.rotate(angle);

      // Symmetrical four carriage wheels (top-down iron-rimmed oak wheels)
      const wheelCoords = [
        [-24, -27],
        [14, -25],
        [-24, 27],
        [14, 25]
      ];
      ctx.fillStyle = '#2B2018';
      ctx.strokeStyle = '#9BA4AD';
      ctx.lineWidth = 1.6 * s;
      for (let i = 0; i < wheelCoords.length; i++) {
        const wx = wheelCoords[i][0] * s;
        const wy = wheelCoords[i][1] * s;
        ctx.beginPath();
        ctx.roundRect(wx - 9 * s, wy - 4.5 * s, 18 * s, 9 * s, 3 * s);
        ctx.fill();
        ctx.stroke();
      }

      // Wooden naval carriage cheeks (left & right symmetrical sides)
      const woodGrad = ctx.createLinearGradient(0, -24 * s, 0, 24 * s);
      woodGrad.addColorStop(0, '#8A5A32');
      woodGrad.addColorStop(0.5, '#6B4221');
      woodGrad.addColorStop(1, '#4C2D14');
      ctx.fillStyle = woodGrad;
      ctx.strokeStyle = '#2D1A0B';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.roundRect(-34 * s, -23 * s, 60 * s, 46 * s, 6 * s);
      ctx.fill();
      ctx.stroke();

      // Recoil translation applied to cannon barrel + trunnions
      ctx.save();
      ctx.translate(-recoilPx * s, 0);

      // Iron trunnion mounts
      ctx.fillStyle = '#23282E';
      ctx.fillRect(-4 * s, -25 * s, 12 * s, 50 * s);

      // Heavy tapered cast-iron cannon barrel
      const barrelGrad = ctx.createLinearGradient(0, -20 * s, 0, 20 * s);
      barrelGrad.addColorStop(0, '#4E5761');
      barrelGrad.addColorStop(0.28, '#7A8590');
      barrelGrad.addColorStop(0.55, '#3A414A');
      barrelGrad.addColorStop(1, '#1A1E23');

      ctx.beginPath();
      ctx.moveTo(-40 * s, -17 * s); // Breech top
      ctx.lineTo(66 * s, -11.5 * s); // Neck top
      ctx.lineTo(74 * s, -15.5 * s); // Muzzle flare top
      ctx.lineTo(78 * s, -14 * s);
      ctx.lineTo(78 * s, 14 * s);
      ctx.lineTo(74 * s, 15.5 * s); // Muzzle flare bottom
      ctx.lineTo(66 * s, 11.5 * s); // Neck bottom
      ctx.lineTo(-40 * s, 17 * s); // Breech bottom
      ctx.closePath();
      ctx.fillStyle = barrelGrad;
      ctx.fill();
      ctx.lineWidth = 2.2 * s;
      ctx.strokeStyle = '#12161A';
      ctx.stroke();

      // Cascabel (rounded breech knob)
      ctx.beginPath();
      ctx.arc(-47 * s, 0, 8.5 * s, 0, Math.PI * 2);
      ctx.fillStyle = '#384048';
      ctx.fill();
      ctx.strokeStyle = '#14181D';
      ctx.lineWidth = 2 * s;
      ctx.stroke();

      // Gleaming bronze reinforcing bands along the barrel
      const bands = [
        { x: -34, w: 6, h: 17.5 },
        { x: -6, w: 6, h: 15.8 },
        { x: 30, w: 5.5, h: 13.8 },
        { x: 64, w: 5, h: 13 }
      ];
      const brassGrad = ctx.createLinearGradient(0, -18 * s, 0, 18 * s);
      brassGrad.addColorStop(0, '#B98735');
      brassGrad.addColorStop(0.35, '#F4D587');
      brassGrad.addColorStop(0.75, '#A97828');
      brassGrad.addColorStop(1, '#6B4913');
      ctx.fillStyle = brassGrad;

      for (let i = 0; i < bands.length; i++) {
        const b = bands[i];
        ctx.beginPath();
        ctx.roundRect(b.x * s, -b.h * s, b.w * s, b.h * 2 * s, 2 * s);
        ctx.fill();
      }

      // Specular metallic ridge highlight along top of barrel
      ctx.beginPath();
      ctx.moveTo(-34 * s, -6.5 * s);
      ctx.lineTo(66 * s, -4.5 * s);
      ctx.strokeStyle = 'rgba(235, 245, 255, 0.34)';
      ctx.lineWidth = 3 * s;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Dark muzzle bore cavity at barrel tip
      ctx.beginPath();
      ctx.ellipse(76 * s, 0, 3 * s, 9 * s, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#090B0E';
      ctx.fill();

      ctx.restore();
      ctx.restore();
    }

    function drawTargetReticle(x, y, elapsed, cellSize) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 0.018);
      const r = cellSize * (0.34 + pulse * 0.1);
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = `rgba(240, 184, 65, ${0.55 + pulse * 0.35})`;
      ctx.lineWidth = 2.4;

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      const tick = r + 6;
      const inner = r - 4;
      ctx.beginPath();
      ctx.moveTo(-tick, 0);
      ctx.lineTo(-inner, 0);
      ctx.moveTo(inner, 0);
      ctx.lineTo(tick, 0);
      ctx.moveTo(0, -tick);
      ctx.lineTo(0, -inner);
      ctx.moveTo(0, inner);
      ctx.lineTo(0, tick);
      ctx.stroke();
      ctx.restore();
    }

    /**
     * Plays the full cannon emergence (skipped if already parked from a prior hit),
     * aim, fire, top-down flight, hit/miss impact FX, and optional retraction.
     */
    function playShotAnimation(params) {
      // Stop any active RAF without losing parked info until we read it
      const prevParked = parked;
      if (rafId !== null) {
        global.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (activeResolve) {
        const res = activeResolve;
        activeResolve = null;
        res({ cancelled: true });
      }

      const {
        shooterId,
        getOriginRect,
        originX,
        originY,
        targetX,
        targetY,
        seaWidth,
        cellSize,
        facingDir, // +1 (Left -> Right) or -1 (Right -> Left)
        neutralAngle, // Optional explicit start angle (e.g., -PI/2 or +PI/2 in portrait mode)
        isHit,
        isSunk,
        keepDeployed,
        onImpact
      } = params;

      const alreadyDeployed = Boolean(prevParked && prevParked.playerId === shooterId);
      const baseSize = clamp(seaWidth * 0.42, 118, 320);
      const fxScale = clamp(cellSize / 42, 0.78, 2.1);
      const muzzleDist = (cannonStyle === 'modern' ? 90 : 78) * (baseSize / 150);
      const defaultAngle =
        typeof neutralAngle === 'number'
          ? neutralAngle
          : facingDir >= 0
            ? 0
            : Math.PI;
      const startAngle = alreadyDeployed ? prevParked.angle : defaultAngle;
      const targetAngle = Math.atan2(targetY - originY, targetX - originX);

      // Compute muzzle world position at firing angle
      const muzzleX = originX + Math.cos(targetAngle) * muzzleDist;
      const muzzleY = originY + Math.sin(targetAngle) * muzzleDist;

      // Timeline milestones (ms, +10% slower deliberate pacing): skip emerge when cannon is already deployed on a hit streak
      const T_EMERGE_END = alreadyDeployed ? 0 : 275;
      const T_AIM_END = alreadyDeployed ? 210 : 495;
      const T_FIRE = T_AIM_END;
      const T_FLIGHT_DUR = 792;
      const T_IMPACT = T_FIRE + T_FLIGHT_DUR;
      const T_RETRACT_START = T_IMPACT + 210;
      const T_RETRACT_END = T_RETRACT_START + 286;
      const T_DONE = keepDeployed ? T_IMPACT + 485 : T_RETRACT_END + 155;

      parked = null;

      const particles = [];
      const rings = [];
      let fired = false;
      let impacted = false;
      let lastTrailTime = 0;

      function spawnMuzzleFX() {
        // Primary forward muzzle flash
        particles.push({
          type: 'flash',
          x: muzzleX,
          y: muzzleY,
          angle: targetAngle,
          age: 0,
          life: 130,
          size: baseSize * 0.38
        });

        // Side-venting muzzle-brake flash jets on the modern single-barrel naval gun
        if (cannonStyle === 'modern') {
          const brakeX = muzzleX - Math.cos(targetAngle) * 4 * (baseSize / 150);
          const brakeY = muzzleY - Math.sin(targetAngle) * 4 * (baseSize / 150);
          [-1.15, 1.15].forEach((offsetAngle) => {
            particles.push({
              type: 'flash',
              x: brakeX,
              y: brakeY,
              angle: targetAngle + offsetAngle,
              age: 0,
              life: 110,
              size: baseSize * 0.24
            });
          });
        }

        for (let i = 0; i < 18; i++) {
          const spread = (Math.random() - 0.5) * (cannonStyle === 'modern' ? 1.25 : 0.95);
          const speed = (70 + Math.random() * 190) * fxScale;
          const a = targetAngle + spread;
          particles.push({
            type: 'smoke',
            x: muzzleX + Math.cos(a) * (4 + Math.random() * 8) * fxScale,
            y: muzzleY + Math.sin(a) * (4 + Math.random() * 8) * fxScale,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed - 18 * fxScale,
            drag: 0.92,
            gravity: -14 * fxScale,
            r: (8 + Math.random() * 12) * fxScale,
            grow: (22 + Math.random() * 16) * fxScale,
            age: 0,
            life: 460 + Math.random() * 340,
            color: i % 3 === 0 ? '245, 240, 225' : '198, 206, 214',
            alpha: 0.72
          });
        }
      }

      function spawnHitFX() {
        // Central explosion fireball
        particles.push({
          type: 'fireball',
          x: targetX,
          y: targetY,
          age: 0,
          life: isSunk ? 420 : 310,
          maxR: isSunk ? cellSize * 1.45 : cellSize * 1.05
        });

        // Shockwave rings
        rings.push({
          x: targetX,
          y: targetY,
          r: cellSize * 0.2,
          maxR: cellSize * (isSunk ? 1.85 : 1.25),
          age: 0,
          life: isSunk ? 480 : 360,
          color: '255, 168, 64',
          lineWidth: isSunk ? 5 : 3.5
        });

        if (isSunk) {
          rings.push({
            x: targetX,
            y: targetY,
            r: cellSize * 0.15,
            maxR: cellSize * 2.3,
            age: 0,
            life: 560,
            color: '225, 58, 48',
            lineWidth: 4
          });
        }

        // Fiery sparks
        const sparkCount = isSunk ? 36 : 24;
        for (let i = 0; i < sparkCount; i++) {
          const a = Math.random() * Math.PI * 2;
          const speed = (90 + Math.random() * (isSunk ? 250 : 185)) * fxScale;
          particles.push({
            type: 'spark',
            x: targetX,
            y: targetY,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed - 50 * fxScale,
            drag: 0.94,
            gravity: 340 * fxScale,
            r: (2.2 + Math.random() * 3.2) * fxScale,
            age: 0,
            life: 320 + Math.random() * 300,
            color: i % 2 === 0 ? '#FFD452' : '#FF5A2E'
          });
        }

        // Rising dark explosion smoke
        const smokeCount = isSunk ? 18 : 12;
        for (let i = 0; i < smokeCount; i++) {
          const a = Math.random() * Math.PI * 2;
          const speed = 25 + Math.random() * 75;
          particles.push({
            type: 'smoke',
            x: targetX + (Math.random() - 0.5) * 14,
            y: targetY + (Math.random() - 0.5) * 14,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed - 45,
            drag: 0.94,
            gravity: -28,
            r: 7 + Math.random() * 10,
            grow: 20 + Math.random() * 16,
            age: 0,
            life: 440 + Math.random() * 280,
            color: i % 3 === 0 ? '255, 130, 50' : '64, 68, 74',
            alpha: 0.78
          });
        }
      }

      function spawnMissFX() {
        // Concentric water ripples
        rings.push({
          x: targetX,
          y: targetY,
          r: cellSize * 0.14,
          maxR: cellSize * 1.15,
          age: 0,
          life: 440,
          color: '235, 248, 255',
          lineWidth: 3.2
        });
        rings.push({
          x: targetX,
          y: targetY,
          r: cellSize * 0.08,
          maxR: cellSize * 1.55,
          age: -90,
          life: 520,
          color: '175, 224, 255',
          lineWidth: 2.2
        });

        // Upward water splash plume droplets
        for (let i = 0; i < 24; i++) {
          const spreadX = (Math.random() - 0.5) * 130;
          const upY = -(130 + Math.random() * 185);
          particles.push({
            type: 'droplet',
            x: targetX + (Math.random() - 0.5) * 10,
            y: targetY + (Math.random() - 0.5) * 6,
            vx: spreadX,
            vy: upY,
            drag: 0.98,
            gravity: 560,
            r: 2.5 + Math.random() * 3.8,
            age: 0,
            life: 360 + Math.random() * 240,
            color: i % 3 === 0 ? '#FFFFFF' : '#BBE7FF'
          });
        }

        // Foam puff at impact center
        for (let i = 0; i < 8; i++) {
          const a = Math.random() * Math.PI * 2;
          const speed = 25 + Math.random() * 55;
          particles.push({
            type: 'smoke',
            x: targetX,
            y: targetY,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed - 20,
            drag: 0.91,
            gravity: 10,
            r: 6 + Math.random() * 7,
            grow: 14,
            age: 0,
            life: 340 + Math.random() * 160,
            color: '235, 248, 255',
            alpha: 0.75
          });
        }
      }

      return new Promise((resolve) => {
        activeResolve = resolve;
        const startTime = performance.now();
        let prevTime = startTime;

        function frame(now) {
          const dt = Math.min(0.05, (now - prevTime) / 1000);
          prevTime = now;
          const elapsed = now - startTime;

          clear();

          // 1. Trigger Fire at T_FIRE
          if (!fired && elapsed >= T_FIRE) {
            fired = true;
            spawnMuzzleFX();
            const audio = AudioFX();
            if (audio) {
              audio.playCannonFire(cannonStyle);
              audio.playWhistle(T_FLIGHT_DUR, cannonStyle);
            }
          }

          // 2. Trigger Impact at T_IMPACT
          if (!impacted && elapsed >= T_IMPACT) {
            impacted = true;
            if (typeof onImpact === 'function') {
              onImpact();
            }
            const audio = AudioFX();
            if (isHit) {
              spawnHitFX();
              if (audio) {
                audio.playHit(cannonStyle);
                if (isSunk) audio.playSunk(cannonStyle);
              }
            } else {
              spawnMissFX();
              if (audio) audio.playMiss(cannonStyle);
            }
          }

          // 3. Draw target crosshair while aiming & while shell is in flight
          if (elapsed >= (alreadyDeployed ? 20 : 120) && elapsed < T_IMPACT) {
            drawTargetReticle(targetX, targetY, elapsed, cellSize);
          }

          // 4. Compute cannon scale, angle, recoil
          let cannonScale = 1;
          let emergeProgress = 1;
          if (!alreadyDeployed && elapsed < T_EMERGE_END) {
            emergeProgress = clamp(elapsed / T_EMERGE_END, 0, 1);
            cannonScale = Math.max(0, easeOutBack(emergeProgress));
          } else if (!keepDeployed && elapsed >= T_RETRACT_START) {
            const rt = clamp((elapsed - T_RETRACT_START) / (T_RETRACT_END - T_RETRACT_START), 0, 1);
            cannonScale = Math.max(0, 1 - easeInBack(rt));
          }

          let cannonAngle = startAngle;
          if (elapsed >= T_EMERGE_END && elapsed < T_AIM_END) {
            const dur = Math.max(1, T_AIM_END - T_EMERGE_END);
            const at = clamp((elapsed - T_EMERGE_END) / dur, 0, 1);
            cannonAngle = lerpAngle(startAngle, targetAngle, easeInOutCubic(at));
          } else if (elapsed >= T_AIM_END) {
            cannonAngle = targetAngle;
          }

          let recoilPx = 0;
          if (elapsed >= T_FIRE && elapsed < T_FIRE + 280) {
            const rt = (elapsed - T_FIRE) / 280;
            // Fast kick back then smooth spring forward
            recoilPx = rt < 0.18 ? lerp(0, 22, rt / 0.18) : lerp(22, 0, (rt - 0.18) / 0.82);
          }

          // Draw Big Cannon centered on shooter's sea
          if (cannonScale > 0.01) {
            drawCannon(originX, originY, cannonScale, cannonAngle, recoilPx, baseSize, emergeProgress);
          }

          // 5. Update & draw expanding rings (ripples / shockwaves)
          for (let i = rings.length - 1; i >= 0; i--) {
            const ring = rings[i];
            ring.age += dt * 1000;
            if (ring.age < 0) continue;
            if (ring.age >= ring.life) {
              rings.splice(i, 1);
              continue;
            }
            const p = ring.age / ring.life;
            const curR = lerp(ring.r, ring.maxR, 1 - Math.pow(1 - p, 2));
            ctx.beginPath();
            ctx.arc(ring.x, ring.y, curR, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(${ring.color}, ${(1 - p) * 0.85})`;
            ctx.lineWidth = ring.lineWidth * (1 - p * 0.6);
            ctx.stroke();
          }

          // 6. Draw Top-Down Overhead Cannonball & Sea Shadow in flight
          // True bird's-eye view: straight ground line from muzzle to target;
          // height z(u) = 4u(1-u) scales the ball small -> large at apex -> small on impact.
          if (elapsed >= T_FIRE && elapsed < T_IMPACT) {
            const u = clamp((elapsed - T_FIRE) / T_FLIGHT_DUR, 0, 1);
            const heightFactor = 4 * u * (1 - u); // 0 at muzzle, 1 at top of trajectory, 0 at impact

            const ballX = lerp(muzzleX, targetX, u);
            const ballY = lerp(muzzleY, targetY, u);

            // Cast shadow drifts slightly down-right on the sea proportional to altitude,
            // then converges directly under the projectile right at impact.
            const shadowX = ballX + heightFactor * (26 * fxScale);
            const shadowY = ballY + heightFactor * (34 * fxScale);

            ctx.save();
            ctx.translate(shadowX, shadowY);
            if (cannonStyle === 'modern') {
              ctx.rotate(targetAngle);
              ctx.beginPath();
              ctx.ellipse(
                0,
                0,
                lerp(12 * fxScale, 24 * fxScale, heightFactor),
                lerp(4.5 * fxScale, 8.5 * fxScale, heightFactor),
                0,
                0,
                Math.PI * 2
              );
            } else {
              ctx.beginPath();
              ctx.ellipse(
                0,
                0,
                lerp(7 * fxScale, 14 * fxScale, heightFactor),
                lerp(5 * fxScale, 10 * fxScale, heightFactor),
                0,
                0,
                Math.PI * 2
              );
            }
            ctx.fillStyle = `rgba(3, 12, 24, ${lerp(0.5, 0.22, heightFactor)})`;
            ctx.fill();
            ctx.restore();

            // Subtle smoke / contrail puffs along the top-down flight path
            if (elapsed - lastTrailTime >= 24) {
              lastTrailTime = elapsed;
              particles.push({
                type: 'smoke',
                x: ballX - (cannonStyle === 'modern' ? Math.cos(targetAngle) * 14 * fxScale : 0),
                y: ballY - (cannonStyle === 'modern' ? Math.sin(targetAngle) * 14 * fxScale : 0),
                vx: (Math.random() - 0.5) * 12 * fxScale,
                vy: (Math.random() - 0.5) * 12 * fxScale,
                drag: 0.93,
                gravity: 0,
                r: lerp(3.4 * fxScale, 8 * fxScale, heightFactor),
                grow: 8 * fxScale,
                age: 0,
                life: 230,
                color: cannonStyle === 'modern' ? '245, 232, 210' : '220, 228, 236',
                alpha: 0.38
              });
            }

            // Dramatic top-down perspective scale: small -> large at apex -> small
            const minBallR = clamp(cellSize * 0.2, 6.5, 17);
            const maxBallR = clamp(cellSize * 0.62, 20, 54);
            const ballRadius = lerp(minBallR, maxBallR, Math.pow(heightFactor, 0.9));

            if (cannonStyle === 'modern') {
              drawModernProjectile(ballX, ballY, targetAngle, ballRadius, heightFactor);
            } else {
              drawClassicCannonball(ballX, ballY, ballRadius, heightFactor);
            }
          }

          // 7. Update & draw particles using pre-rendered offscreen sprite cache (zero per-frame gradient GC)
          drawParticlesBatch(particles, dt);

          if (elapsed < T_DONE || particles.length > 0 || rings.length > 0) {
            rafId = global.requestAnimationFrame(frame);
          } else {
            rafId = null;
            if (keepDeployed) {
              parked = {
                playerId: shooterId,
                getOriginRect,
                angle: targetAngle,
                baseSize
              };
              renderParked();
            } else {
              parked = null;
              clear();
            }
            const res = activeResolve;
            activeResolve = null;
            if (res) res({ cancelled: false });
          }
        }

        rafId = global.requestAnimationFrame(frame);
      });
    }

    /**
     * Rapid-fire overlapping multi-shot barrage animation for New Battleships (20x20 Salvo).
     * Emerges the cannon once, swivels and fires all queued shells with staggered launch
     * intervals (~105-140ms), resolves each impact live via onShotImpact(index), and retracts.
     */
    function playSalvoAnimation(params) {
      cancel();

      const {
        originX,
        originY,
        seaWidth,
        cellSize,
        facingDir,
        neutralAngle,
        shots,
        staggerMs,
        hideCenterCannon,
        onShotLaunch,
        onShotImpact
      } = params || {};

      if (!Array.isArray(shots) || shots.length === 0) {
        return Promise.resolve({ cancelled: false });
      }

      const useFleetStripOrigins = Boolean(hideCenterCannon);
      const baseSize = clamp(seaWidth * 0.34, 96, 250);
      const fxScale = clamp(cellSize / 34, 0.58, 1.55);
      const muzzleDist = useFleetStripOrigins ? 0 : (cannonStyle === 'modern' ? 90 : 78) * (baseSize / 150);
      const defaultAngle =
        typeof neutralAngle === 'number'
          ? neutralAngle
          : facingDir >= 0
            ? 0
            : Math.PI;

      // +10% slower deliberate barrage cadence across stagger, flight & settle
      const count = shots.length;
      const stagger =
        typeof staggerMs === 'number'
          ? staggerMs
          : useFleetStripOrigins
            ? count >= 20
              ? 138
              : count >= 12
                ? 170
                : 204
            : count >= 18
              ? 116
              : count >= 10
                ? 130
                : 154;
      const flightDur = useFleetStripOrigins ? 650 : 594;
      const T_EMERGE_END = useFleetStripOrigins ? 0 : 242;
      const T_FIRST_LAUNCH = useFleetStripOrigins ? 210 : 286;

      const plan = shots.map((s, idx) => {
        const ox = typeof s.originX === 'number' ? s.originX : originX;
        const oy = typeof s.originY === 'number' ? s.originY : originY;
        const angle = Math.atan2(s.targetY - oy, s.targetX - ox);
        const launchAt = T_FIRST_LAUNCH + idx * stagger;
        return {
          index: idx,
          targetX: s.targetX,
          targetY: s.targetY,
          isHit: Boolean(s.isHit),
          isSunk: Boolean(s.isSunk),
          angle,
          muzzleX: ox + Math.cos(angle) * muzzleDist,
          muzzleY: oy + Math.sin(angle) * muzzleDist,
          launchAt,
          impactAt: launchAt + flightDur,
          launched: false,
          impacted: false,
          lastTrailAt: 0
        };
      });

      const lastLaunch = plan[plan.length - 1].launchAt;
      const lastImpact = plan[plan.length - 1].impactAt;
      const T_RETRACT_START = Math.max(lastLaunch + 242, lastImpact - 132);
      const T_RETRACT_END = T_RETRACT_START + 253;
      const T_DONE = Math.max(lastImpact + 418, T_RETRACT_END + 132);

      const particles = [];
      const rings = [];
      let lastLaunchElapsed = -999;
      let slowFrameStreak = 0;

      function getParticleBudget() {
        return lowPowerMode || adaptiveDownshift ? 56 : 150;
      }

      function spawnQuickMuzzle(shot) {
        const lite = lowPowerMode || adaptiveDownshift;
        particles.push({
          type: 'flash',
          x: shot.muzzleX,
          y: shot.muzzleY,
          angle: shot.angle,
          age: 0,
          life: 105,
          size: baseSize * 0.34
        });

        const smokeCount = lite ? 2 : 5;
        const maxP = getParticleBudget();
        for (let i = 0; i < smokeCount && particles.length < maxP; i++) {
          const spread = (Math.random() - 0.5) * 0.9;
          const speed = (55 + Math.random() * 140) * fxScale;
          const a = shot.angle + spread;
          particles.push({
            type: 'smoke',
            x: shot.muzzleX + Math.cos(a) * 4 * fxScale,
            y: shot.muzzleY + Math.sin(a) * 4 * fxScale,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed - 12 * fxScale,
            drag: 0.91,
            gravity: -10 * fxScale,
            r: (5 + Math.random() * 7) * fxScale,
            grow: 14 * fxScale,
            age: 0,
            life: 280 + Math.random() * 180,
            color: i % 2 === 0 ? '245, 238, 220' : '198, 206, 214',
            alpha: 0.55
          });
        }
      }

      function spawnSalvoHit(shot) {
        const sunk = shot.isSunk;
        const lite = lowPowerMode || adaptiveDownshift;
        particles.push({
          type: 'fireball',
          x: shot.targetX,
          y: shot.targetY,
          age: 0,
          life: sunk ? 380 : 250,
          maxR: cellSize * (sunk ? 1.65 : 1.05)
        });

        rings.push({
          x: shot.targetX,
          y: shot.targetY,
          r: cellSize * 0.2,
          maxR: cellSize * (sunk ? 2.1 : 1.25),
          age: 0,
          life: sunk ? 440 : 300,
          color: sunk ? '235, 68, 48' : '255, 168, 64',
          lineWidth: sunk ? 4.2 : 2.8
        });

        const sparks = lite ? (sunk ? 8 : 4) : sunk ? 18 : 9;
        const maxP = getParticleBudget();
        for (let i = 0; i < sparks && particles.length < maxP; i++) {
          const a = Math.random() * Math.PI * 2;
          const speed = (65 + Math.random() * (sunk ? 195 : 135)) * fxScale;
          particles.push({
            type: 'spark',
            x: shot.targetX,
            y: shot.targetY,
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed - 35 * fxScale,
            drag: 0.93,
            gravity: 280 * fxScale,
            r: (1.8 + Math.random() * 2.4) * fxScale,
            age: 0,
            life: 240 + Math.random() * 220,
            color: i % 2 === 0 ? '#FFD452' : '#FF5A2E'
          });
        }
      }

      function spawnSalvoMiss(shot) {
        const lite = lowPowerMode || adaptiveDownshift;
        rings.push({
          x: shot.targetX,
          y: shot.targetY,
          r: cellSize * 0.14,
          maxR: cellSize * 1.15,
          age: 0,
          life: 320,
          color: '235, 248, 255',
          lineWidth: 2.5
        });

        const drops = lite ? 4 : 8;
        const maxP = getParticleBudget();
        for (let i = 0; i < drops && particles.length < maxP; i++) {
          particles.push({
            type: 'droplet',
            x: shot.targetX + (Math.random() - 0.5) * 6,
            y: shot.targetY + (Math.random() - 0.5) * 4,
            vx: (Math.random() - 0.5) * 95 * fxScale,
            vy: -(95 + Math.random() * 125) * fxScale,
            drag: 0.97,
            gravity: 460 * fxScale,
            r: (1.8 + Math.random() * 2.4) * fxScale,
            age: 0,
            life: 240 + Math.random() * 160,
            color: i % 3 === 0 ? '#FFFFFF' : '#BBE7FF'
          });
        }
      }

      return new Promise((resolve) => {
        activeResolve = resolve;
        const startTime = performance.now();
        let prevTime = startTime;

        function frame(now) {
          const rawDeltaMs = now - prevTime;
          const dt = Math.min(0.05, rawDeltaMs / 1000);
          prevTime = now;
          const elapsed = now - startTime;
          const audio = AudioFX();

          // Auto-adapt on budget phones if sustained frame time exceeds ~34ms (< 29 FPS)
          if (!adaptiveDownshift && elapsed > 200) {
            if (rawDeltaMs > 34) {
              slowFrameStreak += 1;
              if (slowFrameStreak >= 6) {
                adaptiveDownshift = true;
                if (dpr > 1) resize();
              }
            } else {
              slowFrameStreak = 0;
            }
          }

          clear();

          // 1. Trigger staggered launches and impacts
          let activeShotIdx = 0;
          for (let i = 0; i < plan.length; i++) {
            const shot = plan[i];
            if (elapsed >= shot.launchAt) {
              activeShotIdx = i;
            }
            if (!shot.launched && elapsed >= shot.launchAt) {
              shot.launched = true;
              lastLaunchElapsed = elapsed;
              spawnQuickMuzzle(shot);
              if (typeof onShotLaunch === 'function') {
                onShotLaunch(shot.index);
              }
              if (audio) {
                audio.playCannonFire(cannonStyle, { intensity: 0.78 });
              }
            }
            if (!shot.impacted && elapsed >= shot.impactAt) {
              shot.impacted = true;
              if (typeof onShotImpact === 'function') {
                onShotImpact(shot.index);
              }
              if (shot.isHit) {
                spawnSalvoHit(shot);
                if (audio) {
                  audio.playHit(cannonStyle, { intensity: 0.85 });
                  if (shot.isSunk) {
                    audio.playSunk(cannonStyle);
                  }
                }
              } else {
                spawnSalvoMiss(shot);
                if (audio) {
                  audio.playMiss(cannonStyle, { intensity: 0.85 });
                }
              }
            }
          }

          // 2. Smooth cannon emergence, swivel between targets, recoil, and retraction
          let cannonScale = 1;
          let emergeProgress = 1;
          if (elapsed < T_EMERGE_END) {
            emergeProgress = clamp(elapsed / T_EMERGE_END, 0, 1);
            cannonScale = Math.max(0, easeOutBack(emergeProgress));
          } else if (elapsed >= T_RETRACT_START) {
            const rt = clamp((elapsed - T_RETRACT_START) / (T_RETRACT_END - T_RETRACT_START), 0, 1);
            cannonScale = Math.max(0, 1 - easeInBack(rt));
          }

          let cannonAngle = plan[0].angle;
          if (elapsed < plan[0].launchAt) {
            const at = clamp(elapsed / Math.max(1, plan[0].launchAt), 0, 1);
            cannonAngle = lerpAngle(defaultAngle, plan[0].angle, easeInOutCubic(at));
          } else if (activeShotIdx + 1 < plan.length) {
            const cur = plan[activeShotIdx];
            const nxt = plan[activeShotIdx + 1];
            const sw = clamp((elapsed - cur.launchAt) / Math.max(1, nxt.launchAt - cur.launchAt), 0, 1);
            cannonAngle = lerpAngle(cur.angle, nxt.angle, easeInOutCubic(sw));
          } else {
            cannonAngle = plan[plan.length - 1].angle;
          }

          let recoilPx = 0;
          const sinceFire = elapsed - lastLaunchElapsed;
          if (sinceFire >= 0 && sinceFire < 110) {
            const rt = sinceFire / 110;
            recoilPx = rt < 0.25 ? lerp(0, 17, rt / 0.25) : lerp(17, 0, (rt - 0.25) / 0.75);
          }

          if (!useFleetStripOrigins && cannonScale > 0.01) {
            drawCannon(originX, originY, cannonScale, cannonAngle, recoilPx, baseSize, emergeProgress);
          }

          // 3. Expanding impact rings
          for (let i = rings.length - 1; i >= 0; i--) {
            const ring = rings[i];
            ring.age += dt * 1000;
            if (ring.age < 0) continue;
            if (ring.age >= ring.life) {
              rings.splice(i, 1);
              continue;
            }
            const p = ring.age / ring.life;
            const curR = lerp(ring.r, ring.maxR, 1 - Math.pow(1 - p, 2));
            ctx.beginPath();
            ctx.arc(ring.x, ring.y, curR, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(${ring.color}, ${(1 - p) * 0.85})`;
            ctx.lineWidth = ring.lineWidth * (1 - p * 0.55);
            ctx.stroke();
          }

          // 4. All concurrently airborne shells in top-down perspective (scaled cleanly for 20x20 cells)
          const minBallR = clamp(cellSize * 0.14, 2.6, 6.8);
          const maxBallR = clamp(cellSize * 0.35, 7.2, 17.5);

          for (let i = 0; i < plan.length; i++) {
            const shot = plan[i];
            if (elapsed < shot.launchAt || elapsed >= shot.impactAt) continue;

            const u = clamp((elapsed - shot.launchAt) / flightDur, 0, 1);
            const heightFactor = 4 * u * (1 - u);
            const ballX = lerp(shot.muzzleX, shot.targetX, u);
            const ballY = lerp(shot.muzzleY, shot.targetY, u);

            // Subtle target lock pulse on incoming square
            drawTargetReticle(shot.targetX, shot.targetY, elapsed + i * 70, cellSize);

            // Ground shadow
            const shadowX = ballX + heightFactor * (18 * fxScale);
            const shadowY = ballY + heightFactor * (24 * fxScale);
            ctx.save();
            ctx.translate(shadowX, shadowY);
            ctx.beginPath();
            ctx.ellipse(
              0,
              0,
              lerp(5 * fxScale, 11 * fxScale, heightFactor),
              lerp(3.5 * fxScale, 7.5 * fxScale, heightFactor),
              shot.angle,
              0,
              Math.PI * 2
            );
            ctx.fillStyle = `rgba(3, 12, 24, ${lerp(0.45, 0.18, heightFactor)})`;
            ctx.fill();
            ctx.restore();

            // Light contrail puff (throttled automatically on low-power phones)
            const trailStep = lowPowerMode || adaptiveDownshift ? 96 : 52;
            if (elapsed - shot.lastTrailAt >= trailStep && particles.length < getParticleBudget()) {
              shot.lastTrailAt = elapsed;
              particles.push({
                type: 'smoke',
                x: ballX,
                y: ballY,
                vx: 0,
                vy: 0,
                drag: 0.92,
                gravity: 0,
                r: lerp(2.5 * fxScale, 5.5 * fxScale, heightFactor),
                grow: 5 * fxScale,
                age: 0,
                life: 165,
                color: cannonStyle === 'modern' ? '245, 232, 210' : '220, 228, 236',
                alpha: 0.3
              });
            }

            const ballRadius = lerp(minBallR, maxBallR, Math.pow(heightFactor, 0.9));
            if (cannonStyle === 'modern') {
              drawModernProjectile(ballX, ballY, shot.angle, ballRadius, heightFactor);
            } else {
              drawClassicCannonball(ballX, ballY, ballRadius, heightFactor);
            }
          }

          // 5. Particles (batched via pre-rendered offscreen sprites, zero per-particle save/restore)
          drawParticlesBatch(particles, dt);

          if (elapsed < T_DONE || particles.length > 0 || rings.length > 0) {
            rafId = global.requestAnimationFrame(frame);
          } else {
            rafId = null;
            clear();
            const res = activeResolve;
            activeResolve = null;
            if (res) res({ cancelled: false });
          }
        }

        rafId = global.requestAnimationFrame(frame);
      });
    }

    return {
      resize,
      setCannonStyle,
      getCannonStyle,
      setLowPowerMode,
      isLowPowerMode,
      aimParkedAt,
      clearParked,
      playShotAnimation,
      playSalvoAnimation,
      cancel
    };
  }

  global.Battleship = global.Battleship || {};
  global.Battleship.CannonFX = {
    createCannonController
  };
})(typeof window !== 'undefined' ? window : globalThis);
