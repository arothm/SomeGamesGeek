// Minimal wikitext helpers: template parsing, section splitting and plain-text cleanup.

const AGES = { 1: 'Exploration', 2: 'Commerce', 3: 'Fortress', 4: 'Industrial', 5: 'Imperial' };
export const AGE_NAMES = AGES;

/** Split a string on a separator, but only at nesting depth 0 of {{ }} and [[ ]]. */
export function splitTop(s, sep = '|') {
  const parts = [];
  let depthT = 0, depthL = 0, cur = '';
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (two === '{{') { depthT++; cur += two; i++; continue; }
    if (two === '}}') { depthT--; cur += two; i++; continue; }
    if (two === '[[') { depthL++; cur += two; i++; continue; }
    if (two === ']]') { depthL--; cur += two; i++; continue; }
    if (s[i] === sep && depthT === 0 && depthL === 0) { parts.push(cur); cur = ''; continue; }
    cur += s[i];
  }
  parts.push(cur);
  return parts;
}

/** Find top-level templates in text. Returns [{name, raw, params:{}, positional:[] , start, end}] */
export function findTemplates(text) {
  const out = [];
  let i = 0;
  while ((i = text.indexOf('{{', i)) !== -1) {
    let depth = 0, j = i;
    for (; j < text.length; j++) {
      if (text.startsWith('{{', j)) { depth++; j++; }
      else if (text.startsWith('}}', j)) { depth--; j++; if (depth === 0) break; }
    }
    const raw = text.slice(i, j + 1);
    out.push({ ...parseTemplate(raw), raw, start: i, end: j + 1 });
    i = j + 1;
  }
  return out;
}

export function parseTemplate(raw) {
  const inner = raw.slice(2, -2);
  const parts = splitTop(inner);
  const name = parts[0].trim();
  const params = {}, positional = [];
  for (const p of parts.slice(1)) {
    const eq = p.indexOf('=');
    // a named parameter has "=" before any nested template/link
    const firstNest = Math.min(...['{{', '[['].map((t) => (p.indexOf(t) === -1 ? Infinity : p.indexOf(t))));
    if (eq !== -1 && eq < firstNest) params[p.slice(0, eq).trim()] = p.slice(eq + 1).trim();
    else positional.push(p.trim());
  }
  return { name, params, positional };
}

export function findInfobox(text, prefix = 'Infobox') {
  return findTemplates(text).find((t) => t.name.toLowerCase().startsWith(prefix.toLowerCase()));
}

/** Split wikitext into sections: [{level, title, body}] (title '' for lead). */
export function sections(text) {
  const re = /^(={2,5})\s*(.+?)\s*\1\s*$/gm;
  const out = [];
  let last = { level: 1, title: '', start: 0 };
  let m;
  while ((m = re.exec(text))) {
    out.push({ level: last.level, title: last.title, body: text.slice(last.start, m.index) });
    last = { level: m[1].length, title: clean(m[2]).trim(), start: m.index + m[0].length };
  }
  out.push({ level: last.level, title: last.title, body: text.slice(last.start) });
  return out;
}

/** First File: name inside a <gallery> or [[File:...]] value. */
export function firstImage(value = '') {
  const g = value.match(/<gallery[^>]*>\s*([^\n|]+?\.(?:png|jpg|jpeg|gif|webp))/i);
  if (g) return g[1].trim().replace(/^(File|Image):/i, '');
  const f = value.match(/\[\[(?:File|Image):([^|\]]+)/i);
  if (f) return f[1].trim();
  const bare = value.match(/^([^|\n]+?\.(?:png|jpg|jpeg|gif|webp))\s*$/im);
  return bare ? bare[1].trim() : null;
}

/** All link targets in a value, e.g. "[[Foo (Age of Empires III)|Foo]]" -> ["Foo (Age of Empires III)"] */
export function linkTargets(value = '') {
  return [...value.matchAll(/\[\[(?!File:|Image:|Category:)([^|\]#]+)/gi)].map((m) => m[1].trim());
}

function renderTemplate(name, positional, params) {
  const n = name.toLowerCase().trim();
  const p0 = positional[0] ?? '';
  switch (n) {
    case '3icons':
    case 'aoe3civ':
      return n === 'aoe3civ' ? '' : p0;
    case 'tt':
    case 'tooltip':
    case 'color':
      return n === 'color' ? positional[1] ?? '' : p0;
    case 'w':
    case 'wikipedia':
      return positional[1] ?? p0;
    case 'resources': {
      return Object.entries(params)
        .map(([k, v]) => `${v} ${k === 'xp' ? 'XP' : k}`)
        .join(', ');
    }
    case 'aoe3age': {
      const a = AGES[parseInt(p0, 10)];
      return a ? `${a} Age` : '';
    }
    case 'nowrap':
    case 'small':
    case 'aoe3 ability':
    case 'aoe3icon':
    case 'sic':
      return p0;
    default:
      return '';
  }
}

/**
 * Convert wikitext to readable plain text (keeps "*" bullets and line breaks).
 * `render(name, positional, params)` can handle a wiki's own templates: return a string, or
 * undefined to fall back to the built-in ones (unknown templates render as nothing).
 */
export function clean(text = '', render) {
  let s = String(text);
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<ref[^>]*\/>/gi, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
  s = s.replace(/<gallery[^>]*>[\s\S]*?<\/gallery>/gi, '');
  // Expand templates from the innermost outwards.
  for (let guard = 0; guard < 20 && s.includes('{{'); guard++) {
    const before = s;
    s = s.replace(/\{\{([^{}]*)\}\}/g, (_, inner) => {
      const parts = splitTop(inner);
      const pos = [], params = {};
      for (const p of parts.slice(1)) {
        const eq = p.indexOf('=');
        if (eq !== -1 && !p.slice(0, eq).includes('[')) params[p.slice(0, eq).trim()] = p.slice(eq + 1).trim();
        else pos.push(p.trim());
      }
      const custom = render?.(parts[0].trim().toLowerCase(), pos, params);
      return custom ?? renderTemplate(parts[0], pos, params);
    });
    if (s === before) break;
  }
  s = s.replace(/\{\|[\s\S]*?\|\}/g, ''); // wiki tables
  s = s.replace(/\[\[(?:File|Image|Category):(?:[^[\]]|\[\[[^\]]*\]\])*\]\]/gi, '');
  s = s.replace(/\[\[[a-z-]{2,5}:[^\]]*\]\]/gi, ''); // interwiki
  s = s.replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, '$2');
  s = s.replace(/\[\[([^\]]+)\]\]/g, '$1');
  s = s.replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, '$1');
  s = s.replace(/'''''|'''|''/g, '');
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<\/?[a-z][^>]*>/gi, '');
  s = s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
  s = s.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n');
  return s.trim();
}

/** Bulleted lines ("* foo") from a section body, cleaned. */
export function bullets(body = '') {
  return body
    .split('\n')
    .filter((l) => /^\*+/.test(l.trim()))
    .map((l) => clean(l.trim().replace(/^\*+\s*/, '')))
    .filter(Boolean);
}

/** Paragraph text from a section body (no bullets, no sub-templates). */
export function paragraphs(body = '') {
  return clean(body)
    .split(/\n\s*\n|\n(?=[^*])/)
    .map((p) => p.trim())
    .filter((p) => p && !p.startsWith('*') && p.length > 30);
}

export function num(v) {
  if (v == null) return undefined;
  const m = clean(String(v)).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  return m ? parseFloat(m[0]) : undefined;
}
