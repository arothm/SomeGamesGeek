// Decoder for Age of Empires IV ".rrtex" textures (Relic Chunky files holding BC7 data).
//
// Chunky layout: "Relic Chunky\r\n\x1a\0", u32 version, u32 platform, then chunks of
//   char[4] type (FOLD/DATA), char[4] id, u32 version, u32 size, u32 nameLength, name, payload.
// A texture is FOLD TSET > FOLD TXTR > FOLD DXTC > { DATA TMAN, DATA TDAT }.
//   TMAN: u32 ?, u32 width, u32 height, u32 depth, u32 ?, u32 format, u32 ?, u32 ?, u8 ?, u32 ?, u32 mipCount,
//         then per mip u32 chunkCount and (u32 size, u32 compressedSize) per chunk.
//   TDAT: u32 ?, then each chunk (zlib, or stored when both sizes match). Every mip unpacks to a
//         16-byte header (u32 mip, u32 width, u32 height, u32 byteLength) followed by its blocks.
import zlib from 'node:zlib';

function chunks(buf) {
  const out = [];
  const walk = (pos, end) => {
    while (pos + 20 <= end) {
      const type = buf.toString('latin1', pos, pos + 4);
      const id = buf.toString('latin1', pos + 4, pos + 8);
      const size = buf.readUInt32LE(pos + 12);
      const start = pos + 20 + buf.readUInt32LE(pos + 16);
      if (type === 'FOLD') walk(start, start + size);
      else out.push({ id, data: buf.subarray(start, start + size) });
      pos = start + size;
    }
  };
  if (buf.toString('latin1', 0, 12) !== 'Relic Chunky') throw new Error('not a Relic Chunky file');
  walk(24, buf.length);
  return out;
}

/** Decode an rrtex file to { width, height, rgba } (the largest mip). */
export function decodeRrtex(buf) {
  const all = chunks(buf);
  const tman = all.find((c) => c.id === 'TMAN')?.data;
  const tdat = all.find((c) => c.id === 'TDAT')?.data;
  if (!tman || !tdat) throw new Error('missing TMAN/TDAT');
  const format = tman.readUInt32LE(20);
  if (format !== 28) throw new Error(`texture format ${format} is not supported (only BC7)`);
  const mipCount = tman.readUInt32LE(37);
  let p = 41;
  const parts = [];
  for (let m = 0; m < mipCount; m++) {
    const n = tman.readUInt32LE(p);
    p += 4;
    for (let i = 0; i < n; i++, p += 8) parts.push({ size: tman.readUInt32LE(p), packed: tman.readUInt32LE(p + 4) });
  }
  const pieces = [];
  let q = 4;
  for (const c of parts) {
    const raw = tdat.subarray(q, q + c.packed);
    pieces.push(c.packed === c.size ? raw : zlib.inflateSync(raw));
    q += c.packed;
  }
  const data = Buffer.concat(pieces);
  let best = null;
  for (let o = 0; o + 16 <= data.length; ) {
    const w = data.readUInt32LE(o + 4), h = data.readUInt32LE(o + 8), len = data.readUInt32LE(o + 12);
    if (!best || w > best.w) best = { w, h, o: o + 16 };
    o += 16 + len;
  }
  return { width: best.w, height: best.h, rgba: decodeBc7(data.subarray(best.o), best.w, best.h) };
}

