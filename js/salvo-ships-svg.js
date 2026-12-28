(function (global) {
  'use strict';

  const Rules =
    (global.Battleship && global.Battleship.SalvoRules) ||
    (typeof require !== 'undefined' ? require('./salvo-rules.js') : null);

  let svgCounter = 0;

  /**
   * Returns player-specific anti-fouling hull waterline colors:
   *  - Player 1 (Blue sea): deep cobalt/royal naval blue
   *  - Player 2 (Red sea / CPU): classic crimson naval red
   */
  function getHullStripeColors(playerId) {
    if (playerId === 2) {
      return { base: '#A62126', hi: '#DC353B', dark: '#6E1317', flag: '#C92A2A', flagDark: '#7F1D1D' };
    }
    return { base: '#1B4FA3', hi: '#2F72DB', dark: '#103169', flag: '#1D4ED8', flagDark: '#1E3A8A' };
  }

  /**
   * Subtle cell-center aim pip for board placement clarity without breaking ocean realism.
   */
  function renderCellPips(offsets, isClassic) {
    const stroke = isClassic ? 'rgba(246, 222, 165, 0.42)' : 'rgba(220, 232, 245, 0.36)';
    const fill = isClassic ? 'rgba(42, 22, 8, 0.24)' : 'rgba(20, 28, 36, 0.24)';
    let out = '';
    for (let i = 0; i < offsets.length; i++) {
      const cx = offsets[i].dc * 100 + 50;
      const cy = offsets[i].dr * 100 + 50;
      out += `<circle cx="${cx}" cy="${cy}" r="4.5" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/>`;
    }
    return out;
  }

  /**
   * Realistic ocean waterline: dark hull reflection shadow, white foaming bow wake,
   * and shimmering sea ripples beneath the keel.
   */
  function renderWaterline(x1, x2, y) {
    const mid = (x1 + x2) * 0.5;
    const span = x2 - x1;
    return `
      <!-- Soft hull reflection shadow on ocean surface -->
      <ellipse cx="${mid}" cy="${y + 4.5}" rx="${span * 0.48}" ry="5.2" fill="rgba(5, 22, 44, 0.42)"/>
      <!-- Churning white bow & hull-side seafoam wake -->
      <path d="M ${x1 + 4},${y + 1} Q ${x1 + span * 0.25},${y + 4.2} ${mid},${y + 0.8} T ${x2 - 3},${y}"
            stroke="rgba(235, 249, 255, 0.82)" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <path d="M ${x1 + 14},${y + 4.2} Q ${mid},${y + 6.4} ${x2 - 12},${y + 3.4}"
            stroke="rgba(186, 230, 253, 0.45)" stroke-width="1.5" fill="none" stroke-linecap="round"/>
    `;
  }

  /**
   * Realistic 19th-century square-rigged mast with shroud ratlines, sunlit folded
   * multi-panel canvas sails, reef points, spar yards & team pennant.
   */
  function renderClassicMast(mx, deckY, mastH, sailW, uid, idx, teamColors, hasFlag) {
    const sgid = `cmast-${uid}-${idx}`;
    const topY = deckY - mastH;
    const s1Top = deckY - mastH * 0.48;
    const s1Bot = deckY - mastH * 0.09;
    const s2Top = deckY - mastH * 0.83;
    const s2Bot = deckY - mastH * 0.52;
    const w1 = sailW;
    const w2 = sailW * 0.74;

    return `
      <defs>
        <linearGradient id="${sgid}" x1="0%" y1="0%" x2="100%" y2="25%">
          <stop offset="0%" stop-color="#CBB68E"/>
          <stop offset="32%" stop-color="#FFFDF5"/>
          <stop offset="70%" stop-color="#F1E5C8"/>
          <stop offset="100%" stop-color="#BEA77D"/>
        </linearGradient>
      </defs>
      <!-- Shroud ratline rigging stays -->
      <g stroke="rgba(42, 24, 10, 0.48)" stroke-width="1">
        <line x1="${mx}" y1="${s2Top}" x2="${mx - w1 * 0.34}" y2="${deckY}"/>
        <line x1="${mx}" y1="${s2Top}" x2="${mx + w1 * 0.28}" y2="${deckY}"/>
        <line x1="${mx - w1 * 0.22}" y1="${s1Bot}" x2="${mx + w1 * 0.16}" y2="${s1Bot}"/>
      </g>
      <!-- Turned oak mast spar & crow's nest fighting top -->
      <line x1="${mx}" y1="${deckY + 2}" x2="${mx}" y2="${topY}" stroke="#3A200D" stroke-width="3.8" stroke-linecap="round"/>
      <rect x="${mx - 7}" y="${s1Top - 4}" width="14" height="4" rx="1" fill="#4E2B12" stroke="#221005" stroke-width="1"/>
      <!-- Lower main billowing canvas sail with wind shadow -->
      <path d="M ${mx - w1 * 0.44},${s1Top} L ${mx + w1 * 0.46},${s1Top} Q ${mx + w1 * 0.72},${(s1Top + s1Bot) * 0.5} ${mx + w1 * 0.48},${s1Bot} L ${mx - w1 * 0.36},${s1Bot} Q ${mx - w1 * 0.12},${(s1Top + s1Bot) * 0.5} ${mx - w1 * 0.44},${s1Top} Z"
            fill="url(#${sgid})" stroke="#7E6744" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M ${mx - w1 * 0.26},${(s1Top + s1Bot) * 0.52} Q ${mx + w1 * 0.16},${(s1Top + s1Bot) * 0.58} ${mx + w1 * 0.48},${(s1Top + s1Bot) * 0.52}"
            stroke="rgba(126, 103, 68, 0.45)" stroke-width="1.1" fill="none" stroke-dasharray="3 3"/>
      <!-- Upper topsail -->
      <path d="M ${mx - w2 * 0.44},${s2Top} L ${mx + w2 * 0.46},${s2Top} Q ${mx + w2 * 0.68},${(s2Top + s2Bot) * 0.5} ${mx + w2 * 0.48},${s2Bot} L ${mx - w2 * 0.36},${s2Bot} Q ${mx - w2 * 0.14},${(s2Top + s2Bot) * 0.5} ${mx - w2 * 0.44},${s2Top} Z"
            fill="url(#${sgid})" stroke="#7E6744" stroke-width="1.4" stroke-linejoin="round"/>
      <!-- Oak yardarms -->
      <line x1="${mx - w1 * 0.5}" y1="${s1Top}" x2="${mx + w1 * 0.52}" y2="${s1Top}" stroke="#2F190A" stroke-width="2.6" stroke-linecap="round"/>
      <line x1="${mx - w2 * 0.48}" y1="${s2Top}" x2="${mx + w2 * 0.5}" y2="${s2Top}" stroke="#2F190A" stroke-width="2.1" stroke-linecap="round"/>
      ${
        hasFlag
          ? `<path d="M ${mx},${topY + 2} Q ${mx - 12},${topY - 2} ${mx - 24},${topY + 1} L ${mx - 18},${topY + 5} L ${mx - 24},${topY + 9} Q ${mx - 12},${topY + 7} ${mx},${topY + 8} Z" fill="${teamColors.flag}" stroke="${teamColors.flagDark}" stroke-width="1"/>`
          : ''
      }
    `;
  }

  /**
   * Subtle photorealistic metallic hull porthole strip for modern naval warships.
   */
  function renderPortholes(xStart, xEnd, y, step) {
    let out = '<g fill="#15202B" stroke="rgba(215, 232, 248, 0.45)" stroke-width="0.8">';
    for (let x = xStart; x <= xEnd; x += step) {
      out += `<circle cx="${x}" cy="${y}" r="1.8"/>`;
    }
    out += '</g>';
    return out;
  }

  /* ========================================================================
     1. PHOTOREALISTIC SIDE-PROFILE WARSHIPS (200..500 wide)
        Used in:
         - Bottom Firing Fleet Strip (each surviving boat fires its shots!)
         - Right-Side Desktop Fleet Rail & Mobile Top Fleet Bar
         - Deploy Dock Previews & Sunk Ship Popup
         - Horizontal ('H') & Upright Diagonals ('D1' +45deg, 'D2' -45deg) on board
     ======================================================================== */

  function getCarrierSideMarkup(style, uid, team) {
    // 500 x 200 — 2x5 Photorealistic Flagship / Nuclear Supercarrier
    const gid = `sidecar-${uid}`;
    const sgid = `sidecar-sup-${uid}`;
    const wgid = `sidecar-wl-${uid}`;

    if (style === 'classic') {
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#9A6439"/>
            <stop offset="28%" stop-color="#6E4120"/>
            <stop offset="72%" stop-color="#47260F"/>
            <stop offset="100%" stop-color="#271306"/>
          </linearGradient>
          <linearGradient id="${wgid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${team.hi}"/>
            <stop offset="100%" stop-color="${team.dark}"/>
          </linearGradient>
        </defs>
        <!-- Standing rigging between all 3 masts -->
        <g stroke="rgba(42, 24, 10, 0.48)" stroke-width="1.2">
          <line x1="116" y1="24" x2="236" y2="12"/><line x1="236" y1="12" x2="354" y2="24"/>
          <line x1="354" y1="24" x2="488" y2="92"/><line x1="116" y1="24" x2="24" y2="96"/>
        </g>
        <!-- Three towering square-rigged masts rising cleanly through upper row -->
        ${renderClassicMast(116, 120, 98, 74, uid, 1, team, false)}
        ${renderClassicMast(236, 120, 110, 88, uid, 2, team, true)}
        ${renderClassicMast(354, 120, 98, 74, uid, 3, team, false)}
        <!-- Bowsprit, dolphin striker & billowing forward triangular jibs -->
        <line x1="422" y1="124" x2="494" y2="86" stroke="#3B200E" stroke-width="4.8" stroke-linecap="round"/>
        <path d="M 358,40 Q 444,72 490,90 L 424,116 Z" fill="#FCF6E6" stroke="#8C7450" stroke-width="1.5"/>
        <path d="M 362,64 Q 422,94 458,107 L 414,121 Z" fill="#EDE1C4" stroke="#8C7450" stroke-width="1.3"/>
        <!-- Heavy sculpted 3-deck oak hull with upper deck rail highlight -->
        <path d="M 14,100 L 96,111 L 418,117 C 454,117 475,131 482,148 L 456,184 L 46,184 L 18,154 Z"
              fill="url(#${gid})" stroke="#1B0D04" stroke-width="3.2" stroke-linejoin="round"/>
        <path d="M 96,114 L 424,120" stroke="rgba(255, 232, 194, 0.35)" stroke-width="2"/>
        <!-- Ornate gilded stern gallery with warmly lit cabin windows -->
        <path d="M 10,90 L 96,105 L 96,158 L 22,154 Z" fill="#5D3316" stroke="#ECC05B" stroke-width="2.4"/>
        <rect x="20" y="106" width="60" height="14" rx="2" fill="${team.base}" stroke="#F2CA6B" stroke-width="1.5"/>
        <g fill="#FEF08A" opacity="0.92">
          <rect x="26" y="109" width="8" height="8" rx="1"/><rect x="38" y="109" width="8" height="8" rx="1"/>
          <rect x="50" y="109" width="8" height="8" rx="1"/><rect x="62" y="109" width="8" height="8" rx="1"/>
        </g>
        <circle cx="14" cy="94" r="5" fill="#FDE047" stroke="#8F5E12" stroke-width="1.5"/>
        <!-- Dual broadside gunport decks with subtle brass cannon tips -->
        <line x1="98" y1="137" x2="446" y2="139" stroke="#F4D587" stroke-width="6.5"/>
        <line x1="98" y1="156" x2="438" y2="158" stroke="#F4D587" stroke-width="6.5"/>
        <line x1="102" y1="137" x2="444" y2="139" stroke="#180E07" stroke-width="5.2" stroke-dasharray="8 11"/>
        <line x1="102" y1="156" x2="436" y2="158" stroke="#180E07" stroke-width="5.2" stroke-dasharray="8 11"/>
        <!-- Team-colored lower hull waterline stripe (Blue for P1, Red for P2) -->
        <path d="M 38,172 L 461,172 L 456,184 L 46,184 Z" fill="url(#${wgid})"/>
        ${renderWaterline(14, 488, 185)}
      `;
    }

    // Modern 500 x 200 — Photorealistic Nuclear Supercarrier with PBR-style steel shading & team waterline
    return `
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#BAC5D0"/>
          <stop offset="16%" stop-color="#8C98A5"/>
          <stop offset="65%" stop-color="#5B6673"/>
          <stop offset="100%" stop-color="#353E48"/>
        </linearGradient>
        <linearGradient id="${sgid}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#A8B4C0"/>
          <stop offset="55%" stop-color="#697582"/>
          <stop offset="100%" stop-color="#3D4650"/>
        </linearGradient>
        <linearGradient id="${wgid}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${team.hi}"/>
          <stop offset="100%" stop-color="${team.dark}"/>
        </linearGradient>
      </defs>
      <!-- Phased-array radar mast, satellite radomes & communication antennas (upper row) -->
      <line x1="252" y1="12" x2="252" y2="62" stroke="#333C46" stroke-width="3.2"/>
      <line x1="236" y1="26" x2="268" y2="26" stroke="#4D5763" stroke-width="2.4"/>
      <line x1="240" y1="38" x2="264" y2="38" stroke="#4D5763" stroke-width="2"/>
      <line x1="296" y1="22" x2="296" y2="66" stroke="#333C46" stroke-width="2.8"/>
      <rect x="286" y="28" width="20" height="9" rx="2" fill="#E2E8F0" stroke="#2D343C" stroke-width="1.3"/>
      <circle cx="274" cy="48" r="6" fill="#E2E8F0" stroke="#475569" stroke-width="1.3"/>
      <!-- Sculpted armored control island with dark recessed bridge glazing -->
      <path d="M 222,116 L 230,54 L 316,54 L 330,74 L 330,116 Z"
            fill="url(#${sgid})" stroke="#222931" stroke-width="2.8" stroke-linejoin="round"/>
      <rect x="240" y="61" width="68" height="10" rx="2" fill="#101A24" stroke="#9AA5B1" stroke-width="1.2"/>
      <line x1="244" y1="64" x2="302" y2="64" stroke="rgba(147, 197, 253, 0.45)" stroke-width="1.4"/>
      <rect x="244" y="80" width="52" height="9" rx="1.5" fill="#18222C"/>
      <rect x="232" y="106" width="94" height="5" fill="${team.hi}" opacity="0.9"/>
      <!-- Detailed parked carrier fighter jets on upper deck -->
      <g fill="#4B5663" stroke="#1C2229" stroke-width="1.3">
        <path d="M 88,116 L 114,106 L 148,111 L 158,116 Z"/>
        <path d="M 96,109 L 89,98 L 106,107 Z"/>
        <path d="M 358,116 L 384,106 L 418,111 L 428,116 Z"/>
        <path d="M 366,109 L 359,98 L 376,107 Z"/>
      </g>
      <!-- Overhanging flight deck & flared riveted steel hull -->
      <path d="M 10,116 L 488,116 L 488,127 L 464,132 L 444,184 L 46,184 L 24,134 L 10,127 Z"
            fill="url(#${gid})" stroke="#1E252D" stroke-width="3.2" stroke-linejoin="round"/>
      <!-- Ambient occlusion shadow under overhanging flight deck -->
      <path d="M 24,127 L 464,127 L 460,136 L 28,136 Z" fill="rgba(10, 16, 24, 0.42)"/>
      <!-- Asphalt deck edge + foul line -->
      <rect x="12" y="116" width="474" height="8" fill="#3F4852" stroke="#1E252D" stroke-width="1.4"/>
      <line x1="20" y1="120" x2="478" y2="120" stroke="#F4D03F" stroke-width="1.6" stroke-dasharray="14 12" opacity="0.85"/>
      <!-- Recessed aircraft hangar bay doors & side sponsons -->
      <rect x="114" y="139" width="56" height="23" rx="2" fill="#232B34" stroke="#8592A0" stroke-width="1.3"/>
      <rect x="344" y="139" width="56" height="23" rx="2" fill="#232B34" stroke="#8592A0" stroke-width="1.3"/>
      <rect x="218" y="142" width="84" height="16" rx="2" fill="#46505B" stroke="#252C34" stroke-width="1.3"/>
      ${renderPortholes(56, 102, 146, 11)}
      ${renderPortholes(410, 444, 146, 11)}
      <!-- Team-colored lower hull boot-top waterline (Blue for P1, Red for P2) -->
      <path d="M 42,172 L 448,172 L 444,184 L 46,184 Z" fill="url(#${wgid})"/>
      ${renderWaterline(14, 484, 185)}
    `;
  }

  function getLinearSideMarkup(shipId, style, uid, team) {
    const gid = `sidelin-${shipId}-${uid}`;
    const sgid = `sidelin-sup-${shipId}-${uid}`;
    const wgid = `sidelin-wl-${shipId}-${uid}`;

    if (style === 'classic') {
      switch (shipId) {
        case 'battleship':
          // 500 x 100 — Photorealistic 19th-Century Man-of-War
          return `
            <defs>
              <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#925C33"/>
                <stop offset="45%" stop-color="#5D3518"/>
                <stop offset="100%" stop-color="#291407"/>
              </linearGradient>
              <linearGradient id="${wgid}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="${team.hi}"/>
                <stop offset="100%" stop-color="${team.dark}"/>
              </linearGradient>
            </defs>
            ${renderClassicMast(126, 61, 53, 64, uid, 1, team, false)}
            ${renderClassicMast(248, 61, 57, 74, uid, 2, team, true)}
            ${renderClassicMast(364, 61, 51, 62, uid, 3, team, false)}
            <line x1="432" y1="61" x2="494" y2="37" stroke="#3B200E" stroke-width="3.8" stroke-linecap="round"/>
            <path d="M 368,18 Q 444,35 490,41 L 434,57 Z" fill="#FCF6E6" stroke="#8C7450" stroke-width="1.3"/>
            <path d="M 10,49 L 82,58 L 432,60 C 460,60 476,68 481,78 L 456,92 L 38,92 L 14,76 Z"
                  fill="url(#${gid})" stroke="#1B0D04" stroke-width="2.8" stroke-linejoin="round"/>
            <rect x="14" y="48" width="60" height="25" rx="2" fill="#5D3316" stroke="#E8BA54" stroke-width="1.8"/>
            <rect x="20" y="53" width="46" height="8" rx="1" fill="${team.base}" stroke="#F2CA6B" stroke-width="1"/>
            <line x1="84" y1="72" x2="452" y2="73" stroke="#F4D587" stroke-width="5"/>
            <line x1="88" y1="72" x2="450" y2="73" stroke="#180F08" stroke-width="4" stroke-dasharray="8 9"/>
            <path d="M 34,84 L 460,84 L 456,92 L 38,92 Z" fill="url(#${wgid})"/>
            ${renderWaterline(12, 488, 92)}
          `;

        case 'cruiser':
          // 400 x 100 — Fast Nelson-Chequer Frigate
          return `
            <defs>
              <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#A67042"/>
                <stop offset="48%" stop-color="#6B401E"/>
                <stop offset="100%" stop-color="#331B0A"/>
              </linearGradient>
              <linearGradient id="${wgid}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="${team.hi}"/>
                <stop offset="100%" stop-color="${team.dark}"/>
              </linearGradient>
            </defs>
            ${renderClassicMast(116, 61, 49, 56, uid, 1, team, false)}
            ${renderClassicMast(220, 61, 55, 66, uid, 2, team, true)}
            ${renderClassicMast(308, 61, 47, 52, uid, 3, team, false)}
            <line x1="348" y1="61" x2="396" y2="41" stroke="#3E2310" stroke-width="3.5" stroke-linecap="round"/>
            <path d="M 312,23 Q 364,37 392,43 L 350,57 Z" fill="#FCF6E6" stroke="#8C7450" stroke-width="1.2"/>
            <path d="M 10,55 L 64,61 L 346,61 C 368,61 380,70 385,78 L 364,92 L 32,92 L 14,78 Z"
                  fill="url(#${gid})" stroke="#1E1005" stroke-width="2.8" stroke-linejoin="round"/>
            <line x1="56" y1="73" x2="362" y2="74" stroke="#F8F4EA" stroke-width="4.4"/>
            <line x1="60" y1="73" x2="360" y2="74" stroke="#1E140B" stroke-width="3.6" stroke-dasharray="8 8"/>
            <path d="M 28,84 L 368,84 L 364,92 L 32,92 Z" fill="url(#${wgid})"/>
            ${renderWaterline(10, 390, 92)}
          `;

        case 'destroyer':
          // 300 x 100 — Mahogany Brigantine
          return `
            <defs>
              <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#A45A36"/>
                <stop offset="50%" stop-color="#623017"/>
                <stop offset="100%" stop-color="#311609"/>
              </linearGradient>
              <linearGradient id="${wgid}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="${team.hi}"/>
                <stop offset="100%" stop-color="${team.dark}"/>
              </linearGradient>
            </defs>
            <line x1="112" y1="63" x2="112" y2="11" stroke="#3B200E" stroke-width="3.4"/>
            <path d="M 110,19 L 32,33 L 26,57 L 110,57 Z" fill="#FBF4E4" stroke="#8C7450" stroke-width="1.5"/>
            <line x1="110" y1="19" x2="32" y2="33" stroke="#3B200E" stroke-width="2.4"/>
            ${renderClassicMast(196, 62, 51, 56, uid, 1, team, true)}
            <line x1="246" y1="63" x2="294" y2="43" stroke="#3B200E" stroke-width="3.2" stroke-linecap="round"/>
            <path d="M 200,21 Q 256,37 290,45 L 248,59 Z" fill="#FCF6E6" stroke="#8C7450" stroke-width="1.3"/>
            <path d="M 10,57 L 54,62 L 248,62 C 268,63 278,72 282,80 L 264,92 L 28,92 L 14,78 Z"
                  fill="url(#${gid})" stroke="#1E0E06" stroke-width="2.8" stroke-linejoin="round"/>
            <line x1="40" y1="73" x2="262" y2="73" stroke="#E0A83B" stroke-width="2"/>
            <path d="M 24,84 L 268,84 L 264,92 L 28,92 Z" fill="url(#${wgid})"/>
            ${renderWaterline(10, 288, 92)}
          `;

        case 'patrol':
        default:
          // 200 x 100 — Fast Honey-Teak Schooner
          return `
            <defs>
              <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#D6995B"/>
                <stop offset="50%" stop-color="#9B6330"/>
                <stop offset="100%" stop-color="#573314"/>
              </linearGradient>
              <linearGradient id="${wgid}" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="${team.hi}"/>
                <stop offset="100%" stop-color="${team.dark}"/>
              </linearGradient>
            </defs>
            <line x1="78" y1="63" x2="84" y2="9" stroke="#4D2C14" stroke-width="3"/>
            <line x1="132" y1="63" x2="136" y2="17" stroke="#4D2C14" stroke-width="2.6"/>
            <path d="M 83,11 L 18,57 L 78,57 Z" fill="#FFFDF5" stroke="#8C7450" stroke-width="1.5"/>
            <path d="M 135,19 L 86,57 L 132,57 Z" fill="#F4EAD4" stroke="#8C7450" stroke-width="1.4"/>
            <path d="M 136,23 L 194,51 L 146,59 Z" fill="#FAF3E3" stroke="#8C7450" stroke-width="1.3"/>
            <line x1="158" y1="63" x2="196" y2="49" stroke="#4D2C14" stroke-width="2.8" stroke-linecap="round"/>
            <path d="M 10,59 L 42,63 L 158,63 C 174,64 182,73 186,80 L 172,92 L 24,92 L 14,78 Z"
                  fill="url(#${gid})" stroke="#2C180A" stroke-width="2.6" stroke-linejoin="round"/>
            <path d="M 20,85 L 176,85 L 172,92 L 24,92 Z" fill="url(#${wgid})"/>
            ${renderWaterline(10, 190, 92)}
          `;
      }
    }

    // Modern Photorealistic Steel Fleet Side-Profiles
    switch (shipId) {
      case 'battleship':
        // 500 x 100 — Photorealistic Iowa-Class Heavy Battleship
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#C0CBD6"/>
              <stop offset="22%" stop-color="#8B97A4"/>
              <stop offset="68%" stop-color="#586370"/>
              <stop offset="100%" stop-color="#333C46"/>
            </linearGradient>
            <linearGradient id="${sgid}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#A8B4C0"/>
              <stop offset="60%" stop-color="#626E7A"/>
              <stop offset="100%" stop-color="#3A434D"/>
            </linearGradient>
            <linearGradient id="${wgid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="${team.hi}"/>
              <stop offset="100%" stop-color="${team.dark}"/>
            </linearGradient>
          </defs>
          <!-- Tall fire-control radar mast & lattice yardarms -->
          <line x1="214" y1="6" x2="214" y2="34" stroke="#313A44" stroke-width="2.6"/>
          <line x1="200" y1="15" x2="228" y2="15" stroke="#4D5865" stroke-width="2"/>
          <line x1="204" y1="23" x2="224" y2="23" stroke="#4D5865" stroke-width="1.6"/>
          <!-- Sculpted armored pagoda bridge superstructure -->
          <path d="M 160,60 L 169,30 L 198,30 L 203,18 L 228,18 L 236,36 L 249,36 L 255,60 Z"
                fill="url(#${sgid})" stroke="#222931" stroke-width="2.2" stroke-linejoin="round"/>
          <rect x="206" y="23" width="18" height="5" rx="1" fill="#101A24"/>
          <rect x="174" y="36" width="56" height="6" rx="1" fill="#1A2430"/>
          <!-- Twin raked armored smokestacks with soot caps -->
          <polygon points="256,60 264,25 282,25 276,60" fill="url(#${sgid})" stroke="#222931" stroke-width="2"/>
          <polygon points="264,25 282,25 280,31 262,31" fill="#181E26"/>
          <polygon points="288,60 296,31 312,31 306,60" fill="url(#${sgid})" stroke="#222931" stroke-width="2"/>
          <polygon points="296,31 312,31 310,37 294,37" fill="#181E26"/>
          <!-- Triple 16-inch main battery turrets (Aft, Superfiring B, Bow A) -->
          <g stroke="#1E242B" stroke-width="1.9">
            <rect x="62" y="48" width="38" height="14" rx="3" fill="#525D68"/>
            <line x1="62" y1="53" x2="24" y2="46" stroke-width="3.2" stroke-linecap="round"/>
            <line x1="62" y1="57" x2="28" y2="51" stroke-width="2.4" stroke-linecap="round"/>
            <rect x="334" y="41" width="36" height="16" rx="3" fill="#525D68"/>
            <line x1="370" y1="46" x2="410" y2="38" stroke-width="3.2" stroke-linecap="round"/>
            <rect x="384" y="48" width="38" height="14" rx="3" fill="#525D68"/>
            <line x1="422" y1="53" x2="466" y2="45" stroke-width="3.4" stroke-linecap="round"/>
            <line x1="422" y1="57" x2="460" y2="51" stroke-width="2.4" stroke-linecap="round"/>
          </g>
          <!-- Armored battleship hull with specular deck sheer & portholes -->
          <path d="M 10,60 L 456,60 L 494,53 L 468,91 L 24,91 L 12,76 Z"
                fill="url(#${gid})" stroke="#1E252D" stroke-width="2.8" stroke-linejoin="round"/>
          <line x1="16" y1="62" x2="486" y2="56" stroke="rgba(255, 255, 255, 0.42)" stroke-width="1.5"/>
          ${renderPortholes(52, 434, 71, 24)}
          <!-- Team-colored lower hull waterline (Blue for P1, Red for P2) -->
          <path d="M 22,83 L 472,83 L 468,91 L 24,91 Z" fill="url(#${wgid})"/>
          ${renderWaterline(14, 484, 92)}
        `;

      case 'cruiser':
        // 400 x 100 — Photorealistic Aegis Guided-Missile Cruiser
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#BEC9D4"/>
              <stop offset="22%" stop-color="#8A96A3"/>
              <stop offset="70%" stop-color="#586370"/>
              <stop offset="100%" stop-color="#353E48"/>
            </linearGradient>
            <linearGradient id="${sgid}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#A6B2BE"/>
              <stop offset="60%" stop-color="#626E7A"/>
              <stop offset="100%" stop-color="#3A434D"/>
            </linearGradient>
            <linearGradient id="${wgid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="${team.hi}"/>
              <stop offset="100%" stop-color="${team.dark}"/>
            </linearGradient>
          </defs>
          <line x1="178" y1="9" x2="178" y2="36" stroke="#313A44" stroke-width="2.4"/>
          <line x1="164" y1="18" x2="192" y2="18" stroke="#4D5865" stroke-width="2"/>
          <line x1="234" y1="15" x2="234" y2="40" stroke="#313A44" stroke-width="2.2"/>
          <path d="M 94,62 L 106,43 L 154,43 L 164,25 L 214,25 L 222,37 L 266,37 L 280,62 Z"
                fill="url(#${sgid})" stroke="#222931" stroke-width="2.2" stroke-linejoin="round"/>
          <!-- Phased-array Aegis SPY-1 octagonal radar plate -->
          <rect x="174" y="32" width="28" height="12" rx="2" fill="#B6C2CE" stroke="#283038" stroke-width="1.3"/>
          <rect x="116" y="48" width="32" height="6" rx="1" fill="#18222C"/>
          <!-- Forward rapid-fire 5-inch deck gun & stern VLS -->
          <path d="M 304,62 L 310,48 L 332,48 L 336,62 Z" fill="#525D68" stroke="#20262D" stroke-width="1.8"/>
          <line x1="333" y1="53" x2="364" y2="45" stroke="#20262D" stroke-width="3" stroke-linecap="round"/>
          <rect x="50" y="52" width="26" height="10" rx="2" fill="#4E5863" stroke="#20262D" stroke-width="1.6"/>
          <!-- Sleek cruiser hull -->
          <path d="M 10,62 L 364,62 L 395,54 L 372,91 L 22,91 L 12,77 Z"
                fill="url(#${gid})" stroke="#1E252D" stroke-width="2.8" stroke-linejoin="round"/>
          <line x1="16" y1="64" x2="388" y2="57" stroke="rgba(255, 255, 255, 0.4)" stroke-width="1.4"/>
          ${renderPortholes(42, 342, 72, 24)}
          <path d="M 20,83 L 376,83 L 372,91 L 22,91 Z" fill="url(#${wgid})"/>
          ${renderWaterline(12, 386, 92)}
        `;

      case 'destroyer':
        // 300 x 100 — Photorealistic Arleigh Burke Stealth Destroyer
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#C0CBD6"/>
              <stop offset="22%" stop-color="#8A96A3"/>
              <stop offset="70%" stop-color="#586370"/>
              <stop offset="100%" stop-color="#353E48"/>
            </linearGradient>
            <linearGradient id="${sgid}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#A6B2BE"/>
              <stop offset="60%" stop-color="#606C78"/>
              <stop offset="100%" stop-color="#3A434D"/>
            </linearGradient>
            <linearGradient id="${wgid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="${team.hi}"/>
              <stop offset="100%" stop-color="${team.dark}"/>
            </linearGradient>
          </defs>
          <line x1="154" y1="12" x2="154" y2="38" stroke="#313A44" stroke-width="2.4"/>
          <line x1="143" y1="21" x2="165" y2="21" stroke="#4D5865" stroke-width="1.9"/>
          <path d="M 72,63 L 84,45 L 128,45 L 138,31 L 182,31 L 195,63 Z"
                fill="url(#${sgid})" stroke="#222931" stroke-width="2.2" stroke-linejoin="round"/>
          <rect x="148" y="37" width="24" height="8" rx="1.5" fill="#121C26"/>
          <path d="M 216,63 L 222,50 L 240,50 L 244,63 Z" fill="#525D68" stroke="#20262D" stroke-width="1.8"/>
          <line x1="241" y1="54" x2="268" y2="47" stroke="#20262D" stroke-width="2.8" stroke-linecap="round"/>
          <path d="M 10,63 L 266,63 L 295,55 L 274,91 L 20,91 L 12,77 Z"
                fill="url(#${gid})" stroke="#1E252D" stroke-width="2.8" stroke-linejoin="round"/>
          <line x1="16" y1="65" x2="288" y2="58" stroke="rgba(255, 255, 255, 0.4)" stroke-width="1.4"/>
          ${renderPortholes(40, 244, 73, 22)}
          <path d="M 18,84 L 277,84 L 274,91 L 20,91 Z" fill="url(#${wgid})"/>
          ${renderWaterline(12, 286, 92)}
        `;

      case 'patrol':
      default:
        // 200 x 100 — Fast Photorealistic Stealth Patrol Craft
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#C6D0DA"/>
              <stop offset="28%" stop-color="#8A96A3"/>
              <stop offset="72%" stop-color="#586370"/>
              <stop offset="100%" stop-color="#353E48"/>
            </linearGradient>
            <linearGradient id="${wgid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="${team.hi}"/>
              <stop offset="100%" stop-color="${team.dark}"/>
            </linearGradient>
          </defs>
          <circle cx="94" cy="29" r="6" fill="#E2E8F0" stroke="#2B323A" stroke-width="1.6"/>
          <path d="M 46,66 L 59,39 L 116,39 L 131,66 Z" fill="#5D6976" stroke="#222931" stroke-width="2.2" stroke-linejoin="round"/>
          <rect x="72" y="45" width="40" height="8" rx="2" fill="#101A24" stroke="#9AA5B1" stroke-width="1"/>
          <path d="M 140,65 L 145,53 L 160,53 L 163,65 Z" fill="#4B5662" stroke="#20262D" stroke-width="1.7"/>
          <line x1="160" y1="57" x2="180" y2="52" stroke="#20262D" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M 10,66 L 172,64 L 195,57 L 178,91 L 18,91 L 12,78 Z"
                fill="url(#${gid})" stroke="#1E252D" stroke-width="2.8" stroke-linejoin="round"/>
          <path d="M 16,84 L 181,84 L 178,91 L 18,91 Z" fill="url(#${wgid})"/>
          ${renderWaterline(10, 188, 92)}
        `;
    }
  }

  function getSubmarineSideProfileMarkup(style, uid, team) {
    // 300 x 120 — Sleek, realistically proportioned Submarine / Jules Verne Nautilus
    const gid = `sidesub-${uid}`;
    const wgid = `sidesub-wl-${uid}`;

    if (style === 'classic') {
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#E6A86A"/>
            <stop offset="30%" stop-color="#B66E36"/>
            <stop offset="72%" stop-color="#743E1A"/>
            <stop offset="100%" stop-color="#3C1E0B"/>
          </linearGradient>
        </defs>
        <!-- Slender brass periscope rising cleanly from low riveted cupola (NO sail!) -->
        <line x1="156" y1="12" x2="156" y2="48" stroke="#D9A84E" stroke-width="3.4" stroke-linecap="round"/>
        <line x1="156" y1="12" x2="167" y2="12" stroke="#D9A84E" stroke-width="3.4" stroke-linecap="round"/>
        <circle cx="167" cy="12" r="2.2" fill="#7DD3FC"/>
        <path d="M 134,64 C 136,46 146,42 158,42 C 170,42 180,46 182,64 Z"
              fill="#B88232" stroke="#361E0B" stroke-width="2.4"/>
        <circle cx="162" cy="53" r="6.2" fill="#6EC8E8" stroke="#2D1B0A" stroke-width="1.8"/>
        <circle cx="160" cy="51" r="2" fill="#E0F7FF"/>
        <!-- Stern brass propeller & ram prow -->
        <line x1="14" y1="64" x2="14" y2="96" stroke="#C99642" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M 264,73 L 296,80 L 264,87 Z" fill="#C99642" stroke="#361E0B" stroke-width="2"/>
        <!-- Sleek riveted copper pressure hull -->
        <path d="M 20,80 C 24,62 62,57 114,57 L 222,57 C 258,57 282,68 286,80 C 282,93 258,102 222,102 L 114,102 C 62,102 24,97 20,80 Z"
              fill="url(#${gid})" stroke="#241206" stroke-width="3"/>
        <line x1="62" y1="65" x2="254" y2="65" stroke="rgba(255, 232, 196, 0.45)" stroke-width="2"/>
        <path d="M 48,96 L 262,96 L 254,102 L 56,102 Z" fill="${team.base}" opacity="0.88"/>
        <g stroke="#3B200E" stroke-width="1.8">
          <line x1="88" y1="59" x2="88" y2="100"/><line x1="148" y1="58" x2="148" y2="101"/><line x1="208" y1="58" x2="208" y2="101"/>
        </g>
        ${renderWaterline(14, 290, 103)}
      `;
    }

    // Modern Ballistic Submarine — low sleek conning sail + tall slender periscope!
    return `
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#8A98A6"/>
          <stop offset="22%" stop-color="#586572"/>
          <stop offset="68%" stop-color="#2E3741"/>
          <stop offset="100%" stop-color="#171D24"/>
        </linearGradient>
        <linearGradient id="${wgid}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${team.hi}"/>
          <stop offset="100%" stop-color="${team.dark}"/>
        </linearGradient>
      </defs>
      <!-- Slender periscope & radar mast -->
      <line x1="158" y1="10" x2="158" y2="42" stroke="#CBD5E1" stroke-width="2.6" stroke-linecap="round"/>
      <line x1="158" y1="10" x2="168" y2="10" stroke="#E2E8F0" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="168" cy="10" r="1.8" fill="#7DD3FC"/>
      <line x1="168" y1="20" x2="168" y2="42" stroke="#64748B" stroke-width="2"/>
      <!-- Compact, realistically proportioned hydro-sail -->
      <path d="M 142,64 L 147,38 L 178,38 L 184,64 Z" fill="#3B4550" stroke="#151B22" stroke-width="2.2" stroke-linejoin="round"/>
      <rect x="150" y="48" width="26" height="4.5" rx="1.8" fill="#8C9AA8"/>
      <!-- Stern vertical stabilizer fin -->
      <polygon points="22,80 34,47 48,47 42,80" fill="#38424C" stroke="#151B22" stroke-width="2"/>
      <!-- Long hydrodynamic teardrop pressure hull -->
      <path d="M 12,80 C 20,63 64,58 122,58 L 238,58 C 274,58 292,68 294,80 C 292,93 272,102 238,102 L 122,102 C 64,102 20,96 12,80 Z"
            fill="url(#${gid})" stroke="#13181E" stroke-width="3"/>
      <line x1="58" y1="67" x2="266" y2="67" stroke="rgba(226, 238, 250, 0.42)" stroke-width="2"/>
      <path d="M 48,96 L 266,96 L 258,102 L 56,102 Z" fill="url(#${wgid})" opacity="0.88"/>
      ${renderWaterline(14, 290, 103)}
    `;
  }

  function getCorvetteSideProfileMarkup(style, uid, team) {
    // 300 x 200 — Photorealistic L-4 Galleon / Stealth Assault Corvette
    const gid = `sidecor-${uid}`;
    const sgid = `sidecor-sup-${uid}`;
    const wgid = `sidecor-wl-${uid}`;

    if (style === 'classic') {
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#A66238"/>
            <stop offset="48%" stop-color="#683619"/>
            <stop offset="100%" stop-color="#311608"/>
          </linearGradient>
          <linearGradient id="${wgid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${team.hi}"/>
            <stop offset="100%" stop-color="${team.dark}"/>
          </linearGradient>
        </defs>
        ${renderClassicMast(52, 84, 74, 62, uid, 1, team, true)}
        <path d="M 10,62 L 92,80 L 96,136 L 16,136 Z"
              fill="url(#${gid})" stroke="#1E0E05" stroke-width="3.2" stroke-linejoin="round"/>
        <rect x="18" y="75" width="62" height="15" rx="2" fill="${team.base}" stroke="#F0C764" stroke-width="1.8"/>
        <circle cx="15" cy="66" r="4.8" fill="#FDE047" stroke="#8F5E12" stroke-width="1.4"/>
        ${renderClassicMast(186, 132, 62, 60, uid, 2, team, false)}
        <line x1="242" y1="136" x2="294" y2="110" stroke="#3B200E" stroke-width="3.8" stroke-linecap="round"/>
        <path d="M 192,82 Q 252,104 288,114 L 244,130 Z" fill="#FCF6E6" stroke="#8C7450" stroke-width="1.4"/>
        <path d="M 12,126 L 244,130 C 272,130 284,144 288,158 L 266,184 L 26,184 L 12,158 Z"
              fill="url(#${gid})" stroke="#1E0E06" stroke-width="3.2" stroke-linejoin="round"/>
        <line x1="36" y1="154" x2="262" y2="155" stroke="#F4D587" stroke-width="5"/>
        <line x1="40" y1="154" x2="260" y2="155" stroke="#1C1007" stroke-width="4.2" stroke-dasharray="9 9"/>
        <path d="M 24,173 L 270,173 L 266,184 L 26,184 Z" fill="url(#${wgid})"/>
        ${renderWaterline(12, 288, 185)}
      `;
    }

    return `
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#BEC9D4"/>
          <stop offset="22%" stop-color="#8793A0"/>
          <stop offset="68%" stop-color="#55606C"/>
          <stop offset="100%" stop-color="#333C46"/>
        </linearGradient>
        <linearGradient id="${sgid}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#A6B2BE"/>
          <stop offset="58%" stop-color="#606C78"/>
          <stop offset="100%" stop-color="#3A434D"/>
        </linearGradient>
        <linearGradient id="${wgid}" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${team.hi}"/>
          <stop offset="100%" stop-color="${team.dark}"/>
        </linearGradient>
      </defs>
      <line x1="50" y1="10" x2="50" y2="38" stroke="#313A44" stroke-width="3"/>
      <line x1="34" y1="22" x2="66" y2="22" stroke="#4D5865" stroke-width="2.4"/>
      <circle cx="50" cy="14" r="5" fill="#E2E8F0" stroke="#283038" stroke-width="1.5"/>
      <path d="M 14,132 L 22,36 L 78,36 L 94,76 L 96,132 Z"
            fill="url(#${sgid})" stroke="#222931" stroke-width="3" stroke-linejoin="round"/>
      <rect x="30" y="48" width="44" height="10" rx="2" fill="#101A24" stroke="#9AA5B1" stroke-width="1.2"/>
      <rect x="26" y="76" width="50" height="36" rx="3" fill="#232B34" stroke="#8592A0" stroke-width="1.4"/>
      <g stroke="#20262D" stroke-width="2">
        <line x1="126" y1="130" x2="156" y2="104" stroke="#515C68" stroke-width="8" stroke-linecap="round"/>
        <line x1="146" y1="130" x2="176" y2="104" stroke="#6C7885" stroke-width="8" stroke-linecap="round"/>
      </g>
      <path d="M 206,132 L 214,114 L 242,114 L 248,132 Z" fill="#525D68" stroke="#20262D" stroke-width="2"/>
      <line x1="244" y1="121" x2="278" y2="112" stroke="#20262D" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M 10,130 L 266,130 L 296,120 L 274,184 L 20,184 L 10,160 Z"
            fill="url(#${gid})" stroke="#1E252D" stroke-width="3.2" stroke-linejoin="round"/>
      <line x1="16" y1="132" x2="288" y2="124" stroke="rgba(255, 255, 255, 0.4)" stroke-width="1.5"/>
      <path d="M 18,173 L 278,173 L 274,184 L 20,184 Z" fill="url(#${wgid})"/>
      ${renderWaterline(12, 288, 185)}
    `;
  }

  /* ========================================================================
     2. 3/4 ELEVATED VERTICAL & NON-LINEAR ROTATION RENDERERS (OPTION A)
     ======================================================================== */

  function getVerticalCarrierMarkup(style, uid, team) {
    const gid = `vcar-${uid}`;
    if (style === 'classic') {
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#2D1608"/>
            <stop offset="45%" stop-color="#6B3D1E"/>
            <stop offset="100%" stop-color="#9A6238"/>
          </linearGradient>
        </defs>
        <path d="M 100,8 C 148,26 180,68 184,126 L 184,436 L 170,488 L 30,488 L 16,436 L 16,126 C 20,68 52,26 100,8 Z"
              fill="url(#${gid})" stroke="#1B0D04" stroke-width="3.8"/>
        <path d="M 172,110 L 183,128 L 183,436 L 170,486 L 162,474 L 172,430 Z" fill="${team.base}" opacity="0.85"/>
        <path d="M 96,24 C 134,40 162,76 166,126 L 166,426 L 154,474 L 38,474 L 26,426 L 26,126 C 30,76 58,40 96,24 Z"
              fill="#C49460" stroke="#7A4E28" stroke-width="2"/>
        <rect x="34" y="422" width="124" height="54" rx="5" fill="#5D3518" stroke="#ECC05B" stroke-width="2.8"/>
        <rect x="42" y="432" width="108" height="14" rx="2" fill="${team.base}" stroke="#F2CA6B" stroke-width="1.2"/>
        ${[138, 256, 368]
          .map(
            (y) => `
          <line x1="22" y1="${y}" x2="178" y2="${y}" stroke="#381E0B" stroke-width="4.5" stroke-linecap="round"/>
          <path d="M 28,${y} Q 100,${y - 48} 172,${y} Q 100,${y - 14} 28,${y} Z"
                fill="#FAF3E3" stroke="#8C7450" stroke-width="2"/>
          <circle cx="100" cy="${y}" r="5.5" fill="#59351A" stroke="#2B170A" stroke-width="1.8"/>
        `
          )
          .join('')}
      `;
    }

    return `
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#3E4752"/>
          <stop offset="52%" stop-color="#76818C"/>
          <stop offset="100%" stop-color="#B0BBC6"/>
        </linearGradient>
      </defs>
      <path d="M 40,10 L 164,10 L 188,60 L 188,444 L 162,490 L 36,490 L 14,444 L 14,60 Z"
            fill="url(#${gid})" stroke="#222931" stroke-width="3.8" stroke-linejoin="round"/>
      <path d="M 176,62 L 187,64 L 187,444 L 162,489 L 154,478 L 176,436 Z" fill="${team.base}" opacity="0.82"/>
      <path d="M 44,18 L 154,18 L 174,64 L 174,436 L 152,478 L 42,478 L 22,436 L 22,64 Z"
            fill="#57616C" stroke="#9EA8B3" stroke-width="1.8"/>
      <line x1="68" y1="30" x2="68" y2="230" stroke="#D8E0E8" stroke-width="2.8" stroke-dasharray="16 10" opacity="0.72"/>
      <line x1="128" y1="30" x2="128" y2="230" stroke="#D8E0E8" stroke-width="2.8" stroke-dasharray="16 10" opacity="0.72"/>
      <line x1="146" y1="458" x2="46" y2="142" stroke="#F4D03F" stroke-width="3" stroke-dasharray="18 14" opacity="0.88"/>
      <rect x="132" y="198" width="44" height="106" rx="6" fill="rgba(10, 16, 24, 0.38)"/>
      <rect x="142" y="186" width="38" height="104" rx="6" fill="#46505A" stroke="#1E242B" stroke-width="2.4"/>
      <rect x="148" y="206" width="22" height="34" rx="3" fill="#18222C"/>
      <circle cx="161" cy="264" r="8" fill="#B6C2CE" stroke="#1E242B" stroke-width="1.8"/>
    `;
  }

  function getVerticalLinearMarkup(shipId, length, style, uid, team) {
    const h = length * 100;
    const gid = `vlin-${shipId}-${uid}`;

    if (style === 'classic') {
      const mastYs =
        length === 5 ? [135, 250, 365] : length === 4 ? [130, 235, 320] : length === 3 ? [115, 210] : [95, 145];
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#351A0A"/>
            <stop offset="48%" stop-color="#6E4122"/>
            <stop offset="100%" stop-color="#9A6238"/>
          </linearGradient>
        </defs>
        <line x1="50" y1="6" x2="50" y2="48" stroke="#3B200E" stroke-width="4" stroke-linecap="round"/>
        <path d="M 50,16 C 72,30 85,62 86,102 L 86,${h - 46} L 78,${h - 8} L 22,${h - 8} L 14,${h - 46} L 14,102 C 15,62 28,30 50,16 Z"
              fill="url(#${gid})" stroke="#1E0F05" stroke-width="3.2"/>
        <path d="M 76,94 L 85,102 L 85,${h - 46} L 77,${h - 9} L 70,${h - 18} L 76,${h - 48} Z" fill="${team.base}" opacity="0.82"/>
        <path d="M 48,28 C 64,40 74,66 75,102 L 75,${h - 48} L 68,${h - 18} L 28,${h - 18} L 22,${h - 48} L 22,102 C 23,66 34,40 48,28 Z"
              fill="#C89864" stroke="#734A26" stroke-width="1.5"/>
        <rect x="24" y="${h - 48}" width="48" height="34" rx="4" fill="#5D3518" stroke="#E8BA54" stroke-width="2"/>
        ${mastYs
          .map(
            (my, idx) => `
          <line x1="12" y1="${my}" x2="88" y2="${my}" stroke="#3B2210" stroke-width="3.5" stroke-linecap="round"/>
          <path d="M 16,${my} Q 50,${my - (length === 2 ? 26 : 36)} 84,${my} Q 50,${my - 10} 16,${my} Z"
                fill="${idx % 2 === 0 ? '#FCF6E6' : '#F2E7CF'}" stroke="#8C7450" stroke-width="1.7"/>
          <circle cx="50" cy="${my}" r="4.2" fill="#59351A" stroke="#2B170A" stroke-width="1.4"/>
        `
          )
          .join('')}
      `;
    }

    return `
      <defs>
        <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#3E4752"/>
          <stop offset="50%" stop-color="#7D8894"/>
          <stop offset="100%" stop-color="#B6C1CC"/>
        </linearGradient>
      </defs>
      <path d="M 50,6 L 74,38 L 86,86 L 86,${h - 42} L 74,${h - 8} L 26,${h - 8} L 14,${h - 42} L 14,86 L 26,38 Z"
            fill="url(#${gid})" stroke="#222931" stroke-width="3.2" stroke-linejoin="round"/>
      <path d="M 76,84 L 85,86 L 85,${h - 42} L 74,${h - 9} L 68,${h - 18} L 76,${h - 44} Z" fill="${team.base}" opacity="0.82"/>
      <path d="M 48,18 L 66,44 L 74,88 L 74,${h - 44} L 66,${h - 18} L 30,${h - 18} L 22,${h - 44} L 22,88 L 30,44 Z"
            fill="#88939E" stroke="#535D67" stroke-width="1.5"/>
      <rect x="26" y="${Math.round(h * 0.34)}" width="46" height="${Math.round(h * 0.28)}" rx="7" fill="rgba(10, 16, 24, 0.34)"/>
      <rect x="30" y="${Math.round(h * 0.32)}" width="42" height="${Math.round(h * 0.26)}" rx="6" fill="#545F6A" stroke="#222931" stroke-width="2"/>
      <rect x="37" y="${Math.round(h * 0.37)}" width="26" height="${Math.round(h * 0.14)}" rx="3" fill="#1A2430"/>
      <circle cx="50" cy="${Math.round(h * 0.18)}" r="10.5" fill="#46505A" stroke="#1E242B" stroke-width="1.9"/>
      <line x1="47" y1="${Math.round(h * 0.18)}" x2="47" y2="${Math.round(h * 0.18) - 23}" stroke="#1E242B" stroke-width="3" stroke-linecap="round"/>
      <line x1="53" y1="${Math.round(h * 0.18)}" x2="53" y2="${Math.round(h * 0.18) - 23}" stroke="#1E242B" stroke-width="3" stroke-linecap="round"/>
      ${
        length >= 4
          ? `<circle cx="50" cy="${Math.round(h * 0.8)}" r="10.5" fill="#46505A" stroke="#1E242B" stroke-width="1.9"/>
             <line x1="50" y1="${Math.round(h * 0.8)}" x2="50" y2="${Math.round(h * 0.8) + 21}" stroke="#1E242B" stroke-width="3.2" stroke-linecap="round"/>`
          : ''
      }
    `;
  }

  function getBoardSubmarineTMarkup(rot, style, uid, team) {
    // 300 x 300 — Sleek, realistically proportioned Submarine / Nautilus!
    // In '180' (offsets (0,1), (1,1), (2,0)-(2,2)):
    //   - Sleek hull along row 2
    //   - Compact proportional conning sail in the LOWER half of (1,1)
    //   - ONLY the slender metallic periscope & radar/snorkel mast extrude cleanly into the edge square (0,1)!
    const gid = `bsub-${uid}`;
    const wgid = `bsub-wl-${uid}`;

    if (rot === '180') {
      if (style === 'classic') {
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#E6A86A"/>
              <stop offset="32%" stop-color="#B66E36"/>
              <stop offset="74%" stop-color="#743E1A"/>
              <stop offset="100%" stop-color="#3C1E0B"/>
            </linearGradient>
          </defs>
          <!-- Slender tall brass periscope & snorkel tube extruding cleanly into edge square (0,1) -->
          <line x1="150" y1="24" x2="150" y2="176" stroke="#D9A84E" stroke-width="7.5" stroke-linecap="round"/>
          <line x1="150" y1="24" x2="172" y2="24" stroke="#D9A84E" stroke-width="7.5" stroke-linecap="round"/>
          <circle cx="172" cy="24" r="5" fill="#7DD3FC" stroke="#2D1B0A" stroke-width="1.8"/>
          <line x1="164" y1="88" x2="164" y2="178" stroke="#8C5928" stroke-width="4" stroke-linecap="round"/>
          <!-- Compact, proportional riveted brass cupola at base of (1,1) (NO sail!) -->
          <path d="M 124,226 C 126,184 138,172 152,172 C 166,172 178,184 180,226 Z"
                fill="#B88232" stroke="#2E1808" stroke-width="3.2"/>
          <circle cx="156" cy="198" r="11" fill="#6EC8E8" stroke="#2D1B0A" stroke-width="2.4"/>
          <circle cx="153" cy="195" r="3.4" fill="#E0F7FF"/>
          <!-- Main riveted copper Nautilus pressure hull across (2,0)-(2,2) -->
          <line x1="12" y1="234" x2="12" y2="274" stroke="#C99642" stroke-width="5" stroke-linecap="round"/>
          <path d="M 264,245 L 296,254 L 264,263 Z" fill="#C99642" stroke="#361E0B" stroke-width="2.2"/>
          <path d="M 18,254 C 22,230 62,222 110,222 L 222,222 C 258,222 282,234 286,254 C 282,272 258,284 222,284 L 110,284 C 62,284 22,276 18,254 Z"
                fill="url(#${gid})" stroke="#241206" stroke-width="3.6"/>
          <line x1="60" y1="232" x2="252" y2="232" stroke="rgba(255, 232, 196, 0.45)" stroke-width="2.5"/>
          <path d="M 48,276 L 260,276 L 252,284 L 56,284 Z" fill="${team.base}" opacity="0.88"/>
          ${renderWaterline(14, 288, 286)}
        `;
      }

      // Modern Sleek Ballistic Submarine: compact low conning sail + slender periscope extruding into (0,1)!
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#8A98A6"/>
            <stop offset="22%" stop-color="#586572"/>
            <stop offset="68%" stop-color="#2E3741"/>
            <stop offset="100%" stop-color="#171D24"/>
          </linearGradient>
          <linearGradient id="${wgid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${team.hi}"/>
            <stop offset="100%" stop-color="${team.dark}"/>
          </linearGradient>
        </defs>
        <!-- Slender optical periscope & ESM antenna extruding cleanly into edge square (0,1) -->
        <line x1="148" y1="20" x2="148" y2="168" stroke="#CBD5E1" stroke-width="5.5" stroke-linecap="round"/>
        <line x1="148" y1="20" x2="168" y2="20" stroke="#E2E8F0" stroke-width="6" stroke-linecap="round"/>
        <circle cx="168" cy="20" r="3.8" fill="#7DD3FC" stroke="#1E293B" stroke-width="1.4"/>
        <line x1="162" y1="68" x2="162" y2="168" stroke="#64748B" stroke-width="3.4" stroke-linecap="round"/>
        <rect x="155" y="76" width="14" height="5" rx="1.5" fill="#94A3B8"/>
        <!-- Compact, realistically proportioned hydro-sail at lower half of (1,1) -->
        <path d="M 128,226 L 134,164 L 170,164 L 178,226 Z"
              fill="#3B4550" stroke="#141A21" stroke-width="3.2" stroke-linejoin="round"/>
        <rect x="122" y="186" width="60" height="8" rx="3" fill="#7B8996" stroke="#1C232B" stroke-width="1.6"/>
        <!-- Sleek hydrodynamic pressure hull across (2,0)-(2,2) -->
        <polygon points="18,254 32,216 50,216 42,254" fill="#38424C" stroke="#141A21" stroke-width="2.4"/>
        <path d="M 14,254 C 22,230 66,222 122,222 L 238,222 C 274,222 292,234 294,254 C 292,272 272,284 238,284 L 122,284 C 66,284 22,276 14,254 Z"
              fill="url(#${gid})" stroke="#13181E" stroke-width="3.6"/>
        <line x1="58" y1="232" x2="266" y2="232" stroke="rgba(226, 238, 250, 0.42)" stroke-width="2.4"/>
        <path d="M 48,276 L 266,276 L 258,284 L 56,284 Z" fill="url(#${wgid})" opacity="0.88"/>
        ${renderWaterline(14, 288, 286)}
      `;
    }

    // Rotations '0', '90', '270': sleek 3/4 submarine pressure hull + refined hydrofoil diving planes
    const baseT =
      style === 'classic'
        ? `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#4A260F"/>
              <stop offset="48%" stop-color="#B66E36"/>
              <stop offset="100%" stop-color="#E6A86A"/>
            </linearGradient>
          </defs>
          <path d="M 14,50 C 20,28 52,20 100,22 L 200,22 C 248,20 280,28 286,50 C 280,72 248,80 200,78 L 100,78 C 52,80 20,72 14,50 Z"
                fill="url(#${gid})" stroke="#241206" stroke-width="3.6"/>
          <path d="M 150,10 C 170,16 180,40 180,80 L 180,234 C 178,266 166,286 150,288 C 134,286 122,266 120,234 L 120,80 C 120,40 130,16 150,10 Z"
                fill="url(#${gid})" stroke="#241206" stroke-width="3.6"/>
          <ellipse cx="150" cy="144" rx="18" ry="26" fill="#B88232" stroke="#361E0B" stroke-width="2.4"/>
          <circle cx="150" cy="138" r="8.5" fill="#6EC8E8" stroke="#2D1B0A" stroke-width="1.8"/>
          <rect x="142" y="216" width="16" height="44" rx="6" fill="${team.base}" opacity="0.8"/>
        `
        : `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#222931"/>
              <stop offset="48%" stop-color="#5A6673"/>
              <stop offset="100%" stop-color="#96A4B2"/>
            </linearGradient>
          </defs>
          <path d="M 10,54 L 34,24 L 266,24 L 290,54 L 270,78 L 30,78 Z"
                fill="url(#${gid})" stroke="#171D24" stroke-width="3.6" stroke-linejoin="round"/>
          <path d="M 150,10 C 170,14 180,38 180,78 L 180,236 C 178,268 166,288 150,290 C 134,288 122,268 120,236 L 120,78 C 120,38 130,14 150,10 Z"
                fill="url(#${gid})" stroke="#171D24" stroke-width="3.6"/>
          <rect x="136" y="122" width="28" height="52" rx="12" fill="#36404A" stroke="#141A21" stroke-width="2.4"/>
          <circle cx="150" cy="138" r="5.5" fill="#94A3B8" stroke="#141A21" stroke-width="1.5"/>
          <rect x="142" y="216" width="16" height="46" rx="6" fill="${team.base}" opacity="0.82"/>
        `;

    if (rot === '0') return baseT;
    return `<g transform="rotate(${rot}, 150, 150)">${baseT}</g>`;
  }

  function getBoardCorvetteLMarkup(rot, style, uid, team) {
    if (rot === '0') {
      return getCorvetteSideProfileMarkup(style, uid, team);
    }

    const gid = `bcor-${rot}-${uid}`;
    const wgid = `bcor-wl-${rot}-${uid}`;

    if (rot === '180') {
      if (style === 'classic') {
        return `
          <defs>
            <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#A66238"/>
              <stop offset="52%" stop-color="#683619"/>
              <stop offset="100%" stop-color="#311608"/>
            </linearGradient>
            <linearGradient id="${wgid}" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="${team.hi}"/>
              <stop offset="100%" stop-color="${team.dark}"/>
            </linearGradient>
          </defs>
          <rect x="234" y="76" width="32" height="44" rx="4" fill="#5D3518" stroke="#241308" stroke-width="2.4"/>
          <path d="M 210,136 L 236,118 L 282,118 C 292,126 294,142 294,154 C 294,168 286,184 274,186 L 222,186 L 208,162 Z"
                fill="url(#${gid})" stroke="#221107" stroke-width="3.2"/>
          <path d="M 250,150 L 216,122 L 266,134 Z" fill="#FCF6E6" stroke="#8C7450" stroke-width="1.5"/>
          ${renderWaterline(210, 292, 186)}
          ${renderClassicMast(88, 60, 50, 54, uid, 1, team, true)}
          ${renderClassicMast(190, 60, 48, 52, uid, 2, team, false)}
          <path d="M 10,50 L 66,58 L 252,58 C 276,59 286,70 290,78 L 268,92 L 24,92 L 12,76 Z"
                fill="url(#${gid})" stroke="#1E0E06" stroke-width="3.2"/>
          <path d="M 22,84 L 272,84 L 268,92 L 24,92 Z" fill="url(#${wgid})"/>
          ${renderWaterline(12, 288, 92)}
        `;
      }
      return `
        <defs>
          <linearGradient id="${gid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#BEC9D4"/>
            <stop offset="48%" stop-color="#788491"/>
            <stop offset="100%" stop-color="#353E48"/>
          </linearGradient>
          <linearGradient id="${wgid}" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${team.hi}"/>
            <stop offset="100%" stop-color="${team.dark}"/>
          </linearGradient>
        </defs>
        <path d="M 210,82 L 290,82 L 290,174 L 268,188 L 218,188 L 208,166 Z"
              fill="url(#${gid})" stroke="#222931" stroke-width="3.2" stroke-linejoin="round"/>
        <rect x="220" y="114" width="58" height="58" rx="6" fill="#4E5863" stroke="#9AA5B1" stroke-width="1.6"/>
        <circle cx="249" cy="143" r="19" fill="none" stroke="#F4D03F" stroke-width="2" stroke-dasharray="6 4"/>
        <path d="M 241,134 L 241,152 M 257,134 L 257,152 M 241,143 L 257,143" stroke="#E2E8F0" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M 76,60 L 88,28 L 166,28 L 182,60 Z" fill="#5E6A76" stroke="#222931" stroke-width="2.4"/>
        <rect x="98" y="36" width="52" height="9" rx="2" fill="#101A24"/>
        <path d="M 10,60 L 266,60 L 294,52 L 274,90 L 22,90 L 12,76 Z"
              fill="url(#${gid})" stroke="#1E252D" stroke-width="3.2" stroke-linejoin="round"/>
        <path d="M 20,82 L 276,82 L 274,90 L 22,90 Z" fill="url(#${wgid})"/>
        ${renderWaterline(12, 288, 91)}
      `;
    }

    const spineX = rot === '90' ? 0 : 100;
    const wingX = rot === '90' ? 100 : 0;
    const wingY = rot === '90' ? 0 : 200;

    return `
      <rect x="${Math.min(spineX, wingX) + 50}" y="${wingY + 34}" width="100" height="32" rx="6"
            fill="${style === 'classic' ? '#5D3518' : '#4D5762'}" stroke="${style === 'classic' ? '#241308' : '#222931'}" stroke-width="3"/>
      <g transform="translate(${wingX}, ${wingY})">
        ${
          style === 'classic'
            ? `<path d="M 16,24 L 50,10 L 84,24 L 84,78 L 72,90 L 28,90 L 16,78 Z" fill="#7D4522" stroke="#221107" stroke-width="3"/>
               <path d="M 24,52 Q 50,24 76,52 Q 50,42 24,52 Z" fill="#FCF6E6" stroke="#8C7450" stroke-width="1.7"/>`
            : `<rect x="14" y="14" width="72" height="72" rx="10" fill="#64707C" stroke="#222931" stroke-width="3"/>
               <circle cx="50" cy="50" r="22" fill="none" stroke="#F4D03F" stroke-width="2" stroke-dasharray="6 4"/>
               <path d="M 41,40 L 41,60 M 59,40 L 59,60 M 41,50 L 59,50" stroke="#E2E8F0" stroke-width="2.6" stroke-linecap="round"/>`
        }
      </g>
      <g transform="translate(${spineX}, 0)">
        ${getVerticalLinearMarkup('destroyer', 3, style, `${uid}-sp`, team)}
      </g>
    `;
  }

  /* ========================================================================
     3. PUBLIC API
     ======================================================================== */

  function getShipSVG(shipId, rotation, opts) {
    const spec = Rules.getShipSpec(shipId);
    if (!spec) return '';
    const rot = spec.rotations.includes(rotation) ? rotation : spec.rotations[0];
    const isSunk = Boolean(opts && opts.sunk);
    const isMini = Boolean(opts && opts.mini);
    const style = opts && opts.style === 'classic' ? 'classic' : 'modern';
    const playerId = opts && opts.playerId === 2 ? 2 : 1;
    const team = getHullStripeColors(playerId);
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
          ? getVerticalCarrierMarkup(style, uid, team)
          : getCarrierSideMarkup(style, uid, team);
    } else if (spec.shape === 't5') {
      hullBody = getBoardSubmarineTMarkup(rot, style, uid, team);
    } else if (spec.shape === 'l4') {
      hullBody = getBoardCorvetteLMarkup(rot, style, uid, team);
    } else {
      const len = spec.cellsCount;
      if (rot === 'H') {
        hullBody = getLinearSideMarkup(shipId, style, uid, team);
      } else if (rot === 'V') {
        hullBody = getVerticalLinearMarkup(shipId, len, style, uid, team);
      } else {
        const base = getLinearSideMarkup(shipId, style, uid, team);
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
   * True broadside photorealistic side-profile SVG used everywhere:
   *  - Bottom Firing Fleet Strip
   *  - Right-Side Desktop Fleet Rail & Mobile Top Fleet Bar
   *  - Deploy Dock Previews & Sunk Ship Popup
   */
  function getSideProfileSVG(shipId, opts) {
    const spec = Rules.getShipSpec(shipId);
    if (!spec) return '';
    const isSunk = Boolean(opts && opts.sunk);
    const isMini = Boolean(opts && opts.mini);
    const style = opts && opts.style === 'classic' ? 'classic' : 'modern';
    const playerId = opts && opts.playerId === 2 ? 2 : 1;
    const team = getHullStripeColors(playerId);
    const uid = ++svgCounter;

    let w = 300;
    let h = 100;
    let body = '';

    if (spec.shape === 'rect2x5') {
      w = 500;
      h = 200;
      body = getCarrierSideMarkup(style, uid, team);
    } else if (spec.shape === 't5') {
      w = 300;
      h = 120;
      body = getSubmarineSideProfileMarkup(style, uid, team);
    } else if (spec.shape === 'l4') {
      w = 300;
      h = 200;
      body = getCorvetteSideProfileMarkup(style, uid, team);
    } else {
      w = spec.cellsCount * 100;
      h = 100;
      body = getLinearSideMarkup(shipId, style, uid, team);
    }

    const classes = ['ship-svg', 'ship-svg--profile'];
    if (isSunk) classes.push('ship-svg--sunk');
    if (isMini) classes.push('ship-svg--mini');

    return `<svg class="${classes.join(' ')}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${body}</svg>`;
  }

  /**
   * Fleet status bar icon — now uses the new side-profile photorealistic ship graphics
   * on BOTH the Desktop right-side rail AND the Mobile horizontal top bar!
   */
  function getSidebarSVG(shipId, opts) {
    return getSideProfileSVG(shipId, {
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
