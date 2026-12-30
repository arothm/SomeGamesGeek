// Scrapes Age of Empires III: Definitive Edition data from the AoE fandom wiki
// into src/games/aoe3de/data/*.json, and writes an image manifest for download-images.mjs.
//
//   node scripts/scrape-aoe3.mjs
//
// All wiki pages are cached in scripts/.cache, so re-running is free.
import fs from 'node:fs';
import path from 'node:path';
import { getPages } from './lib/wiki.mjs';
import {
  findInfobox, findTemplates, sections, clean, bullets, paragraphs, firstImage, linkTargets, num, AGE_NAMES,
} from './lib/wikitext.mjs';

const OUT = path.resolve('src/games/aoe3de/data');
const MANIFEST = path.resolve('scripts/.cache/images-needed.json');
fs.mkdirSync(OUT, { recursive: true });

const CIVS = [
  // name, group
  ['British', 'European'], ['Dutch', 'European'], ['French', 'European'], ['Germans', 'European'],
  ['Ottomans', 'European'], ['Portuguese', 'European'], ['Russians', 'European'], ['Spanish', 'European'],
  ['Swedes', 'European'], ['Italians', 'European'], ['Maltese', 'European'], ['Danes', 'European'], ['Poles', 'European'],
  ['Aztecs', 'Native American'], ['Haudenosaunee', 'Native American'], ['Lakota', 'Native American'], ['Inca', 'Native American'],
  ['Chinese', 'Asian'], ['Indians', 'Asian'], ['Japanese', 'Asian'],
  ['Ethiopians', 'African'], ['Hausa', 'African'],
  ['United States', 'Federal American'], ['Mexicans', 'Federal American'],
];

export const slug = (s) =>
  s.replace(/\s*\(Age of Empires III\)\s*/i, '').normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// Civ notes in infobox Age lines, mapped to civ ids.
const CIV_ALIASES = {
  'knights of st. john': ['maltese'],
  'federal americans': ['united-states', 'mexicans'],
  'native americans': CIVS.filter(([, g]) => g === 'Native American').map(([n]) => slug(n)),
  europeans: CIVS.filter(([, g]) => g === 'European').map(([n]) => slug(n)),
};
const shortName = (title) => title.replace(/\s*\(Age of Empires III\)\s*/i, '').trim();

const images = new Map(); // file -> {file, dest, width}
function img(file, kind, width) {
  if (!file) return null;
  file = file.replace(/_/g, ' ').trim();
  const ext = (path.extname(file) || '.png').toLowerCase();
  const dest = `img/aoe3de/${kind}/${slug(path.basename(file, path.extname(file)))}${ext}`;
  if (!images.has(file)) images.set(file, { file, dest, width });
  return '/' + images.get(file).dest;
}

// ---------------------------------------------------------------------------
// 1. Civilization pages
console.log('Civilizations…');
const candidates = CIVS.flatMap(([n]) => [`${n} (Age of Empires III)`, n]);
const civPages = await getPages(candidates);
const civBase = new Map();
for (const [n] of CIVS) {
  const p = [civPages.get(`${n} (Age of Empires III)`), civPages.get(n)].find(
    (p) => p && /Infobox civilization/i.test(p.wikitext),
  );
  if (!p) throw new Error('No civ page for ' + n);
  civBase.set(n, p.title);
}
const subTitles = [...civBase.values()].flatMap((t) => [`${t}/Strategy`, `${t}/HCC`, `${t}/Tree`]);
const subPages = await getPages(subTitles);

const sectionMap = (wt) => {
  const m = new Map();
  for (const s of sections(wt)) if (!m.has(s.title.toLowerCase())) m.set(s.title.toLowerCase(), s.body);
  return m;
};
const pick = (m, ...keys) => {
  for (const k of keys) for (const [t, b] of m) if (t === k || t.startsWith(k)) return b;
  return '';
};

const civs = [];
const treeLinks = new Map(); // target page -> {kind, image, civs:Set}