// ---- BC7 ----------------------------------------------------------------------------------------
// [subsets, partitionBits, rotationBits, indexSelectionBit, colorBits, alphaBits, endpointPBits, sharedPBits, indexBits, index2Bits]
const MODES = [
  [3, 4, 0, 0, 4, 0, 1, 0, 3, 0],
  [2, 6, 0, 0, 6, 0, 0, 1, 3, 0],
  [3, 6, 0, 0, 5, 0, 0, 0, 2, 0],
  [2, 6, 0, 0, 7, 0, 1, 0, 2, 0],
  [1, 0, 2, 1, 5, 6, 0, 0, 2, 3],
  [1, 0, 2, 0, 7, 8, 0, 0, 2, 2],
  [1, 0, 0, 0, 7, 7, 1, 0, 4, 0],
  [2, 6, 0, 0, 5, 5, 1, 0, 2, 0],
];
const WEIGHTS = {
  2: [0, 21, 43, 64],
  3: [0, 9, 18, 27, 37, 46, 55, 64],
  4: [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64],
};
const P2 = [
  0xcccc, 0x8888, 0xeeee, 0xecc8, 0xc880, 0xfeec, 0xfec8, 0xec80, 0xc800, 0xffec, 0xfe80, 0xe800, 0xffe8, 0xff00, 0xfff0, 0xf000,
  0xf710, 0x008e, 0x7100, 0x08ce, 0x008c, 0x7310, 0x3100, 0x8cce, 0x088c, 0x3110, 0x6666, 0x366c, 0x17e8, 0x0ff0, 0x718e, 0x399c,
  0xaaaa, 0xf0f0, 0x5a5a, 0x33cc, 0x3c3c, 0x55aa, 0x9696, 0xa55a, 0x73ce, 0x13c8, 0x324c, 0x3bdc, 0x6996, 0xc33c, 0x9966, 0x0660,
  0x0272, 0x04e4, 0x4e40, 0x2720, 0xc936, 0x936c, 0x39c6, 0x639c, 0x9336, 0x9cc6, 0x817e, 0xe718, 0xccf0, 0x0fcc, 0x7744, 0xee22,
];
const P3 = [
  '0011001102212222', '0001001122112221', '0000200122112211', '0222002200110111', '0000000011221122', '0011001100220022',
  '0022002211111111', '0011001122112211', '0000000011112222', '0000111111112222', '0000111122222222', '0012001200120012',
  '0112011201120112', '0122012201220122', '0011011211221222', '0011200122002220', '0001001101121122', '0111001120012200',
  '0000112211221122', '0022002200221111', '0111011102220222', '0001000122212221', '0000001101220122', '0000110022102210',
  '0122012200110000', '0012001211222222', '0110122112210110', '0000011012211221', '0022110211020022', '0110011020022222',
  '0011012201220011', '0000200022112221', '0000000211221222', '0222002200120011', '0011001200220222', '0120012001200120',
  '0000111122220000', '0120120120120120', '0120201212010120', '0011220011220011', '0011112222000011', '0101010122222222',
  '0000000021212121', '0022112200221122', '0022001100220011', '0220122102201221', '0101222222220101', '0000212121212121',
  '0101010101012222', '0222011102220111', '0002111200021112', '0000211221122112', '0222011101110222', '0002111211120002',
  '0110011001102222', '0000000021122112', '0110011022222222', '0022001100110022', '0022112211220022', '0000000000002112',
  '0002000100020001', '0222122202221222', '0101222222222222', '0111201122012220',
].map((s) => [...s].map(Number));
const A2 = [
  15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 2, 8, 2, 2, 8, 8, 15, 2, 8, 2, 2, 8, 8, 2, 2,
  15, 15, 6, 8, 2, 8, 15, 15, 2, 8, 2, 2, 2, 15, 15, 6, 6, 2, 6, 8, 15, 15, 2, 2, 15, 15, 15, 15, 15, 2, 2, 15,
];
const A3a = [
  3, 3, 15, 15, 8, 3, 15, 15, 8, 8, 6, 6, 6, 5, 3, 3, 3, 3, 8, 15, 3, 3, 6, 10, 5, 8, 8, 6, 8, 5, 15, 15,
  8, 15, 3, 5, 6, 10, 8, 15, 15, 3, 15, 5, 15, 15, 15, 15, 3, 15, 5, 5, 5, 8, 5, 10, 5, 10, 8, 13, 15, 12, 3, 3,
];
const A3b = [
  15, 8, 8, 3, 15, 15, 3, 8, 15, 15, 15, 15, 15, 15, 15, 8, 15, 8, 15, 3, 15, 8, 15, 8, 3, 15, 6, 10, 15, 15, 10, 8,
  15, 3, 15, 10, 10, 8, 9, 10, 6, 15, 8, 15, 3, 6, 6, 8, 15, 3, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 3, 15, 15, 8,
];

function subsetOf(ns, part, px) {
  if (ns === 1) return 0;
  if (ns === 2) return (P2[part] >> px) & 1;
  return P3[part][px];
}
function isAnchor(ns, part, px) {
  if (px === 0) return true;
  if (ns === 2) return px === A2[part];
  if (ns === 3) return px === A3a[part] || px === A3b[part];
  return false;
}
const expand = (v, bits) => (v << (8 - bits)) | (v >> (2 * bits - 8));

