/**
 * Offline-First Pure JavaScript QR Code Generator (ISO/IEC 18004 Byte Mode, EC Level M)
 * Supports Versions 1–6 (up to 106 UTF-8 bytes) — zero external CDN dependency.
 * Also handles safe, privacy-preserving Tracking URL generation & lookup.
 */

// GF(256) lookup tables for Reed-Solomon (primitive polynomial 0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsComputeRemainder(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Array(ecCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ rem.shift();
    rem.push(0);
    if (factor !== 0) {
      for (let i = 0; i < ecCount; i++) {
        rem[i] ^= gfMul(gen[i + 1], factor);
      }
    }
  }
  return rem;
}

// EC Level M parameters for Versions 1 to 6
const VERSION_SPECS = [
  null,
  { ver: 1, size: 21, dataBytes: 16, ecPerBlock: 10, blocks: 1, align: [] },
  { ver: 2, size: 25, dataBytes: 28, ecPerBlock: 16, blocks: 1, align: [6, 18] },
  { ver: 3, size: 29, dataBytes: 44, ecPerBlock: 26, blocks: 1, align: [6, 22] },
  { ver: 4, size: 33, dataBytes: 64, ecPerBlock: 18, blocks: 2, align: [6, 26] },
  { ver: 5, size: 37, dataBytes: 86, ecPerBlock: 24, blocks: 2, align: [6, 30] },
  { ver: 6, size: 41, dataBytes: 108, ecPerBlock: 16, blocks: 4, align: [6, 34] }
];

function encodeBytePayload(text) {
  const bytes = Array.from(new TextEncoder().encode(text));
  let spec = null;
  for (let v = 1; v <= 6; v++) {
    // 4 bits mode + 8 bits len + 8*N bits + up to 4 bits terminator
    if (bytes.length + 2 <= VERSION_SPECS[v].dataBytes) {
      spec = VERSION_SPECS[v];
      break;
    }
  }
  if (!spec) {
    // Trim cleanly to fit version 6 max
    spec = VERSION_SPECS[6];
    bytes.length = spec.dataBytes - 2;
  }

  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = spec.dataBytes * 8;
  const term = Math.min(4, maxBits - bits.length);
  pushBits(0, term);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    codewords.push(b);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (codewords.length < spec.dataBytes) {
    codewords.push(padBytes[padIdx % 2]);
    padIdx++;
  }

  // Split into blocks & compute Reed-Solomon EC
  const blockDataLen = Math.floor(spec.dataBytes / spec.blocks);
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let b = 0; b < spec.blocks; b++) {
    const chunk = codewords.slice(offset, offset + blockDataLen);
    offset += blockDataLen;
    dataBlocks.push(chunk);
    ecBlocks.push(rsComputeRemainder(chunk, spec.ecPerBlock));
  }

  // Interleave data then EC bytes
  const finalBytes = [];
  for (let i = 0; i < blockDataLen; i++) {
    for (let b = 0; b < spec.blocks; b++) finalBytes.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) finalBytes.push(ecBlocks[b][i]);
  }

  return { spec, finalBytes };
}

function buildMatrix(text) {
  const { spec, finalBytes } = encodeBytePayload(text);
  const n = spec.size;
  const mod = Array.from({ length: n }, () => new Int8Array(n)); // 0=empty, 1=dark, -1=light
  const isFunc = Array.from({ length: n }, () => new Uint8Array(n));

  const setFunc = (r, c, dark) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return;
    mod[r][c] = dark ? 1 : -1;
    isFunc[r][c] = 1;
  };

  // Finder patterns + separators
  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || c < 0 || r >= n || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(r, c, inOuter && (onBorder || inCore));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Alignment pattern
  if (spec.align.length >= 2) {
    const pos = spec.align;
    for (const r of pos) {
      for (const c of pos) {
        if ((r === 6 && c === 6) || (r === 6 && c === n - 7) || (r === n - 7 && c === 6)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dist = Math.max(Math.abs(dr), Math.abs(dc));
            setFunc(r + dr, c + dc, dist !== 1);
          }
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
    if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
  }

  // Reserve format info + dark module
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      isFunc[8][i] = 1;
      isFunc[i][8] = 1;
    }
  }
  for (let i = n - 8; i < n; i++) {
    isFunc[8][i] = 1;
    isFunc[i][8] = 1;
  }
  setFunc(n - 8, 8, true);

  // Place data bits (zigzag right-to-left) with Mask 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  const totalBits = finalBytes.length * 8;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < n; vert++) {
      const r = upward ? n - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (isFunc[r][c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          dark = ((finalBytes[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        if ((r + c) % 2 === 0) dark = !dark;
        mod[r][c] = dark ? 1 : -1;
      }
    }
  }

  // Format bits for EC Level M (00) + Mask 0 (000) => BCH(15,5) masked with 101010000010010
  // Data bits = 00000 => remainder = 0000000000 => XOR 0x5412 => 0b101010000010010
  const formatBits = 0x5412;
  const fmtBit = (i) => ((formatBits >>> i) & 1) === 1;

  for (let i = 0; i <= 5; i++) mod[8][i] = fmtBit(14 - i) ? 1 : -1;
  mod[8][7] = fmtBit(8) ? 1 : -1;
  mod[8][8] = fmtBit(7) ? 1 : -1;
  mod[7][8] = fmtBit(6) ? 1 : -1;
  for (let i = 9; i < 15; i++) mod[14 - i][8] = fmtBit(14 - i) ? 1 : -1;

  for (let i = 0; i < 8; i++) mod[8][n - 1 - i] = fmtBit(i) ? 1 : -1;
  for (let i = 8; i < 15; i++) mod[n - 15 + i][8] = fmtBit(i) ? 1 : -1;

  return mod;
}

export function renderQrSvg(text, { size = 148, margin = 4, darkColor = '#0F172A', lightColor = '#FFFFFF' } = {}) {
  const matrix = buildMatrix(String(text || 'TapalSetu'));
  const n = matrix.length;
  const total = n + margin * 2;
  let paths = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c] === 1) {
        paths += `M${c + margin},${r + margin}h1v1h-1z`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${total} ${total}" role="img" aria-label="QR Code" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${lightColor}"/><path d="${paths}" fill="${darkColor}"/></svg>`;
}

export function buildTrackingUrl(trackingCode) {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#/?track=${encodeURIComponent(trackingCode)}`;
}