for (const [name, group] of CIVS) {
  const title = civBase.get(name);
  const page = civPages.get(title) ?? civPages.get(`${name} (Age of Empires III)`) ?? civPages.get(name);
  const wt = page.wikitext;
  const box = findInfobox(wt, 'Infobox civilization');
  const sec = sectionMap(wt);
  const id = slug(name);

  // Strategy subpage: keep each section as cleaned text blocks
  const strat = subPages.get(`${title}/Strategy`);
  const strategy = strat
    ? sections(strat.wikitext)
        .filter((s) => s.title && clean(s.body).length > 40)
        .map((s) => ({ title: s.title, level: s.level, text: cleanBlock(s.body) }))
    : [];
  const stratIntro = strat ? paragraphs(sections(strat.wikitext)[0].body).join('\n\n') : '';

  civs.push({
    id,
    name,
    wikiTitle: title,
    group,
    flag: img(firstImage(box?.params.Image), 'flags', 256),
    homeCity: clean(box?.params.HomeCity ?? box?.params['Home City'] ?? ''),
    continent: clean(box?.params.Continent ?? ''),
    features: clean(box?.params.Features ?? ''),
    architecture: clean(box?.params.Arch ?? ''),
    personality: clean(box?.params.Personality ?? ''),
    revolutions: clean(box?.params.Revolution ?? '').split('\n').map((s) => s.trim()).filter(Boolean),
    bonuses: bullets(pick(sec, 'civilization bonuses', 'civilization bonus', 'bonuses')),
    uniqueUnitsText: bullets(pick(sec, 'unique units')),
    uniqueBuildingsText: bullets(pick(sec, 'unique buildings', 'unique building')),
    overview: paragraphs(pick(sec, 'overview')).join('\n\n'),
    strategyIntro: stratIntro,
    strategy,
    units: [],
    buildings: [],
  });

  // Tech tree subpage -> buildings, units, technologies
  const tree = subPages.get(`${title}/Tree`);
  if (tree) parseTree(tree.wikitext, civs.at(-1));
}

function cleanBlock(body) {
  // Keep bullets, drop tables; normalise to "\n"-separated lines.
  return clean(body)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n');
}

function parseTree(wt, civ) {
  civ.tree = [];
  let category = '';
  for (const s of sections(wt)) {
    if (s.level === 2) category = s.title;
    const tables = s.body.match(/\{\|[\s\S]*?\n\|\}/g) ?? [];
    for (const table of tables) {
      const cells = [...table.matchAll(
        /\[\[(?:File|Image):([^|\]]+)\|(\d+)px[^\]]*\]\]\s*<br\s*\/?>\s*\[\[([^|\]]+)(?:\|([^\]]+))?\]\]/gi,
      )].map((m) => ({ file: m[1].trim(), size: +m[2], target: m[3].trim(), label: clean(m[4] ?? m[3]) }));
      if (!cells.length) continue;
      const [head, ...rest] = cells;
      const group = { category, building: head.target, label: head.label, items: [] };
      registerLink(head, civ, 'building');
      for (const c of rest) {
        if (/ Age$|^Age |Revolution/i.test(c.target)) continue;
        const kind = c.size >= 70 ? 'entity' : 'tech';
        group.items.push({ target: c.target, label: c.label, kind, icon: img(c.file, kind === 'tech' ? 'techs' : 'units', 128) });
        if (kind === 'entity') registerLink(c, civ, 'entity');
      }
      civ.tree.push({ ...group, icon: img(head.file, 'buildings', 128) });
    }
  }
}

function registerLink(cell, civ, kind) {
  const e = treeLinks.get(cell.target) ?? { kind, file: cell.file, civs: new Set() };
  e.civs.add(civ.id);
  treeLinks.set(cell.target, e);
}

// Units the tech-tree pages don't list (shipped or trained elsewhere) but matter for strategy.
const EXTRA_UNITS = {
  aztecs: ['Skull Knight'],
  ottomans: ['Sipahi (Age of Empires III)'],
  germans: ['Landwehr'],
  danes: ['Jaeger'],
};
for (const [civ, titles] of Object.entries(EXTRA_UNITS)) {
  const pages = await getPages(titles);
  for (const t of titles) {
    const pg = pages.get(t);
    if (!pg) { console.warn('  ! extra unit page missing:', t); continue; }
    const file = firstImage(findInfobox(pg.wikitext)?.params.Image);
    registerLink({ target: t, file }, civs.find((c) => c.id === civ), 'entity');
  }
}

