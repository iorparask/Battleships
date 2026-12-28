(function (global) {
  'use strict';

  const BOARD_SIZE = 20;
  const ROW_LABELS = Object.freeze([
    'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J',
    'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T'
  ]);
  const COL_LABELS = Object.freeze(
    Array.from({ length: BOARD_SIZE }, (_, i) => String(i + 1))
  );

  function rotate90CW(offsets) {
    let maxR = 0;
    for (let i = 0; i < offsets.length; i++) {
      if (offsets[i].dr > maxR) maxR = offsets[i].dr;
    }
    const rotated = offsets.map((o) => ({ dr: o.dc, dc: maxR - o.dr }));
    let minR = Infinity;
    let minC = Infinity;
    for (let i = 0; i < rotated.length; i++) {
      if (rotated[i].dr < minR) minR = rotated[i].dr;
      if (rotated[i].dc < minC) minC = rotated[i].dc;
    }
    return rotated
      .map((o) => ({ dr: o.dr - minR, dc: o.dc - minC }))
      .sort((a, b) => a.dr - b.dr || a.dc - b.dc);
  }

  function buildLineRotations(length) {
    const H = [];
    const V = [];
    const D1 = []; // Top-left -> Bottom-right (\)
    const D2 = []; // Top-right -> Bottom-left (/)
    for (let i = 0; i < length; i++) {
      H.push({ dr: 0, dc: i });
      V.push({ dr: i, dc: 0 });
      D1.push({ dr: i, dc: i });
      D2.push({ dr: i, dc: length - 1 - i });
    }
    return Object.freeze({
      H: Object.freeze(H),
      V: Object.freeze(V),
      D1: Object.freeze(D1),
      D2: Object.freeze(D2)
    });
  }

  function buildQuadRotations(base) {
    const r0 = base.slice().sort((a, b) => a.dr - b.dr || a.dc - b.dc);
    const r90 = rotate90CW(r0);
    const r180 = rotate90CW(r90);
    const r270 = rotate90CW(r180);
    return Object.freeze({
      '0': Object.freeze(r0),
      '90': Object.freeze(r90),
      '180': Object.freeze(r180),
      '270': Object.freeze(r270)
    });
  }

  function buildRectRotations(rows, cols) {
    const H = [];
    const V = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        H.push({ dr: r, dc: c });
        V.push({ dr: c, dc: r });
      }
    }
    return Object.freeze({
      H: Object.freeze(H),
      V: Object.freeze(V.sort((a, b) => a.dr - b.dr || a.dc - b.dc))
    });
  }

  // 7-ship Amiga-inspired fleet (33 total cells, base class weights sum to 24 shots)
  const FLEET = Object.freeze([
    Object.freeze({
      id: 'carrier',
      name: 'Aircraft Carrier',
      classicName: 'Grand Flagship',
      shape: 'rect2x5',
      cellsCount: 10,
      baseWeight: 5,
      isLinear: false,
      rotations: Object.freeze(['H', 'V']),
      offsetsByRot: buildRectRotations(2, 5)
    }),
    Object.freeze({
      id: 'battleship',
      name: 'Battleship',
      classicName: 'Man-of-War',
      shape: 'line5',
      cellsCount: 5,
      baseWeight: 4,
      isLinear: true,
      rotations: Object.freeze(['H', 'V', 'D1', 'D2']),
      offsetsByRot: buildLineRotations(5)
    }),
    Object.freeze({
      id: 'cruiser',
      name: 'Heavy Cruiser',
      classicName: 'Frigate',
      shape: 'line4',
      cellsCount: 4,
      baseWeight: 4,
      isLinear: true,
      rotations: Object.freeze(['H', 'V', 'D1', 'D2']),
      offsetsByRot: buildLineRotations(4)
    }),
    Object.freeze({
      id: 'submarine',
      name: 'Submarine',
      classicName: 'Nautilus',
      shape: 't5',
      cellsCount: 5,
      baseWeight: 3,
      isLinear: false,
      rotations: Object.freeze(['0', '90', '180', '270']),
      offsetsByRot: buildQuadRotations([
        { dr: 0, dc: 0 },
        { dr: 0, dc: 1 },
        { dr: 0, dc: 2 },
        { dr: 1, dc: 1 },
        { dr: 2, dc: 1 }
      ])
    }),
    Object.freeze({
      id: 'corvette',
      name: 'Assault Corvette',
      classicName: 'Galleon',
      shape: 'l4',
      cellsCount: 4,
      baseWeight: 3,
      isLinear: false,
      rotations: Object.freeze(['0', '90', '180', '270']),
      offsetsByRot: buildQuadRotations([
        { dr: 0, dc: 0 },
        { dr: 1, dc: 0 },
        { dr: 1, dc: 1 },
        { dr: 1, dc: 2 }
      ])
    }),
    Object.freeze({
      id: 'destroyer',
      name: 'Destroyer',
      classicName: 'Brigantine',
      shape: 'line3',
      cellsCount: 3,
      baseWeight: 3,
      isLinear: true,
      rotations: Object.freeze(['H', 'V', 'D1', 'D2']),
      offsetsByRot: buildLineRotations(3)
    }),
    Object.freeze({
      id: 'patrol',
      name: 'Patrol Boat',
      classicName: 'Schooner',
      shape: 'line2',
      cellsCount: 2,
      baseWeight: 2,
      isLinear: true,
      rotations: Object.freeze(['H', 'V', 'D1', 'D2']),
      offsetsByRot: buildLineRotations(2)
    })
  ]);

  const TOTAL_SHIP_CELLS = FLEET.reduce((sum, s) => sum + s.cellsCount, 0);

  function getShipSpec(shipId) {
    return FLEET.find((s) => s.id === shipId) || null;
  }

  function getShipName(shipId, era) {
    const spec = getShipSpec(shipId);
    if (!spec) return shipId;
    return era === 'classic' ? spec.classicName : spec.name;
  }

  function getDefaultRotation(shipId) {
    const spec = getShipSpec(shipId);
    return spec ? spec.rotations[0] : 'H';
  }

  function nextRotation(shipId, currentRot) {
    const spec = getShipSpec(shipId);
    if (!spec) return currentRot;
    const idx = spec.rotations.indexOf(currentRot);
    return spec.rotations[(idx + 1) % spec.rotations.length];
  }

  function rotationLabel(rot) {
    switch (rot) {
      case 'H': return 'Horizontal';
      case 'V': return 'Vertical';
      case 'D1': return 'Diagonal ↘';
      case 'D2': return 'Diagonal ↗';
      case '0': return '0°';
      case '90': return '90°';
      case '180': return '180°';
      case '270': return '270°';
      default: return String(rot);
    }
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

  function getRotationOffsets(shipId, rotation) {
    const spec = getShipSpec(shipId);
    if (!spec) return null;
    return spec.offsetsByRot[rotation] || null;
  }

  function getRotationBounds(shipId, rotation) {
    const offsets = getRotationOffsets(shipId, rotation);
    if (!offsets || offsets.length === 0) return { rows: 0, cols: 0 };
    let maxR = 0;
    let maxC = 0;
    for (let i = 0; i < offsets.length; i++) {
      if (offsets[i].dr > maxR) maxR = offsets[i].dr;
      if (offsets[i].dc > maxC) maxC = offsets[i].dc;
    }
    return { rows: maxR + 1, cols: maxC + 1 };
  }

  function getShipCells(shipId, row, col, rotation) {
    const offsets = getRotationOffsets(shipId, rotation);
    if (!offsets) return [];
    return offsets.map((o) => ({ row: row + o.dr, col: col + o.dc }));
  }

  /**
   * Validates whether a ship blueprint can be placed at (row, col) with rotation.
   * Defaults to allowTouching = false (Amiga Battle Ships rule) and always prevents
   * diagonal X-crossing even when allowTouching = true.
   */
  function canPlaceShip(placements, shipId, row, col, rotation, options) {
    const allowTouching = options && options.allowTouching !== undefined ? Boolean(options.allowTouching) : false;
    const spec = getShipSpec(shipId);
    if (!spec || !spec.offsetsByRot[rotation]) {
      return { valid: false, reason: 'Invalid ship or rotation', cells: [] };
    }

    const cells = getShipCells(shipId, row, col, rotation);
    for (let i = 0; i < cells.length; i++) {
      if (!isInBounds(cells[i].row, cells[i].col)) {
        return { valid: false, reason: 'Out of bounds', cells };
      }
    }

    const occupied = new Map(); // "r,c" -> shipId
    const blockedAdjacent = new Set();

    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      if (p.shipId === shipId) continue;
      for (let j = 0; j < p.cells.length; j++) {
        const c = p.cells[j];
        occupied.set(`${c.row},${c.col}`, p.shipId);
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

    // Prevent two diagonal ships from X-crossing through a shared corner even if touching is allowed
    if (allowTouching && (rotation === 'D1' || rotation === 'D2')) {
      for (let i = 0; i < cells.length - 1; i++) {
        const a = cells[i];
        const b = cells[i + 1];
        const cross1 = occupied.get(`${a.row},${b.col}`);
        const cross2 = occupied.get(`${b.row},${a.col}`);
        if (cross1 && cross1 === cross2) {
          return { valid: false, reason: 'Diagonal ships cannot cross', cells };
        }
      }
    }

    return { valid: true, reason: null, cells };
  }

  function isFleetComplete(placements, options) {
    if (!Array.isArray(placements) || placements.length !== FLEET.length) return false;
    const seen = new Set();
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      const spec = getShipSpec(p.shipId);
      if (!spec || seen.has(p.shipId)) return false;
      const check = canPlaceShip(placements, p.shipId, p.row, p.col, p.rotation, options);
      if (!check.valid) return false;
      seen.add(p.shipId);
    }
    return seen.size === FLEET.length;
  }

  /**
   * Computes how many salvo shots a single surviving ship contributes.
   * - Uniform mode: exact custom salvoScale (1..6, default 4).
   * - Ship-Class Weighted mode: scales baseWeight proportionally by salvoScale / 4 (min 1).
   */
  function computeShipShots(shipId, options) {
    const spec = getShipSpec(shipId);
    if (!spec) return 0;
    const mode = options && options.salvoMode === 'uniform' ? 'uniform' : 'weighted';
    const scale = Math.max(1, Math.min(6, Number(options && options.salvoScale) || 4));
    if (mode === 'uniform') return scale;
    return Math.max(1, Math.round((spec.baseWeight * scale) / 4));
  }

  function computeSalvoBudget(aliveShipIds, options, remainingOpenCells) {
    if (!Array.isArray(aliveShipIds) || aliveShipIds.length === 0) return 0;
    let total = 0;
    for (let i = 0; i < aliveShipIds.length; i++) {
      total += computeShipShots(aliveShipIds[i], options);
    }
    if (typeof remainingOpenCells === 'number') {
      return Math.max(0, Math.min(total, remainingOpenCells));
    }
    return total;
  }

  const SalvoRules = {
    BOARD_SIZE,
    ROW_LABELS,
    COL_LABELS,
    FLEET,
    TOTAL_SHIP_CELLS,
    getShipSpec,
    getShipName,
    getDefaultRotation,
    nextRotation,
    rotationLabel,
    isInBounds,
    coordLabel,
    getRotationOffsets,
    getRotationBounds,
    getShipCells,
    canPlaceShip,
    isFleetComplete,
    computeShipShots,
    computeSalvoBudget
  };

  global.Battleship = global.Battleship || {};
  global.Battleship.SalvoRules = SalvoRules;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SalvoRules;
  }
})(typeof window !== 'undefined' ? window : globalThis);
