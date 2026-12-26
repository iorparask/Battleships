(function (global) {
  'use strict';

  const BOARD_SIZE = 10;
  const ROW_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
  const COL_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];

  // Official Hasbro Classic Battleship 5-ship fleet (17 total squares)
  const FLEET = Object.freeze([
    Object.freeze({ id: 'carrier', name: 'Carrier', length: 5 }),
    Object.freeze({ id: 'battleship', name: 'Battleship', length: 4 }),
    Object.freeze({ id: 'cruiser', name: 'Cruiser', length: 3 }),
    Object.freeze({ id: 'submarine', name: 'Submarine', length: 3 }),
    Object.freeze({ id: 'destroyer', name: 'Destroyer', length: 2 })
  ]);

  const TOTAL_SHIP_CELLS = FLEET.reduce((sum, s) => sum + s.length, 0);

  // Era-specific display names mapped to the 5 official fleet slots (5, 4, 3, 3, 2)
  const ERA_SHIP_NAMES = Object.freeze({
    modern: Object.freeze({
      carrier: 'Carrier',
      battleship: 'Battleship',
      cruiser: 'Cruiser',
      submarine: 'Submarine',
      destroyer: 'Destroyer'
    }),
    classic: Object.freeze({
      carrier: 'Man-of-War',
      battleship: 'Frigate',
      cruiser: 'Brigantine',
      submarine: 'Nautilus',
      destroyer: 'Schooner'
    })
  });

  function getShipSpec(shipId) {
    return FLEET.find((s) => s.id === shipId) || null;
  }

  function getShipName(shipId, era) {
    const bucket = era === 'classic' ? ERA_SHIP_NAMES.classic : ERA_SHIP_NAMES.modern;
    if (bucket[shipId]) return bucket[shipId];
    const spec = getShipSpec(shipId);
    return spec ? spec.name : shipId;
  }

  function isInBounds(row, col) {
    return (
      Number.isInteger(row) &&
      Number.isInteger(col) &&
      row >= 0 &&
      row < BOARD_SIZE &&
      col >= 0 &&
      col < BOARD_SIZE
    );
  }

  function coordLabel(row, col) {
    if (!isInBounds(row, col)) return '??';
    return `${ROW_LABELS[row]}-${COL_LABELS[col]}`;
  }

  function getShipCells(row, col, length, orientation) {
    const cells = [];
    const dr = orientation === 'V' ? 1 : 0;
    const dc = orientation === 'H' ? 1 : 0;
    for (let i = 0; i < length; i++) {
      cells.push({ row: row + dr * i, col: col + dc * i });
    }
    return cells;
  }

  /**
   * Validates whether a ship can be placed at (row, col) with orientation ('H' | 'V').
   * Official Hasbro rules allow ships to touch (allowTouching = true by default).
   */
  function canPlaceShip(placements, shipId, row, col, length, orientation, options) {
    const allowTouching = options && options.allowTouching !== undefined ? options.allowTouching : true;
    if (orientation !== 'H' && orientation !== 'V') {
      return { valid: false, reason: 'Invalid orientation', cells: [] };
    }

    const cells = getShipCells(row, col, length, orientation);
    for (let i = 0; i < cells.length; i++) {
      if (!isInBounds(cells[i].row, cells[i].col)) {
        return { valid: false, reason: 'Out of bounds', cells };
      }
    }

    const occupied = new Set();
    const blockedAdjacent = new Set();

    for (let i = 0; i < placements.length; i++) {
      const ship = placements[i];
      if (ship.shipId === shipId) continue;
      for (let j = 0; j < ship.cells.length; j++) {
        const c = ship.cells[j];
        occupied.add(`${c.row},${c.col}`);
        if (!allowTouching) {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = c.row + dr;
              const nc = c.col + dc;
              if (isInBounds(nr, nc)) {
                blockedAdjacent.add(`${nr},${nc}`);
              }
            }
          }
        }
      }
    }

    for (let i = 0; i < cells.length; i++) {
      const key = `${cells[i].row},${cells[i].col}`;
      if (occupied.has(key)) {
        return { valid: false, reason: 'Overlaps another ship', cells };
      }
      if (!allowTouching && blockedAdjacent.has(key)) {
        return { valid: false, reason: 'Ships cannot touch', cells };
      }
    }

    return { valid: true, reason: null, cells };
  }

  function isFleetComplete(placements, options) {
    if (!Array.isArray(placements) || placements.length !== FLEET.length) {
      return false;
    }
    const seen = new Set();
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      const spec = getShipSpec(p.shipId);
      if (!spec || seen.has(p.shipId) || p.length !== spec.length) {
        return false;
      }
      const check = canPlaceShip(placements, p.shipId, p.row, p.col, spec.length, p.orientation, options);
      if (!check.valid) return false;
      seen.add(p.shipId);
    }
    return seen.size === FLEET.length;
  }

  const Rules = {
    BOARD_SIZE,
    ROW_LABELS,
    COL_LABELS,
    FLEET,
    ERA_SHIP_NAMES,
    TOTAL_SHIP_CELLS,
    getShipSpec,
    getShipName,
    isInBounds,
    coordLabel,
    getShipCells,
    canPlaceShip,
    isFleetComplete
  };

  global.Battleship = global.Battleship || {};
  global.Battleship.Rules = Rules;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Rules;
  }
})(typeof window !== 'undefined' ? window : globalThis);