// ---------------------------------------------------------------------------
// 2. Units & buildings referenced by the tech trees
console.log(`Units/buildings (${treeLinks.size} pages)…`);
const entityPages = await getPages([...treeLinks.keys()]);
const units = new Map();
const buildings = new Map();

for (const [target, info] of treeLinks) {
  const page = entityPages.get(target);
  if (!page) continue;
  const box = findInfobox(page.wikitext);
  if (!box) continue;
  const p = box.params;
  const id = slug(page.title);
  // Several tree links can redirect to the same page: merge their civ lists.
  const prev = units.get(id) ?? buildings.get(id);
  if (prev) {
    for (const c of info.civs) if (!prev.civs.includes(c)) prev.civs.push(c);
    continue;
  }
  const icon = img(firstImage(p.Image) ?? info.file, box.name.match(/building/i) ? 'buildings' : 'units', 128);
  const base = {
    id,
    name: clean(p.Name ?? '') || shortName(page.title),
    wikiTitle: page.title,
    icon,
    civs: [...info.civs],
    description: firstQuote(page.wikitext),
    age: defaultAge(p.Age),
    ageByCiv: agesByCiv(p.Age),
    cost: cost(p),
    trainedAt: clean(p.Building ?? p.TrainedAt ?? '').split('\n').map((s) => s.trim()).filter(Boolean),
    hp: num(p.HP),
    los: num(p.LOS),
  };
  if (/unit/i.test(box.name)) {
    units.set(id, {
      ...base,
      types: clean(p.Type ?? '').split('\n').map((s) => s.replace(/\*$/, '').trim()).filter(Boolean),
      pop: num(p.Pop),
      trainTime: num(p.Time),
      speed: num(p.Speed),
      resist: { hand: pct(p.HResist), ranged: pct(p.RResist), siege: pct(p.SResist) },
      attacks: attacks(p),
      overview: paragraphs(sectionMap(page.wikitext).get('overview') ?? '').slice(0, 2).join('\n\n'),
    });
  } else if (/building/i.test(box.name)) {
    buildings.set(id, { ...base, buildTime: num(p.Time), pop: num(p.Pop ?? p.Population) });
  }
}

// "Fortress Age<br/>Commerce Age <small>(Dutch)</small>": the first line is the default age,
// later lines with a civ (or civ group) note override it for those civs.

// The general age is the first line without a civ note; if every line has a note, the first one.
function defaultAge(raw) {
  if (!raw) return undefined;
  const lines = raw.split(/<br\s*\/?>|\n/i).map((l) => clean(l)).filter((l) => / Age\b/.test(l));
  const plain = lines.find((l) => !/\(.*\)\s*$/.test(l)) ?? lines[0];
  return plain?.replace(/\s*\(.*\)\s*$/, '').trim() || undefined;
}

function agesByCiv(raw) {
  if (!raw) return undefined;
  const out = {};
  for (const line of raw.split(/<br\s*\/?>|\n/i)) {
    // Clean first: links such as [[Danes (Age of Empires III)|Danes]] contain parentheses.
    const text = clean(line);
    const note = text.match(/\((.*)\)\s*$/)?.[1];
    const age = text.replace(/\(.*\)\s*$/, '').trim();
    if (!note || !/ Age$/.test(age)) continue;
    for (const part of note.split(/,| and /)) {
      const key = part.trim().toLowerCase();
      const ids = CIV_ALIASES[key] ?? CIVS.filter(([n]) => n.toLowerCase() === key).map(([n]) => slug(n));
      for (const id of ids) out[id] ??= age;
    }
  }
  return Object.keys(out).length ? out : undefined;
}

