(function (global) {
  'use strict';

  /**
   * Self-contained ISO/IEC 18004 QR Code Generator (Byte Mode, ECC Level L, Versions 1..20).
   * Zero external dependencies — supports up to 858 UTF-8 bytes, ideal for compact WebRTC SDP QR codes.
   */

  // GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
      GF_EXP[i] = GF_EXP[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeRemainder(data, eccLen) {
    const gen = rsGeneratorPoly(eccLen);
    const rem = new Uint8Array(eccLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ rem[0];
      for (let j = 0; j < eccLen - 1; j++) {
        rem[j] = rem[j + 1];
      }
      rem[eccLen - 1] = 0;
      if (factor !== 0) {
        for (let j = 0; j < eccLen; j++) {
          rem[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return rem;
  }

  // ISO/IEC 18004 Table 9 — ECC Level L: [eccPerBlock, g1Count, g1Data, g2Count, g2Data]
  const ECC_L_TABLE = [
    null,
    [7, 1, 19, 0, 0],     // V1  (21x21)
    [10, 1, 34, 0, 0],    // V2  (25x25)
    [15, 1, 55, 0, 0],    // V3  (29x29)
    [20, 1, 80, 0, 0],    // V4  (33x33)
    [26, 1, 108, 0, 0],   // V5  (37x37)
    [18, 2, 68, 0, 0],    // V6  (41x41)
    [20, 2, 78, 0, 0],    // V7  (45x45)
    [24, 2, 97, 0, 0],    // V8  (49x49)
    [30, 2, 116, 0, 0],   // V9  (53x53)
    [18, 2, 68, 2, 69],   // V10 (57x57)
    [20, 4, 81, 0, 0],    // V11 (61x61)
    [24, 2, 92, 2, 93],   // V12 (65x65)
    [26, 4, 107, 0, 0],   // V13 (69x69)
    [30, 3, 115, 1, 116], // V14 (73x73)
    [22, 5, 87, 1, 88],   // V15 (77x77)
    [24, 5, 98, 1, 99],   // V16 (81x81)
    [28, 1, 107, 5, 108], // V17 (85x85)
    [30, 5, 120, 1, 121], // V18 (89x89)
    [28, 3, 113, 4, 114], // V19 (93x93)
    [28, 3, 107, 5, 108]  // V20 (97x97)
  ];

  // ISO/IEC 18004 Annex E alignment pattern center coordinates
  const ALIGN_POS = [
    null,
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
    [6, 26, 46, 66],
    [6, 26, 48, 70],
    [6, 26, 50, 74],
    [6, 30, 54, 78],
    [6, 30, 56, 82],
    [6, 30, 58, 86],
    [6, 34, 62, 90]
  ];

  function toUtf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str);
    }
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }
    return new Uint8Array(out);
  }

  function pickVersion(byteLen) {
    for (let v = 1; v <= 20; v++) {
      const [, g1c, g1d, g2c, g2d] = ECC_L_TABLE[v];
      const dataCapBytes = g1c * g1d + g2c * g2d;
      const countBits = v <= 9 ? 8 : 16;
      const neededBits = 4 + countBits + byteLen * 8;
      if (neededBits <= dataCapBytes * 8) {
        return v;
      }
    }
    throw new Error(`QR payload too large (${byteLen} bytes; max 858 bytes).`);
  }

  function buildCodewords(bytes, version) {
    const [eccPerBlock, g1c, g1d, g2c, g2d] = ECC_L_TABLE[version];
    const dataCapBytes = g1c * g1d + g2c * g2d;
    const dataCapBits = dataCapBytes * 8;
    const countBits = version <= 9 ? 8 : 16;

    const bits = [];
    function pushBits(val, len) {
      for (let i = len - 1; i >= 0; i--) {
        bits.push((val >> i) & 1);
      }
    }

    // Byte mode indicator (0100) + byte length + payload bytes
    pushBits(0x4, 4);
    pushBits(bytes.length, countBits);
    for (let i = 0; i < bytes.length; i++) {
      pushBits(bytes[i], 8);
    }

    // Terminator (up to 4 zero bits)
    const term = Math.min(4, dataCapBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);

    // Byte-align with zero bits
    while (bits.length % 8 !== 0) bits.push(0);

    const dataBytes = new Uint8Array(dataCapBytes);
    let idx = 0;
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      dataBytes[idx++] = b;
    }

    // Pad alternating 0xEC / 0x11 codewords
    const padBytes = [0xec, 0x11];
    let p = 0;
    while (idx < dataCapBytes) {
      dataBytes[idx++] = padBytes[p++ & 1];
    }

    // Partition into RS blocks & compute ECC
    const blocks = [];
    const eccBlocks = [];
    let offset = 0;
    for (let i = 0; i < g1c; i++) {
      const blk = dataBytes.subarray(offset, offset + g1d);
      blocks.push(blk);
      eccBlocks.push(rsComputeRemainder(blk, eccPerBlock));
      offset += g1d;
    }
    for (let i = 0; i < g2c; i++) {
      const blk = dataBytes.subarray(offset, offset + g2d);
      blocks.push(blk);
      eccBlocks.push(rsComputeRemainder(blk, eccPerBlock));
      offset += g2d;
    }

    // Interleave data codewords, then ECC codewords
    const maxDataLen = Math.max(g1d, g2d);
    const out = [];
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < blocks.length; b++) {
        if (i < blocks[b].length) out.push(blocks[b][i]);
      }
    }
    for (let i = 0; i < eccPerBlock; i++) {
      for (let b = 0; b < eccBlocks.length; b++) {
        out.push(eccBlocks[b][i]);
      }
    }
    return new Uint8Array(out);
  }

  function formatInfoBits(mask) {
    // ECC Level L = 01
    const data = (0x01 << 3) | (mask & 0x7);
    let rem = data << 10;
    for (let i = 14; i >= 10; i--) {
      if ((rem >> i) & 1) {
        rem ^= 0x537 << (i - 10);
      }
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function versionInfoBits(version) {
    let rem = version << 12;
    for (let i = 17; i >= 12; i--) {
      if ((rem >> i) & 1) {
        rem ^= 0x1f25 << (i - 12);
      }
    }
    return (version << 12) | rem;
  }

  function createEmptyMatrix(size) {
    const m = [];
    const isFunc = [];
    for (let r = 0; r < size; r++) {
      m.push(new Uint8Array(size));
      isFunc.push(new Uint8Array(size));
    }
    return { m, isFunc, size };
  }

  function setFunc(grid, r, c, dark) {
    if (r < 0 || c < 0 || r >= grid.size || c >= grid.size) return;
    grid.m[r][c] = dark ? 1 : 0;
    grid.isFunc[r][c] = 1;
  }

  function placeFinder(grid, r0, c0) {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || c < 0 || r >= grid.size || c >= grid.size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        const dark = inOuter && (dist === 3 || dist <= 1);
        setFunc(grid, r, c, dark);
      }
    }
  }

  function placeAlignment(grid, cr, cc) {
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const dist = Math.max(Math.abs(dr), Math.abs(dc));
        setFunc(grid, cr + dr, cc + dc, dist !== 1);
      }
    }
  }

  function placeFormat(grid, mask) {
    const bits = formatInfoBits(mask);
    const n = grid.size;
    // Bit 14 (MSB) -> index 0, Bit 0 (LSB) -> index 14
    const getBit = (idx) => (bits >> (14 - idx)) & 1;

    // Top-left around finder
    const coordsA = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
    ];
    for (let i = 0; i < 15; i++) {
      setFunc(grid, coordsA[i][0], coordsA[i][1], getBit(i));
    }

    // Bottom-left (vertical) + top-right (horizontal)
    for (let i = 0; i < 7; i++) {
      setFunc(grid, n - 1 - i, 8, getBit(i));
    }
    for (let i = 7; i < 15; i++) {
      setFunc(grid, 8, n - 15 + i, getBit(i));
    }
  }

  function placeVersion(grid, version) {
    if (version < 7) return;
    const bits = versionInfoBits(version);
    const n = grid.size;
    for (let i = 0; i < 18; i++) {
      const dark = (bits >> i) & 1;
      const a = Math.floor(i / 3);
      const b = n - 11 + (i % 3);
      setFunc(grid, a, b, dark);
      setFunc(grid, b, a, dark);
    }
  }

  function maskBit(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function evaluatePenalty(m, n) {
    let score = 0;
    // Rule 1: 5+ consecutive same-color modules in row/col
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (m[r][c] === m[r][c - 1]) {
          run++;
        } else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let c = 0; c < n; c++) {
      let run = 1;
      for (let r = 1; r < n; r++) {
        if (m[r][c] === m[r - 1][c]) {
          run++;
        } else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    // Rule 2: 2x2 solid blocks
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = m[r][c];
        if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) {
          score += 3;
        }
      }
    }
    // Rule 4: dark/light balance
    let darkCount = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) darkCount += m[r][c];
    }
    const pct = (darkCount * 100) / (n * n);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function encode(text) {
    const bytes = toUtf8Bytes(String(text || ''));
    const version = pickVersion(bytes.length);
    const size = version * 4 + 17;
    const codewords = buildCodewords(bytes, version);

    const grid = createEmptyMatrix(size);
    placeFinder(grid, 0, 0);
    placeFinder(grid, 0, size - 7);
    placeFinder(grid, size - 7, 0);

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      setFunc(grid, 6, i, i % 2 === 0);
      setFunc(grid, i, 6, i % 2 === 0);
    }

    // Alignment patterns (skip only the 3 finder-pattern corners; mid-edge centers sit on row/col 6!)
    const aligns = ALIGN_POS[version];
    const lastAlign = aligns.length - 1;
    for (let i = 0; i < aligns.length; i++) {
      for (let j = 0; j < aligns.length; j++) {
        if ((i === 0 && j === 0) || (i === 0 && j === lastAlign) || (i === lastAlign && j === 0)) {
          continue;
        }
        placeAlignment(grid, aligns[i], aligns[j]);
      }
    }

    // Dark module + reserve format/version areas
    setFunc(grid, size - 8, 8, 1);
    placeFormat(grid, 0);
    placeVersion(grid, version);

    // Place data + ECC bits in standard 2-column upward/downward zigzag
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let upward = true;
    for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
      if (rightCol === 6) rightCol = 5;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let k = 0; k < 2; k++) {
          const c = rightCol - k;
          if (grid.isFunc[r][c]) continue;
          let bit = 0;
          if (bitIdx < totalBits) {
            bit = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          grid.m[r][c] = bit;
        }
      }
      upward = !upward;
    }

    // Choose optimal mask 0..7 minimizing penalty
    let bestMask = 0;
    let bestScore = Infinity;
    let bestMatrix = null;
    for (let mask = 0; mask < 8; mask++) {
      const trial = createEmptyMatrix(size);
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const inv = !grid.isFunc[r][c] && maskBit(mask, r, c) ? 1 : 0;
          trial.m[r][c] = grid.m[r][c] ^ inv;
          trial.isFunc[r][c] = grid.isFunc[r][c];
        }
      }
      placeFormat(trial, mask);
      const sc = evaluatePenalty(trial.m, size);
      if (sc < bestScore) {
        bestScore = sc;
        bestMask = mask;
        bestMatrix = trial.m;
      }
    }

    return { version, size, mask: bestMask, modules: bestMatrix };
  }

  /**
   * Renders a crisp, high-contrast QR Code onto a <canvas> with a 4-module quiet zone.
   */
  function drawToCanvas(canvas, text, opts) {
    const qr = encode(text);
    const quiet = (opts && opts.quiet) || 4;
    const targetPx = (opts && opts.sizePx) || 260;
    const totalMods = qr.size + quiet * 2;
    const scale = Math.max(2, Math.floor(targetPx / totalMods));
    const dim = totalMods * scale;

    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = (opts && opts.light) || '#FFFFFF';
    ctx.fillRect(0, 0, dim, dim);
    ctx.fillStyle = (opts && opts.dark) || '#0B1626';

    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      }
    }
    return qr;
  }

  const QRLite = { encode, drawToCanvas };

  global.Battleship = global.Battleship || {};
  global.Battleship.QRLite = QRLite;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = QRLite;
  }
})(typeof window !== 'undefined' ? window : globalThis);
