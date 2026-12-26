(function (global) {
  'use strict';

  const Rules =
    (global.Battleship && global.Battleship.Rules) ||
    (typeof require !== 'undefined' ? require('./rules.js') : null);

  const PHASES = Object.freeze({
    TITLE: 'TITLE',
    P1_CURTAIN: 'P1_CURTAIN',
    P1_DEPLOY: 'P1_DEPLOY',
    P2_CURTAIN: 'P2_CURTAIN',
    P2_DEPLOY: 'P2_DEPLOY',
    BATTLE_TURN: 'BATTLE_TURN',
    CANNON_ANIMATING: 'CANNON_ANIMATING',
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
        shotsFired: 0,
        hits: 0,
        misses: 0,
        shipsSunk: 0
      }
    };
  }

  function createGameState() {
    const state = {
      phase: PHASES.TITLE,
      options: {
        mode: 'pvp', // 'pvp' | 'cpu'
        cpuDifficulty: 'medium', // 'easy' | 'medium' | 'hard'
        allowTouching: true,
        randomFirstPlayer: false,
        bonusTurnOnHit: false,
        confirmToFire: false
      },
      players: {
        1: createPlayerState(1, 'Player 1'),
        2: createPlayerState(2, 'Player 2')
      },
      activePlayer: 1,
      turnNumber: 1,
      winner: null,
      pendingShot: null,
      history: []
    };

    function opponentOf(playerId) {
      return playerId === 1 ? 2 : 1;
    }

    function startNewMatch(config) {
      const cfg = config || {};
      const mode = cfg.mode === 'cpu' ? 'cpu' : 'pvp';
      const cpuDifficulty = ['easy', 'medium', 'hard'].includes(cfg.cpuDifficulty)
        ? cfg.cpuDifficulty
        : 'medium';
      const diffLabel =
        cpuDifficulty.charAt(0).toUpperCase() + cpuDifficulty.slice(1);

      const p1Name = (cfg.p1Name || 'Player 1').trim() || 'Player 1';
      const p2Name =
        mode === 'cpu'
          ? `CPU (${diffLabel})`
          : (cfg.p2Name || 'Player 2').trim() || 'Player 2';

      state.options.mode = mode;
      state.options.cpuDifficulty = cpuDifficulty;
      state.options.allowTouching = cfg.allowTouching !== undefined ? Boolean(cfg.allowTouching) : true;
      state.options.randomFirstPlayer = Boolean(cfg.randomFirstPlayer);
      state.options.bonusTurnOnHit = Boolean(cfg.bonusTurnOnHit);
      state.options.confirmToFire = Boolean(cfg.confirmToFire);

      state.players = {
        1: createPlayerState(1, p1Name),
        2: createPlayerState(2, p2Name)
      };
      state.activePlayer = state.options.randomFirstPlayer
        ? Math.random() < 0.5
          ? 1
          : 2
        : 1;
      state.turnNumber = 1;
      state.winner = null;
      state.pendingShot = null;
      state.history = [];
      // In vs-CPU mode there is no second human watching, so skip privacy curtains
      state.phase = mode === 'cpu' ? PHASES.P1_DEPLOY : PHASES.P1_CURTAIN;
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
        throw new Error('Fleet placement is incomplete or invalid.');
      }

      const player = state.players[playerId];
      player.shipGrid = createEmptyGrid();
      player.shotsReceived = createEmptyGrid();
      player.ships = placements.map((p) => {
        const shipRecord = {
          shipId: p.shipId,
          name: p.name,
          length: p.length,
          row: p.row,
          col: p.col,
          orientation: p.orientation,
          cells: p.cells.map((c) => ({ row: c.row, col: c.col })),
          hits: [],
          sunk: false
        };
        for (let i = 0; i < shipRecord.cells.length; i++) {
          const c = shipRecord.cells[i];
          player.shipGrid[c.row][c.col] = shipRecord.shipId;
        }
        return shipRecord;
      });

      if (playerId === 1) {
        state.phase = state.options.mode === 'cpu' ? PHASES.P2_DEPLOY : PHASES.P2_CURTAIN;
      } else {
        state.phase = PHASES.BATTLE_TURN;
      }
      return true;
    }

    function isCpuMode() {
      return state.options.mode === 'cpu';
    }

    function isCpuTurn() {
      return (
        state.options.mode === 'cpu' &&
        state.phase === PHASES.BATTLE_TURN &&
        state.activePlayer === 2
      );
    }

    /**
     * Returns strictly public board information about Player 1's sea for the CPU AI
     * (never exposes intact ship coordinates).
     */
    function getCpuObservation() {
      const p1 = state.players[1];
      return {
        shotsReceived: p1.shotsReceived.map((row) => row.slice()),
        sunkShips: p1.ships
          .filter((s) => s.sunk)
          .map((s) => ({
            shipId: s.shipId,
            name: s.name,
            length: s.length,
            cells: s.cells.map((c) => ({ row: c.row, col: c.col }))
          })),
        remainingShipLengths: p1.ships.filter((s) => !s.sunk).map((s) => s.length),
        allowTouching: state.options.allowTouching
      };
    }

    function canFireAt(defenderId, row, col) {
      if (state.phase !== PHASES.BATTLE_TURN) return false;
      if (defenderId !== opponentOf(state.activePlayer)) return false;
      if (!Rules.isInBounds(row, col)) return false;
      return state.players[defenderId].shotsReceived[row][col] === null;
    }

    /**
     * Locks input into CANNON_ANIMATING and computes shot outcome without
     * mutating the board yet (board mutates on exact impact via resolvePendingShot).
     */
    function beginShot(defenderId, row, col) {
      if (!canFireAt(defenderId, row, col)) return null;
      const attackerId = state.activePlayer;
      const defender = state.players[defenderId];
      const shipId = defender.shipGrid[row][col];
      const isHit = shipId !== null;
      let sunkShip = null;
      let isVictory = false;

      if (isHit) {
        const targetShip = defender.ships.find((s) => s.shipId === shipId);
        const alreadyHitCount = targetShip.hits.length;
        const willSink = alreadyHitCount + 1 >= targetShip.length;
        if (willSink) {
          sunkShip = {
            shipId: targetShip.shipId,
            name: targetShip.name,
            length: targetShip.length
          };
          const otherUnsunk = defender.ships.filter(
            (s) => s.shipId !== shipId && !s.sunk
          );
          isVictory = otherUnsunk.length === 0;
        }
      }

      state.phase = PHASES.CANNON_ANIMATING;
      state.pendingShot = {
        turnNumber: state.turnNumber,
        attackerId,
        defenderId,
        row,
        col,
        coord: Rules.coordLabel(row, col),
        isHit,
        shipId,
        sunkShip,
        isVictory,
        resolved: false
      };

      return { ...state.pendingShot };
    }

    /**
     * Commits the pending shot at the exact moment the cannonball impacts the square.
     */
    function resolvePendingShot() {
      const shot = state.pendingShot;
      if (!shot || shot.resolved) return shot;

      const attacker = state.players[shot.attackerId];
      const defender = state.players[shot.defenderId];

      attacker.stats.shotsFired += 1;
      defender.shotsReceived[shot.row][shot.col] = shot.isHit ? 'hit' : 'miss';

      let fullSunkShip = null;
      if (shot.isHit) {
        attacker.stats.hits += 1;
        const ship = defender.ships.find((s) => s.shipId === shot.shipId);
        ship.hits.push({ row: shot.row, col: shot.col });
        if (ship.hits.length >= ship.length) {
          ship.sunk = true;
          attacker.stats.shipsSunk += 1;
          fullSunkShip = ship;
        }
      } else {
        attacker.stats.misses += 1;
      }

      shot.resolved = true;
      shot.fullSunkShip = fullSunkShip;

      state.history.unshift({
        turnNumber: shot.turnNumber,
        attackerId: shot.attackerId,
        attackerName: attacker.name,
        defenderId: shot.defenderId,
        defenderName: defender.name,
        coord: shot.coord,
        isHit: shot.isHit,
        sunkShipId: fullSunkShip ? fullSunkShip.shipId : null,
        sunkShipName: fullSunkShip ? fullSunkShip.name : null
      });

      if (shot.isVictory) {
        state.winner = shot.attackerId;
      }

      return shot;
    }

    /**
     * Completes the turn once the cannon finishes retracting.
     * Official Hasbro rules alternate every turn; when bonusTurnOnHit is enabled,
     * a direct hit grants the active player another shot.
     */
    function completeTurn() {
      const shot = state.pendingShot;
      if (shot && !shot.resolved) {
        resolvePendingShot();
      }
      const keepTurn = Boolean(state.options.bonusTurnOnHit && shot && shot.isHit);
      state.pendingShot = null;

      if (state.winner !== null) {
        state.phase = PHASES.GAME_OVER;
        return { phase: state.phase, winner: state.winner, bonusTurn: false };
      }

      if (!keepTurn) {
        state.activePlayer = opponentOf(state.activePlayer);
      }
      state.turnNumber += 1;
      state.phase = PHASES.BATTLE_TURN;
      return { phase: state.phase, activePlayer: state.activePlayer, bonusTurn: keepTurn };
    }

    function setBonusTurnOnHit(enabled) {
      state.options.bonusTurnOnHit = Boolean(enabled);
      return state.options.bonusTurnOnHit;
    }

    function setConfirmToFire(enabled) {
      state.options.confirmToFire = Boolean(enabled);
      return state.options.confirmToFire;
    }

    function returnToTitle() {
      state.phase = PHASES.TITLE;
      state.pendingShot = null;
      state.winner = null;
    }

    function getAccuracy(playerId) {
      const st = state.players[playerId].stats;
      if (st.shotsFired === 0) return 0;
      return Math.round((st.hits / st.shotsFired) * 100);
    }

    return {
      state,
      PHASES,
      opponentOf,
      startNewMatch,
      openDeployment,
      lockFleet,
      isCpuMode,
      isCpuTurn,
      getCpuObservation,
      canFireAt,
      beginShot,
      resolvePendingShot,
      completeTurn,
      setBonusTurnOnHit,
      setConfirmToFire,
      returnToTitle,
      getAccuracy
    };
  }

  const State = {
    PHASES,
    createGameState
  };

  global.Battleship = global.Battleship || {};
  global.Battleship.State = State;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = State;
  }
})(typeof window !== 'undefined' ? window : globalThis);