function decodeBlock(b, o, out, stride, x0, y0) {
  let bit = 0;
  const read = (n) => {
    let v = 0;
    for (let i = 0; i < n; i++, bit++) v |= ((b[o + (bit >> 3)] >> (bit & 7)) & 1) << i;
    return v;
  };
  let mode = 0;
  while (mode < 8 && !read(1)) mode++;
  const put = (px, r, g, bl, a) => {
    const i = ((y0 + (px >> 2)) * stride + x0 + (px & 3)) * 4;
    out[i] = r; out[i + 1] = g; out[i + 2] = bl; out[i + 3] = a;
  };
  if (mode === 8) { for (let px = 0; px < 16; px++) put(px, 0, 0, 0, 0); return; }
  const [ns, pb, rb, isb, cb, ab, epb, spb, ib, ib2] = MODES[mode];
  const part = read(pb), rot = read(rb), sel = read(isb);
  const ep = Array.from({ length: ns * 2 }, () => [0, 0, 0, 255]);
  for (let c = 0; c < 3; c++) for (const e of ep) e[c] = read(cb);
  if (ab) for (const e of ep) e[3] = read(ab);
  let cbits = cb, abits = ab;
  if (epb || spb) {
    const pbits = epb ? ep.map(() => read(1)) : Array.from({ length: ns }, () => read(1));
    ep.forEach((e, i) => {
      const p = epb ? pbits[i] : pbits[i >> 1];
      for (let c = 0; c < 3; c++) e[c] = (e[c] << 1) | p;
      if (ab) e[3] = (e[3] << 1) | p;
    });
    cbits++;
    if (ab) abits++;
  }
  for (const e of ep) {
    for (let c = 0; c < 3; c++) e[c] = expand(e[c], cbits);
    e[3] = ab ? expand(e[3], abits) : 255;
  }
  const idx1 = [], idx2 = [];
  for (let px = 0; px < 16; px++) idx1.push(read(isAnchor(ns, part, px) ? ib - 1 : ib));
  if (ib2) for (let px = 0; px < 16; px++) idx2.push(read(px === 0 ? ib2 - 1 : ib2));
  for (let px = 0; px < 16; px++) {
    const s = subsetOf(ns, part, px);
    const e0 = ep[s * 2], e1 = ep[s * 2 + 1];
    let cw, aw;
    if (!ib2) { cw = WEIGHTS[ib][idx1[px]]; aw = cw; }
    else if (sel) { cw = WEIGHTS[ib2][idx2[px]]; aw = WEIGHTS[ib][idx1[px]]; }
    else { cw = WEIGHTS[ib][idx1[px]]; aw = WEIGHTS[ib2][idx2[px]]; }
    const lerp = (a, c, w) => ((64 - w) * a + w * c + 32) >> 6;
    const col = [lerp(e0[0], e1[0], cw), lerp(e0[1], e1[1], cw), lerp(e0[2], e1[2], cw), lerp(e0[3], e1[3], aw)];
    if (rot) [col[3], col[rot - 1]] = [col[rot - 1], col[3]];
    put(px, col[0], col[1], col[2], col[3]);
  }
}

export function decodeBc7(data, width, height) {
  const bw = Math.ceil(width / 4), bh = Math.ceil(height / 4);
  const stride = bw * 4;
  const full = new Uint8Array(stride * bh * 4 * 4);
  for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) decodeBlock(data, (by * bw + bx) * 16, full, stride, bx * 4, by * 4);
  if (stride === width && bh * 4 === height) return Buffer.from(full.buffer);
  const out = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) full.subarray(y * stride * 4, (y * stride + width) * 4).forEach((v, i) => (out[y * width * 4 + i] = v));
  return out;
}

/** Self-check of the partition and anchor tables: every anchor must sit in its own subset. */
export function checkTables() {
  for (let p = 0; p < 64; p++) {
    if (!((P2[p] >> A2[p]) & 1)) return `P2 ${p}`;
    if (P3[p][A3a[p]] !== 1 || P3[p][A3b[p]] !== 2) return `P3 ${p}`;
  }
  return null;
}
