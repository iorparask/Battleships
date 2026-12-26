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

  function createCannonController(canvas) {
    const ctx = canvas.getContext('2d');
    let dpr = Math.min(global.devicePixelRatio || 1, 2);
    let rafId = null;
    let activeResolve = null;
    let cannonStyle = 'classic'; // 'classic' | 'modern'
    let parked = null; // { playerId, getOriginRect, angle, baseSize }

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
      dpr = Math.min(global.devicePixelRatio || 1, 2);
      const w = global.innerWidth;
      const h = global.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderParked();
    }

    resize();
    global.addEventListener('resize', resize);

    function setCannonStyle(style) {
      cannonStyle = style === 'modern' ? 'modern' : 'classic';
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
     * Draws a top-down modern twin-barrel armored battleship gun turret (Iowa/modern naval style).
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

      // Rotate turret + twin barrels toward target
      ctx.rotate(angle);

      // Twin parallel rifled heavy battleship barrels (with recoil)
      ctx.save();
      ctx.translate(-recoilPx * s, 0);

      const barrelOffsets = [-11, 11];
      for (let i = 0; i < barrelOffsets.length; i++) {
        const by = barrelOffsets[i] * s;

        // Barrel shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
        ctx.beginPath();
        ctx.roundRect(16 * s, by - 4 * s, 66 * s, 11 * s, 2 * s);
        ctx.fill();

        // Main tapered matte battleship-steel gun barrel
        const bGrad = ctx.createLinearGradient(0, by - 6 * s, 0, by + 6 * s);
        bGrad.addColorStop(0, '#626E7B');
        bGrad.addColorStop(0.28, '#9BA7B4');
        bGrad.addColorStop(0.62, '#4A5561');
        bGrad.addColorStop(1, '#262D35');

        ctx.beginPath();
        ctx.moveTo(16 * s, by - 5.6 * s);
        ctx.lineTo(79 * s, by - 4.3 * s);
        ctx.lineTo(82 * s, by - 5.2 * s);
        ctx.lineTo(84 * s, by - 4.6 * s);
        ctx.lineTo(84 * s, by + 4.6 * s);
        ctx.lineTo(82 * s, by + 5.2 * s);
        ctx.lineTo(79 * s, by + 4.3 * s);
        ctx.lineTo(16 * s, by + 5.6 * s);
        ctx.closePath();
        ctx.fillStyle = bGrad;
        ctx.fill();
        ctx.strokeStyle = '#181E24';
        ctx.lineWidth = 1.6 * s;
        ctx.stroke();

        // Mid-barrel bore evacuator / fume extractor sleeve
        ctx.fillStyle = '#535F6C';
        ctx.strokeStyle = '#1F262D';
        ctx.lineWidth = 1.4 * s;
        ctx.beginPath();
        ctx.roundRect(47 * s, by - 6.2 * s, 14 * s, 12.4 * s, 2.5 * s);
        ctx.fill();
        ctx.stroke();

        // Top metallic specular ridge
        ctx.beginPath();
        ctx.moveTo(20 * s, by - 2.3 * s);
        ctx.lineTo(78 * s, by - 1.8 * s);
        ctx.strokeStyle = 'rgba(240, 248, 255, 0.36)';
        ctx.lineWidth = 1.8 * s;
        ctx.stroke();

        // Dark rifled muzzle bore
        ctx.beginPath();
        ctx.ellipse(83 * s, by, 1.8 * s, 3.3 * s, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#090C0F';
        ctx.fill();
      }
      ctx.restore();

      // Reinforced blast bags / gunport mantlets at turret face
      ctx.fillStyle = '#252C34';
      ctx.strokeStyle = '#13171C';
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.roundRect(18 * s, -17.5 * s, 10 * s, 13 * s, 3 * s);
      ctx.roundRect(18 * s, 4.5 * s, 10 * s, 13 * s, 3 * s);
      ctx.fill();
      ctx.stroke();

      // Optical rangefinder side pods (classic modern battleship turret ears)
      ctx.fillStyle = '#4B5663';
      ctx.strokeStyle = '#1D242B';
      ctx.lineWidth = 1.8 * s;
      ctx.beginPath();
      ctx.roundRect(-24 * s, -35 * s, 14 * s, 10 * s, 3 * s);
      ctx.roundRect(-24 * s, 25 * s, 14 * s, 10 * s, 3 * s);
      ctx.fill();
      ctx.stroke();

      // Sloped polygonal armored gunhouse
      const houseGrad = ctx.createLinearGradient(0, -30 * s, 0, 30 * s);
      houseGrad.addColorStop(0, '#8A97A5');
      houseGrad.addColorStop(0.26, '#A3B0BD');
      houseGrad.addColorStop(0.58, '#697684');
      houseGrad.addColorStop(1, '#3D4752');

      ctx.beginPath();
      ctx.moveTo(-40 * s, -22 * s);
      ctx.lineTo(-26 * s, -29 * s);
      ctx.lineTo(14 * s, -27 * s);
      ctx.lineTo(24 * s, -18 * s);
      ctx.lineTo(24 * s, 18 * s);
      ctx.lineTo(14 * s, 27 * s);
      ctx.lineTo(-26 * s, 29 * s);
      ctx.lineTo(-40 * s, 22 * s);
      ctx.closePath();
      ctx.fillStyle = houseGrad;
      ctx.fill();
      ctx.strokeStyle = '#1E252D';
      ctx.lineWidth = 2.4 * s;
      ctx.stroke();

      // Upper beveled roof armor plate
      ctx.beginPath();
      ctx.moveTo(-31 * s, -16 * s);
      ctx.lineTo(-20 * s, -21 * s);
      ctx.lineTo(10 * s, -19 * s);
      ctx.lineTo(16 * s, -12 * s);
      ctx.lineTo(16 * s, 12 * s);
      ctx.lineTo(10 * s, 19 * s);
      ctx.lineTo(-20 * s, 21 * s);
      ctx.lineTo(-31 * s, 16 * s);
      ctx.closePath();
      ctx.fillStyle = 'rgba(205, 218, 232, 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 28, 36, 0.55)';
      ctx.lineWidth = 1.6 * s;
      ctx.stroke();

      // Naval ID stripe & twin hatches + fire-control sensor dome on roof
      ctx.fillStyle = '#E0A83B';
      ctx.fillRect(-35 * s, -13 * s, 4.5 * s, 26 * s);

      ctx.fillStyle = '#38424D';
      ctx.strokeStyle = '#1B2229';
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.roundRect(-18 * s, -13 * s, 13 * s, 10 * s, 2 * s);
      ctx.roundRect(-18 * s, 3 * s, 13 * s, 10 * s, 2 * s);
      ctx.fill();
      ctx.stroke();

      // Fire-control radar dome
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
      const muzzleDist = (cannonStyle === 'modern' ? 84 : 78) * (baseSize / 150);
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

      // Timeline milestones (ms): skip emerge when cannon is already deployed on a hit streak
      const T_EMERGE_END = alreadyDeployed ? 0 : 250;
      const T_AIM_END = alreadyDeployed ? 190 : 450;
      const T_FIRE = T_AIM_END;
      const T_FLIGHT_DUR = 720;
      const T_IMPACT = T_FIRE + T_FLIGHT_DUR;
      const T_RETRACT_START = T_IMPACT + 190;
      const T_RETRACT_END = T_RETRACT_START + 260;
      const T_DONE = keepDeployed ? T_IMPACT + 440 : T_RETRACT_END + 140;

      parked = null;

      const particles = [];
      const rings = [];
      let fired = false;
      let impacted = false;
      let lastTrailTime = 0;

      function spawnMuzzleFX() {
        const s = baseSize / 150;
        const perpX = -Math.sin(targetAngle);
        const perpY = Math.cos(targetAngle);
        const muzzlePoints =
          cannonStyle === 'modern'
            ? [
                { x: muzzleX + perpX * 11 * s, y: muzzleY + perpY * 11 * s },
                { x: muzzleX - perpX * 11 * s, y: muzzleY - perpY * 11 * s }
              ]
            : [{ x: muzzleX, y: muzzleY }];

        for (let m = 0; m < muzzlePoints.length; m++) {
          const mp = muzzlePoints[m];
          particles.push({
            type: 'flash',
            x: mp.x,
            y: mp.y,
            angle: targetAngle,
            age: 0,
            life: 130,
            size: baseSize * (cannonStyle === 'modern' ? 0.3 : 0.38)
          });

          const puffsPerBarrel = cannonStyle === 'modern' ? 11 : 18;
          for (let i = 0; i < puffsPerBarrel; i++) {
            const spread = (Math.random() - 0.5) * 0.95;
            const speed = (70 + Math.random() * 190) * fxScale;
            const a = targetAngle + spread;
            particles.push({
              type: 'smoke',
              x: mp.x + Math.cos(a) * (4 + Math.random() * 8) * fxScale,
              y: mp.y + Math.sin(a) * (4 + Math.random() * 8) * fxScale,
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
              audio.playCannonFire();
              audio.playWhistle(T_FLIGHT_DUR);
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
                audio.playHit();
                if (isSunk) audio.playSunk();
              }
            } else {
              spawnMissFX();
              if (audio) audio.playMiss();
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
            // then converges directly under the ball right at impact.
            const shadowX = ballX + heightFactor * (26 * fxScale);
            const shadowY = ballY + heightFactor * (34 * fxScale);

            ctx.save();
            ctx.beginPath();
            ctx.ellipse(
              shadowX,
              shadowY,
              lerp(7 * fxScale, 14 * fxScale, heightFactor),
              lerp(5 * fxScale, 10 * fxScale, heightFactor),
              0,
              0,
              Math.PI * 2
            );
            ctx.fillStyle = `rgba(3, 12, 24, ${lerp(0.5, 0.22, heightFactor)})`;
            ctx.fill();
            ctx.restore();

            // Subtle smoke trail puffs along the top-down flight path
            if (elapsed - lastTrailTime >= 24) {
              lastTrailTime = elapsed;
              particles.push({
                type: 'smoke',
                x: ballX,
                y: ballY,
                vx: (Math.random() - 0.5) * 12 * fxScale,
                vy: (Math.random() - 0.5) * 12 * fxScale,
                drag: 0.93,
                gravity: 0,
                r: lerp(3.4 * fxScale, 8 * fxScale, heightFactor),
                grow: 8 * fxScale,
                age: 0,
                life: 230,
                color: '220, 228, 236',
                alpha: 0.36
              });
            }

            // Dramatic top-down perspective scale: small -> large at apex -> small
            const minBallR = clamp(cellSize * 0.2, 6.5, 17);
            const maxBallR = clamp(cellSize * 0.62, 20, 54);
            const ballRadius = lerp(minBallR, maxBallR, Math.pow(heightFactor, 0.9));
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
            ctx.lineWidth = lerp(1, 2, heightFactor);
            ctx.stroke();
          }

          // 7. Update & draw particles (flash, fireball, smoke, sparks, water droplets)
          for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.age += dt * 1000;
            if (p.age >= p.life) {
              particles.splice(i, 1);
              continue;
            }
            const progress = p.age / p.life;

            if (p.type === 'flash') {
              ctx.save();
              ctx.translate(p.x, p.y);
              ctx.rotate(p.angle);
              const s = p.size * (1 - progress * 0.35);
              const grad = ctx.createRadialGradient(s * 0.35, 0, 2, s * 0.45, 0, s);
              grad.addColorStop(0, `rgba(255, 255, 240, ${1 - progress})`);
              grad.addColorStop(0.4, `rgba(255, 195, 70, ${(1 - progress) * 0.9})`);
              grad.addColorStop(1, 'rgba(255, 90, 20, 0)');
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.ellipse(s * 0.42, 0, s * 0.9, s * 0.42, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            } else if (p.type === 'fireball') {
              const curR = p.maxR * Math.sin(progress * Math.PI * 0.85);
              const alpha = 1 - progress;
              const grad = ctx.createRadialGradient(p.x, p.y, curR * 0.1, p.x, p.y, Math.max(1, curR));
              grad.addColorStop(0, `rgba(255, 252, 220, ${alpha})`);
              grad.addColorStop(0.38, `rgba(255, 165, 40, ${alpha * 0.92})`);
              grad.addColorStop(0.75, `rgba(217, 43, 43, ${alpha * 0.7})`);
              grad.addColorStop(1, 'rgba(140, 20, 15, 0)');
              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.arc(p.x, p.y, Math.max(1, curR), 0, Math.PI * 2);
              ctx.fill();
            } else if (p.type === 'smoke') {
              p.vx *= Math.pow(p.drag, dt * 60);
              p.vy = p.vy * Math.pow(p.drag, dt * 60) + p.gravity * dt;
              p.x += p.vx * dt;
              p.y += p.vy * dt;
              const r = p.r + p.grow * progress;
              const a = p.alpha * (1 - progress);
              ctx.beginPath();
              ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
              ctx.fillStyle = `rgba(${p.color}, ${a})`;
              ctx.fill();
            } else if (p.type === 'spark' || p.type === 'droplet') {
              p.vx *= Math.pow(p.drag, dt * 60);
              p.vy += p.gravity * dt;
              p.x += p.vx * dt;
              p.y += p.vy * dt;
              const alpha = 1 - progress;
              ctx.save();
              ctx.globalAlpha = alpha;
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.r * (1 - progress * 0.45), 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
          }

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

    return {
      resize,
      setCannonStyle,
      getCannonStyle,
      aimParkedAt,
      clearParked,
      playShotAnimation,
      cancel
    };
  }

  global.Battleship = global.Battleship || {};
  global.Battleship.CannonFX = {
    createCannonController
  };
})(typeof window !== 'undefined' ? window : globalThis);
