(function (global) {
  'use strict';

  const Rules =
    (global.Battleship && global.Battleship.Rules) ||
    (typeof require !== 'undefined' ? require('./rules.js') : null);

  function shuffle(array, rng) {
    const arr = array.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /**
   * Generates a legal random fleet configuration using randomized backtracking.
   * Guaranteed to succeed even under strict non-touching adjacency rules.
   */
  function generateRandomFleet(options, rng) {
    const opts = options || { allowTouching: true };
    const rand = typeof rng === 'function' ? rng : Math.random;
    const shipsOrdered = Rules.FLEET.slice().sort((a, b) => b.length - a.length);
    const placed = [];

    function backtrack(index) {
      if (index === shipsOrdered.length) return true;
      const spec = shipsOrdered[index];
      const candidates = [];

      for (let row = 0; row < Rules.BOARD_SIZE; row++) {
        for (let col = 0; col < Rules.BOARD_SIZE; col++) {
          const orientations = ['H', 'V'];
          for (let o = 0; o < orientations.length; o++) {
            const orientation = orientations[o];
            const check = Rules.canPlaceShip(
              placed,
              spec.id,
              row,
              col,
              spec.length,
              orientation,
              opts
            );
            if (check.valid) {
              candidates.push({
                shipId: spec.id,
                name: spec.name,
                length: spec.length,
                row,
                col,
                orientation,
                cells: check.cells
              });
            }
          }
        }
      }

      const shuffled = shuffle(candidates, rand);
      for (let i = 0; i < shuffled.length; i++) {
        placed.push(shuffled[i]);
        if (backtrack(index + 1)) return true;
        placed.pop();
      }
      return false;
    }

    if (!backtrack(0)) {
      throw new Error('Failed to generate a valid random fleet.');
    }

    // Return in canonical FLEET order
    return Rules.FLEET.map((spec) => placed.find((p) => p.shipId === spec.id));
  }

  /**
   * Stateful draft manager used during Player 1 and Player 2 deployment.
   */
  function createPlacementDraft(options) {
    const opts = {
      allowTouching: options && options.allowTouching !== undefined ? options.allowTouching : true
    };
    let placements = [];
    let selectedShipId = Rules.FLEET[0].id;
    let orientation = 'H';

    function getPlacement(shipId) {
      return placements.find((p) => p.shipId === shipId) || null;
    }

    function selectNextUnplaced() {
      const next = Rules.FLEET.find((spec) => !getPlacement(spec.id));
      selectedShipId = next ? next.id : null;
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
      getOrientation() {
        return orientation;
      },
      getOptions() {
        return { ...opts };
      },
      selectShip(shipId) {
        if (!Rules.getShipSpec(shipId)) return false;
        selectedShipId = shipId;
        return true;
      },
      setOrientation(nextOrientation) {
        if (nextOrientation === 'H' || nextOrientation === 'V') {
          orientation = nextOrientation;
        }
        return orientation;
      },
      toggleOrientation() {
        orientation = orientation === 'H' ? 'V' : 'H';
        return orientation;
      },
      preview(row, col, overrideShipId, overrideOrientation) {
        const shipId = overrideShipId || selectedShipId;
        if (!shipId) return null;
        const spec = Rules.getShipSpec(shipId);
        if (!spec) return null;
        const dir = overrideOrientation || orientation;
        const check = Rules.canPlaceShip(placements, shipId, row, col, spec.length, dir, opts);
        return {
          shipId: spec.id,
          name: spec.name,
          length: spec.length,
          row,
          col,
          orientation: dir,
          valid: check.valid,
          reason: check.reason,
          cells: check.cells
        };
      },
      tryPlace(row, col, overrideShipId, overrideOrientation) {
        const shipId = overrideShipId || selectedShipId;
        if (!shipId) return { ok: false, reason: 'No ship selected' };
        const spec = Rules.getShipSpec(shipId);
        if (!spec) return { ok: false, reason: 'Unknown ship' };
        const dir = overrideOrientation || orientation;
        const check = Rules.canPlaceShip(placements, shipId, row, col, spec.length, dir, opts);
        if (!check.valid) {
          return { ok: false, reason: check.reason, cells: check.cells };
        }
        placements = placements.filter((p) => p.shipId !== shipId);
        placements.push({
          shipId: spec.id,
          name: spec.name,
          length: spec.length,
          row,
          col,
          orientation: dir,
          cells: check.cells
        });
        selectNextUnplaced();
        return { ok: true, shipId: spec.id };
      },
      getShipAt(row, col) {
        return (
          placements.find((p) => p.cells.some((c) => c.row === row && c.col === col)) || null
        );
      },
      pickUpAt(row, col) {
        const found = placements.find((p) => p.cells.some((c) => c.row === row && c.col === col));
        if (!found) return null;
        placements = placements.filter((p) => p.shipId !== found.shipId);
        selectedShipId = found.shipId;
        orientation = found.orientation;
        return found;
      },
      removeShip(shipId) {
        const existed = placements.some((p) => p.shipId === shipId);
        placements = placements.filter((p) => p.shipId !== shipId);
        if (existed) selectedShipId = shipId;
        return existed;
      },
      randomize(rng) {
        placements = generateRandomFleet(opts, rng);
        selectedShipId = null;
        return this.getPlacements();
      },
      clear() {
        placements = [];
        selectedShipId = Rules.FLEET[0].id;
        orientation = 'H';
      },
      isComplete() {
        return Rules.isFleetComplete(placements, opts);
      }
    };
  }

  const Placement = {
    generateRandomFleet,
    createPlacementDraft
  };

  global.Battleship = global.Battleship || {};
  global.Battleship.Placement = Placement;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Placement;
  }
})(typeof window !== 'undefined' ? window : globalThis);
