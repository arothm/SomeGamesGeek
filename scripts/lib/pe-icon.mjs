// Reads the largest icon from a Windows .exe's resources (RT_GROUP_ICON -> RT_ICON).
// Returns { width, png } when the icon is stored as PNG (the usual case for 256px icons),
// or { width, ico } with a one-image .ico file otherwise (sharp cannot read .ico).
import fs from 'node:fs';

export function readExeIcon(file) {
  const buf = fs.readFileSync(file);
  const pe = buf.readUInt32LE(0x3c);
  if (buf.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error(`${file} is not a PE file`);
  const sections = buf.readUInt16LE(pe + 6);
  const optSize = buf.readUInt16LE(pe + 20);
  const opt = pe + 24;
  const magic = buf.readUInt16LE(opt);
  const dirs = opt + (magic === 0x20b ? 112 : 96);
  const rsrcRva = buf.readUInt32LE(dirs + 2 * 8);
  const secTable = opt + optSize;
  let rsrc = null;
  const sects = [];
  for (let i = 0; i < sections; i++) {
    const s = secTable + i * 40;
    const sec = { va: buf.readUInt32LE(s + 12), size: buf.readUInt32LE(s + 8) || buf.readUInt32LE(s + 16), raw: buf.readUInt32LE(s + 20) };
    sects.push(sec);
    if (rsrcRva >= sec.va && rsrcRva < sec.va + sec.size) rsrc = sec;
  }
  if (!rsrc) throw new Error('No resources');
  const base = rsrc.raw + (rsrcRva - rsrc.va);
  const rvaToOff = (rva) => {
    const s = sects.find((x) => rva >= x.va && rva < x.va + x.size);
    return s.raw + (rva - s.va);
  };
  /** Entries of a resource directory: [{ id, name?, off, dir }]. */
  const entries = (off) => {
    const n = buf.readUInt16LE(off + 12) + buf.readUInt16LE(off + 14);
    const out = [];
    for (let i = 0; i < n; i++) {
      const e = off + 16 + i * 8;
      const nameField = buf.readUInt32LE(e);
      const target = buf.readUInt32LE(e + 4);
      out.push({ id: nameField & 0x80000000 ? null : nameField, off: base + (target & 0x7fffffff), dir: !!(target & 0x80000000) });
    }
    return out;
  };
  /** First data entry below a directory entry (skips name and language levels). */
  const leaf = (entry) => {
    let e = entry;
    while (e.dir) e = entries(e.off)[0];
    return buf.subarray(rvaToOff(buf.readUInt32LE(e.off)), rvaToOff(buf.readUInt32LE(e.off)) + buf.readUInt32LE(e.off + 4));
  };
  const types = entries(base);
  const group = types.find((t) => t.id === 14);
  const icons = types.find((t) => t.id === 3);
  if (!group || !icons) throw new Error('No icon resources');
  const grp = leaf(entries(group.off)[0]);
  const count = grp.readUInt16LE(4);
  let best = null;
  for (let i = 0; i < count; i++) {
    const e = 6 + i * 14;
    const width = grp[e] || 256;
    const bits = grp.readUInt16LE(e + 6);
    const id = grp.readUInt16LE(e + 12);
    if (!best || width > best.width || (width === best.width && bits > best.bits)) best = { width, bits, id, entry: grp.subarray(e, e + 12) };
  }
  const iconEntry = entries(icons.off).find((x) => x.id === best.id);
  const data = leaf(iconEntry);
  if (data.readUInt32BE(0) === 0x89504e47) return { width: best.width, png: data };
  const head = Buffer.alloc(6 + 16);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(1, 4);
  best.entry.copy(head, 6, 0, 8);
  head.writeUInt32LE(data.length, 14);
  head.writeUInt32LE(22, 18);
  return { width: best.width, ico: Buffer.concat([head, data]) };
}
