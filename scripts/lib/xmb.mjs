// Parser for AoE3 binary XML (".xmb", "X1"/"XR" format, version 8).
// Produces nodes: { name, attrs: {..}, text, children: [...] }.

export function parseXmb(buf) {
  let p = 0;
  const u32 = () => { const v = buf.readUInt32LE(p); p += 4; return v; };
  const str = () => { const n = u32(); const s = buf.toString('utf16le', p, p + n * 2); p += n * 2; return s; };
  const magic = (m) => { if (buf.toString('ascii', p, p + 2) !== m) throw new Error(`XMB: expected ${m} at ${p}`); p += 2; };

  magic('X1'); u32();
  magic('XR');
  u32(); // id
  const version = u32();
  const elements = Array.from({ length: u32() }, str);
  const attributes = Array.from({ length: u32() }, str);

  const node = () => {
    magic('XN'); u32();
    const text = str();
    const name = elements[u32()];
    if (version >= 8) u32(); // line number
    const attrs = {};
    for (let i = u32(); i > 0; i--) { const k = attributes[u32()]; attrs[k] = str(); }
    const children = [];
    for (let i = u32(); i > 0; i--) children.push(node());
    return { name, attrs, text, children };
  };
  return node();
}

export const child = (n, name) => n.children.find((c) => c.name.toLowerCase() === name.toLowerCase());
export const childText = (n, name) => child(n, name)?.text;
export const childrenNamed = (n, name) => n.children.filter((c) => c.name.toLowerCase() === name.toLowerCase());
