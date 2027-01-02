(function (global) {
  'use strict';

  const Rules =
    (global.Battleship && global.Battleship.SalvoRules) ||
    (typeof require !== 'undefined' ? require('./salvo-rules.js') : null);

  const PHASES = Object.freeze({
    TITLE: 'TITLE',
    P1_CURTAIN: 'P1_CURTAIN',
    P1_DEPLOY: 'P1_DEPLOY',
    P2_CURTAIN: 'P2_CURTAIN',
    P2_DEPLOY: 'P2_DEPLOY',
    WAITING_OPPONENT: 'WAITING_OPPONENT',
    SALVO_PLOT: 'SALVO_PLOT',
    BARRAGE_ANIMATING: 'BARRAGE_ANIMATING',
    GAME_OVER: 'GAME_OVER'
  });

  function createEmptyGrid() {
    const grid = [];
    for (let r = 0; r < Rules.BOARD_SIZE; r++) {
      grid.push(new Array(Rules.BOARD_SIZE).fill(null));
    }
    return grid;
  }

  function createPlayerState(id, name) {
    return {
      id,
      name,
      ships: [],
      shipGrid: createEmptyGrid(),
      shotsReceived: createEmptyGrid(),
      stats: {
        salvosFired: 0,
        shotsFired: 0,
        hits: 0,
        misses: 0,
        shipsSunk: 0
      }
    };
  }

  function createSalvoGameState() {
    const state = {
      phase: PHASES.TITLE,
      options: {
        mode: 'pvp', // 'pvp' | 'cpu' | 'p2p'
        localPlayerId: 1, // used in 'p2p' mode (1 = Host, 2 = Guest)
        cpuDifficulty: 'medium', // 'easy' | 'medium' | 'hard'
        allowTouching: false, // Amiga Battle Ships default: ships cannot touch
        randomFirstPlayer: false,
        salvoMode: 'weighted', // 'weighted' | 'uniform'
        salvoScale: 2 // 1..6 (default 2 -> 14 max weighted shots / 2 shots per ship uniform)
      },
      players: {
        1: createPlayerState(1, 'Player 1'),
        2: createPlayerState(2, 'Player 2')
      },
      activePlayer: 1,
      turnNumber: 1,
      winner: null,
      queuedTargets: [], // [{ row, col, coord }]
      pendingSalvo: null, // { turnNumber, attackerId, defenderId, shots: [...] }
      history: []
    };

    function opponentOf(playerId) {
      return playerId === 1 ? 2 : 1;
    }

    function countOpenCells(defenderId) {
      const grid = state.players[defenderId].shotsReceived;
      let open = 0;
      for (let r = 0; r < Rules.BOARD_SIZE; r++) {
        for (let c = 0; c < Rules.BOARD_SIZE; c++) {
          if (grid[r][c] === null) open++;
        }
      }
      return open;
    }

    function getAliveShipIds(playerId) {
      return state.players[playerId].ships.filter((s) => !s.sunk).map((s) => s.shipId);
    }

    function getSalvoBudget(playerId) {
      const pid = playerId || state.activePlayer;
      const defId = opponentOf(pid);
      return Rules.computeSalvoBudget(
        getAliveShipIds(pid),
        state.options,
        countOpenCells(defId)
      );
    }

    function startNewMatch(config) {
      const cfg = config || {};
      const mode = cfg.mode === 'cpu' ? 'cpu' : cfg.mode === 'p2p' ? 'p2p' : 'pvp';
      const localPlayerId = mode === 'p2p' && cfg.localPlayerId === 2 ? 2 : 1;
      const cpuDifficulty = ['easy', 'medium', 'hard'].includes(cfg.cpuDifficulty)
        ? cfg.cpuDifficulty
        : 'medium';
      const diffLabel = cpuDifficulty.charAt(0).toUpperCase() + cpuDifficulty.slice(1);

      const p1Name = (cfg.p1Name || 'Player 1').trim() || 'Player 1';
      const p2Name =
        mode === 'cpu'
          ? `CPU (${diffLabel})`
          : (cfg.p2Name || 'Player 2').trim() || 'Player 2';

      state.options.mode = mode;
      state.options.localPlayerId = localPlayerId;
      state.options.cpuDifficulty = cpuDifficulty;
      state.options.allowTouching = cfg.allowTouching !== undefined ? Boolean(cfg.allowTouching) : false;
      state.options.randomFirstPlayer = Boolean(cfg.randomFirstPlayer);
      state.options.salvoMode = cfg.salvoMode === 'uniform' ? 'uniform' : 'weighted';
      state.options.salvoScale = Math.max(1, Math.min(6, Number(cfg.salvoScale) || 2));

      state.players = {
        1: createPlayerState(1, p1Name),
        2: createPlayerState(2, p2Name)
      };

      if (mode === 'p2p') {
        const remoteId = opponentOf(localPlayerId);
        state.players[remoteId].ships = Rules.FLEET.map((spec) => ({
          shipId: spec.id,
          name: spec.name,
          cellsCount: spec.cellsCount,
          row: -1,
          col: -1,
          rotation: spec.rotations[0],
          cells: [],
          hits: [],
          sunk: false,
          hidden: true
        }));
      }

      if (cfg.firstPlayer === 1 || cfg.firstPlayer === 2) {
        state.activePlayer = cfg.firstPlayer;
      } else {
        state.activePlayer = state.options.randomFirstPlayer
          ? Math.random() < 0.5
            ? 1
            : 2
          : 1;
      }
      state.turnNumber = 1;
      state.winner = null;
      state.queuedTargets = [];
      state.pendingSalvo = null;
      state.history = [];
      if (mode === 'p2p') {
        state.phase = localPlayerId === 1 ? PHASES.P1_DEPLOY : PHASES.P2_DEPLOY;
      } else {
        state.phase = mode === 'cpu' ? PHASES.P1_DEPLOY : PHASES.P1_CURTAIN;
      }
      return state;
    }

    function openDeployment(playerId) {
      if (playerId === 1 && state.phase === PHASES.P1_CURTAIN) {
        state.phase = PHASES.P1_DEPLOY;
        return true;
      }
      if (playerId === 2 && state.phase === PHASES.P2_CURTAIN) {
        state.phase = PHASES.P2_DEPLOY;
        return true;
      }
      return false;
    }

    function lockFleet(playerId, placements) {
      const expectedPhase = playerId === 1 ? PHASES.P1_DEPLOY : PHASES.P2_DEPLOY;
      if (state.phase !== expectedPhase) {
        throw new Error(`Cannot lock fleet for Player ${playerId} in phase ${state.phase}`);
      }
      if (!Rules.isFleetComplete(placements, { allowTouching: state.options.allowTouching })) {
        throw new Error('20x20 fleet placement is incomplete or invalid.');
      }

      const player = state.players[playerId];
      player.shipGrid = createEmptyGrid();
      player.shotsReceived = createEmptyGrid();
      player.ships = placements.map((p) => {
        const record = {
          shipId: p.shipId,
          name: p.name,
          cellsCount: p.cellsCount,
          row: p.row,
          col: p.col,
          rotation: p.rotation,
          cells: p.cells.map((c) => ({ row: c.row, col: c.col })),
          hits: [],
          sunk: false
        };
        for (let i = 0; i < record.cells.length; i++) {
          const c = record.cells[i];
          player.shipGrid[c.row][c.col] = record.shipId;
        }
        return record;
      });

      if (state.options.mode === 'p2p') {
        state.queuedTargets = [];
        state.phase = PHASES.WAITING_OPPONENT;
        return true;
      }

      if (playerId === 1) {
        state.phase = state.options.mode === 'cpu' ? PHASES.P2_DEPLOY : PHASES.P2_CURTAIN;
      } else {
        state.queuedTargets = [];
        state.phase = PHASES.SALVO_PLOT;
      }
      return true;
    }

    function startP2PBattle() {
      if (state.options.mode !== 'p2p' || state.phase !== PHASES.WAITING_OPPONENT) {
        return false;
      }
      state.queuedTargets = [];
      state.phase = PHASES.SALVO_PLOT;
      return true;
    }

    function isCpuMode() {
      return state.options.mode === 'cpu';
    }

    function isP2PMode() {
      return state.options.mode === 'p2p';
    }

    function getLocalPlayerId() {
      return state.options.mode === 'p2p' ? state.options.localPlayerId : 1;
    }

    function isLocalTurn() {
      if (state.phase !== PHASES.SALVO_PLOT) return false;
      if (state.options.mode === 'cpu') return state.activePlayer === 1;
      if (state.options.mode === 'p2p') return state.activePlayer === state.options.localPlayerId;
      return true;
    }

    function isCpuTurn() {
      return (
        state.options.mode === 'cpu' &&
        state.phase === PHASES.SALVO_PLOT &&
        state.activePlayer === 2
      );
    }

    function canPlotAt(defenderId, row, col) {
      if (state.phase !== PHASES.SALVO_PLOT) return false;
      if (defenderId !== opponentOf(state.activePlayer)) return false;
      if (!Rules.isInBounds(row, col)) return false;
      return state.players[defenderId].shotsReceived[row][col] === null;
    }

    function togglePlotTarget(defenderId, row, col) {
      if (!canPlotAt(defenderId, row, col)) return { ok: false, action: 'invalid' };
      const existingIdx = state.queuedTargets.findIndex((t) => t.row === row && t.col === col);
      if (existingIdx >= 0) {
        state.queuedTargets.splice(existingIdx, 1);
        return { ok: true, action: 'removed', count: state.queuedTargets.length };
      }
      const budget = getSalvoBudget(state.activePlayer);
      if (state.queuedTargets.length >= budget) {
        return { ok: false, action: 'full', count: state.queuedTargets.length, budget };
      }
      state.queuedTargets.push({ row, col, coord: Rules.coordLabel(row, col) });
      return { ok: true, action: 'added', count: state.queuedTargets.length, budget };
    }

    function movePlotTarget(defenderId, fromRow, fromCol, toRow, toCol) {
      if (!canPlotAt(defenderId, toRow, toCol)) return { ok: false, action: 'invalid' };
      const fromIdx = state.queuedTargets.findIndex((t) => t.row === fromRow && t.col === fromCol);
      if (fromIdx < 0) return { ok: false, action: 'missing' };
      const alreadyAtDest = state.queuedTargets.some((t) => t.row === toRow && t.col === toCol);
      if (alreadyAtDest) return { ok: false, action: 'occupied' };
      state.queuedTargets[fromIdx] = {
        row: toRow,
        col: toCol,
        coord: Rules.coordLabel(toRow, toCol)
      };
      return { ok: true, action: 'moved', index: fromIdx, count: state.queuedTargets.length };
    }

    function clearQueuedTargets() {
      state.queuedTargets = [];
    }

    function isSalvoReady() {
      if (state.phase !== PHASES.SALVO_PLOT) return false;
      const budget = getSalvoBudget(state.activePlayer);
      return budget > 0 && state.queuedTargets.length === budget;
    }

    /**
     * Begins the barrage for either the human's queuedTargets or an explicit CPU target array.
     * Precomputes exact per-shot outcomes (including mid-salvo sinkings and early victory cutoff).
     */
    function beginSalvo(explicitTargets) {
      if (state.phase !== PHASES.SALVO_PLOT) return null;
      const attackerId = state.activePlayer;
      const defenderId = opponentOf(attackerId);
      const defender = state.players[defenderId];
      const budget = getSalvoBudget(attackerId);
      const rawTargets = Array.isArray(explicitTargets) ? explicitTargets : state.queuedTargets;

      if (rawTargets.length === 0 || rawTargets.length > budget) return null;

      // Deduplicate and validate all target coordinates
      const seen = new Set();
      const validTargets = [];
      for (let i = 0; i < rawTargets.length; i++) {
        const t = rawTargets[i];
        if (!Rules.isInBounds(t.row, t.col)) return null;
        if (defender.shotsReceived[t.row][t.col] !== null) return null;
        const key = `${t.row},${t.col}`;
        if (seen.has(key)) return null;
        seen.add(key);
        validTargets.push({ row: t.row, col: t.col, coord: Rules.coordLabel(t.row, t.col) });
      }

      // Map every salvo shot to the exact surviving attacker ship responsible for firing it
      const attacker = state.players[attackerId];
      const shipStatusById = new Map(attacker.ships.map((s) => [s.shipId, s]));
      const shipQuotas = [];
      const shooterQueue = [];
      for (let si = 0; si < Rules.FLEET.length; si++) {
        const spec = Rules.FLEET[si];
        const rec = shipStatusById.get(spec.id);
        const alive = Boolean(rec && !rec.sunk);
        const quota = alive ? Rules.computeShipShots(spec.id, state.options) : 0;
        shipQuotas.push({ shipId: spec.id, alive, totalShots: quota });
        for (let q = 0; q < quota; q++) {
          shooterQueue.push(spec.id);
        }
      }

      // Simulate cumulative hit counts across this salvo so sink/victory triggers on exact shot
      const simHits = new Map();
      const simSunk = new Set();
      defender.ships.forEach((s) => {
        simHits.set(s.shipId, s.hits.length);
        if (s.sunk) simSunk.add(s.shipId);
      });

      const shots = [];
      for (let i = 0; i < validTargets.length; i++) {
        const t = validTargets[i];
        const shipId = defender.shipGrid[t.row][t.col];
        const isHit = shipId !== null;
        let sunkShip = null;
        let isVictory = false;

        if (isHit) {
          const ship = defender.ships.find((s) => s.shipId === shipId);
          const nextCount = (simHits.get(shipId) || 0) + 1;
          simHits.set(shipId, nextCount);
          if (nextCount >= ship.cellsCount && !simSunk.has(shipId)) {
            simSunk.add(shipId);
            sunkShip = { shipId: ship.shipId, name: ship.name, cellsCount: ship.cellsCount };
            if (simSunk.size === defender.ships.length) {
              isVictory = true;
            }
          }
        }

        shots.push({
          index: i,
          attackerId,
          defenderId,
          shooterShipId: shooterQueue[i] || (shooterQueue.length > 0 ? shooterQueue[shooterQueue.length - 1] : null),
          row: t.row,
          col: t.col,
          coord: t.coord,
          isHit,
          shipId,
          sunkShip,
          isVictory,
          resolved: false
        });

        // Stop firing redundant shells once all enemy ships are destroyed
        if (isVictory) break;
      }

      // Trim displayed shipQuotas if open cells or early victory capped total shots
      const actualPerShip = {};
      shots.forEach((s) => {
        if (s.shooterShipId) actualPerShip[s.shooterShipId] = (actualPerShip[s.shooterShipId] || 0) + 1;
      });
      shipQuotas.forEach((q) => {
        q.plannedShots = actualPerShip[q.shipId] || 0;
      });

      state.queuedTargets = [];
      state.phase = PHASES.BARRAGE_ANIMATING;
      state.pendingSalvo = {
        turnNumber: state.turnNumber,
        attackerId,
        defenderId,
        shipQuotas,
        shots,
        hitsCount: 0,
        missesCount: 0,
        sunkShipIds: []
      };

      return state.pendingSalvo;
    }

    /**
     * Applies a remote defender's authoritative SALVO_RESULT array on the attacker's device
     * without ever knowing unrevealed enemy ship positions.
     */
    function beginRemoteSalvo(defenderId, remoteShots) {
      if (state.options.mode !== 'p2p' || state.phase !== PHASES.SALVO_PLOT) return null;
      const attackerId = state.activePlayer;
      if (defenderId !== opponentOf(attackerId)) return null;
      if (!Array.isArray(remoteShots) || remoteShots.length === 0) return null;

      const attacker = state.players[attackerId];
      const defender = state.players[defenderId];

      const shipStatusById = new Map(attacker.ships.map((s) => [s.shipId, s]));
      const shipQuotas = [];
      const shooterQueue = [];
      for (let si = 0; si < Rules.FLEET.length; si++) {
        const spec = Rules.FLEET[si];
        const rec = shipStatusById.get(spec.id);
        const alive = Boolean(rec && !rec.sunk);
        const quota = alive ? Rules.computeShipShots(spec.id, state.options) : 0;
        shipQuotas.push({ shipId: spec.id, alive, totalShots: quota });
        for (let q = 0; q < quota; q++) {
          shooterQueue.push(spec.id);
        }
      }

      const seen = new Set();
      const shots = [];
      for (let i = 0; i < remoteShots.length; i++) {
        const rs = remoteShots[i];
        if (!rs || !Rules.isInBounds(rs.row, rs.col)) return null;
        if (defender.shotsReceived[rs.row][rs.col] !== null) return null;
        const key = `${rs.row},${rs.col}`;
        if (seen.has(key)) return null;
        seen.add(key);

        let sunkSummary = null;
        if (rs.sunkShip && rs.sunkShip.shipId && Array.isArray(rs.sunkShip.cells)) {
          const existing = defender.ships.find((s) => s.shipId === rs.sunkShip.shipId);
          if (existing) {
            existing.row = rs.sunkShip.row;
            existing.col = rs.sunkShip.col;
            existing.rotation = rs.sunkShip.rotation;
            existing.cells = rs.sunkShip.cells.map((c) => ({ row: c.row, col: c.col }));
            existing.hidden = false;
          }
          for (let ci = 0; ci < rs.sunkShip.cells.length; ci++) {
            const c = rs.sunkShip.cells[ci];
            if (Rules.isInBounds(c.row, c.col)) {
              defender.shipGrid[c.row][c.col] = rs.sunkShip.shipId;
            }
          }
          sunkSummary = {
            shipId: rs.sunkShip.shipId,
            name: rs.sunkShip.name || (existing ? existing.name : rs.sunkShip.shipId),
            cellsCount: rs.sunkShip.cellsCount || rs.sunkShip.cells.length
          };
        }

        shots.push({
          index: i,
          attackerId,
          defenderId,
          shooterShipId:
            rs.shooterShipId ||
            shooterQueue[i] ||
            (shooterQueue.length > 0 ? shooterQueue[shooterQueue.length - 1] : null),
          row: rs.row,
          col: rs.col,
          coord: Rules.coordLabel(rs.row, rs.col),
          isHit: Boolean(rs.isHit),
          shipId: sunkSummary ? sunkSummary.shipId : null,
          sunkShip: sunkSummary,
          isVictory: Boolean(rs.isVictory),
          isRemoteAuth: true,
          resolved: false
        });
      }

      const actualPerShip = {};
      shots.forEach((s) => {
        if (s.shooterShipId) actualPerShip[s.shooterShipId] = (actualPerShip[s.shooterShipId] || 0) + 1;
      });
      shipQuotas.forEach((q) => {
        q.plannedShots = actualPerShip[q.shipId] || 0;
      });

      state.queuedTargets = [];
      state.phase = PHASES.BARRAGE_ANIMATING;
      state.pendingSalvo = {
        turnNumber: state.turnNumber,
        attackerId,
        defenderId,
        shipQuotas,
        shots,
        hitsCount: 0,
        missesCount: 0,
        sunkShipIds: []
      };

      return state.pendingSalvo;
    }

    /**
     * Populates the remote opponent's full 7-ship 20x20 fleet at GAME_OVER for inspection & SHA-256 verification.
     */
    function revealRemoteFleet(remotePlayerId, placements) {
      if (!Array.isArray(placements) || placements.length !== Rules.FLEET.length) return false;
      const player = state.players[remotePlayerId];
      if (!player) return false;

      const prevSunk = new Set(player.ships.filter((s) => s.sunk).map((s) => s.shipId));
      player.shipGrid = createEmptyGrid();
      player.ships = placements.map((p) => {
        const cells = (p.cells || []).map((c) => ({ row: c.row, col: c.col }));
        const hits = cells.filter(
          (c) => Rules.isInBounds(c.row, c.col) && player.shotsReceived[c.row][c.col] === 'hit'
        );
        const record = {
          shipId: p.shipId,
          name: p.name,
          cellsCount: p.cellsCount || cells.length,
          row: p.row,
          col: p.col,
          rotation: p.rotation,
          cells,
          hits,
          sunk: prevSunk.has(p.shipId) || hits.length >= (p.cellsCount || cells.length),
          hidden: false
        };
        for (let i = 0; i < record.cells.length; i++) {
          const c = record.cells[i];
          if (Rules.isInBounds(c.row, c.col)) {
            player.shipGrid[c.row][c.col] = record.shipId;
          }
        }
        return record;
      });
      return true;
    }

    /**
     * Commits an individual salvo shot at the exact frame its shell impacts.
     */
    function resolveSalvoShot(index) {
      const salvo = state.pendingSalvo;
      if (!salvo || !salvo.shots[index]) return null;
      const shot = salvo.shots[index];
      if (shot.resolved) return shot;

      const attacker = state.players[shot.attackerId];
      const defender = state.players[shot.defenderId];

      attacker.stats.shotsFired += 1;
      defender.shotsReceived[shot.row][shot.col] = shot.isHit ? 'hit' : 'miss';

      let fullSunkShip = null;
      if (shot.isHit) {
        attacker.stats.hits += 1;
        salvo.hitsCount += 1;
        if (shot.isRemoteAuth) {
          if (shot.sunkShip) {
            const ship = defender.ships.find((s) => s.shipId === shot.sunkShip.shipId);
            if (ship && !ship.sunk) {
              ship.hits = ship.cells.map((c) => ({ row: c.row, col: c.col }));
              ship.sunk = true;
              attacker.stats.shipsSunk += 1;
              salvo.sunkShipIds.push(ship.shipId);
              fullSunkShip = ship;
            }
          }
        } else {
          const ship = defender.ships.find((s) => s.shipId === shot.shipId);
          ship.hits.push({ row: shot.row, col: shot.col });
          if (ship.hits.length >= ship.cellsCount && !ship.sunk) {
            ship.sunk = true;
            attacker.stats.shipsSunk += 1;
            salvo.sunkShipIds.push(ship.shipId);
            fullSunkShip = ship;
          }
        }
      } else {
        attacker.stats.misses += 1;
        salvo.missesCount += 1;
      }

      shot.resolved = true;
      shot.fullSunkShip = fullSunkShip;

      if (shot.isVictory) {
        state.winner = shot.attackerId;
      }

      return shot;
    }

    function completeSalvoTurn() {
      const salvo = state.pendingSalvo;
      if (!salvo) return { phase: state.phase, activePlayer: state.activePlayer };

      for (let i = 0; i < salvo.shots.length; i++) {
        if (!salvo.shots[i].resolved) {
          resolveSalvoShot(i);
        }
      }

      const attacker = state.players[salvo.attackerId];
      const defender = state.players[salvo.defenderId];
      attacker.stats.salvosFired += 1;

      const summary = {
        turnNumber: salvo.turnNumber,
        attackerId: salvo.attackerId,
        attackerName: attacker.name,
        defenderId: salvo.defenderId,
        defenderName: defender.name,
        totalShots: salvo.shots.length,
        hits: salvo.hitsCount,
        misses: salvo.missesCount,
        sunkShipIds: salvo.sunkShipIds.slice()
      };
      state.history.unshift(summary);
      state.pendingSalvo = null;
      state.queuedTargets = [];

      if (state.winner !== null) {
        state.phase = PHASES.GAME_OVER;
        return { phase: state.phase, winner: state.winner, summary };
      }

      state.activePlayer = opponentOf(state.activePlayer);
      state.turnNumber += 1;
      state.phase = PHASES.SALVO_PLOT;
      return { phase: state.phase, activePlayer: state.activePlayer, summary };
    }

    function getCpuObservation() {
      const p1 = state.players[1];
      return {
        shotsReceived: p1.shotsReceived.map((r) => r.slice()),
        sunkShips: p1.ships
          .filter((s) => s.sunk)
          .map((s) => ({
            shipId: s.shipId,
            cellsCount: s.cellsCount,
            cells: s.cells.map((c) => ({ row: c.row, col: c.col }))
          })),
        remainingShipIds: p1.ships.filter((s) => !s.sunk).map((s) => s.shipId),
        allowTouching: state.options.allowTouching,
        salvoBudget: getSalvoBudget(2)
      };
    }

    function getAccuracy(playerId) {
      const st = state.players[playerId].stats;
      if (st.shotsFired === 0) return 0;
      return Math.round((st.hits / st.shotsFired) * 100);
    }

    function returnToTitle() {
      state.phase = PHASES.TITLE;
      state.queuedTargets = [];
      state.pendingSalvo = null;
      state.winner = null;
    }

    return {
      state,
      PHASES,
      opponentOf,
      countOpenCells,
      getAliveShipIds,
      getSalvoBudget,
      startNewMatch,
      openDeployment,
      lockFleet,
      startP2PBattle,
      isCpuMode,
      isP2PMode,
      getLocalPlayerId,
      isLocalTurn,
      isCpuTurn,
      canPlotAt,
      togglePlotTarget,
      movePlotTarget,
      clearQueuedTargets,
      isSalvoReady,
      beginSalvo,
      beginRemoteSalvo,
      revealRemoteFleet,
      resolveSalvoShot,
      completeSalvoTurn,
      getCpuObservation,
      getAccuracy,
      returnToTitle
    };
  }

  const SalvoState = {
    PHASES,
    createSalvoGameState
  };

  global.Battleship = global.Battleship || {};
  global.Battleship.SalvoState = SalvoState;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SalvoState;
  }
})(typeof window !== 'undefined' ? window : globalThis);
