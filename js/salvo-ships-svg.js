(function (global) {
  'use strict';

  const Rules =
    (global.Battleship && global.Battleship.SalvoRules) ||
    (typeof require !== 'undefined' ? require('./salvo-rules.js') : null);

  let svgCounter = 0;

  /**
   * Subtle cell-center aim pip (much softer than Classic board-game peg holes so
   * side-profile & 3/4 ships look like real ocean vessels while still showing cell footprints).
   */
  function renderCellPips(offsets, isClassic) {
    const stroke = isClassic ? 'rgba(246, 222, 165, 0.55)' : 'rgba(220, 232, 245, 0.45)';
    const fill = isClassic ? 'rgba(42, 22, 8, 0.32)' : 'rgba(20, 28, 36, 0.32)';
    let out = '';
    for (let i = 0; i < offsets.length; i++) {
      const cx = offsets[i].dc * 100 + 50;
      const cy = offsets[i].dr * 100 + 50;
      out += `<circle cx="${cx}" cy="${cy}" r="5.5" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>`;
    }
    return out;
  }

  /**
   * Draws a foaming sea waterline shadow & wake beneath a side-profile / 3/4 hull.
   */
  function renderWaterline(x1, x2, y) {
    return `
      <path d="M ${x1},${y + 3} Q ${(x1 + x2) * 0.5},${y + 9} ${x2},${y + 2}"
            stroke="rgba(12, 42, 72, 0.38)" stroke-width="6" fill="none" stroke-linecap="round"/>
      <path d="M ${x1 + 8},${y} Q ${x1 + (x2 - x1) * 0.28},${y + 3.5} ${(x1 + x2) * 0.5},${y} T ${x2 - 4},${y}"
            stroke="rgba(232, 248, 255, 0.72)" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    `;
  }

  /**
   * Side-profile billowing 19th-century tiered square-rigged mast at (mx, deckY) rising by height H.
   */
  function renderClassicMast(mx, deckY, mastH, sailW, uid, idx, hasFlag) {
    const sgid = `cmast-${uid}-${idx}`;
    const topY = deckY - mastH;
    const s1Top = deckY - mastH * 0.48;
    const s1Bot = deckY - mastH * 0.1;
    const s2Top = deckY - mastH * 0.84;
    const s2Bot = deckY - mastH * 0.52;
    const w1 = sailW;
    const w2 = sailW * 0.76;

    return `
      <defs>
        <linearGradient id="${sgid}" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#D8C8A8"/>
          <stop offset="52%" stop-color="#FBF5E6"/>
          <stop offset="100%" stop-color="#E4D5B5"/>
        </linearGradient>
      </defs>
      <!-- Standing mast spar -->
      <line x1="${mx}" y1="${deckY + 2}" x2="${mx}" y2="${topY}" stroke="#3E230F" stroke-width="3.6" stroke-linecap="round"/>
      <!-- Lower main square sail billowing forward (+x) -->
      <path d="M ${mx - w1 * 0.42},${s1Top} L ${mx + w1 * 0.46},${s1Top} Q ${mx + w1 * 0.68},${(s1Top + s1Bot) * 0.5} ${mx + w1 * 0.48},${s1Bot} L ${mx - w1 * 0.36},${s1Bot} Q ${mx - w1 * 0.15},${(s1Top + s1Bot) * 0.5} ${mx - w1 * 0.42},${s1Top} Z"
            fill="url(#${sgid})" stroke="#8C7450" stroke-width="1.6" stroke-linejoin="round"/>
      <!-- Upper topsail -->
      <path d="M ${mx - w2 * 0.42},${s2Top} L ${mx + w2 * 0.46},${s2Top} Q ${mx + w2 * 0.66},${(s2Top + s2Bot) * 0.5} ${mx + w2 * 0.48},${s2Bot} L ${mx - w2 * 0.36},${s2Bot} Q ${mx - w2 * 0.16},${(s2Top + s2Bot) * 0.5} ${mx - w2 * 0.42},${s2Top} Z"
            fill="url(#${sgid})" stroke="#8C7450" stroke-width="1.5" stroke-linejoin="round"/>
      <!-- Yardarms -->
      <line x1="${mx - w1 * 0.48}" y1="${s1Top}" x2="${mx + w1 * 0.5}" y2="${s1Top}" stroke="#361E0C" stroke-width="2.6" stroke-linecap="round"/>
      <line x1="${mx - w2 * 0.46}" y1="${s2Top}" x2="${mx + w2 * 0.5}" y2="${s2Top}" stroke="#361E0C" stroke-width="2.2" stroke-linecap="round"/>
      ${
        hasFlag
          ? `<path d="M ${mx},${topY + 2} L ${mx - 22},${topY - 2} L ${mx - 17},${topY + 4} L ${mx - 22},${topY + 9} L ${mx},${topY + 8} Z" fill="#C92A2A" stroke="#7F1D1D" stroke-width="1"/>`
          : ''
      }
    `;
  }

  /* ========================================================================
     1. TRUE SIDE-PROFILE WARSHIPS (200..500 wide)
        Used directly in:
         - Bottom Firing Fleet Strip (each surviving boat fires its shots!)
         - Mobile Horizontal Top Fleet Bar
         - Horizontal ('H') & Diagonal ('D1' +45deg, 'D2' -45deg) Board Ships!
     ======================================================================== */

  function getCarrierSideMarkup(style, uid) {
    // 500 x 200 — True 2x5 side-profile flagship / supercarrier!
    const gid = `sidecar-${uid}`;
    if (style === 'classic') {
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#7E4C28"/>
            <stop offset="52%" stop-color="#532E14"/>
            <stop offset="100%" stop-color="#2D1608"/>
          </linearGradient>
        </defs>
        <!-- Rigging stays -->
        <g stroke="rgba(48, 28, 12, 0.55)" stroke-width="1.3">
          <line x1="112" y1="22" x2="232" y2="12"/><line x1="232" y1="12" x2="354" y2="24"/>
          <line x1="354" y1="24" x2="486" y2="94"/><line x1="112" y1="22" x2="32" y2="96"/>
        </g>
        <!-- Three towering square-rigged masts rising through the upper row (y=8..122) -->
        ${renderClassicMast(116, 122, 98, 72, uid, 1, false)}
        ${renderClassicMast(236, 122, 112, 86, uid, 2, true)}
        ${renderClassicMast(354, 122, 100, 74, uid, 3, false)}
        <!-- Bowsprit & twin forward triangular jibs -->
        <line x1="422" y1="126" x2="494" y2="88" stroke="#3B200E" stroke-width="5" stroke-linecap="round"/>
        <path d="M 358,42 Q 442,74 488,92 L 424,118 Z" fill="#F6EEDB" stroke="#8C7450" stroke-width="1.6"/>
        <path d="M 362,64 Q 422,94 456,108 L 414,122 Z" fill="#EFE3C8" stroke="#8C7450" stroke-width="1.4"/>
        <!-- Massive triple-decked First-Rate Ship-of-the-Line hull (lower row y=104..188) -->
        <path d="M 14,102 L 96,112 L 418,118 C 454,118 474,132 480,148 L 456,184 L 46,184 L 18,154 Z"
              fill="url(#${gid})" stroke="#1E0F05" stroke-width="3.6" stroke-linejoin="round"/>
        <!-- Ornate gilded triple-lantern stern castle -->
        <path d="M 10,92 L 94,106 L 94,158 L 22,154 Z" fill="#633619" stroke="#ECC05B" stroke-width="2.6"/>
        <rect x="20" y="106" width="58" height="14" rx="2" fill="#991B1B" stroke="#F0C764" stroke-width="1.5"/>
        <circle cx="14" cy="96" r="5" fill="#FDE047" stroke="#8F5E12" stroke-width="1.5"/>
        <!-- Dual golden Nelson-chequer gunport stripes -->
        <line x1="98" y1="138" x2="444" y2="140" stroke="#F4D587" stroke-width="6.5"/>
        <line x1="98" y1="158" x2="438" y2="160" stroke="#F4D587" stroke-width="6.5"/>
        <line x1="102" y1="138" x2="442" y2="140" stroke="#1A1008" stroke-width="5.5" stroke-dasharray="9 11"/>
        <line x1="102" y1="158" x2="436" y2="160" stroke="#1A1008" stroke-width="5.5" stroke-dasharray="9 11"/>
        <!-- Copper-sheathed red-oxide waterline -->
        <path d="M 38,174 L 460,174 L 454,185 L 46,185 Z" fill="#8C2D22"/>
        ${renderWaterline(14, 488, 185)}
      `;
    }

    // 500 x 200 — Modern Side-Profile Nuclear Supercarrier (tall island & radar tower in upper row!)
    return `
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#9BA6B2"/>
          <stop offset="48%" stop-color="#6E7985"/>
          <stop offset="100%" stop-color="#3E4752"/>
        </linearGradient>
      </defs>
      <!-- Towering starboard control island, phased-array radar & lattice mast (upper row y=16..118) -->
      <line x1="252" y1="14" x2="252" y2="62" stroke="#363E47" stroke-width="3.4"/>
      <line x1="238" y1="28" x2="266" y2="28" stroke="#47515C" stroke-width="2.6"/>
      <line x1="296" y1="26" x2="296" y2="68" stroke="#363E47" stroke-width="3"/>
      <rect x="288" y="32" width="16" height="8" rx="1.5" fill="#CBD5E1" stroke="#2D343C" stroke-width="1.4"/>
      <path d="M 224,118 L 232,56 L 316,56 L 328,74 L 328,118 Z"
            fill="#64707C" stroke="#272E36" stroke-width="3" stroke-linejoin="round"/>
      <!-- Bridge panoramic windows & hull pennant '68' -->
      <rect x="242" y="64" width="64" height="10" rx="2" fill="#18222D" stroke="#9AA5B1" stroke-width="1.2"/>
      <rect x="246" y="84" width="48" height="10" rx="2" fill="#232B34"/>
      <text x="274" y="110" font-family="sans-serif" font-size="16" font-weight="900" fill="#F1F5F9" text-anchor="middle">CVN</text>
      <!-- Parked carrier fighter silhouettes on upper flight deck -->
      <g fill="#47525E" stroke="#1E242B" stroke-width="1.4">
        <path d="M 96,118 L 116,108 L 146,112 L 154,118 Z"/>
        <path d="M 102,110 L 96,100 L 110,108 Z"/>
        <path d="M 366,118 L 386,108 L 416,112 L 424,118 Z"/>
        <path d="M 372,110 L 366,100 L 380,108 Z"/>
      </g>
      <!-- Flared overhanging flight deck & armored steel hull (lower row y=116..186) -->
      <path d="M 10,116 L 488,116 L 488,128 L 464,132 L 444,184 L 46,184 L 24,134 L 10,128 Z"
            fill="url(#${gid})" stroke="#222931" stroke-width="3.6" stroke-linejoin="round"/>
      <!-- Flight deck trim & hangar bay doors -->
      <rect x="12" y="116" width="474" height="9" fill="#464F59" stroke="#222931" stroke-width="1.6"/>
      <line x1="20" y1="120" x2="478" y2="120" stroke="#F4D03F" stroke-width="1.8" stroke-dasharray="14 12" opacity="0.8"/>
      <rect x="118" y="138" width="54" height="24" rx="2" fill="#2B333C" stroke="#8592A0" stroke-width="1.4"/>
      <rect x="348" y="138" width="54" height="24" rx="2" fill="#2B333C" stroke="#8592A0" stroke-width="1.4"/>
      <!-- Crimson anti-fouling boot-top waterline -->
      <path d="M 42,174 L 448,174 L 444,184 L 46,184 Z" fill="#9E2A2B"/>
      ${renderWaterline(14, 484, 185)}
    `;
  }

  function getLinearSideMarkup(shipId, style, uid) {
    const gid = `sidelin-${shipId}-${uid}`;

    if (style === 'classic') {
      switch (shipId) {
        case 'battleship':
          // 500 x 100 — 3/4 Side-Profile Man-of-War
          return `
            <defs>
              <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#764522"/>
                <stop offset="55%" stop-color="#4F2C14"/>
                <stop offset="100%" stop-color="#2D1608"/>
              </linearGradient>
            </defs>
            ${renderClassicMast(126, 62, 54, 62, uid, 1, false)}
            ${renderClassicMast(248, 62, 58, 72, uid, 2, true)}
            ${renderClassicMast(364, 62, 52, 60, uid, 3, false)}
            <line x1="432" y1="62" x2="494" y2="38" stroke="#3B200E" stroke-width="4" stroke-linecap="round"/>
            <path d="M 368,18 Q 442,36 488,42 L 434,58 Z" fill="#F6EEDB" stroke="#8C7450" stroke-width="1.4"/>
            <path d="M 10,50 L 82,58 L 432,60 C 460,60 476,68 480,78 L 456,92 L 38,92 L 14,76 Z"
                  fill="url(#${gid})" stroke="#1E0F05" stroke-width="3" stroke-linejoin="round"/>
            <rect x="14" y="48" width="60" height="26" rx="2" fill="#633619" stroke="#E8BA54" stroke-width="2"/>
            <line x1="84" y1="72" x2="452" y2="73" stroke="#F4D587" stroke-width="5"/>
            <line x1="88" y1="72" x2="450" y2="73" stroke="#1C1108" stroke-width="4.2" stroke-dasharray="8 9"/>
            <path d="M 34,85 L 460,85 L 456,92 L 38,92 Z" fill="#8C2D22"/>
            ${renderWaterline(12, 488, 92)}
          `;

        case 'cruiser':
          // 400 x 100 — Fast Nelson-Chequer Frigate
          return `
            <defs>
              <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#8B5A32"/>
                <stop offset="55%" stop-color="#653C1C"/>
                <stop offset="100%" stop-color="#3B210D"/>
              </linearGradient>
            </defs>
            ${renderClassicMast(116, 62, 50, 56, uid, 1, false)}
            ${renderClassicMast(220, 62, 56, 66, uid, 2, false)}
            ${renderClassicMast(308, 62, 48, 52, uid, 3, false)}
            <path d="M 220,8 L 198,5 L 203,10 L 198,14 L 220,13 Z" fill="#1D4ED8"/>
            <line x1="348" y1="62" x2="396" y2="42" stroke="#3E2310" stroke-width="3.6" stroke-linecap="round"/>
            <path d="M 312,24 Q 364,38 392,44 L 350,58 Z" fill="#F6EEDB" stroke="#8C7450" stroke-width="1.3"/>
            <path d="M 10,56 L 64,61 L 346,61 C 368,61 380,70 384,78 L 364,92 L 32,92 L 14,78 Z"
                  fill="url(#${gid})" stroke="#221206" stroke-width="3" stroke-linejoin="round"/>
            <line x1="56" y1="73" x2="362" y2="74" stroke="#F8F4EA" stroke-width="4.5"/>
            <line x1="60" y1="73" x2="360" y2="74" stroke="#1E140B" stroke-width="3.8" stroke-dasharray="8 8"/>
            <path d="M 28,85 L 368,85 L 364,92 L 32,92 Z" fill="#8C2D22"/>
            ${renderWaterline(10, 390, 92)}
          `;

        case 'destroyer':
          // 300 x 100 — Nimble Mahogany Brigantine (1 square foresail + sweeping gaff mainsail)
          return `
            <defs>
              <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#8A4728"/>
                <stop offset="55%" stop-color="#5E2E17"/>
                <stop offset="100%" stop-color="#381A0C"/>
              </linearGradient>
            </defs>
            <!-- Sweeping aft gaff mainsail -->
            <line x1="112" y1="64" x2="112" y2="12" stroke="#3B200E" stroke-width="3.4"/>
            <path d="M 110,20 L 34,34 L 28,58 L 110,58 Z" fill="#F8F0DF" stroke="#8C7450" stroke-width="1.6"/>
            <line x1="110" y1="20" x2="34" y2="34" stroke="#3B200E" stroke-width="2.4"/>
            <!-- Square foresail -->
            ${renderClassicMast(196, 63, 52, 56, uid, 1, false)}
            <line x1="246" y1="64" x2="294" y2="44" stroke="#3B200E" stroke-width="3.4" stroke-linecap="round"/>
            <path d="M 200,22 Q 256,38 290,46 L 248,60 Z" fill="#F6EEDB" stroke="#8C7450" stroke-width="1.4"/>
            <path d="M 10,58 L 54,63 L 248,63 C 268,64 278,72 282,80 L 264,92 L 28,92 L 14,78 Z"
                  fill="url(#${gid})" stroke="#1E0E06" stroke-width="3" stroke-linejoin="round"/>
            <line x1="40" y1="74" x2="262" y2="74" stroke="#E0A83B" stroke-width="2.2"/>
            ${renderWaterline(10, 288, 92)}
          `;

        case 'patrol':
        default:
          // 200 x 100 — Fast Honey-Teak Schooner (twin triangular racing sails)
          return `
            <defs>
              <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#C4864A"/>
                <stop offset="55%" stop-color="#965F2E"/>
                <stop offset="100%" stop-color="#5E3818"/>
              </linearGradient>
            </defs>
            <line x1="78" y1="64" x2="84" y2="10" stroke="#4D2C14" stroke-width="3.2"/>
            <line x1="132" y1="64" x2="136" y2="18" stroke="#4D2C14" stroke-width="2.8"/>
            <path d="M 83,12 L 20,58 L 78,58 Z" fill="#FFFBF0" stroke="#8C7450" stroke-width="1.6"/>
            <path d="M 135,20 L 86,58 L 132,58 Z" fill="#F5ECD8" stroke="#8C7450" stroke-width="1.5"/>
            <path d="M 136,24 L 194,52 L 146,60 Z" fill="#FAF3E3" stroke="#8C7450" stroke-width="1.4"/>
            <line x1="158" y1="64" x2="196" y2="50" stroke="#4D2C14" stroke-width="3" stroke-linecap="round"/>
            <path d="M 10,60 L 42,64 L 158,64 C 174,65 182,73 186,80 L 172,92 L 24,92 L 14,78 Z"
                  fill="url(#${gid})" stroke="#2C180A" stroke-width="2.8" stroke-linejoin="round"/>
            ${renderWaterline(10, 190, 92)}
          `;
      }
    }

    // Modern Steel Fleet Side-Profile Warships
    switch (shipId) {
      case 'battleship':
        // 500 x 100 — Iowa-Class Heavy Battleship
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#A6B0BA"/>
              <stop offset="52%" stop-color="#75808B"/>
              <stop offset="100%" stop-color="#444D57"/>
            </linearGradient>
          </defs>
          <!-- Towering pagoda bridge, fire-control radar & twin raked funnels -->
          <line x1="214" y1="8" x2="214" y2="34" stroke="#363E47" stroke-width="2.6"/>
          <line x1="202" y1="18" x2="226" y2="18" stroke="#4A545E" stroke-width="2.2"/>
          <path d="M 164,60 L 172,30 L 200,30 L 204,20 L 228,20 L 236,36 L 248,36 L 254,60 Z"
                fill="#616C77" stroke="#283038" stroke-width="2.4" stroke-linejoin="round"/>
          <!-- Twin angled smokestacks -->
          <polygon points="256,60 264,26 282,26 276,60" fill="#515B66" stroke="#252C34" stroke-width="2.2"/>
          <polygon points="264,26 282,26 280,32 262,32" fill="#1F262E"/>
          <polygon points="288,60 296,32 312,32 306,60" fill="#515B66" stroke="#252C34" stroke-width="2.2"/>
          <polygon points="296,32 312,32 310,38 294,38" fill="#1F262E"/>
          <!-- Triple heavy naval gun turrets (Aft, B-superfiring, Forward A) -->
          <g stroke="#22282F" stroke-width="2">
            <rect x="64" y="48" width="38" height="14" rx="3" fill="#4E5863"/>
            <line x1="64" y1="53" x2="28" y2="46" stroke-width="3.2" stroke-linecap="round"/>
            <rect x="336" y="42" width="36" height="16" rx="3" fill="#4E5863"/>
            <line x1="372" y1="47" x2="408" y2="39" stroke-width="3.2" stroke-linecap="round"/>
            <rect x="386" y="48" width="38" height="14" rx="3" fill="#4E5863"/>
            <line x1="424" y1="53" x2="464" y2="46" stroke-width="3.4" stroke-linecap="round"/>
          </g>
          <!-- Long sleek battleship hull with clipper bow -->
          <path d="M 10,60 L 456,60 L 494,54 L 468,91 L 24,91 L 12,76 Z"
                fill="url(#${gid})" stroke="#242B32" stroke-width="3.2" stroke-linejoin="round"/>
          <path d="M 22,84 L 472,84 L 468,91 L 24,91 Z" fill="#9E2A2B"/>
          ${renderWaterline(14, 484, 92)}
        `;

      case 'cruiser':
        // 400 x 100 — Aegis Guided-Missile Cruiser
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#A4AEB8"/>
              <stop offset="52%" stop-color="#76818C"/>
              <stop offset="100%" stop-color="#454E58"/>
            </linearGradient>
          </defs>
          <!-- Tall lattice radar mast & Aegis octagonal bridge -->
          <line x1="178" y1="10" x2="178" y2="36" stroke="#363E47" stroke-width="2.4"/>
          <line x1="166" y1="19" x2="190" y2="19" stroke="#4D5762" stroke-width="2.2"/>
          <line x1="234" y1="16" x2="234" y2="40" stroke="#363E47" stroke-width="2.2"/>
          <path d="M 96,62 L 106,44 L 154,44 L 164,26 L 214,26 L 222,38 L 266,38 L 278,62 Z"
                fill="#626D78" stroke="#283038" stroke-width="2.4" stroke-linejoin="round"/>
          <rect x="174" y="34" width="28" height="12" rx="2" fill="#9AA5B1" stroke="#283038" stroke-width="1.4"/>
          <!-- Forward rapid-fire deck gun & VLS launchers -->
          <rect x="306" y="48" width="26" height="14" rx="4" fill="#4D5762" stroke="#232930" stroke-width="2"/>
          <line x1="332" y1="53" x2="362" y2="46" stroke="#232930" stroke-width="3" stroke-linecap="round"/>
          <rect x="52" y="52" width="24" height="10" rx="2" fill="#4D5762" stroke="#232930" stroke-width="1.8"/>
          <!-- Sleek cruiser hull -->
          <path d="M 10,62 L 364,62 L 395,55 L 372,91 L 22,91 L 12,77 Z"
                fill="url(#${gid})" stroke="#242B32" stroke-width="3.2" stroke-linejoin="round"/>
          <path d="M 20,84 L 376,84 L 372,91 L 22,91 Z" fill="#9E2A2B"/>
          ${renderWaterline(12, 386, 92)}
        `;

      case 'destroyer':
        // 300 x 100 — Fast Aegis Destroyer
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#A6B0BA"/>
              <stop offset="52%" stop-color="#77828D"/>
              <stop offset="100%" stop-color="#48515B"/>
            </linearGradient>
          </defs>
          <line x1="154" y1="14" x2="154" y2="38" stroke="#363E47" stroke-width="2.4"/>
          <line x1="144" y1="22" x2="164" y2="22" stroke="#4D5762" stroke-width="2"/>
          <path d="M 74,63 L 84,46 L 128,46 L 138,32 L 182,32 L 194,63 Z"
                fill="#626D78" stroke="#283038" stroke-width="2.3" stroke-linejoin="round"/>
          <rect x="148" y="39" width="24" height="8" rx="1.5" fill="#1D2630"/>
          <!-- Forward deck gun -->
          <rect x="218" y="50" width="22" height="13" rx="4" fill="#4D5762" stroke="#232930" stroke-width="2"/>
          <line x1="240" y1="54" x2="266" y2="48" stroke="#232930" stroke-width="2.8" stroke-linecap="round"/>
          <!-- Fast destroyer hull -->
          <path d="M 10,63 L 266,63 L 295,56 L 274,91 L 20,91 L 12,77 Z"
                fill="url(#${gid})" stroke="#242B32" stroke-width="3" stroke-linejoin="round"/>
          <path d="M 18,85 L 277,85 L 274,91 L 20,91 Z" fill="#9E2A2B"/>
          ${renderWaterline(12, 286, 92)}
        `;

      case 'patrol':
      default:
        // 200 x 100 — Fast Stealth Patrol Boat
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#AEB8C2"/>
              <stop offset="52%" stop-color="#7B8692"/>
              <stop offset="100%" stop-color="#4A545E"/>
            </linearGradient>
          </defs>
          <!-- Radar dome & compact stealth wheelhouse -->
          <circle cx="96" cy="30" r="6.5" fill="#CBD5E1" stroke="#2B323A" stroke-width="1.8"/>
          <path d="M 48,66 L 60,40 L 116,40 L 130,66 Z" fill="#5D6874" stroke="#262D35" stroke-width="2.3" stroke-linejoin="round"/>
          <rect x="74" y="46" width="38" height="8" rx="2" fill="#18222C"/>
          <!-- Bow rapid-fire autocannon -->
          <rect x="142" y="54" width="16" height="12" rx="3" fill="#47515C" stroke="#232930" stroke-width="1.8"/>
          <line x1="158" y1="58" x2="178" y2="53" stroke="#232930" stroke-width="2.6" stroke-linecap="round"/>
          <!-- Dynamic planing hull -->
          <path d="M 10,66 L 172,64 L 195,58 L 178,91 L 18,91 L 12,78 Z"
                fill="url(#${gid})" stroke="#242B32" stroke-width="3" stroke-linejoin="round"/>
          ${renderWaterline(10, 188, 92)}
        `;
    }
  }

  function getSubmarineSideProfileMarkup(style, uid) {
    // 300 x 120 — Pure side-profile Submarine / Jules Verne Nautilus (for firing strip & fleet bar)
    const gid = `sidesub-${uid}`;
    if (style === 'classic') {
      // Riveted copper 19th-Century Nautilus (NO SAIL)
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#D89656"/>
            <stop offset="52%" stop-color="#9A5B2A"/>
            <stop offset="100%" stop-color="#4F2B12"/>
          </linearGradient>
        </defs>
        <!-- Brass periscope & riveted observation cupola (NO sail) -->
        <line x1="164" y1="22" x2="164" y2="48" stroke="#C99642" stroke-width="4" stroke-linecap="round"/>
        <line x1="164" y1="22" x2="176" y2="22" stroke="#C99642" stroke-width="3.6" stroke-linecap="round"/>
        <path d="M 122,62 C 124,38 142,30 164,30 C 186,30 202,38 206,62 Z"
              fill="#B88232" stroke="#361E0B" stroke-width="2.8"/>
        <circle cx="170" cy="46" r="9.5" fill="#6EC8E8" stroke="#2D1B0A" stroke-width="2.2"/>
        <circle cx="167" cy="43" r="3" fill="#E0F7FF"/>
        <!-- Stern brass propeller -->
        <line x1="16" y1="62" x2="16" y2="96" stroke="#C99642" stroke-width="5" stroke-linecap="round"/>
        <!-- Serrated bronze ram prow -->
        <path d="M 264,72 L 296,79 L 264,86 Z" fill="#C99642" stroke="#361E0B" stroke-width="2.2"/>
        <!-- Riveted copper pressure hull -->
        <path d="M 22,79 C 26,59 64,54 114,54 L 222,54 C 258,54 282,66 286,79 C 282,92 258,102 222,102 L 114,102 C 64,102 26,97 22,79 Z"
              fill="url(#${gid})" stroke="#261307" stroke-width="3.4"/>
        <g stroke="#3B200E" stroke-width="2">
          <line x1="88" y1="57" x2="88" y2="100"/><line x1="146" y1="56" x2="146" y2="101"/>
          <line x1="208" y1="56" x2="208" y2="101"/>
        </g>
        <rect x="98" y="72" width="38" height="7" rx="3" fill="#4E8A7E" stroke="#274740" stroke-width="1.2"/>
        ${renderWaterline(14, 290, 102)}
      `;
    }

    // Modern Ballistic Submarine Side-Profile
    return `
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#768390"/>
          <stop offset="48%" stop-color="#4A5561"/>
          <stop offset="100%" stop-color="#222931"/>
        </linearGradient>
      </defs>
      <!-- Periscope & radar masts -->
      <line x1="162" y1="14" x2="162" y2="42" stroke="#9AA6B2" stroke-width="2.6"/>
      <line x1="174" y1="22" x2="174" y2="42" stroke="#64717E" stroke-width="2.2"/>
      <!-- Sleek conning sail with fairwater dive planes -->
      <path d="M 134,64 L 142,30 L 188,30 L 196,64 Z" fill="#3E4852" stroke="#191F26" stroke-width="2.6" stroke-linejoin="round"/>
      <rect x="152" y="42" width="28" height="6" rx="2" fill="#8C98A4"/>
      <!-- Stern tail fin & rudder -->
      <polygon points="24,78 36,42 52,42 46,78" fill="#3E4852" stroke="#191F26" stroke-width="2.2"/>
      <!-- Streamlined ballistic pressure hull -->
      <path d="M 14,78 C 22,60 66,56 122,56 L 238,56 C 274,56 292,66 294,78 C 292,92 272,102 238,102 L 122,102 C 66,102 22,96 14,78 Z"
            fill="url(#${gid})" stroke="#171D24" stroke-width="3.4"/>
      <line x1="68" y1="74" x2="262" y2="74" stroke="rgba(215, 230, 245, 0.3)" stroke-width="2.5"/>
      <!-- VLS missile hatch seam -->
      <rect x="82" y="57" width="44" height="6" rx="2" fill="#2B333C"/>
      ${renderWaterline(14, 290, 102)}
    `;
  }

  function getCorvetteSideProfileMarkup(style, uid) {
    // 300 x 200 — True L-4 Side-Profile! (0,0) = towering stern bridge/castle, (1,0)-(1,2) = 3-cell hull!
    const gid = `sidecor-${uid}`;
    if (style === 'classic') {
      // High-sterned 19th-Century War Galleon — the L-corner (0,0) IS the towering stern castle & mizzen mast!
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#8F512A"/>
            <stop offset="52%" stop-color="#623217"/>
            <stop offset="100%" stop-color="#361A0A"/>
          </linearGradient>
        </defs>
        <!-- Towering stern mast & lateen sail occupying upper-left (0,0) -->
        ${renderClassicMast(52, 86, 76, 62, uid, 1, true)}
        <!-- High gilded stern poop-deck castle rising cleanly into (0,0) -->
        <path d="M 10,64 L 92,82 L 96,138 L 16,138 Z"
              fill="url(#${gid})" stroke="#200F05" stroke-width="3.4" stroke-linejoin="round"/>
        <rect x="18" y="76" width="62" height="16" rx="2" fill="#8E2420" stroke="#F0C764" stroke-width="2"/>
        <circle cx="15" cy="68" r="5" fill="#FDE047" stroke="#8F5E12" stroke-width="1.5"/>
        <!-- Main forward mast & jib along (1,1)-(1,2) -->
        ${renderClassicMast(186, 134, 62, 60, uid, 2, false)}
        <line x1="242" y1="138" x2="294" y2="112" stroke="#3B200E" stroke-width="4" stroke-linecap="round"/>
        <path d="M 192,84 Q 252,106 288,116 L 244,132 Z" fill="#F6EEDB" stroke="#8C7450" stroke-width="1.5"/>
        <!-- Main 3-cell galleon hull across row 1 (1,0)-(1,2) -->
        <path d="M 12,126 L 244,130 C 272,130 284,144 288,158 L 266,184 L 26,184 L 12,158 Z"
              fill="url(#${gid})" stroke="#1E0E06" stroke-width="3.6" stroke-linejoin="round"/>
        <line x1="36" y1="154" x2="262" y2="155" stroke="#F4D587" stroke-width="5.5"/>
        <line x1="40" y1="154" x2="260" y2="155" stroke="#1E1208" stroke-width="4.5" stroke-dasharray="9 9"/>
        <path d="M 24,174 L 270,174 L 266,184 L 26,184 Z" fill="#8C2D22"/>
        ${renderWaterline(12, 288, 185)}
      `;
    }

    // Modern L-4 Assault Corvette — (0,0) IS the tall rear stealth command/radar/hangar tower above (1,0)-(1,2) hull!
    return `
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#A3AEB8"/>
          <stop offset="50%" stop-color="#737F8B"/>
          <stop offset="100%" stop-color="#414B55"/>
        </linearGradient>
      </defs>
      <!-- Tall faceted stealth radar mast & rear command/hangar tower occupying (0,0) -->
      <line x1="50" y1="10" x2="50" y2="38" stroke="#363E47" stroke-width="3.2"/>
      <line x1="34" y1="22" x2="66" y2="22" stroke="#4D5762" stroke-width="2.6"/>
      <circle cx="50" cy="14" r="5" fill="#CBD5E1" stroke="#283038" stroke-width="1.6"/>
      <path d="M 14,132 L 22,36 L 78,36 L 94,76 L 96,132 Z"
            fill="#5F6B77" stroke="#252C34" stroke-width="3.4" stroke-linejoin="round"/>
      <rect x="30" y="48" width="44" height="11" rx="2" fill="#18222C" stroke="#9AA5B1" stroke-width="1.2"/>
      <rect x="26" y="76" width="50" height="36" rx="3" fill="#2A333D" stroke="#8592A0" stroke-width="1.5"/>
      <!-- Angled anti-ship missile canisters at midship (1,1) -->
      <g stroke="#222830" stroke-width="2">
        <line x1="126" y1="130" x2="156" y2="104" stroke="#4E5863" stroke-width="8" stroke-linecap="round"/>
        <line x1="146" y1="130" x2="176" y2="104" stroke="#64707C" stroke-width="8" stroke-linecap="round"/>
      </g>
      <!-- Forward rapid-fire stealth turret at (1,2) -->
      <path d="M 206,132 L 214,114 L 242,114 L 248,132 Z" fill="#4E5863" stroke="#232930" stroke-width="2.2"/>
      <line x1="244" y1="121" x2="278" y2="112" stroke="#232930" stroke-width="3.4" stroke-linecap="round"/>
      <!-- Sleek 3-cell tumblehome stealth hull across (1,0)-(1,2) -->
      <path d="M 10,130 L 266,130 L 296,120 L 274,184 L 20,184 L 10,160 Z"
            fill="url(#${gid})" stroke="#222931" stroke-width="3.6" stroke-linejoin="round"/>
      <path d="M 18,174 L 278,174 L 274,184 L 20,184 Z" fill="#9E2A2B"/>
      ${renderWaterline(12, 288, 185)}
    `;
  }

  /* ========================================================================
     2. 3/4 ELEVATED VERTICAL & NON-LINEAR ROTATION RENDERERS (OPTION A)
        Ensures NO ship ever looks nose-diving or upside-down on the 20x20 grid!
     ======================================================================== */

  function getVerticalCarrierMarkup(style, uid) {
    // 200 x 500 — Elevated 3/4 bow-to-stern Carrier / Grand Flagship (never nose-diving!)
    const gid = `vcar-${uid}`;
    if (style === 'classic') {
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#331A0A"/>
            <stop offset="45%" stop-color="#6B3D1E"/>
            <stop offset="100%" stop-color="#8A522B"/>
          </linearGradient>
        </defs>
        <!-- Foam wake & elevated 3/4 side-wall wooden hull heading North -->
        <path d="M 100,8 C 148,26 180,68 184,126 L 184,436 L 170,488 L 30,488 L 16,436 L 16,126 C 20,68 52,26 100,8 Z"
              fill="url(#${gid})" stroke="#1E0F05" stroke-width="4"/>
        <!-- Planked upper deck offset slightly left to reveal 3/4 starboard side freeboard -->
        <path d="M 96,24 C 134,40 162,76 166,126 L 166,426 L 154,474 L 38,474 L 26,426 L 26,126 C 30,76 58,40 96,24 Z"
              fill="#C0905A" stroke="#7A4E28" stroke-width="2"/>
        <!-- Gilded aft stern castle -->
        <rect x="34" y="422" width="124" height="54" rx="5" fill="#5D3518" stroke="#ECC05B" stroke-width="3"/>
        <circle cx="48" cy="472" r="5" fill="#FDE047"/><circle cx="96" cy="476" r="5.5" fill="#FDE047"/><circle cx="144" cy="472" r="5" fill="#FDE047"/>
        <!-- Three upright billowing square sails seen from 3/4 rear elevation -->
        ${[138, 256, 368]
          .map(
            (y, i) => `
          <line x1="22" y1="${y}" x2="178" y2="${y}" stroke="#381E0B" stroke-width="4.5" stroke-linecap="round"/>
          <path d="M 28,${y} Q 100,${y - 48} 172,${y} Q 100,${y - 14} 28,${y} Z"
                fill="#F7F0DF" stroke="#8C7450" stroke-width="2.2"/>
          <circle cx="100" cy="${y}" r="5.5" fill="#59351A" stroke="#2B170A" stroke-width="1.8"/>
          ${i === 1 ? '<path d="M 88,236 L 112,236 M 100,224 L 100,248" stroke="#B91C1C" stroke-width="4.5" stroke-linecap="round"/>' : ''}
        `
          )
          .join('')}
      `;
    }

    // Modern 200 x 500 — 3/4 Elevated Supercarrier heading North (angled flight deck + tall raised starboard island)
    return `
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#4A535D"/>
          <stop offset="55%" stop-color="#76818C"/>
          <stop offset="100%" stop-color="#9CA7B3"/>
        </linearGradient>
      </defs>
      <!-- Hull with visible 3/4 side wall along starboard edge -->
      <path d="M 40,10 L 164,10 L 188,60 L 188,444 L 162,490 L 36,490 L 14,444 L 14,60 Z"
            fill="url(#${gid})" stroke="#262D35" stroke-width="4" stroke-linejoin="round"/>
      <!-- Elevated asphalt flight deck -->
      <path d="M 44,18 L 154,18 L 174,64 L 174,436 L 152,478 L 42,478 L 22,436 L 22,64 Z"
            fill="#5D6772" stroke="#9EA8B3" stroke-width="2"/>
      <!-- Angled landing strip & catapult lines -->
      <line x1="68" y1="30" x2="68" y2="230" stroke="#D8E0E8" stroke-width="3" stroke-dasharray="16 10" opacity="0.72"/>
      <line x1="128" y1="30" x2="128" y2="230" stroke="#D8E0E8" stroke-width="3" stroke-dasharray="16 10" opacity="0.72"/>
      <line x1="146" y1="458" x2="46" y2="142" stroke="#F4D03F" stroke-width="3.2" stroke-dasharray="18 14" opacity="0.88"/>
      <!-- Tall 3/4 raised starboard island casting shadow onto deck -->
      <rect x="132" y="198" width="44" height="106" rx="6" fill="rgba(12, 18, 26, 0.35)"/>
      <rect x="142" y="186" width="38" height="104" rx="6" fill="#46505A" stroke="#1E242B" stroke-width="2.6"/>
      <rect x="148" y="206" width="22" height="34" rx="3" fill="#232A32"/>
      <circle cx="161" cy="264" r="8" fill="#A8B3BE" stroke="#1E242B" stroke-width="2"/>
    `;
  }

  function getVerticalLinearMarkup(shipId, length, style, uid) {
    // 100 x (length*100) — Upright 3/4 elevated bow-north warship (never sideways/nose-down!)
    const h = length * 100;
    const gid = `vlin-${shipId}-${uid}`;

    if (style === 'classic') {
      const mastYs =
        length === 5
          ? [135, 250, 365]
          : length === 4
            ? [130, 235, 320]
            : length === 3
              ? [115, 210]
              : [95, 145];
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#351A0A"/>
            <stop offset="48%" stop-color="#6E4122"/>
            <stop offset="100%" stop-color="#8C5832"/>
          </linearGradient>
        </defs>
        <line x1="50" y1="6" x2="50" y2="48" stroke="#3B200E" stroke-width="4.2" stroke-linecap="round"/>
        <path d="M 50,16 C 72,30 85,62 86,102 L 86,${h - 46} L 78,${h - 8} L 22,${h - 8} L 14,${h - 46} L 14,102 C 15,62 28,30 50,16 Z"
              fill="url(#${gid})" stroke="#1E0F05" stroke-width="3.4"/>
        <path d="M 48,28 C 64,40 74,66 75,102 L 75,${h - 48} L 68,${h - 18} L 28,${h - 18} L 22,${h - 48} L 22,102 C 23,66 34,40 48,28 Z"
              fill="#C49460" stroke="#734A26" stroke-width="1.5"/>
        <rect x="24" y="${h - 48}" width="48" height="34" rx="4" fill="#5D3518" stroke="#E8BA54" stroke-width="2"/>
        ${mastYs
          .map(
            (my, idx) => `
          <line x1="12" y1="${my}" x2="88" y2="${my}" stroke="#3B2210" stroke-width="3.6" stroke-linecap="round"/>
          <path d="M 16,${my} Q 50,${my - (length === 2 ? 26 : 36)} 84,${my} Q 50,${my - 10} 16,${my} Z"
                fill="${idx % 2 === 0 ? '#FAF3E3' : '#F2E7CF'}" stroke="#8C7450" stroke-width="1.8"/>
          <circle cx="50" cy="${my}" r="4.2" fill="#59351A" stroke="#2B170A" stroke-width="1.5"/>
        `
          )
          .join('')}
      `;
    }

    // Modern 3/4 Elevated Vertical Warship heading North
    return `
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#48515B"/>
          <stop offset="52%" stop-color="#7C8793"/>
          <stop offset="100%" stop-color="#A6B1BC"/>
        </linearGradient>
      </defs>
      <!-- Sleek warship hull with visible 3/4 starboard wall -->
      <path d="M 50,6 L 74,38 L 86,86 L 86,${h - 42} L 74,${h - 8} L 26,${h - 8} L 14,${h - 42} L 14,86 L 26,38 Z"
            fill="url(#${gid})" stroke="#272E36" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="M 48,18 L 66,44 L 74,88 L 74,${h - 44} L 66,${h - 18} L 30,${h - 18} L 22,${h - 44} L 22,88 L 30,44 Z"
            fill="#88939E" stroke="#535D67" stroke-width="1.5"/>
      <!-- Elevated 3/4 bridge superstructure + shadow -->
      <rect x="26" y="${Math.round(h * 0.34)}" width="46" height="${Math.round(h * 0.28)}" rx="7" fill="rgba(12, 18, 26, 0.32)"/>
      <rect x="30" y="${Math.round(h * 0.32)}" width="42" height="${Math.round(h * 0.26)}" rx="6" fill="#545F6A" stroke="#242B32" stroke-width="2.2"/>
      <rect x="37" y="${Math.round(h * 0.37)}" width="26" height="${Math.round(h * 0.14)}" rx="3" fill="#353E47"/>
      <!-- Forward bow turret pointing North -->
      <circle cx="50" cy="${Math.round(h * 0.18)}" r="11" fill="#46505A" stroke="#20262D" stroke-width="2"/>
      <line x1="47" y1="${Math.round(h * 0.18)}" x2="47" y2="${Math.round(h * 0.18) - 24}" stroke="#1E242B" stroke-width="3.2" stroke-linecap="round"/>
      <line x1="53" y1="${Math.round(h * 0.18)}" x2="53" y2="${Math.round(h * 0.18) - 24}" stroke="#1E242B" stroke-width="3.2" stroke-linecap="round"/>
      ${
        length >= 4
          ? `<circle cx="50" cy="${Math.round(h * 0.8)}" r="11" fill="#46505A" stroke="#20262D" stroke-width="2"/>
             <line x1="50" y1="${Math.round(h * 0.8)}" x2="50" y2="${Math.round(h * 0.8) + 22}" stroke="#1E242B" stroke-width="3.4" stroke-linecap="round"/>`
          : ''
      }
    `;
  }

  function getBoardSubmarineTMarkup(rot, style, uid) {
    // 300 x 300 — Option A rotation-aware T-5 Submarine / Nautilus!
    // In '180' (inverted-T: base row 2, tower rows 0..1), render a dramatic UPRIGHT side-profile
    // submarine with its tall conning tower / periscope mast rising cleanly through (1,1)-(0,1)!
    // In '0', '90', '270', render sleek 3/4 elevated pressure hull + diving hydrofoil wings!
    const gid = `bsub-${uid}`;

    if (rot === '180') {
      // Offsets: (0,1), (1,1), (2,0), (2,1), (2,2) — LITERALLY a side-view submarine with tall tower!
      if (style === 'classic') {
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#D89656"/>
              <stop offset="52%" stop-color="#9A5B2A"/>
              <stop offset="100%" stop-color="#4F2B12"/>
            </linearGradient>
          </defs>
          <!-- Tall brass snorkel, periscope & observation spire occupying (0,1) & (1,1) (NO sail!) -->
          <line x1="150" y1="14" x2="150" y2="108" stroke="#C99642" stroke-width="9" stroke-linecap="round"/>
          <path d="M 134,26 L 176,26 L 176,42 L 134,42 Z" fill="#B88232" stroke="#361E0B" stroke-width="2.6"/>
          <circle cx="164" cy="34" r="6" fill="#6EC8E8" stroke="#261307" stroke-width="1.8"/>
          <path d="M 116,226 L 122,112 C 126,96 174,96 178,112 L 184,226 Z"
                fill="url(#${gid})" stroke="#261307" stroke-width="3.8"/>
          <circle cx="150" cy="146" r="18" fill="#6EC8E8" stroke="#2D1B0A" stroke-width="3"/>
          <circle cx="145" cy="140" r="5" fill="#E0F7FF"/>
          <!-- Main horizontal copper Nautilus hull across row 2 (2,0)-(2,2) -->
          <line x1="12" y1="230" x2="12" y2="274" stroke="#C99642" stroke-width="5.5" stroke-linecap="round"/>
          <path d="M 262,242 L 296,252 L 262,262 Z" fill="#C99642" stroke="#361E0B" stroke-width="2.4"/>
          <path d="M 18,252 C 22,226 62,218 110,218 L 222,218 C 258,218 282,232 286,252 C 282,272 258,284 222,284 L 110,284 C 62,284 22,276 18,252 Z"
                fill="url(#${gid})" stroke="#261307" stroke-width="4"/>
          <rect x="64" y="244" width="46" height="10" rx="4" fill="#4E8A7E" stroke="#274740" stroke-width="1.5"/>
          <rect x="190" y="244" width="46" height="10" rx="4" fill="#4E8A7E" stroke="#274740" stroke-width="1.5"/>
          ${renderWaterline(14, 288, 286)}
        `;
      }
      // Modern upright side-profile Ballistic Sub with tall conning sail + periscope/radar mast!
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#768390"/>
            <stop offset="50%" stop-color="#4A5561"/>
            <stop offset="100%" stop-color="#222931"/>
          </linearGradient>
        </defs>
        <!-- Tall periscope, comms mast & radar array in (0,1) -->
        <line x1="142" y1="14" x2="142" y2="112" stroke="#9AA6B2" stroke-width="5.5" stroke-linecap="round"/>
        <line x1="142" y1="18" x2="162" y2="18" stroke="#CBD5E1" stroke-width="4.5" stroke-linecap="round"/>
        <line x1="162" y1="30" x2="162" y2="112" stroke="#64717E" stroke-width="4"/>
        <rect x="122" y="54" width="56" height="12" rx="3" fill="#54606D" stroke="#1E242B" stroke-width="2"/>
        <!-- Tall armored conning sail in (1,1) -->
        <path d="M 114,226 L 124,108 L 176,108 L 186,226 Z"
              fill="#3F4954" stroke="#181E25" stroke-width="3.8" stroke-linejoin="round"/>
        <rect x="110" y="148" width="80" height="12" rx="4" fill="#6F7D8A" stroke="#1D242B" stroke-width="2"/>
        <!-- Main ballistic pressure hull across (2,0)-(2,2) -->
        <polygon points="18,252 32,212 52,212 44,252" fill="#3E4852" stroke="#181E25" stroke-width="2.6"/>
        <path d="M 14,252 C 22,226 68,218 122,218 L 238,218 C 274,218 292,232 294,252 C 292,272 272,284 238,284 L 122,284 C 68,284 22,276 14,252 Z"
              fill="url(#${gid})" stroke="#171D24" stroke-width="4"/>
        ${renderWaterline(14, 288, 286)}
      `;
    }

    // Rotations '0', '90', '270': 3/4 elevated submarine hull + wide diving hydrofoil wings
    const baseT =
      style === 'classic'
        ? `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#532E14"/>
              <stop offset="50%" stop-color="#B8733B"/>
              <stop offset="100%" stop-color="#DE9E60"/>
            </linearGradient>
          </defs>
          <path d="M 10,50 C 16,22 48,14 98,16 L 202,16 C 252,14 284,22 290,50 C 284,78 252,86 202,84 L 98,84 C 48,86 16,78 10,50 Z"
                fill="url(#${gid})" stroke="#261307" stroke-width="4"/>
          <path d="M 150,8 C 172,14 184,38 184,78 L 184,234 C 182,268 168,288 150,290 C 132,288 118,268 116,234 L 116,78 C 116,38 128,14 150,8 Z"
                fill="url(#${gid})" stroke="#261307" stroke-width="4"/>
          <ellipse cx="150" cy="144" rx="22" ry="32" fill="#B88232" stroke="#361E0B" stroke-width="2.8"/>
          <circle cx="150" cy="136" r="10" fill="#6EC8E8" stroke="#2D1B0A" stroke-width="2"/>
          <rect x="34" y="38" width="38" height="10" rx="3" fill="#4E8A7E" stroke="#274740" stroke-width="1.4"/>
          <rect x="228" y="38" width="38" height="10" rx="3" fill="#4E8A7E" stroke="#274740" stroke-width="1.4"/>
        `
        : `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#363F48"/>
              <stop offset="50%" stop-color="#6A7682"/>
              <stop offset="100%" stop-color="#96A2AE"/>
            </linearGradient>
          </defs>
          <path d="M 8,54 L 30,20 L 270,20 L 292,54 L 274,82 L 26,82 Z"
                fill="url(#${gid})" stroke="#252C34" stroke-width="4" stroke-linejoin="round"/>
          <path d="M 150,8 C 172,12 184,36 184,76 L 184,236 C 182,270 168,290 150,292 C 132,290 118,270 116,236 L 116,76 C 116,36 128,12 150,8 Z"
                fill="url(#${gid})" stroke="#252C34" stroke-width="4"/>
          <rect x="132" y="114" width="36" height="66" rx="14" fill="#3F4953" stroke="#1E242B" stroke-width="2.6"/>
          <circle cx="150" cy="134" r="7" fill="#909CA8" stroke="#1E242B" stroke-width="1.6"/>
        `;

    if (rot === '0') return baseT;
    return `<g transform="rotate(${rot}, 150, 150)">${baseT}</g>`;
  }

  function getBoardCorvetteLMarkup(rot, style, uid) {
    // Option A rotation-aware L-4 Corvette / Galleon:
    //  - '0' (offsets (0,0),(1,0),(1,1),(1,2)): Upright true side-profile (stern tower at (0,0)!)
    //  - '180' (offsets (0,0),(0,1),(0,2),(1,2)): Upright 3/4 hull along top + forward assault bay/sponson at (1,2) (NEVER upside-down!)
    //  - '90' / '270': Upright 3/4 vertical hull along 3-cell column + port/starboard outrigger command bay!
    if (rot === '0') {
      return getCorvetteSideProfileMarkup(style, uid);
    }

    const gid = `bcor-${rot}-${uid}`;

    if (rot === '180') {
      // 300 x 200 — offsets: (0,0), (0,1), (0,2), (1,2) -> Mirror-flipped upright side profile? Wait:
      // Row 0 has 3 cells (0,0)-(0,2) and Row 1 has (1,2) -> draw sleek 3/4 elevated hull along row 0
      // with an armored starboard tender/helipad dock extending down into (1,2), 100% right-side-up!
      if (style === 'classic') {
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#8F512A"/>
              <stop offset="55%" stop-color="#623217"/>
              <stop offset="100%" stop-color="#361A0A"/>
            </linearGradient>
          </defs>
          <!-- Moored escort gunboat tender in (1,2) linked to main galleon bow -->
          <rect x="234" y="76" width="32" height="44" rx="4" fill="#5D3518" stroke="#241308" stroke-width="2.4"/>
          <path d="M 210,136 L 236,118 L 282,118 C 292,126 294,142 294,154 C 294,168 286,184 274,186 L 222,186 L 208,162 Z"
                fill="url(#${gid})" stroke="#221107" stroke-width="3.4"/>
          <path d="M 250,150 L 216,122 L 266,134 Z" fill="#FAF3E3" stroke="#8C7450" stroke-width="1.6"/>
          ${renderWaterline(210, 292, 186)}
          <!-- Upright side-profile Galleon along row 0 (0,0)-(0,2) -->
          ${renderClassicMast(88, 60, 50, 54, uid, 1, true)}
          ${renderClassicMast(190, 60, 48, 52, uid, 2, false)}
          <path d="M 10,50 L 66,58 L 252,58 C 276,59 286,70 290,78 L 268,92 L 24,92 L 12,76 Z"
                fill="url(#${gid})" stroke="#1E0E06" stroke-width="3.4"/>
          <line x1="34" y1="74" x2="266" y2="75" stroke="#F4D587" stroke-width="4.5" stroke-dasharray="10 8"/>
          ${renderWaterline(12, 288, 92)}
        `;
      }
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#A3AEB8"/>
            <stop offset="52%" stop-color="#737F8B"/>
            <stop offset="100%" stop-color="#414B55"/>
          </linearGradient>
        </defs>
        <!-- Starboard helipad / VLS assault pontoon extending cleanly into (1,2) -->
        <path d="M 210,82 L 290,82 L 290,174 L 268,188 L 218,188 L 208,166 Z"
              fill="url(#${gid})" stroke="#262D35" stroke-width="3.4" stroke-linejoin="round"/>
        <rect x="220" y="114" width="58" height="58" rx="6" fill="#505A64" stroke="#9AA5B1" stroke-width="1.8"/>
        <circle cx="249" cy="143" r="19" fill="none" stroke="#F4D03F" stroke-width="2" stroke-dasharray="6 4"/>
        <path d="M 241,134 L 241,152 M 257,134 L 257,152 M 241,143 L 257,143" stroke="#E2E8F0" stroke-width="2.6" stroke-linecap="round"/>
        <!-- Upright stealth corvette hull along row 0 (0,0)-(0,2) -->
        <path d="M 76,60 L 88,28 L 166,28 L 182,60 Z" fill="#5E6A76" stroke="#252C34" stroke-width="2.6"/>
        <rect x="98" y="36" width="52" height="9" rx="2" fill="#18222C"/>
        <path d="M 10,60 L 266,60 L 294,52 L 274,90 L 22,90 L 12,76 Z"
              fill="url(#${gid})" stroke="#222931" stroke-width="3.4" stroke-linejoin="round"/>
        <path d="M 20,83 L 276,83 L 274,90 L 22,90 Z" fill="#9E2A2B"/>
        ${renderWaterline(12, 288, 91)}
      `;
    }

    // '90' (200x300: spine col 0 (0,0)-(2,0), wing at (0,1))
    // '270' (200x300: spine col 1 (0,1)-(2,1), wing at (2,0))
    const spineX = rot === '90' ? 0 : 100;
    const wingX = rot === '90' ? 100 : 0;
    const wingY = rot === '90' ? 0 : 200;

    return `
      <!-- 3/4 Elevated Vertical Corvette/Galleon Spine + Outrigger Bay -->
      <rect x="${Math.min(spineX, wingX) + 50}" y="${wingY + 34}" width="100" height="32" rx="6"
            fill="${style === 'classic' ? '#5D3518' : '#4D5762'}" stroke="${style === 'classic' ? '#241308' : '#252C34'}" stroke-width="3"/>
      <!-- Outrigger Bay / Gunboat at (wingX, wingY) -->
      <g transform="translate(${wingX}, ${wingY})">
        ${
          style === 'classic'
            ? `<path d="M 16,24 L 50,10 L 84,24 L 84,78 L 72,90 L 28,90 L 16,78 Z" fill="#7D4522" stroke="#221107" stroke-width="3.2"/>
               <path d="M 24,52 Q 50,24 76,52 Q 50,42 24,52 Z" fill="#FAF3E3" stroke="#8C7450" stroke-width="1.8"/>`
            : `<rect x="14" y="14" width="72" height="72" rx="10" fill="#64707C" stroke="#262D35" stroke-width="3.2"/>
               <circle cx="50" cy="50" r="22" fill="none" stroke="#F4D03F" stroke-width="2.2" stroke-dasharray="6 4"/>
               <path d="M 41,40 L 41,60 M 59,40 L 59,60 M 41,50 L 59,50" stroke="#E2E8F0" stroke-width="2.8" stroke-linecap="round"/>`
        }
      </g>
      <!-- Upright 3-cell vertical warship spine -->
      <g transform="translate(${spineX}, 0)">
        ${getVerticalLinearMarkup('destroyer', 3, style, `${uid}-sp`)}
      </g>
    `;
  }

  /* ========================================================================
     3. PUBLIC API
     ======================================================================== */

  /**
   * Returns a complete inline SVG for the 20x20 board using Option A:
   *  - H & D1 (+45deg) & D2 (-45deg — upright!) use rich 3/4 side-profile silhouettes
   *  - V uses upright elevated 3/4 vertical hulls
   *  - Non-linear 2x5, T-5, and L-4 adapt real ship towers/sails/sponsons to each rotation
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
    const pips = isMini ? '' : renderCellPips(offsets, isClassic);

    let hullBody = '';

    if (spec.shape === 'rect2x5') {
      hullBody =
        rot === 'V'
          ? getVerticalCarrierMarkup(style, uid)
          : getCarrierSideMarkup(style, uid);
    } else if (spec.shape === 't5') {
      hullBody = getBoardSubmarineTMarkup(rot, style, uid);
    } else if (spec.shape === 'l4') {
      hullBody = getBoardCorvetteLMarkup(rot, style, uid);
    } else {
      const len = spec.cellsCount;
      if (rot === 'H') {
        hullBody = getLinearSideMarkup(shipId, style, uid);
      } else if (rot === 'V') {
        hullBody = getVerticalLinearMarkup(shipId, len, style, uid);
      } else {
        // D1 (\): +45 deg (bow down-right, masts up-right — RIGHT-SIDE-UP!)
        // D2 (/): -45 deg (bow up-right, masts up-left — RIGHT-SIDE-UP!)
        const base = getLinearSideMarkup(shipId, style, uid);
        const mid = len * 50;
        const angle = rot === 'D1' ? 45 : -45;
        const scaleX = len <= 2 ? 1.24 : 1.3;
        const scaleY = 0.9;
        hullBody = `<g transform="translate(${mid}, ${mid}) rotate(${angle}) scale(${scaleX}, ${scaleY}) translate(${-mid}, -50)">${base}</g>`;
      }
    }

    const classes = ['ship-svg'];
    if (isSunk) classes.push('ship-svg--sunk');
    if (isMini) classes.push('ship-svg--mini');

    return `<svg class="${classes.join(' ')}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${hullBody}${pips}</svg>`;
  }

  /**
   * Pure broadside side-profile SVG for the Bottom Firing Fleet Strip,
   * Mobile Top Fleet Bar, Sunk Ship Popup, and Dock previews.
   */
  function getSideProfileSVG(shipId, opts) {
    const spec = Rules.getShipSpec(shipId);
    if (!spec) return '';
    const isSunk = Boolean(opts && opts.sunk);
    const isMini = Boolean(opts && opts.mini);
    const style = opts && opts.style === 'classic' ? 'classic' : 'modern';
    const uid = ++svgCounter;

    let w = 300;
    let h = 100;
    let body = '';

    if (spec.shape === 'rect2x5') {
      w = 500;
      h = 200;
      body = getCarrierSideMarkup(style, uid);
    } else if (spec.shape === 't5') {
      w = 300;
      h = 120;
      body = getSubmarineSideProfileMarkup(style, uid);
    } else if (spec.shape === 'l4') {
      w = 300;
      h = 200;
      body = getCorvetteSideProfileMarkup(style, uid);
    } else {
      w = spec.cellsCount * 100;
      h = 100;
      body = getLinearSideMarkup(shipId, style, uid);
    }

    const classes = ['ship-svg', 'ship-svg--profile'];
    if (isSunk) classes.push('ship-svg--sunk');
    if (isMini) classes.push('ship-svg--mini');

    return `<svg class="${classes.join(' ')}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${body}</svg>`;
  }

  /**
   * Fleet status bar icon:
   *  - Horizontal (Mobile Top Bar): pure side-profile warship!
   *  - Vertical (Desktop Side Rail): upright 3/4 vertical or compact icon!
   */
  function getSidebarSVG(shipId, opts) {
    const spec = Rules.getShipSpec(shipId);
    if (!spec) return '';
    if (opts && opts.horizontal) {
      return getSideProfileSVG(shipId, { ...(opts || {}), mini: true });
    }
    let rot = spec.rotations[0];
    if (spec.rotations.includes('V')) rot = 'V';
    else if (spec.rotations.includes('90')) rot = '90';
    return getShipSVG(shipId, rot, {
      ...(opts || {}),
      mini: true
    });
  }

  const SalvoShipsSVG = {
    getShipSVG,
    getSideProfileSVG,
    getSidebarSVG
  };

  global.Battleship = global.Battleship || {};
  global.Battleship.SalvoShipsSVG = SalvoShipsSVG;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SalvoShipsSVG;
  }
})(typeof window !== 'undefined' ? window : globalThis);
