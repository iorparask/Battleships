(function (global) {
  'use strict';

  const Rules =
    (global.Battleship && global.Battleship.SalvoRules) ||
    (typeof require !== 'undefined' ? require('./salvo-rules.js') : null);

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

  /**
   * Generates a legal random 7-ship 20x20 fleet using fast randomized sampling
   * with full backtracking fallback (typically completes in < 0.4 ms).
   */
  function generateRandomFleet(options, rng) {
    const opts = {
      allowTouching: options && options.allowTouching !== undefined ? Boolean(options.allowTouching) : false
    };
    const rand = typeof rng === 'function' ? rng : Math.random;
    const ordered = Rules.FLEET.slice().sort((a, b) => b.cellsCount - a.cellsCount);
    const placed = [];

    function placeShip(index) {
      if (index === ordered.length) return true;
      const spec = ordered[index];

      // Fast randomized trials first (succeeds on first few tries on a 20x20 board)
      for (let attempt = 0; attempt < 90; attempt++) {
        const rot = spec.rotations[Math.floor(rand() * spec.rotations.length)];
        const bounds = Rules.getRotationBounds(spec.id, rot);
        const row = Math.floor(rand() * (Rules.BOARD_SIZE - bounds.rows + 1));
        const col = Math.floor(rand() * (Rules.BOARD_SIZE - bounds.cols + 1));
        const check = Rules.canPlaceShip(placed, spec.id, row, col, rot, opts);
        if (check.valid) {
          placed.push({
            shipId: spec.id,
            name: spec.name,
            cellsCount: spec.cellsCount,
            row,
            col,
            rotation: rot,
            cells: check.cells
          });
          if (placeShip(index + 1)) return true;
          placed.pop();
        }
      }

      // Deterministic exhaustive shuffled fallback if board was unusually crowded
      const candidates = [];
      for (let ri = 0; ri < spec.rotations.length; ri++) {
        const rot = spec.rotations[ri];
        const bounds = Rules.getRotationBounds(spec.id, rot);
        for (let r = 0; r <= Rules.BOARD_SIZE - bounds.rows; r++) {
          for (let c = 0; c <= Rules.BOARD_SIZE - bounds.cols; c++) {
            const check = Rules.canPlaceShip(placed, spec.id, r, c, rot, opts);
            if (check.valid) {
              candidates.push({
                shipId: spec.id,
                name: spec.name,
                cellsCount: spec.cellsCount,
                row: r,
                col: c,
                rotation: rot,
                cells: check.cells
              });
            }
          }
        }
      }

      const shuffled = shuffle(candidates, rand);
      for (let i = 0; i < shuffled.length; i++) {
        placed.push(shuffled[i]);
        if (placeShip(index + 1)) return true;
        placed.pop();
      }
      return false;
    }

    if (!placeShip(0)) {
      throw new Error('Failed to generate a valid 20x20 fleet.');
    }

    return Rules.FLEET.map((spec) => placed.find((p) => p.shipId === spec.id));
  }

  /**
   * Interactive placement draft manager for 20x20 non-linear & diagonal ships.
   */
  function createPlacementDraft(options) {
    const opts = {
      allowTouching: options && options.allowTouching !== undefined ? Boolean(options.allowTouching) : false
    };

    let placements = [];
    let selectedShipId = Rules.FLEET[0].id;
    // Track preferred rotation per ship class so switching between linear and T/L ships feels natural
    const rotationByShip = {};
    Rules.FLEET.forEach((s) => {
      rotationByShip[s.id] = s.rotations[0];
    });

    function getPlacement(shipId) {
      return placements.find((p) => p.shipId === shipId) || null;
    }

    function selectNextUnplaced() {
      const next = Rules.FLEET.find((s) => !getPlacement(s.id));
      selectedShipId = next ? next.id : null;
    }

    function getRotationFor(shipId) {
      const id = shipId || selectedShipId || Rules.FLEET[0].id;
      return rotationByShip[id] || Rules.getDefaultRotation(id);
    }

    return {
      getPlacements() {
        return placements.map((p) => ({
          ...p,
          cells: p.cells.map((c) => ({ ...c }))
        }));
      },
      getSelectedShipId() {
        return selectedShipId;
      },
      getRotation(shipId) {
        return getRotationFor(shipId);
      },
      getOptions() {
        return { ...opts };
      },
      selectShip(shipId) {
        if (!Rules.getShipSpec(shipId)) return false;
        selectedShipId = shipId;
        return true;
      },
      setRotation(rot, shipId) {
        const id = shipId || selectedShipId;
        const spec = Rules.getShipSpec(id);
        if (!spec || !spec.rotations.includes(rot)) return getRotationFor(id);
        rotationByShip[id] = rot;
        return rot;
      },
      cycleRotation(shipId) {
        const id = shipId || selectedShipId;
        if (!id) return null;
        const next = Rules.nextRotation(id, getRotationFor(id));
        rotationByShip[id] = next;
        return next;
      },
      /**
       * Direct keyboard shortcut helper: 'H', 'V', or 'D' (cycles D1 <-> D2 on linear ships).
       */
      setRotationFamily(family, shipId) {
        const id = shipId || selectedShipId;
        const spec = Rules.getShipSpec(id);
        if (!spec) return null;
        const cur = getRotationFor(id);
        if (family === 'H' && spec.rotations.includes('H')) {
          rotationByShip[id] = 'H';
        } else if (family === 'V' && spec.rotations.includes('V')) {
          rotationByShip[id] = 'V';
        } else if (family === 'D' && spec.rotations.includes('D1')) {
          rotationByShip[id] = cur === 'D1' ? 'D2' : 'D1';
        } else {
          rotationByShip[id] = Rules.nextRotation(id, cur);
        }
        return rotationByShip[id];
      },
      preview(row, col, overrideShipId, overrideRotation) {
        const shipId = overrideShipId || selectedShipId;
        if (!shipId) return null;
        const spec = Rules.getShipSpec(shipId);
        if (!spec) return null;
        const rot = overrideRotation || getRotationFor(shipId);
        const check = Rules.canPlaceShip(placements, shipId, row, col, rot, opts);
        return {
          shipId: spec.id,
          name: spec.name,
          cellsCount: spec.cellsCount,
          row,
          col,
          rotation: rot,
          valid: check.valid,
          reason: check.reason,
          cells: check.cells
        };
      },
      tryPlace(row, col, overrideShipId, overrideRotation) {
        const shipId = overrideShipId || selectedShipId;
        if (!shipId) return { ok: false, reason: 'No ship selected' };
        const spec = Rules.getShipSpec(shipId);
        if (!spec) return { ok: false, reason: 'Unknown ship' };
        const rot = overrideRotation || getRotationFor(shipId);
        const check = Rules.canPlaceShip(placements, shipId, row, col, rot, opts);
        if (!check.valid) {
          return { ok: false, reason: check.reason, cells: check.cells };
        }
        placements = placements.filter((p) => p.shipId !== shipId);
        placements.push({
          shipId: spec.id,
          name: spec.name,
          cellsCount: spec.cellsCount,
          row,
          col,
          rotation: rot,
          cells: check.cells
        });
        rotationByShip[shipId] = rot;
        selectNextUnplaced();
        return { ok: true, shipId: spec.id };
      },
      getShipAt(row, col) {
        return placements.find((p) => p.cells.some((c) => c.row === row && c.col === col)) || null;
      },
      pickUpAt(row, col) {
        const found = this.getShipAt(row, col);
        if (!found) return null;
        placements = placements.filter((p) => p.shipId !== found.shipId);
        selectedShipId = found.shipId;
        rotationByShip[found.shipId] = found.rotation;
        return found;
      },
      removeShip(shipId) {
        const existed = placements.some((p) => p.shipId === shipId);
        placements = placements.filter((p) => p.shipId !== shipId);
        if (existed) selectedShipId = shipId;
        return existed;
      },
      /**
       * Cycles an already-placed ship to its next valid rotation around its visual midpoint,
       * nudging smoothly inside board edges and around nearby ships.
       */
      rotateShipInPlace(shipId) {
        const ship = getPlacement(shipId);
        const spec = Rules.getShipSpec(shipId);
        if (!ship || !spec) return { ok: false, reason: 'Ship not placed' };

        const curBounds = Rules.getRotationBounds(shipId, ship.rotation);
        const centerRow = ship.row + (curBounds.rows - 1) / 2;
        const centerCol = ship.col + (curBounds.cols - 1) / 2;

        // Try each subsequent rotation in cycle order
        const startIdx = spec.rotations.indexOf(ship.rotation);
        const offsets = [];
        for (let dr = -3; dr <= 3; dr++) {
          for (let dc = -3; dc <= 3; dc++) {
            offsets.push({ dr, dc, dist: dr * dr + dc * dc });
          }
        }
        offsets.sort((a, b) => a.dist - b.dist);

        for (let step = 1; step < spec.rotations.length; step++) {
          const nextRot = spec.rotations[(startIdx + step) % spec.rotations.length];
          const nextBounds = Rules.getRotationBounds(shipId, nextRot);
          const maxRow = Rules.BOARD_SIZE - nextBounds.rows;
          const maxCol = Rules.BOARD_SIZE - nextBounds.cols;
          const idealRow = Math.max(0, Math.min(maxRow, Math.round(centerRow - (nextBounds.rows - 1) / 2)));
          const idealCol = Math.max(0, Math.min(maxCol, Math.round(centerCol - (nextBounds.cols - 1) / 2)));

          for (let i = 0; i < offsets.length; i++) {
            const r = idealRow + offsets[i].dr;
            const c = idealCol + offsets[i].dc;
            const check = Rules.canPlaceShip(placements, shipId, r, c, nextRot, opts);
            if (check.valid) {
              placements = placements.map((p) =>
                p.shipId === shipId
                  ? { ...p, row: r, col: c, rotation: nextRot, cells: check.cells }
                  : p
              );
              rotationByShip[shipId] = nextRot;
              return { ok: true, shipId, row: r, col: c, rotation: nextRot };
            }
          }
        }

        return { ok: false, reason: 'No room to rotate here' };
      },
      randomize(rng) {
        placements = generateRandomFleet(opts, rng);
        placements.forEach((p) => {
          rotationByShip[p.shipId] = p.rotation;
        });
        selectedShipId = null;
        return this.getPlacements();
      },
      clear() {
        placements = [];
        selectedShipId = Rules.FLEET[0].id;
        Rules.FLEET.forEach((s) => {
          rotationByShip[s.id] = s.rotations[0];
        });
      },
      isComplete() {
        return Rules.isFleetComplete(placements, opts);
      }
    };
  }

  const SalvoPlacement = {
    generateRandomFleet,
    createPlacementDraft
  };

  global.Battleship = global.Battleship || {};
  global.Battleship.SalvoPlacement = SalvoPlacement;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SalvoPlacement;
  }
})(typeof window !== 'undefined' ? window : globalThis);
