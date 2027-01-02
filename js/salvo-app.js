(function (global) {
  'use strict';

  const {
    SalvoRules,
    SalvoPlacement,
    SalvoState,
    SalvoAI,
    SalvoShipsSVG,
    SalvoSeaFX,
    Audio,
    CannonFX,
    P2PRTC,
    P2PUI
  } = global.Battleship;
  const { PHASES } = SalvoState;

  const APP_VERSION = '20270102.6';
  const THEME_STORAGE_KEY = 'battleships_theme_v2';
  const ERA_STORAGE_KEY = 'battleships_fleet_style';

  const mobilePortraitMQ =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(orientation: portrait) and (max-width: 900px)')
      : { matches: false, addEventListener: null };

  function isMobilePortrait() {
    return Boolean(mobilePortraitMQ && mobilePortraitMQ.matches);
  }

  const game = SalvoState.createSalvoGameState();
  const cannonFX = CannonFX.createCannonController(document.getElementById('fx-canvas'));
  const p2p = P2PRTC ? P2PRTC.createP2PController() : null;
  const p2pModal = P2PUI ? P2PUI.createP2PPairingModal({ edition: 'salvo' }) : null;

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
  let activeFleetStyle = 'classic';
  let selectedMode = 'pvp';
  let selectedP2PRole = 'host'; // 'host' | 'join'
  let p2pSession = null;
  let selectedDifficulty = 'medium';
  let selectedSalvoMode = 'weighted';
  let selectedSalvoScale = 3;

  let activeDraft = null;
  let focusedPlacedShipId = null;
  let hoverCoord = null; // { playerId, row, col }
  let dragShipId = null;
  let dragGrabOffset = { dr: 0, dc: 0 };
  let touchDrag = null;
  let dockTouchDrag = null;
  let salvoAim = null; // { playerId, startRow, startCol, curRow, curCol, movingPin, pinNum, moved }
  let lastHoverAimKey = null;
  let suppressRotateClickUntil = 0;
  let suppressAimClickUntil = 0;

  let mobilePeekingOwnSea = false;
  let mobilePeekingEnemySea = false;
  let mobileGameOverSea = 2;
  let sunkPopupTimer = null;
  let cpuTurnTimer = null;
  let matchGeneration = 0;

  // Cached DOM references
  const els = {
    turnBanner: document.getElementById('turn-banner'),
    turnBadge: document.getElementById('turn-badge'),
    turnInstruction: document.getElementById('turn-instruction'),
    salvoPlotPill: document.getElementById('salvo-plot-pill'),
    btnClearSalvo: document.getElementById('btn-clear-salvo'),
    btnFireSalvo: document.getElementById('btn-fire-salvo'),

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

    mobileSalvoBar: document.getElementById('mobile-salvo-bar'),
    mobileTurnBadge: document.getElementById('mobile-turn-badge'),
    mobileTurnText: document.getElementById('mobile-turn-text'),
    mobilePlotPill: document.getElementById('mobile-plot-pill'),
    btnMobilePeek: document.getElementById('btn-mobile-peek'),
    btnMobileClear: document.getElementById('btn-mobile-clear'),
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
    aimLayers: {
      1: document.getElementById('aim-1'),
      2: document.getElementById('aim-2')
    },
    pegsLayers: {
      1: document.getElementById('pegs-1'),
      2: document.getElementById('pegs-2')
    },
    plotsLayers: {
      1: document.getElementById('plots-1'),
      2: document.getElementById('plots-2')
    },
    fleetStrips: {
      1: document.getElementById('fleet-strip-1'),
      2: document.getElementById('fleet-strip-2')
    },
    seaFxCanvases: {
      1: document.getElementById('sea-fx-1'),
      2: document.getElementById('sea-fx-2')
    },
    fireFxCanvases: {
      1: document.getElementById('fire-fx-1'),
      2: document.getElementById('fire-fx-2')
    },

    firingFleetStrip: document.getElementById('firing-fleet-strip'),
    firingFleetLabel: document.getElementById('firing-fleet-label'),
    firingFleetCounter: document.getElementById('firing-fleet-counter'),
    firingFleetShips: document.getElementById('firing-fleet-ships'),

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
    sunkPopupEyebrow: document.getElementById('sunk-popup-eyebrow'),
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
    btnStartMatch: document.getElementById('btn-start-match'),
    cpuDifficultySection: document.getElementById('cpu-difficulty-section'),
    nameInputsRow: document.getElementById('name-inputs-row'),
    labelP1Name: document.getElementById('label-p1-name'),
    fieldP2Name: document.getElementById('field-p2-name'),
    inputP1Name: document.getElementById('input-p1-name'),
    inputP2Name: document.getElementById('input-p2-name'),
    optAllowTouching: document.getElementById('opt-allow-touching'),
    optRandomFirst: document.getElementById('opt-random-first'),
    detailsSalvoOptions: document.getElementById('details-salvo-options'),
    summarySalvoOptions: document.getElementById('summary-salvo-options'),
    detailsColorPalette: document.getElementById('details-color-palette'),
    summaryColorPalette: document.getElementById('summary-color-palette'),
    salvoBudgetPreview: document.getElementById('salvo-budget-preview'),
    salvoScalePills: document.getElementById('salvo-scale-pills'),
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
    btnCloseRules: document.getElementById('btn-close-rules'),
    btnCloseRulesBottom: document.getElementById('btn-close-rules-bottom'),

    victoryModal: document.getElementById('victory-modal'),
    victoryHeading: document.getElementById('victory-heading'),
    victorySub: document.getElementById('victory-sub'),
    victoryStats: document.getElementById('victory-stats'),
    btnInspectBoards: document.getElementById('btn-inspect-boards'),
    btnPlayAgain: document.getElementById('btn-play-again')
  };

  function getDisplayShipName(shipId) {
    return SalvoRules.getShipName(shipId, activeFleetStyle);
  }

  function formatShapeLabel(spec) {
    if (spec.shape === 'rect2x5') return '2×5';
    if (spec.shape === 't5') return 'T-5';
    if (spec.shape === 'l4') return 'L-4';
    return `${spec.cellsCount} sq`;
  }

  function updateSalvoPreviewUI() {
    const opts = { salvoMode: selectedSalvoMode, salvoScale: selectedSalvoScale };
    const perShip = SalvoRules.FLEET.map((s) => SalvoRules.computeShipShots(s.id, opts));
    const maxShots = perShip.reduce((a, b) => a + b, 0);

    if (els.salvoBudgetPreview) {
      els.salvoBudgetPreview.textContent =
        selectedSalvoMode === 'weighted'
          ? `Max ${maxShots} shots (${perShip.join('·')})`
          : `Max ${maxShots} shots (${selectedSalvoScale} per ship)`;
    }

    if (els.summarySalvoOptions) {
      const modeShort = selectedSalvoMode === 'weighted' ? 'Weighted' : 'Uniform';
      els.summarySalvoOptions.textContent = `${modeShort} • Scale ${selectedSalvoScale} (${maxShots} shots)`;
    }
  }

  function syncFleetNamesUI() {
    const preview = SalvoRules.FLEET.map((s) => `${getDisplayShipName(s.id)} (${formatShapeLabel(s)})`).join(' • ');
    if (els.setupFleetNames) els.setupFleetNames.textContent = preview;
    if (els.rulesFleetNames) {
      els.rulesFleetNames.textContent = SalvoRules.FLEET.map(
        (s) => `${getDisplayShipName(s.id)} (${formatShapeLabel(s)}, ${s.cellsCount} sq)`
      ).join(', ');
    }
  }

  /* ========================================================================
     1. Build Static 20x20 Grid DOMs & Palette Controls
     ======================================================================== */

  // O(1) cached 20x20 board DOM references (eliminates 400-cell getElementById scans mid-barrage!)
  const cellElements = { 1: [], 2: [] };
  const pegSlotElements = { 1: [], 2: [] };
  const plotPinElements = { 1: new Map(), 2: new Map() };

  function buildBoardDOM(playerId) {
    const colH = els.colHeaders[playerId];
    const rowH = els.rowHeaders[playerId];
    const cellsLayer = els.cellsLayers[playerId];
    const pegsLayer = els.pegsLayers[playerId];

    colH.innerHTML = '<span></span>';
    SalvoRules.COL_LABELS.forEach((lbl) => {
      const span = document.createElement('span');
      span.className = 'coord-label';
      span.textContent = lbl;
      colH.appendChild(span);
    });

    rowH.innerHTML = '';
    SalvoRules.ROW_LABELS.forEach((lbl) => {
      const span = document.createElement('span');
      span.className = 'coord-label';
      span.textContent = lbl;
      rowH.appendChild(span);
    });

    const cellsFrag = document.createDocumentFragment();
    const pegsFrag = document.createDocumentFragment();
    cellElements[playerId] = [];
    pegSlotElements[playerId] = [];

    for (let r = 0; r < SalvoRules.BOARD_SIZE; r++) {
      cellElements[playerId][r] = [];
      pegSlotElements[playerId][r] = [];
      for (let c = 0; c < SalvoRules.BOARD_SIZE; c++) {
        const cell = document.createElement('div');
        cell.className = 'sea-cell cell-open';
        if ((c + 1) % 5 === 0 && c < SalvoRules.BOARD_SIZE - 1) cell.classList.add('quad-right');
        if ((r + 1) % 5 === 0 && r < SalvoRules.BOARD_SIZE - 1) cell.classList.add('quad-bottom');
        cell.dataset.player = String(playerId);
        cell.dataset.row = String(r);
        cell.dataset.col = String(c);
        cell.setAttribute('role', 'gridcell');
        cell.setAttribute('aria-label', `${SalvoRules.coordLabel(r, c)}`);
        cellsFrag.appendChild(cell);
        cellElements[playerId][r][c] = cell;

        const slot = document.createElement('div');
        slot.className = 'peg-slot';
        slot.id = `peg-${playerId}-${r}-${c}`;
        pegsFrag.appendChild(slot);
        pegSlotElements[playerId][r][c] = slot;
      }
    }

    cellsLayer.innerHTML = '';
    cellsLayer.appendChild(cellsFrag);
    pegsLayer.innerHTML = '';
    pegsLayer.appendChild(pegsFrag);
  }

  function syncThemeButtonLabel() {
    const valid = THEMES.find((t) => t.id === activeTheme) || THEMES[0];
    const eraName = activeFleetStyle === 'modern' ? 'Modern' : 'Classic';
    const eraIcon = activeFleetStyle === 'modern' ? '🚢' : '⛵';
    if (els.themeEraIcon) els.themeEraIcon.textContent = eraIcon;
    if (els.themeLabel) els.themeLabel.textContent = `${eraName} · ${valid.name}`;
  }

  function buildThemeControls() {
    if (els.themePopoverList) {
      els.themePopoverList.innerHTML = '';
      THEMES.forEach((t) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'theme-option';
        btn.dataset.themeId = t.id;
        btn.setAttribute('role', 'menuitemradio');
        btn.innerHTML = `
          <span class="theme-option-left">
            <span class="theme-swatch" style="background:${t.swatch}"></span>
            <span>${t.name}</span>
          </span>
          <span class="theme-check"></span>
        `;
        btn.addEventListener('click', () => {
          applyTheme(t.id, true);
          closeThemePopover();
        });
        els.themePopoverList.appendChild(btn);
      });
    }

    [els.setupThemeGrid, els.mobileThemeGrid].forEach((grid) => {
      if (!grid) return;
      grid.innerHTML = '';
      THEMES.forEach((t) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'setup-theme-chip';
        btn.dataset.themeId = t.id;
        btn.setAttribute('role', 'radio');
        btn.innerHTML = `<span class="theme-swatch" style="background:${t.swatch}"></span><span>${t.name}</span>`;
        btn.addEventListener('click', () => applyTheme(t.id, true));
        grid.appendChild(btn);
      });
    });
  }

  function applyTheme(themeId, persist) {
    const valid = THEMES.find((t) => t.id === themeId) || THEMES[0];
    activeTheme = valid.id;
    document.body.dataset.theme = valid.id;
    syncThemeButtonLabel();
    if (els.summaryColorPalette) els.summaryColorPalette.textContent = valid.name;

    document.querySelectorAll('.theme-option, .setup-theme-chip').forEach((btn) => {
      const isActive = btn.dataset.themeId === valid.id;
      btn.classList.toggle('theme-option--active', isActive && btn.classList.contains('theme-option'));
      btn.classList.toggle('setup-theme-chip--active', isActive && btn.classList.contains('setup-theme-chip'));
      btn.setAttribute('aria-checked', String(isActive));
      const checkEl = btn.querySelector('.theme-check');
      if (checkEl) checkEl.textContent = isActive ? '✓' : '';
    });

    if (persist) {
      try {
        localStorage.setItem(THEME_STORAGE_KEY, valid.id);
      } catch (_) {}
    }
  }

  function applyFleetStyle(style, persist) {
    const valid = style === 'modern' ? 'modern' : 'classic';
    activeFleetStyle = valid;
    cannonFX.setCannonStyle(valid);
    if (Audio && typeof Audio.setStyle === 'function') {
      Audio.setStyle(valid);
    }
    if (seaFX && typeof seaFX.setStyle === 'function') {
      seaFX.setStyle(valid);
    }

    document.querySelectorAll('.cannon-opt-btn').forEach((btn) => {
      const isActive = btn.dataset.cannon === valid;
      btn.classList.toggle('cannon-opt-btn--active', isActive);
      btn.setAttribute('aria-checked', String(isActive));
    });

    syncThemeButtonLabel();
    syncFleetNamesUI();
    if (game.state.phase !== PHASES.TITLE) {
      renderAll();
    }

    if (persist) {
      try {
        localStorage.setItem(ERA_STORAGE_KEY, valid);
      } catch (_) {}
    }
  }

  function closeThemePopover() {
    if (els.themePopover) els.themePopover.classList.add('hidden');
    if (els.btnTheme) els.btnTheme.setAttribute('aria-expanded', 'false');
  }

  function syncSoundButton() {
    const muted = Audio.isMuted();
    if (els.soundIcon) els.soundIcon.textContent = muted ? '🔇' : '🔊';
    if (els.soundLabel) els.soundLabel.textContent = muted ? 'SFX Off' : 'SFX On';
    if (els.btnMobileSound) els.btnMobileSound.textContent = muted ? '🔇 SFX Off' : '🔊 SFX On';
  }

  function syncViewportHeight() {
    const h = window.visualViewport
      ? Math.min(window.innerHeight, window.visualViewport.height)
      : window.innerHeight;
    document.documentElement.style.setProperty('--app-vh', `${Math.round(h)}px`);
  }

  function syncSetupCollapsibles() {
    const collapse = isMobilePortrait();
    if (els.detailsSalvoOptions) els.detailsSalvoOptions.open = !collapse;
    if (els.detailsColorPalette) els.detailsColorPalette.open = !collapse;
  }

  /* ========================================================================
     2. Rendering: 20x20 Seas, Non-Linear Ships, Flames, Pegs, Plot Pins
     ======================================================================== */

  function renderShipsForPlayer(playerId) {
    const layer = els.shipsLayers[playerId];
    layer.innerHTML = '';

    const phase = game.state.phase;
    const isDeployingThis =
      (phase === PHASES.P1_DEPLOY && playerId === 1) ||
      (phase === PHASES.P2_DEPLOY && playerId === 2);
    const isRevealAll = phase === PHASES.GAME_OVER;
    const isCpuOwnSea =
      game.isCpuMode() &&
      playerId === 1 &&
      (phase === PHASES.SALVO_PLOT || phase === PHASES.BARRAGE_ANIMATING);
    const isP2POwnSea =
      game.isP2PMode() &&
      playerId === game.getLocalPlayerId() &&
      (phase === PHASES.WAITING_OPPONENT ||
        phase === PHASES.SALVO_PLOT ||
        phase === PHASES.BARRAGE_ANIMATING);

    let shipsToShow = [];
    if (isDeployingThis && activeDraft) {
      shipsToShow = activeDraft.getPlacements().map((p) => ({ ...p, sunk: false }));
    } else if (isRevealAll) {
      shipsToShow = game.state.players[playerId].ships.filter(
        (s) => !s.hidden && s.cells && s.cells.length > 0
      );
    } else if (isCpuOwnSea || isP2POwnSea) {
      shipsToShow = game.state.players[playerId].ships;
    } else if (phase === PHASES.SALVO_PLOT || phase === PHASES.BARRAGE_ANIMATING) {
      shipsToShow = game.state.players[playerId].ships.filter(
        (s) => s.sunk && !s.hidden && s.cells && s.cells.length > 0
      );
    }

    shipsToShow.forEach((ship) => {
      const bounds = SalvoRules.getRotationBounds(ship.shipId, ship.rotation);
      const offsets = SalvoRules.getRotationOffsets(ship.shipId, ship.rotation);

      const div = document.createElement('div');
      div.className = 'placed-ship';
      if (ship.sunk) div.classList.add('placed-ship--sunk');
      div.dataset.shipId = ship.shipId;
      div.style.left = `${ship.col * 5}%`;
      div.style.top = `${ship.row * 5}%`;
      div.style.width = `${bounds.cols * 5}%`;
      div.style.height = `${bounds.rows * 5}%`;

      const svgMarkup = SalvoShipsSVG.getShipSVG(ship.shipId, ship.rotation, {
        sunk: ship.sunk,
        style: activeFleetStyle,
        playerId
      });
      div.innerHTML = svgMarkup;

      if (isDeployingThis) {
        // Position centered rotate button at centroid of occupied offsets so it always sits on the hull
        let sumC = 0;
        let sumR = 0;
        for (let i = 0; i < offsets.length; i++) {
          sumC += offsets[i].dc + 0.5;
          sumR += offsets[i].dr + 0.5;
        }
        const cxPct = ((sumC / offsets.length) / bounds.cols) * 100;
        const cyPct = ((sumR / offsets.length) / bounds.rows) * 100;

        const rotBtn = document.createElement('button');
        rotBtn.type = 'button';
        rotBtn.className = 'ship-rotate-btn';
        rotBtn.style.left = `${cxPct}%`;
        rotBtn.style.top = `${cyPct}%`;
        if (focusedPlacedShipId === ship.shipId) {
          rotBtn.classList.add('ship-rotate-btn--focused');
        }
        rotBtn.dataset.shipId = ship.shipId;
        rotBtn.setAttribute('aria-label', `Rotate ${getDisplayShipName(ship.shipId)}`);
        rotBtn.textContent = '↻';
        rotBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (Date.now() < suppressRotateClickUntil) return;
          handleInPlaceRotate(playerId, ship.shipId);
        });
        div.appendChild(rotBtn);
      }

      layer.appendChild(div);
    });
  }

  function renderSinglePeg(playerId, row, col, isSunkCell) {
    const player = game.state.players[playerId];
    const val = player.shotsReceived[row][col];
    const slot = pegSlotElements[playerId][row] && pegSlotElements[playerId][row][col];
    const cellEl = cellElements[playerId][row] && cellElements[playerId][row][col];
    if (!slot || !cellEl) return;

    if (val === null) {
      if (slot.firstChild) slot.innerHTML = '';
      delete slot.dataset.pegState;
      slot.classList.remove('peg-slot--sunk-fire');
      cellEl.classList.add('cell-open');
      cellEl.classList.remove('cell-targeted');
    } else if (val === 'hit') {
      const wantState = isSunkCell ? 'hit-sunk' : 'hit';
      if (slot.dataset.pegState !== wantState) {
        slot.dataset.pegState = wantState;
        if (!slot.firstChild) {
          slot.innerHTML = '<span class="peg peg--hit"></span>';
        }
      }
      slot.classList.toggle('peg-slot--sunk-fire', Boolean(isSunkCell));
      cellEl.classList.remove('cell-open');
      cellEl.classList.add('cell-targeted');
      if (fireFX) fireFX.addFlame(playerId, row, col, Boolean(isSunkCell));
    } else {
      if (slot.dataset.pegState !== 'miss') {
        slot.dataset.pegState = 'miss';
        slot.innerHTML = '<span class="peg peg--miss"></span>';
      }
      slot.classList.remove('peg-slot--sunk-fire');
      cellEl.classList.remove('cell-open');
      cellEl.classList.add('cell-targeted');
    }
  }

  function renderPegsForPlayer(playerId) {
    const player = game.state.players[playerId];
    const shots = player.shotsReceived;
    const activeFlames = [];

    // Build sunk-cell lookup so flames roar extra tall & bright on sunk vessels
    const sunkCellKeys = new Set();
    for (let si = 0; si < player.ships.length; si++) {
      const sh = player.ships[si];
      if (!sh.sunk) continue;
      for (let ci = 0; ci < sh.cells.length; ci++) {
        sunkCellKeys.add(`${sh.cells[ci].row},${sh.cells[ci].col}`);
      }
    }

    for (let r = 0; r < SalvoRules.BOARD_SIZE; r++) {
      for (let c = 0; c < SalvoRules.BOARD_SIZE; c++) {
        const val = shots[r][c];
        const slot = pegSlotElements[playerId][r] && pegSlotElements[playerId][r][c];
        const cellEl = cellElements[playerId][r] && cellElements[playerId][r][c];
        if (!slot || !cellEl) continue;

        if (val === null) {
          if (slot.firstChild) slot.innerHTML = '';
          delete slot.dataset.pegState;
          slot.classList.remove('peg-slot--sunk-fire');
          cellEl.classList.add('cell-open');
          cellEl.classList.remove('cell-targeted');
        } else if (val === 'hit') {
          const isSunkCell = sunkCellKeys.has(`${r},${c}`);
          const wantState = isSunkCell ? 'hit-sunk' : 'hit';
          if (slot.dataset.pegState !== wantState) {
            slot.dataset.pegState = wantState;
            if (!slot.firstChild) {
              slot.innerHTML = '<span class="peg peg--hit"></span>';
            }
          }
          slot.classList.toggle('peg-slot--sunk-fire', isSunkCell);
          cellEl.classList.remove('cell-open');
          cellEl.classList.add('cell-targeted');
          activeFlames.push({ row: r, col: c, sunk: isSunkCell });
        } else {
          if (slot.dataset.pegState !== 'miss') {
            slot.dataset.pegState = 'miss';
            slot.innerHTML = '<span class="peg peg--miss"></span>';
          }
          slot.classList.remove('peg-slot--sunk-fire');
          cellEl.classList.remove('cell-open');
          cellEl.classList.add('cell-targeted');
        }
      }
    }

    if (fireFX) {
      fireFX.setFlames(playerId, activeFlames);
    }
  }

  function removeSinglePlotPin(playerId, row, col) {
    const key = `${row},${col}`;
    const map = plotPinElements[playerId];
    const el = map && map.get(key);
    if (el) {
      el.remove();
      map.delete(key);
    }
  }

  function renderPlotsForPlayer(playerId) {
    const layer = els.plotsLayers[playerId];
    if (!layer) return;
    layer.innerHTML = '';
    plotPinElements[playerId].clear();

    const phase = game.state.phase;
    const defenderId = game.opponentOf(game.state.activePlayer);
    if (playerId !== defenderId) return;

    let pins = [];
    if (phase === PHASES.SALVO_PLOT) {
      pins = game.state.queuedTargets.map((t, idx) => ({ row: t.row, col: t.col, num: idx + 1 }));
    } else if (phase === PHASES.BARRAGE_ANIMATING && game.state.pendingSalvo) {
      // Keep un-impacted pins visible until their shell lands!
      pins = game.state.pendingSalvo.shots
        .filter((s) => !s.resolved)
        .map((s) => ({ row: s.row, col: s.col, num: s.index + 1 }));
    }

    if (pins.length === 0) return;

    const frag = document.createDocumentFragment();
    for (let i = 0; i < pins.length; i++) {
      const p = pins[i];
      const div = document.createElement('div');
      div.className = 'plot-pin';
      div.style.left = `${p.col * 5}%`;
      div.style.top = `${p.row * 5}%`;
      div.innerHTML = `<span class="plot-pin-badge">${p.num}</span>`;
      plotPinElements[playerId].set(`${p.row},${p.col}`, div);
      frag.appendChild(div);
    }
    layer.appendChild(frag);
  }

  function renderFleetSidebar(playerId) {
    const strip = els.fleetStrips[playerId];
    if (!strip) return;
    strip.innerHTML = '';

    const player = game.state.players[playerId];
    const shipsById = new Map(player.ships.map((s) => [s.shipId, s]));
    const isHorizontal = isMobilePortrait();

    SalvoRules.FLEET.forEach((spec) => {
      const rec = shipsById.get(spec.id);
      const isSunk = Boolean(rec && rec.sunk);
      const shots = SalvoRules.computeShipShots(spec.id, game.state.options);
      const displayName = getDisplayShipName(spec.id);
      const horizBounds = SalvoRules.getRotationBounds(spec.id, spec.rotations[0]);

      const item = document.createElement('div');
      item.className = `fleet-rail-item${isSunk ? ' fleet-rail-item--sunk' : ''}`;
      // Proportional horizontal width on mobile top bar, or proportional vertical height on desktop rail
      item.style.flex = isHorizontal
        ? `${Math.max(2, horizBounds.cols)} 1 0`
        : `${Math.max(2, Math.min(6, spec.cellsCount))} 1 0`;
      item.title = `${displayName} (${formatShapeLabel(spec)}) — ${shots} shot${shots === 1 ? '' : 's'} — ${isSunk ? 'Sunk' : 'Afloat'}`;
      item.setAttribute('aria-label', item.title);
      const shapeBadge = SalvoShipsSVG.getShapeIconSVG(spec.id, {
        sunk: isSunk,
        playerId
      });
      const shipSprite = SalvoShipsSVG.getSidebarSVG(spec.id, {
        sunk: isSunk,
        style: activeFleetStyle,
        playerId,
        horizontal: isHorizontal
      });
      item.innerHTML =
        `<div class="fleet-rail-shape" aria-hidden="true">${shapeBadge}</div>` +
        `<div class="fleet-rail-ship">${shipSprite}</div>`;
      strip.appendChild(item);
    });
  }

  function ensureAimElements(layer) {
    if (layer._aimParts) return layer._aimParts;
    const rowHl = document.createElement('div');
    rowHl.className = 'aim-row-hl';
    const colHl = document.createElement('div');
    colHl.className = 'aim-col-hl';
    const reticle = document.createElement('div');
    reticle.className = 'aim-cell-reticle';
    const tag = document.createElement('div');
    tag.className = 'aim-coord-tag hidden';
    layer.innerHTML = '';
    layer.appendChild(rowHl);
    layer.appendChild(colHl);
    layer.appendChild(reticle);
    layer.appendChild(tag);
    layer._aimParts = { rowHl, colHl, reticle, tag };
    return layer._aimParts;
  }

  function renderAimCrosshair(playerId, row, col, showTag, customLabel) {
    const layer = els.aimLayers[playerId];
    if (!layer) return;
    if (!SalvoRules.isInBounds(row, col)) {
      layer.classList.add('hidden');
      return;
    }

    const parts = ensureAimElements(layer);
    const open = game.canPlotAt(playerId, row, col);
    layer.classList.remove('hidden');
    layer.classList.toggle('aim-layer--blocked', !open);

    parts.rowHl.style.transform = `translate3d(0, ${row * 100}%, 0)`;
    parts.colHl.style.transform = `translate3d(${col * 100}%, 0, 0)`;
    parts.reticle.style.transform = `translate3d(${col * 100}%, ${row * 100}%, 0)`;

    if (showTag) {
      const coord = SalvoRules.coordLabel(row, col);
      parts.tag.textContent = customLabel || (open ? coord : `${coord} ✕`);
      parts.tag.classList.remove('hidden');
      const placeBelow = row < 3;
      parts.tag.classList.toggle('aim-coord-tag--below', placeBelow);
      const leftPct = Math.max(13, Math.min(87, (col + 0.5) * 5));
      parts.tag.style.left = `${leftPct}%`;
      parts.tag.style.top = placeBelow ? `${(row + 2.4) * 5}%` : `${(row - 1.4) * 5}%`;
    } else {
      parts.tag.classList.add('hidden');
    }
  }

  function clearAimCrosshairs() {
    lastHoverAimKey = null;
    [1, 2].forEach((pid) => {
      if (els.aimLayers[pid]) {
        els.aimLayers[pid].classList.add('hidden');
      }
    });
  }

  function renderGhost(playerId, preview) {
    const layer = els.ghostLayers[playerId];
    if (!layer) return;
    layer.innerHTML = '';
    if (!preview) return;

    const bounds = SalvoRules.getRotationBounds(preview.shipId, preview.rotation);
    const allInBounds = preview.cells.every((c) => SalvoRules.isInBounds(c.row, c.col));

    preview.cells.forEach((c) => {
      if (!SalvoRules.isInBounds(c.row, c.col)) return;
      const cellDiv = document.createElement('div');
      cellDiv.className = `ghost-cell${preview.valid ? '' : ' ghost-cell--invalid'}`;
      cellDiv.style.left = `${c.col * 5}%`;
      cellDiv.style.top = `${c.row * 5}%`;
      layer.appendChild(cellDiv);
    });

    if (allInBounds) {
      const shipDiv = document.createElement('div');
      shipDiv.className = `ghost-ship${preview.valid ? '' : ' ghost-ship--invalid'}`;
      shipDiv.style.left = `${preview.col * 5}%`;
      shipDiv.style.top = `${preview.row * 5}%`;
      shipDiv.style.width = `${bounds.cols * 5}%`;
      shipDiv.style.height = `${bounds.rows * 5}%`;
      shipDiv.innerHTML = SalvoShipsSVG.getShipSVG(preview.shipId, preview.rotation, {
        style: activeFleetStyle,
        playerId
      });
      layer.appendChild(shipDiv);
    }
  }

  function clearAllGhosts() {
    els.ghostLayers[1].innerHTML = '';
    els.ghostLayers[2].innerHTML = '';
  }

  function renderDeployDock() {
    if (!activeDraft) return;
    const phase = game.state.phase;
    const playerId = phase === PHASES.P1_DEPLOY ? 1 : 2;
    const player = game.state.players[playerId];
    const placements = activeDraft.getPlacements();
    const placedMap = new Map(placements.map((p) => [p.shipId, p]));
    const selectedId = activeDraft.getSelectedShipId();
    const currentRot = activeDraft.getRotation(selectedId || SalvoRules.FLEET[0].id);

    els.dockPlayerTitle.textContent = `${player.name} — Deploy 20×20 Fleet`;
    els.dockPlacedCount.textContent = `${placements.length} / ${SalvoRules.FLEET.length} Placed`;
    els.rotateLabel.textContent = SalvoRules.rotationLabel(currentRot);

    els.dockRuleNote.textContent = game.state.options.allowTouching
      ? 'House rule active: ships may touch (diagonals still cannot cross).'
      : 'Amiga rule: 1-square water gap around all ships (diagonals cannot cross).';

    els.shipDockList.innerHTML = '';
    SalvoRules.FLEET.forEach((spec) => {
      const placed = placedMap.get(spec.id);
      const isSelected = selectedId === spec.id;
      const displayName = getDisplayShipName(spec.id);
      const shots = SalvoRules.computeShipShots(spec.id, game.state.options);

      const item = document.createElement('div');
      item.className = 'dock-ship-item';
      if (isSelected) item.classList.add('dock-ship-item--selected');
      if (placed) item.classList.add('dock-ship-item--placed');
      item.draggable = true;
      item.dataset.shipId = spec.id;

      const previewRot = spec.rotations[0];
      const previewBounds = SalvoRules.getRotationBounds(spec.id, previewRot);
      const aspectRatio = previewBounds.cols / previewBounds.rows;

      item.innerHTML = `
        <div class="dock-ship-meta">
          <span class="dock-ship-name">${displayName}</span>
          <span class="dock-ship-size">${formatShapeLabel(spec)} • ${shots}sh</span>
        </div>
        <div class="dock-ship-preview">
          <div class="dock-ship-svg-box" style="aspect-ratio: ${aspectRatio};">
            ${SalvoShipsSVG.getSideProfileSVG(spec.id, { mini: true, style: activeFleetStyle, playerId })}
          </div>
        </div>
        <span class="dock-ship-status">${placed ? '✓' : isSelected ? 'Active' : 'Place'}</span>
      `;

      item.addEventListener('click', () => {
        if (placed) {
          activeDraft.removeShip(spec.id);
          focusedPlacedShipId = null;
        } else {
          activeDraft.selectShip(spec.id);
        }
        clearAllGhosts();
        renderShipsForPlayer(playerId);
        renderDeployDock();
      });

      item.addEventListener('dragstart', (e) => {
        if (placed) {
          activeDraft.removeShip(spec.id);
          renderShipsForPlayer(playerId);
        }
        activeDraft.selectShip(spec.id);
        dragShipId = spec.id;
        dragGrabOffset = { dr: 0, dc: 0 };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', spec.id);
      });

      item.addEventListener('dragend', () => {
        dragShipId = null;
        clearAllGhosts();
        renderDeployDock();
      });

      item.addEventListener(
        'touchstart',
        (e) => {
          if (!isMobilePortrait() || !e.touches || e.touches.length !== 1) return;
          const t = e.touches[0];
          dockTouchDrag = {
            playerId,
            shipId: spec.id,
            wasPlaced: Boolean(placed),
            startX: t.clientX,
            startY: t.clientY,
            moved: false,
            lastValidRow: null,
            lastValidCol: null
          };
        },
        { passive: true }
      );

      els.shipDockList.appendChild(item);
    });

    const complete = activeDraft.isComplete();
    els.btnConfirmFleet.disabled = !complete;
    els.btnConfirmFleet.textContent = game.isP2PMode()
      ? 'Confirm Fleet & Lock In →'
      : playerId === 1
        ? game.isCpuMode()
          ? 'Confirm Fleet & Start Salvo →'
          : `Confirm Fleet & Pass to ${game.state.players[2].name} →`
        : 'Confirm Fleet & Launch Salvo Battle →';
  }

  function canHumanPlotNow() {
    if (game.state.phase !== PHASES.SALVO_PLOT) return false;
    if (!game.isLocalTurn()) return false;
    if (p2pSession && (p2pSession.awaitingResult || p2pSession.disconnectedMsg)) return false;
    return true;
  }

  function sendP2PSalvoProgress() {
    if (!game.isP2PMode() || !game.isLocalTurn() || !p2p || !p2p.isConnected()) return;
    const budget = game.getSalvoBudget(game.state.activePlayer);
    const plotted = game.state.queuedTargets.length;
    p2p.send({ type: 'SALVO_PROGRESS', plotted, budget });
  }

  function renderSalvoControls() {
    const phase = game.state.phase;
    const activeId = game.state.activePlayer;
    const activeName = game.state.players[activeId].name;
    const defenderId = game.opponentOf(activeId);
    const defenderName = game.state.players[defenderId].name;
    const isPlottingHuman = canHumanPlotNow();
    const isWaitingRemoteSalvo =
      phase === PHASES.SALVO_PLOT &&
      game.isP2PMode() &&
      !game.isLocalTurn() &&
      !(p2pSession && p2pSession.disconnectedMsg);
    const budget = game.getSalvoBudget(activeId);
    const queued = game.state.queuedTargets.length;
    const remotePlotted = Math.max(
      0,
      Math.min(budget, (p2pSession && p2pSession.remotePlottedCount) || 0)
    );
    const remoteRemaining = Math.max(0, budget - remotePlotted);
    const ready = isPlottingHuman && queued === budget && budget > 0;

    // Desktop topbar controls
    els.salvoPlotPill.classList.toggle('hidden', phase !== PHASES.SALVO_PLOT && phase !== PHASES.BARRAGE_ANIMATING);
    els.btnClearSalvo.classList.toggle('hidden', !isPlottingHuman || queued === 0);
    els.btnFireSalvo.classList.toggle('hidden', !isPlottingHuman);
    els.btnFireSalvo.disabled = !ready;

    if (phase === PHASES.BARRAGE_ANIMATING && game.state.pendingSalvo) {
      const total = game.state.pendingSalvo.shots.length;
      const done = game.state.pendingSalvo.shots.filter((s) => s.resolved).length;
      els.salvoPlotPill.textContent = `Impact ${done} / ${total}`;
      els.salvoPlotPill.classList.remove('salvo-plot-pill--ready');
      els.mobilePlotPill.textContent = `${done}/${total}`;
      els.mobilePlotPill.classList.remove('salvo-plot-pill--ready');
    } else if (phase === PHASES.WAITING_OPPONENT) {
      els.mobilePlotPill.textContent = 'LOCKED';
      els.mobilePlotPill.classList.remove('salvo-plot-pill--ready');
    } else if (isWaitingRemoteSalvo) {
      const remoteFull = budget > 0 && remoteRemaining === 0;
      els.salvoPlotPill.textContent = `${remotePlotted} / ${budget}`;
      els.salvoPlotPill.classList.toggle('salvo-plot-pill--ready', remoteFull);
      els.mobilePlotPill.textContent = `${remotePlotted}/${budget}`;
      els.mobilePlotPill.classList.toggle('salvo-plot-pill--ready', remoteFull);
    } else {
      els.salvoPlotPill.textContent = `${queued} / ${budget}`;
      els.salvoPlotPill.classList.toggle('salvo-plot-pill--ready', ready);
      els.mobilePlotPill.textContent = `${queued}/${budget}`;
      els.mobilePlotPill.classList.toggle('salvo-plot-pill--ready', ready);
    }

    // Mobile portrait salvo bar controls
    els.btnMobileClear.classList.toggle('hidden', !isPlottingHuman);
    els.btnMobileClear.disabled = queued === 0;
    els.btnMobileFire.classList.toggle('hidden', !isPlottingHuman);
    els.btnMobileFire.disabled = !ready;
    els.btnMobileVictory.classList.toggle('hidden', phase !== PHASES.GAME_OVER);

    if (phase === PHASES.GAME_OVER) {
      const otherSea = mobileGameOverSea === 1 ? 2 : 1;
      els.btnMobilePeek.classList.remove('hidden');
      els.btnMobilePeek.textContent = `👁 View ${game.state.players[otherSea].name}`;
    } else if (isPlottingHuman) {
      els.btnMobilePeek.classList.remove('hidden');
      els.btnMobilePeek.textContent = mobilePeekingOwnSea ? '🎯 Target Sea' : '👁 Peek My Sea';
    } else if (isWaitingRemoteSalvo) {
      els.btnMobilePeek.classList.remove('hidden');
      els.btnMobilePeek.textContent = mobilePeekingEnemySea
        ? '🛡️ Back to My Sea'
        : `👁 View ${activeName}'s Sea`;
    } else {
      els.btnMobilePeek.classList.add('hidden');
    }

    // Mobile turn badge & text
    if (p2pSession && p2pSession.disconnectedMsg && game.isP2PMode() && phase !== PHASES.TITLE) {
      els.mobileTurnBadge.textContent = 'OFFLINE';
      els.mobileTurnText.textContent = p2pSession.disconnectedMsg;
    } else if (phase === PHASES.WAITING_OPPONENT) {
      const remoteName = game.state.players[game.opponentOf(game.getLocalPlayerId())].name;
      els.mobileTurnBadge.textContent = 'WAITING';
      els.mobileTurnText.textContent = `Waiting for ${remoteName}…`;
    } else if (phase === PHASES.SALVO_PLOT) {
      if (p2pSession && p2pSession.awaitingResult) {
        els.mobileTurnBadge.textContent = 'FIRING';
        els.mobileTurnText.textContent = 'Transmitting salvo over Wi-Fi…';
      } else if (game.isCpuTurn()) {
        els.mobileTurnBadge.textContent = 'CPU SALVO';
        els.mobileTurnText.textContent = 'Calculating barrage…';
      } else if (game.isP2PMode() && !game.isLocalTurn()) {
        els.mobileTurnBadge.textContent = `${activeName.toUpperCase()}`;
        els.mobileTurnText.textContent =
          remoteRemaining > 0
            ? `${remoteRemaining} left to plot${mobilePeekingEnemySea ? ' • Enemy Sea' : ''}`
            : `All ${budget} locked — brace!`;
      } else {
        els.mobileTurnBadge.textContent = game.isP2PMode() ? 'YOUR SALVO' : `${activeName.toUpperCase()}`;
        els.mobileTurnText.textContent = mobilePeekingOwnSea
          ? `Peeking ${activeName}'s Sea`
          : ready
            ? 'Ready — tap 🔥 FIRE!'
            : `Tap ${budget - queued} more on ${defenderName}`;
      }
    } else if (phase === PHASES.BARRAGE_ANIMATING) {
      els.mobileTurnBadge.textContent = 'BARRAGE!';
      els.mobileTurnText.textContent = `${activeName} firing salvo…`;
    } else if (phase === PHASES.GAME_OVER && game.state.winner) {
      els.mobileTurnBadge.textContent = 'VICTORY';
      els.mobileTurnText.textContent = `${game.state.players[game.state.winner].name} wins!`;
    }
  }

  function renderStageLayout() {
    const phase = game.state.phase;
    const p1 = game.state.players[1];
    const p2 = game.state.players[2];
    const activeId = game.state.activePlayer;
    const defenderId = game.opponentOf(activeId);

    // Body phase & mobile view classes
    const isDeployPhase = phase === PHASES.P1_DEPLOY || phase === PHASES.P2_DEPLOY;
    const isBattleOrEnd =
      phase === PHASES.WAITING_OPPONENT ||
      phase === PHASES.SALVO_PLOT ||
      phase === PHASES.BARRAGE_ANIMATING ||
      phase === PHASES.GAME_OVER;

    document.body.classList.toggle('mode-pvp', game.state.options.mode === 'pvp');
    document.body.classList.toggle('mode-cpu', game.state.options.mode === 'cpu');
    document.body.classList.toggle('mode-p2p', game.isP2PMode());
    document.body.classList.toggle('phase-deploy', isDeployPhase);
    document.body.classList.toggle('deploy-p1', phase === PHASES.P1_DEPLOY);
    document.body.classList.toggle('deploy-p2', phase === PHASES.P2_DEPLOY);
    document.body.classList.toggle('phase-battle', isBattleOrEnd);
    document.body.classList.toggle('phase-barrage', phase === PHASES.BARRAGE_ANIMATING);
    document.body.classList.toggle('turn-p1', isBattleOrEnd && activeId === 1);
    document.body.classList.toggle('turn-p2', isBattleOrEnd && activeId === 2);

    // Determine which single 20x20 sea is visible on portrait mobile
    let mobileSeaToShow = defenderId;
    if (phase === PHASES.WAITING_OPPONENT) {
      mobileSeaToShow = game.getLocalPlayerId();
    } else if (phase === PHASES.BARRAGE_ANIMATING && game.state.pendingSalvo) {
      mobileSeaToShow = game.state.pendingSalvo.defenderId;
    } else if (phase === PHASES.GAME_OVER) {
      mobileSeaToShow = mobileGameOverSea;
    } else if (phase === PHASES.SALVO_PLOT) {
      if (game.isCpuTurn()) {
        mobileSeaToShow = 1; // Show P1's sea while CPU prepares to strike it
      } else if (game.isP2PMode() && !game.isLocalTurn()) {
        const localId = game.getLocalPlayerId();
        mobileSeaToShow = mobilePeekingEnemySea ? game.opponentOf(localId) : localId;
      } else {
        mobileSeaToShow = mobilePeekingOwnSea ? activeId : defenderId;
      }
    }
    document.body.classList.toggle('salvo-view-sea-1', mobileSeaToShow === 1);
    document.body.classList.toggle('salvo-view-sea-2', mobileSeaToShow === 2);

    // Titles & live remaining-ship / salvo-firepower counters
    els.seaTitles[1].textContent = `${p1.name}'s Sea`;
    els.seaTitles[2].textContent = `${p2.name}'s Sea`;

    [1, 2].forEach((pid) => {
      const panel = els.seaPanels[pid];
      panel.classList.remove('sea-panel--targetable', 'sea-panel--shooter', 'sea-panel--deploy', 'hidden');
      const aliveCount = game.state.players[pid].ships.filter((s) => !s.sunk).length;
      const salvoBudget = game.getSalvoBudget(pid);
      if (phase === PHASES.P1_DEPLOY && pid === 1 && activeDraft) {
        els.seaCounters[pid].textContent = `${activeDraft.getPlacements().length} / ${SalvoRules.FLEET.length} Placed`;
      } else if (phase === PHASES.P2_DEPLOY && pid === 2 && activeDraft) {
        els.seaCounters[pid].textContent = `${activeDraft.getPlacements().length} / ${SalvoRules.FLEET.length} Placed`;
      } else if (game.state.players[pid].ships.length > 0) {
        els.seaCounters[pid].textContent = `${aliveCount} / ${SalvoRules.FLEET.length} • ${salvoBudget} sh`;
      } else {
        els.seaCounters[pid].textContent = `0 / ${SalvoRules.FLEET.length}`;
      }
    });

    if (phase === PHASES.P1_DEPLOY) {
      els.seaPanels[1].classList.add('sea-panel--deploy');
      els.seaPanels[2].classList.add('hidden');
      els.seaBadges[1].textContent = 'DEPLOYING';
      els.dockSlotRight.appendChild(els.deployDock);
      els.deployDock.classList.remove('hidden');
      els.turnBadge.textContent = 'DEPLOY P1';
      els.turnInstruction.textContent = `${p1.name}: position your 7 ships on the 20×20 sea`;
    } else if (phase === PHASES.P2_DEPLOY) {
      els.seaPanels[2].classList.add('sea-panel--deploy');
      els.seaPanels[1].classList.add('hidden');
      els.seaBadges[2].textContent = 'DEPLOYING';
      els.dockSlotLeft.appendChild(els.deployDock);
      els.deployDock.classList.remove('hidden');
      els.turnBadge.textContent = 'DEPLOY P2';
      els.turnInstruction.textContent = `${p2.name}: position your 7 ships on the 20×20 sea`;
    } else if (phase === PHASES.WAITING_OPPONENT) {
      els.deployDock.classList.add('hidden');
      const localId = game.getLocalPlayerId();
      const remoteId = game.opponentOf(localId);
      els.seaBadges[localId].textContent = 'FLEET LOCKED ✓';
      els.seaBadges[remoteId].textContent = 'DEPLOYING…';
      if (p2pSession && p2pSession.disconnectedMsg) {
        els.turnBadge.textContent = 'DISCONNECTED';
        els.turnInstruction.textContent = `${p2pSession.disconnectedMsg} — click New Match to reconnect.`;
      } else {
        els.turnBadge.textContent = 'WAITING';
        els.turnInstruction.textContent = `Your 20×20 fleet is locked — waiting for ${game.state.players[remoteId].name} to deploy…`;
      }
    } else {
      els.deployDock.classList.add('hidden');
      if (phase === PHASES.SALVO_PLOT) {
        const budget = game.getSalvoBudget(activeId);
        const queued = game.state.queuedTargets.length;
        if (p2pSession && p2pSession.disconnectedMsg && game.isP2PMode()) {
          els.seaBadges[activeId].textContent = 'OFFLINE';
          els.seaBadges[defenderId].textContent = 'OFFLINE';
          els.turnBadge.textContent = 'DISCONNECTED';
          els.turnInstruction.textContent = `${p2pSession.disconnectedMsg} — click New Match to reconnect.`;
        } else if (p2pSession && p2pSession.awaitingResult && game.isP2PMode()) {
          els.seaPanels[activeId].classList.add('sea-panel--shooter');
          els.seaBadges[activeId].textContent = 'TRANSMITTING…';
          els.seaBadges[defenderId].textContent = 'LOCKED';
          els.turnBadge.textContent = 'FIRING';
          els.turnInstruction.textContent = `Sending ${budget}-shot salvo over Wi-Fi…`;
        } else if (game.isLocalTurn()) {
          els.seaPanels[defenderId].classList.add('sea-panel--targetable');
          els.seaPanels[activeId].classList.add('sea-panel--shooter');
          els.seaBadges[activeId].textContent = 'SALVO READY';
          els.seaBadges[defenderId].textContent = 'PLOT TARGETS';
          els.turnBadge.textContent = game.isP2PMode()
            ? 'YOUR SALVO'
            : `${game.state.players[activeId].name.toUpperCase()}`;
          els.turnInstruction.textContent =
            queued >= budget
              ? `Salvo locked — ready to fire!`
              : `Plot ${budget - queued} more on ${game.state.players[defenderId].name}`;
        } else if (game.isCpuTurn()) {
          els.seaPanels[activeId].classList.add('sea-panel--shooter');
          els.seaBadges[activeId].textContent = 'PLOTTING…';
          els.seaBadges[defenderId].textContent = 'INCOMING';
          els.turnBadge.textContent = 'CPU SALVO';
          els.turnInstruction.textContent = `${p2.name} is plotting a ${budget}-shot salvo…`;
        } else {
          const remotePlotted = Math.max(
            0,
            Math.min(budget, (p2pSession && p2pSession.remotePlottedCount) || 0)
          );
          const remoteRemaining = Math.max(0, budget - remotePlotted);
          els.seaPanels[activeId].classList.add('sea-panel--shooter');
          els.seaBadges[activeId].textContent = 'PLOTTING…';
          els.seaBadges[defenderId].textContent = 'YOUR SEA';
          els.turnBadge.textContent = `${game.state.players[activeId].name.toUpperCase()}`;
          els.turnInstruction.textContent =
            remoteRemaining > 0
              ? `Waiting for ${game.state.players[activeId].name} — ${remoteRemaining} shot${remoteRemaining === 1 ? '' : 's'} left to plot`
              : `${game.state.players[activeId].name} locked all ${budget} targets — brace for impact!`;
        }
      } else if (phase === PHASES.BARRAGE_ANIMATING) {
        els.seaPanels[activeId].classList.add('sea-panel--shooter');
        els.seaBadges[activeId].textContent = 'FIRING BARRAGE';
        els.seaBadges[defenderId].textContent = 'UNDER FIRE';
        els.turnBadge.textContent = 'BARRAGE!';
        els.turnInstruction.textContent = `${game.state.players[activeId].name} unleashes a rolling salvo!`;
      } else if (phase === PHASES.GAME_OVER && game.state.winner) {
        const winId = game.state.winner;
        const loseId = game.opponentOf(winId);
        els.seaBadges[winId].textContent = 'VICTORIOUS';
        els.seaBadges[loseId].textContent = 'DEFEATED';
        els.turnBadge.textContent = 'GAME OVER';
        els.turnInstruction.textContent = `${game.state.players[winId].name} wins the 20×20 Salvo Battle!`;
      } else {
        els.seaBadges[1].textContent = 'Left Sea';
        els.seaBadges[2].textContent = 'Right Sea';
        els.turnBadge.textContent = 'READY';
        els.turnInstruction.textContent = 'Configure 20×20 salvo match';
      }
    }

    els.btnShowVictory.classList.toggle('hidden', phase !== PHASES.GAME_OVER);
    renderSalvoControls();
    if (fireFX) fireFX.resize();
  }

  function renderHistoryTicker() {
    els.tickerHistory.innerHTML = '';
    const recent = game.state.history.slice(0, 4);
    recent.forEach((h) => {
      const pill = document.createElement('span');
      pill.className = `history-pill${h.hits > 0 ? ' history-pill--hit' : ''}`;
      const sunkTxt = h.sunkShipIds.length > 0 ? ` • ${h.sunkShipIds.length}🔥` : '';
      pill.textContent = `${h.attackerName}: ${h.hits}/${h.totalShots} hits${sunkTxt}`;
      els.tickerHistory.appendChild(pill);
    });
  }

  function setTicker(tagText, tagKind, message) {
    const tagEl = els.tickerLatest.querySelector('.ticker-tag');
    if (tagEl) {
      tagEl.textContent = tagText;
      tagEl.className = 'ticker-tag';
      if (tagKind === 'hit') tagEl.classList.add('ticker-tag--hit');
      if (tagKind === 'miss') tagEl.classList.add('ticker-tag--miss');
    }
    els.tickerMessage.textContent = message;
  }

  function renderAll() {
    renderStageLayout();
    [1, 2].forEach((pid) => {
      renderShipsForPlayer(pid);
      renderPegsForPlayer(pid);
      renderPlotsForPlayer(pid);
      renderFleetSidebar(pid);
    });
    if (game.state.phase === PHASES.P1_DEPLOY || game.state.phase === PHASES.P2_DEPLOY) {
      renderDeployDock();
    }
    renderHistoryTicker();
    if (seaFX) seaFX.resize();
    if (fireFX) fireFX.resize();
  }

  /* ========================================================================
     3. Modals, Privacy Curtain & Sunk/Salvo Popup
     ======================================================================== */

  function showCurtainFor(playerId) {
    const current = game.state.players[playerId];
    const other = game.state.players[game.opponentOf(playerId)];
    els.curtainEyebrow.textContent = `CLASSIFIED 20×20 DEPLOYMENT — PLAYER ${playerId}`;
    els.curtainHeading.textContent = `${current.name}'s Turn to Place Ships`;
    els.curtainWarning.textContent = `Make sure ${other.name} cannot see the screen before revealing your 20×20 sea.`;
    els.btnCurtainReady.textContent = `Reveal ${current.name}'s Sea`;
    els.privacyCurtain.classList.remove('hidden');
  }

  function hideCurtain() {
    els.privacyCurtain.classList.add('hidden');
  }

  function showSunkPopup(ship, defenderId, attackerId) {
    if (sunkPopupTimer) {
      clearTimeout(sunkPopupTimer);
      sunkPopupTimer = null;
    }
    const defender = game.state.players[defenderId];
    const aliveAfter = defender.ships.filter((s) => !s.sunk).length;
    const newBudget = game.getSalvoBudget(defenderId);
    const displayName = getDisplayShipName(ship.shipId);

    els.sunkPopupEyebrow.textContent = 'BARRAGE HIT — SHIP DESTROYED';
    els.sunkPopupTitle.textContent = `${displayName} Sunk!`;
    els.sunkPopupSub.textContent =
      aliveAfter === 0
        ? `${defender.name}'s entire armada has been destroyed!`
        : `${defender.name}: ${aliveAfter} afloat (${newBudget} shots next salvo)`;
    els.sunkPopupShip.innerHTML = SalvoShipsSVG.getSideProfileSVG(ship.shipId, {
      sunk: true,
      mini: true,
      style: activeFleetStyle,
      playerId: defenderId
    });

    const shouldFlip =
      isMobilePortrait() && game.state.options.mode === 'pvp' && attackerId === 2;
    els.sunkPopup.classList.toggle('sunk-popup--flipped', shouldFlip);
    els.sunkPopup.classList.remove('hidden');

    sunkPopupTimer = setTimeout(() => {
      els.sunkPopup.classList.add('hidden');
      sunkPopupTimer = null;
    }, 2400);
  }

  function hideSunkPopup() {
    if (sunkPopupTimer) {
      clearTimeout(sunkPopupTimer);
      sunkPopupTimer = null;
    }
    els.sunkPopup.classList.add('hidden');
  }

  function showVictoryModal() {
    const winId = game.state.winner;
    if (!winId) return;
    const winner = game.state.players[winId];
    const loser = game.state.players[game.opponentOf(winId)];

    els.victoryHeading.textContent = `${winner.name} Wins!`;
    els.victorySub.textContent = `All 7 of ${loser.name}'s ships destroyed in ${winner.stats.salvosFired} salvos (${winner.stats.shotsFired} total shells). Both 20×20 fleets are now revealed.`;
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
          const isWin = pid === winId;
          const alive = p.ships.filter((s) => !s.sunk).length;
          return `
          <div class="stat-box${isWin ? ' stat-box--winner' : ''}">
            <h3>${p.name}${isWin ? ' 🏆' : ''}</h3>
            <div class="stat-line"><span>Salvos Fired</span><strong>${p.stats.salvosFired}</strong></div>
            <div class="stat-line"><span>Total Shells</span><strong>${p.stats.shotsFired}</strong></div>
            <div class="stat-line"><span>Hits / Misses</span><strong>${p.stats.hits} / ${p.stats.misses}</strong></div>
            <div class="stat-line"><span>Accuracy</span><strong>${game.getAccuracy(pid)}%</strong></div>
            <div class="stat-line"><span>Ships Remaining</span><strong>${alive} / ${SalvoRules.FLEET.length}</strong></div>
          </div>
        `;
        })
        .join('') + fairPlayBadge;

    els.victoryModal.classList.remove('hidden');
  }

  function openRulesModal() {
    const o = game.state.options;
    const modeLabel = o.salvoMode === 'weighted' ? 'Ship-Class Weighted' : 'Uniform per Ship';
    const maxBudget = SalvoRules.computeSalvoBudget(
      SalvoRules.FLEET.map((s) => s.id),
      o
    );
    els.rulesActiveSummary.textContent = `Active match: ${modeLabel} (Scale ${o.salvoScale} → max ${maxBudget} shots) • ${
      o.allowTouching ? 'Touching allowed' : '1-square gap (no touching)'
    }`;
    els.rulesModal.classList.remove('hidden');
  }

  /* ========================================================================
     4. Match Lifecycle, Placement & Salvo Execution
     ======================================================================== */

  function cancelPendingCpuTurn() {
    if (cpuTurnTimer) {
      clearTimeout(cpuTurnTimer);
      cpuTurnTimer = null;
    }
  }

  function openTitleSetup() {
    matchGeneration += 1;
    cancelPendingCpuTurn();
    cannonFX.cancel();
    if (p2p) {
      if (p2p.isConnected()) p2p.send({ type: 'PEER_LEFT' });
      p2p.close();
    }
    p2pSession = null;
    hideFiringFleetStrip();
    hideSunkPopup();
    hideCurtain();
    els.victoryModal.classList.add('hidden');
    els.mobileMenuModal.classList.add('hidden');
    activeDraft = null;
    focusedPlacedShipId = null;
    hoverCoord = null;
    salvoAim = null;
    mobilePeekingOwnSea = false;
    mobilePeekingEnemySea = false;
    game.returnToTitle();
    clearAllGhosts();
    clearAimCrosshairs();
    syncSetupCollapsibles();
    updateSalvoPreviewUI();
    renderAll();
    els.titleOverlay.classList.remove('hidden');
  }

  function beginDeployFor(playerId) {
    activeDraft = SalvoPlacement.createPlacementDraft({
      allowTouching: game.state.options.allowTouching
    });
    focusedPlacedShipId = null;
    hoverCoord = null;
    dragShipId = null;
    clearAllGhosts();
    renderAll();
  }

  function handleConfirmFleet() {
    if (!activeDraft || !activeDraft.isComplete()) return;
    const phase = game.state.phase;
    const playerId = phase === PHASES.P1_DEPLOY ? 1 : 2;
    const placements = activeDraft.getPlacements();

    game.lockFleet(playerId, placements);
    Audio.playPlace();
    activeDraft = null;
    focusedPlacedShipId = null;
    hoverCoord = null;
    clearAllGhosts();

    if (game.isP2PMode() && p2pSession) {
      p2pSession.localLocked = true;
      p2pSession.localPlacements = placements;
      p2pSession.localSalt = P2PRTC ? P2PRTC.randomSalt() : '0';
      const commitHash = P2PRTC ? P2PRTC.computeFleetCommit(placements, p2pSession.localSalt) : '';
      if (p2p) p2p.send({ type: 'FLEET_READY', commitHash });
      if (p2pSession.remoteReady) {
        game.startP2PBattle();
        mobilePeekingOwnSea = false;
        renderAll();
        const firstPlayer = game.state.players[game.state.activePlayer];
        setTicker(
          'BATTLE',
          null,
          `Both 20×20 fleets locked over Wi-Fi! ${firstPlayer.name} plots the opening ${game.getSalvoBudget(game.state.activePlayer)}-shot salvo.`
        );
      } else {
        renderAll();
        const remoteName = game.state.players[p2pSession.remotePlayerId].name;
        setTicker('WAITING', null, `Your 20×20 fleet is locked — waiting for ${remoteName} to finish deploying…`);
      }
      return;
    }

    if (playerId === 1) {
      if (game.isCpuMode()) {
        // CPU silently generates its legal 20x20 7-ship fleet
        const cpuFleet = SalvoPlacement.generateRandomFleet({
          allowTouching: game.state.options.allowTouching
        });
        game.lockFleet(2, cpuFleet);
        mobilePeekingOwnSea = false;
        renderAll();
        const firstPlayer = game.state.players[game.state.activePlayer];
        setTicker(
          'BATTLE',
          null,
          `20×20 fleets locked! ${firstPlayer.name} plots the opening ${game.getSalvoBudget(game.state.activePlayer)}-shot salvo.`
        );
        scheduleCpuSalvoIfNeeded();
      } else {
        renderAll();
        showCurtainFor(2);
      }
    } else {
      mobilePeekingOwnSea = false;
      renderAll();
      const firstPlayer = game.state.players[game.state.activePlayer];
      setTicker(
        'BATTLE',
        null,
        `Both 20×20 fleets hidden! ${firstPlayer.name} plots the opening ${game.getSalvoBudget(game.state.activePlayer)}-shot salvo.`
      );
    }
  }

  function handleInPlaceRotate(playerId, shipId) {
    if (!activeDraft) return;
    focusedPlacedShipId = shipId;
    const res = activeDraft.rotateShipInPlace(shipId);
    if (res.ok) {
      Audio.playRotate();
      renderShipsForPlayer(playerId);
      renderDeployDock();
    } else {
      const shipEl = els.shipsLayers[playerId].querySelector(`.placed-ship[data-ship-id="${shipId}"]`);
      if (shipEl) {
        shipEl.classList.remove('placed-ship--cant-rotate');
        void shipEl.offsetWidth;
        shipEl.classList.add('placed-ship--cant-rotate');
      }
      setTicker('BLOCKED', 'miss', `${getDisplayShipName(shipId)} has no room to rotate there — drag it into open water.`);
    }
  }

  function isSeaRotated180() {
    const phase = game.state.phase;
    const isBattleOrEnd =
      phase === PHASES.SALVO_PLOT ||
      phase === PHASES.BARRAGE_ANIMATING ||
      phase === PHASES.GAME_OVER;
    return (
      isMobilePortrait() &&
      game.state.options.mode === 'pvp' &&
      isBattleOrEnd &&
      game.state.activePlayer === 2
    );
  }

  function getCellFromClientPoint(playerId, clientX, clientY) {
    const rect = els.gridWraps[playerId].getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
      return null;
    }
    const rotated = isSeaRotated180();
    const normX = rotated
      ? (rect.right - clientX) / rect.width
      : (clientX - rect.left) / rect.width;
    const normY = rotated
      ? (rect.bottom - clientY) / rect.height
      : (clientY - rect.top) / rect.height;

    const col = Math.min(
      SalvoRules.BOARD_SIZE - 1,
      Math.max(0, Math.floor(normX * SalvoRules.BOARD_SIZE))
    );
    const row = Math.min(
      SalvoRules.BOARD_SIZE - 1,
      Math.max(0, Math.floor(normY * SalvoRules.BOARD_SIZE))
    );
    return { row, col };
  }

  function getCellCenterPoint(playerId, row, col) {
    const cellEl = els.cellsLayers[playerId].children[row * SalvoRules.BOARD_SIZE + col];
    if (!cellEl) return { x: window.innerWidth / 2, y: window.innerHeight / 2, cellSize: 24 };
    const r = cellEl.getBoundingClientRect();
    return {
      x: r.left + r.width * 0.5,
      y: r.top + r.height * 0.5,
      cellSize: r.width
    };
  }

  function isBarrageFromTop(attackerId) {
    if (!isMobilePortrait()) return false;
    if (game.isP2PMode()) return attackerId !== game.getLocalPlayerId();
    return attackerId === 2;
  }

  function computeCannonOrigin(attackerId, defenderId) {
    if (isMobilePortrait()) {
      const defRect = els.gridWraps[defenderId].getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.visualViewport ? Math.min(window.innerHeight, window.visualViewport.height) : window.innerHeight;
      // Remote attacker (CPU, P2 sitting opposite in PvP, or remote peer in P2P) fires downward from top edge
      const fromTop = isBarrageFromTop(attackerId);
      return {
        originX: vw * 0.5,
        originY: fromTop ? Math.max(46, defRect.top - 10) : Math.min(vh - 46, defRect.bottom + 10),
        seaWidth: Math.min(defRect.width, 320),
        neutralAngle: fromTop ? Math.PI / 2 : -Math.PI / 2,
        facingDir: fromTop ? -1 : 1
      };
    }

    const originRect = els.gridWraps[attackerId].getBoundingClientRect();
    return {
      originX: originRect.left + originRect.width * 0.5,
      originY: originRect.top + originRect.height * 0.5,
      seaWidth: originRect.width,
      neutralAngle: attackerId === 1 ? 0 : Math.PI,
      facingDir: attackerId === 1 ? 1 : -1
    };
  }

  function renderFiringFleetStrip(salvo) {
    const strip = els.firingFleetStrip;
    const container = els.firingFleetShips;
    if (!strip || !container) return;

    const attackerId = salvo.attackerId;
    const attackerName = game.state.players[attackerId].name;
    const afloatQuotas = (salvo.shipQuotas || []).filter((q) => q.alive && q.plannedShots > 0);
    const totalShells = salvo.shots.length;

    els.firingFleetLabel.textContent = `${attackerName.toUpperCase()} — FLEET BARRAGE`;
    els.firingFleetCounter.textContent = `0 / ${totalShells} fired`;

    container.innerHTML = '';
    afloatQuotas.forEach((q) => {
      const spec = SalvoRules.getShipSpec(q.shipId);
      const horizBounds = SalvoRules.getRotationBounds(q.shipId, spec.rotations[0]);
      const card = document.createElement('div');
      card.className = 'firing-ship-card';
      card.dataset.shipId = q.shipId;
      card.dataset.remaining = String(q.plannedShots);
      card.style.flex = `${Math.max(2, horizBounds.cols)} 1 0`;
      card.innerHTML = `
        <div class="firing-ship-svg">
          ${SalvoShipsSVG.getSideProfileSVG(q.shipId, { mini: true, style: activeFleetStyle, playerId: attackerId })}
        </div>
        <div class="firing-ship-footer">
          <span class="firing-ship-name">${getDisplayShipName(q.shipId)}</span>
          <span class="firing-ship-ammo">${q.plannedShots}</span>
        </div>
      `;
      container.appendChild(card);
    });

    const isMobileTop = isBarrageFromTop(attackerId);
    const isMobileFlipped = isMobileTop && game.state.options.mode === 'pvp';
    document.body.classList.toggle('barrage-from-top', isMobileTop);
    strip.classList.toggle('firing-fleet-strip--top', isMobileTop);
    strip.classList.toggle('firing-fleet-strip--flipped', isMobileFlipped);
    strip.classList.remove('hidden');
    // Force reflow so desktop slide-up transition plays cleanly
    void strip.offsetWidth;
    strip.classList.add('firing-fleet-strip--visible');
  }

  function triggerPanelShake(panel) {
    if (!panel) return;
    const frame = panel.querySelector('.board-frame');
    // Compositor-only Web Animations API: zero forced synchronous reflow (offsetWidth) & zero stale CSS class!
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
      return;
    }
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

  function clearPanelShakes() {
    [1, 2].forEach((pid) => {
      const panel = els.seaPanels[pid];
      if (!panel) return;
      if (panel._shakeAnim) {
        try {
          panel._shakeAnim.cancel();
        } catch (_) {}
        panel._shakeAnim = null;
      }
      if (panel._shakeTimer) {
        clearTimeout(panel._shakeTimer);
        panel._shakeTimer = null;
      }
      panel.classList.remove('sea-panel--shake');
    });
  }

  function hideFiringFleetStrip() {
    clearPanelShakes();
    if (seaFX && typeof seaFX.setPaused === 'function') {
      seaFX.setPaused(false);
    }
    const strip = els.firingFleetStrip;
    if (!strip) return;
    strip.classList.remove(
      'firing-fleet-strip--visible',
      'firing-fleet-strip--top',
      'firing-fleet-strip--flipped'
    );
    strip.classList.add('hidden');
    document.body.classList.remove('phase-barrage', 'barrage-from-top');
  }

  function markShipCardFired(shipId, firedSoFar, totalShells) {
    if (els.firingFleetCounter) {
      els.firingFleetCounter.textContent = `${firedSoFar} / ${totalShells} fired`;
    }
    if (!els.firingFleetShips || !shipId) return;

    els.firingFleetShips.querySelectorAll('.firing-ship-card--active').forEach((el) => {
      if (el.dataset.shipId !== shipId) el.classList.remove('firing-ship-card--active');
    });

    const card = els.firingFleetShips.querySelector(`.firing-ship-card[data-ship-id="${shipId}"]`);
    if (!card) return;
    const rem = Math.max(0, Number(card.dataset.remaining || '0') - 1);
    card.dataset.remaining = String(rem);
    const badge = card.querySelector('.firing-ship-ammo');
    if (badge) badge.textContent = rem > 0 ? String(rem) : '✓';

    card.classList.add('firing-ship-card--active');
    if (typeof card.animate === 'function') {
      card.animate(
        [
          { transform: 'translate3d(0, 0, 0) scale(1)' },
          { transform: 'translate3d(0, 5px, 0) scale(0.95)', offset: 0.35 },
          { transform: 'translate3d(0, 0, 0) scale(1)' }
        ],
        { duration: 150, easing: 'ease-out' }
      );
    } else {
      card.classList.remove('firing-ship-card--recoil');
      void card.offsetWidth;
      card.classList.add('firing-ship-card--recoil');
    }
    if (rem === 0) {
      setTimeout(() => {
        card.classList.remove('firing-ship-card--active');
        card.classList.add('firing-ship-card--spent');
      }, 170);
    }
  }

  function getShipStripLaunchPoint(shipId, fallbackOrigin, fromTop) {
    const card =
      els.firingFleetShips && shipId
        ? els.firingFleetShips.querySelector(`.firing-ship-card[data-ship-id="${shipId}"]`)
        : null;
    if (!card) return { x: fallbackOrigin.originX, y: fallbackOrigin.originY };
    const r = card.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      return { x: fallbackOrigin.originX, y: fallbackOrigin.originY };
    }
    return {
      x: r.left + r.width * 0.52,
      y: fromTop ? r.bottom - r.height * 0.25 : r.top + r.height * 0.3
    };
  }

  async function playResolvedSalvo(salvo) {
    if (!salvo) return;
    const gen = matchGeneration;

    salvoAim = null;
    clearAimCrosshairs();
    mobilePeekingOwnSea = false;
    mobilePeekingEnemySea = false;
    if (p2pSession) p2pSession.remotePlottedCount = 0;
    renderAll();
    renderFiringFleetStrip(salvo);

    // Wait briefly for the Firing Fleet Strip slide-in / mobile bar swap to settle before measuring gun coordinates
    await new Promise((r) => setTimeout(r, isMobilePortrait() ? 60 : 230));
    if (gen !== matchGeneration) {
      hideFiringFleetStrip();
      return;
    }

    const attackerId = salvo.attackerId;
    const defenderId = salvo.defenderId;
    const origin = computeCannonOrigin(attackerId, defenderId);
    const firingFromTop = isBarrageFromTop(attackerId);

    let measuredCellSize = 24;
    const animShots = salvo.shots.map((shot) => {
      const pt = getCellCenterPoint(defenderId, shot.row, shot.col);
      measuredCellSize = pt.cellSize;
      const launchPt = getShipStripLaunchPoint(shot.shooterShipId, origin, firingFromTop);
      return {
        originX: launchPt.x,
        originY: launchPt.y,
        targetX: pt.x,
        targetY: pt.y,
        isHit: shot.isHit,
        isSunk: Boolean(shot.sunkShip)
      };
    });

    // Pause ambient ocean canvas redraws during active barrage so Android Skia GPU focuses 100% on shells
    if (seaFX && typeof seaFX.setPaused === 'function') {
      seaFX.setPaused(true);
    }

    let resolvedImpacts = 0;
    const totalBarrageShots = salvo.shots.length;

    const res = await cannonFX.playSalvoAnimation({
      originX: origin.originX,
      originY: origin.originY,
      seaWidth: origin.seaWidth,
      cellSize: measuredCellSize,
      facingDir: origin.facingDir,
      neutralAngle: origin.neutralAngle,
      hideCenterCannon: true,
      shots: animShots,
      onShotLaunch(index) {
        if (gen !== matchGeneration) return;
        const shot = salvo.shots[index];
        if (shot) {
          markShipCardFired(shot.shooterShipId, index + 1, totalBarrageShots);
        }
      },
      onShotImpact(index) {
        if (gen !== matchGeneration) return;
        const resolved = game.resolveSalvoShot(index);
        if (!resolved) return;

        // O(1) single-cell peg + plot pin + counter update (zero 400-cell DOM scans inside rAF!)
        renderSinglePeg(defenderId, resolved.row, resolved.col, Boolean(resolved.fullSunkShip));
        removeSinglePlotPin(defenderId, resolved.row, resolved.col);
        resolvedImpacts += 1;
        els.salvoPlotPill.textContent = `Impact ${resolvedImpacts} / ${totalBarrageShots}`;
        els.mobilePlotPill.textContent = `${resolvedImpacts}/${totalBarrageShots}`;

        if (resolved.isHit) {
          triggerPanelShake(els.seaPanels[defenderId]);
        }

        if (resolved.fullSunkShip) {
          // Upgrade only the 2-10 cells of the newly sunk vessel to taller sunk flames
          const sunkCells = resolved.fullSunkShip.cells || [];
          for (let ci = 0; ci < sunkCells.length; ci++) {
            renderSinglePeg(defenderId, sunkCells[ci].row, sunkCells[ci].col, true);
          }
          renderShipsForPlayer(defenderId);
          renderFleetSidebar(defenderId);
          showSunkPopup(resolved.fullSunkShip, defenderId, attackerId);
        }
      }
    });

    hideFiringFleetStrip();
    if (res.cancelled || gen !== matchGeneration) return;

    const outcome = game.completeSalvoTurn();
    const sum = outcome.summary;

    if (sum) {
      const sunkNames = sum.sunkShipIds.map((id) => getDisplayShipName(id));
      const sunkMsg = sunkNames.length > 0 ? ` — SUNK: ${sunkNames.join(', ')}!` : '';
      setTicker(
        sum.hits > 0 ? 'HIT' : 'MISS',
        sum.hits > 0 ? 'hit' : 'miss',
        `${sum.attackerName}'s ${sum.totalShots}-shot salvo: ${sum.hits} hit${sum.hits === 1 ? '' : 's'}, ${sum.misses} miss${sum.misses === 1 ? '' : 'es'}${sunkMsg}`
      );
    }

    if (outcome.phase === PHASES.GAME_OVER) {
      mobileGameOverSea = defenderId;
      renderAll();
      Audio.playVictory();
      if (game.isP2PMode() && p2p && p2p.isConnected() && p2pSession && p2pSession.localPlacements) {
        p2p.send({
          type: 'REVEAL_FLEET',
          placements: p2pSession.localPlacements,
          salt: p2pSession.localSalt
        });
      }
      setTimeout(() => {
        if (gen === matchGeneration && game.state.phase === PHASES.GAME_OVER) {
          showVictoryModal();
        }
      }, 650);
    } else {
      mobilePeekingOwnSea = false;
      mobilePeekingEnemySea = false;
      if (p2pSession) p2pSession.remotePlottedCount = 0;
      renderAll();
      scheduleCpuSalvoIfNeeded();
    }
  }

  async function executeSalvo(explicitTargets) {
    if (game.isP2PMode()) {
      if (!canHumanPlotNow() || !p2p || !p2p.isConnected() || !p2pSession) return;
      if (!game.isSalvoReady()) return;
      const targets = game.state.queuedTargets.map((t) => ({ row: t.row, col: t.col }));
      p2pSession.awaitingResult = true;
      renderStageLayout();
      p2p.send({ type: 'FIRE_SALVO', targets });
      return;
    }

    const salvo = game.beginSalvo(explicitTargets);
    if (!salvo) return;
    await playResolvedSalvo(salvo);
  }

  function startP2PMatchFromConfig(cfg) {
    if (!p2pSession) return;
    matchGeneration += 1;
    cancelPendingCpuTurn();
    cannonFX.cancel();
    hideFiringFleetStrip();
    hideSunkPopup();
    hideCurtain();
    els.victoryModal.classList.add('hidden');
    els.mobileMenuModal.classList.add('hidden');
    els.titleOverlay.classList.add('hidden');
    els.btnPlayAgain.textContent = 'Play Again';
    els.btnPlayAgain.disabled = false;

    p2pSession.localLocked = false;
    p2pSession.remoteReady = false;
    p2pSession.localPlacements = null;
    p2pSession.localSalt = null;
    p2pSession.remoteCommitHash = null;
    p2pSession.commitVerified = null;
    p2pSession.awaitingResult = false;
    p2pSession.remotePlottedCount = 0;
    p2pSession.disconnectedMsg = null;
    mobilePeekingOwnSea = false;
    mobilePeekingEnemySea = false;

    game.startNewMatch({
      mode: 'p2p',
      localPlayerId: p2pSession.localPlayerId,
      p1Name: cfg.p1Name,
      p2Name: cfg.p2Name,
      allowTouching: cfg.allowTouching,
      salvoMode: cfg.salvoMode,
      salvoScale: cfg.salvoScale,
      firstPlayer: cfg.firstPlayer
    });

    beginDeployFor(p2pSession.localPlayerId);
    setTicker(
      'P2P LINK',
      null,
      `Connected over Wi-Fi! ${game.state.players[p2pSession.localPlayerId].name}, deploy your 7 ships across the 20×20 sea.`
    );
  }

  function wireP2P() {
    if (!p2p) return;

    p2p.onStateChange((st, detail) => {
      if (!game.isP2PMode() || !p2pSession) return;
      if (st === 'disconnected' || st === 'failed') {
        p2pSession.disconnectedMsg = detail || 'Opponent disconnected';
        p2pSession.awaitingResult = false;
        renderStageLayout();
        setTicker('OFFLINE', 'miss', `${p2pSession.disconnectedMsg} — click New Match to pair again.`);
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
          mobilePeekingOwnSea = false;
          Audio.playPlace();
          renderAll();
          const firstPlayer = game.state.players[game.state.activePlayer];
          setTicker(
            'BATTLE',
            null,
            `Both 20×20 fleets locked over Wi-Fi! ${firstPlayer.name} plots the opening ${game.getSalvoBudget(game.state.activePlayer)}-shot salvo.`
          );
        }
        return;
      }

      if (msg.type === 'SALVO_PROGRESS' && game.isP2PMode()) {
        if (game.state.phase === PHASES.SALVO_PLOT && !game.isLocalTurn()) {
          const budget = game.getSalvoBudget(game.state.activePlayer);
          p2pSession.remotePlottedCount = Math.max(0, Math.min(budget, Number(msg.plotted) || 0));
          renderStageLayout();
        }
        return;
      }

      if (msg.type === 'FIRE_SALVO' && game.isP2PMode()) {
        const localId = game.getLocalPlayerId();
        if (game.state.phase !== PHASES.SALVO_PLOT || game.state.activePlayer === localId) return;
        const salvo = game.beginSalvo(msg.targets);
        if (!salvo) return;

        const outShots = salvo.shots.map((sh) => {
          let sunkPayload = null;
          if (sh.sunkShip) {
            const full = game.state.players[localId].ships.find((s) => s.shipId === sh.sunkShip.shipId);
            if (full) {
              sunkPayload = {
                shipId: full.shipId,
                name: full.name,
                cellsCount: full.cellsCount,
                row: full.row,
                col: full.col,
                rotation: full.rotation,
                cells: full.cells.map((c) => ({ row: c.row, col: c.col }))
              };
            }
          }
          return {
            row: sh.row,
            col: sh.col,
            isHit: sh.isHit,
            isVictory: sh.isVictory,
            shooterShipId: sh.shooterShipId,
            sunkShip: sunkPayload
          };
        });

        p2p.send({ type: 'SALVO_RESULT', shots: outShots });
        playResolvedSalvo(salvo);
        return;
      }

      if (msg.type === 'SALVO_RESULT' && game.isP2PMode()) {
        p2pSession.awaitingResult = false;
        const remoteId = p2pSession.remotePlayerId;
        const salvo = game.beginRemoteSalvo(remoteId, msg.shots);
        if (salvo) {
          playResolvedSalvo(salvo);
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
          if (!els.victoryModal.classList.contains('hidden')) {
            showVictoryModal();
          }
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
        renderStageLayout();
        setTicker('OFFLINE', 'miss', 'Opponent left for Match Setup — click New Match to pair again.');
      }
    });
  }

  function scheduleCpuSalvoIfNeeded() {
    cancelPendingCpuTurn();
    if (!game.isCpuTurn()) return;
    const gen = matchGeneration;

    cpuTurnTimer = setTimeout(() => {
      cpuTurnTimer = null;
      if (gen !== matchGeneration || !game.isCpuTurn()) return;
      const obs = game.getCpuObservation();
      const targets = SalvoAI.chooseSalvo(obs, game.state.options.cpuDifficulty);
      if (targets.length > 0) {
        executeSalvo(targets);
      }
    }, 520);
  }

  /* ========================================================================
     5. Event Binding (Desktop Mouse/Drag/Keyboard + Mobile Portrait Touch)
     ======================================================================== */

  function bindBoardInteractions(playerId) {
    const cellsLayer = els.cellsLayers[playerId];
    const gridWrap = els.gridWraps[playerId];

    // Click to deploy ship OR plot/unplot salvo target
    cellsLayer.addEventListener('click', (e) => {
      const cell = e.target.closest('.sea-cell');
      if (!cell) return;
      const row = Number(cell.dataset.row);
      const col = Number(cell.dataset.col);
      const phase = game.state.phase;

      // Deployment click
      if (
        (phase === PHASES.P1_DEPLOY && playerId === 1) ||
        (phase === PHASES.P2_DEPLOY && playerId === 2)
      ) {
        if (!activeDraft) return;
        const existing = activeDraft.getShipAt(row, col);
        if (existing) {
          if (isMobilePortrait()) {
            focusedPlacedShipId = existing.shipId;
            renderShipsForPlayer(playerId);
            return;
          }
          activeDraft.pickUpAt(row, col);
          focusedPlacedShipId = null;
          renderShipsForPlayer(playerId);
          renderDeployDock();
          renderGhost(playerId, activeDraft.preview(row, col));
          return;
        }
        const placedRes = activeDraft.tryPlace(row, col);
        if (placedRes.ok) {
          Audio.playPlace();
          focusedPlacedShipId = placedRes.shipId;
          clearAllGhosts();
          renderShipsForPlayer(playerId);
          renderDeployDock();
        } else if (placedRes.reason) {
          setTicker('INVALID', 'miss', placedRes.reason);
        }
        return;
      }

      // Battle salvo plotting click
      if (canHumanPlotNow()) {
        if (Date.now() < suppressAimClickUntil) return;
        if (playerId !== game.opponentOf(game.state.activePlayer)) return;
        const res = game.togglePlotTarget(playerId, row, col);
        if (res.ok) {
          Audio.playRotate();
          renderPlotsForPlayer(playerId);
          renderStageLayout();
          sendP2PSalvoProgress();
        } else if (res.action === 'full') {
          setTicker('FULL', null, `All ${res.budget} salvo targets are plotted. Press 🔥 FIRE SALVO or tap a pin to move it.`);
        }
      }
    });

    // Zero-latency GPU crosshair & deploy ghost tracking directly via pointermove (mouse-only hover so
    // touchscreen laptops never leave a stuck hover crosshair or fight touch aiming!)
    gridWrap.addEventListener('pointermove', (e) => {
      // Touch & pen aiming during SALVO_PLOT is handled with pointer capture + tap-jitter deadzone
      if (salvoAim && salvoAim.playerId === playerId && salvoAim.pointerId === e.pointerId) {
        e.preventDefault();
        const pt = getCellFromClientPoint(playerId, e.clientX, e.clientY);
        const dist = Math.hypot(e.clientX - salvoAim.startX, e.clientY - salvoAim.startY);
        if (dist >= 10) {
          salvoAim.moved = true;
        }
        if (!pt) {
          if (salvoAim.moved) {
            salvoAim.curRow = null;
            salvoAim.curCol = null;
            clearAimCrosshairs();
          }
          return;
        }
        // Within 10px of initial touchdown, lock onto startRow/startCol so vertical laptop-screen
        // fingertip wobble never accidentally jumps to a neighboring 20x20 square!
        const aimRow = salvoAim.moved ? pt.row : salvoAim.startRow;
        const aimCol = salvoAim.moved ? pt.col : salvoAim.startCol;
        salvoAim.curRow = aimRow;
        salvoAim.curCol = aimCol;
        const open = game.canPlotAt(playerId, aimRow, aimCol);
        const coord = SalvoRules.coordLabel(aimRow, aimCol);
        const label = salvoAim.movingPin
          ? open
            ? `#${salvoAim.pinNum} → ${coord}`
            : `#${salvoAim.pinNum} ✕`
          : null;
        renderAimCrosshair(playerId, aimRow, aimCol, true, label);
        return;
      }

      if (e.pointerType !== 'mouse' || isMobilePortrait()) return;
      const phase = game.state.phase;
      const pt = getCellFromClientPoint(playerId, e.clientX, e.clientY);
      if (!pt) return;

      if (
        activeDraft &&
        ((phase === PHASES.P1_DEPLOY && playerId === 1) || (phase === PHASES.P2_DEPLOY && playerId === 2))
      ) {
        if (!hoverCoord || hoverCoord.playerId !== playerId || hoverCoord.row !== pt.row || hoverCoord.col !== pt.col) {
          hoverCoord = { playerId, row: pt.row, col: pt.col };
          renderGhost(playerId, activeDraft.preview(pt.row, pt.col));
        }
        return;
      }

      if (canHumanPlotNow() && playerId === game.opponentOf(game.state.activePlayer)) {
        const key = `${playerId},${pt.row},${pt.col}`;
        if (lastHoverAimKey !== key) {
          lastHoverAimKey = key;
          renderAimCrosshair(playerId, pt.row, pt.col, false);
        }
      }
    });

    gridWrap.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      hoverCoord = null;
      els.ghostLayers[playerId].innerHTML = '';
      clearAimCrosshairs();
    });

    // Unified Pointer Events for Touch & Stylus/Pen Salvo Plotting (landscape touch laptops, tablets & phones):
    // Prevents Windows/Chromium scroll/pan gesture hijacking, uses setPointerCapture, and never throttles rapid taps!
    gridWrap.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || e.isPrimary === false) return;
      if (
        !canHumanPlotNow() ||
        playerId !== game.opponentOf(game.state.activePlayer)
      ) {
        return;
      }
      const pt = getCellFromClientPoint(playerId, e.clientX, e.clientY);
      if (!pt) return;

      e.preventDefault();
      if (typeof gridWrap.setPointerCapture === 'function') {
        try {
          gridWrap.setPointerCapture(e.pointerId);
        } catch (_) {}
      }

      const existingIdx = game.state.queuedTargets.findIndex(
        (q) => q.row === pt.row && q.col === pt.col
      );
      salvoAim = {
        playerId,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startRow: pt.row,
        startCol: pt.col,
        curRow: pt.row,
        curCol: pt.col,
        movingPin: existingIdx >= 0,
        pinNum: existingIdx + 1,
        moved: false
      };
      const label =
        existingIdx >= 0
          ? `#${existingIdx + 1} • ${SalvoRules.coordLabel(pt.row, pt.col)}`
          : null;
      renderAimCrosshair(playerId, pt.row, pt.col, true, label);
    });

    function finishPointerAim(e, isCancel) {
      if (!salvoAim || salvoAim.playerId !== playerId || salvoAim.pointerId !== e.pointerId) return;
      const aim = salvoAim;
      salvoAim = null;
      clearAimCrosshairs();

      if (typeof gridWrap.releasePointerCapture === 'function') {
        try {
          if (gridWrap.hasPointerCapture && gridWrap.hasPointerCapture(e.pointerId)) {
            gridWrap.releasePointerCapture(e.pointerId);
          }
        } catch (_) {}
      }

      if (isCancel) return;
      // Suppress only duplicate browser-synthesized mouse clicks (pointerdown never checks this!)
      suppressAimClickUntil = Date.now() + 450;

      const finalRow = aim.moved ? aim.curRow : aim.startRow;
      const finalCol = aim.moved ? aim.curCol : aim.startCol;
      if (finalRow !== null && finalCol !== null) {
        let res;
        if (aim.movingPin && aim.moved && (finalRow !== aim.startRow || finalCol !== aim.startCol)) {
          res = game.movePlotTarget(playerId, aim.startRow, aim.startCol, finalRow, finalCol);
        } else {
          res = game.togglePlotTarget(playerId, finalRow, finalCol);
        }
        if (res && res.ok) {
          Audio.playRotate();
          renderPlotsForPlayer(playerId);
          renderStageLayout();
          sendP2PSalvoProgress();
        } else if (res && res.action === 'full') {
          setTicker('FULL', null, `All ${res.budget} salvo targets plotted. Tap 🔥 FIRE or drag a pin to adjust.`);
        }
      }
    }

    gridWrap.addEventListener('pointerup', (e) => finishPointerAim(e, false));
    gridWrap.addEventListener('pointercancel', (e) => finishPointerAim(e, true));

    // Right-click rotates active ship during deployment
    cellsLayer.addEventListener('contextmenu', (e) => {
      const phase = game.state.phase;
      if (
        !activeDraft ||
        !((phase === PHASES.P1_DEPLOY && playerId === 1) || (phase === PHASES.P2_DEPLOY && playerId === 2))
      ) {
        return;
      }
      e.preventDefault();
      activeDraft.cycleRotation();
      Audio.playRotate();
      renderDeployDock();
      if (hoverCoord && hoverCoord.playerId === playerId) {
        renderGhost(playerId, activeDraft.preview(hoverCoord.row, hoverCoord.col));
      }
    });

    // HTML5 drag-over & drop from dock onto 20x20 grid
    cellsLayer.addEventListener('dragover', (e) => {
      const phase = game.state.phase;
      if (
        !activeDraft ||
        !dragShipId ||
        !((phase === PHASES.P1_DEPLOY && playerId === 1) || (phase === PHASES.P2_DEPLOY && playerId === 2))
      ) {
        return;
      }
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      const cell = e.target.closest('.sea-cell');
      if (!cell) return;
      const r = Number(cell.dataset.row) - dragGrabOffset.dr;
      const c = Number(cell.dataset.col) - dragGrabOffset.dc;
      renderGhost(playerId, activeDraft.preview(r, c, dragShipId));
    });

    cellsLayer.addEventListener('drop', (e) => {
      const phase = game.state.phase;
      if (
        !activeDraft ||
        !((phase === PHASES.P1_DEPLOY && playerId === 1) || (phase === PHASES.P2_DEPLOY && playerId === 2))
      ) {
        return;
      }
      e.preventDefault();
      const shipId = dragShipId || e.dataTransfer.getData('text/plain');
      const cell = e.target.closest('.sea-cell');
      if (!shipId || !cell) return;
      const r = Number(cell.dataset.row) - dragGrabOffset.dr;
      const c = Number(cell.dataset.col) - dragGrabOffset.dc;
      const res = activeDraft.tryPlace(r, c, shipId);
      dragShipId = null;
      clearAllGhosts();
      if (res.ok) {
        Audio.playPlace();
        focusedPlacedShipId = shipId;
      } else if (res.reason) {
        setTicker('INVALID', 'miss', res.reason);
      }
      renderShipsForPlayer(playerId);
      renderDeployDock();
    });

    // Mobile Deployment Ship Dragging (drag ship from ANY part including centered ↻ button)
    gridWrap.addEventListener(
      'touchstart',
      (e) => {
        if (!e.touches || e.touches.length !== 1) return;
        const t = e.touches[0];
        const phase = game.state.phase;
        if (
          !isMobilePortrait() ||
          !activeDraft ||
          !((phase === PHASES.P1_DEPLOY && playerId === 1) || (phase === PHASES.P2_DEPLOY && playerId === 2))
        ) {
          return;
        }
        const rotBtn = e.target.closest('.ship-rotate-btn');
        const cellCoord = getCellFromClientPoint(playerId, t.clientX, t.clientY);
        let ship = null;
        if (rotBtn && rotBtn.dataset.shipId) {
          ship = activeDraft.getPlacements().find((p) => p.shipId === rotBtn.dataset.shipId) || null;
        } else if (cellCoord) {
          ship = activeDraft.getShipAt(cellCoord.row, cellCoord.col);
        }
        if (!ship) return;

        const bounds = SalvoRules.getRotationBounds(ship.shipId, ship.rotation);
        const grabDr = cellCoord ? cellCoord.row - ship.row : Math.floor(bounds.rows / 2);
        const grabDc = cellCoord ? cellCoord.col - ship.col : Math.floor(bounds.cols / 2);

        touchDrag = {
          playerId,
          shipId: ship.shipId,
          origRow: ship.row,
          origCol: ship.col,
          origRot: ship.rotation,
          grabDr,
          grabDc,
          startX: t.clientX,
          startY: t.clientY,
          startedOnRotateBtn: Boolean(rotBtn),
          dragging: false,
          lastValidRow: ship.row,
          lastValidCol: ship.col
        };
      },
      { passive: true }
    );

    gridWrap.addEventListener(
      'touchmove',
      (e) => {
        if (!touchDrag || touchDrag.playerId !== playerId || !activeDraft) return;
        const t = e.touches[0];
        const dist = Math.hypot(t.clientX - touchDrag.startX, t.clientY - touchDrag.startY);

        if (!touchDrag.dragging) {
          if (dist < 10) return;
          touchDrag.dragging = true;
          // Remove from draft logically WITHOUT detaching the DOM node (prevents touch event orphaning!)
          activeDraft.removeShip(touchDrag.shipId);
          const placedEl = els.shipsLayers[playerId].querySelector(
            `.placed-ship[data-ship-id="${touchDrag.shipId}"]`
          );
          if (placedEl) placedEl.classList.add('placed-ship--dragging');
        }

        e.preventDefault();
        const pt = getCellFromClientPoint(playerId, t.clientX, t.clientY);
        if (!pt) {
          els.ghostLayers[playerId].innerHTML = '';
          return;
        }
        const anchorR = pt.row - touchDrag.grabDr;
        const anchorC = pt.col - touchDrag.grabDc;
        const preview = activeDraft.preview(anchorR, anchorC, touchDrag.shipId, touchDrag.origRot);
        if (preview && preview.valid) {
          touchDrag.lastValidRow = anchorR;
          touchDrag.lastValidCol = anchorC;
        }
        renderGhost(playerId, preview);
      },
      { passive: false }
    );

    function finishSeaTouch() {
      if (!touchDrag || touchDrag.playerId !== playerId || !activeDraft) return;
      const td = touchDrag;
      touchDrag = null;

      if (!td.dragging) return;
      if (td.startedOnRotateBtn) {
        suppressRotateClickUntil = Date.now() + 450;
      }

      const res = activeDraft.tryPlace(td.lastValidRow, td.lastValidCol, td.shipId, td.origRot);
      if (!res.ok) {
        activeDraft.tryPlace(td.origRow, td.origCol, td.shipId, td.origRot);
      } else {
        Audio.playPlace();
        focusedPlacedShipId = td.shipId;
      }
      clearAllGhosts();
      renderShipsForPlayer(playerId);
      renderDeployDock();
    }

    gridWrap.addEventListener('touchend', finishSeaTouch);
    gridWrap.addEventListener('touchcancel', finishSeaTouch);
  }

  // Document-level touch drag from dock item onto 20x20 grid
  document.addEventListener(
    'touchmove',
    (e) => {
      if (!dockTouchDrag || !activeDraft) return;
      const t = e.touches[0];
      const dist = Math.hypot(t.clientX - dockTouchDrag.startX, t.clientY - dockTouchDrag.startY);
      if (!dockTouchDrag.moved) {
        if (dist < 10) return;
        dockTouchDrag.moved = true;
        if (dockTouchDrag.wasPlaced) {
          activeDraft.removeShip(dockTouchDrag.shipId);
          renderShipsForPlayer(dockTouchDrag.playerId);
        }
        activeDraft.selectShip(dockTouchDrag.shipId);
      }

      e.preventDefault();
      const pt = getCellFromClientPoint(dockTouchDrag.playerId, t.clientX, t.clientY);
      if (!pt) {
        els.ghostLayers[dockTouchDrag.playerId].innerHTML = '';
        return;
      }
      const rot = activeDraft.getRotation(dockTouchDrag.shipId);
      const bounds = SalvoRules.getRotationBounds(dockTouchDrag.shipId, rot);
      const anchorR = pt.row - Math.floor(bounds.rows / 2);
      const anchorC = pt.col - Math.floor(bounds.cols / 2);
      const preview = activeDraft.preview(anchorR, anchorC, dockTouchDrag.shipId, rot);
      if (preview && preview.valid) {
        dockTouchDrag.lastValidRow = anchorR;
        dockTouchDrag.lastValidCol = anchorC;
      }
      renderGhost(dockTouchDrag.playerId, preview);
    },
    { passive: false }
  );

  function finishDockTouchDrag() {
    if (!dockTouchDrag || !activeDraft) return;
    const dtd = dockTouchDrag;
    dockTouchDrag = null;
    if (!dtd.moved) return;

    if (dtd.lastValidRow !== null && dtd.lastValidCol !== null) {
      const res = activeDraft.tryPlace(dtd.lastValidRow, dtd.lastValidCol, dtd.shipId);
      if (res.ok) {
        Audio.playPlace();
        focusedPlacedShipId = dtd.shipId;
      }
    }
    clearAllGhosts();
    renderShipsForPlayer(dtd.playerId);
    renderDeployDock();
  }

  document.addEventListener('touchend', finishDockTouchDrag);
  document.addEventListener('touchcancel', finishDockTouchDrag);

  function syncSetupModeUI() {
    const isCpu = selectedMode === 'cpu';
    const isP2p = selectedMode === 'p2p';
    const isSingleName = isCpu || isP2p;

    els.btnModePvp.classList.toggle('mode-btn--active', selectedMode === 'pvp');
    els.btnModeCpu.classList.toggle('mode-btn--active', isCpu);
    if (els.btnModeP2p) els.btnModeP2p.classList.toggle('mode-btn--active', isP2p);
    els.btnModePvp.setAttribute('aria-checked', String(selectedMode === 'pvp'));
    els.btnModeCpu.setAttribute('aria-checked', String(isCpu));
    if (els.btnModeP2p) els.btnModeP2p.setAttribute('aria-checked', String(isP2p));

    els.cpuDifficultySection.classList.toggle('hidden', !isCpu);
    if (els.p2pRoleSection) els.p2pRoleSection.classList.toggle('hidden', !isP2p);
    if (els.btnP2pHost && els.btnP2pJoin) {
      els.btnP2pHost.classList.toggle('p2p-role-btn--active', selectedP2PRole === 'host');
      els.btnP2pJoin.classList.toggle('p2p-role-btn--active', selectedP2PRole === 'join');
      els.btnP2pHost.setAttribute('aria-checked', String(selectedP2PRole === 'host'));
      els.btnP2pJoin.setAttribute('aria-checked', String(selectedP2PRole === 'join'));
    }

    els.fieldP2Name.classList.toggle('hidden', isSingleName);
    els.nameInputsRow.classList.toggle('name-inputs--single', isSingleName);
    els.labelP1Name.textContent = isP2p
      ? selectedP2PRole === 'host'
        ? 'Your Name (Host / P1)'
        : 'Your Name (Guest / P2)'
      : isCpu
        ? 'Commander Name'
        : 'Left Sea Commander';

    // Auto-default Guest (red player / P2) to "Player 2" when untouched, and restore "Player 1" for Host/PvP/CPU
    const curName = (els.inputP1Name.value || '').trim();
    if (isP2p && selectedP2PRole === 'join') {
      if (curName === '' || curName === 'Player 1') {
        els.inputP1Name.value = 'Player 2';
      }
    } else if (curName === 'Player 2') {
      els.inputP1Name.value = 'Player 1';
    }

    if (els.detailsSalvoOptions) {
      els.detailsSalvoOptions.classList.toggle('hidden', isP2p && selectedP2PRole === 'join');
    }

    if (els.btnStartMatch) {
      els.btnStartMatch.textContent = isP2p
        ? selectedP2PRole === 'host'
          ? 'Create 20×20 Room & Show QR →'
          : 'Scan Host QR to Join →'
        : 'Start 20×20 Deployment →';
    }
  }

  function bindControls() {
    // Setup: Mode toggle (Same Device / CPU / 2 Devices QR)
    [els.btnModePvp, els.btnModeCpu, els.btnModeP2p].filter(Boolean).forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedMode = btn.dataset.mode === 'cpu' ? 'cpu' : btn.dataset.mode === 'p2p' ? 'p2p' : 'pvp';
        syncSetupModeUI();
      });
    });

    [els.btnP2pHost, els.btnP2pJoin].filter(Boolean).forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedP2PRole = btn.dataset.p2pRole === 'join' ? 'join' : 'host';
        syncSetupModeUI();
      });
    });

    // Setup: CPU Difficulty
    document.querySelectorAll('.diff-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDifficulty = btn.dataset.diff || 'medium';
        document.querySelectorAll('.diff-btn').forEach((b) => {
          const active = b.dataset.diff === selectedDifficulty;
          b.classList.toggle('diff-btn--active', active);
          b.setAttribute('aria-checked', String(active));
        });
      });
    });

    // Setup: Salvo Calculation Mode (Weighted vs Uniform)
    document.querySelectorAll('.salvo-mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedSalvoMode = btn.dataset.salvoMode === 'uniform' ? 'uniform' : 'weighted';
        document.querySelectorAll('.salvo-mode-btn').forEach((b) => {
          const active = b.dataset.salvoMode === selectedSalvoMode;
          b.classList.toggle('salvo-mode-btn--active', active);
          b.setAttribute('aria-checked', String(active));
        });
        updateSalvoPreviewUI();
      });
    });

    // Setup: Salvo Scale Pills (1..6)
    document.querySelectorAll('.scale-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedSalvoScale = Math.max(1, Math.min(6, Number(btn.dataset.scale) || 3));
        document.querySelectorAll('.scale-pill').forEach((b) => {
          const active = Number(b.dataset.scale) === selectedSalvoScale;
          b.classList.toggle('scale-pill--active', active);
          b.setAttribute('aria-checked', String(active));
        });
        updateSalvoPreviewUI();
      });
    });

    // Auto-select existing commander name on focus so players can overwrite immediately
    [els.inputP1Name, els.inputP2Name].forEach((inp) => {
      if (!inp) return;
      inp.addEventListener('focus', () => {
        setTimeout(() => inp.select(), 0);
      });
      inp.addEventListener('mouseup', (e) => {
        if (document.activeElement === inp) e.preventDefault();
      });
    });

    // Era selector buttons (Setup, Topbar Popover, Mobile Menu)
    document.querySelectorAll('.cannon-opt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyFleetStyle(btn.dataset.cannon, true);
      });
    });

    // Start match submit
    els.setupForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (selectedMode === 'p2p') {
        if (!p2p || !p2pModal) return;
        const myName =
          (els.inputP1Name.value || '').trim() ||
          (selectedP2PRole === 'host' ? 'Player 1' : 'Player 2');

        if (selectedP2PRole === 'host') {
          const hostConfig = {
            p1Name: myName,
            p2Name: 'Player 2',
            allowTouching: Boolean(els.optAllowTouching.checked),
            salvoMode: selectedSalvoMode,
            salvoScale: selectedSalvoScale,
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

      matchGeneration += 1;
      cancelPendingCpuTurn();
      cannonFX.cancel();
      hideSunkPopup();

      game.startNewMatch({
        mode: selectedMode,
        cpuDifficulty: selectedDifficulty,
        p1Name: els.inputP1Name.value,
        p2Name: els.inputP2Name.value,
        allowTouching: Boolean(els.optAllowTouching.checked),
        randomFirstPlayer: Boolean(els.optRandomFirst.checked),
        salvoMode: selectedSalvoMode,
        salvoScale: selectedSalvoScale
      });

      els.titleOverlay.classList.add('hidden');
      if (game.isCpuMode()) {
        beginDeployFor(1);
        setTicker('DEPLOY', null, `${game.state.players[1].name}, deploy your 7 ships across the 20×20 sea.`);
      } else {
        renderAll();
        showCurtainFor(1);
      }
    });

    // Privacy curtain buttons
    els.btnCurtainReady.addEventListener('click', () => {
      hideCurtain();
      if (game.state.phase === PHASES.P1_CURTAIN) {
        game.openDeployment(1);
        beginDeployFor(1);
      } else if (game.state.phase === PHASES.P2_CURTAIN) {
        game.openDeployment(2);
        beginDeployFor(2);
      }
    });

    els.btnCurtainMenu.addEventListener('click', openTitleSetup);

    // Deployment dock controls
    els.btnDeployMenu.addEventListener('click', openTitleSetup);

    els.btnRotate.addEventListener('click', () => {
      if (!activeDraft) return;
      const phase = game.state.phase;
      const playerId = phase === PHASES.P1_DEPLOY ? 1 : 2;
      if (isMobilePortrait() && focusedPlacedShipId) {
        handleInPlaceRotate(playerId, focusedPlacedShipId);
        return;
      }
      activeDraft.cycleRotation();
      Audio.playRotate();
      renderDeployDock();
      if (hoverCoord && hoverCoord.playerId === playerId) {
        renderGhost(playerId, activeDraft.preview(hoverCoord.row, hoverCoord.col));
      }
    });

    els.btnRandomize.addEventListener('click', () => {
      if (!activeDraft) return;
      const playerId = game.state.phase === PHASES.P1_DEPLOY ? 1 : 2;
      activeDraft.randomize();
      focusedPlacedShipId = null;
      Audio.playPlace();
      clearAllGhosts();
      renderShipsForPlayer(playerId);
      renderDeployDock();
    });

    els.btnClear.addEventListener('click', () => {
      if (!activeDraft) return;
      const playerId = game.state.phase === PHASES.P1_DEPLOY ? 1 : 2;
      activeDraft.clear();
      focusedPlacedShipId = null;
      clearAllGhosts();
      renderShipsForPlayer(playerId);
      renderDeployDock();
    });

    // Slop-tolerant touch/pen button binder so vertical touchscreen laptop flex/wobble never drops taps
    function bindTouchFriendlyButton(btn, handler) {
      if (!btn) return;
      let activePid = null;
      let suppressClickUntil = 0;

      btn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' || e.isPrimary === false || btn.disabled) return;
        e.preventDefault();
        activePid = e.pointerId;
        btn.classList.add('btn--touch-pressed');
        if (typeof btn.setPointerCapture === 'function') {
          try {
            btn.setPointerCapture(e.pointerId);
          } catch (_) {}
        }
      });

      function endTouch(e, isCancel) {
        if (activePid === null || e.pointerId !== activePid) return;
        activePid = null;
        btn.classList.remove('btn--touch-pressed');
        if (typeof btn.releasePointerCapture === 'function') {
          try {
            if (btn.hasPointerCapture && btn.hasPointerCapture(e.pointerId)) {
              btn.releasePointerCapture(e.pointerId);
            }
          } catch (_) {}
        }
        if (isCancel || btn.disabled) return;
        // Generous 20px lift-off slop margin around button bounds for vertical laptop touchscreens
        const r = btn.getBoundingClientRect();
        const pad = 20;
        if (
          e.clientX >= r.left - pad &&
          e.clientX <= r.right + pad &&
          e.clientY >= r.top - pad &&
          e.clientY <= r.bottom + pad
        ) {
          suppressClickUntil = Date.now() + 450;
          handler();
        }
      }

      btn.addEventListener('pointerup', (e) => endTouch(e, false));
      btn.addEventListener('pointercancel', (e) => endTouch(e, true));

      btn.addEventListener('click', () => {
        if (Date.now() < suppressClickUntil || btn.disabled) return;
        handler();
      });
    }

    bindTouchFriendlyButton(els.btnConfirmFleet, handleConfirmFleet);

    // Salvo plot actions (Desktop + Mobile)
    function handleClearSalvo() {
      if (!canHumanPlotNow()) return;
      game.clearQueuedTargets();
      renderPlotsForPlayer(game.opponentOf(game.state.activePlayer));
      renderStageLayout();
      sendP2PSalvoProgress();
    }

    function handleFireSalvo() {
      if (!canHumanPlotNow() || !game.isSalvoReady()) return;
      executeSalvo();
    }

    bindTouchFriendlyButton(els.btnClearSalvo, handleClearSalvo);
    bindTouchFriendlyButton(els.btnMobileClear, handleClearSalvo);
    bindTouchFriendlyButton(els.btnFireSalvo, handleFireSalvo);
    bindTouchFriendlyButton(els.btnMobileFire, handleFireSalvo);

    // Mobile quick-peek / end-of-game sea toggle
    els.btnMobilePeek.addEventListener('click', () => {
      if (game.state.phase === PHASES.GAME_OVER) {
        mobileGameOverSea = mobileGameOverSea === 1 ? 2 : 1;
        renderStageLayout();
        return;
      }
      if (
        game.state.phase === PHASES.SALVO_PLOT &&
        game.isP2PMode() &&
        !game.isLocalTurn() &&
        !(p2pSession && p2pSession.disconnectedMsg)
      ) {
        mobilePeekingEnemySea = !mobilePeekingEnemySea;
        renderStageLayout();
        return;
      }
      if (!canHumanPlotNow()) return;
      mobilePeekingOwnSea = !mobilePeekingOwnSea;
      renderStageLayout();
    });

    // Topbar & Mobile menu
    els.btnTheme.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = els.themePopover.classList.contains('hidden');
      els.themePopover.classList.toggle('hidden', !willOpen);
      els.btnTheme.setAttribute('aria-expanded', String(willOpen));
    });

    document.addEventListener('click', (e) => {
      if (!els.themePopover.contains(e.target) && e.target !== els.btnTheme) {
        closeThemePopover();
      }
    });

    els.btnSound.addEventListener('click', () => {
      Audio.toggleMute();
      syncSoundButton();
    });
    els.btnMobileSound.addEventListener('click', () => {
      Audio.toggleMute();
      syncSoundButton();
    });

    els.btnRules.addEventListener('click', openRulesModal);
    els.btnMobileRules.addEventListener('click', () => {
      els.mobileMenuModal.classList.add('hidden');
      openRulesModal();
    });
    els.btnCloseRules.addEventListener('click', () => els.rulesModal.classList.add('hidden'));
    els.btnCloseRulesBottom.addEventListener('click', () => els.rulesModal.classList.add('hidden'));

    els.btnNewGame.addEventListener('click', openTitleSetup);
    els.btnMobileNewGame.addEventListener('click', openTitleSetup);

    els.btnMobileMenu.addEventListener('click', () => {
      els.mobileMenuModal.classList.remove('hidden');
    });
    els.btnCloseMobileMenu.addEventListener('click', () => {
      els.mobileMenuModal.classList.add('hidden');
    });

    els.btnCloseSunkPopup.addEventListener('click', hideSunkPopup);
    els.btnShowVictory.addEventListener('click', showVictoryModal);
    els.btnMobileVictory.addEventListener('click', showVictoryModal);
    els.btnInspectBoards.addEventListener('click', () => els.victoryModal.classList.add('hidden'));
    els.btnPlayAgain.addEventListener('click', () => {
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
            els.victoryModal.classList.add('hidden');
            startP2PMatchFromConfig(p2pSession.hostConfig);
            return;
          }
        } else if (p2p.send({ type: 'REMATCH' })) {
          els.btnPlayAgain.textContent = 'Starting rematch…';
          els.btnPlayAgain.disabled = true;
          return;
        }
      }
      openTitleSetup();
    });

    // Keyboard shortcuts: R (cycle), H/V/D (family), Enter (fire when salvo full), Escape (close modals)
    document.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const key = e.key.toLowerCase();

      if (key === 'escape') {
        closeThemePopover();
        els.rulesModal.classList.add('hidden');
        els.mobileMenuModal.classList.add('hidden');
        hideSunkPopup();
        return;
      }

      const phase = game.state.phase;
      if ((phase === PHASES.P1_DEPLOY || phase === PHASES.P2_DEPLOY) && activeDraft) {
        const playerId = phase === PHASES.P1_DEPLOY ? 1 : 2;
        if (key === 'r') {
          activeDraft.cycleRotation();
          Audio.playRotate();
        } else if (key === 'h') {
          activeDraft.setRotationFamily('H');
          Audio.playRotate();
        } else if (key === 'v') {
          activeDraft.setRotationFamily('V');
          Audio.playRotate();
        } else if (key === 'd') {
          activeDraft.setRotationFamily('D');
          Audio.playRotate();
        } else {
          return;
        }
        renderDeployDock();
        if (hoverCoord && hoverCoord.playerId === playerId) {
          renderGhost(playerId, activeDraft.preview(hoverCoord.row, hoverCoord.col));
        }
        return;
      }

      if (key === 'enter' && canHumanPlotNow() && game.isSalvoReady()) {
        executeSalvo();
      }
    });

    window.addEventListener('resize', () => {
      syncViewportHeight();
      cannonFX.resize();
      if (seaFX) seaFX.resize();
      if (fireFX) fireFX.resize();
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => {
        syncViewportHeight();
        if (seaFX) seaFX.resize();
        if (fireFX) fireFX.resize();
      });
    }
    if (mobilePortraitMQ && typeof mobilePortraitMQ.addEventListener === 'function') {
      mobilePortraitMQ.addEventListener('change', () => {
        syncSetupCollapsibles();
        renderAll();
        if (seaFX) seaFX.resize();
        if (fireFX) fireFX.resize();
      });
    }
  }

  let seaFX = null;
  let fireFX = null;

  /* ========================================================================
     6. Bootstrap & Offline PWA Service Worker Registration
     ======================================================================== */

  function init() {
    if (els.appVersion) els.appVersion.textContent = APP_VERSION;
    if (cannonFX && typeof cannonFX.isLowPowerMode === 'function' && cannonFX.isLowPowerMode()) {
      document.body.classList.add('perf-lite');
    }
    syncViewportHeight();
    buildBoardDOM(1);
    buildBoardDOM(2);
    buildThemeControls();

    if (SalvoSeaFX && typeof SalvoSeaFX.createSeaAmbientController === 'function') {
      seaFX = SalvoSeaFX.createSeaAmbientController([els.seaFxCanvases[1], els.seaFxCanvases[2]]);
      seaFX.start();
    }
    if (SalvoSeaFX && typeof SalvoSeaFX.createFireAtlasController === 'function') {
      fireFX = SalvoSeaFX.createFireAtlasController([els.fireFxCanvases[1], els.fireFxCanvases[2]]);
    }

    // Restore shared theme & fleet era preferences without forcing localStorage write
    let savedTheme = 'classic';
    let savedEra = 'classic';
    try {
      const t = localStorage.getItem(THEME_STORAGE_KEY);
      if (t && THEMES.some((x) => x.id === t)) savedTheme = t;
      const era = localStorage.getItem(ERA_STORAGE_KEY) || localStorage.getItem('battleships_cannon_style');
      if (era === 'modern' || era === 'classic') savedEra = era;
    } catch (_) {}

    applyTheme(savedTheme, false);
    applyFleetStyle(savedEra, false);
    syncSoundButton();
    syncSetupCollapsibles();
    updateSalvoPreviewUI();

    bindBoardInteractions(1);
    bindBoardInteractions(2);
    bindControls();
    wireP2P();
    syncSetupModeUI();
    renderAll();

    // Register shared offline PWA service worker with updateViaCache: 'none'
    if (
      'serviceWorker' in navigator &&
      (window.location.protocol === 'https:' || window.location.hostname === 'localhost')
    ) {
      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch(() => {});

      let swRefreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (swRefreshing) return;
        swRefreshing = true;
        window.location.reload();
      });
    }
  }

  init();
})(typeof window !== 'undefined' ? window : globalThis);
