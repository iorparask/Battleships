(function (global) {
  'use strict';

  const Rules =
    (global.Battleship && global.Battleship.SalvoRules) ||
    (typeof require !== 'undefined' ? require('./salvo-rules.js') : null);

  /**
   * Photorealistic raster ship sprite paths (real Public Domain / CC photography
   * cut out cleanly onto transparent RGBA PNGs — 7 Modern steel warships +
   * 7 Classic 19th-century sailing ships & copper Nautilus).
   */
  const SHIP_SPRITE_IDS = Object.freeze([
    'carrier',
    'battleship',
    'cruiser',
    'submarine',
    'corvette',
    'destroyer',
    'patrol'
  ]);

  /**
   * Per-ship board-plane visual tuning so real 3/4 photographic silhouettes span
   * their occupied cells cleanly without unnatural distortion:
   *  - widthPct / heightPct: size inside the horizontal hull strip (height > 100% lets
   *    tall masts & sails rise naturally just above the waterline row).
   *  - fit: 'contain' keeps exact photo aspect; 'fill' applies gentle optical
   *    un-foreshortening (<= 1.45x) for 3/4 bow-quarter naval photographs.
   */
  const BOARD_TUNING = Object.freeze({
    modern: Object.freeze({
      carrier:    { w: 98, h: 96,  fit: 'contain', pos: '50% 82%' },
      battleship: { w: 96, h: 162, fit: 'fill',    pos: '50% 100%' },
      cruiser:    { w: 88, h: 170, fit: 'fill',    pos: '50% 100%' },
      destroyer:  { w: 96, h: 150, fit: 'contain', pos: '50% 100%' },
      patrol:     { w: 96, h: 122, fit: 'contain', pos: '50% 100%' },
      corvette:   { w: 96, h: 86,  fit: 'contain', pos: '50% 94%' },
      submarine:  { w: 96, h: 40,  fit: 'contain', pos: '50% 100%' }
    }),
    classic: Object.freeze({
      carrier:    { w: 86, h: 112, fit: 'fill',    pos: '50% 96%' },
      battleship: { w: 96, h: 168, fit: 'fill',    pos: '50% 100%' },
      cruiser:    { w: 92, h: 172, fit: 'fill',    pos: '50% 100%' },
      destroyer:  { w: 82, h: 160, fit: 'contain', pos: '50% 100%' },
      patrol:     { w: 94, h: 146, fit: 'contain', pos: '50% 100%' },
      corvette:   { w: 92, h: 102, fit: 'contain', pos: '50% 96%' },
      submarine:  { w: 96, h: 40,  fit: 'contain', pos: '50% 100%' }
    })
  });

  function getSpritePath(shipId, style) {
    const era = style === 'classic' ? 'classic' : 'modern';
    const id = SHIP_SPRITE_IDS.includes(shipId) ? shipId : 'patrol';
    return `assets/ships/${era}-${id}.png`;
  }

  /**
   * Subtle translucent footprint pads marking every exact occupied square on the
   * 20x20 ocean grid (critical for non-linear T-5, L-4, 2x5, and diagonal clarity).
   */
  function renderCellPads(offsets, bounds) {
    let out = '<div class="ship-cell-pads" aria-hidden="true">';
    const wPct = (100 / bounds.cols).toFixed(4);
    const hPct = (100 / bounds.rows).toFixed(4);
    for (let i = 0; i < offsets.length; i++) {
      const o = offsets[i];
      const leftPct = ((o.dc / bounds.cols) * 100).toFixed(4);
      const topPct = ((o.dr / bounds.rows) * 100).toFixed(4);
      out += `<span class="ship-cell-pad" style="left:${leftPct}%;top:${topPct}%;width:${wPct}%;height:${hPct}%;"></span>`;
    }
    out += '</div>';
    return out;
  }

  /**
   * Builds the upright photographic ship inner plane (real PNG cutout + subtle
   * player-colored Blue/Red anti-fouling hull waterline along the keel).
   */
  function buildHullImageMarkup(shipId, style, tune, extraInner) {
    const src = getSpritePath(shipId, style);
    const imgStyle = `width:${tune.w}%;height:${tune.h}%;object-fit:${tune.fit};object-position:${tune.pos};`;
    return (
      `${extraInner || ''}` +
      `<img class="ship-sprite-img" src="${src}" alt="" draggable="false" decoding="async" style="${imgStyle}" />` +
      `<span class="ship-sprite-keel" aria-hidden="true"></span>`
    );
  }

  /**
   * Renders a photorealistic PNG ship sprite fitted accurately to its exact
   * 20x20 board footprint across ALL rotations (H, V, D1, D2, 0, 90, 180, 270).
   */
  function getShipSVG(shipId, rotation, opts) {
    const spec = Rules.getShipSpec(shipId);
    if (!spec) return '';
    const rot = spec.rotations.includes(rotation) ? rotation : spec.rotations[0];
    const isSunk = Boolean(opts && opts.sunk);
    const isMini = Boolean(opts && opts.mini);
    const style = opts && opts.style === 'classic' ? 'classic' : 'modern';
    const playerId = opts && opts.playerId === 2 ? 2 : 1;

    const offsets = Rules.getRotationOffsets(shipId, rot);
    const bounds = Rules.getRotationBounds(shipId, rot);
    const tune = (BOARD_TUNING[style] && BOARD_TUNING[style][shipId]) || BOARD_TUNING.modern.patrol;

    let planeStyle = 'left:0;top:0;width:100%;height:100%;';
    let extraInner = '';

    if (spec.shape === 'rect2x5') {
      if (rot === 'V') {
        // Vertical 2x5 container (cols=2, rows=5): inner 5x2 plane rotated -90deg fits 100% exactly
        planeStyle =
          'left:50%;top:50%;width:250%;height:40%;transform:translate(-50%,-50%) rotate(-90deg);';
      }
    } else if (spec.shape === 't5') {
      // Base upright T-5 is rotation '180' (hull on bottom row (2,0)-(2,2), sail in (1,1), slender periscope in (0,1))
      const angleMap = { '180': 0, '270': 90, '0': 180, '90': -90 };
      const deg = angleMap[rot] || 0;
      planeStyle =
        deg === 0
          ? 'left:0;top:0;width:100%;height:100%;'
          : `left:50%;top:50%;width:100%;height:100%;transform:translate(-50%,-50%) rotate(${deg}deg);`;
      // Slender periscope rod extruding cleanly into edge square (0,1) while hull & sail stay realistically compact
      extraInner = `<span class="sub-periscope-mast sub-periscope-mast--${style}" aria-hidden="true"></span>`;
    } else if (spec.shape === 'l4') {
      // Base upright L-4 is rotation '0' (hull across bottom row (1,0)-(1,2), stern superstructure in (0,0))
      if (rot === '180') {
        planeStyle = 'left:50%;top:50%;width:100%;height:100%;transform:translate(-50%,-50%) rotate(180deg);';
      } else if (rot === '90' || rot === '270') {
        const deg = rot === '90' ? 90 : -90;
        planeStyle = `left:50%;top:50%;width:150%;height:66.6667%;transform:translate(-50%,-50%) rotate(${deg}deg);`;
      }
    } else {
      // Linear ships: line5, line4, line3, line2
      const len = spec.cellsCount;
      if (rot === 'V') {
        // Vertical 1xL container: inner Lx1 plane rotated -90deg fits 100% exactly with zero squish
        planeStyle = `left:50%;top:50%;width:${len * 100}%;height:${(100 / len).toFixed(4)}%;transform:translate(-50%,-50%) rotate(-90deg);`;
      } else if (rot === 'D1' || rot === 'D2') {
        // Diagonal LxL square: both D1 (+45deg) and D2 (-45deg) remain right-side-up!
        const deg = rot === 'D1' ? 45 : -45;
        const diagW = len <= 2 ? 128 : 134;
        planeStyle = `left:50%;top:50%;width:${diagW}%;height:${(100 / len).toFixed(4)}%;transform:translate(-50%,-50%) rotate(${deg}deg);`;
      }
    }

    const classes = [
      'ship-svg',
      'ship-sprite',
      `ship-sprite--p${playerId}`,
      `ship-sprite--${style}`,
      `ship-sprite--shape-${spec.shape}`
    ];
    if (isSunk) classes.push('ship-svg--sunk', 'ship-sprite--sunk');
    if (isMini) classes.push('ship-svg--mini', 'ship-sprite--mini');

    const pads = isMini ? '' : renderCellPads(offsets, bounds);
    const hullMarkup = buildHullImageMarkup(shipId, style, tune, extraInner);

    return (
      `<div class="${classes.join(' ')}" data-ship-id="${shipId}" data-rot="${rot}" aria-hidden="true">` +
      pads +
      `<div class="ship-sprite-plane" style="${planeStyle}">${hullMarkup}</div>` +
      `</div>`
    );
  }

  /**
   * True upright photorealistic side-profile PNG sprite used everywhere outside
   * rotated grid cells:
   *  - Bottom Firing Fleet Strip (each afloat boat firing its barrage shells)
   *  - Right-Side Desktop Fleet Rail & Mobile Horizontal Top Fleet Bar
   *  - Deploy Dock Previews & Sunk Ship Popup
   */
  function getSideProfileSVG(shipId, opts) {
    const spec = Rules.getShipSpec(shipId);
    if (!spec) return '';
    const isSunk = Boolean(opts && opts.sunk);
    const isMini = Boolean(opts && opts.mini);
    const style = opts && opts.style === 'classic' ? 'classic' : 'modern';
    const playerId = opts && opts.playerId === 2 ? 2 : 1;
    const src = getSpritePath(shipId, style);

    const classes = [
      'ship-svg',
      'ship-svg--profile',
      'ship-sprite',
      'ship-sprite--profile',
      `ship-sprite--p${playerId}`,
      `ship-sprite--${style}`
    ];
    if (isSunk) classes.push('ship-svg--sunk', 'ship-sprite--sunk');
    if (isMini) classes.push('ship-svg--mini', 'ship-sprite--mini');

    return (
      `<div class="${classes.join(' ')}" data-ship-id="${shipId}" aria-hidden="true">` +
      `<img class="ship-sprite-img ship-sprite-img--profile" src="${src}" alt="" draggable="false" decoding="async" />` +
      `<span class="ship-sprite-keel ship-sprite-keel--profile" aria-hidden="true"></span>` +
      `</div>`
    );
  }

  /**
   * Fleet status bar icon — uses the same real photorealistic PNG ship sprite
   * on BOTH the Desktop right-side rail AND the Mobile horizontal top bar.
   */
  function getSidebarSVG(shipId, opts) {
    return getSideProfileSVG(shipId, {
      ...(opts || {}),
      mini: true
    });
  }

  /**
   * Compact polyomino cell-grid silhouette badge rendered at the top of each
   * right-side fleet rail box so players immediately recognize the exact shape
   * they are hunting (2x5, 5x1, 4x1, T-5, L-4, 3x1, 2x1).
   */
  function getShapeIconSVG(shipId, opts) {
    const spec = Rules.getShipSpec(shipId);
    if (!spec) return '';
    const playerId = opts && opts.playerId === 2 ? 2 : 1;
    const isSunk = Boolean(opts && opts.sunk);
    // Display Submarine in upright inverted-T ('180') matching its hull + periscope silhouette
    const displayRot = spec.shape === 't5' ? '180' : spec.rotations[0];
    const offsets = Rules.getRotationOffsets(shipId, displayRot);
    const bounds = Rules.getRotationBounds(shipId, displayRot);

    const pitch = 10;
    const pad = 1;
    const w = bounds.cols * pitch + pad * 2;
    const h = bounds.rows * pitch + pad * 2;

    const fill = isSunk
      ? 'rgba(248, 113, 113, 0.55)'
      : playerId === 2
        ? '#FCA5A5'
        : '#93C5FD';
    const stroke = isSunk
      ? '#991B1B'
      : playerId === 2
        ? '#B91C1C'
        : '#1D4ED8';

    let rects = '';
    for (let i = 0; i < offsets.length; i++) {
      const x = pad + offsets[i].dc * pitch + 1;
      const y = pad + offsets[i].dr * pitch + 1;
      rects += `<rect x="${x}" y="${y}" width="8" height="8" rx="1.6" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`;
    }

    return (
      `<svg class="fleet-shape-svg${isSunk ? ' fleet-shape-svg--sunk' : ''}" ` +
      `viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">` +
      rects +
      `</svg>`
    );
  }

  const SalvoShipsSVG = {
    SHIP_SPRITE_IDS,
    getSpritePath,
    getShipSVG,
    getSideProfileSVG,
    getSidebarSVG,
    getShapeIconSVG
  };

  global.Battleship = global.Battleship || {};
  global.Battleship.SalvoShipsSVG = SalvoShipsSVG;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SalvoShipsSVG;
  }
})(typeof window !== 'undefined' ? window : globalThis);
