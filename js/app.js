(function (global) {
  'use strict';

  const { Rules, Placement, State, AI, ShipsSVG, Audio, CannonFX, P2PRTC, P2PUI } = global.Battleship;
  const { PHASES } = State;

  const APP_VERSION = '20270102.5';
  const THEME_STORAGE_KEY = 'battleships_theme_v2';
  const ERA_STORAGE_KEY = 'battleships_fleet_style';

  const mobilePortraitMQ =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(orientation: portrait) and (max-width: 900px)')
      : { matches: false, addEventListener: null };

  function isMobilePortrait() {
    return Boolean(mobilePortraitMQ && mobilePortraitMQ.matches);
  }

  const game = State.createGameState();
  const cannonFX = CannonFX.createCannonController(document.getElementById('fx-canvas'));

  const THEMES = [
    { id: 'classic', name: 'Classic Board', swatch: 'linear-gradient(135deg, #1f5aa6 50%, #c62d31 50%)' },
    { id: 'navy', name: 'Deep Navy', swatch: 'linear-gradient(135deg, #1b4d7e 50%, #0a1929 50%)' },
    { id: 'sky', name: 'Light Blue', swatch: 'linear-gradient(135deg, #5ec1f7 50%, #dff1ff 50%)' },
    { id: 'orange', name: 'Orange', swatch: 'linear-gradient(135deg, #fb923c 50%, #3d200d 50%)' },
    { id: 'green', name: 'Green', swatch: 'linear-gradient(135deg, #34d399 50%, #103026 50%)' },
    { id: 'grey', name: 'Grey', swatch: 'linear-gradient(135deg, #94a3b8 50%, #252b32 50%)' },
    { id: 'beige', name: 'Beige', swatch: 'linear-gradient(135deg, #e5d8c1 50%, #b8731c 50%)' },
    { id: 'white', name: 'Sugar White', swatch: 'linear-gradient(135deg, #ffffff 55%, #4fa4e3 55%)' }
  ];

  let activeTheme = 'classic';
  let activeFleetStyle = 'classic'; // 'classic' (19th C. Sail + Cannon) | 'modern' (Steel Fleet + Turret)
  let selectedMode = 'pvp'; // 'pvp' | 'cpu' | 'p2p'
  let selectedP2PRole = 'host'; // 'host' | 'join'
  let selectedDifficulty = 'medium';

  // Serverless 2-Device WebRTC P2P controller & QR pairing modal
  const p2p = P2PRTC ? P2PRTC.createP2PController() : null;
  const p2pModal = P2PUI ? P2PUI.createP2PPairingModal({ edition: 'classic' }) : null;
  let p2pSession = null;
  let activeDraft = null;
  let focusedPlacedShipId = null;
  let hoverCoord = null; // { playerId, row, col }
  let dragShipId = null;
  let touchDrag = null;
  let dockTouchDrag = null; // { playerId, shipId, length, startX, startY, moved, lastValidRow, lastValidCol }
  let suppressRotateClickUntil = 0;
  let aimedTarget = null; // { defenderId, row, col } when confirmToFire is enabled
  let sunkPopupTimer = null;
  let cpuTurnTimer = null;
  let matchGeneration = 0;
  let lastTurnWasBonus = false;

  // Cached DOM references
  const els = {
    turnBanner: document.getElementById('turn-banner'),
    turnBadge: document.getElementById('turn-badge'),
    turnInstruction: document.getElementById('turn-instruction'),
    btnDesktopFire: document.getElementById('btn-desktop-fire'),
    btnTheme: document.getElementById('btn-theme'),
    themeEraIcon: document.getElementById('theme-era-icon'),
    themeLabel: document.getElementById('theme-label'),
    themePopover: document.getElementById('theme-popover'),
    themePopoverList: document.getElementById('theme-popover-list'),
    setupThemeGrid: document.getElementById('setup-theme-grid'),
    mobileThemeGrid: document.getElementById('mobile-theme-grid'),
    btnSound: document.getElementById('btn-sound'),
    soundIcon: document.getElementById('sound-icon'),
    soundLabel: document.getElementById('sound-label'),
    btnRules: document.getElementById('btn-rules'),
    btnNewGame: document.getElementById('btn-new-game'),

    mobileCenterBar: document.getElementById('mobile-center-bar'),
    mobileTurnBadge: document.getElementById('mobile-turn-badge'),
    mobileTurnText: document.getElementById('mobile-turn-text'),
    btnMobileFire: document.getElementById('btn-mobile-fire'),
    btnMobileVictory: document.getElementById('btn-mobile-victory'),
    btnMobileMenu: document.getElementById('btn-mobile-menu'),
    mobileMenuModal: document.getElementById('mobile-menu-modal'),
    btnCloseMobileMenu: document.getElementById('btn-close-mobile-menu'),
    btnMobileSound: document.getElementById('btn-mobile-sound'),
    btnMobileRules: document.getElementById('btn-mobile-rules'),
    btnMobileNewGame: document.getElementById('btn-mobile-new-game'),

    seaPanels: {
      1: document.getElementById('sea-panel-1'),
      2: document.getElementById('sea-panel-2')
    },
    seaTitles: {
      1: document.getElementById('sea-title-1'),
      2: document.getElementById('sea-title-2')
    },
    seaBadges: {
      1: document.getElementById('sea-badge-1'),
      2: document.getElementById('sea-badge-2')
    },
    seaCounters: {
      1: document.getElementById('sea-counter-1'),
      2: document.getElementById('sea-counter-2')
    },
    colHeaders: {
      1: document.getElementById('col-headers-1'),
      2: document.getElementById('col-headers-2')
    },
    rowHeaders: {
      1: document.getElementById('row-headers-1'),
      2: document.getElementById('row-headers-2')
    },
    gridWraps: {
      1: document.getElementById('grid-wrap-1'),
      2: document.getElementById('grid-wrap-2')
    },
    cellsLayers: {
      1: document.getElementById('cells-1'),
      2: document.getElementById('cells-2')
    },
    shipsLayers: {
      1: document.getElementById('ships-1'),
      2: document.getElementById('ships-2')
    },
    ghostLayers: {
      1: document.getElementById('ghost-1'),
      2: document.getElementById('ghost-2')
    },
    pegsLayers: {
      1: document.getElementById('pegs-1'),
      2: document.getElementById('pegs-2')
    },
    fleetStrips: {
      1: document.getElementById('fleet-strip-1'),
      2: document.getElementById('fleet-strip-2')
    },

    dockSlotLeft: document.getElementById('dock-slot-left'),
    dockSlotRight: document.getElementById('dock-slot-right'),
    deployDock: document.getElementById('deploy-dock'),
    dockPlayerTitle: document.getElementById('dock-player-title'),
    dockPlacedCount: document.getElementById('dock-placed-count'),
    btnDeployMenu: document.getElementById('btn-deploy-menu'),
    btnRotate: document.getElementById('btn-rotate'),
    rotateLabel: document.getElementById('rotate-label'),
    btnRandomize: document.getElementById('btn-randomize'),
    btnClear: document.getElementById('btn-clear'),
    shipDockList: document.getElementById('ship-dock-list'),
    dockRuleNote: document.getElementById('dock-rule-note'),
    btnConfirmFleet: document.getElementById('btn-confirm-fleet'),

    tickerLatest: document.getElementById('ticker-latest'),
    tickerMessage: document.getElementById('ticker-message'),
    tickerHistory: document.getElementById('ticker-history'),
    btnShowVictory: document.getElementById('btn-show-victory'),

    sunkPopup: document.getElementById('sunk-popup'),
    sunkPopupTitle: document.getElementById('sunk-popup-title'),
    sunkPopupSub: document.getElementById('sunk-popup-sub'),
    sunkPopupShip: document.getElementById('sunk-popup-ship'),
    btnCloseSunkPopup: document.getElementById('btn-close-sunk-popup'),

    titleOverlay: document.getElementById('title-overlay'),
    appVersion: document.getElementById('app-version'),
    setupForm: document.getElementById('setup-form'),
    btnModePvp: document.getElementById('btn-mode-pvp'),
    btnModeCpu: document.getElementById('btn-mode-cpu'),
    btnModeP2p: document.getElementById('btn-mode-p2p'),
    p2pRoleSection: document.getElementById('p2p-role-section'),
    btnP2pHost: document.getElementById('btn-p2p-host'),
    btnP2pJoin: document.getElementById('btn-p2p-join'),
    cpuDifficultySection: document.getElementById('cpu-difficulty-section'),
    nameInputsRow: document.getElementById('name-inputs-row'),
    labelP1Name: document.getElementById('label-p1-name'),
    fieldP2Name: document.getElementById('field-p2-name'),
    btnStartMatch: document.getElementById('btn-start-match'),
    inputP1Name: document.getElementById('input-p1-name'),
    inputP2Name: document.getElementById('input-p2-name'),
    optBonusTurn: document.getElementById('opt-bonus-turn'),
    optNoTouching: document.getElementById('opt-no-touching'),
    optRandomFirst: document.getElementById('opt-random-first'),
    optConfirmFire: document.getElementById('opt-confirm-fire'),
    detailsGameOptions: document.getElementById('details-game-options'),
    detailsColorPalette: document.getElementById('details-color-palette'),
    summaryGameOptions: document.getElementById('summary-game-options'),
    summaryColorPalette: document.getElementById('summary-color-palette'),
    setupFleetNames: document.getElementById('setup-fleet-names'),
    rulesFleetNames: document.getElementById('rules-fleet-names'),

    privacyCurtain: document.getElementById('privacy-curtain'),
    curtainEyebrow: document.getElementById('curtain-eyebrow'),
    curtainHeading: document.getElementById('curtain-heading'),
    curtainWarning: document.getElementById('curtain-warning'),
    btnCurtainReady: document.getElementById('btn-curtain-ready'),
    btnCurtainMenu: document.getElementById('btn-curtain-menu'),

    rulesModal: document.getElementById('rules-modal'),
    rulesActiveSummary: document.getElementById('rules-active-summary'),
    rulesOptBonusTurn: document.getElementById('rules-opt-bonus-turn'),
    rulesOptConfirmFire: document.getElementById('rules-opt-confirm-fire'),
    btnCloseRules: document.getElementById('btn-close-rules'),
    btnCloseRulesBottom: document.getElementById('btn-close-rules-bottom'),

    victoryModal: document.getElementById('victory-modal'),
    victoryHeading: document.getElementById('victory-heading'),
    victorySub: document.getElementById('victory-sub'),
    victoryStats: document.getElementById('victory-stats'),
    btnInspectBoards: document.getElementById('btn-inspect-boards'),
    btnPlayAgain: document.getElementById('btn-play-again')
  };

  // Pre-build static 10x10 DOM grids and coordinate headers for both seas
  const cellElements = { 1: [], 2: [] };
  const pegSlotElements = { 1: [], 2: [] };

  function buildBoardDOM(playerId) {
    const colHeaderEl = els.colHeaders[playerId];
    const rowHeaderEl = els.rowHeaders[playerId];
    const cellsEl = els.cellsLayers[playerId];
    const pegsEl = els.pegsLayers[playerId];

    // Top-left blank corner + 1..10
    const corner = document.createElement('span');
    colHeaderEl.appendChild(corner);
    Rules.COL_LABELS.forEach((label) => {
      const span = document.createElement('span');
      span.className = 'coord-label';
      span.textContent = label;
      colHeaderEl.appendChild(span);
    });

    // A..J down left side
    Rules.ROW_LABELS.forEach((label) => {
      const span = document.createElement('span');
      span.className = 'coord-label';
      span.textContent = label;
      rowHeaderEl.appendChild(span);
    });

    for (let r = 0; r < Rules.BOARD_SIZE; r++) {
      cellElements[playerId][r] = [];
      pegSlotElements[playerId][r] = [];
      for (let c = 0; c < Rules.BOARD_SIZE; c++) {
        const cell = document.createElement('div');
        cell.className = 'sea-cell cell-open';
        cell.dataset.player = String(playerId);
        cell.dataset.row = String(r);
        cell.dataset.col = String(c);
        cell.title = Rules.coordLabel(r, c);
        cell.setAttribute('role', 'gridcell');
        cell.setAttribute('aria-label', `${Rules.coordLabel(r, c)}`);
        cellsEl.appendChild(cell);
        cellElements[playerId][r][c] = cell;

        const slot = document.createElement('div');
        slot.className = 'peg-slot';
        pegsEl.appendChild(slot);
        pegSlotElements[playerId][r][c] = slot;
      }
    }
  }

  function hideSunkPopup() {
    if (sunkPopupTimer) {
      clearTimeout(sunkPopupTimer);
      sunkPopupTimer = null;
    }
    els.sunkPopup.classList.add('hidden');
    els.sunkPopup.classList.remove('sunk-popup--flipped');
  }

  function showSunkPopup(attackerId, attackerName, defenderName, sunkShip, remainingShips) {
    hideSunkPopup();
    const sName = shipDisplayName(sunkShip.shipId);
    els.sunkPopupTitle.textContent = `${defenderName}'s ${sName} Sunk!`;
    const remainText =
      remainingShips === 0
        ? 'Final enemy ship destroyed!'
        : `${defenderName} has ${remainingShips} ship${remainingShips === 1 ? '' : 's'} left afloat`;
    els.sunkPopupSub.textContent = `${attackerName} sank the ${sName} (${sunkShip.length} squares) • ${remainText}`;
    els.sunkPopupShip.innerHTML = `<div style="width:calc(clamp(24px, 2.2vh, 32px) * ${sunkShip.length});height:100%;">${ShipsSVG.getShipSVG(
      sunkShip.shipId,
      sunkShip.length,
      'H',
      { sunk: true, mini: true, style: activeFleetStyle }
    )}</div>`;
    const flipForP2 =
      isMobilePortrait() && game.state.options.mode === 'pvp' && attackerId === 2;
    els.sunkPopup.classList.toggle('sunk-popup--flipped', flipForP2);
    els.sunkPopup.classList.remove('hidden');
    sunkPopupTimer = setTimeout(() => {
      els.sunkPopup.classList.add('hidden');
      els.sunkPopup.classList.remove('sunk-popup--flipped');
      sunkPopupTimer = null;
    }, 2600);
  }

  function createFlameOverlayMarkup(length, orientation) {
    let cells = '';
    for (let i = 0; i < length; i++) {
      cells += `
        <span class="flame-cell">
          <svg class="flame-svg" viewBox="0 0 40 44" aria-hidden="true">
            <path d="M20,3 C25,12 33,18 33,28 C33,36 27,42 20,42 C13,42 7,36 7,28 C7,20 13,15 15,10 C16,13 17,15 18,15 C18,10 19,6 20,3 Z"
                  fill="#ea580c" opacity="0.92"/>
            <path d="M20,11 C24,18 29,22 29,30 C29,36 25,40 20,40 C15,40 11,36 11,30 C11,24 15,20 17,16 C18,18 19,19 20,11 Z"
                  fill="#f97316"/>
            <path d="M20,20 C23,25 25,28 25,33 C25,37 23,39 20,39 C17,39 15,37 15,33 C15,28 17,25 20,20 Z"
                  fill="#fde047"/>
          </svg>
        </span>
      `;
    }
    return `<div class="ship-flames ship-flames--${orientation === 'V' ? 'V' : 'H'}">${cells}</div>`;
  }

  function cancelCpuTurn() {
    if (cpuTurnTimer) {
      clearTimeout(cpuTurnTimer);
      cpuTurnTimer = null;
    }
  }

  function scheduleCpuTurn() {
    cancelCpuTurn();
    if (!game.isCpuTurn()) return;
    const gen = matchGeneration;
    cpuTurnTimer = setTimeout(() => {
      cpuTurnTimer = null;
      if (gen !== matchGeneration || !game.isCpuTurn()) return;
      const obs = game.getCpuObservation();
      const target = AI.chooseShot(obs, game.state.options.cpuDifficulty);
      if (target && game.canFireAt(1, target.row, target.col)) {
        handleFireShot(1, target.row, target.col);
      }
    }, 480);
  }

  function syncModeUI() {
    const isCpu = selectedMode === 'cpu';
    const isP2p = selectedMode === 'p2p';
    const isSingleName = isCpu || isP2p;
    els.btnModePvp.classList.toggle('mode-btn--active', selectedMode === 'pvp');
    els.btnModePvp.setAttribute('aria-checked', String(selectedMode === 'pvp'));
    els.btnModeCpu.classList.toggle('mode-btn--active', isCpu);
    els.btnModeCpu.setAttribute('aria-checked', String(isCpu));
    if (els.btnModeP2p) {
      els.btnModeP2p.classList.toggle('mode-btn--active', isP2p);
      els.btnModeP2p.setAttribute('aria-checked', String(isP2p));
    }

    els.cpuDifficultySection.classList.toggle('hidden', !isCpu);
    if (els.p2pRoleSection) els.p2pRoleSection.classList.toggle('hidden', !isP2p);
    els.fieldP2Name.classList.toggle('hidden', isSingleName);
    els.nameInputsRow.classList.toggle('name-inputs--single', isSingleName);
    els.labelP1Name.textContent = isP2p
      ? selectedP2PRole === 'host'
        ? 'Your Name (Host / P1)'
        : 'Your Name (Guest / P2)'
      : isCpu
        ? 'Your Commander Name'
        : 'Left Sea Commander';
    els.inputP2Name.required = !isSingleName;

    // Auto-default Guest (red player / P2) to "Player 2" when untouched, and restore "Player 1" for Host/PvP/CPU
    const curName = (els.inputP1Name.value || '').trim();
    if (isP2p && selectedP2PRole === 'join') {
      if (curName === '' || curName === 'Player 1') {
        els.inputP1Name.value = 'Player 2';
      }
    } else if (curName === 'Player 2') {
      els.inputP1Name.value = 'Player 1';
    }

    if (els.btnP2pHost && els.btnP2pJoin) {
      const isHost = selectedP2PRole === 'host';
      els.btnP2pHost.classList.toggle('p2p-role-btn--active', isHost);
      els.btnP2pHost.setAttribute('aria-checked', String(isHost));
      els.btnP2pJoin.classList.toggle('p2p-role-btn--active', !isHost);
      els.btnP2pJoin.setAttribute('aria-checked', String(!isHost));
    }
    if (els.detailsGameOptions) {
      // Guest inherits Host's match rules automatically over P2P
      els.detailsGameOptions.classList.toggle('hidden', isP2p && selectedP2PRole === 'join');
    }

    if (isCpu) {
      els.btnStartMatch.textContent = 'Deploy Your Fleet vs CPU →';
    } else if (isP2p) {
      els.btnStartMatch.textContent =
        selectedP2PRole === 'host'
          ? '📡 Host Match & Show QR →'
          : '📷 Join Match & Scan QR →';
    } else {
      els.btnStartMatch.textContent = 'Start Secret Deployment →';
    }

    document.querySelectorAll('.diff-btn').forEach((btn) => {
      const active = btn.dataset.diff === selectedDifficulty;
      btn.classList.toggle('diff-btn--active', active);
      btn.setAttribute('aria-checked', String(active));
    });
  }

  function updateRulesSummary() {
    const modeRule = game.isCpuMode()
      ? `vs CPU (${game.state.options.cpuDifficulty.toUpperCase()})`
      : game.isP2PMode()
        ? '2 Devices (Wi-Fi P2P)'
        : '2 Players (Same Laptop)';
    const turnRule = game.state.options.bonusTurnOnHit
      ? 'Play again on Hit (House Rule)'
      : '1 shot per turn (Official Hasbro)';
    const adjRule = game.state.options.allowTouching
      ? 'Touching allowed (Official Hasbro)'
      : 'No touching ships (House Rule)';
    const fireRule = game.state.options.confirmToFire ? 'Confirm to fire' : 'Direct tap to fire';
    els.rulesActiveSummary.textContent = `Active: ${modeRule} • ${turnRule} • ${adjRule} • ${fireRule}`;
    els.rulesOptBonusTurn.checked = game.state.options.bonusTurnOnHit;
    els.rulesOptBonusTurn.disabled = game.isP2PMode();
    if (els.rulesOptConfirmFire) {
      els.rulesOptConfirmFire.checked = game.state.options.confirmToFire;
    }
  }

  function syncSoundButton() {
    const muted = Audio.isMuted();
    els.soundIcon.textContent = muted ? '🔇' : '🔊';
    els.soundLabel.textContent = muted ? 'Muted' : 'SFX On';
    if (els.btnMobileSound) {
      els.btnMobileSound.textContent = muted ? '🔇 Muted' : '🔊 SFX On';
    }
  }

  function clearAimedTarget() {
    if (aimedTarget) {
      const prevCell =
        cellElements[aimedTarget.defenderId] &&
        cellElements[aimedTarget.defenderId][aimedTarget.row] &&
        cellElements[aimedTarget.defenderId][aimedTarget.row][aimedTarget.col];
      if (prevCell) prevCell.classList.remove('cell-aimed');
      aimedTarget = null;
    }
    if (els.btnMobileFire) els.btnMobileFire.classList.add('hidden');
    if (els.btnDesktopFire) els.btnDesktopFire.classList.add('hidden');
  }

  function setAimedTarget(defenderId, row, col) {
    clearAimedTarget();
    aimedTarget = { defenderId, row, col };
    const cell = cellElements[defenderId][row][col];
    cell.classList.add('cell-aimed');
    const coord = Rules.coordLabel(row, col);
    if (els.btnMobileFire) {
      els.btnMobileFire.textContent = `🔥 FIRE ${coord}`;
      els.btnMobileFire.classList.remove('hidden');
    }
    if (els.btnDesktopFire) {
      els.btnDesktopFire.textContent = `🔥 FIRE ${coord}`;
      els.btnDesktopFire.classList.remove('hidden');
    }
    const rect = cell.getBoundingClientRect();
    cannonFX.aimParkedAt(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
    Audio.playRotate();
  }

  function syncViewportLayoutClasses() {
    const mobile = isMobilePortrait();
    document.body.classList.toggle('mobile-portrait', mobile);
    if (mobile) {
      const vvH =
        window.visualViewport && window.visualViewport.height
          ? window.visualViewport.height
          : window.innerHeight;
      const safeH = Math.floor(Math.min(window.innerHeight || vvH, vvH));
      if (safeH > 0) {
        document.documentElement.style.setProperty('--app-vh', `${safeH}px`);
      }
    } else {
      document.documentElement.style.removeProperty('--app-vh');
    }
  }

  function syncSetupCollapsibles() {
    const mobile = isMobilePortrait();
    if (els.detailsGameOptions) els.detailsGameOptions.open = !mobile;
    if (els.detailsColorPalette) els.detailsColorPalette.open = !mobile;
  }

  function updateSetupOptionSummary() {
    if (!els.summaryGameOptions) return;
    const active = [];
    if (els.optBonusTurn && els.optBonusTurn.checked) active.push('Play again on Hit');
    if (els.optNoTouching && els.optNoTouching.checked) active.push('No touching');
    if (els.optRandomFirst && els.optRandomFirst.checked) active.push('Coin toss');
    if (els.optConfirmFire && els.optConfirmFire.checked) active.push('Confirm fire');
    els.summaryGameOptions.textContent =
      active.length > 0 ? active.join(' • ') : 'Official Hasbro defaults';
  }

  function syncThemeButtonLabel() {
    const found = THEMES.find((t) => t.id === activeTheme) || THEMES[0];
    const eraName = activeFleetStyle === 'modern' ? 'Modern' : 'Classic';
    const eraIcon = activeFleetStyle === 'modern' ? '🚢' : '⛵';
    if (els.themeEraIcon) els.themeEraIcon.textContent = eraIcon;
    if (els.themeLabel) els.themeLabel.textContent = `${eraName} · ${found.name}`;
  }

  function applyTheme(themeId, persist) {
    const found = THEMES.find((t) => t.id === themeId) || THEMES[0];
    activeTheme = found.id;
    document.body.dataset.theme = found.id;
    syncThemeButtonLabel();
    if (els.summaryColorPalette) {
      els.summaryColorPalette.textContent = found.name;
    }
    if (persist) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, found.id);
      } catch (_) {
        // Ignore storage errors under file:// or private mode
      }
    }
    renderThemePickers();
  }

  function renderThemePickers() {
    els.themePopoverList.innerHTML = '';
    els.setupThemeGrid.innerHTML = '';
    if (els.mobileThemeGrid) els.mobileThemeGrid.innerHTML = '';

    THEMES.forEach((t) => {
      const isCurrent = t.id === activeTheme;

      const opt = document.createElement('button');
      opt.type = 'button';
      opt.role = 'menuitemradio';
      opt.setAttribute('aria-checked', String(isCurrent));
      opt.className = 'theme-option' + (isCurrent ? ' theme-option--active' : '');
      opt.innerHTML = `
        <span class="theme-option-left">
          <span class="theme-swatch" style="background:${t.swatch}"></span>
          <span>${t.name}</span>
        </span>
        <span class="theme-check">${isCurrent ? '✓' : ''}</span>
      `;
      opt.addEventListener('click', () => {
        applyTheme(t.id, true);
        els.themePopover.classList.add('hidden');
        els.btnTheme.setAttribute('aria-expanded', 'false');
      });
      els.themePopoverList.appendChild(opt);

      const makeChip = () => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.role = 'radio';
        chip.setAttribute('aria-checked', String(isCurrent));
        chip.className = 'setup-theme-chip' + (isCurrent ? ' setup-theme-chip--active' : '');
        chip.innerHTML = `<span class="theme-swatch" style="background:${t.swatch}"></span><span>${t.name}</span>`;
        chip.addEventListener('click', () => applyTheme(t.id, true));
        return chip;
      };

      els.setupThemeGrid.appendChild(makeChip());
      if (els.mobileThemeGrid) {
        els.mobileThemeGrid.appendChild(makeChip());
      }
    });
  }

  function initTheme() {
    let saved = 'classic';
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      if (stored && THEMES.some((t) => t.id === stored)) {
        saved = stored;
      }
    } catch (_) {
      // Ignore storage errors
    }
    applyTheme(saved, false);
  }

  function shipDisplayName(shipId) {
    return Rules.getShipName(shipId, activeFleetStyle);
  }

  function updateEraFleetLabels() {
    const formattedBullet = Rules.FLEET.map(
      (s) => `${shipDisplayName(s.id)} (${s.length})`
    ).join(' • ');
    const formattedComma = Rules.FLEET.map(
      (s) => `${shipDisplayName(s.id)} (${s.length})`
    ).join(', ');
    if (els.setupFleetNames) els.setupFleetNames.textContent = formattedBullet;
    if (els.rulesFleetNames) els.rulesFleetNames.textContent = formattedComma;
  }

  function applyFleetStyle(style, persist) {
    activeFleetStyle = style === 'modern' ? 'modern' : 'classic';
    cannonFX.setCannonStyle(activeFleetStyle);
    if (Audio && typeof Audio.setStyle === 'function') {
      Audio.setStyle(activeFleetStyle);
    }
    if (persist) {
      try {
        localStorage.setItem(ERA_STORAGE_KEY, activeFleetStyle);
      } catch (_) {
        // Ignore storage errors
      }
    }
    document.querySelectorAll('.cannon-opt-btn').forEach((btn) => {
      const isActive = btn.dataset.cannon === activeFleetStyle;
      btn.classList.toggle('cannon-opt-btn--active', isActive);
      btn.setAttribute('aria-checked', String(isActive));
    });
    syncThemeButtonLabel();
    updateEraFleetLabels();
    if (game.state.phase !== PHASES.TITLE) {
      renderAll();
    }
  }

  function initFleetStyle() {
    let saved = 'classic';
    try {
      const stored =
        localStorage.getItem(ERA_STORAGE_KEY) || localStorage.getItem('battleships_cannon_style');
      if (stored === 'modern' || stored === 'classic') {
        saved = stored;
      }
    } catch (_) {
      // Ignore storage errors
    }
    applyFleetStyle(saved, false);
  }

  function clearBoardVisuals(playerId) {
    els.shipsLayers[playerId].innerHTML = '';
    els.ghostLayers[playerId].innerHTML = '';
    for (let r = 0; r < Rules.BOARD_SIZE; r++) {
      for (let c = 0; c < Rules.BOARD_SIZE; c++) {
        pegSlotElements[playerId][r][c].innerHTML = '';
        cellElements[playerId][r][c].className = 'sea-cell cell-open';
      }
    }
  }

  function renderShipsOnBoard(playerId, shipList, options) {
    const layer = els.shipsLayers[playerId];
    const highlightSunk = Boolean(options && options.highlightSunk);
    const animateShipId = (options && options.animateShipId) || null;
    const showRotateHandles = Boolean(options && options.showRotateHandles);
    const desiredIds = new Set(shipList.map((s) => s.shipId));

    // Remove ships no longer in shipList
    Array.from(layer.children).forEach((child) => {
      if (!desiredIds.has(child.dataset.shipId)) {
        child.remove();
      }
    });

    for (let i = 0; i < shipList.length; i++) {
      const ship = shipList[i];
      const sName = shipDisplayName(ship.shipId);
      const isSunk = Boolean(ship.sunk);
      const isFocused = showRotateHandles && focusedPlacedShipId === ship.shipId;
      const sig = `${ship.row},${ship.col},${ship.orientation},${isSunk && highlightSunk},${showRotateHandles},${isFocused},${activeFleetStyle}`;
      const existing = layer.querySelector(`[data-ship-id="${ship.shipId}"]`);

      if (existing && existing.dataset.sig === sig) {
        continue;
      }
      if (existing) existing.remove();

      const wrap = document.createElement('div');
      wrap.dataset.shipId = ship.shipId;
      wrap.dataset.sig = sig;
      wrap.className =
        'placed-ship' + (ship.shipId === animateShipId ? ' placed-ship--sunk' : '');
      wrap.style.left = `${ship.col * 10}%`;
      wrap.style.top = `${ship.row * 10}%`;
      wrap.style.width = `${(ship.orientation === 'H' ? ship.length : 1) * 10}%`;
      wrap.style.height = `${(ship.orientation === 'V' ? ship.length : 1) * 10}%`;

      let rotateMarkup = '';
      if (showRotateHandles) {
        rotateMarkup = `<button type="button" class="ship-rotate-btn${
          isFocused ? ' ship-rotate-btn--focused' : ''
        }" data-rotate-ship="${ship.shipId}" title="Rotate ${sName}" aria-label="Rotate ${sName}">↻</button>`;
      }

      wrap.innerHTML =
        ShipsSVG.getShipSVG(ship.shipId, ship.length, ship.orientation, {
          sunk: isSunk && highlightSunk,
          style: activeFleetStyle
        }) +
        (isSunk && highlightSunk ? createFlameOverlayMarkup(ship.length, ship.orientation) : '') +
        rotateMarkup;

      if (showRotateHandles) {
        const rotBtn = wrap.querySelector('.ship-rotate-btn');
        if (rotBtn) {
          rotBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            ev.preventDefault();
            if (Date.now() < suppressRotateClickUntil) return;
            if (!activeDraft) return;
            rotatePlacedShipWithFeedback(playerId, ship.shipId);
          });
        }
      }

      layer.appendChild(wrap);
    }
  }

  function renderPegsOnBoard(playerId) {
    const shots = game.state.players[playerId].shotsReceived;
    for (let r = 0; r < Rules.BOARD_SIZE; r++) {
      for (let c = 0; c < Rules.BOARD_SIZE; c++) {
        const result = shots[r][c];
        const cell = cellElements[playerId][r][c];
        const slot = pegSlotElements[playerId][r][c];

        if (result === null) {
          cell.classList.add('cell-open');
          cell.classList.remove('cell-targeted');
          if (slot.firstChild) slot.innerHTML = '';
        } else {
          cell.classList.remove('cell-open');
          cell.classList.add('cell-targeted');
          const expectedClass = result === 'hit' ? 'peg peg--hit' : 'peg peg--miss';
          if (!slot.firstChild || slot.firstChild.className !== expectedClass) {
            slot.innerHTML = `<span class="${expectedClass}" aria-label="${result}"></span>`;
          }
        }
      }
    }
  }

  function renderFleetStrip(playerId) {
    const strip = els.fleetStrips[playerId];
    const player = game.state.players[playerId];
    const isDeployPhase =
      (playerId === 1 && game.state.phase === PHASES.P1_DEPLOY) ||
      (playerId === 2 && game.state.phase === PHASES.P2_DEPLOY);

    const shipsSource =
      player.ships.length === Rules.FLEET.length
        ? player.ships
        : Rules.FLEET.map((s) => ({ ...s, shipId: s.id, sunk: false }));

    const aliveCount = shipsSource.filter((s) => !s.sunk).length;
    els.seaCounters[playerId].textContent = isDeployPhase
      ? `${activeDraft ? activeDraft.getPlacements().length : 0} / 5 Placed`
      : `${aliveCount} / 5 Afloat`;

    strip.innerHTML = '';
    shipsSource.forEach((ship) => {
      const sName = shipDisplayName(ship.shipId);
      const isSunk = Boolean(ship.sunk);
      const item = document.createElement('div');
      item.className = 'fleet-rail-item' + (isSunk ? ' fleet-rail-item--sunk' : '');
      // Partition total Y-axis height strictly proportional to each ship's length (5+4+3+3+2 = 17)
      item.style.flex = `${ship.length} 1 0%`;
      item.title = `${sName} (${ship.length} squares) — ${isSunk ? 'Sunk' : 'Afloat'}`;
      item.setAttribute('aria-label', item.title);
      item.innerHTML = ShipsSVG.getShipSVG(ship.shipId, ship.length, 'V', {
        sunk: isSunk,
        mini: true,
        style: activeFleetStyle
      });
      strip.appendChild(item);
    });
  }

  function renderGhostPreview() {
    els.ghostLayers[1].innerHTML = '';
    els.ghostLayers[2].innerHTML = '';

    if (!activeDraft || !hoverCoord) return;
    const deployPlayer = game.state.phase === PHASES.P1_DEPLOY ? 1 : game.state.phase === PHASES.P2_DEPLOY ? 2 : null;
    if (!deployPlayer || hoverCoord.playerId !== deployPlayer) return;

    const preview = activeDraft.preview(hoverCoord.row, hoverCoord.col, dragShipId || undefined);
    if (!preview) return;

    const layer = els.ghostLayers[deployPlayer];

    // Cell highlights (clipped to bounds)
    preview.cells.forEach((c) => {
      if (!Rules.isInBounds(c.row, c.col)) return;
      const box = document.createElement('div');
      box.className = 'ghost-cell' + (preview.valid ? '' : ' ghost-cell--invalid');
      box.style.left = `${c.col * 10}%`;
      box.style.top = `${c.row * 10}%`;
      layer.appendChild(box);
    });

    // Semi-transparent ship silhouette
    const shipGhost = document.createElement('div');
    shipGhost.className = 'ghost-ship' + (preview.valid ? '' : ' ghost-ship--invalid');
    shipGhost.style.left = `${preview.col * 10}%`;
    shipGhost.style.top = `${preview.row * 10}%`;
    shipGhost.style.width = `${(preview.orientation === 'H' ? preview.length : 1) * 10}%`;
    shipGhost.style.height = `${(preview.orientation === 'V' ? preview.length : 1) * 10}%`;
    shipGhost.innerHTML = ShipsSVG.getShipSVG(preview.shipId, preview.length, preview.orientation, {
      style: activeFleetStyle
    });
    layer.appendChild(shipGhost);
  }

  /**
   * Updates dock selection/status badges in place without destroying DOM nodes
   * (safe during active HTML5 dragstart or touchmove).
   */
  function syncDockHighlightInPlace(activeShipId, activeLabel) {
    if (!activeDraft || !els.shipDockList) return;
    const placedIds = new Set(activeDraft.getPlacements().map((p) => p.shipId));
    els.shipDockList.querySelectorAll('.dock-ship-item').forEach((node) => {
      const sid = node.dataset.shipId;
      const isActive = sid === activeShipId;
      const isPlaced = placedIds.has(sid);
      node.classList.toggle('dock-ship-item--selected', isActive);
      node.classList.toggle('dock-ship-item--placed', isPlaced && !isActive);
      const statusEl = node.querySelector('.dock-ship-status');
      if (statusEl) {
        statusEl.textContent = isActive ? activeLabel || 'Selected' : isPlaced ? '✓ Placed' : '';
      }
    });
  }

  function renderDeployDock(playerId) {
    if (!activeDraft) return;
    const player = game.state.players[playerId];
    const placements = activeDraft.getPlacements();
    const placedIds = new Set(placements.map((p) => p.shipId));
    const selectedId = dragShipId || activeDraft.getSelectedShipId();
    const orient = activeDraft.getOrientation();

    els.dockPlayerTitle.textContent = `${player.name} — Deploy Fleet`;
    els.dockPlacedCount.textContent = `${placements.length} / ${Rules.FLEET.length} Placed`;
    els.rotateLabel.textContent = orient === 'H' ? 'Horizontal' : 'Vertical';
    els.dockRuleNote.textContent = game.state.options.allowTouching
      ? 'Official Hasbro rules: ships may touch.'
      : 'House rule active: ships cannot touch (1-square gap required).';

    els.shipDockList.innerHTML = '';
    Rules.FLEET.forEach((spec) => {
      const isPlaced = placedIds.has(spec.id);
      const isSelected = selectedId === spec.id;

      const item = document.createElement('div');
      item.className =
        'dock-ship-item' +
        (isSelected ? ' dock-ship-item--selected' : '') +
        (isPlaced ? ' dock-ship-item--placed' : '');
      item.draggable = !isMobilePortrait();
      item.dataset.shipId = spec.id;

      item.innerHTML = `
        <div class="dock-ship-meta">
          <span class="dock-ship-name">${shipDisplayName(spec.id)}</span>
          <span class="dock-ship-size">${spec.length} squares</span>
        </div>
        <div class="dock-ship-preview">
          <div class="dock-ship-svg-box" style="width: calc(var(--dock-ship-h) * ${spec.length});">
            ${ShipsSVG.getShipSVG(spec.id, spec.length, 'H', { mini: true, style: activeFleetStyle })}
          </div>
        </div>
        <span class="dock-ship-status">${isPlaced ? '✓ Placed' : isSelected ? 'Selected' : ''}</span>
      `;

      // Select immediately on pointerdown so even a slightly moving click selects the right ship
      item.addEventListener('mousedown', () => {
        if (!activeDraft || isPlaced) return;
        dragShipId = null;
        hoverCoord = null;
        activeDraft.selectShip(spec.id);
        syncDockHighlightInPlace(spec.id, 'Selected');
        renderGhostPreview();
      });

      item.addEventListener('click', () => {
        if (!activeDraft) return;
        dragShipId = null;
        hoverCoord = null;
        if (isPlaced) {
          activeDraft.removeShip(spec.id);
          Audio.playRotate();
        } else {
          activeDraft.selectShip(spec.id);
        }
        renderDeployState(playerId);
      });

      item.addEventListener('dragstart', (ev) => {
        if (!activeDraft) return;
        dragShipId = spec.id;
        hoverCoord = null;
        activeDraft.selectShip(spec.id);
        syncDockHighlightInPlace(spec.id, 'Dragging');
        renderGhostPreview();
        if (ev.dataTransfer) {
          ev.dataTransfer.setData('text/plain', spec.id);
          ev.dataTransfer.effectAllowed = 'move';
        }
      });

      item.addEventListener('dragend', () => {
        dragShipId = null;
        hoverCoord = null;
        renderDeployDock(playerId);
        renderGhostPreview();
      });

      // Touch-drag directly from dock onto sea on mobile
      item.addEventListener(
        'touchstart',
        (ev) => {
          if (!isMobilePortrait() || !activeDraft || ev.touches.length !== 1) return;
          const touch = ev.touches[0];
          dockTouchDrag = {
            playerId,
            shipId: spec.id,
            length: spec.length,
            wasPlaced: isPlaced,
            startX: touch.clientX,
            startY: touch.clientY,
            moved: false,
            lastValidRow: null,
            lastValidCol: null
          };
        },
        { passive: true }
      );

      item.addEventListener(
        'touchmove',
        (ev) => {
          if (!dockTouchDrag || dockTouchDrag.shipId !== spec.id || !activeDraft) return;
          const touch = ev.touches[0];
          if (!dockTouchDrag.moved) {
            const dist = Math.hypot(
              touch.clientX - dockTouchDrag.startX,
              touch.clientY - dockTouchDrag.startY
            );
            if (dist < 10) return;
            dockTouchDrag.moved = true;
            if (dockTouchDrag.wasPlaced) {
              activeDraft.removeShip(spec.id);
              renderShipsOnBoard(playerId, activeDraft.getPlacements(), {
                highlightSunk: false,
                showRotateHandles: true
              });
            } else {
              activeDraft.selectShip(spec.id);
            }
            dragShipId = spec.id;
            syncDockHighlightInPlace(spec.id, 'Dragging');
          }

          ev.preventDefault();
          const gridRect = els.gridWraps[playerId].getBoundingClientRect();
          if (
            touch.clientX >= gridRect.left &&
            touch.clientX <= gridRect.right &&
            touch.clientY >= gridRect.top &&
            touch.clientY <= gridRect.bottom
          ) {
            const cellW = gridRect.width / Rules.BOARD_SIZE;
            const cellH = gridRect.height / Rules.BOARD_SIZE;
            const dir = activeDraft.getOrientation();
            const halfR = dir === 'V' ? Math.floor(spec.length / 2) : 0;
            const halfC = dir === 'H' ? Math.floor(spec.length / 2) : 0;
            const maxR = dir === 'V' ? Rules.BOARD_SIZE - spec.length : Rules.BOARD_SIZE - 1;
            const maxC = dir === 'H' ? Rules.BOARD_SIZE - spec.length : Rules.BOARD_SIZE - 1;
            const r = Math.max(
              0,
              Math.min(maxR, Math.floor((touch.clientY - gridRect.top) / cellH) - halfR)
            );
            const c = Math.max(
              0,
              Math.min(maxC, Math.floor((touch.clientX - gridRect.left) / cellW) - halfC)
            );
            hoverCoord = { playerId, row: r, col: c };
            const prev = activeDraft.preview(r, c, spec.id, dir);
            if (prev && prev.valid) {
              dockTouchDrag.lastValidRow = r;
              dockTouchDrag.lastValidCol = c;
            }
            renderGhostPreview();
          } else {
            hoverCoord = null;
            renderGhostPreview();
          }
        },
        { passive: false }
      );

      const finishDockTouch = () => {
        if (!dockTouchDrag || dockTouchDrag.shipId !== spec.id || !activeDraft) return;
        const dtd = dockTouchDrag;
        dockTouchDrag = null;
        dragShipId = null;
        hoverCoord = null;

        if (dtd.moved) {
          if (dtd.lastValidRow !== null && dtd.lastValidCol !== null) {
            const res = activeDraft.tryPlace(dtd.lastValidRow, dtd.lastValidCol, dtd.shipId);
            if (res.ok) {
              focusedPlacedShipId = dtd.shipId;
              Audio.playPlace();
            }
          }
          renderDeployState(playerId);
        }
      };

      item.addEventListener('touchend', finishDockTouch);
      item.addEventListener('touchcancel', finishDockTouch);

      els.shipDockList.appendChild(item);
    });

    els.btnConfirmFleet.textContent = game.isP2PMode()
      ? 'Confirm Fleet & Lock In →'
      : game.isCpuMode()
        ? 'Confirm Fleet & Start Battle →'
        : 'Confirm Fleet & Hide Ships →';
    els.btnConfirmFleet.disabled = !activeDraft.isComplete();
  }

  function rotatePlacedShipWithFeedback(playerId, shipId) {
    if (!activeDraft) return;
    focusedPlacedShipId = shipId;
    const res = activeDraft.rotateShipInPlace(shipId);
    if (res.ok) {
      Audio.playRotate();
      renderDeployState(playerId);
    } else {
      const wrap = els.shipsLayers[playerId].querySelector(`[data-ship-id="${shipId}"]`);
      if (wrap) {
        wrap.classList.remove('placed-ship--cant-rotate');
        void wrap.offsetWidth;
        wrap.classList.add('placed-ship--cant-rotate');
      }
    }
  }

  function renderDeployState(playerId) {
    renderShipsOnBoard(playerId, activeDraft.getPlacements(), {
      highlightSunk: false,
      showRotateHandles: true
    });
    renderDeployDock(playerId);
    renderFleetStrip(playerId);
    renderGhostPreview();
  }

  function renderTicker() {
    const history = game.state.history;
    const tagEl = els.tickerLatest.querySelector('.ticker-tag');

    if (history.length === 0) {
      tagEl.className = 'ticker-tag';
      tagEl.textContent = 'LOG';
      if (game.state.phase === PHASES.BATTLE_TURN) {
        const activeName = game.state.players[game.state.activePlayer].name;
        els.tickerMessage.textContent = `All fleets locked and hidden! ${activeName} fires first.`;
      } else {
        els.tickerMessage.textContent = 'Deploy both fleets secretly to start naval combat.';
      }
      els.tickerHistory.innerHTML = '';
      return;
    }

    const latest = history[0];
    tagEl.className = 'ticker-tag ' + (latest.isHit ? 'ticker-tag--hit' : 'ticker-tag--miss');
    tagEl.textContent = latest.sunkShipName ? 'SUNK!' : latest.isHit ? 'HIT!' : 'MISS';

    let msg = `Turn ${latest.turnNumber}: ${latest.attackerName} fired at ${latest.coord} — `;
    if (latest.sunkShipId || latest.sunkShipName) {
      const sunkLabel = latest.sunkShipId ? shipDisplayName(latest.sunkShipId) : latest.sunkShipName;
      msg += `HIT & SUNK ${latest.defenderName}'s ${sunkLabel}!`;
    } else if (latest.isHit) {
      msg += `DIRECT HIT on ${latest.defenderName}'s fleet!`;
    } else {
      msg += 'Splash! Missed in open water.';
    }
    if (latest.isHit && game.state.options.bonusTurnOnHit && game.state.phase !== PHASES.GAME_OVER) {
      msg += ` (${latest.attackerName} plays again!)`;
    }
    els.tickerMessage.textContent = msg;

    els.tickerHistory.innerHTML = '';
    history.slice(1, 5).forEach((entry) => {
      const pill = document.createElement('span');
      pill.className = 'history-pill' + (entry.isHit ? ' history-pill--hit' : '');
      pill.textContent = `P${entry.attackerId} ${entry.coord} ${entry.isHit ? '●' : '○'}`;
      els.tickerHistory.appendChild(pill);
    });
  }

  function renderVictoryModal() {
    const winnerId = game.state.winner;
    const winner = game.state.players[winnerId];
    els.victoryHeading.textContent = `${winner.name} Wins!`;
    els.victorySub.textContent = `All 5 enemy warships sunk in ${game.state.turnNumber} turns. Both fleets are now revealed.`;
    els.btnPlayAgain.textContent = 'Play Again';
    els.btnPlayAgain.disabled = false;

    const fairPlayBadge =
      game.isP2PMode() && p2pSession && p2pSession.commitVerified !== null
        ? p2pSession.commitVerified
          ? '<div class="p2p-verify-badge">✓ Opponent fleet verified via SHA-256 commitment</div>'
          : '<div class="p2p-verify-badge p2p-verify-badge--warn">⚠ Opponent fleet hash mismatch</div>'
        : '';

    els.victoryStats.innerHTML =
      [1, 2]
        .map((pid) => {
          const p = game.state.players[pid];
          const acc = game.getAccuracy(pid);
          const remaining = p.ships.filter((s) => !s.sunk).length;
          const isWin = pid === winnerId;
          return `
          <div class="stat-box ${isWin ? 'stat-box--winner' : ''}">
            <h3>${isWin ? '🏆 ' : ''}${p.name}</h3>
            <div class="stat-line"><span>Shots Fired</span><strong>${p.stats.shotsFired}</strong></div>
            <div class="stat-line"><span>Hits / Misses</span><strong>${p.stats.hits} / ${p.stats.misses}</strong></div>
            <div class="stat-line"><span>Accuracy</span><strong>${acc}%</strong></div>
            <div class="stat-line"><span>Ships Afloat</span><strong>${remaining} / 5</strong></div>
          </div>
        `;
        })
        .join('') + fairPlayBadge;
  }

  function syncMobileCenterBar(badgeText, detailText, showVictoryBtn) {
    if (els.mobileTurnBadge) els.mobileTurnBadge.textContent = badgeText;
    if (els.mobileTurnText) els.mobileTurnText.textContent = detailText;
    if (els.btnMobileVictory) {
      els.btnMobileVictory.classList.toggle('hidden', !showVictoryBtn);
    }
  }

  /**
   * Master UI renderer synchronized to the GameState phase.
   */
  function renderAll() {
    const { phase, players, activePlayer } = game.state;

    syncViewportLayoutClasses();
    document.body.classList.toggle('mode-pvp', game.state.options.mode === 'pvp');
    document.body.classList.toggle('mode-cpu', game.isCpuMode());
    document.body.classList.toggle('mode-p2p', game.isP2PMode());
    document.body.classList.toggle('p2p-guest', game.isP2PMode() && game.getLocalPlayerId() === 2);
    document.body.classList.toggle(
      'phase-deploy',
      phase === PHASES.P1_DEPLOY || phase === PHASES.P2_DEPLOY
    );
    document.body.classList.toggle('deploy-p1', phase === PHASES.P1_DEPLOY);
    document.body.classList.toggle('deploy-p2', phase === PHASES.P2_DEPLOY);
    document.body.classList.toggle(
      'phase-battle',
      phase === PHASES.WAITING_OPPONENT ||
        phase === PHASES.BATTLE_TURN ||
        phase === PHASES.CANNON_ANIMATING ||
        phase === PHASES.GAME_OVER
    );
    document.body.classList.toggle('turn-p1', activePlayer === 1);
    document.body.classList.toggle('turn-p2', activePlayer === 2);

    els.seaTitles[1].textContent = `${players[1].name}'s Sea`;
    els.seaTitles[2].textContent = `${players[2].name}'s Sea`;

    // Reset modal / curtain visibility
    els.titleOverlay.classList.toggle('hidden', phase !== PHASES.TITLE);
    els.privacyCurtain.classList.toggle(
      'hidden',
      phase !== PHASES.P1_CURTAIN && phase !== PHASES.P2_CURTAIN
    );
    els.btnShowVictory.classList.toggle('hidden', phase !== PHASES.GAME_OVER);
    if (phase !== PHASES.GAME_OVER) {
      els.victoryModal.classList.add('hidden');
    }
    if (phase !== PHASES.BATTLE_TURN) {
      clearAimedTarget();
    }

    // Reset panel classes
    [1, 2].forEach((pid) => {
      els.seaPanels[pid].classList.remove(
        'sea-panel--targetable',
        'sea-panel--shooter',
        'sea-panel--deploy',
        'hidden'
      );
    });
    els.deployDock.classList.add('hidden');
    els.turnBanner.classList.remove('turn-banner--active');

    if (phase === PHASES.TITLE) {
      clearBoardVisuals(1);
      clearBoardVisuals(2);
      els.turnBadge.textContent = 'SETUP';
      els.turnInstruction.textContent = 'Configure commanders and rules';
      els.seaBadges[1].textContent = 'Left Sea';
      els.seaBadges[2].textContent = 'Right Sea';
      renderFleetStrip(1);
      renderFleetStrip(2);
      renderTicker();
      return;
    }

    if (phase === PHASES.P1_CURTAIN || phase === PHASES.P2_CURTAIN) {
      // Strictly strip all ship graphics from DOM while curtain is up
      clearBoardVisuals(1);
      clearBoardVisuals(2);
      const pid = phase === PHASES.P1_CURTAIN ? 1 : 2;
      const other = game.opponentOf(pid);
      els.curtainEyebrow.textContent = `SECRET DEPLOYMENT — ${pid === 1 ? 'LEFT' : 'RIGHT'} SEA`;
      els.curtainHeading.textContent = `${players[pid].name}, Deploy Your Fleet`;
      els.curtainWarning.textContent =
        pid === 1
          ? `Make sure ${players[other].name} cannot see the screen while you position your 5 warships.`
          : `${players[other].name}'s ships are locked and submerged. Make sure ${players[other].name} looks away now!`;
      els.btnCurtainReady.textContent = `Reveal ${players[pid].name}'s Sea`;
      els.turnBadge.textContent = 'PRIVACY';
      els.turnInstruction.textContent = `Waiting for ${players[pid].name}`;
      return;
    }

    if (phase === PHASES.P1_DEPLOY || phase === PHASES.P2_DEPLOY) {
      const pid = phase === PHASES.P1_DEPLOY ? 1 : 2;
      const other = game.opponentOf(pid);
      clearBoardVisuals(other);
      renderPegsOnBoard(pid);

      els.seaPanels[pid].classList.add('sea-panel--deploy');
      els.seaPanels[other].classList.add('hidden');
      els.seaBadges[pid].textContent = 'Deploying';

      const targetSlot = pid === 1 ? els.dockSlotRight : els.dockSlotLeft;
      targetSlot.appendChild(els.deployDock);
      els.deployDock.classList.remove('hidden');

      els.turnBadge.textContent = 'DEPLOY';
      els.turnInstruction.textContent = `${players[pid].name}: place all 5 ships manually or randomize`;

      renderDeployState(pid);
      renderTicker();
      return;
    }

    if (phase === PHASES.WAITING_OPPONENT) {
      const localId = game.getLocalPlayerId();
      const remoteId = game.opponentOf(localId);
      renderShipsOnBoard(localId, players[localId].ships, { highlightSunk: false });
      renderShipsOnBoard(remoteId, [], { highlightSunk: false });
      els.ghostLayers[1].innerHTML = '';
      els.ghostLayers[2].innerHTML = '';
      renderPegsOnBoard(1);
      renderPegsOnBoard(2);
      renderFleetStrip(1);
      renderFleetStrip(2);
      els.seaBadges[localId].textContent = 'Fleet Locked ✓';
      els.seaBadges[remoteId].textContent = 'Deploying…';
      els.turnBanner.classList.add('turn-banner--active');
      els.turnBadge.textContent = 'WAITING';
      els.turnInstruction.textContent = `Your fleet is locked — waiting for ${players[remoteId].name} to deploy…`;
      syncMobileCenterBar('WAITING', `Waiting for ${players[remoteId].name}…`, false);
      renderTicker();
      return;
    }

    if (phase === PHASES.BATTLE_TURN || phase === PHASES.CANNON_ANIMATING) {
      const shooterId = activePlayer;
      const targetId = game.opponentOf(shooterId);
      const isCpuMode = game.isCpuMode();
      const isP2pMode = game.isP2PMode();
      const localId = game.getLocalPlayerId();
      const cpuThinking = game.isCpuTurn();
      const waitingRemoteTurn = isP2pMode && shooterId !== localId;

      // In CPU and P2P modes, your own intact fleet stays visible on your sea while enemy ships stay hidden until sunk.
      // In same-device PvP mode, both players' intact ships remain submerged until sunk.
      [1, 2].forEach((pid) => {
        const showOwnFleet = (isCpuMode && pid === 1) || (isP2pMode && pid === localId);
        const shipsToShow = showOwnFleet
          ? players[pid].ships
          : players[pid].ships.filter((s) => s.sunk);
        renderShipsOnBoard(pid, shipsToShow, { highlightSunk: true });
        els.ghostLayers[pid].innerHTML = '';
        renderPegsOnBoard(pid);
        renderFleetStrip(pid);
      });

      els.seaPanels[shooterId].classList.add('sea-panel--shooter');
      els.seaBadges[shooterId].textContent =
        phase === PHASES.CANNON_ANIMATING
          ? 'Firing Cannon!'
          : cpuThinking || waitingRemoteTurn
            ? 'Aiming…'
            : 'Cannon Ready';

      if (phase === PHASES.BATTLE_TURN) {
        if (p2pSession && p2pSession.disconnectedMsg) {
          els.seaBadges[targetId].textContent = 'Offline';
          els.turnBadge.textContent = 'DISCONNECTED';
          els.turnInstruction.textContent = `${p2pSession.disconnectedMsg} — click New Match to reconnect.`;
          syncMobileCenterBar('OFFLINE', p2pSession.disconnectedMsg, false);
        } else if (cpuThinking) {
          els.seaBadges[targetId].textContent = 'Defending';
          els.turnBanner.classList.add('turn-banner--active');
          const badge = lastTurnWasBonus
            ? `${players[shooterId].name} — Bonus!`
            : `${players[shooterId].name}'s Turn`;
          els.turnBadge.textContent = badge;
          els.turnInstruction.textContent = `${players[shooterId].name} is selecting a target on ${players[targetId].name}'s Sea...`;
          syncMobileCenterBar(badge, 'Calculating shot...', false);
          scheduleCpuTurn();
        } else if (waitingRemoteTurn) {
          els.seaBadges[targetId].textContent = 'Your Sea';
          els.turnBanner.classList.add('turn-banner--active');
          const badge = lastTurnWasBonus
            ? `${players[shooterId].name} — Bonus!`
            : `${players[shooterId].name}'s Turn`;
          els.turnBadge.textContent = badge;
          els.turnInstruction.textContent = `Waiting for ${players[shooterId].name} to fire over Wi-Fi…`;
          syncMobileCenterBar(badge, `Waiting for ${players[shooterId].name}…`, false);
        } else {
          els.seaPanels[targetId].classList.add('sea-panel--targetable');
          els.seaBadges[targetId].textContent = 'Fire Here';
          els.turnBanner.classList.add('turn-banner--active');
          const badge = lastTurnWasBonus
            ? `${players[shooterId].name} — Bonus!`
            : isP2pMode
              ? 'YOUR TURN'
              : `${players[shooterId].name}'s Turn`;
          const desktopHint = lastTurnWasBonus
            ? `Hit! Shoot again on ${players[targetId].name}'s Sea (${targetId === 2 ? 'Right' : 'Left'})`
            : `Click a square on ${players[targetId].name}'s Sea (${targetId === 2 ? 'Right' : 'Left'})`;
          const mobileHint = game.state.options.confirmToFire
            ? `Tap ${players[targetId].name}'s sea to aim`
            : `Tap ${players[targetId].name}'s sea to fire`;
          els.turnBadge.textContent = badge;
          els.turnInstruction.textContent = desktopHint;
          syncMobileCenterBar(badge, mobileHint, false);
        }
      } else {
        els.seaBadges[targetId].textContent = 'Incoming!';
        els.turnBadge.textContent = 'FIRING';
        els.turnInstruction.textContent = `${players[shooterId].name} fired at ${game.state.pendingShot.coord}!`;
        syncMobileCenterBar('FIRING', `${players[shooterId].name} → ${game.state.pendingShot.coord}`, false);
      }

      renderTicker();
      return;
    }

    if (phase === PHASES.GAME_OVER) {
      // Reveal ALL surviving and sunk ships on both seas (skip unrevealed remote placeholders)
      [1, 2].forEach((pid) => {
        const visibleShips = players[pid].ships.filter((s) => !s.hidden && s.cells && s.cells.length > 0);
        renderShipsOnBoard(pid, visibleShips, { highlightSunk: true });
        els.ghostLayers[pid].innerHTML = '';
        renderPegsOnBoard(pid);
        renderFleetStrip(pid);
      });

      const winnerId = game.state.winner;
      const loserId = game.opponentOf(winnerId);
      els.seaBadges[winnerId].textContent = 'Victorious';
      els.seaBadges[loserId].textContent = 'Defeated';
      els.turnBanner.classList.add('turn-banner--active');
      els.turnBadge.textContent = 'VICTORY';
      els.turnInstruction.textContent = `${players[winnerId].name} sank the entire enemy fleet!`;
      syncMobileCenterBar('VICTORY', `${players[winnerId].name} wins!`, true);

      renderTicker();
      renderVictoryModal();
    }
  }

  /* ---------- Battle Firing & Big Cannon Trigger ---------- */

  async function playResolvedShotAnimation(shot) {
    if (!shot) return;
    const defenderId = shot.defenderId;
    const row = shot.row;
    const col = shot.col;

    renderAll();

    // Measure exact center of shooter's Sea (Origin) and target square (Destination)
    const shooterSeaRect = els.gridWraps[shot.attackerId].getBoundingClientRect();
    const targetCellRect = cellElements[defenderId][row][col].getBoundingClientRect();

    const originX = shooterSeaRect.left + shooterSeaRect.width * 0.5;
    const originY = shooterSeaRect.top + shooterSeaRect.height * 0.5;
    const targetX = targetCellRect.left + targetCellRect.width * 0.5;
    const targetY = targetCellRect.top + targetCellRect.height * 0.5;

    const keepDeployed = Boolean(
      shot.isHit && !shot.isVictory && game.state.options.bonusTurnOnHit
    );
    const neutralAngle = isMobilePortrait()
      ? originY > targetY
        ? -Math.PI / 2
        : Math.PI / 2
      : shot.attackerId === 1
        ? 0
        : Math.PI;

    const animResult = await cannonFX.playShotAnimation({
      shooterId: shot.attackerId,
      getOriginRect: () => els.gridWraps[shot.attackerId].getBoundingClientRect(),
      originX,
      originY,
      targetX,
      targetY,
      seaWidth: shooterSeaRect.width,
      cellSize: targetCellRect.width,
      facingDir: originX <= targetX ? 1 : -1,
      neutralAngle,
      isHit: shot.isHit,
      isSunk: Boolean(shot.sunkShip),
      keepDeployed,
      onImpact: () => {
        const resolved = game.resolvePendingShot();
        if (!resolved) return;

        // Immediately drop red/white peg and reveal newly sunk ship on impact frame
        renderPegsOnBoard(defenderId);
        renderFleetStrip(defenderId);
        renderTicker();

        if (resolved.isHit) {
          const panel = els.seaPanels[defenderId];
          const frame = panel && panel.querySelector('.board-frame');
          if (frame && typeof frame.animate === 'function') {
            if (panel._shakeAnim) {
              try {
                panel._shakeAnim.cancel();
              } catch (_) {}
            }
            panel._shakeAnim = frame.animate(
              [
                { transform: 'translate3d(0, 0, 0)' },
                { transform: 'translate3d(-3px, 1px, 0)', offset: 0.15 },
                { transform: 'translate3d(4px, -2px, 0)', offset: 0.3 },
                { transform: 'translate3d(-4px, 2px, 0)', offset: 0.5 },
                { transform: 'translate3d(4px, -2px, 0)', offset: 0.7 },
                { transform: 'translate3d(-3px, 1px, 0)', offset: 0.85 },
                { transform: 'translate3d(0, 0, 0)' }
              ],
              { duration: 240, easing: 'cubic-bezier(0.36, 0.07, 0.19, 0.97)' }
            );
          } else if (panel) {
            if (panel._shakeTimer) {
              clearTimeout(panel._shakeTimer);
              panel._shakeTimer = null;
            }
            panel.classList.remove('sea-panel--shake');
            void panel.offsetWidth;
            panel.classList.add('sea-panel--shake');
            panel._shakeTimer = setTimeout(() => {
              panel.classList.remove('sea-panel--shake');
              panel._shakeTimer = null;
            }, 280);
          }
        }

        if (resolved.fullSunkShip) {
          const defShips = game.state.players[defenderId].ships;
          const sunkShips = defShips.filter((s) => s.sunk);
          const remaining = defShips.length - sunkShips.length;
          const showAllOwn =
            (game.isCpuMode() && defenderId === 1) ||
            (game.isP2PMode() && defenderId === game.getLocalPlayerId());
          const shipsToShow = showAllOwn ? defShips : sunkShips;
          renderShipsOnBoard(defenderId, shipsToShow, {
            highlightSunk: true,
            animateShipId: resolved.fullSunkShip.shipId
          });
          showSunkPopup(
            resolved.attackerId,
            game.state.players[resolved.attackerId].name,
            game.state.players[defenderId].name,
            resolved.fullSunkShip,
            remaining
          );
        }
      }
    });

    if (animResult && animResult.cancelled) return;

    const outcome = game.completeTurn();
    lastTurnWasBonus = Boolean(outcome.bonusTurn);
    renderAll();

    if (outcome.phase === PHASES.GAME_OVER) {
      Audio.playVictory();
      if (game.isP2PMode() && p2p && p2p.isConnected() && p2pSession && p2pSession.localPlacements) {
        p2p.send({
          type: 'REVEAL_FLEET',
          placements: p2pSession.localPlacements,
          salt: p2pSession.localSalt
        });
      }
      setTimeout(() => {
        if (game.state.phase === PHASES.GAME_OVER) {
          els.victoryModal.classList.remove('hidden');
        }
      }, 450);
    }
  }

  async function handleFireShot(defenderId, row, col) {
    clearAimedTarget();
    if (game.isP2PMode()) {
      if (!game.isLocalTurn() || !p2p || !p2p.isConnected()) return;
      if (!p2pSession || p2pSession.awaitingResult) return;
      if (!game.canFireAt(defenderId, row, col)) return;
      p2pSession.awaitingResult = true;
      els.turnInstruction.textContent = `Firing at ${Rules.coordLabel(row, col)}…`;
      p2p.send({ type: 'FIRE', row, col });
      return;
    }

    const shot = game.beginShot(defenderId, row, col);
    if (!shot) return;
    await playResolvedShotAnimation(shot);
  }

  /* ---------- Board Pointer & Drag Event Wiring ---------- */

  function bindSeaEvents(playerId) {
    const cellsEl = els.cellsLayers[playerId];

    cellsEl.addEventListener('mouseover', (ev) => {
      // Ignore touch-emulated mouseover on mobile portrait so ghost previews never get stuck on the sea
      if (isMobilePortrait()) return;
      const cell = ev.target.closest('.sea-cell');
      if (!cell) return;
      hoverCoord = {
        playerId,
        row: Number(cell.dataset.row),
        col: Number(cell.dataset.col)
      };
      renderGhostPreview();

      // If a cannon is parked on a hit streak, swivel its barrel smoothly toward the hovered target
      if (
        game.state.phase === PHASES.BATTLE_TURN &&
        game.isLocalTurn() &&
        playerId === game.opponentOf(game.state.activePlayer)
      ) {
        const rect = cell.getBoundingClientRect();
        cannonFX.aimParkedAt(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
      }
    });

    cellsEl.addEventListener('mouseleave', () => {
      if (hoverCoord && hoverCoord.playerId === playerId) {
        hoverCoord = null;
        renderGhostPreview();
      }
    });

    // Right-click on sea rotates ship during deployment
    cellsEl.addEventListener('contextmenu', (ev) => {
      const isMyDeploy =
        (playerId === 1 && game.state.phase === PHASES.P1_DEPLOY) ||
        (playerId === 2 && game.state.phase === PHASES.P2_DEPLOY);
      if (!isMyDeploy || !activeDraft) return;
      ev.preventDefault();
      activeDraft.toggleOrientation();
      Audio.playRotate();
      renderDeployDock(playerId);
      renderGhostPreview();
    });

    // Click handler: handles both Manual Deployment and Battle Firing
    cellsEl.addEventListener('click', (ev) => {
      const cell = ev.target.closest('.sea-cell');
      if (!cell) return;
      const row = Number(cell.dataset.row);
      const col = Number(cell.dataset.col);

      // Deployment click
      const isMyDeploy =
        (playerId === 1 && game.state.phase === PHASES.P1_DEPLOY) ||
        (playerId === 2 && game.state.phase === PHASES.P2_DEPLOY);

      if (isMyDeploy && activeDraft) {
        const selected = activeDraft.getSelectedShipId();
        const existing = activeDraft.getShipAt(row, col);

        // On mobile portrait, tapping a placed ship focuses it (showing its centered ↻ button);
        // touch-drag moves it smoothly across the sea.
        if (existing && isMobilePortrait()) {
          focusedPlacedShipId = existing.shipId;
          renderDeployState(playerId);
          return;
        }

        // Desktop: clicking an existing ship picks it up to reposition
        if (existing && (!selected || existing.shipId !== selected)) {
          const previewAttempt = selected ? activeDraft.preview(row, col) : null;
          if (!previewAttempt || !previewAttempt.valid) {
            activeDraft.pickUpAt(row, col);
            focusedPlacedShipId = null;
            Audio.playRotate();
            hoverCoord = { playerId, row, col };
            renderDeployState(playerId);
            return;
          }
        }

        if (selected) {
          const res = activeDraft.tryPlace(row, col);
          if (res.ok) {
            focusedPlacedShipId = res.shipId;
            hoverCoord = null;
            dragShipId = null;
            Audio.playPlace();
            renderDeployState(playerId);
          }
        }
        return;
      }

      // Battle turn firing click (block clicks while CPU or remote P2P opponent is taking their turn)
      if (
        game.state.phase === PHASES.BATTLE_TURN &&
        game.isLocalTurn() &&
        game.canFireAt(playerId, row, col)
      ) {
        if (game.state.options.confirmToFire) {
          if (
            aimedTarget &&
            aimedTarget.defenderId === playerId &&
            aimedTarget.row === row &&
            aimedTarget.col === col
          ) {
            handleFireShot(playerId, row, col);
          } else {
            setAimedTarget(playerId, row, col);
          }
        } else {
          handleFireShot(playerId, row, col);
        }
      }
    });

    // Touch-drag repositioning on the entire grid wrapper (works even when drag starts on the ↻ button!)
    const gridWrapEl = els.gridWraps[playerId];
    const DRAG_THRESHOLD_PX = 10;

    gridWrapEl.addEventListener(
      'touchstart',
      (ev) => {
        if (!isMobilePortrait() || !activeDraft) return;
        const isMyDeploy =
          (playerId === 1 && game.state.phase === PHASES.P1_DEPLOY) ||
          (playerId === 2 && game.state.phase === PHASES.P2_DEPLOY);
        if (!isMyDeploy || ev.touches.length !== 1) return;

        const touch = ev.touches[0];
        const gridRect = gridWrapEl.getBoundingClientRect();
        const cellW = gridRect.width / Rules.BOARD_SIZE;
        const cellH = gridRect.height / Rules.BOARD_SIZE;
        const row = Math.max(
          0,
          Math.min(Rules.BOARD_SIZE - 1, Math.floor((touch.clientY - gridRect.top) / cellH))
        );
        const col = Math.max(
          0,
          Math.min(Rules.BOARD_SIZE - 1, Math.floor((touch.clientX - gridRect.left) / cellW))
        );

        const rotBtn = ev.target && ev.target.closest ? ev.target.closest('.ship-rotate-btn') : null;
        let existing = null;
        if (rotBtn && rotBtn.dataset.rotateShip) {
          existing =
            activeDraft.getPlacements().find((p) => p.shipId === rotBtn.dataset.rotateShip) || null;
        } else {
          existing = activeDraft.getShipAt(row, col);
        }
        if (!existing) return;

        const offsetRow = Math.max(
          0,
          Math.min(existing.orientation === 'V' ? existing.length - 1 : 0, row - existing.row)
        );
        const offsetCol = Math.max(
          0,
          Math.min(existing.orientation === 'H' ? existing.length - 1 : 0, col - existing.col)
        );

        touchDrag = {
          playerId,
          ship: { ...existing },
          shipEl: els.shipsLayers[playerId].querySelector(`[data-ship-id="${existing.shipId}"]`),
          startedOnRotateBtn: Boolean(rotBtn),
          startX: touch.clientX,
          startY: touch.clientY,
          offsetRow,
          offsetCol,
          moved: false,
          lastValidRow: existing.row,
          lastValidCol: existing.col
        };
        focusedPlacedShipId = existing.shipId;
      },
      { passive: true }
    );

    gridWrapEl.addEventListener(
      'touchmove',
      (ev) => {
        if (!touchDrag || touchDrag.playerId !== playerId || !activeDraft) return;
        ev.preventDefault();
        const touch = ev.touches[0];

        if (!touchDrag.moved) {
          const dist = Math.hypot(touch.clientX - touchDrag.startX, touch.clientY - touchDrag.startY);
          if (dist < DRAG_THRESHOLD_PX) return;
          touchDrag.moved = true;
          dragShipId = touchDrag.ship.shipId;
          activeDraft.removeShip(touchDrag.ship.shipId);
          activeDraft.setOrientation(touchDrag.ship.orientation);
          // Hide the original ship element via CSS instead of removing it from the DOM:
          // removing the ↻ button mid-gesture orphans touchmove/touchend events in Chromium!
          if (touchDrag.shipEl) {
            touchDrag.shipEl.classList.add('placed-ship--dragging');
          }
          syncDockHighlightInPlace(touchDrag.ship.shipId, 'Moving');
        }

        const gridRect = gridWrapEl.getBoundingClientRect();
        const cellW = gridRect.width / Rules.BOARD_SIZE;
        const cellH = gridRect.height / Rules.BOARD_SIZE;
        const rawRow = Math.floor((touch.clientY - gridRect.top) / cellH) - touchDrag.offsetRow;
        const rawCol = Math.floor((touch.clientX - gridRect.left) / cellW) - touchDrag.offsetCol;

        const maxR =
          touchDrag.ship.orientation === 'V'
            ? Rules.BOARD_SIZE - touchDrag.ship.length
            : Rules.BOARD_SIZE - 1;
        const maxC =
          touchDrag.ship.orientation === 'H'
            ? Rules.BOARD_SIZE - touchDrag.ship.length
            : Rules.BOARD_SIZE - 1;
        const clampedRow = Math.max(0, Math.min(maxR, rawRow));
        const clampedCol = Math.max(0, Math.min(maxC, rawCol));

        hoverCoord = { playerId, row: clampedRow, col: clampedCol };
        dragShipId = touchDrag.ship.shipId;
        const prev = activeDraft.preview(
          clampedRow,
          clampedCol,
          touchDrag.ship.shipId,
          touchDrag.ship.orientation
        );
        if (prev && prev.valid) {
          touchDrag.lastValidRow = clampedRow;
          touchDrag.lastValidCol = clampedCol;
        }
        renderGhostPreview();
      },
      { passive: false }
    );

    const finishTouchDrag = () => {
      if (!touchDrag || touchDrag.playerId !== playerId || !activeDraft) return;
      const td = touchDrag;
      touchDrag = null;
      dragShipId = null;
      hoverCoord = null;

      if (td.moved) {
        if (td.shipEl) td.shipEl.classList.remove('placed-ship--dragging');
        // Suppress synthetic click after dragging off the ↻ button so it doesn't rotate on release
        suppressRotateClickUntil = Date.now() + 400;
        const res = activeDraft.tryPlace(
          td.lastValidRow,
          td.lastValidCol,
          td.ship.shipId,
          td.ship.orientation
        );
        if (!res.ok) {
          activeDraft.tryPlace(td.ship.row, td.ship.col, td.ship.shipId, td.ship.orientation);
        }
        focusedPlacedShipId = td.ship.shipId;
        Audio.playPlace();
        renderDeployState(playerId);
      } else if (td.startedOnRotateBtn) {
        suppressRotateClickUntil = Date.now() + 400;
        rotatePlacedShipWithFeedback(playerId, td.ship.shipId);
      }
    };

    gridWrapEl.addEventListener('touchend', finishTouchDrag);
    gridWrapEl.addEventListener('touchcancel', finishTouchDrag);

    // Drag-and-drop placement from the ship dock
    cellsEl.addEventListener('dragover', (ev) => {
      const isMyDeploy =
        (playerId === 1 && game.state.phase === PHASES.P1_DEPLOY) ||
        (playerId === 2 && game.state.phase === PHASES.P2_DEPLOY);
      if (!isMyDeploy || !activeDraft) return;
      ev.preventDefault();
      const cell = ev.target.closest('.sea-cell');
      if (!cell) return;
      hoverCoord = {
        playerId,
        row: Number(cell.dataset.row),
        col: Number(cell.dataset.col)
      };
      renderGhostPreview();
    });

    cellsEl.addEventListener('drop', (ev) => {
      const isMyDeploy =
        (playerId === 1 && game.state.phase === PHASES.P1_DEPLOY) ||
        (playerId === 2 && game.state.phase === PHASES.P2_DEPLOY);
      if (!isMyDeploy || !activeDraft) return;
      ev.preventDefault();
      const cell = ev.target.closest('.sea-cell');
      if (!cell) return;
      const row = Number(cell.dataset.row);
      const col = Number(cell.dataset.col);
      const shipId =
        dragShipId || (ev.dataTransfer ? ev.dataTransfer.getData('text/plain') : null);
      if (!shipId) return;

      const res = activeDraft.tryPlace(row, col, shipId);
      dragShipId = null;
      hoverCoord = null;
      if (res.ok) {
        focusedPlacedShipId = res.shipId;
        Audio.playPlace();
        renderDeployState(playerId);
      } else {
        renderDeployDock(playerId);
        renderGhostPreview();
      }
    });
  }

  /* ---------- Global UI Controls ---------- */

  // Auto-select existing commander name on focus so players can type a replacement directly
  [els.inputP1Name, els.inputP2Name].forEach((input) => {
    if (!input) return;
    input.addEventListener('focus', () => {
      input.select();
      setTimeout(() => {
        if (document.activeElement === input) {
          input.select();
        }
      }, 0);
    });
    input.addEventListener('mouseup', (ev) => {
      if (input.selectionStart === 0 && input.selectionEnd === input.value.length) {
        ev.preventDefault();
      }
    });
  });

  els.btnModePvp.addEventListener('click', () => {
    selectedMode = 'pvp';
    syncModeUI();
  });

  els.btnModeCpu.addEventListener('click', () => {
    selectedMode = 'cpu';
    syncModeUI();
  });

  if (els.btnModeP2p) {
    els.btnModeP2p.addEventListener('click', () => {
      selectedMode = 'p2p';
      syncModeUI();
    });
  }

  if (els.btnP2pHost) {
    els.btnP2pHost.addEventListener('click', () => {
      selectedP2PRole = 'host';
      syncModeUI();
    });
  }

  if (els.btnP2pJoin) {
    els.btnP2pJoin.addEventListener('click', () => {
      selectedP2PRole = 'join';
      syncModeUI();
    });
  }

  function startP2PMatchFromConfig(cfg) {
    matchGeneration++;
    cancelCpuTurn();
    cannonFX.cancel();
    hideSunkPopup();
    clearAimedTarget();
    lastTurnWasBonus = false;
    els.victoryModal.classList.add('hidden');
    if (els.mobileMenuModal) els.mobileMenuModal.classList.add('hidden');
    els.btnPlayAgain.textContent = 'Play Again';
    els.btnPlayAgain.disabled = false;
    clearBoardVisuals(1);
    clearBoardVisuals(2);

    p2pSession.localLocked = false;
    p2pSession.remoteReady = false;
    p2pSession.localPlacements = null;
    p2pSession.localSalt = null;
    p2pSession.remoteCommitHash = null;
    p2pSession.commitVerified = null;
    p2pSession.awaitingResult = false;
    p2pSession.disconnectedMsg = null;

    game.startNewMatch({
      mode: 'p2p',
      localPlayerId: p2pSession.localPlayerId,
      p1Name: cfg.p1Name,
      p2Name: cfg.p2Name,
      allowTouching: cfg.allowTouching,
      bonusTurnOnHit: cfg.bonusTurnOnHit,
      confirmToFire: Boolean(els.optConfirmFire && els.optConfirmFire.checked),
      firstPlayer: cfg.firstPlayer
    });

    activeDraft = Placement.createPlacementDraft({
      allowTouching: game.state.options.allowTouching
    });
    focusedPlacedShipId = null;
    hoverCoord = null;
    renderAll();
  }

  if (p2p) {
    p2p.onStateChange((st, detail) => {
      if (!game.isP2PMode() || !p2pSession) return;
      if (st === 'disconnected' || st === 'failed') {
        p2pSession.disconnectedMsg = detail || 'Opponent disconnected';
        p2pSession.awaitingResult = false;
        renderAll();
      }
    });

    p2p.onMessage((msg) => {
      if (!p2pSession || !msg || typeof msg.type !== 'string') return;

      if (msg.type === 'MATCH_CONFIG' && p2pSession.role === 'guest') {
        startP2PMatchFromConfig(msg.config);
        return;
      }

      if (msg.type === 'GUEST_HELLO' && p2pSession.role === 'host') {
        let guestName = (msg.name || 'Player 2').trim() || 'Player 2';
        if (guestName === 'Player 1' && p2pSession.hostConfig.p1Name === 'Player 1') {
          guestName = 'Player 2';
        }
        p2pSession.hostConfig.p2Name = guestName;
        p2p.send({ type: 'MATCH_CONFIG', config: p2pSession.hostConfig });
        startP2PMatchFromConfig(p2pSession.hostConfig);
        return;
      }

      if (msg.type === 'FLEET_READY') {
        p2pSession.remoteReady = true;
        p2pSession.remoteCommitHash = msg.commitHash || null;
        if (p2pSession.localLocked && game.state.phase === PHASES.WAITING_OPPONENT) {
          game.startP2PBattle();
          Audio.playPlace();
          renderAll();
        }
        return;
      }

      if (msg.type === 'FIRE' && game.isP2PMode()) {
        const localId = game.getLocalPlayerId();
        if (game.state.phase !== PHASES.BATTLE_TURN || game.state.activePlayer === localId) return;
        const shot = game.beginShot(localId, msg.row, msg.col);
        if (!shot) return;

        let sunkPayload = null;
        if (shot.sunkShip) {
          const full = game.state.players[localId].ships.find((s) => s.shipId === shot.sunkShip.shipId);
          if (full) {
            sunkPayload = {
              shipId: full.shipId,
              name: full.name,
              length: full.length,
              row: full.row,
              col: full.col,
              orientation: full.orientation,
              cells: full.cells.map((c) => ({ row: c.row, col: c.col }))
            };
          }
        }
        p2p.send({
          type: 'SHOT_RESULT',
          row: shot.row,
          col: shot.col,
          isHit: shot.isHit,
          sunkShip: sunkPayload,
          isVictory: shot.isVictory
        });
        playResolvedShotAnimation(shot);
        return;
      }

      if (msg.type === 'SHOT_RESULT' && game.isP2PMode()) {
        p2pSession.awaitingResult = false;
        const remoteId = p2pSession.remotePlayerId;
        const shot = game.beginRemoteShot(remoteId, msg);
        if (shot) {
          playResolvedShotAnimation(shot);
        }
        return;
      }

      if (msg.type === 'REVEAL_FLEET' && game.isP2PMode()) {
        const remoteId = p2pSession.remotePlayerId;
        if (p2pSession.remoteCommitHash && P2PRTC) {
          p2pSession.commitVerified = P2PRTC.verifyFleetCommit(
            msg.placements,
            msg.salt,
            p2pSession.remoteCommitHash
          );
        }
        game.revealRemoteFleet(remoteId, msg.placements);
        if (game.state.phase === PHASES.GAME_OVER) {
          renderAll();
        }
        return;
      }

      if (
        msg.type === 'REMATCH' &&
        game.isP2PMode() &&
        p2pSession.role === 'host' &&
        game.state.phase === PHASES.GAME_OVER
      ) {
        p2pSession.hostConfig.firstPlayer = els.optRandomFirst.checked
          ? Math.random() < 0.5
            ? 1
            : 2
          : p2pSession.hostConfig.firstPlayer === 1
            ? 2
            : 1;
        p2p.send({ type: 'MATCH_CONFIG', config: p2pSession.hostConfig });
        startP2PMatchFromConfig(p2pSession.hostConfig);
        return;
      }

      if (msg.type === 'PEER_LEFT' && game.isP2PMode()) {
        p2pSession.disconnectedMsg = 'Opponent left for Match Setup';
        p2pSession.awaitingResult = false;
        renderAll();
      }
    });
  }

  document.querySelectorAll('.diff-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedDifficulty = btn.dataset.diff;
      syncModeUI();
    });
  });

  els.setupForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (selectedMode === 'p2p') {
      if (!p2p || !p2pModal) return;
      const myName = (els.inputP1Name.value || '').trim() || (selectedP2PRole === 'host' ? 'Player 1' : 'Player 2');
      if (selectedP2PRole === 'host') {
        const hostConfig = {
          p1Name: myName,
          p2Name: 'Player 2',
          allowTouching: !els.optNoTouching.checked,
          bonusTurnOnHit: els.optBonusTurn.checked,
          firstPlayer: els.optRandomFirst.checked ? (Math.random() < 0.5 ? 1 : 2) : 1
        };
        p2pSession = {
          role: 'host',
          localPlayerId: 1,
          remotePlayerId: 2,
          hostConfig,
          localLocked: false,
          remoteReady: false,
          localPlacements: null,
          localSalt: null,
          remoteCommitHash: null,
          commitVerified: null,
          awaitingResult: false,
          disconnectedMsg: null
        };
        p2pModal.openHost({
          p2p,
          localName: myName,
          onConnected: ({ peerName }) => {
            if (peerName) p2pSession.hostConfig.p2Name = peerName;
          },
          onCancel: () => {
            p2pSession = null;
          }
        });
      } else {
        p2pSession = {
          role: 'guest',
          localPlayerId: 2,
          remotePlayerId: 1,
          hostConfig: null,
          localLocked: false,
          remoteReady: false,
          localPlacements: null,
          localSalt: null,
          remoteCommitHash: null,
          commitVerified: null,
          awaitingResult: false,
          disconnectedMsg: null
        };
        p2pModal.openJoin({
          p2p,
          localName: myName,
          onConnected: () => {
            p2p.send({ type: 'GUEST_HELLO', name: myName });
          },
          onCancel: () => {
            p2pSession = null;
          }
        });
      }
      return;
    }

    matchGeneration++;
    cancelCpuTurn();
    cannonFX.cancel();
    hideSunkPopup();
    lastTurnWasBonus = false;
    game.startNewMatch({
      mode: selectedMode,
      cpuDifficulty: selectedDifficulty,
      p1Name: els.inputP1Name.value,
      p2Name: els.inputP2Name.value,
      allowTouching: !els.optNoTouching.checked,
      randomFirstPlayer: els.optRandomFirst.checked,
      bonusTurnOnHit: els.optBonusTurn.checked,
      confirmToFire: Boolean(els.optConfirmFire && els.optConfirmFire.checked)
    });
    activeDraft =
      game.state.phase === PHASES.P1_DEPLOY
        ? Placement.createPlacementDraft({ allowTouching: game.state.options.allowTouching })
        : null;
    focusedPlacedShipId = null;
    hoverCoord = null;
    renderAll();
  });

  els.btnCurtainReady.addEventListener('click', () => {
    const pid = game.state.phase === PHASES.P1_CURTAIN ? 1 : 2;
    if (game.openDeployment(pid)) {
      activeDraft = Placement.createPlacementDraft({
        allowTouching: game.state.options.allowTouching
      });
      focusedPlacedShipId = null;
      hoverCoord = null;
      renderAll();
    }
  });

  els.btnRotate.addEventListener('click', () => {
    if (!activeDraft) return;
    const pid = game.state.phase === PHASES.P1_DEPLOY ? 1 : 2;
    if (!activeDraft.getSelectedShipId() && focusedPlacedShipId) {
      const res = activeDraft.rotateShipInPlace(focusedPlacedShipId);
      if (res.ok) {
        Audio.playRotate();
        renderDeployState(pid);
      }
      return;
    }
    activeDraft.toggleOrientation();
    Audio.playRotate();
    renderDeployDock(pid);
    renderGhostPreview();
  });

  els.btnRandomize.addEventListener('click', () => {
    if (!activeDraft) return;
    const pid = game.state.phase === PHASES.P1_DEPLOY ? 1 : 2;
    activeDraft.randomize();
    focusedPlacedShipId = Rules.FLEET[0].id;
    Audio.playPlace();
    renderDeployState(pid);
  });

  els.btnClear.addEventListener('click', () => {
    if (!activeDraft) return;
    const pid = game.state.phase === PHASES.P1_DEPLOY ? 1 : 2;
    activeDraft.clear();
    focusedPlacedShipId = null;
    Audio.playRotate();
    renderDeployState(pid);
  });

  els.btnConfirmFleet.addEventListener('click', () => {
    if (!activeDraft || !activeDraft.isComplete()) return;
    const pid = game.state.phase === PHASES.P1_DEPLOY ? 1 : 2;
    const lockedPlacements = activeDraft.getPlacements();
    activeDraft = null;
    hoverCoord = null;

    if (game.isP2PMode() && p2pSession) {
      game.lockFleet(pid, lockedPlacements);
      p2pSession.localLocked = true;
      p2pSession.localPlacements = lockedPlacements;
      p2pSession.localSalt = P2PRTC ? P2PRTC.randomSalt() : '0';
      const commitHash = P2PRTC ? P2PRTC.computeFleetCommit(lockedPlacements, p2pSession.localSalt) : '';
      if (p2p) p2p.send({ type: 'FLEET_READY', commitHash });
      if (p2pSession.remoteReady) {
        game.startP2PBattle();
      }
      Audio.playPlace();
      renderAll();
      return;
    }

    if (game.isCpuMode() && pid === 1) {
      game.lockFleet(1, lockedPlacements);
      const cpuFleet = Placement.generateRandomFleet({
        allowTouching: game.state.options.allowTouching
      });
      game.lockFleet(2, cpuFleet);
      Audio.playPlace();
      renderAll();
      return;
    }

    // 2-Player mode: wipe visible ships immediately before transitioning to privacy curtain
    clearBoardVisuals(pid);
    game.lockFleet(pid, lockedPlacements);
    Audio.playPlace();
    renderAll();
  });

  // Keyboard shortcuts during deployment: H = Horizontal, V = Vertical, R = Toggle
  document.addEventListener('keydown', (ev) => {
    if (ev.target && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA')) {
      return;
    }

    const key = ev.key.toLowerCase();
    if (key === 'escape') {
      els.rulesModal.classList.add('hidden');
      if (els.mobileMenuModal) els.mobileMenuModal.classList.add('hidden');
      els.themePopover.classList.add('hidden');
      els.btnTheme.setAttribute('aria-expanded', 'false');
      hideSunkPopup();
      return;
    }

    const isDeploying =
      activeDraft &&
      (game.state.phase === PHASES.P1_DEPLOY || game.state.phase === PHASES.P2_DEPLOY);
    if (!isDeploying) return;

    const pid = game.state.phase === PHASES.P1_DEPLOY ? 1 : 2;
    if (key === 'r') {
      activeDraft.toggleOrientation();
      Audio.playRotate();
      renderDeployDock(pid);
      renderGhostPreview();
    } else if (key === 'h') {
      if (activeDraft.getOrientation() !== 'H') {
        activeDraft.setOrientation('H');
        Audio.playRotate();
        renderDeployDock(pid);
        renderGhostPreview();
      }
    } else if (key === 'v') {
      if (activeDraft.getOrientation() !== 'V') {
        activeDraft.setOrientation('V');
        Audio.playRotate();
        renderDeployDock(pid);
        renderGhostPreview();
      }
    }
  });

  els.btnCloseSunkPopup.addEventListener('click', hideSunkPopup);

  document.querySelectorAll('.cannon-opt-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyFleetStyle(btn.dataset.cannon, true);
    });
  });

  els.btnTheme.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const isHidden = els.themePopover.classList.toggle('hidden');
    els.btnTheme.setAttribute('aria-expanded', String(!isHidden));
  });

  document.addEventListener('click', (ev) => {
    if (
      !els.themePopover.classList.contains('hidden') &&
      !els.themePopover.contains(ev.target) &&
      !els.btnTheme.contains(ev.target)
    ) {
      els.themePopover.classList.add('hidden');
      els.btnTheme.setAttribute('aria-expanded', 'false');
    }
  });

  els.btnSound.addEventListener('click', () => {
    Audio.toggleMute();
    syncSoundButton();
  });

  els.btnRules.addEventListener('click', () => {
    updateRulesSummary();
    els.rulesModal.classList.remove('hidden');
  });

  els.rulesOptBonusTurn.addEventListener('change', () => {
    const enabled = els.rulesOptBonusTurn.checked;
    game.setBonusTurnOnHit(enabled);
    els.optBonusTurn.checked = enabled;
    if (!enabled) {
      cannonFX.clearParked();
    }
    updateRulesSummary();
  });

  if (els.rulesOptConfirmFire) {
    els.rulesOptConfirmFire.addEventListener('change', () => {
      const enabled = els.rulesOptConfirmFire.checked;
      game.setConfirmToFire(enabled);
      if (els.optConfirmFire) els.optConfirmFire.checked = enabled;
      if (!enabled) clearAimedTarget();
      updateRulesSummary();
      renderAll();
    });
  }

  const triggerConfirmedFire = () => {
    if (
      aimedTarget &&
      game.state.phase === PHASES.BATTLE_TURN &&
      game.isLocalTurn() &&
      game.canFireAt(aimedTarget.defenderId, aimedTarget.row, aimedTarget.col)
    ) {
      handleFireShot(aimedTarget.defenderId, aimedTarget.row, aimedTarget.col);
    }
  };

  if (els.btnMobileFire) els.btnMobileFire.addEventListener('click', triggerConfirmedFire);
  if (els.btnDesktopFire) els.btnDesktopFire.addEventListener('click', triggerConfirmedFire);

  if (els.btnMobileMenu) {
    els.btnMobileMenu.addEventListener('click', () => {
      els.mobileMenuModal.classList.remove('hidden');
    });
  }
  if (els.btnCloseMobileMenu) {
    els.btnCloseMobileMenu.addEventListener('click', () => {
      els.mobileMenuModal.classList.add('hidden');
    });
  }
  if (els.mobileMenuModal) {
    els.mobileMenuModal.addEventListener('click', (ev) => {
      if (ev.target === els.mobileMenuModal) {
        els.mobileMenuModal.classList.add('hidden');
      }
    });
  }
  if (els.btnMobileSound) {
    els.btnMobileSound.addEventListener('click', () => {
      Audio.toggleMute();
      syncSoundButton();
    });
  }
  if (els.btnMobileRules) {
    els.btnMobileRules.addEventListener('click', () => {
      els.mobileMenuModal.classList.add('hidden');
      updateRulesSummary();
      els.rulesModal.classList.remove('hidden');
    });
  }
  if (els.btnMobileNewGame) {
    els.btnMobileNewGame.addEventListener('click', () => {
      els.mobileMenuModal.classList.add('hidden');
      openNewMatchMenu();
    });
  }
  if (els.btnMobileVictory) {
    els.btnMobileVictory.addEventListener('click', () => {
      if (game.state.phase === PHASES.GAME_OVER) {
        els.victoryModal.classList.remove('hidden');
      }
    });
  }

  [els.optBonusTurn, els.optNoTouching, els.optRandomFirst, els.optConfirmFire].forEach((input) => {
    if (input) input.addEventListener('change', updateSetupOptionSummary);
  });

  if (mobilePortraitMQ && mobilePortraitMQ.addEventListener) {
    mobilePortraitMQ.addEventListener('change', () => {
      syncViewportLayoutClasses();
      syncSetupCollapsibles();
      cannonFX.resize();
      renderAll();
    });
  }

  window.addEventListener('resize', () => {
    syncViewportLayoutClasses();
  });

  if (window.visualViewport && window.visualViewport.addEventListener) {
    window.visualViewport.addEventListener('resize', () => {
      syncViewportLayoutClasses();
    });
  }

  els.btnCloseRules.addEventListener('click', () => {
    els.rulesModal.classList.add('hidden');
  });

  els.btnCloseRulesBottom.addEventListener('click', () => {
    els.rulesModal.classList.add('hidden');
  });

  els.rulesModal.addEventListener('click', (ev) => {
    if (ev.target === els.rulesModal) {
      els.rulesModal.classList.add('hidden');
    }
  });

  function openNewMatchMenu() {
    matchGeneration++;
    cancelCpuTurn();
    cannonFX.cancel();
    if (p2p) {
      if (p2p.isConnected()) p2p.send({ type: 'PEER_LEFT' });
      p2p.close();
    }
    p2pSession = null;
    hideSunkPopup();
    clearAimedTarget();
    els.victoryModal.classList.add('hidden');
    if (els.mobileMenuModal) els.mobileMenuModal.classList.add('hidden');
    lastTurnWasBonus = false;
    activeDraft = null;
    focusedPlacedShipId = null;
    dragShipId = null;
    touchDrag = null;
    dockTouchDrag = null;
    hoverCoord = null;
    game.returnToTitle();
    syncSetupCollapsibles();
    renderAll();
  }

  els.btnNewGame.addEventListener('click', openNewMatchMenu);
  if (els.btnDeployMenu) els.btnDeployMenu.addEventListener('click', openNewMatchMenu);
  if (els.btnCurtainMenu) els.btnCurtainMenu.addEventListener('click', openNewMatchMenu);

  els.btnInspectBoards.addEventListener('click', () => {
    els.victoryModal.classList.add('hidden');
  });

  els.btnShowVictory.addEventListener('click', () => {
    if (game.state.phase === PHASES.GAME_OVER) {
      els.victoryModal.classList.remove('hidden');
    }
  });

  els.btnPlayAgain.addEventListener('click', () => {
    // Reuse live Wi-Fi P2P link for instant rematches without re-scanning QR codes!
    if (game.isP2PMode() && p2p && p2p.isConnected() && p2pSession) {
      if (p2pSession.role === 'host') {
        p2pSession.hostConfig.firstPlayer = els.optRandomFirst.checked
          ? Math.random() < 0.5
            ? 1
            : 2
          : p2pSession.hostConfig.firstPlayer === 1
            ? 2
            : 1;
        if (p2p.send({ type: 'MATCH_CONFIG', config: p2pSession.hostConfig })) {
          startP2PMatchFromConfig(p2pSession.hostConfig);
          return;
        }
      } else if (p2p.send({ type: 'REMATCH' })) {
        els.btnPlayAgain.textContent = 'Starting rematch…';
        els.btnPlayAgain.disabled = true;
        return;
      }
    }
    openNewMatchMenu();
  });

  // Initialize boards and render initial state
  if (els.appVersion) {
    els.appVersion.textContent = APP_VERSION;
  }
  syncViewportLayoutClasses();
  syncSetupCollapsibles();
  buildBoardDOM(1);
  buildBoardDOM(2);
  bindSeaEvents(1);
  bindSeaEvents(2);
  syncModeUI();
  updateSetupOptionSummary();
  initTheme();
  initFleetStyle();
  syncSoundButton();
  renderAll();

  // Register offline PWA Service Worker with updateViaCache:'none' + auto-reload on new version
  if (
    'serviceWorker' in navigator &&
    (location.protocol === 'https:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1')
  ) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let swReloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || swReloading) return;
      swReloading = true;
      location.reload();
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch(() => {});
    });
  }
})(window);
