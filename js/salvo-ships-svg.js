(function (global) {
  'use strict';

  const Rules =
    (global.Battleship && global.Battleship.SalvoRules) ||
    (typeof require !== 'undefined' ? require('./salvo-rules.js') : null);

  let svgCounter = 0;

  /**
   * Renders recessed Hasbro-style peg sockets at exact cell centers from offsets.
   */
  function renderSocketsFromOffsets(offsets, isClassic) {
    const rim = isClassic ? '#D9B878' : '#A8B3BD';
    const outer = isClassic ? '#4B311B' : '#3B434B';
    const core = isClassic ? '#29190C' : '#23292F';
    let out = '';
    for (let i = 0; i < offsets.length; i++) {
      const cx = offsets[i].dc * 100 + 50;
      const cy = offsets[i].dr * 100 + 50;
      out +=
        `<circle cx="${cx}" cy="${cy}" r="11" fill="${outer}" stroke="${rim}" stroke-width="2.2" opacity="0.9"/>` +
        `<circle cx="${cx}" cy="${cy}" r="6.2" fill="${core}"/>`;
    }
    return out;
  }

  /**
   * Top-down billowing 19th-century square sail helper centered at (mastX, centerY).
   */
  function renderSquareSail(mastX, centerY, halfSpan, belly, uid, idx) {
    const sgid = `ssail-${uid}-${idx}`;
    const tipX = mastX + belly;
    return `
      <defs>
        <linearGradient id="${sgid}" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#D7C7A5"/>
          <stop offset="55%" stop-color="#F7F0DF"/>
          <stop offset="100%" stop-color="#E5D7BA"/>
        </linearGradient>
      </defs>
      <path d="M ${mastX - 2},${centerY - halfSpan + 3} Q ${tipX + 5},${centerY + 3} ${mastX - 2},${centerY + halfSpan + 3} Q ${mastX + belly * 0.35},${centerY + 3} ${mastX - 2},${centerY - halfSpan + 3} Z"
            fill="rgba(22, 12, 5, 0.28)"/>
      <line x1="${mastX}" y1="${centerY - halfSpan - 3}" x2="${mastX}" y2="${centerY + halfSpan + 3}"
            stroke="#3B2210" stroke-width="4.4" stroke-linecap="round"/>
      <path d="M ${mastX + 1},${centerY - halfSpan} Q ${tipX},${centerY} ${mastX + 1},${centerY + halfSpan} Q ${mastX + belly * 0.38},${centerY} ${mastX + 1},${centerY - halfSpan} Z"
            fill="url(#${sgid})" stroke="#8C7450" stroke-width="2" stroke-linejoin="round"/>
      <path d="M ${mastX + 2},${centerY - halfSpan * 0.45} Q ${mastX + belly * 0.65},${centerY - halfSpan * 0.35} ${mastX + belly * 0.72},${centerY - halfSpan * 0.32}"
            stroke="#BFA982" stroke-width="1.2" fill="none" opacity="0.6"/>
      <path d="M ${mastX + 2},${centerY + halfSpan * 0.45} Q ${mastX + belly * 0.65},${centerY + halfSpan * 0.35} ${mastX + belly * 0.72},${centerY + halfSpan * 0.32}"
            stroke="#BFA982" stroke-width="1.2" fill="none" opacity="0.6"/>
      <circle cx="${mastX}" cy="${centerY}" r="5" fill="#59351A" stroke="#2B170A" stroke-width="1.8"/>
    `;
  }

  /* ========================================================================
     1. NON-LINEAR SHIPS (2x5 Carrier, T-5 Submarine, L-4 Assault Corvette)
     ======================================================================== */

  function getCarrierMarkup(style, uid) {
    const gid = `scar-${uid}`;
    if (style === 'classic') {
      // 500 x 200 — 19th-Century Grand Flagship (double-wide 1st-Rate Ship of the Line)
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#764523"/>
            <stop offset="50%" stop-color="#4F2C14"/>
            <stop offset="100%" stop-color="#2D1608"/>
          </linearGradient>
        </defs>
        <!-- Heavy double-tier protruding broadside cannon rows -->
        <g stroke="#24170D" stroke-width="4" stroke-linecap="round">
          <line x1="96" y1="18" x2="96" y2="6"/><line x1="142" y1="15" x2="142" y2="4"/>
          <line x1="188" y1="14" x2="188" y2="4"/><line x1="234" y1="14" x2="234" y2="4"/>
          <line x1="280" y1="14" x2="280" y2="4"/><line x1="326" y1="16" x2="326" y2="5"/>
          <line x1="372" y1="22" x2="372" y2="12"/>
          <line x1="96" y1="182" x2="96" y2="194"/><line x1="142" y1="185" x2="142" y2="196"/>
          <line x1="188" y1="186" x2="188" y2="196"/><line x1="234" y1="186" x2="234" y2="196"/>
          <line x1="280" y1="186" x2="280" y2="196"/><line x1="326" y1="184" x2="326" y2="195"/>
          <line x1="372" y1="178" x2="372" y2="188"/>
        </g>
        <!-- Grand bowsprit & twin forward jibs -->
        <line x1="446" y1="100" x2="498" y2="100" stroke="#3B200E" stroke-width="6.5" stroke-linecap="round"/>
        <path d="M 450,100 Q 474,64 495,97 Q 475,112 450,100 Z" fill="#F6EEDB" stroke="#8C7450" stroke-width="1.8"/>
        <path d="M 442,100 Q 464,132 486,104 Q 466,94 442,100 Z" fill="#EFE4CC" stroke="#8C7450" stroke-width="1.6"/>
        <!-- Massive broad-beam wooden hull spanning full 500x200 footprint -->
        <path d="M 6,28 L 62,14 L 372,14 C 430,18 468,52 486,100 C 468,148 430,182 372,186 L 62,186 L 6,172 Z"
              fill="url(#${gid})" stroke="#1C0E05" stroke-width="4.5" stroke-linejoin="round"/>
        <!-- Crimson Royal fighting bulwark with gilded trim -->
        <path d="M 16,38 L 68,25 L 368,25 C 418,29 452,58 468,100 C 452,142 418,171 368,175 L 68,175 L 16,162 Z"
              fill="#8E2420" stroke="#E4B54B" stroke-width="2"/>
        <!-- Expansive planked teak weather deck -->
        <path d="M 26,46 L 74,34 L 362,34 C 406,38 438,64 452,100 C 438,136 406,162 362,166 L 74,166 L 26,154 Z"
              fill="#C0905A" stroke="#6E4624" stroke-width="2"/>
        <g stroke="#8E6034" stroke-width="1.4" opacity="0.55">
          <line x1="74" y1="58" x2="416" y2="58"/><line x1="74" y1="80" x2="440" y2="80"/>
          <line x1="74" y1="100" x2="450" y2="100"/><line x1="74" y1="120" x2="440" y2="120"/>
          <line x1="74" y1="142" x2="416" y2="142"/>
        </g>
        <!-- Central gun-deck grates & twin lashed longboats -->
        <rect x="164" y="72" width="54" height="56" rx="5" fill="#633C1C" stroke="#361E0C" stroke-width="2"/>
        <ellipse cx="294" cy="70" rx="26" ry="11" fill="#9A6638" stroke="#3E230F" stroke-width="1.8"/>
        <ellipse cx="294" cy="130" rx="26" ry="11" fill="#9A6638" stroke="#3E230F" stroke-width="1.8"/>
        <!-- Ornate triple-lantern gilded stern castle -->
        <rect x="10" y="34" width="66" height="132" rx="6" fill="#5D3518" stroke="#ECC05B" stroke-width="3.2"/>
        <rect x="18" y="46" width="14" height="108" rx="3" fill="#8E2420" stroke="#F0C764" stroke-width="1.8"/>
        <circle cx="14" cy="40" r="6" fill="#FDE047" stroke="#8F5E12" stroke-width="1.8"/>
        <circle cx="12" cy="100" r="6.5" fill="#FDE047" stroke="#8F5E12" stroke-width="1.8"/>
        <circle cx="14" cy="160" r="6" fill="#FDE047" stroke="#8F5E12" stroke-width="1.8"/>
        <!-- Three colossal square sails across the double-wide deck -->
        ${renderSquareSail(114, 100, 68, 44, uid, 1)}
        ${renderSquareSail(234, 100, 78, 56, uid, 2)}
        <path d="M 252,82 L 278,82 M 265,69 L 265,95" stroke="#B91C1C" stroke-width="5.5" stroke-linecap="round" opacity="0.88"/>
        <path d="M 234,100 Q 198,90 166,96 Q 196,106 234,100 Z" fill="#C92A2A"/>
        ${renderSquareSail(362, 100, 64, 46, uid, 3)}
      `;
    }

    // 500 x 200 — Modern Double-Wide Nuclear Supercarrier (angled flight deck + island + aircraft)
    return `
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#9CA6B0"/>
          <stop offset="50%" stop-color="#76808A"/>
          <stop offset="100%" stop-color="#4D565F"/>
        </linearGradient>
      </defs>
      <!-- Massive angled-deck supercarrier hull -->
      <path d="M 8,36 L 68,14 L 444,14 L 492,42 L 496,100 L 492,158 L 444,186 L 68,186 L 8,164 Z"
            fill="url(#${gid})" stroke="#2F363D" stroke-width="4.2" stroke-linejoin="round"/>
      <!-- Asphalt-grey flight deck surface -->
      <path d="M 18,44 L 74,24 L 438,24 L 482,48 L 484,100 L 482,152 L 438,176 L 74,176 L 18,156 Z"
            fill="#5D6771" stroke="#9EA8B2" stroke-width="2"/>
      <!-- Forward twin catapult tracks -->
      <line x1="255" y1="68" x2="466" y2="68" stroke="#D8E0E8" stroke-width="3" stroke-dasharray="16 10" opacity="0.72"/>
      <line x1="255" y1="132" x2="466" y2="132" stroke="#D8E0E8" stroke-width="3" stroke-dasharray="16 10" opacity="0.72"/>
      <!-- Signature angled landing runway & yellow foul lines -->
      <path d="M 38,148 L 352,32 L 386,58 L 72,172 Z" fill="rgba(42, 48, 56, 0.42)"/>
      <line x1="56" y1="158" x2="366" y2="45" stroke="#F4D03F" stroke-width="3.2" stroke-dasharray="18 14" opacity="0.85"/>
      <line x1="40" y1="146" x2="348" y2="33" stroke="#FFFFFF" stroke-width="1.8" opacity="0.6"/>
      <line x1="72" y1="170" x2="380" y2="57" stroke="#FFFFFF" stroke-width="1.8" opacity="0.6"/>
      <!-- Arresting wires at stern -->
      <g stroke="#CBD5E1" stroke-width="1.8" opacity="0.55">
        <line x1="64" y1="138" x2="88" y2="164"/><line x1="82" y1="131" x2="106" y2="157"/>
        <line x1="100" y1="124" x2="124" y2="150"/>
      </g>
      <!-- Starboard armored control island & radar mast -->
      <rect x="262" y="18" width="112" height="32" rx="6" fill="#434C55" stroke="#23292F" stroke-width="2.6"/>
      <rect x="284" y="23" width="38" height="18" rx="3" fill="#2C333A"/>
      <circle cx="346" cy="34" r="8" fill="#A3ADB6" stroke="#23292F" stroke-width="2"/>
      <line x1="336" y1="34" x2="356" y2="34" stroke="#23292F" stroke-width="2.4"/>
      <!-- Deck elevators (port & starboard) -->
      <rect x="130" y="168" width="46" height="14" rx="2" fill="#4A535C" stroke="#2F363D" stroke-width="1.8"/>
      <rect x="386" y="168" width="46" height="14" rx="2" fill="#4A535C" stroke="#2F363D" stroke-width="1.8"/>
      <rect x="128" y="18" width="42" height="14" rx="2" fill="#4A535C" stroke="#2F363D" stroke-width="1.8"/>
      <!-- Parked naval fighter silhouettes -->
      <g fill="#B8C4D0" stroke="#2B3238" stroke-width="1.4" opacity="0.9">
        <polygon points="154,54 176,46 170,54 176,62"/>
        <polygon points="196,54 218,46 212,54 218,62"/>
        <polygon points="410,94 434,86 426,94 434,102"/>
      </g>
    `;
  }

  function getSubmarineTMarkup(style, uid) {
    // 300 x 300 — Base '0' offsets: (0,0), (0,1), (0,2), (1,1), (2,1)
    const gid = `ssub-${uid}`;
    if (style === 'classic') {
      // 19th-Century Copper T-Wing Nautilus (NO SAIL)
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#D49254"/>
            <stop offset="50%" stop-color="#9B5C2B"/>
            <stop offset="100%" stop-color="#532E14"/>
          </linearGradient>
          <radialGradient id="snt-dome-${uid}" cx="38%" cy="35%" r="65%">
            <stop offset="0%" stop-color="#F7D782"/>
            <stop offset="55%" stop-color="#B88232"/>
            <stop offset="100%" stop-color="#593812"/>
          </radialGradient>
        </defs>
        <!-- Stern brass propeller & rudder at (2,1) -->
        <line x1="128" y1="294" x2="172" y2="294" stroke="#C48F3F" stroke-width="5.5" stroke-linecap="round"/>
        <rect x="146" y="280" width="8" height="14" rx="2" fill="#6E4423" stroke="#2B1609" stroke-width="1.6"/>
        <!-- Wide sweeping riveted bronze forward diving-plane wings across row 0 (0,0)-(0,2) -->
        <path d="M 10,50 C 14,24 44,14 96,16 L 204,16 C 256,14 286,24 290,50 C 286,76 256,86 204,84 L 96,84 C 44,86 14,76 10,50 Z"
              fill="url(#${gid})" stroke="#261307" stroke-width="4" stroke-linejoin="round"/>
        <!-- Wing ballast vents & copper ribs -->
        <rect x="34" y="34" width="38" height="10" rx="3" fill="#4E8A7E" stroke="#274740" stroke-width="1.4"/>
        <rect x="228" y="34" width="38" height="10" rx="3" fill="#4E8A7E" stroke="#274740" stroke-width="1.4"/>
        <line x1="86" y1="18" x2="86" y2="82" stroke="#3B200E" stroke-width="2.6"/>
        <line x1="214" y1="18" x2="214" y2="82" stroke="#3B200E" stroke-width="2.6"/>
        <!-- Main vertical riveted copper pressure hull spine (0,1)-(2,1) -->
        <path d="M 150,8 C 170,12 182,36 183,76 L 183,234 C 181,268 168,288 150,290 C 132,288 119,268 117,234 L 117,76 C 118,36 130,12 150,8 Z"
              fill="url(#${gid})" stroke="#261307" stroke-width="4"/>
        <!-- Hull iron bands & dorsal spine -->
        <g stroke="#3B200E" stroke-width="2.6">
          <line x1="120" y1="98" x2="180" y2="98"/>
          <line x1="120" y1="196" x2="180" y2="196"/>
          <line x1="122" y1="246" x2="178" y2="246"/>
        </g>
        <line x1="150" y1="30" x2="150" y2="272" stroke="#E5B26B" stroke-width="3.2" opacity="0.5"/>
        <!-- Central brass observation dome & cyan portholes -->
        <ellipse cx="150" cy="142" rx="22" ry="30" fill="url(#snt-dome-${uid})" stroke="#361F0B" stroke-width="2.8"/>
        <circle cx="150" cy="134" r="9.5" fill="#6EC8E8" stroke="#2D1B0A" stroke-width="2"/>
        <circle cx="147" cy="131" r="3" fill="#E0F7FF" opacity="0.85"/>
        <!-- Wingtip brass searchlight nacelles -->
        <circle cx="24" cy="50" r="8" fill="#B88232" stroke="#361F0B" stroke-width="2"/>
        <circle cx="276" cy="50" r="8" fill="#B88232" stroke="#361F0B" stroke-width="2"/>
      `;
    }

    // Modern T-5 Ballistic Submarine (wide forward hydrofoil/torpedo wing + streamlined hull)
    return `
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#8F9AA4"/>
          <stop offset="50%" stop-color="#68737E"/>
          <stop offset="100%" stop-color="#414A53"/>
        </linearGradient>
      </defs>
      <!-- Wide stealth forward stabilizer / hydrofoil wing across (0,0)-(0,2) -->
      <path d="M 8,54 L 30,22 L 270,22 L 292,54 L 274,80 L 26,80 Z"
            fill="url(#${gid})" stroke="#2B3239" stroke-width="4" stroke-linejoin="round"/>
      <!-- Twin wingtip sonar/torpedo pods -->
      <rect x="22" y="28" width="26" height="46" rx="10" fill="#4E5862" stroke="#282E34" stroke-width="2.2"/>
      <rect x="252" y="28" width="26" height="46" rx="10" fill="#4E5862" stroke="#282E34" stroke-width="2.2"/>
      <!-- Main vertical ballistic pressure hull (0,1)-(2,1) -->
      <path d="M 150,8 C 170,10 183,34 184,74 L 184,236 C 183,270 169,290 150,293 C 131,290 117,270 116,236 L 116,74 C 117,34 130,10 150,8 Z"
            fill="url(#${gid})" stroke="#2A3036" stroke-width="4"/>
      <!-- Stern stabilizer fins -->
      <rect x="114" y="254" width="72" height="14" rx="4" fill="#4E5862" stroke="#2B3238" stroke-width="2.2"/>
      <!-- Dorsal spine highlight & missile hatches -->
      <line x1="150" y1="28" x2="150" y2="274" stroke="#A8B3BD" stroke-width="4" opacity="0.42"/>
      <circle cx="150" cy="216" r="10" fill="#4A545E" stroke="#282E34" stroke-width="1.8"/>
      <!-- Conning tower / sail -->
      <rect x="134" y="114" width="32" height="62" rx="14" fill="#47515B" stroke="#252B31" stroke-width="2.6"/>
      <circle cx="150" cy="132" r="6.5" fill="#909BA5" stroke="#252B31" stroke-width="1.6"/>
    `;
  }

  function getCorvetteLMarkup(style, uid) {
    // 300 x 200 — Base '0' offsets: (0,0), (1,0), (1,1), (1,2)
    const gid = `scor-${uid}`;
    if (style === 'classic') {
      // 19th-Century Escort Galleon (1,0)-(1,2) with moored port gunboat tender at (0,0)
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#8A4D28"/>
            <stop offset="50%" stop-color="#623217"/>
            <stop offset="100%" stop-color="#3B1D0C"/>
          </linearGradient>
        </defs>
        <!-- Timber boarding spar & rigging linking tender (0,0) to galleon (1,0) -->
        <rect x="34" y="72" width="32" height="46" rx="4" fill="#5D3518" stroke="#241308" stroke-width="2.4"/>
        <line x1="42" y1="76" x2="42" y2="114" stroke="#C89864" stroke-width="2"/>
        <line x1="58" y1="76" x2="58" y2="114" stroke="#C89864" stroke-width="2"/>
        <!-- Moored harbor gunboat / outrigger tender occupying (0,0) -->
        <path d="M 10,30 L 34,12 L 76,12 C 88,20 93,34 93,50 C 93,66 88,80 76,88 L 34,88 L 10,70 Z"
              fill="url(#${gid})" stroke="#221107" stroke-width="3.6" stroke-linejoin="round"/>
        <path d="M 20,35 L 40,22 L 72,22 C 80,29 84,39 84,50 C 84,61 80,71 72,78 L 40,78 L 20,65 Z"
              fill="#D4A66F" stroke="#754923" stroke-width="1.6"/>
        <!-- Tender triangular lateen sail -->
        <path d="M 46,50 Q 68,24 88,48 Q 66,64 46,50 Z" fill="#FAF3E3" stroke="#8C7450" stroke-width="1.8"/>
        <circle cx="46" cy="50" r="4.2" fill="#59351A" stroke="#2B170A" stroke-width="1.6"/>

        <!-- Main Galleon bowsprit & jib along row 1 (1,0)-(1,2) -->
        <line x1="258" y1="150" x2="298" y2="150" stroke="#3B200E" stroke-width="4.6" stroke-linecap="round"/>
        <path d="M 256,150 Q 277,130 296,148 Q 277,156 256,150 Z" fill="#F6EEDB" stroke="#8C7450" stroke-width="1.6"/>
        <!-- Main Galleon mahogany hull (1,0)-(1,2) -->
        <path d="M 6,128 L 44,114 L 222,114 C 254,118 276,134 286,150 C 276,166 254,182 222,186 L 44,186 L 6,172 Z"
              fill="url(#${gid})" stroke="#1E0E06" stroke-width="3.8" stroke-linejoin="round"/>
        <path d="M 16,135 L 52,123 L 218,123 C 244,126 262,138 272,150 C 262,162 244,174 218,177 L 52,177 L 16,165 Z"
              fill="#D4A46D" stroke="#784B25" stroke-width="1.8"/>
        <!-- Gilded stern cabin -->
        <rect x="10" y="130" width="40" height="40" rx="4" fill="#633519" stroke="#E8BA54" stroke-width="2.2"/>
        <!-- Twin billowing sails along main hull -->
        ${renderSquareSail(114, 150, 34, 38, uid, 1)}
        ${renderSquareSail(202, 150, 34, 40, uid, 2)}
      `;
    }

    // Modern L-4 Assault Corvette (main stealth combat hull (1,0)-(1,2) + port missile/helipad sponson at (0,0))
    return `
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#A1ACB6"/>
          <stop offset="50%" stop-color="#78838E"/>
          <stop offset="100%" stop-color="#4D5660"/>
        </linearGradient>
      </defs>
      <!-- Armored sponson structural bridge linking (0,0) and (1,0) -->
      <path d="M 10,24 L 46,12 L 88,24 L 90,118 L 10,118 Z"
            fill="url(#${gid})" stroke="#313840" stroke-width="3.8" stroke-linejoin="round"/>
      <!-- Port helipad / VLS missile sponson deck at (0,0) -->
      <rect x="20" y="22" width="60" height="58" rx="6" fill="#545E68" stroke="#9AA5B0" stroke-width="1.8"/>
      <circle cx="50" cy="50" r="21" fill="none" stroke="#F4D03F" stroke-width="2.2" stroke-dasharray="6 4" opacity="0.8"/>
      <path d="M 41,40 L 41,60 M 59,40 L 59,60 M 41,50 L 59,50" stroke="#E2E8F0" stroke-width="3" stroke-linecap="round"/>

      <!-- Main 3-cell sleek stealth corvette hull along (1,0)-(1,2) -->
      <path d="M 8,124 L 44,114 L 244,114 L 284,132 L 297,150 L 284,168 L 244,186 L 44,186 L 8,176 Z"
            fill="url(#${gid})" stroke="#313840" stroke-width="3.8" stroke-linejoin="round"/>
      <path d="M 18,132 L 50,123 L 238,123 L 272,138 L 284,150 L 272,162 L 238,177 L 50,177 L 18,168 Z"
            fill="#88939D" stroke="#535D67" stroke-width="1.6"/>
      <!-- Faceted bridge superstructure -->
      <rect x="112" y="130" width="72" height="40" rx="6" fill="#56606A" stroke="#2D333A" stroke-width="2.2"/>
      <rect x="130" y="137" width="34" height="26" rx="4" fill="#3F4750"/>
      <!-- Forward naval gun -->
      <circle cx="222" cy="150" r="11" fill="#49525B" stroke="#282E34" stroke-width="2"/>
      <line x1="232" y1="150" x2="262" y2="150" stroke="#24292F" stroke-width="3.6" stroke-linecap="round"/>
      <!-- Aft VLS launcher pods -->
      <rect x="30" y="134" width="38" height="32" rx="4" fill="#4A545E" stroke="#282E34" stroke-width="1.8"/>
    `;
  }

  /* ========================================================================
     2. LINEAR SHIPS (Battleship 5, Cruiser 4, Destroyer 3, Patrol 2)
        Drawn in horizontal [0..L*100] x [0..100] space without sockets so they
        render cleanly in H, V, D1 (\), and D2 (/).
     ======================================================================== */

  function getLinearHullMarkup(shipId, style, uid) {
    const gid = `slin-${shipId}-${uid}`;

    if (style === 'classic') {
      switch (shipId) {
        case 'battleship':
          // 500 x 100 — Man-of-War (3-masted wooden warship)
          return `
            <defs>
              <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#6E4122"/>
                <stop offset="50%" stop-color="#4D2B14"/>
                <stop offset="100%" stop-color="#2F1809"/>
              </linearGradient>
            </defs>
            <g stroke="#24180E" stroke-width="3.4" stroke-linecap="round">
              <line x1="112" y1="15" x2="112" y2="7"/><line x1="164" y1="14" x2="164" y2="6"/>
              <line x1="216" y1="14" x2="216" y2="6"/><line x1="268" y1="14" x2="268" y2="6"/>
              <line x1="320" y1="15" x2="320" y2="7"/><line x1="364" y1="18" x2="364" y2="11"/>
              <line x1="112" y1="85" x2="112" y2="93"/><line x1="164" y1="86" x2="164" y2="94"/>
              <line x1="216" y1="86" x2="216" y2="94"/><line x1="268" y1="86" x2="268" y2="94"/>
              <line x1="320" y1="85" x2="320" y2="93"/><line x1="364" y1="82" x2="364" y2="89"/>
            </g>
            <line x1="452" y1="50" x2="496" y2="50" stroke="#3B200E" stroke-width="5.2" stroke-linecap="round"/>
            <path d="M 454,50 Q 474,31 493,48 Q 475,55 454,50 Z" fill="#F6EEDB" stroke="#8C7450" stroke-width="1.5"/>
            <path d="M 6,19 L 52,13 L 386,13 C 436,15 470,30 484,50 C 470,70 436,85 386,87 L 52,87 L 6,81 Z"
                  fill="url(#${gid})" stroke="#1E0F05" stroke-width="3.6" stroke-linejoin="round"/>
            <path d="M 14,25 L 58,20 L 382,20 C 426,22 456,35 470,50 C 456,65 426,78 382,80 L 58,80 L 14,75 Z"
                  fill="#8C2622" stroke="#D9A844" stroke-width="1.4"/>
            <path d="M 22,29 L 64,25 L 376,25 C 416,27 444,38 458,50 C 444,62 416,73 376,75 L 64,75 L 22,71 Z"
                  fill="#BA8A57" stroke="#6E4624" stroke-width="1.5"/>
            <rect x="8" y="21" width="58" height="58" rx="4" fill="#5D3518" stroke="#E8BA54" stroke-width="2.5"/>
            <circle cx="12" cy="24" r="4.2" fill="#FDE047" stroke="#8F5E12" stroke-width="1.4"/>
            <circle cx="12" cy="76" r="4.2" fill="#FDE047" stroke="#8F5E12" stroke-width="1.4"/>
            ${renderSquareSail(114, 50, 34, 38, uid, 1)}
            ${renderSquareSail(234, 50, 40, 46, uid, 2)}
            ${renderSquareSail(358, 50, 35, 40, uid, 3)}
          `;

        case 'cruiser':
          // 400 x 100 — Frigate (Nelson-chequer 2-masted + spanker boom)
          return `
            <defs>
              <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#8B5A32"/>
                <stop offset="50%" stop-color="#6B401F"/>
                <stop offset="100%" stop-color="#3F240F"/>
              </linearGradient>
            </defs>
            <line x1="358" y1="50" x2="396" y2="50" stroke="#452711" stroke-width="4.6" stroke-linecap="round"/>
            <path d="M 362,50 Q 378,34 394,49 Q 379,55 362,50 Z" fill="#F5ECD8" stroke="#8C7450" stroke-width="1.5"/>
            <path d="M 6,26 L 44,17 L 310,17 C 350,19 374,34 384,50 C 374,66 350,81 310,83 L 44,83 L 6,74 Z"
                  fill="url(#${gid})" stroke="#221206" stroke-width="3.5" stroke-linejoin="round"/>
            <path d="M 40,20 L 312,20" stroke="#F4EFE4" stroke-width="3.2" stroke-dasharray="14 10"/>
            <path d="M 40,80 L 312,80" stroke="#F4EFE4" stroke-width="3.2" stroke-dasharray="14 10"/>
            <path d="M 16,31 L 52,24 L 306,24 C 340,26 362,38 372,50 C 362,62 340,74 306,76 L 52,76 L 16,69 Z"
                  fill="#C89864" stroke="#734A26" stroke-width="1.6"/>
            <rect x="12" y="31" width="38" height="38" rx="4" fill="#7D4C25" stroke="#E0B44C" stroke-width="2"/>
            <line x1="98" y1="50" x2="22" y2="74" stroke="#422510" stroke-width="3.8" stroke-linecap="round"/>
            <path d="M 98,50 Q 60,76 22,74 Q 52,56 98,50 Z" fill="#F2E7CF" stroke="#8C7450" stroke-width="1.8"/>
            ${renderSquareSail(192, 50, 38, 42, uid, 1)}
            <path d="M 192,50 Q 168,45 148,48 L 154,51 L 148,54 Q 168,55 192,50 Z" fill="#1D4ED8"/>
            ${renderSquareSail(286, 50, 32, 36, uid, 2)}
          `;

        case 'destroyer':
          // 300 x 100 — Brigantine (square foresail + swept diagonal gaff mainsail)
          return `
            <defs>
              <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#7B3E22"/>
                <stop offset="50%" stop-color="#5B2C16"/>
                <stop offset="100%" stop-color="#381A0C"/>
              </linearGradient>
            </defs>
            <line x1="258" y1="50" x2="296" y2="50" stroke="#3D2010" stroke-width="4.2" stroke-linecap="round"/>
            <path d="M 256,50 Q 277,31 294,48 Q 277,56 256,50 Z" fill="#F6EEDB" stroke="#8C7450" stroke-width="1.6"/>
            <path d="M 6,31 L 40,19 L 216,19 C 250,21 274,35 284,50 C 274,65 250,79 216,81 L 40,81 L 6,69 Z"
                  fill="url(#${gid})" stroke="#1E0E06" stroke-width="3.4" stroke-linejoin="round"/>
            <path d="M 16,36 L 48,27 L 212,27 C 240,29 260,39 270,50 C 260,61 240,71 212,73 L 48,73 L 16,64 Z"
                  fill="#D6A972" stroke="#7A4C25" stroke-width="1.6"/>
            <line x1="116" y1="50" x2="24" y2="75" stroke="#3B200E" stroke-width="4" stroke-linecap="round"/>
            <path d="M 116,50 Q 78,83 24,75 Q 60,54 116,50 Z" fill="#F6ECD6" stroke="#8C7450" stroke-width="2"/>
            ${renderSquareSail(196, 50, 36, 42, uid, 1)}
          `;

        case 'patrol':
        default:
          // 200 x 100 — Schooner (pure triangular wing sails)
          return `
            <defs>
              <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#BA7E46"/>
                <stop offset="50%" stop-color="#945D2E"/>
                <stop offset="100%" stop-color="#613A1A"/>
              </linearGradient>
            </defs>
            <line x1="166" y1="50" x2="196" y2="50" stroke="#4D2C14" stroke-width="3.8" stroke-linecap="round"/>
            <path d="M 6,33 L 34,21 L 132,21 C 160,24 178,36 186,50 C 178,64 160,76 132,79 L 34,79 L 6,67 Z"
                  fill="url(#${gid})" stroke="#2C180A" stroke-width="3.4" stroke-linejoin="round"/>
            <path d="M 16,38 L 40,28 L 128,28 C 150,30 166,40 174,50 C 166,60 150,70 128,72 L 40,72 L 16,62 Z"
                  fill="#DFB682" stroke="#7A502A" stroke-width="1.5"/>
            <line x1="94" y1="50" x2="22" y2="16" stroke="#3B200E" stroke-width="3.6" stroke-linecap="round"/>
            <path d="M 94,50 Q 64,16 22,16 Q 58,38 94,50 Z" fill="#FFFBF0" stroke="#8C7450" stroke-width="2"/>
            <line x1="138" y1="50" x2="88" y2="83" stroke="#3B200E" stroke-width="3.2" stroke-linecap="round"/>
            <path d="M 138,50 Q 124,82 88,83 Q 112,62 138,50 Z" fill="#F2E7CF" stroke="#8C7450" stroke-width="1.8"/>
            <path d="M 144,50 Q 170,35 194,49 Q 171,55 144,50 Z" fill="#FAF3E3" stroke="#8C7450" stroke-width="1.5"/>
          `;
      }
    }

    // Modern Steel Warship silhouettes
    switch (shipId) {
      case 'battleship':
        // 500 x 100 — Heavy Iowa-Class Battleship (triple main battery turrets)
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#A3ADB6"/>
              <stop offset="50%" stop-color="#7B858F"/>
              <stop offset="100%" stop-color="#515A63"/>
            </linearGradient>
          </defs>
          <path d="M 6,30 L 52,15 L 424,15 L 478,32 L 496,50 L 478,68 L 424,85 L 52,85 L 6,70 Z"
                fill="url(#${gid})" stroke="#343B42" stroke-width="3.6" stroke-linejoin="round"/>
          <path d="M 18,36 L 62,23 L 416,23 L 466,37 L 482,50 L 466,63 L 416,77 L 62,77 L 18,64 Z"
                fill="#8B959E" stroke="#566069" stroke-width="1.6"/>
          <!-- Central armored pagoda superstructure -->
          <rect x="176" y="27" width="144" height="46" rx="8" fill="#5D6771" stroke="#343B42" stroke-width="2.2"/>
          <rect x="208" y="34" width="76" height="32" rx="5" fill="#444C55" stroke="#2A3036" stroke-width="1.6"/>
          <!-- Forward Turret A & B -->
          <rect x="382" y="36" width="28" height="28" rx="5" fill="#4B545D" stroke="#2B3137" stroke-width="2"/>
          <line x1="410" y1="43" x2="444" y2="43" stroke="#292F35" stroke-width="3.4" stroke-linecap="round"/>
          <line x1="410" y1="50" x2="448" y2="50" stroke="#292F35" stroke-width="3.4" stroke-linecap="round"/>
          <line x1="410" y1="57" x2="444" y2="57" stroke="#292F35" stroke-width="3.4" stroke-linecap="round"/>
          <rect x="334" y="37" width="26" height="26" rx="5" fill="#4B545D" stroke="#2B3137" stroke-width="2"/>
          <line x1="360" y1="45" x2="386" y2="45" stroke="#292F35" stroke-width="3.2" stroke-linecap="round"/>
          <line x1="360" y1="55" x2="386" y2="55" stroke="#292F35" stroke-width="3.2" stroke-linecap="round"/>
          <!-- Aft Turret -->
          <rect x="92" y="36" width="28" height="28" rx="5" fill="#4B545D" stroke="#2B3137" stroke-width="2"/>
          <line x1="58" y1="44" x2="92" y2="44" stroke="#292F35" stroke-width="3.4" stroke-linecap="round"/>
          <line x1="55" y1="50" x2="92" y2="50" stroke="#292F35" stroke-width="3.4" stroke-linecap="round"/>
          <line x1="58" y1="56" x2="92" y2="56" stroke="#292F35" stroke-width="3.4" stroke-linecap="round"/>
        `;

      case 'cruiser':
        // 400 x 100 — Heavy Guided-Missile Cruiser
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#A4AEB7"/>
              <stop offset="50%" stop-color="#7D8790"/>
              <stop offset="100%" stop-color="#535C65"/>
            </linearGradient>
          </defs>
          <path d="M 6,32 L 46,17 L 334,17 L 380,32 L 396,50 L 380,68 L 334,83 L 46,83 L 6,68 Z"
                fill="url(#${gid})" stroke="#383F46" stroke-width="3.5" stroke-linejoin="round"/>
          <path d="M 18,37 L 54,25 L 326,25 L 368,38 L 382,50 L 368,62 L 326,75 L 54,75 L 18,63 Z"
                fill="#8C969F" stroke="#59626B" stroke-width="1.5"/>
          <rect x="138" y="30" width="118" height="40" rx="7" fill="#5D6770" stroke="#363D44" stroke-width="2"/>
          <rect x="166" y="37" width="54" height="26" rx="4" fill="#444C54"/>
          <rect x="276" y="37" width="26" height="26" rx="4" fill="#4E5760" stroke="#2D3339" stroke-width="2"/>
          <circle cx="326" cy="50" r="11" fill="#4E5760" stroke="#2D3339" stroke-width="2"/>
          <line x1="336" y1="50" x2="364" y2="50" stroke="#2E343A" stroke-width="3.5" stroke-linecap="round"/>
          <rect x="52" y="37" width="44" height="26" rx="3" fill="#4C555E" stroke="#2D3339" stroke-width="1.8"/>
        `;

      case 'destroyer':
        // 300 x 100 — Fast Aegis Destroyer
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#A4AEB7"/>
              <stop offset="50%" stop-color="#7D8790"/>
              <stop offset="100%" stop-color="#555E67"/>
            </linearGradient>
          </defs>
          <path d="M 6,32 L 42,19 L 244,19 L 282,34 L 296,50 L 282,66 L 244,81 L 42,81 L 6,68 Z"
                fill="url(#${gid})" stroke="#383F46" stroke-width="3.5" stroke-linejoin="round"/>
          <path d="M 18,37 L 50,27 L 238,27 L 272,39 L 284,50 L 272,61 L 238,73 L 50,73 L 18,63 Z"
                fill="#8C969F" stroke="#5B646D" stroke-width="1.5"/>
          <rect x="112" y="32" width="76" height="36" rx="7" fill="#5D6770" stroke="#363D44" stroke-width="2"/>
          <rect x="132" y="38" width="36" height="24" rx="4" fill="#444C54"/>
          <circle cx="222" cy="50" r="11" fill="#4E5760" stroke="#2D3339" stroke-width="2"/>
          <line x1="232" y1="47" x2="256" y2="47" stroke="#2E343A" stroke-width="3" stroke-linecap="round"/>
          <line x1="232" y1="53" x2="256" y2="53" stroke="#2E343A" stroke-width="3" stroke-linecap="round"/>
          <circle cx="78" cy="50" r="10" fill="#4E5760" stroke="#2D3339" stroke-width="2"/>
          <line x1="56" y1="50" x2="69" y2="50" stroke="#2E343A" stroke-width="3" stroke-linecap="round"/>
        `;

      case 'patrol':
      default:
        // 200 x 100 — Nimble Patrol Boat
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#A6B0B9"/>
              <stop offset="50%" stop-color="#7D8790"/>
              <stop offset="100%" stop-color="#545D66"/>
            </linearGradient>
          </defs>
          <path d="M 6,31 L 34,19 L 148,19 L 184,35 L 196,50 L 184,65 L 148,81 L 34,81 L 6,69 Z"
                fill="url(#${gid})" stroke="#383F46" stroke-width="3.5" stroke-linejoin="round"/>
          <path d="M 18,36 L 44,27 L 144,27 L 174,39 L 184,50 L 174,61 L 144,73 L 44,73 L 18,64 Z"
                fill="#8D97A0" stroke="#59626B" stroke-width="1.5"/>
          <rect x="74" y="33" width="44" height="34" rx="6" fill="#5A646D" stroke="#343B42" stroke-width="2"/>
          <circle cx="136" cy="50" r="10" fill="#4A535C" stroke="#2C3238" stroke-width="2"/>
          <line x1="145" y1="50" x2="165" y2="50" stroke="#2D3339" stroke-width="3.2" stroke-linecap="round"/>
          <rect x="34" y="38" width="16" height="6" rx="1.5" fill="#475058"/>
          <rect x="34" y="56" width="16" height="6" rx="1.5" fill="#475058"/>
        `;
    }
  }

  /**
   * Returns a complete inline SVG sized to the exact bounding box of (shipId, rotation),
   * with peg sockets aligned dead-center on every occupied grid square.
   */
  function getShipSVG(shipId, rotation, opts) {
    const spec = Rules.getShipSpec(shipId);
    if (!spec) return '';
    const rot = spec.rotations.includes(rotation) ? rotation : spec.rotations[0];
    const isSunk = Boolean(opts && opts.sunk);
    const isMini = Boolean(opts && opts.mini);
    const style = opts && opts.style === 'classic' ? 'classic' : 'modern';
    const isClassic = style === 'classic';
    const uid = ++svgCounter;

    const offsets = Rules.getRotationOffsets(shipId, rot);
    const bounds = Rules.getRotationBounds(shipId, rot);
    const w = bounds.cols * 100;
    const h = bounds.rows * 100;
    const sockets = renderSocketsFromOffsets(offsets, isClassic);

    let hullBody = '';

    if (spec.shape === 'rect2x5') {
      const base = getCarrierMarkup(style, uid);
      hullBody =
        rot === 'V'
          ? `<g transform="translate(200, 0) rotate(90)">${base}</g>`
          : base;
    } else if (spec.shape === 't5') {
      const base = getSubmarineTMarkup(style, uid);
      if (rot === '0') {
        hullBody = base;
      } else {
        hullBody = `<g transform="rotate(${rot}, 150, 150)">${base}</g>`;
      }
    } else if (spec.shape === 'l4') {
      const base = getCorvetteLMarkup(style, uid);
      if (rot === '0') {
        hullBody = base;
      } else if (rot === '90') {
        hullBody = `<g transform="translate(200, 0) rotate(90)">${base}</g>`;
      } else if (rot === '180') {
        hullBody = `<g transform="translate(300, 200) rotate(180)">${base}</g>`;
      } else {
        hullBody = `<g transform="translate(0, 300) rotate(270)">${base}</g>`;
      }
    } else {
      // Linear ship (H, V, D1 \, D2 /)
      const base = getLinearHullMarkup(shipId, style, uid);
      const len = spec.cellsCount;
      if (rot === 'H') {
        hullBody = base;
      } else if (rot === 'V') {
        hullBody = `<g transform="translate(100, 0) rotate(90)">${base}</g>`;
      } else {
        // Diagonal D1 (\) at +45 deg or D2 (/) at +135 deg inside (len*100)x(len*100)
        const mid = len * 50;
        const angle = rot === 'D1' ? 45 : 135;
        const scaleX = len <= 2 ? 1.26 : 1.32;
        const scaleY = 0.88;
        hullBody = `<g transform="translate(${mid}, ${mid}) rotate(${angle}) scale(${scaleX}, ${scaleY}) translate(${-mid}, -50)">${base}</g>`;
      }
    }

    const classes = ['ship-svg'];
    if (isSunk) classes.push('ship-svg--sunk');
    if (isMini) classes.push('ship-svg--mini');

    return `<svg class="${classes.join(' ')}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${hullBody}${sockets}</svg>`;
  }

  /**
   * Compact ship preview icon for the 7-ship fleet status bar.
   * Uses vertical orientation on desktop side rail, or horizontal orientation on mobile top bar.
   */
  function getSidebarSVG(shipId, opts) {
    const spec = Rules.getShipSpec(shipId);
    if (!spec) return '';
    const horizontal = Boolean(opts && opts.horizontal);
    let rot = spec.rotations[0];
    if (!horizontal) {
      if (spec.rotations.includes('V')) rot = 'V';
      else if (spec.rotations.includes('90')) rot = '90';
    }
    return getShipSVG(shipId, rot, {
      ...(opts || {}),
      mini: true
    });
  }

  const SalvoShipsSVG = {
    getShipSVG,
    getSidebarSVG
  };

  global.Battleship = global.Battleship || {};
  global.Battleship.SalvoShipsSVG = SalvoShipsSVG;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SalvoShipsSVG;
  }
})(typeof window !== 'undefined' ? window : globalThis);
