// Small, dependency-free QR Code generator for the certificate (so nothing has to be installed).
// Supports text up to 213 bytes: byte mode, error correction level M, QR versions 1-10.
//
//   const modules = makeQr("https://example.com/verify/CZ-ABCDE");   // -> array of rows of booleans (true = dark)
//
// The algorithm follows the QR Code (ISO/IEC 18004) model 2 specification.

// version -> [ec codewords per block, [[number of blocks, data codewords per block], ...]]  (level M)
const BLOCKS_M = {
  1: [10, [[1, 16]]],
  2: [16, [[1, 28]]],
  3: [26, [[1, 44]]],
  4: [18, [[2, 32]]],
  5: [24, [[2, 43]]],
  6: [16, [[4, 27]]],
  7: [18, [[4, 31]]],
  8: [22, [[2, 38], [2, 39]]],
  9: [22, [[3, 36], [2, 37]]],
  10: [26, [[4, 43], [1, 44]]]
};

const ALIGNMENT = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50]
};

const MAX_VERSION = 10;
const FORMAT_BITS_M = 0; // error correction level M

// ---------------------------------------------------------------- Reed-Solomon over GF(256)

function gfMultiply(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function rsDivisor(degree) {
  const result = new Array(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMultiply(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

function rsRemainder(data, divisor) {
  const result = new Array(divisor.length).fill(0);
  for (const b of data) {
    const factor = b ^ result.shift();
    result.push(0);
    divisor.forEach((coef, i) => {
      result[i] ^= gfMultiply(coef, factor);
    });
  }
  return result;
}

// ---------------------------------------------------------------- data encoding

function dataCapacityCodewords(version) {
  const [, groups] = BLOCKS_M[version];
  return groups.reduce((sum, [count, len]) => sum + count * len, 0);
}

function toUtf8Bytes(text) {
  return Array.from(new TextEncoder().encode(text));
}

function buildCodewords(bytes, version) {
  const capacityBits = dataCapacityCodewords(version) * 8;
  const countBits = version >= 10 ? 16 : 8;
  const bits = [];
  const put = (value, length) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };

  put(0b0100, 4); // byte mode
  put(bytes.length, countBits);
  bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, capacityBits - bits.length)); // terminator
  while (bits.length % 8 !== 0) bits.push(0);
  for (let pad = 0xec; bits.length < capacityBits; pad ^= 0xec ^ 0x11) put(pad, 8);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    data.push(b);
  }

  // split into blocks, add error correction, interleave
  const [ecLen, groups] = BLOCKS_M[version];
  const divisor = rsDivisor(ecLen);
  const blocks = [];
  let offset = 0;
  groups.forEach(([count, len]) => {
    for (let i = 0; i < count; i++) {
      const block = data.slice(offset, offset + len);
      offset += len;
      blocks.push({ data: block, ec: rsRemainder(block, divisor) });
    }
  });

  const result = [];
  const maxLen = Math.max(...blocks.map((b) => b.data.length));
  for (let i = 0; i < maxLen; i++) blocks.forEach((b) => i < b.data.length && result.push(b.data[i]));
  for (let i = 0; i < ecLen; i++) blocks.forEach((b) => result.push(b.ec[i]));
  return result;
}

// ---------------------------------------------------------------- matrix

const getBit = (value, i) => ((value >>> i) & 1) !== 0;

function newMatrix(size) {
  return Array.from({ length: size }, () => new Array(size).fill(false));
}

function drawFunctionPatterns(modules, isFunction, version) {
  const size = modules.length;
  const set = (x, y, dark) => {
    modules[y][x] = dark;
    isFunction[y][x] = true;
  };

  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }

  const finder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, dist !== 2 && dist !== 4);
      }
    }
  };
  finder(3, 3);
  finder(size - 4, 3);
  finder(3, size - 4);

  const pos = ALIGNMENT[version];
  pos.forEach((px, i) => {
    pos.forEach((py, j) => {
      const onFinderCorner = (i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0);
      if (onFinderCorner) return;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) set(px + dx, py + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    });
  });

  drawFormatBits(modules, isFunction, 0); // placeholder, rewritten once the mask is known

  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = getBit(bits, i);
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      set(a, b, bit);
      set(b, a, bit);
    }
  }
}

