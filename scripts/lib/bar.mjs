// Reader for Age of Empires III: Definitive Edition ".bar" archives (ESPN format, version 6),
// including the "alz4" (LZ4 block) and "l33t"/"l66t" (zlib) compression wrappers.
import fs from 'node:fs';
import zlib from 'node:zlib';

export class BarArchive {
  constructor(file) {
    this.file = file;
    this.fd = fs.openSync(file, 'r');
    const head = this.read(0, 0x130);
    if (head.toString('ascii', 0, 4) !== 'ESPN') throw new Error(`${file}: not a BAR archive`);
    this.version = head.readUInt32LE(4);
    const count = head.readUInt32LE(0x118);
    const tableOffset = Number(head.readBigUInt64LE(0x120));
    const size = fs.fstatSync(this.fd).size;
    const t = this.read(tableOffset, size - tableOffset);
    let p = 0;
    const rootLen = t.readUInt32LE(p); p += 4;
    this.root = t.toString('utf16le', p, p + rootLen * 2); p += rootLen * 2;
    const n = t.readUInt32LE(p); p += 4;
    if (n !== count) throw new Error(`${file}: entry count mismatch (${n} vs ${count})`);
    this.entries = [];
    for (let i = 0; i < n; i++) {
      const offset = Number(t.readBigUInt64LE(p)); p += 8;
      const fullSize = t.readUInt32LE(p); p += 4;
      const storedSize = t.readUInt32LE(p); p += 4;
      p += 4; // allocated size (with padding)
      const nameLen = t.readUInt32LE(p); p += 4;
      const name = t.toString('utf16le', p, p + nameLen * 2); p += nameLen * 2;
      const compressed = t.readUInt32LE(p); p += 4;
      this.entries.push({ name: (this.root + name).replace(/\\/g, '/').toLowerCase(), offset, fullSize, storedSize, compressed });
    }
    this.byName = new Map(this.entries.map((e) => [e.name, e]));
  }

  read(pos, len) {
    const b = Buffer.alloc(len);
    fs.readSync(this.fd, b, 0, len, pos);
    return b;
  }

  /** Returns the decompressed bytes of an entry. */
  get(entryOrName) {
    const e = typeof entryOrName === 'string' ? this.byName.get(entryOrName.toLowerCase()) : entryOrName;
    if (!e) return undefined;
    return unwrap(this.read(e.offset, e.storedSize));
  }

  close() { fs.closeSync(this.fd); }
}

/** Strip compression wrappers (possibly nested). */
export function unwrap(buf) {
  for (let guard = 0; guard < 4; guard++) {
    const magic = buf.toString('ascii', 0, 4);
    if (magic === 'alz4') {
      const outSize = buf.readUInt32LE(4);
      const inSize = buf.readUInt32LE(8);
      buf = lz4Block(buf.subarray(16, 16 + inSize), outSize);
    } else if (magic === 'l33t') {
      buf = zlib.inflateSync(buf.subarray(8));
    } else if (magic === 'l66t') {
      buf = zlib.inflateSync(buf.subarray(12));
    } else return buf;
  }
  return buf;
}

/** Plain LZ4 block decoder. */
export function lz4Block(src, outSize) {
  const out = Buffer.alloc(outSize);
  let s = 0, d = 0;
  while (s < src.length) {
    const token = src[s++];
    let lit = token >> 4;
    if (lit === 15) { let b; do { b = src[s++]; lit += b; } while (b === 255); }
    src.copy(out, d, s, s + lit); s += lit; d += lit;
    if (s >= src.length) break;
    const off = src[s] | (src[s + 1] << 8); s += 2;
    let len = token & 15;
    if (len === 15) { let b; do { b = src[s++]; len += b; } while (b === 255); }
    len += 4;
    let m = d - off;
    for (let i = 0; i < len; i++) out[d++] = out[m++];
  }
  return d === outSize ? out : out.subarray(0, d);
}
