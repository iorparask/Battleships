(function (global) {
  'use strict';

  /**
   * Generates recessed Hasbro-style peg sockets aligned to exact grid cell centers
   * along the horizontal centerline (y = 50).
   */
  function renderPegSockets(length) {
    let out = '';
    for (let i = 0; i < length; i++) {
      const cx = i * 100 + 50;
      out +=
        `<circle cx="${cx}" cy="50" r="11" fill="#3B434B" stroke="#A8B3BD" stroke-width="2" opacity="0.88"/>` +
        `<circle cx="${cx}" cy="50" r="6.5" fill="#23292F"/>`;
    }
    return out;
  }

  let svgCounter = 0;

  /**
   * Top-down classic battleship-grey warship silhouettes in horizontal coordinate space
   * (0..length*100 by 0..100). Uses unique gradient IDs per instance so hidden docks
   * never collide with visible board SVGs.
   */
  function getHorizontalShipMarkup(shipId, length, uid) {
    const sockets = renderPegSockets(length);
    const gid = `hull-${shipId}-${uid}`;

    switch (shipId) {
      case 'carrier':
        // 500 x 100 — Aircraft Carrier with angled flight deck & starboard island
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#9CA6B0"/>
              <stop offset="45%" stop-color="#7D8790"/>
              <stop offset="100%" stop-color="#58616A"/>
            </linearGradient>
          </defs>
          <path d="M 16,26 L 68,14 L 442,14 L 488,30 L 492,50 L 488,70 L 442,86 L 68,86 L 16,74 Z"
                fill="url(#${gid})" stroke="#394047" stroke-width="3.5" stroke-linejoin="round"/>
          <!-- Flight deck outline -->
          <path d="M 24,31 L 72,21 L 436,21 L 478,34 L 478,66 L 436,79 L 72,79 L 24,69 Z"
                fill="#6C7680" stroke="#9EA8B2" stroke-width="1.5"/>
          <!-- Runway center dashes -->
          <line x1="42" y1="50" x2="462" y2="50" stroke="#D5DCE2" stroke-width="2.5" stroke-dasharray="18 14" opacity="0.65"/>
          <!-- Angled landing stripe -->
          <line x1="110" y1="26" x2="355" y2="75" stroke="#D5DCE2" stroke-width="2" stroke-dasharray="10 10" opacity="0.45"/>
          <!-- Starboard control island -->
          <rect x="268" y="16" width="84" height="19" rx="4" fill="#4C555E" stroke="#2D3339" stroke-width="2"/>
          <rect x="292" y="19" width="24" height="12" rx="2" fill="#353C43"/>
          <circle cx="332" cy="25" r="5" fill="#A3ADB6" stroke="#2D3339" stroke-width="1.5"/>
          <!-- Deck elevators -->
          <rect x="148" y="75" width="32" height="9" rx="1.5" fill="#525B64" stroke="#394047" stroke-width="1.5"/>
          <rect x="372" y="75" width="32" height="9" rx="1.5" fill="#525B64" stroke="#394047" stroke-width="1.5"/>
          ${sockets}
        `;

      case 'battleship':
        // 400 x 100 — Heavy Battleship with dual forward & aft turrets + armored bridge
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#A3ADB6"/>
              <stop offset="50%" stop-color="#7D8790"/>
              <stop offset="100%" stop-color="#535C65"/>
            </linearGradient>
          </defs>
          <path d="M 14,34 L 58,17 L 315,17 L 372,32 L 392,50 L 372,68 L 315,83 L 58,83 L 14,66 Z"
                fill="url(#${gid})" stroke="#383F46" stroke-width="3.5" stroke-linejoin="round"/>
          <!-- Inner teak/steel deck -->
          <path d="M 28,38 L 68,25 L 308,25 L 358,38 L 374,50 L 358,62 L 308,75 L 68,75 L 28,62 Z"
                fill="#8B959E" stroke="#59626B" stroke-width="1.5"/>
          <!-- Central armored superstructure -->
          <rect x="142" y="29" width="114" height="42" rx="8" fill="#5F6973" stroke="#383F46" stroke-width="2"/>
          <rect x="172" y="36" width="52" height="28" rx="5" fill="#464E56" stroke="#2C3238" stroke-width="1.5"/>
          <!-- Forward turret (pointing bow/right) -->
          <rect x="300" y="37" width="26" height="26" rx="5" fill="#4D565F" stroke="#2D3339" stroke-width="2"/>
          <line x1="326" y1="44" x2="356" y2="44" stroke="#2E343A" stroke-width="3.5" stroke-linecap="round"/>
          <line x1="326" y1="50" x2="359" y2="50" stroke="#2E343A" stroke-width="3.5" stroke-linecap="round"/>
          <line x1="326" y1="56" x2="356" y2="56" stroke="#2E343A" stroke-width="3.5" stroke-linecap="round"/>
          <!-- Aft turret (pointing stern/left) -->
          <rect x="74" y="37" width="26" height="26" rx="5" fill="#4D565F" stroke="#2D3339" stroke-width="2"/>
          <line x1="46" y1="45" x2="74" y2="45" stroke="#2E343A" stroke-width="3.5" stroke-linecap="round"/>
          <line x1="46" y1="55" x2="74" y2="55" stroke="#2E343A" stroke-width="3.5" stroke-linecap="round"/>
          ${sockets}
        `;

      case 'cruiser':
        // 300 x 100 — Sleek Cruiser with bridge, funnel & twin turrets
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#A4AEB7"/>
              <stop offset="50%" stop-color="#7D8790"/>
              <stop offset="100%" stop-color="#555E67"/>
            </linearGradient>
          </defs>
          <path d="M 16,35 L 54,20 L 228,20 L 274,35 L 290,50 L 274,65 L 228,80 L 54,80 L 16,65 Z"
                fill="url(#${gid})" stroke="#383F46" stroke-width="3.5" stroke-linejoin="round"/>
          <path d="M 28,39 L 62,28 L 222,28 L 262,40 L 273,50 L 262,60 L 222,72 L 62,72 L 28,61 Z"
                fill="#8C969F" stroke="#5B646D" stroke-width="1.5"/>
          <!-- Midship bridge -->
          <rect x="112" y="32" width="76" height="36" rx="7" fill="#5D6770" stroke="#363D44" stroke-width="2"/>
          <rect x="132" y="38" width="36" height="24" rx="4" fill="#444C54"/>
          <!-- Forward gun -->
          <circle cx="222" cy="50" r="11" fill="#4E5760" stroke="#2D3339" stroke-width="2"/>
          <line x1="232" y1="47" x2="256" y2="47" stroke="#2E343A" stroke-width="3" stroke-linecap="round"/>
          <line x1="232" y1="53" x2="256" y2="53" stroke="#2E343A" stroke-width="3" stroke-linecap="round"/>
          <!-- Aft gun -->
          <circle cx="78" cy="50" r="10" fill="#4E5760" stroke="#2D3339" stroke-width="2"/>
          <line x1="56" y1="50" x2="69" y2="50" stroke="#2E343A" stroke-width="3" stroke-linecap="round"/>
          ${sockets}
        `;

      case 'submarine':
        // 300 x 100 — Classic rounded Submarine with dive planes & conning tower
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#8E98A2"/>
              <stop offset="50%" stop-color="#6A747E"/>
              <stop offset="100%" stop-color="#454E56"/>
            </linearGradient>
          </defs>
          <!-- Stern & bow diving planes -->
          <rect x="34" y="16" width="16" height="68" rx="4" fill="#545E67" stroke="#31383E" stroke-width="2.5"/>
          <rect x="218" y="21" width="14" height="58" rx="4" fill="#545E67" stroke="#31383E" stroke-width="2.5"/>
          <!-- Teardrop pressure hull -->
          <path d="M 16,50 C 16,38 42,26 86,24 L 228,24 C 266,24 288,35 288,50 C 288,65 266,76 228,76 L 86,76 C 42,74 16,62 16,50 Z"
                fill="url(#${gid})" stroke="#2F353C" stroke-width="3.5"/>
          <!-- Dorsal spine highlight -->
          <line x1="48" y1="50" x2="262" y2="50" stroke="#A6B0B9" stroke-width="4" stroke-linecap="round" opacity="0.45"/>
          <!-- Conning tower / sail -->
          <rect x="128" y="37" width="60" height="26" rx="12" fill="#4C555E" stroke="#2B3137" stroke-width="2.2"/>
          <circle cx="168" cy="50" r="6" fill="#8C96A0" stroke="#2B3137" stroke-width="1.5"/>
          ${sockets}
        `;

      case 'destroyer':
      default:
        // 200 x 100 — Nimble Destroyer / Patrol Boat
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#A6B0B9"/>
              <stop offset="50%" stop-color="#7D8790"/>
              <stop offset="100%" stop-color="#545D66"/>
            </linearGradient>
          </defs>
          <path d="M 16,34 L 46,21 L 136,21 L 176,36 L 190,50 L 176,64 L 136,79 L 46,79 L 16,66 Z"
                fill="url(#${gid})" stroke="#383F46" stroke-width="3.5" stroke-linejoin="round"/>
          <path d="M 28,39 L 54,29 L 132,29 L 164,40 L 174,50 L 164,60 L 132,71 L 54,71 L 28,61 Z"
                fill="#8D97A0" stroke="#59626B" stroke-width="1.5"/>
          <!-- Compact bridge -->
          <rect x="74" y="33" width="44" height="34" rx="6" fill="#5A646D" stroke="#343B42" stroke-width="2"/>
          <!-- Forward cannon -->
          <circle cx="136" cy="50" r="10" fill="#4A535C" stroke="#2C3238" stroke-width="2"/>
          <line x1="145" y1="50" x2="165" y2="50" stroke="#2D3339" stroke-width="3.2" stroke-linecap="round"/>
          <!-- Aft depth charge racks -->
          <rect x="34" y="38" width="16" height="6" rx="1.5" fill="#475058"/>
          <rect x="34" y="56" width="16" height="6" rx="1.5" fill="#475058"/>
          ${sockets}
        `;
    }
  }

  /**
   * Returns a complete inline SVG string sized for either Horizontal (length*100 x 100)
   * or Vertical (100 x length*100) grid placement.
   */
  function getShipSVG(shipId, length, orientation, opts) {
    const dir = orientation === 'V' ? 'V' : 'H';
    const isSunk = Boolean(opts && opts.sunk);
    const isMini = Boolean(opts && opts.mini);
    const uid = ++svgCounter;
    const inner = getHorizontalShipMarkup(shipId, length, uid);

    const w = dir === 'H' ? length * 100 : 100;
    const h = dir === 'H' ? 100 : length * 100;
    const body =
      dir === 'V'
        ? `<g transform="translate(100, 0) rotate(90)">${inner}</g>`
        : inner;

    const classes = ['ship-svg'];
    if (isSunk) classes.push('ship-svg--sunk');
    if (isMini) classes.push('ship-svg--mini');

    return `<svg class="${classes.join(' ')}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${body}</svg>`;
  }

  global.Battleship = global.Battleship || {};
  global.Battleship.ShipsSVG = {
    getShipSVG
  };
})(typeof window !== 'undefined' ? window : globalThis);
