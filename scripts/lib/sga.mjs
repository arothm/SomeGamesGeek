// Reader for Relic Essence SGA archives (Age of Empires IV, versions 10 and 11).
//
// Layout:
//   0x00  "_ARCHIVE", u16 version, u16 product, 64 × UTF-16 nice name
//   0x8C  u64 header (TOC) offset, u32 header length, u64 data offset, u64 data length, u32 1, 256-byte signature
//   header: u32 pairs (offset, count) for TOCs, folders, files, then the string table (offset, length),
//           a file-hash table (offset, length) and the block size
//   TOC     (148 B): 64 B alias, 64 B name, u32 folderStart, folderEnd, fileStart, fileEnd, rootFolder
//   folder  (20 B):  u32 nameOffset, subFolderStart, subFolderEnd, fileStart, fileEnd
//   file    (30 B):  u32 nameOffset, u32 hashOffset, u64 dataOffset (from the data offset), u32 compressedSize,
//                    u32 size, u8 verification, u8 storage (0 stored, 1/2 zlib), u32 crc
import fs from 'node:fs';
import zlib from 'node:zlib';

export function openSga(path) {
  const fd = fs.openSync(path, 'r');
  const read = (pos, len) => {
    const b = Buffer.alloc(len);
    fs.readSync(fd, b, 0, len, pos);
    return b;
  };
  const head = read(0, 0xac);
  if (head.toString('latin1', 0, 8) !== '_ARCHIVE') throw new Error(`${path}: not an SGA archive`);
  const version = head.readUInt16LE(8);
  if (version < 10) throw new Error(`${path}: SGA version ${version} is not supported`);
  const tocOffset = Number(head.readBigUInt64LE(0x8c));
  const tocLength = head.readUInt32LE(0x94);
  const dataOffset = Number(head.readBigUInt64LE(0x98));
  const h = read(tocOffset, tocLength);
  const u32 = (o) => h.readUInt32LE(o);
  const [, , folderOff, folderCount, fileOff, fileCount, strOff] = Array.from({ length: 8 }, (_, i) => u32(i * 4));
  const str = (o) => {
    const start = strOff + o;
    const end = h.indexOf(0, start);
    return h.toString('utf8', start, end);
  };
  const folders = Array.from({ length: folderCount }, (_, i) => {
    const o = folderOff + i * 20;
    return { name: str(u32(o)), subStart: u32(o + 4), subEnd: u32(o + 8), fileStart: u32(o + 12), fileEnd: u32(o + 16) };
  });
  const files = Array.from({ length: fileCount }, (_, i) => {
    const o = fileOff + i * 30;
    return {
      name: str(u32(o)),
      offset: dataOffset + Number(h.readBigUInt64LE(o + 8)),
      compressed: u32(o + 16),
      size: u32(o + 20),
      storage: h[o + 25],
      path: '',
    };
  });
  // Folder names are full paths already ("ui\\icons\\races"); give each file its path.
  for (const f of folders) for (let i = f.fileStart; i < f.fileEnd; i++) files[i].path = (f.name ? f.name + '/' : '') + files[i].name;
  for (const f of files) f.path = f.path.replace(/\\/g, '/').toLowerCase();

  function readFile(f) {
    const raw = read(f.offset, f.compressed);
    if (f.storage === 0 || f.compressed === f.size) return raw;
    try { return zlib.inflateSync(raw); } catch { return zlib.inflateRawSync(raw); }
  }
  return { version, files, folders, readFile, close: () => fs.closeSync(fd) };
}
