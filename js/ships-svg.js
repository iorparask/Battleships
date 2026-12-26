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
   * Top-down 19th-century vessels with distinct silhouettes & rigging per class:
   * - Man-of-War (5): Wide dark-walnut flagship, gilded stern gallery, protruding broadside cannons, 3 square sails + crimson flagship band
   * - Frigate (4): Sleek oak warship with black-and-white gunport trim, 2 square sails + angled stern spanker + blue naval pennant
   * - Brigantine (3): Mahogany raider with asymmetric rig (1 square foresail + 1 swept diagonal gaff mainsail)
   * - Nautilus (3): Riveted copper & brass 19th-century submersible with ram prow & viewport cupola (no sail)
   * - Schooner (2): Swift honey-teak cutter with pure triangular fore-and-aft wing sails (no square sails)
   */
  function getClassicShipMarkup(shipId, length, uid) {
    const sockets = renderPegSockets(length, true);
    const gid = `wood-${shipId}-${uid}`;

    switch (shipId) {
      case 'carrier':
        // 500 x 100 — 1st-Rate Man-of-War (massive broadside flagship)
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#6E4122"/>
              <stop offset="50%" stop-color="#4D2B14"/>
              <stop offset="100%" stop-color="#2F1809"/>
            </linearGradient>
          </defs>
          <!-- Heavy protruding brass broadside cannon barrels -->
          <g stroke="#24180E" stroke-width="3.4" stroke-linecap="round">
            <line x1="112" y1="15" x2="112" y2="7"/><line x1="154" y1="14" x2="154" y2="6"/>
            <line x1="196" y1="14" x2="196" y2="6"/><line x1="238" y1="14" x2="238" y2="6"/>
            <line x1="280" y1="14" x2="280" y2="6"/><line x1="322" y1="15" x2="322" y2="7"/>
            <line x1="364" y1="18" x2="364" y2="11"/>
            <line x1="112" y1="85" x2="112" y2="93"/><line x1="154" y1="86" x2="154" y2="94"/>
            <line x1="196" y1="86" x2="196" y2="94"/><line x1="238" y1="86" x2="238" y2="94"/>
            <line x1="280" y1="86" x2="280" y2="94"/><line x1="322" y1="85" x2="322" y2="93"/>
            <line x1="364" y1="82" x2="364" y2="89"/>
          </g>
          <!-- Long bowsprit & twin triangular jib sails -->
          <line x1="428" y1="50" x2="496" y2="50" stroke="#3B200E" stroke-width="5.5" stroke-linecap="round"/>
          <path d="M 434,50 Q 456,31 476,48 Q 456,55 434,50 Z" fill="#F6EEDB" stroke="#8C7450" stroke-width="1.5"/>
          <path d="M 464,50 Q 480,36 494,49 Q 480,55 464,50 Z" fill="#EFE4CB" stroke="#8C7450" stroke-width="1.4"/>
          <!-- Wide heavy Ship-of-the-Line oak hull -->
          <path d="M 14,19 L 64,13 L 348,13 C 402,15 442,30 458,50 C 442,70 402,85 348,87 L 64,87 L 14,81 Z"
                fill="url(#${gid})" stroke="#1E0F05" stroke-width="3.6" stroke-linejoin="round"/>
          <!-- Crimson Royal Navy fighting bulwark inner trim -->
          <path d="M 24,25 L 68,20 L 345,20 C 392,22 426,35 441,50 C 426,65 392,78 345,80 L 68,80 L 24,75 Z"
                fill="#8C2622" stroke="#D9A844" stroke-width="1.4"/>
          <!-- Planked teak gun deck -->
          <path d="M 32,29 L 74,25 L 340,25 C 382,27 414,38 428,50 C 414,62 382,73 340,75 L 74,75 L 32,71 Z"
                fill="#BA8A57" stroke="#6E4624" stroke-width="1.5"/>
          <g stroke="#8E6034" stroke-width="1.1" opacity="0.55">
            <line x1="78" y1="36" x2="404" y2="36"/><line x1="78" y1="50" x2="424" y2="50"/><line x1="78" y1="64" x2="404" y2="64"/>
          </g>
          <!-- Midship deck cargo grate & lashed ship's boat -->
          <rect x="272" y="38" width="44" height="24" rx="4" fill="#633C1C" stroke="#361E0C" stroke-width="1.6"/>
          <ellipse cx="182" cy="50" rx="22" ry="9" fill="#9A6638" stroke="#3E230F" stroke-width="1.6"/>
          <!-- Ornate gilded double-deck stern castle with twin golden lanterns -->
          <rect x="16" y="21" width="58" height="58" rx="4" fill="#5D3518" stroke="#E8BA54" stroke-width="2.6"/>
          <rect x="22" y="27" width="12" height="46" rx="2" fill="#8C2622" stroke="#F0C764" stroke-width="1.4"/>
          <circle cx="20" cy="24" r="4.5" fill="#FDE047" stroke="#8F5E12" stroke-width="1.5"/>
          <circle cx="20" cy="76" r="4.5" fill="#FDE047" stroke="#8F5E12" stroke-width="1.5"/>
          <!-- Three grand billowing square sails + crimson admiral cross on mainsail & fluttering red pennant -->
          ${renderSquareSail(114, 34, 38, uid, 1)}
          ${renderSquareSail(234, 42, 48, uid, 2)}
          <path d="M 248,38 L 266,38 M 257,29 L 257,47" stroke="#B91C1C" stroke-width="4" stroke-linecap="round" opacity="0.88"/>
          <path d="M 234,50 Q 204,44 176,48 Q 202,54 234,50 Z" fill="#C92A2A"/>
          ${renderSquareSail(358, 36, 42, uid, 3)}
          ${sockets}
        `;

      case 'battleship':
        // 400 x 100 — Fast Nelson-Chequer 19th-Century Frigate (2 square sails + stern spanker boom)
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#8B5A32"/>
              <stop offset="50%" stop-color="#6B401F"/>
              <stop offset="100%" stop-color="#3F240F"/>
            </linearGradient>
            <linearGradient id="frig-spanker-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#F8F1E1"/>
              <stop offset="100%" stop-color="#DAC9A7"/>
            </linearGradient>
          </defs>
          <!-- Bowsprit & staysail -->
          <line x1="340" y1="50" x2="395" y2="50" stroke="#452711" stroke-width="4.8" stroke-linecap="round"/>
          <path d="M 346,50 Q 368,34 391,49 Q 369,55 346,50 Z" fill="#F5ECD8" stroke="#8C7450" stroke-width="1.5"/>
          <!-- Sleek elongated frigate hull -->
          <path d="M 16,28 L 54,18 L 274,18 C 316,20 348,34 362,50 C 348,66 316,80 274,82 L 54,82 L 16,72 Z"
                fill="url(#${gid})" stroke="#221206" stroke-width="3.5" stroke-linejoin="round"/>
          <!-- Classic white-and-black Nelson-chequer gunport stripe along both rails -->
          <path d="M 52,20 L 278,20" stroke="#F4EFE4" stroke-width="3.4" stroke-dasharray="14 10"/>
          <path d="M 52,80 L 278,80" stroke="#F4EFE4" stroke-width="3.4" stroke-dasharray="14 10"/>
          <!-- Light teak main deck -->
          <path d="M 28,33 L 62,25 L 270,25 C 306,27 334,38 346,50 C 334,62 306,73 270,75 L 62,75 L 28,67 Z"
                fill="#C89864" stroke="#734A26" stroke-width="1.6"/>
          <!-- Twin waist deck grates & stern wheelhouse -->
          <rect x="134" y="38" width="32" height="24" rx="3" fill="#6E4422" stroke="#3B2210" stroke-width="1.5"/>
          <line x1="138" y1="44" x2="162" y2="44" stroke="#3B2210" stroke-width="1.2"/>
          <line x1="138" y1="50" x2="162" y2="50" stroke="#3B2210" stroke-width="1.2"/>
          <line x1="138" y1="56" x2="162" y2="56" stroke="#3B2210" stroke-width="1.2"/>
          <rect x="22" y="33" width="34" height="34" rx="4" fill="#7D4C25" stroke="#E0B44C" stroke-width="2"/>
          <!-- Ship's helm wheel -->
          <circle cx="44" cy="50" r="8" fill="none" stroke="#3B2210" stroke-width="2.2"/>
          <!-- Angled stern spanker/lateen boom sail (distinct from Man-of-War!) -->
          <line x1="100" y1="50" x2="26" y2="74" stroke="#422510" stroke-width="3.8" stroke-linecap="round"/>
          <path d="M 100,50 Q 66,76 26,74 Q 56,56 100,50 Z" fill="url(#frig-spanker-${uid})" stroke="#8C7450" stroke-width="1.8"/>
          <circle cx="100" cy="50" r="4.5" fill="#59351A" stroke="#2B170A" stroke-width="1.6"/>
          <!-- Two large billowing square sails (main & fore) + royal blue naval burgee -->
          ${renderSquareSail(192, 39, 44, uid, 1)}
          <path d="M 192,50 Q 168,45 148,48 L 154,51 L 148,54 Q 168,55 192,50 Z" fill="#1D4ED8"/>
          ${renderSquareSail(286, 33, 38, uid, 2)}
          ${sockets}
        `;

      case 'cruiser':
        // 300 x 100 — Fast Mahogany Brigantine (asymmetric rig: 1 square foresail + 1 diagonal gaff mainsail)
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#7B3E22"/>
              <stop offset="50%" stop-color="#5B2C16"/>
              <stop offset="100%" stop-color="#381A0C"/>
            </linearGradient>
            <linearGradient id="brig-gaff-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#FAF3E3"/>
              <stop offset="100%" stop-color="#DECBA8"/>
            </linearGradient>
          </defs>
          <!-- Sharp bowsprit & large triangular jib -->
          <line x1="246" y1="50" x2="295" y2="50" stroke="#3D2010" stroke-width="4.4" stroke-linecap="round"/>
          <path d="M 244,50 Q 270,29 292,48 Q 269,56 244,50 Z" fill="#F6EEDB" stroke="#8C7450" stroke-width="1.6"/>
          <!-- Narrow clipper-bow dark mahogany hull -->
          <path d="M 16,33 L 48,20 L 188,20 C 224,22 252,35 266,50 C 252,65 224,78 188,80 L 48,80 L 16,67 Z"
                fill="url(#${gid})" stroke="#1E0E06" stroke-width="3.4" stroke-linejoin="round"/>
          <!-- Bright golden-pine deck -->
          <path d="M 28,37 L 56,28 L 184,28 C 214,30 238,40 250,50 C 238,60 214,70 184,72 L 56,72 L 28,63 Z"
                fill="#D6A972" stroke="#7A4C25" stroke-width="1.6"/>
          <!-- Deck hatch & coiled rope drums -->
          <rect x="132" y="40" width="24" height="20" rx="3" fill="#6B3D1F" stroke="#331B0B" stroke-width="1.5"/>
          <circle cx="42" cy="40" r="5" fill="#C49A62" stroke="#5A3918" stroke-width="1.5"/>
          <circle cx="42" cy="60" r="5" fill="#C49A62" stroke="#5A3918" stroke-width="1.5"/>
          <!-- Swept diagonal gaff-boom mainsail (signature brigantine silhouette!) -->
          <path d="M 118,50 Q 82,88 30,78 Q 62,56 118,50 Z" fill="rgba(20, 10, 4, 0.25)"/>
          <line x1="118" y1="50" x2="32" y2="76" stroke="#3B200E" stroke-width="4.2" stroke-linecap="round"/>
          <path d="M 118,50 Q 84,84 32,76 Q 66,54 118,50 Z"
                fill="url(#brig-gaff-${uid})" stroke="#8C7450" stroke-width="2" stroke-linejoin="round"/>
          <!-- Warm ochre reefing band on gaff sail -->
          <path d="M 96,57 Q 76,72 52,73" stroke="#C27834" stroke-width="2.5" fill="none" opacity="0.75"/>
          <circle cx="118" cy="50" r="5" fill="#59351A" stroke="#2B170A" stroke-width="1.8"/>
          <!-- Single large crisp square foresail up front -->
          ${renderSquareSail(196, 37, 45, uid, 1)}
          ${sockets}
        `;

      case 'submarine':
        // 300 x 100 — 19th-Century "Nautilus" (riveted copper & brass submersible — NO sail!)
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#D18E52"/>
              <stop offset="46%" stop-color="#9A5B2A"/>
              <stop offset="100%" stop-color="#522D13"/>
            </linearGradient>
            <radialGradient id="naut-dome-${uid}" cx="38%" cy="35%" r="65%">
              <stop offset="0%" stop-color="#F6D57C"/>
              <stop offset="55%" stop-color="#B88232"/>
              <stop offset="100%" stop-color="#593812"/>
            </radialGradient>
          </defs>
          <!-- Serrated bronze ram prow at bow -->
          <path d="M 262,43 L 294,50 L 262,57 L 270,50 Z" fill="#C99642" stroke="#3B230D" stroke-width="2.2" stroke-linejoin="round"/>
          <!-- Twin brass stern propeller blades & rudder -->
          <line x1="12" y1="36" x2="12" y2="64" stroke="#B88435" stroke-width="4.5" stroke-linecap="round"/>
          <rect x="12" y="47" width="12" height="6" rx="2" fill="#6E4423" stroke="#2B1609" stroke-width="1.5"/>
          <!-- Heavy riveted dive planes / hydroplanes -->
          <path d="M 52,16 L 74,20 L 74,80 L 52,84 L 46,78 L 46,22 Z" fill="#734725" stroke="#2B1609" stroke-width="2.5" stroke-linejoin="round"/>
          <path d="M 214,22 L 230,26 L 230,74 L 214,78 L 208,72 L 208,28 Z" fill="#734725" stroke="#2B1609" stroke-width="2.5" stroke-linejoin="round"/>
          <!-- Riveted copper-plated 19th-century pressure hull -->
          <path d="M 20,50 C 20,34 52,22 98,21 L 218,21 C 254,22 278,34 280,50 C 278,66 254,78 218,79 L 98,79 C 52,78 20,66 20,50 Z"
                fill="url(#${gid})" stroke="#261307" stroke-width="3.6"/>
          <!-- Oxidized verdigris copper ballast vents along sides -->
          <rect x="76" y="25" width="46" height="6" rx="2.5" fill="#4E8A7E" stroke="#274740" stroke-width="1.2"/>
          <rect x="76" y="69" width="46" height="6" rx="2.5" fill="#4E8A7E" stroke="#274740" stroke-width="1.2"/>
          <!-- Iron hull reinforcing bands & rivets -->
          <g stroke="#3B200E" stroke-width="2.4">
            <line x1="68" y1="24" x2="68" y2="76"/>
            <line x1="130" y1="22" x2="130" y2="78"/>
            <line x1="196" y1="22" x2="196" y2="78"/>
            <line x1="244" y1="26" x2="244" y2="74"/>
          </g>
          <!-- Dorsal iron keel spine -->
          <line x1="36" y1="50" x2="266" y2="50" stroke="#E5B26B" stroke-width="3.2" stroke-linecap="round" opacity="0.5"/>
          <!-- Aft riveted escape hatch -->
          <circle cx="96" cy="50" r="13" fill="#8C592C" stroke="#361E0D" stroke-width="2.2"/>
          <circle cx="96" cy="50" r="7" fill="#C48F45" stroke="#361E0D" stroke-width="1.6"/>
          <!-- Central brass observation cupola with glowing cyan glass portholes -->
          <ellipse cx="164" cy="50" rx="27" ry="18" fill="url(#naut-dome-${uid})" stroke="#361F0B" stroke-width="2.6"/>
          <circle cx="172" cy="50" r="8.5" fill="#6EC8E8" stroke="#2D1B0A" stroke-width="2"/>
          <circle cx="170" cy="48" r="2.8" fill="#E0F7FF" opacity="0.85"/>
          <circle cx="151" cy="42" r="3.4" fill="#6EC8E8" stroke="#2D1B0A" stroke-width="1.4"/>
          <circle cx="151" cy="58" r="3.4" fill="#6EC8E8" stroke="#2D1B0A" stroke-width="1.4"/>
          <!-- Forward brass diving trim dome -->
          <circle cx="222" cy="50" r="9.5" fill="#B88232" stroke="#361F0B" stroke-width="2"/>
          ${sockets}
        `;

      case 'destroyer':
      default:
        // 200 x 100 — Nimble Honey-Teak Schooner (pure triangular fore-and-aft wing sails, zero square sails!)
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#BA7E46"/>
              <stop offset="50%" stop-color="#945D2E"/>
              <stop offset="100%" stop-color="#613A1A"/>
            </linearGradient>
            <linearGradient id="sch-wing1-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#FFFBF0"/>
              <stop offset="100%" stop-color="#E2D2B2"/>
            </linearGradient>
            <linearGradient id="sch-wing2-${uid}" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#F7EFE0"/>
              <stop offset="100%" stop-color="#D8C6A2"/>
            </linearGradient>
          </defs>
          <!-- Sleek pointed bowsprit -->
          <line x1="156" y1="50" x2="195" y2="50" stroke="#4D2C14" stroke-width="4" stroke-linecap="round"/>
          <!-- Ultra-sleek tapered honey-teak racing hull -->
          <path d="M 14,35 L 44,22 L 118,22 C 146,25 166,36 176,50 C 166,64 146,75 118,78 L 44,78 L 14,65 Z"
                fill="url(#${gid})" stroke="#2C180A" stroke-width="3.4" stroke-linejoin="round"/>
          <!-- Pale cedar deck & open stern cockpit -->
          <path d="M 24,39 L 50,29 L 114,29 C 138,31 155,40 163,50 C 155,60 138,69 114,71 L 50,71 L 24,61 Z"
                fill="#DFB682" stroke="#7A502A" stroke-width="1.5"/>
          <rect x="26" y="40" width="20" height="20" rx="4" fill="#6E4422" stroke="#3B2210" stroke-width="1.5"/>
          <!-- Swept fore-and-aft wing-and-wing triangular sails (instant sailboat silhouette!) -->
          <!-- Port swept mainsail boom -->
          <line x1="94" y1="50" x2="28" y2="14" stroke="#3B200E" stroke-width="3.8" stroke-linecap="round"/>
          <path d="M 94,50 Q 68,14 28,14 Q 62,38 94,50 Z"
                fill="url(#sch-wing1-${uid})" stroke="#8C7450" stroke-width="2" stroke-linejoin="round"/>
          <path d="M 76,34 L 44,18" stroke="#1E4B7A" stroke-width="2.2" opacity="0.75"/>
          <!-- Starboard swept foresail / jib wing -->
          <line x1="138" y1="50" x2="88" y2="85" stroke="#3B200E" stroke-width="3.4" stroke-linecap="round"/>
          <path d="M 138,50 Q 124,84 88,85 Q 112,62 138,50 Z"
                fill="url(#sch-wing2-${uid})" stroke="#8C7450" stroke-width="1.9" stroke-linejoin="round"/>
          <!-- Bow jib -->
          <path d="M 142,50 Q 168,36 192,49 Q 168,55 142,50 Z" fill="#FAF3E3" stroke="#8C7450" stroke-width="1.5"/>
          <!-- Twin mast caps -->
          <circle cx="94" cy="50" r="4.6" fill="#59351A" stroke="#2B170A" stroke-width="1.6"/>
          <circle cx="138" cy="50" r="4.2" fill="#59351A" stroke="#2B170A" stroke-width="1.6"/>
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