function firstQuote(wt) {
  const q = findTemplates(wt).find((t) => t.name.toLowerCase() === 'quote');
  return q ? clean(q.positional[0] ?? '') : '';
}
function cost(p) {
  const c = {};
  for (const r of ['Food', 'Wood', 'Coin', 'Influence', 'Export', 'Shipment']) {
    const v = num(p[r]);
    if (v) c[r.toLowerCase()] = v;
  }
  return c;
}
function pct(v) {
  const n = num(v);
  return n === undefined ? undefined : n;
}
/** A range is one number or "minimum-maximum" (2-16): the maximum is the unit's range. Old values sit in {{tt|now|before}}. */
function range(v) {
  if (v == null) return undefined;
  const now = String(v).replace(/\{\{tt\|([^|}]*)\|[^}]*\}\}/gi, '$1');
  const m = now.match(/^\s*[\d.]+\s*[-–]\s*([\d.]+)/);
  return m ? parseFloat(m[1]) : num(now);
}
function multipliers(v) {
  if (!v) return [];
  return clean(v)
    .split('\n')
    .map((l) => l.match(/([\d.]+)\s*x\s*vs\.?\s*(.+)/i))
    .filter(Boolean)
    .map((m) => ({ x: parseFloat(m[1]), vs: m[2].replace(/\(.*?\)/g, '').trim() }));
}
function attacks(p) {
  const a = {};
  const kinds = { hand: ['HHDamage', 'HMulti', 'HROF', 'HRange'], ranged: ['RRDamage', 'RMulti', 'RROF', 'RRange'], siege: ['SSDamage', 'SMulti', 'SROF', 'SRange'] };
  for (const [k, [dmg, mul, rof, rng]] of Object.entries(kinds)) {
    const d = num(p[dmg]);
    if (d === undefined) continue;
    a[k] = { damage: d, rof: num(p[rof]), range: range(p[rng]), multipliers: multipliers(p[mul]) };
  }
  // Numbered attacks: Name1/HDamage1|RDamage1|SDamage1/Multi1/Range1/ROF1 …
  for (let n = 1; n <= 6; n++) {
    const label = clean(p[`Name${n}`] ?? '').toLowerCase();
    const dKey = ['HDamage', 'RDamage', 'SDamage'].find((k) => p[`${k}${n}`] !== undefined);
    if (!dKey) continue;
    // Charged abilities, area/side effects and special-purpose attacks are not the unit's normal attack.
    if (/\(charged\)|trample|stampede|healing|burning|noise|sabotage|anti ship|broadside|stagger|volley|^building$/.test(label)) continue;
    // Hand damage is always a melee attack (e.g. Shaolin Master's roundhouse, the War Chief's sweep).
    const kind = dKey === 'HDamage' ? 'hand' : /^siege attack|^ranged siege/.test(label) ? 'siege' : 'ranged';
    if (a[kind]) continue;
    a[kind] = { damage: num(p[`${dKey}${n}`]), rof: num(p[`ROF${n}`]), range: range(p[`Range${n}`]), multipliers: multipliers(p[`Multi${n}`]) };
  }
  // some infoboxes use alternate names
  if (!a.ranged && num(p.RDamage)) a.ranged = { damage: num(p.RDamage), rof: num(p.RROF), range: range(p.RRange), multipliers: multipliers(p.RMulti) };
  if (!a.hand && num(p.HDamage)) a.hand = { damage: num(p.HDamage), rof: num(p.HROF), multipliers: multipliers(p.HMulti) };
  return a;
}

