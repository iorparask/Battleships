(function (global) {
  'use strict';

  /**
   * Generates recessed Hasbro-style peg sockets aligned to exact grid cell centers
   * along the horizontal centerline (y = 50).
   */
  function renderPegSockets(length, isClassic) {
    let out = '';
    const rim = isClassic ? '#D9B878' : '#A8B3BD';
    const outer = isClassic ? '#4B311B' : '#3B434B';
    const core = isClassic ? '#29190C' : '#23292F';
    for (let i = 0; i < length; i++) {
      const cx = i * 100 + 50;
      out +=
        `<circle cx="${cx}" cy="50" r="10.5" fill="${outer}" stroke="${rim}" stroke-width="2" opacity="0.88"/>` +
        `<circle cx="${cx}" cy="50" r="6" fill="${core}"/>`;
    }
    return out;
  }

  /**
   * Draws a single top-down billowing 19th-century square sail across an oak yardarm
   * centered at mastX, arching forward (+x) in the wind.
   */
  function renderSquareSail(mastX, halfSpan, belly, uid, idx) {
    const sgid = `sail-${uid}-${idx}`;
    const tipX = mastX + belly;
    return `
      <defs>
        <linearGradient id="${sgid}" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#D7C7A5"/>
          <stop offset="55%" stop-color="#F7F0DF"/>
          <stop offset="100%" stop-color="#E5D7BA"/>
        </linearGradient>
      </defs>
      <!-- Sail cast shadow onto wooden deck -->
      <path d="M ${mastX - 2},${50 - halfSpan + 3} Q ${tipX + 5},53 ${mastX - 2},${50 + halfSpan + 3} Q ${mastX + belly * 0.35},53 ${mastX - 2},${50 - halfSpan + 3} Z"
            fill="rgba(22, 12, 5, 0.28)"/>
      <!-- Wooden yardarm spar -->
      <line x1="${mastX}" y1="${50 - halfSpan - 3}" x2="${mastX}" y2="${50 + halfSpan + 3}"
            stroke="#3B2210" stroke-width="4.2" stroke-linecap="round"/>
      <!-- Billowing cream-white canvas sail -->
      <path d="M ${mastX + 1},${50 - halfSpan} Q ${tipX},50 ${mastX + 1},${50 + halfSpan} Q ${mastX + belly * 0.38},50 ${mastX + 1},${50 - halfSpan} Z"
            fill="url(#${sgid})" stroke="#8C7450" stroke-width="2" stroke-linejoin="round"/>
      <!-- Canvas stitch rib lines -->
      <path d="M ${mastX + 2},${50 - halfSpan * 0.45} Q ${mastX + belly * 0.65},${50 - halfSpan * 0.35} ${mastX + belly * 0.72},${50 - halfSpan * 0.32}"
            stroke="#BFA982" stroke-width="1.2" fill="none" opacity="0.6"/>
      <path d="M ${mastX + 2},${50 + halfSpan * 0.45} Q ${mastX + belly * 0.65},${50 + halfSpan * 0.35} ${mastX + belly * 0.72},${50 + halfSpan * 0.32}"
            stroke="#BFA982" stroke-width="1.2" fill="none" opacity="0.6"/>
      <!-- Mast cap -->
      <circle cx="${mastX}" cy="50" r="4.8" fill="#59351A" stroke="#2B170A" stroke-width="1.8"/>
    `;
  }

  /**
   * Top-down 19th-century wooden sailing warships (Age of Sail) in horizontal coordinate space.
   * Even the submarine ("Nautilus") features a 19th-century Fulton-inspired copper/timber hull with a deck sail!
   */
  function getClassicShipMarkup(shipId, length, uid) {
    const sockets = renderPegSockets(length, true);
    const gid = `wood-${shipId}-${uid}`;

    switch (shipId) {
      case 'carrier':
        // 500 x 100 — 1st-Rate Man-of-War (3-masted Ship of the Line)
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#8A562E"/>
              <stop offset="50%" stop-color="#6B3F1E"/>
              <stop offset="100%" stop-color="#472811"/>
            </linearGradient>
          </defs>
          <!-- Long wooden bowsprit & jibboom -->
          <line x1="436" y1="50" x2="496" y2="50" stroke="#4D2C14" stroke-width="5.5" stroke-linecap="round"/>
          <!-- Small triangular jib sail on bowsprit -->
          <path d="M 442,50 Q 466,35 490,49 Q 468,54 442,50 Z" fill="#F3E9D2" stroke="#8C7450" stroke-width="1.6"/>
          <!-- Broad oak warship hull with ornate flat stern gallery -->
          <path d="M 16,22 L 58,15 L 352,15 C 404,17 444,32 458,50 C 444,68 404,83 352,85 L 58,85 L 16,78 Z"
                fill="url(#${gid})" stroke="#2C180A" stroke-width="3.8" stroke-linejoin="round"/>
          <!-- Planked teak main deck -->
          <path d="M 28,28 L 66,23 L 348,23 C 392,25 426,37 440,50 C 426,63 392,75 348,77 L 66,77 L 28,72 Z"
                fill="#B88754" stroke="#6E4624" stroke-width="1.8"/>
          <!-- Deck planking lines -->
          <g stroke="#8E6034" stroke-width="1.2" opacity="0.55">
            <line x1="36" y1="36" x2="412" y2="36"/>
            <line x1="32" y1="50" x2="434" y2="50"/>
            <line x1="36" y1="64" x2="412" y2="64"/>
          </g>
          <!-- Ornate gilded stern castle / quarterdeck -->
          <rect x="19" y="25" width="48" height="50" rx="4" fill="#7D4C25" stroke="#D9A844" stroke-width="2.4"/>
          <line x1="25" y1="30" x2="25" y2="70" stroke="#F0C764" stroke-width="2.5"/>
          <!-- Broadside cannon ports along both sides -->
          <g fill="#261409">
            <rect x="108" y="13" width="12" height="4" rx="1"/><rect x="158" y="13" width="12" height="4" rx="1"/>
            <rect x="208" y="13" width="12" height="4" rx="1"/><rect x="258" y="13" width="12" height="4" rx="1"/>
            <rect x="308" y="13" width="12" height="4" rx="1"/>
            <rect x="108" y="83" width="12" height="4" rx="1"/><rect x="158" y="83" width="12" height="4" rx="1"/>
            <rect x="208" y="83" width="12" height="4" rx="1"/><rect x="258" y="83" width="12" height="4" rx="1"/>
            <rect x="308" y="83" width="12" height="4" rx="1"/>
          </g>
          <!-- Three grand billowing square sails (mizzen, main, fore) -->
          ${renderSquareSail(116, 33, 38, uid, 1)}
          ${renderSquareSail(234, 41, 46, uid, 2)}
          ${renderSquareSail(356, 35, 40, uid, 3)}
          ${sockets}
        `;

      case 'battleship':
        // 400 x 100 — Heavy 19th-Century Frigate (sleek 3-masted warship)
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#915C33"/>
              <stop offset="50%" stop-color="#704320"/>
              <stop offset="100%" stop-color="#4A2B12"/>
            </linearGradient>
          </defs>
          <!-- Bowsprit & staysail -->
          <line x1="342" y1="50" x2="395" y2="50" stroke="#4D2C14" stroke-width="5" stroke-linecap="round"/>
          <path d="M 348,50 Q 368,36 390,49 Q 370,54 348,50 Z" fill="#F4EAD5" stroke="#8C7450" stroke-width="1.5"/>
          <!-- Sleek oak frigate hull -->
          <path d="M 15,27 L 54,17 L 274,17 C 316,19 348,33 362,50 C 348,67 316,81 274,83 L 54,83 L 15,73 Z"
                fill="url(#${gid})" stroke="#2C180A" stroke-width="3.6" stroke-linejoin="round"/>
          <!-- Teak deck -->
          <path d="M 27,32 L 62,25 L 270,25 C 306,27 334,38 346,50 C 334,62 306,73 270,75 L 62,75 L 27,68 Z"
                fill="#C08F5B" stroke="#734A26" stroke-width="1.7"/>
          <g stroke="#926336" stroke-width="1.2" opacity="0.55">
            <line x1="34" y1="38" x2="322" y2="38"/>
            <line x1="30" y1="50" x2="342" y2="50"/>
            <line x1="34" y1="62" x2="322" y2="62"/>
          </g>
          <!-- Stern quarterdeck trim -->
          <rect x="20" y="30" width="38" height="40" rx="4" fill="#825029" stroke="#D9A844" stroke-width="2"/>
          <!-- Three billowing square sails -->
          ${renderSquareSail(92, 30, 34, uid, 1)}
          ${renderSquareSail(188, 39, 44, uid, 2)}
          ${renderSquareSail(282, 33, 38, uid, 3)}
          ${sockets}
        `;

      case 'cruiser':
        // 300 x 100 — Fast 2-Masted Brigantine
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#9A6439"/>
              <stop offset="50%" stop-color="#764824"/>
              <stop offset="100%" stop-color="#4F2E14"/>
            </linearGradient>
          </defs>
          <!-- Bowsprit -->
          <line x1="250" y1="50" x2="294" y2="50" stroke="#4D2C14" stroke-width="4.5" stroke-linecap="round"/>
          <path d="M 254,50 Q 272,38 290,49 Q 273,53 254,50 Z" fill="#F5ECD8" stroke="#8C7450" stroke-width="1.5"/>
          <!-- Tapered wooden brigantine hull -->
          <path d="M 16,31 L 52,19 L 194,19 C 228,21 254,35 266,50 C 254,65 228,79 194,81 L 52,81 L 16,69 Z"
                fill="url(#${gid})" stroke="#2C180A" stroke-width="3.5" stroke-linejoin="round"/>
          <!-- Planked deck -->
          <path d="M 28,36 L 60,27 L 190,27 C 219,29 242,39 252,50 C 242,61 219,71 190,73 L 60,73 L 28,64 Z"
                fill="#C79663" stroke="#784E29" stroke-width="1.6"/>
          <line x1="34" y1="50" x2="246" y2="50" stroke="#96673A" stroke-width="1.3" opacity="0.55"/>
          <!-- Stern helm box -->
          <rect x="24" y="37" width="24" height="26" rx="4" fill="#7D4C25" stroke="#D4A243" stroke-width="1.8"/>
          <!-- Two full billowing sails -->
          ${renderSquareSail(96, 35, 42, uid, 1)}
          ${renderSquareSail(190, 36, 44, uid, 2)}
          ${sockets}
        `;

      case 'submarine':
        // 300 x 100 — 19th-Century "Nautilus" (Fulton 1800 sailing submersible: riveted copper-oak hull + canvas sail!)
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#C9884E"/>
              <stop offset="48%" stop-color="#9A5D2E"/>
              <stop offset="100%" stop-color="#5B3418"/>
            </linearGradient>
            <linearGradient id="naut-sail-${uid}" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#D4C3A0"/>
              <stop offset="55%" stop-color="#F7F0DF"/>
              <stop offset="100%" stop-color="#E3D3B3"/>
            </linearGradient>
          </defs>
          <!-- Bronze bowsprit / ram spar -->
          <line x1="268" y1="50" x2="294" y2="50" stroke="#A87433" stroke-width="4" stroke-linecap="round"/>
          <!-- Wooden diving fins / hydroplanes -->
          <rect x="44" y="16" width="16" height="68" rx="4" fill="#6E4423" stroke="#2D190B" stroke-width="2.4"/>
          <rect x="218" y="21" width="14" height="58" rx="4" fill="#6E4423" stroke="#2D190B" stroke-width="2.4"/>
          <!-- Riveted copper-plated 19th-century submersible teardrop hull -->
          <path d="M 16,50 C 16,35 46,23 92,22 L 222,22 C 260,23 284,35 284,50 C 284,65 260,77 222,78 L 92,78 C 46,77 16,65 16,50 Z"
                fill="url(#${gid})" stroke="#2B1609" stroke-width="3.6"/>
          <!-- Copper hull seam ribs -->
          <g stroke="#4D2912" stroke-width="2" opacity="0.65">
            <line x1="88" y1="24" x2="88" y2="76"/>
            <line x1="150" y1="23" x2="150" y2="77"/>
            <line x1="212" y1="24" x2="212" y2="76"/>
          </g>
          <!-- Brass conning cupola & porthole -->
          <ellipse cx="188" cy="50" rx="22" ry="15" fill="#B58237" stroke="#3B230D" stroke-width="2.4"/>
          <circle cx="192" cy="50" r="7" fill="#6398B8" stroke="#3B230D" stroke-width="2"/>
          <!-- Collapsible 19th-century surface sail mounted amidships! -->
          <path d="M 106,15 Q 158,53 106,85 Q 124,53 106,15 Z" fill="rgba(20, 10, 4, 0.28)"/>
          <line x1="108" y1="12" x2="108" y2="88" stroke="#3E2310" stroke-width="4.2" stroke-linecap="round"/>
          <path d="M 109,15 Q 162,50 109,85 Q 127,50 109,15 Z"
                fill="url(#naut-sail-${uid})" stroke="#8C7450" stroke-width="2.2" stroke-linejoin="round"/>
          <circle cx="108" cy="50" r="5" fill="#59351A" stroke="#2B170A" stroke-width="1.8"/>
          ${sockets}
        `;

      case 'destroyer':
      default:
        // 200 x 100 — Fast Coastal Schooner (2 squares)
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#9E683D"/>
              <stop offset="50%" stop-color="#7A4C27"/>
              <stop offset="100%" stop-color="#523116"/>
            </linearGradient>
          </defs>
          <!-- Pointed bowsprit & jib -->
          <line x1="158" y1="50" x2="195" y2="50" stroke="#4D2C14" stroke-width="4.2" stroke-linecap="round"/>
          <path d="M 160,50 Q 176,37 192,49 Q 177,54 160,50 Z" fill="#F6EEDA" stroke="#8C7450" stroke-width="1.5"/>
          <!-- Nimble oak schooner hull -->
          <path d="M 15,32 L 46,20 L 122,20 C 148,23 166,36 174,50 C 166,64 148,77 122,80 L 46,80 L 15,68 Z"
                fill="url(#${gid})" stroke="#2C180A" stroke-width="3.5" stroke-linejoin="round"/>
          <!-- Planked deck -->
          <path d="M 26,37 L 52,28 L 118,28 C 140,30 155,40 162,50 C 155,60 140,70 118,72 L 52,72 L 26,63 Z"
                fill="#CA9A67" stroke="#7A502A" stroke-width="1.6"/>
          <!-- Large billowing schooner sail -->
          ${renderSquareSail(92, 36, 48, uid, 1)}
          ${sockets}
        `;
    }
  }

  let svgCounter = 0;

  /**
   * Top-down modern battleship-grey steel warship silhouettes in horizontal coordinate space
   * (0..length*100 by 0..100). Uses unique gradient IDs per instance so hidden docks
   * never collide with visible board SVGs.
   */
  function getModernShipMarkup(shipId, length, uid) {
    const sockets = renderPegSockets(length, false);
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
   * Supports opts.style = 'classic' (19th-century sailing ships) or 'modern' (steel warships).
   */
  function getShipSVG(shipId, length, orientation, opts) {
    const dir = orientation === 'V' ? 'V' : 'H';
    const isSunk = Boolean(opts && opts.sunk);
    const isMini = Boolean(opts && opts.mini);
    const style = opts && opts.style === 'classic' ? 'classic' : 'modern';
    const uid = ++svgCounter;
    const inner =
      style === 'classic'
        ? getClassicShipMarkup(shipId, length, uid)
        : getModernShipMarkup(shipId, length, uid);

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
