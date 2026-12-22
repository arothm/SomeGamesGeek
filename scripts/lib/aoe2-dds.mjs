// Decodes the .DDS icons Age of Empires II: DE ships: plain 32-bit pixels, or DXT1/DXT5/BC7 blocks.
import { decodeBc7 } from './rrtex.mjs';

const from565 = (v) => [((v >> 11) & 31) * 255 / 31, ((v >> 5) & 63) * 255 / 63, (v & 31) * 255 / 31];
const mix = (a, b, t) => a.map((x, i) => x * (1 - t) + b[i] * t);

function decodeDxt(data, width, height, alpha) {
  const out = Buffer.alloc(width * height * 4);
  const size = alpha ? 16 : 8;
  let o = 0;
  for (let by = 0; by < height; by += 4) {
    for (let bx = 0; bx < width; bx += 4, o += size) {
      const alphas = Array(16).fill(255);
      let c = o;
      if (alpha) {
        c += 8;
        const a0 = data[o], a1 = data[o + 1];
        const steps = a0 > a1 ? 7 : 5;
        const table = [a0, a1];
        for (let i = 1; i < steps; i++) table.push(((steps - i) * a0 + i * a1) / steps);
        if (steps === 5) table.push(0, 255);
        let bits = 0n;
        for (let i = 0; i < 6; i++) bits |= BigInt(data[o + 2 + i]) << BigInt(8 * i);
        for (let i = 0; i < 16; i++) alphas[i] = table[Number((bits >> BigInt(3 * i)) & 7n)];
      }
      const c0 = data.readUInt16LE(c), c1 = data.readUInt16LE(c + 2);
      const a = from565(c0), b = from565(c1);
      const four = alpha || c0 > c1;
      const colors = [a, b, mix(a, b, four ? 1 / 3 : 1 / 2), four ? mix(a, b, 2 / 3) : null];
      const bits = data.readUInt32LE(c + 4);
      for (let i = 0; i < 16; i++) {
        const x = bx + (i & 3), y = by + (i >> 2);
        if (x >= width || y >= height) continue;
        const p = colors[(bits >>> (2 * i)) & 3];
        const q = (y * width + x) * 4;
        if (!p) continue;
        for (let k = 0; k < 3; k++) out[q + k] = Math.round(p[k]);
        out[q + 3] = Math.round(alphas[i]);
      }
    }
  }
  return out;
}

export function decodeDds(b) {
  if (b.toString('latin1', 0, 4) !== 'DDS ') throw new Error('Not a DDS file');
  const height = b.readUInt32LE(12), width = b.readUInt32LE(16);
  const flags = b.readUInt32LE(80), fourCC = b.toString('latin1', 84, 88);
  if (flags & 4) {
    if (fourCC === 'DXT1') return { width, height, rgba: decodeDxt(b.subarray(128), width, height, false) };
    if (fourCC === 'DXT5') return { width, height, rgba: decodeDxt(b.subarray(128), width, height, true) };
    if (fourCC === 'DX10' && [97, 98, 99].includes(b.readUInt32LE(128))) return { width, height, rgba: decodeBc7(b.subarray(148), width, height) };
    throw new Error(`Unknown DDS format ${fourCC}`);
  }
  if (b.readUInt32LE(88) !== 32) throw new Error('Only 32-bit DDS pixels are supported');
  const shift = [92, 96, 100, 104].map((p) => { const m = b.readUInt32LE(p); return m ? 31 - Math.clz32(m & -m) : -1; });
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const v = b.readUInt32LE(128 + i * 4);
    for (let k = 0; k < 4; k++) rgba[i * 4 + k] = shift[k] < 0 ? 255 : (v >>> shift[k]) & 255;
  }
  return { width, height, rgba };
}