for (const c of civs) {
  c.units = [...units.values()].filter((u) => u.civs.includes(c.id)).map((u) => u.id);
  c.buildings = [...buildings.values()].filter((b) => b.civs.includes(c.id)).map((b) => b.id);
  for (const g of c.tree ?? []) {
    g.id = units.has(slug(g.building)) || buildings.has(slug(g.building)) ? slug(g.building) : undefined;
    for (const it of g.items) {
      const s = slug(it.target);
      if (units.has(s) || buildings.has(s)) it.id = s;
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Home City cards
console.log('Home City cards…');
const cards = {};
for (const civ of civs) {
  const page = subPages.get(`${civ.wikiTitle}/HCC`);
  cards[civ.id] = page ? parseHCC(page.wikitext, civ.id) : [];
}

function parseHCC(wt, civId) {
  const out = [];
  const seen = new Map();
  // Split on Tabber tabs if present
  const tabRe = /\|\s*title(\d+)\s*=\s*([^\n|]+)/g;
  const tabs = [...wt.matchAll(tabRe)].map((m) => ({ title: clean(m[2]), idx: m.index }));
  const chunks = tabs.length
    ? tabs.map((t, i) => ({ title: t.title, body: wt.slice(t.idx, tabs[i + 1]?.idx ?? wt.length) }))
    : [{ title: '', body: wt }];
  for (const { title, body } of chunks) {
    for (const row of body.split(/<tr\b/i).slice(1)) {
      const cells = row.split(/<td\b[^>]*>/i).slice(1);
      if (cells.length < 3) continue;
      const fileM = cells[0].match(/\[\[(?:File|Image):([^|\]]+)/i);
      const name = clean(cells[0].replace(/\[\[(?:File|Image):[^\]]*\]\]/gi, ''));
      if (!name) continue;
      const ageM = row.match(/\{\{AoE3Age\|(\d)/i);
      const flags = [];
      const style = row.slice(0, row.indexOf('>'));
      // Template:HCCTypes legend: purple = infinite, red = can be sent twice, green = TEAM,
      // blue = arrives fast. Rows can combine two of them, e.g. "green-purple".
      const color = style.match(/BG-color\|([a-z-]+)/i)?.[1]?.toLowerCase();
      const colors = new Set(color?.split('-') ?? []);
      if (colors.has('purple')) flags.push('infinite');
      if (colors.has('red')) flags.push('twice');
      if (colors.has('green')) flags.push('team');
      if (colors.has('blue')) flags.push('fast');
      // The "V" column (only on some pages): '+' = can be sent a second time in the Imperial Age.
      const before = body.slice(0, body.indexOf(row));
      const header = before.slice(before.lastIndexOf('>Description</th>'));
      if (/\{\{tt\|V\|/.test(header) &&/'''\+'''/.test(cells[3] ?? '')) flags.push('imperial-resend');
      // The same card can appear in two tabs/rows: keep ids unique.
      const baseId = `${civId}:${slug(name)}`;
      const n = (seen.get(baseId) ?? 0) + 1;
      seen.set(baseId, n);
      out.push({
        id: n === 1 ? baseId : `${baseId}-${n}`,
        name,
        description: clean(cells[1]),
        age: ageM ? +ageM[1] : undefined,
        ageName: ageM ? AGE_NAMES[+ageM[1]] : undefined,
        color,
        tab: title,
        icon: img(fileM?.[1], 'cards', 128),
        flags,
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 4. Write output
const write = (f, d) => fs.writeFileSync(path.join(OUT, f), JSON.stringify(d, null, 1));
write('civs.json', civs);
write('units.json', [...units.values()].sort((a, b) => a.name.localeCompare(b.name)));
write('buildings.json', [...buildings.values()].sort((a, b) => a.name.localeCompare(b.name)));
write('cards.json', cards);
write('meta.json', {
  source: 'https://ageofempires.fandom.com/wiki/Age_of_Empires_III:_Definitive_Edition',
  license: 'Text from the Age of Empires Series Wiki (Fandom), CC BY-SA 3.0. Game images © Microsoft / World\'s Edge.',
  scrapedAt: new Date().toISOString(),
  counts: { civs: civs.length, units: units.size, buildings: buildings.size, cards: Object.values(cards).reduce((a, c) => a + c.length, 0) },
});
fs.writeFileSync(MANIFEST, JSON.stringify([...images.values()], null, 1));

console.log(
  `Done: ${civs.length} civs, ${units.size} units, ${buildings.size} buildings, ` +
    `${Object.values(cards).reduce((a, c) => a + c.length, 0)} cards, ${images.size} images in manifest.`,
);
for (const c of civs) {
  const n = cards[c.id].length;
  console.log(`  ${c.name.padEnd(15)} units ${String(c.units.length).padStart(3)}  cards ${String(n).padStart(3)}  strategy sections ${c.strategy.length}`);
}
