// Reader for Age of Empires IV attribute files (".rgd", Relic Chunky with DATA AEGD + DATA KEYS)
// and its ".ucs" string tables.
//
// AEGD (v3): u32 crc, then the root table. A table/list is u32 count, then count × 16-byte entries
//   (u64 key hash, u32 type, u32 offset); offsets point past the entry list. Types: 0 float,
//   1 int (locstring ids too), 2 bool, 3 string, 100 table, 101 list.
// KEYS (v1): u32 count, then (u64 hash, u32 length, name) per key.

function chunk(buf, id) {
  let pos = 24;
  while (pos + 20 <= buf.length) {
    const cid = buf.toString('latin1', pos + 4, pos + 8);
    const size = buf.readUInt32LE(pos + 12);
    const start = pos + 20 + buf.readUInt32LE(pos + 16);
    if (cid === id) return buf.subarray(start, start + size);
    pos = start + size;
  }
  return null;
}

/** Parse an rgd file into plain objects (tables) and arrays (lists). */
export function parseRgd(buf) {
  if (buf.toString('latin1', 0, 12) !== 'Relic Chunky') throw new Error('not a Relic Chunky file');
  const data = chunk(buf, 'AEGD');
  const keyData = chunk(buf, 'KEYS');
  if (!data || !keyData) throw new Error('missing AEGD/KEYS');
  const keys = new Map();
  for (let i = 0, p = 4, n = keyData.readUInt32LE(0); i < n; i++) {
    const len = keyData.readUInt32LE(p + 8);
    keys.set(keyData.readBigUInt64LE(p), keyData.toString('latin1', p + 12, p + 12 + len));
    p += 12 + len;
  }
  const table = (p, list) => {
    const count = data.readUInt32LE(p);
    const base = p + 4 + 16 * count;
    const out = list ? [] : {};
    for (let i = 0; i < count; i++) {
      const e = p + 4 + i * 16;
      const type = data.readUInt32LE(e + 8);
      const v = base + data.readUInt32LE(e + 12);
      let value;
      if (type === 0) value = data.readFloatLE(v);
      else if (type === 1) value = data.readInt32LE(v);
      else if (type === 2) value = !!data[v];
      else if (type === 3) value = data.toString('utf8', v, data.indexOf(0, v));
      else if (type === 100 || type === 101) value = table(v, type === 101);
      else continue;
      if (list) out.push(value);
      else out[keys.get(data.readBigUInt64LE(e)) ?? `#${data.readBigUInt64LE(e).toString(16)}`] = value;
    }
    return out;
  };
  return table(4, false);
}

/** Parse a UTF-16 ".ucs" string table into Map(id -> text). */
export function parseUcs(buf) {
  const text = buf.toString(buf[0] === 0xff && buf[1] === 0xfe ? 'utf16le' : 'utf8').replace(/^﻿/, '');
  const out = new Map();
  for (const line of text.split(/\r?\n/)) {
    const tab = line.indexOf('\t');
    if (tab > 0) out.set(Number(line.slice(0, tab)), line.slice(tab + 1));
  }
  return out;
}
