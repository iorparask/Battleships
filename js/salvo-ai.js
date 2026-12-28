(function (global) {
  'use strict';

  const Rules =
    (global.Battleship && global.Battleship.SalvoRules) ||
    (typeof require !== 'undefined' ? require('./salvo-rules.js') : null);

  const SIZE = Rules.BOARD_SIZE;
  const TOTAL_CELLS = SIZE * SIZE;

  function shuffle(arr, rng) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function idxOf(r, c) {
    return r * SIZE + c;
  }

  /**
   * Builds strictly public board masks & 8-connected unresolved-hit components
   * from CPU observation (zero access to shipGrid).
   */
  function analyzeObservation(obs) {
    const shots = obs.shotsReceived;
    const allowTouching = Boolean(obs.allowTouching);

    const sunkMask = new Uint8Array(TOTAL_CELLS);
    const blockedMask = new Uint8Array(TOTAL_CELLS);
    const hitMask = new Uint8Array(TOTAL_CELLS);
    const openMask = new Uint8Array(TOTAL_CELLS);

    const sunkShips = obs.sunkShips || [];
    for (let i = 0; i < sunkShips.length; i++) {
      const cells = sunkShips[i].cells || [];
      for (let j = 0; j < cells.length; j++) {
        const idx = idxOf(cells[j].row, cells[j].col);
        sunkMask[idx] = 1;
        blockedMask[idx] = 1;
      }
    }

    const unresolvedHits = [];
    const openCells = [];

    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const v = shots[r][c];
        const idx = idxOf(r, c);
        if (v === 'miss') {
          blockedMask[idx] = 1;
        } else if (v === 'hit') {
          if (!sunkMask[idx]) {
            hitMask[idx] = 1;
            unresolvedHits.push({ row: r, col: c, idx });
          }
        } else {
          openMask[idx] = 1;
          openCells.push({ row: r, col: c, idx });
        }
      }
    }

    // When touching is disallowed, no living ship can occupy any 8-neighbor of a sunk ship
    if (!allowTouching) {
      for (let i = 0; i < sunkShips.length; i++) {
        const cells = sunkShips[i].cells || [];
        for (let j = 0; j < cells.length; j++) {
          const sr = cells[j].row;
          const sc = cells[j].col;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = sr + dr;
              const nc = sc + dc;
              if (Rules.isInBounds(nr, nc)) {
                const nIdx = idxOf(nr, nc);
                if (!hitMask[nIdx]) {
                  blockedMask[nIdx] = 1;
                }
              }
            }
          }
        }
      }
    }

    // Partition unresolvedHits into 8-connected components (0-indexed: 0..K-1).
    // Under !allowTouching, any legal placement that covers or touches ANY cell of
    // component C MUST cover 100% of the hits in C (while allowing one ship to bridge
    // two currently-disconnected hit components across open squares between them!).
    const hitCompIdx = new Int16Array(TOTAL_CELLS).fill(-1);
    const hitComponents = [];

    for (let i = 0; i < unresolvedHits.length; i++) {
      const start = unresolvedHits[i];
      if (hitCompIdx[start.idx] !== -1) continue;
      const cid = hitComponents.length;
      const queue = [start];
      const cells = [];
      hitCompIdx[start.idx] = cid;

      while (queue.length > 0) {
        const cur = queue.shift();
        cells.push(cur);
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = cur.row + dr;
            const nc = cur.col + dc;
            if (!Rules.isInBounds(nr, nc)) continue;
            const nIdx = idxOf(nr, nc);
            if (hitMask[nIdx] && hitCompIdx[nIdx] === -1) {
              hitCompIdx[nIdx] = cid;
              queue.push({ row: nr, col: nc, idx: nIdx });
            }
          }
        }
      }

      hitComponents.push({ id: cid, cells, size: cells.length });
    }

    // Bitmask of all components whose 8-neighborhood contains each board cell (supports up to 30 components)
    const useBitmask = hitComponents.length <= 30;
    const hitAdjBits = new Int32Array(TOTAL_CELLS);
    const hitAdjAny = new Uint8Array(TOTAL_CELLS);
    for (let cid = 0; cid < hitComponents.length; cid++) {
      const bit = useBitmask ? 1 << cid : 0;
      const cells = hitComponents[cid].cells;
      for (let j = 0; j < cells.length; j++) {
        const hr = cells[j].row;
        const hc = cells[j].col;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = hr + dr;
            const nc = hc + dc;
            if (!Rules.isInBounds(nr, nc)) continue;
            const nIdx = idxOf(nr, nc);
            hitAdjAny[nIdx] = 1;
            if (useBitmask) hitAdjBits[nIdx] |= bit;
          }
        }
      }
    }

    const eligibleOpenCells = openCells.filter((c) => !blockedMask[c.idx]);

    return {
      allowTouching,
      sunkMask,
      blockedMask,
      hitMask,
      openMask,
      hitCompIdx,
      hitComponents,
      hitAdjBits,
      hitAdjAny,
      useBitmask,
      unresolvedHits,
      openCells,
      eligibleOpenCells
    };
  }

  /**
   * Computes exact 20x20 placement probability density maps across all surviving ship
   * classes and all legal rotations (linear H/V/D1/D2 + non-linear 2x5, T-5, L-4).
   *
   * Under !allowTouching (Amiga default), enforces exact Connected-Component propagation:
   *  - Every unresolved-hit component touched (within 8-neighborhood) by placement P
   *    MUST be 100% covered by P.
   *  - One ship MAY bridge multiple disconnected components (e.g., two non-adjacent hits
   *    on the same Battleship or Carrier), receiving exponential multi-hit weight!
   *  - Impossible H/V ghost placements on confirmed diagonals receive strictly ZERO weight.
   */
  function computeProbabilityMap(obs, analysis) {
    const info = analysis || analyzeObservation(obs);
    const {
      allowTouching,
      blockedMask,
      hitMask,
      openMask,
      hitCompIdx,
      hitComponents,
      hitAdjBits,
      useBitmask
    } = info;
    const targetHeat = new Float64Array(TOTAL_CELLS);
    const huntHeat = new Float64Array(TOTAL_CELLS);
    const remainingIds = obs.remainingShipIds || [];

    const compCount = hitComponents.length;
    const compTargetMaps = Array.from({ length: compCount }, () => new Float64Array(TOTAL_CELLS));
    const coveredCounts = new Int16Array(Math.max(1, compCount));

    for (let si = 0; si < remainingIds.length; si++) {
      const shipId = remainingIds[si];
      const spec = Rules.getShipSpec(shipId);
      if (!spec) continue;

      const rots = spec.rotations;
      for (let ri = 0; ri < rots.length; ri++) {
        const rot = rots[ri];
        const offsets = Rules.getRotationOffsets(shipId, rot);
        const bounds = Rules.getRotationBounds(shipId, rot);
        const maxR = SIZE - bounds.rows;
        const maxC = SIZE - bounds.cols;
        const cellLen = offsets.length;

        for (let r = 0; r <= maxR; r++) {
          for (let c = 0; c <= maxC; c++) {
            let valid = true;
            let hitOverlap = 0;
            let touchedMask = 0;
            let coveredMask = 0;

            for (let k = 0; k < cellLen; k++) {
              const idx = (r + offsets[k].dr) * SIZE + (c + offsets[k].dc);
              if (blockedMask[idx]) {
                valid = false;
                break;
              }
              if (hitMask[idx]) {
                hitOverlap++;
                const cid = hitCompIdx[idx];
                if (useBitmask && cid >= 0) {
                  coveredCounts[cid]++;
                  coveredMask |= 1 << cid;
                }
              }
              if (!allowTouching && useBitmask) {
                touchedMask |= hitAdjBits[idx];
              }
            }

            // Verify exact component coverage under !allowTouching & reset scratch counts
            if (valid && !allowTouching && useBitmask && touchedMask !== 0) {
              let m = touchedMask;
              while (m !== 0) {
                const lsb = m & -m;
                const cid = 31 - Math.clz32(lsb);
                if (coveredCounts[cid] !== hitComponents[cid].size) {
                  valid = false;
                  break;
                }
                m ^= lsb;
              }
            }

            // Clean up coveredCounts for any covered components (O(covered))
            if (coveredMask !== 0) {
              let m = coveredMask;
              while (m !== 0) {
                const lsb = m & -m;
                const cid = 31 - Math.clz32(lsb);
                coveredCounts[cid] = 0;
                m ^= lsb;
              }
            }

            if (!valid) continue;

            if (hitOverlap > 0) {
              const bonus = Math.pow(allowTouching ? 16 : 12, Math.min(hitOverlap, 5));
              for (let k = 0; k < cellLen; k++) {
                const idx = (r + offsets[k].dr) * SIZE + (c + offsets[k].dc);
                if (openMask[idx]) {
                  targetHeat[idx] += bonus;
                  if (useBitmask && coveredMask !== 0) {
                    let m = coveredMask;
                    while (m !== 0) {
                      const lsb = m & -m;
                      const cid = 31 - Math.clz32(lsb);
                      compTargetMaps[cid][idx] += bonus;
                      m ^= lsb;
                    }
                  }
                }
              }
            } else {
              for (let k = 0; k < cellLen; k++) {
                const idx = (r + offsets[k].dr) * SIZE + (c + offsets[k].dc);
                if (openMask[idx]) {
                  huntHeat[idx] += 1;
                }
              }
            }
          }
        }
      }
    }

    // Prune low-probability far-tail cells within each hit component (e.g., distant 2x5
    // extensions 3 cells sideways before confirming whether a 2-hit diagonal is a Carrier)
    const prunedTargetHeat = new Float64Array(TOTAL_CELLS);
    let usedComponentPruning = false;
    for (let cid = 0; cid < compCount; cid++) {
      const cmap = compTargetMaps[cid];
      let peak = 0;
      for (let i = 0; i < TOTAL_CELLS; i++) {
        if (cmap[i] > peak) peak = cmap[i];
      }
      if (peak <= 0) continue;
      usedComponentPruning = true;
      const minKeep = peak * 0.2;
      for (let i = 0; i < TOTAL_CELLS; i++) {
        if (cmap[i] >= minKeep) {
          prunedTargetHeat[i] += cmap[i];
        }
      }
    }

    const finalTargetHeat = usedComponentPruning ? prunedTargetHeat : targetHeat;

    return { targetHeat: finalTargetHeat, rawTargetHeat: targetHeat, huntHeat };
  }

  /**
   * Easy AI: casual random probing around unresolved hits, filling the rest
   * of the salvo uniformly from open cells.
   */
  function chooseEasySalvo(info, budget, rng) {
    const picked = [];
    const chosen = new Uint8Array(TOTAL_CELLS);

    if (info.unresolvedHits.length > 0) {
      const dirs = [
        [-1, 0], [1, 0], [0, -1], [0, 1],
        [-1, -1], [-1, 1], [1, -1], [1, 1]
      ];
      const hitsShuffled = shuffle(info.unresolvedHits, rng);
      for (let i = 0; i < hitsShuffled.length && picked.length < budget; i++) {
        if (rng() > 0.6) continue;
        const h = hitsShuffled[i];
        const neighbors = [];
        for (let d = 0; d < 4; d++) {
          const nr = h.row + dirs[d][0];
          const nc = h.col + dirs[d][1];
          if (Rules.isInBounds(nr, nc)) {
            const nIdx = idxOf(nr, nc);
            if (info.openMask[nIdx] && !chosen[nIdx]) {
              neighbors.push({ row: nr, col: nc, idx: nIdx });
            }
          }
        }
        const pickNeighbors = shuffle(neighbors, rng).slice(0, 1);
        for (let j = 0; j < pickNeighbors.length && picked.length < budget; j++) {
          chosen[pickNeighbors[j].idx] = 1;
          picked.push({ row: pickNeighbors[j].row, col: pickNeighbors[j].col });
        }
      }
    }

    if (picked.length < budget) {
      const pool = shuffle(info.openCells, rng);
      for (let i = 0; i < pool.length && picked.length < budget; i++) {
        if (!chosen[pool[i].idx]) {
          chosen[pool[i].idx] = 1;
          picked.push({ row: pool[i].row, col: pool[i].col });
        }
      }
    }

    return picked;
  }

  /**
   * Medium AI: detects aligned hit runs across all 4 axes (H, V, D1, D2) and
   * commits strictly to extending open run ends (avoiding wasteful H/V shots on
   * confirmed diagonal runs unless both ends are blocked), probes neighbors of
   * isolated hits, and sweeps open water with spaced checkerboard parity.
   */
  function chooseMediumSalvo(info, budget, rng) {
    const picked = [];
    const chosen = new Uint8Array(TOTAL_CELLS);

    function isEligibleOpen(r, c) {
      if (!Rules.isInBounds(r, c)) return false;
      const idx = idxOf(r, c);
      return Boolean(info.openMask[idx] && !info.blockedMask[idx]);
    }

    function addCell(r, c) {
      if (picked.length >= budget) return false;
      if (!isEligibleOpen(r, c)) return false;
      const idx = idxOf(r, c);
      if (chosen[idx]) return false;
      chosen[idx] = 1;
      picked.push({ row: r, col: c });
      return true;
    }

    // Track hits whose axis is already locked onto an open collinear run
    const axisLockedHits = new Uint8Array(TOTAL_CELLS);

    // 1. Detect & extend collinear runs of >= 2 unresolved hits along H, V, D1 (\), D2 (/)
    if (info.unresolvedHits.length >= 2) {
      const axes = [
        [0, 1],
        [1, 0],
        [1, 1],
        [1, -1]
      ];
      const lineExt = [];
      for (let i = 0; i < info.unresolvedHits.length; i++) {
        const h = info.unresolvedHits[i];
        for (let a = 0; a < axes.length; a++) {
          const dr = axes[a][0];
          const dc = axes[a][1];
          const pr = h.row - dr;
          const pc = h.col - dc;
          if (Rules.isInBounds(pr, pc) && info.hitMask[idxOf(pr, pc)]) continue;

          const runCells = [h.idx];
          let er = h.row + dr;
          let ec = h.col + dc;
          while (Rules.isInBounds(er, ec) && info.hitMask[idxOf(er, ec)]) {
            runCells.push(idxOf(er, ec));
            er += dr;
            ec += dc;
          }
          if (runCells.length >= 2) {
            const openBefore = isEligibleOpen(pr, pc);
            const openAfter = isEligibleOpen(er, ec);
            if (openBefore) lineExt.push({ row: pr, col: pc, weight: runCells.length });
            if (openAfter) lineExt.push({ row: er, col: ec, weight: runCells.length });
            // If at least one end of this aligned run is still open, lock all hits in this run
            // so Step 2 does NOT spray wasted perpendicular H/V shots around a diagonal ship!
            if (openBefore || openAfter) {
              for (let k = 0; k < runCells.length; k++) {
                axisLockedHits[runCells[k]] = 1;
              }
            }
          }
        }
      }
      lineExt.sort((a, b) => b.weight - a.weight);
      for (let i = 0; i < lineExt.length && picked.length < budget; i++) {
        addCell(lineExt[i].row, lineExt[i].col);
      }
    }

    // 2. Probe neighbors ONLY for isolated hits or runs whose ends are both blocked (e.g. T-5, L-4, 2x5)
    const unlockedHits = info.unresolvedHits.filter((h) => !axisLockedHits[h.idx]);
    if (unlockedHits.length > 0 && picked.length < budget) {
      const ortho = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      const diag = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
      const hits = shuffle(unlockedHits, rng);

      for (let i = 0; i < hits.length && picked.length < budget; i++) {
        const dirs = shuffle(ortho, rng);
        for (let d = 0; d < dirs.length && picked.length < budget; d++) {
          addCell(hits[i].row + dirs[d][0], hits[i].col + dirs[d][1]);
        }
      }
      for (let i = 0; i < hits.length && picked.length < budget; i++) {
        const dirs = shuffle(diag, rng);
        for (let d = 0; d < dirs.length && picked.length < budget; d++) {
          addCell(hits[i].row + dirs[d][0], hits[i].col + dirs[d][1]);
        }
      }
    }

    // 3. Checkerboard parity hunt across eligible cells (prioritizing spacing and avoiding hit buffers)
    if (picked.length < budget) {
      const parity = Math.floor(rng() * 2);
      const safeEligible = info.allowTouching
        ? info.eligibleOpenCells
        : info.eligibleOpenCells.filter((c) => info.hitAdjAny[c.idx] === 0);

      const parityCells = shuffle(
        safeEligible.filter((c) => (c.row + c.col) % 2 === parity),
        rng
      );
      const restSafe = shuffle(safeEligible, rng);
      const restEligible = shuffle(info.eligibleOpenCells, rng);
      const fallbackAll = shuffle(info.openCells, rng);

      function hasCloseHuntPick(r, c) {
        for (let i = 0; i < picked.length; i++) {
          if (Math.abs(picked[i].row - r) <= 1 && Math.abs(picked[i].col - c) <= 1) {
            return true;
          }
        }
        return false;
      }

      // First pass: spaced parity sweep
      for (let i = 0; i < parityCells.length && picked.length < budget; i++) {
        if (!hasCloseHuntPick(parityCells[i].row, parityCells[i].col)) {
          addCell(parityCells[i].row, parityCells[i].col);
        }
      }

      const pools = [parityCells, restSafe, restEligible];
      for (let p = 0; p < pools.length && picked.length < budget; p++) {
        const pool = pools[p];
        for (let i = 0; i < pool.length && picked.length < budget; i++) {
          addCell(pool[i].row, pool[i].col);
        }
      }

      // Emergency fallback if blockedMask left fewer cells than budget
      for (let i = 0; i < fallbackAll.length && picked.length < budget; i++) {
        const cell = fallbackAll[i];
        if (!chosen[cell.idx]) {
          chosen[cell.idx] = 1;
          picked.push({ row: cell.row, col: cell.col });
        }
      }
    }

    return picked;
  }

  /**
   * Hard AI: exact 20x20 probability density map with Connected-Component constraint
   * propagation across all surviving ships & rotations (2x5, T-5, L-4, H/V/D1/D2)
   * combined with iterative spatial diversification across open water.
   */
  function chooseHardSalvo(obs, info, budget, rng) {
    const { targetHeat, huntHeat } = computeProbabilityMap(obs, info);
    const chosen = new Uint8Array(TOTAL_CELLS);
    const picked = [];

    const workTarget = new Float64Array(targetHeat);
    const workHunt = new Float64Array(huntHeat);

    for (let s = 0; s < budget; s++) {
      let bestScore = -1;
      let bestCandidates = [];
      let pickedTargetMode = false;

      // Prefer exact high-probability target cells for unresolved hit components
      for (let i = 0; i < info.eligibleOpenCells.length; i++) {
        const cell = info.eligibleOpenCells[i];
        if (chosen[cell.idx]) continue;
        const th = workTarget[cell.idx];
        if (th > 0.5) {
          const score = th + workHunt[cell.idx] * 0.001;
          if (!pickedTargetMode || score > bestScore + 1e-9) {
            pickedTargetMode = true;
            bestScore = score;
            bestCandidates = [cell];
          } else if (Math.abs(score - bestScore) <= 1e-9) {
            bestCandidates.push(cell);
          }
        }
      }

      // Otherwise choose highest-density open-water hunt cell
      if (!pickedTargetMode) {
        for (let i = 0; i < info.eligibleOpenCells.length; i++) {
          const cell = info.eligibleOpenCells[i];
          if (chosen[cell.idx]) continue;
          const score = workHunt[cell.idx];
          if (score > bestScore + 1e-9) {
            bestScore = score;
            bestCandidates = [cell];
          } else if (Math.abs(score - bestScore) <= 1e-9) {
            bestCandidates.push(cell);
          }
        }
      }

      // Fallback if all eligible cells have been exhausted
      if (bestCandidates.length === 0) {
        for (let i = 0; i < info.openCells.length; i++) {
          const cell = info.openCells[i];
          if (!chosen[cell.idx]) {
            bestCandidates.push(cell);
            break;
          }
        }
      }

      if (bestCandidates.length === 0) break;

      const pick = bestCandidates[Math.floor(rng() * bestCandidates.length)];
      chosen[pick.idx] = 1;
      picked.push({ row: pick.row, col: pick.col });

      // Apply spatial diversification so remaining salvo shots spread efficiently
      if (pickedTargetMode) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = pick.row + dr;
            const nc = pick.col + dc;
            if (!Rules.isInBounds(nr, nc)) continue;
            const nIdx = idxOf(nr, nc);
            if (!chosen[nIdx] && workTarget[nIdx] > 0) {
              workTarget[nIdx] *= 0.45;
            }
          }
        }
      } else {
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const nr = pick.row + dr;
            const nc = pick.col + dc;
            if (!Rules.isInBounds(nr, nc)) continue;
            const nIdx = idxOf(nr, nc);
            if (chosen[nIdx]) continue;
            const dist = Math.max(Math.abs(dr), Math.abs(dc));
            if (dist === 1) {
              workHunt[nIdx] *= 0.34;
            } else if (dist === 2) {
              workHunt[nIdx] *= 0.64;
            }
          }
        }
      }
    }

    return picked;
  }

  /**
   * Selects a full salvo of unique open cells for the CPU commander.
   */
  function chooseSalvo(observation, difficulty, rng) {
    const rand = typeof rng === 'function' ? rng : Math.random;
    const info = analyzeObservation(observation);
    const budget = Math.min(
      Math.max(0, Number(observation && observation.salvoBudget) || 0),
      info.openCells.length
    );
    if (budget === 0) return [];

    if (difficulty === 'easy') {
      return chooseEasySalvo(info, budget, rand);
    }
    if (difficulty === 'hard') {
      return chooseHardSalvo(observation, info, budget, rand);
    }
    return chooseMediumSalvo(info, budget, rand);
  }

  const SalvoAI = {
    chooseSalvo,
    computeProbabilityMap
  };

  global.Battleship = global.Battleship || {};
  global.Battleship.SalvoAI = SalvoAI;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SalvoAI;
  }
})(typeof window !== 'undefined' ? window : globalThis);