function drawFormatBits(modules, isFunction, mask) {
  const size = modules.length;
  const set = (x, y, dark) => {
    modules[y][x] = dark;
    isFunction[y][x] = true;
  };
  const data = (FORMAT_BITS_M << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = ((data << 10) | rem) ^ 0x5412;

  for (let i = 0; i <= 5; i++) set(8, i, getBit(bits, i));
  set(8, 7, getBit(bits, 6));
  set(8, 8, getBit(bits, 7));
  set(7, 8, getBit(bits, 8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, getBit(bits, i));

  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, getBit(bits, i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, getBit(bits, i));
  set(8, size - 8, true); // the always-dark module
}

function drawCodewords(modules, isFunction, codewords) {
  const size = modules.length;
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!isFunction[y][x] && i < codewords.length * 8) {
          modules[y][x] = getBit(codewords[i >>> 3], 7 - (i & 7));
          i++;
        }
      }
    }
  }
}

function applyMask(modules, isFunction, mask) {
  const size = modules.length;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let invert;
      switch (mask) {
        case 0: invert = (x + y) % 2 === 0; break;
        case 1: invert = y % 2 === 0; break;
        case 2: invert = x % 3 === 0; break;
        case 3: invert = (x + y) % 3 === 0; break;
        case 4: invert = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
        case 5: invert = ((x * y) % 2) + ((x * y) % 3) === 0; break;
        case 6: invert = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
        default: invert = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0; break;
      }
      if (!isFunction[y][x] && invert) modules[y][x] = !modules[y][x];
    }
  }
}

// The four penalty rules of the specification: pick the mask that gives the most readable pattern.
function penalty(modules) {
  const size = modules.length;
  let score = 0;

  const runPenalty = (get) => {
    let total = 0;
    for (let a = 0; a < size; a++) {
      let run = 1;
      for (let b = 1; b < size; b++) {
        if (get(a, b) === get(a, b - 1)) {
          run++;
        } else {
          if (run >= 5) total += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) total += 3 + (run - 5);
    }
    return total;
  };
  score += runPenalty((a, b) => modules[a][b]);
  score += runPenalty((a, b) => modules[b][a]);

  for (let y = 0; y < size - 1; y++) {
    for (let x = 0; x < size - 1; x++) {
      const c = modules[y][x];
      if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) score += 3;
    }
  }

  const pattern = [true, false, true, true, true, false, true];
  const finderLike = (get) => {
    let total = 0;
    for (let a = 0; a < size; a++) {
      for (let b = 0; b + 7 <= size; b++) {
        let match = true;
        for (let k = 0; k < 7 && match; k++) match = get(a, b + k) === pattern[k];
        if (!match) continue;
        const lightBefore = [1, 2, 3, 4].every((k) => b - k < 0 || !get(a, b - k));
        const lightAfter = [0, 1, 2, 3].every((k) => b + 7 + k >= size || !get(a, b + 7 + k));
        if (lightBefore || lightAfter) total += 40;
      }
    }
    return total;
  };
  score += finderLike((a, b) => modules[a][b]);
  score += finderLike((a, b) => modules[b][a]);

  let dark = 0;
  modules.forEach((row) => row.forEach((m) => m && dark++));
  const percent = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;
  return score;
}

/** Returns the QR code as rows of booleans (true = dark module), without the quiet zone. */
export function makeQr(text) {
  const bytes = toUtf8Bytes(text);
  let version = 1;
  const need = (v) => 4 + (v >= 10 ? 16 : 8) + bytes.length * 8;
  while (version <= MAX_VERSION && need(version) > dataCapacityCodewords(version) * 8) version++;
  if (version > MAX_VERSION) throw new Error("Text is too long for the QR code");

  const size = 17 + 4 * version;
  const modules = newMatrix(size);
  const isFunction = newMatrix(size);
  drawFunctionPatterns(modules, isFunction, version);
  drawCodewords(modules, isFunction, buildCodewords(bytes, version));

  let bestMask = 0;
  let bestPenalty = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    applyMask(modules, isFunction, mask);
    drawFormatBits(modules, isFunction, mask);
    const p = penalty(modules);
    if (p < bestPenalty) {
      bestPenalty = p;
      bestMask = mask;
    }
    applyMask(modules, isFunction, mask); // undo (XOR is its own inverse)
  }
  applyMask(modules, isFunction, bestMask);
  drawFormatBits(modules, isFunction, bestMask);
  return modules;
}
