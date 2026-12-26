(function (global) {
  'use strict';

  const Rules =
    (global.Battleship && global.Battleship.Rules) ||
    (typeof require !== 'undefined' ? require('./rules.js') : null);

  const DIFFICULTIES = Object.freeze(['easy', 'medium', 'hard']);
  const ORTHO_DIRS = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
  ];

  function pickRandom(items, rng) {
    if (!items || items.length === 0) return null;
    return items[Math.floor(rng() * items.length)];
  }

  /**
   * Builds public-only board sets from the observation object.
   * Never accesses opponent intact ship locations.
   */
  function analyzeObservation(obs) {
    const size = Rules.BOARD_SIZE;
    const shots = obs.shotsReceived;
    const sunkShips = obs.sunkShips || [];
    const allowTouching = obs.allowTouching !== undefined ? Boolean(obs.allowTouching) : true;
    const remainingLengths =
      obs.remainingShipLengths && obs.remainingShipLengths.length > 0
        ? obs.remainingShipLengths.slice()
        : [2];

    const sunkCells = new Set();
    const blockedCells = new Set();

    for (let i = 0; i < sunkShips.length; i++) {
      const cells = sunkShips[i].cells || [];
      for (let j = 0; j < cells.length; j++) {
        const c = cells[j];
        const key = `${c.row},${c.col}`;
        sunkCells.add(key);
        blockedCells.add(key);
        if (!allowTouching) {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = c.row + dr;
              const nc = c.col + dc;
              if (Rules.isInBounds(nr, nc)) {
                blockedCells.add(`${nr},${nc}`);
              }
            }
          }
        }
      }
    }

    const unresolvedHits = [];
    const unresolvedHitSet = new Set();
    const openCells = [];
    const eligibleOpenCells = [];

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const val = shots[r][c];
        const key = `${r},${c}`;
        if (val === 'miss') {
          blockedCells.add(key);
        } else if (val === 'hit') {
          if (!sunkCells.has(key)) {
            unresolvedHits.push({ row: r, col: c });
            unresolvedHitSet.add(key);
          }
        } else if (val === null) {
          openCells.push({ row: r, col: c });
          if (!blockedCells.has(key)) {
            eligibleOpenCells.push({ row: r, col: c });
          }
        }
      }
    }

    return {
      size,
      shots,
      allowTouching,
      remainingLengths,
      sunkCells,
      blockedCells,
      unresolvedHits,
      unresolvedHitSet,
      openCells,
      eligibleOpenCells
    };
  }

  function getOrthoOpenNeighbors(hits, shots, blockedCells, respectBlocked) {
    const seen = new Set();
    const list = [];
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      for (let d = 0; d < ORTHO_DIRS.length; d++) {
        const nr = h.row + ORTHO_DIRS[d][0];
        const nc = h.col + ORTHO_DIRS[d][1];
        if (!Rules.isInBounds(nr, nc)) continue;
        if (shots[nr][nc] !== null) continue;
        const key = `${nr},${nc}`;
        if (respectBlocked && blockedCells.has(key)) continue;
        if (!seen.has(key)) {
          seen.add(key);
          list.push({ row: nr, col: nc });
        }
      }
    }
    return list;
  }

  /**
   * EASY: Uniform random hunt + basic orthogonal neighbor probing on hits.
   */
  function chooseEasy(info, rng) {
    if (info.unresolvedHits.length > 0) {
      const neighbors = getOrthoOpenNeighbors(
        info.unresolvedHits,
        info.shots,
        info.blockedCells,
        false
      );
      if (neighbors.length > 0) {
        return pickRandom(neighbors, rng);
      }
    }
    return pickRandom(info.openCells, rng);
  }

  /**
   * Checks whether a remaining ship of at least minLen can pass through (row, col)
   * without crossing any blocked cell.
   */
  function canFitShipThrough(row, col, minLen, blockedCells) {
    // Horizontal span
    let hCount = 1;
    for (let c = col - 1; c >= 0 && !blockedCells.has(`${row},${c}`); c--) hCount++;
    for (let c = col + 1; c < Rules.BOARD_SIZE && !blockedCells.has(`${row},${c}`); c++) hCount++;
    if (hCount >= minLen) return true;

    // Vertical span
    let vCount = 1;
    for (let r = row - 1; r >= 0 && !blockedCells.has(`${r},${col}`); r--) vCount++;
    for (let r = row + 1; r < Rules.BOARD_SIZE && !blockedCells.has(`${r},${col}`); r++) vCount++;
    return vCount >= minLen;
  }

  /**
   * MEDIUM: Dynamic parity hunt (stride = minRemainingShipLength) + axis-locked targeting.
   */
  function chooseMedium(info, rng) {
    const minLen = Math.min.apply(null, info.remainingLengths);

    if (info.unresolvedHits.length > 0) {
      // 1. Detect aligned horizontal or vertical hit runs of length >= 2 and extend both ends
      const axisCandidates = [];
      const seenAxis = new Set();

      const addCandidate = (r, c) => {
        if (!Rules.isInBounds(r, c)) return;
        if (info.shots[r][c] !== null) return;
        const key = `${r},${c}`;
        if (info.blockedCells.has(key) || seenAxis.has(key)) return;
        seenAxis.add(key);
        axisCandidates.push({ row: r, col: c });
      };

      for (let i = 0; i < info.unresolvedHits.length; i++) {
        const h = info.unresolvedHits[i];
        // Horizontal alignment check
        if (
          info.unresolvedHitSet.has(`${h.row},${h.col - 1}`) ||
          info.unresolvedHitSet.has(`${h.row},${h.col + 1}`)
        ) {
          addCandidate(h.row, h.col - 1);
          addCandidate(h.row, h.col + 1);
        }
        // Vertical alignment check
        if (
          info.unresolvedHitSet.has(`${h.row - 1},${h.col}`) ||
          info.unresolvedHitSet.has(`${h.row + 1},${h.col}`)
        ) {
          addCandidate(h.row - 1, h.col);
          addCandidate(h.row + 1, h.col);
        }
      }

      if (axisCandidates.length > 0) {
        return pickRandom(axisCandidates, rng);
      }

      // 2. Fallback to orthogonal neighbors of unresolved hits (handles single hit & adjacent ships)
      const orthoEligible = getOrthoOpenNeighbors(
        info.unresolvedHits,
        info.shots,
        info.blockedCells,
        true
      );
      if (orthoEligible.length > 0) {
        const fitFiltered = orthoEligible.filter((cell) =>
          canFitShipThrough(cell.row, cell.col, minLen, info.blockedCells)
        );
        return pickRandom(fitFiltered.length > 0 ? fitFiltered : orthoEligible, rng);
      }

      const orthoAny = getOrthoOpenNeighbors(
        info.unresolvedHits,
        info.shots,
        info.blockedCells,
        false
      );
      if (orthoAny.length > 0) {
        return pickRandom(orthoAny, rng);
      }
    }

    // Hunt mode: dynamic checkerboard parity spaced by shortest surviving ship
    const pool = info.eligibleOpenCells.length > 0 ? info.eligibleOpenCells : info.openCells;
    const parityFitting = pool.filter(
      (cell) =>
        (cell.row + cell.col) % minLen === 0 &&
        canFitShipThrough(cell.row, cell.col, minLen, info.blockedCells)
    );
    if (parityFitting.length > 0) {
      return pickRandom(parityFitting, rng);
    }

    const anyFitting = pool.filter((cell) =>
      canFitShipThrough(cell.row, cell.col, minLen, info.blockedCells)
    );
    return pickRandom(anyFitting.length > 0 ? anyFitting : pool, rng);
  }

  /**
   * HARD: Marginal Bayesian Probability Density Map (PDF / Heatmap) across all
   * remaining unsunk ships, unifying hunt and target modes.
   */
  function computeProbabilityMap(info) {
    const size = info.size;
    const scores = [];
    for (let r = 0; r < size; r++) {
      scores.push(new Array(size).fill(0));
    }

    const isTargetMode = info.unresolvedHits.length > 0;
    const lengths = info.remainingLengths;

    for (let li = 0; li < lengths.length; li++) {
      const len = lengths[li];

      // Horizontal placements
      for (let r = 0; r < size; r++) {
        for (let c = 0; c <= size - len; c++) {
          let blocked = false;
          let hitOverlap = 0;
          for (let k = 0; k < len; k++) {
            const key = `${r},${c + k}`;
            if (info.blockedCells.has(key)) {
              blocked = true;
              break;
            }
            if (info.unresolvedHitSet.has(key)) {
              hitOverlap++;
            }
          }
          if (blocked) continue;
          if (isTargetMode && hitOverlap === 0) continue;

          const weight = isTargetMode ? Math.pow(12, hitOverlap) : 1;
          for (let k = 0; k < len; k++) {
            if (info.shots[r][c + k] === null) {
              scores[r][c + k] += weight;
            }
          }
        }
      }

      // Vertical placements
      for (let r = 0; r <= size - len; r++) {
        for (let c = 0; c < size; c++) {
          let blocked = false;
          let hitOverlap = 0;
          for (let k = 0; k < len; k++) {
            const key = `${r + k},${c}`;
            if (info.blockedCells.has(key)) {
              blocked = true;
              break;
            }
            if (info.unresolvedHitSet.has(key)) {
              hitOverlap++;
            }
          }
          if (blocked) continue;
          if (isTargetMode && hitOverlap === 0) continue;

          const weight = isTargetMode ? Math.pow(12, hitOverlap) : 1;
          for (let k = 0; k < len; k++) {
            if (info.shots[r + k][c] === null) {
              scores[r + k][c] += weight;
            }
          }
        }
      }
    }

    // Tiny hunt-mode parity tie-breaker (strictly subordinate to integer placement counts)
    if (!isTargetMode) {
      const minLen = Math.min.apply(null, lengths);
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (scores[r][c] > 0 && (r + c) % minLen === 0) {
            scores[r][c] += 0.01;
          }
        }
      }
    }

    return scores;
  }

  function chooseHard(info, rng) {
    const scores = computeProbabilityMap(info);
    let maxScore = 0;
    let best = [];

    for (let i = 0; i < info.openCells.length; i++) {
      const cell = info.openCells[i];
      const val = scores[cell.row][cell.col];
      if (val > maxScore + 1e-9) {
        maxScore = val;
        best = [cell];
      } else if (Math.abs(val - maxScore) <= 1e-9 && val > 0) {
        best.push(cell);
      }
    }

    if (best.length > 0 && maxScore > 0) {
      return pickRandom(best, rng);
    }

    // Safety fallback if board constraints yield zero density
    return chooseMedium(info, rng);
  }

  /**
   * Public entry point: selects the next (row, col) shot for the CPU.
   */
  function chooseShot(observation, difficulty, rng) {
    const rand = typeof rng === 'function' ? rng : Math.random;
    const level = DIFFICULTIES.includes(difficulty) ? difficulty : 'medium';
    const info = analyzeObservation(observation);

    if (info.openCells.length === 0) return null;

    if (level === 'easy') return chooseEasy(info, rand);
    if (level === 'hard') return chooseHard(info, rand);
    return chooseMedium(info, rand);
  }

  const AI = {
    DIFFICULTIES,
    chooseShot,
    computeProbabilityMap: (obs) => computeProbabilityMap(analyzeObservation(obs))
  };

  global.Battleship = global.Battleship || {};
  global.Battleship.AI = AI;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AI;
  }
})(typeof window !== 'undefined' ? window : globalThis);
