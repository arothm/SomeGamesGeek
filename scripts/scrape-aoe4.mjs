// Scrapes Age of Empires IV data from the Age of Empires Series Wiki (ageofempires.fandom.com)
// into src/games/aoe4/data/*.json.
//
// - Template:4icons is the wiki's own registry of every AoE IV civ, unit, building, technology and
//   landmark (name -> icon file -> page). It drives what gets fetched.
// - Units come from {{Infobox AoE4 unit}}, buildings and landmarks from {{Infobox building}},
//   technologies from {{Techbox}}, civilizations from {{Infobox civilization}} plus their page sections.
// - Requests are throttled and cached (scripts/.cache/aoe4); re-runs are instant.
// - Images are not downloaded: scripts/resolve-images.mjs aoe4 maps them to the wiki CDN for the browser.
//
//   node scripts/scrape-aoe4.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createWiki } from './lib/wiki.mjs';
import { findInfobox, findTemplates, firstImage, sections, clean as cleanBase } from './lib/wikitext.mjs';

const CACHE = 'scripts/.cache/aoe4';
const OUT = 'src/games/aoe4/data';
const wiki = createWiki('https://ageofempires.fandom.com/api.php', CACHE);

const slug = (s) =>
  s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/['’.]/g, '').replace(/&/g, ' ')
    .replace(/æ/g, 'ae').replace(/ð/g, 'd').replace(/ø/g, 'o').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const stripGame = (t) => t.replace(/\s*\((?:Age of Empires IV|building)\)$/, '').trim();

// ---------- images (resolved later by resolve-images.mjs) ----------
const images = new Map(); // file -> {file, dest, width}
function img(file, kind, width) {
  if (!file || file.includes('{{')) return null;
  file = file.replace(/^(File|Image):/i, '').trim();
  const ext = (path.extname(file) || '.png').toLowerCase();
  const dest = `img/aoe4/${kind}/${slug(path.basename(file, path.extname(file)))}${ext}`;
  if (!images.has(file)) images.set(file, { file, dest, width });
  return '/' + images.get(file).dest;
}

// ---------- the 4icons registry ----------
const registry = new Map(); // lower-case alias -> {section, file, page, label}
const bySection = {};
{
  const t = (await wiki.getPage('Template:4icons')).wikitext;
  let sec = '?';
  for (const line of t.split('\n')) {
    const h = line.match(/AutoDocText>=+\s*(.+?)\s*=+</);
    if (h) { sec = h[1]; continue; }
    const m = line.match(/^\|([^=]+)=\[\[File:([^|\]]+)[^\]]*\]\][^[]*\[\[([^|\]{]+)/);
    if (!m || m[3].includes('{{')) continue;
    const labels = [...line.matchAll(/\|([^|\]{}=]+)\]\]/g)];
    const entry = { section: sec, file: m[2].trim(), page: m[3].split('#')[0].trim(), label: labels.at(-1)?.[1].trim() ?? m[1].split('|')[0] };
    (bySection[sec] ??= []).push(entry);
    for (const a of m[1].split('|')) if (!registry.has(a.trim().toLowerCase())) registry.set(a.trim().toLowerCase(), entry);
  }
}
const reg = (name) => registry.get(String(name ?? '').trim().toLowerCase());

/** Wikitext -> plain text, with the AoE IV wiki's own templates. */
const render = (name, pos) => {
  switch (name) {
    case '4icons': return pos[0] ? reg(pos[0])?.label ?? pos[0] : '';
    case '4class': case 'aoe4icon': case 'aoe4class': return pos[0] ?? '';
    case 'quote': case 'audio': case 'columns': case 'clear': return '';
    default: return undefined;
  }
};
const clean = (s) => cleanBase(s ?? '', render);

/** Every 4icons name used in a piece of wikitext, as registry entries. */
const icons = (s = '') => [...s.matchAll(/\{\{4icons\|([^|}]+)/gi)].map((m) => reg(m[1])).filter(Boolean);

// ---------- fetch everything the registry links to ----------
const SKIP_SECTIONS = new Set(['Ages']);
const titles = new Set();
for (const [sec, rows] of Object.entries(bySection)) if (!SKIP_SECTIONS.has(sec)) for (const r of rows) titles.add(r.page);
const pages = await wiki.getPages([...titles]);
const finalTitle = new Map(); // requested -> final title (after redirects)
const pageByFinal = new Map();
for (const [k, v] of pages) if (v) { finalTitle.set(k, v.title); pageByFinal.set(v.title, v); }
const resolveTitle = (t) => finalTitle.get(t) ?? t;
/** registry entry -> final page title */
const pageOf = (e) => (e ? resolveTitle(e.page) : undefined);
/** Icon file for a page: the registry's icon when it has one. */
const iconFor = new Map();
for (const rows of Object.values(bySection)) for (const r of rows) { const f = resolveTitle(r.page); if (!iconFor.has(f)) iconFor.set(f, r.file); }

// ---------- civilizations: names and aliases ----------
const civEntries = bySection['Civilizations'] ?? [];
const civAlias = new Map(); // lower-case alias/page/name -> civ id
const civList = [];
for (const e of civEntries) {
  const id = slug(e.label);
  civList.push({ id, entry: e });
  const keys = [e.label, e.page, stripGame(e.page), resolveTitle(e.page), stripGame(resolveTitle(e.page))];
  for (const [a, r] of registry) if (r === e) keys.push(a);
  for (const k of keys) civAlias.set(k.toLowerCase(), id);
}
civAlias.set('sengoku daimyos', 'sengoku-daimyo');
civAlias.set('jeanne d’arc', 'jeanne-darc');
const ALL_CIVS = civList.map((c) => c.id);
const civIdOf = (name) => civAlias.get(String(name).trim().toLowerCase().replace(/\s*\(age of empires iv\)$/, '')) ?? civAlias.get(String(name).trim().toLowerCase());

/** Civs named in a value through 4icons or links. */
function civsIn(s = '') {
  const out = new Set();
  for (const m of s.matchAll(/\{\{4icons\|([^|}]+)/gi)) { const id = civIdOf(m[1]); if (id) out.add(id); }
  for (const m of s.matchAll(/\[\[([^|\]#]+)/g)) { const id = civIdOf(m[1]); if (id) out.add(id); }
  return out;
}

// ---------- value parsing ----------
const AGE_NUM = { dark: 1, feudal: 2, castle: 3, imperial: 4 };
const ageNum = (s) => { const m = String(s).toLowerCase().match(/\b(dark|feudal|castle|imperial)\b/); return m ? AGE_NUM[m[1]] : undefined; };
const AGE_NAME = { 1: 'Dark Age', 2: 'Feudal Age', 3: 'Castle Age', 4: 'Imperial Age' };
const BR = /<br\s*\/?\s*>/i;

/** "70 <small>(Regular)</small><br />80 <small>(Veteran)</small>" -> [{label, v}] */
function tierLines(raw) {
  if (!raw) return [];
  const out = [];
  for (const line of String(raw).split(BR)) {
    let label = null;
    const age = line.match(/\{\{AoE4Icon\|([^}|]+)/i);
    if (age && ageNum(age[1])) label = AGE_NAME[ageNum(age[1])];
    const sm = line.match(/<small>\s*\(([^)]*)\)/i);
    if (sm) label = sm[1].trim();
    let txt = clean(line.replace(/<small>[\s\S]*?<\/small>/gi, '').replace(/\{\{AoE4Icon\|[^}]*\}\}/gi, '')).replace(/,/g, '');
    // Some pages write the label without <small>: "175 (Regular)", "120 (Mongols)".
    const plain = !label && txt.match(/\(([^()]*[A-Za-z][^()]*)\)\s*$/);
    if (plain) { label = plain[1].trim(); txt = txt.slice(0, plain.index); }
    const n = txt.match(/[+-]?\d+(?:\.\d+)?/);
    if (n) out.push({ label, v: parseFloat(n[0]) });
  }
  return out;
}

const TIER_WORDS = ['Vanguard', 'Early', 'Regular', 'Hardened', 'Veteran', 'Elite'];
/** Tier names in a label: "Vanguard and Regular" -> [Vanguard, Regular]; "Castle Age" -> [Castle Age]. */
const tierWords = (label) =>
  String(label ?? '').split(/\s*(?:,|\band\b|\/)\s*/i).map((s) => s.trim())
    .map((s) => (ageNum(s) && /\b(dark|feudal|castle|imperial)\b/i.test(s) && !TIER_WORDS.includes(s) ? AGE_NAME[ageNum(s)] : s))
    .filter((s) => TIER_WORDS.includes(s) || /^(Dark|Feudal|Castle|Imperial) Age$/.test(s));
/** Tier labels of a unit, in order, gathered from every per-tier stat line. */
function unitTiers(p) {
  const found = new Set();
  for (const k of ['HP', 'Armor', 'PierceArmor', 'MDamage', 'RDamage', 'SDamage']) for (const l of tierLines(p[k])) for (const t of tierWords(l.label)) found.add(t);
  const named = [...found].filter((t) => TIER_WORDS.includes(t)).sort((a, b) => TIER_WORDS.indexOf(a) - TIER_WORDS.indexOf(b));
  if (named.length > 1) return named;
  const ages = [...found].filter((t) => / Age$/.test(t)).sort((a, b) => ageNum(a) - ageNum(b));
  return ages.length > 1 ? ages : [];
}

/** Align [{label, v}] to the unit's tiers: a number if it does not vary, else one value per tier. */
/** `missing`: value for tiers before the first labelled line (a bonus that only starts at Veteran is 0 before it). */
function align(lines, tiers, missing) {
  if (!lines.length) return undefined;
  if (lines.length === 1 || !tiers.length) return lines[0].v;
  const vals = [];
  let prev;
  tiers.forEach((t, i) => {
    let hit = lines.find((l) => l.label === t) ?? lines.find((l) => l.label && new RegExp(`\\b${t}\\b`, 'i').test(l.label));
    if (!hit) {
      // "Hardened and above"
      hit = lines.find((l) => {
        const m = l.label?.match(/^(\w+) and above/i);
        return m && tiers.indexOf(m[1]) !== -1 && tiers.indexOf(m[1]) <= i;
      });
    }
    if (!hit && /Age$/.test(t)) hit = [...lines].reverse().find((l) => l.label && /Age$/.test(l.label) && ageNum(l.label) <= ageNum(t));
    // An unlabeled line in a list with one line per tier is that tier's value ("210 (Regular)<br>255 (Veteran)<br>295").
    if (!hit && lines.length === tiers.length && !lines[i].label) hit = lines[i];
    const v = hit?.v ?? prev ?? (missing !== undefined && lines.every((l) => l.label) ? missing : undefined) ?? lines.find((l) => !l.label)?.v ?? lines[0].v;
    vals.push(v);
    prev = v;
  });
  return vals.every((v) => v === vals[0]) ? vals[0] : vals;
}

const singular = (w) => (/(ss|us)$/.test(w) ? w : w.replace(/ies$/, 'y').replace(/s$/, ''));
const normTarget = (s) =>
  clean(s).toLowerCase().replace(/[*():]/g, ' ').replace(/[+-]?\d+(?:\.\d+)?/g, ' ').replace(/\bunits?\b/g, ' ')
    .split(/\s+/).filter(Boolean).map(singular).join(' ').trim();

/** Bonus damage: "vs {{4class|X}} & {{4class|Y}}<br />+5 <small>(Regular)</small>…" or "+9 vs Heavy <small>(Regular)</small>" */
function parseBonus(raw, tiers) {
  if (!raw) return [];
  const groups = new Map(); // targets key -> lines
  let current = null;
  for (const line0 of String(raw).split(BR)) {
    const line = line0.replace(/\{\{tt\|\*\|[^}]*\}\}/gi, '');
    if (!clean(line).trim()) continue;
    let label = null;
    const sm = line.match(/<small>\s*\(([^)]*)\)/i);
    if (sm) label = sm[1].trim();
    const age = line.match(/\{\{AoE4Icon\|([^}|]+)/i);
    if (age && ageNum(age[1])) label = AGE_NAME[ageNum(age[1])];
    const txt = clean(line.replace(/<small>[\s\S]*?<\/small>/gi, '').replace(/\{\{AoE4Icon\|[^}]*\}\}/gi, '')).replace(/,(?=\d)/g, '');
    const vs = txt.match(/\bvs\.?\s+(.+)$/i);
    // "vs Light melee infantry +7 (Regular)": the number follows the target.
    const after = vs?.[1].match(/\s([+-]?\d+(?:\.\d+)?)\s*$/);
    if (after) vs[1] = vs[1].slice(0, after.index);
    if (vs) current = vs[1].split(/\s*(?:&|,|\band\b|\bor\b)\s*/i).map(normTarget).filter(Boolean);
    const numPart = after ? after[1] : txt.replace(/\bvs\.?\s+.+$/i, '');
    const n = numPart.match(/[+-]?\d+(?:\.\d+)?/);
    if (!n || !current?.length) continue;
    const key = current.join('|');
    if (!groups.has(key)) groups.set(key, []);
    // "+12/+15/+18": one value per tier, in tier order.
    const slash = numPart.match(/[+-]?\d+(?:\.\d+)?(?:\s*\/\s*[+-]?\d+(?:\.\d+)?)+/)?.[0].split('/').map((x) => Math.abs(parseFloat(x)));
    if (slash && slash.length === tiers.length) slash.forEach((v, i) => groups.get(key).push({ label: tiers[i], v }));
    else groups.get(key).push({ label, v: Math.abs(parseFloat(n[0])) });
  }
  return [...groups].map(([k, lines]) => ({ vs: k.split('|'), v: align(lines, tiers, 0) }));
}

function cost(p) {
  const out = {};
  for (const [k, f] of [['food', 'Food'], ['wood', 'Wood'], ['gold', 'Gold'], ['stone', 'Stone'], ['oliveoil', 'OliveOil']]) {
    const v = tierLines(p[f])[0]?.v;
    if (v) out[k] = v;
  }
  return out;
}
const firstNum = (s) => tierLines(s)[0]?.v;

const RESOURCES = [['food', 'Food'], ['wood', 'Wood'], ['gold', 'Gold'], ['stone', 'Stone'], ['oliveoil', 'OliveOil']];
/** Lines labelled with a civ ("120 (Mongols)<br />240 (Golden Horde)"): that civ's cost where it differs. */
function costByCiv(p, base) {
  const out = {};
  for (const [k, f] of RESOURCES) {
    for (const l of tierLines(p[f])) {
      const id = l.label && civIdOf(l.label);
      if (id && l.v !== base[k]) (out[id] ??= { ...base })[k] = l.v;
    }
  }
  return Object.keys(out).length ? out : undefined;
}
/** Same for a single number such as the train time. */
function numByCiv(raw, base) {
  const out = {};
  for (const l of tierLines(raw)) {
    const id = l.label && civIdOf(l.label);
    if (id && l.v !== base) out[id] = l.v;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Unit availability: explicit civs, or "All (except …)" minus the {{AoE4 Unit Availability}} replacements. */
function availability(text, civField) {
  const field = civField ?? '';
  const explicit = civsIn(field);
  const plain = clean(field);
  const avail = findTemplates(text).find((t) => /^AoE4 (Unit|Technology|Building)? ?Availability/i.test(t.name));
  const allish = !plain || /\ball\b|see table/i.test(plain);
  if (!allish && explicit.size) return [...explicit];
  const out = new Set(ALL_CIVS);
  if (/except/i.test(plain)) for (const c of explicit) out.delete(c);
  if (avail) {
    for (const [k, v] of Object.entries(avail.params)) {
      const id = civIdOf(k);
      if (id && v.trim()) out.delete(id);
    }
  }
  if (!allish && !explicit.size && !avail) return [];
  return [...out];
}

/** "Dark Age for Mongols<br />Feudal Age for others" -> 2 (the age most civs get it in). */
function unitAge(raw) {
  // Lines alternate between ages and the civs that get the unit then; "others" marks the general case.
  let last, general;
  const ages = [];
  for (const line of String(raw ?? '').split(BR)) {
    const a = ageNum(clean(line));
    if (a) { last = a; ages.push({ a, l: clean(line) }); }
    if (/others|all civilizations/i.test(clean(line)) && last) general ??= last;
  }
  if (general) return general;
  if (!ages.length) return undefined;
  const plain = ages.filter((x) => !/only|\bfor\b/i.test(x.l));
  return Math.min(...(plain.length ? plain : ages).map((x) => x.a));
}
/** Civs the Age field names, with the age they get the unit in ("Dark Age for Mongols and Golden Horde"). */
function civAges(raw) {
  const out = {};
  let last;
  for (const line of String(raw ?? '').split(BR)) {
    const txt = clean(line);
    const a = ageNum(txt);
    if (a) last = a;
    if (!last) continue;
    const found = civsIn(line);
    for (const c of civList) if (txt.includes(c.entry.label)) found.add(c.id);
    for (const id of found) out[id] ??= last;
  }
  return out;
}
const earliestAge = (raw) => {
  const a = String(raw ?? '').split(BR).map((l) => ageNum(clean(l))).filter(Boolean);
  return a.length ? Math.min(...a) : undefined;
};
/** A technology's age at its own building: the French Royal Institute line ("Castle Age Royal Institute") is the exception. */
const techAge = (raw) => {
  const lines = String(raw ?? '').split(BR);
  const own = lines.filter((l) => !/Royal Institute/i.test(l));
  return unitAge((own.some((l) => ageNum(clean(l))) ? own : lines).join('<br />'));
};

const sectionText = (wt, re, max = 3000) => {
  const secs = sections(wt);
  const i = secs.findIndex((s) => re.test(s.title));
  if (i === -1) return '';
  const level = secs[i].level;
  const parts = [secs[i].body];
  for (let j = i + 1; j < secs.length && secs[j].level > level; j++) parts.push(secs[j].body);
  let t = clean(parts.join('\n'));
  if (t.length > max) t = t.slice(0, t.lastIndexOf('\n', max) > max / 2 ? t.lastIndexOf('\n', max) : max).trim();
  return t;
};
const lead = (wt) => {
  const body = sections(wt)[0]?.body ?? '';
  return clean(body.replace(/\{\{Infobox[\s\S]*?\n\}\}/, '')).split('\n').filter((l) => l.length > 40).slice(0, 2).join('\n');
};
const quote = (wt) => {
  const q = findTemplates(wt).find((t) => t.name.toLowerCase() === 'quote');
  return q ? clean(q.positional[0] ?? '') : '';
};
const list = (s) => String(s ?? '').split(BR).map(clean).map((x) => x.replace(/\s*\(.*$/, '').replace(/\*+$/, '').trim()).filter(Boolean);

// ---------- units ----------
const units = [];
const unitByTitle = new Map();
const buildings = [];
const buildingByTitle = new Map();
const techs = [];
const techByTitle = new Map();
const landmarkPages = new Set((bySection['Landmark'] ?? []).map((e) => resolveTitle(e.page)));

/** variant: a second infobox on the same page for other civs ({id, civs}). */
function addUnit(title, wt, ib, variant) {
  const p = ib.params;
  const tiers = unitTiers(p);
  const name0 = (p.Name ? clean(p.Name) : '') || stripGame(title);
  const name = name0.charAt(0).toUpperCase() + name0.slice(1);
  const attack = (dmg, rof, range, bonus, aoe) => {
    const d = align(tierLines(p[dmg]), tiers);
    if (d == null) return undefined;
    return {
      damage: d,
      rof: firstNum(p[rof]),
      range: firstNum(p[range]),
      bonus: parseBonus(p[bonus], tiers),
      ...(aoe && p[aoe] ? { area: true } : {}),
    };
  };
  const u = {
    id: variant?.id ?? slug(stripGame(title)),
    name,
    wikiTitle: title,
    icon: img(iconFor.get(title) ?? firstImage(p.Image), 'units', 96),
    // Herd animals (Highland Cattle) have no type on the wiki; they belong with the economy units.
    type: clean(p.Type ?? (/herdable animal/.test(wt.slice(0, 2500)) ? 'Worker' : '')).split('\n').map((s) => s.trim()).filter(Boolean),
    classes: [],
    age: unitAge(p.Age),
    ageByCiv: civAges(p.Age),
    minAge: earliestAge(p.Age),
    ageNote: String(p.Age ?? '').split(BR).length > 1 ? clean(p.Age).replace(/\n/g, '; ') : undefined,
    civs: variant?.civs ?? availability(wt, p.Civilization),
    cost: cost(p),
    costByCiv: costByCiv(p, cost(p)),
    pop: firstNum(p.Pop),
    trainTime: firstNum(p.Time),
    trainTimeByCiv: numByCiv(p.Time, firstNum(p.Time)),
    trainedAt: list(p.Building),
    tiers,
    hp: align(tierLines(p.HP), tiers),
    armor: align(tierLines(p.Armor), tiers) ?? 0,
    pierceArmor: align(tierLines(p.PierceArmor), tiers) ?? 0,
    rangedResist: firstNum(p.RangedResistance),
    speed: firstNum(p.Speed),
    los: firstNum(p.LOS),
    attacks: {
      melee: attack('MDamage', 'MROF', 'MRange', 'MBonus'),
      ranged: attack('RDamage', 'RROF', 'RRange', 'RBonus', 'RAOE'),
      siege: attack('SDamage', 'SROF', 'SRange', 'SBonus', 'SAOE'),
    },
    charge: align(tierLines(p.CDamage), tiers),
    abilities: list(p.Ability),
    limit: firstNum(p.Limit),
    batch: firstNum(p.Batch),
    batchByCiv: numByCiv(p.Batch, firstNum(p.Batch)),
    description: quote(wt),
    overview: lead(wt),
    tactics: sectionText(wt, /^Tactics$|^Strategy$/i, 2600),
    expansion: clean(p.Intro ?? '') || 'Age of Empires IV',
  };
  // Class words for bonus-damage matching: "Light ranged infantry" -> light, ranged, infantry.
  const cls = new Set();
  for (const t of u.type) for (const w of t.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/)) if (w && w !== 'unit') cls.add(singular(w));
  if (cls.has('cavalry') && !cls.has('ranged')) cls.add('melee');
  if (/gunpowder/i.test(u.type.join(' '))) cls.add('gunpowder');
  if (cls.has('elephant') || cls.has('camel')) cls.add('cavalry');
  u.classes = [...cls];
  for (const k of Object.keys(u.attacks)) if (!u.attacks[k]) delete u.attacks[k];
  for (const k of Object.keys(u)) if (u[k] === undefined || (Array.isArray(u[k]) && !u[k].length && !['civs', 'type', 'classes', 'tiers'].includes(k))) delete u[k];
  units.push(u);
  if (!variant) unitByTitle.set(title, u);
  return u;
}

function addBuilding(title, wt, ib) {
  const p = ib.params;
  const type = clean(p.Type ?? '').split('\n').map((s) => s.trim()).filter(Boolean);
  const b = {
    id: slug(stripGame(title)),
    name: (p.Name ? clean(p.Name) : '') || stripGame(title),
    wikiTitle: title,
    icon: img(iconFor.get(title) ?? firstImage(p.Image), 'buildings', 96),
    type,
    landmark: landmarkPages.has(title) || type.some((t) => /landmark|wonder/i.test(t)),
    age: unitAge(p.Age),
    civs: availability(wt, p.Civilization),
    cost: cost(p),
    costByCiv: costByCiv(p, cost(p)),
    hp: firstNum(p.HP),
    buildTime: firstNum(p.Time),
    use: clean(p.Use ?? '').split('\n').filter(Boolean),
    description: quote(wt),
    overview: lead(wt),
  };
  if (!b.costByCiv) delete b.costByCiv;
  buildings.push(b);
  buildingByTitle.set(title, b);
}

function addTech(title, wt, ib) {
  const p = ib.params;
  const t = {
    id: slug(stripGame(title)),
    name: (p.Name ? clean(p.Name) : '') || stripGame(title),
    wikiTitle: title,
    icon: img(iconFor.get(title) ?? firstImage(p.Image), 'techs', 64),
    age: techAge(p.Age),
    building: list(p.Building),
    civs: availability(wt, p.Civilization),
    cost: cost(p),
    time: firstNum(p.Time),
    effect: clean(p.Stats ?? ''),
  };
  techs.push(t);
  techByTitle.set(title, t);
}

/** Army boxes that describe the unit's own batch ("Composition = 6x Wynguard Footman") rather than a mercenary offer. */
function withArmy(all, ib) {
  const army = all.find((t) => /^Infobox army$/i.test(t.name) && t.params.Composition && !t.params.TrainReq);
  if (!army || ib.params.Civilization) return ib;
  const a = army.params;
  const batch = parseInt(clean(a.Composition).match(/(\d+)\s*x/i)?.[1] ?? '1', 10);
  const pop = firstNum(a.Population);
  const merged = { Civilization: a.Available ?? a.Civilization, Building: a.Building, Time: a.Time, Batch: String(batch) };
  for (const [, f] of RESOURCES) if (a[f]) merged[f] = a[f];
  if (pop) merged.Pop = String(pop / batch);
  return { ...ib, params: { ...merged, ...ib.params } };
}

/** Extra unit infoboxes for other playable civs (Shinobi has a Sengoku Daimyo box), not old iterations or campaign versions. */
function unitVariants(title, wt, boxes, main) {
  for (const box of boxes.slice(1)) {
    const heading = [...wt.slice(0, box.start).matchAll(/^=+\s*(.+?)\s*=+\s*$/gm)].at(-1)?.[1] ?? '';
    if (/iteration|campaign|crusader/i.test(heading)) continue;
    const civs = [...civsIn(box.params.Civilization ?? '')].filter((c) => !main.civs.includes(c));
    if (!civs.length || civs.length !== civsIn(box.params.Civilization ?? '').size) continue;
    const v = addUnit(title, '', { ...box, params: { ...main._params, ...box.params } }, { id: `${main.id}-${civs.join('-')}`, civs });
    v.name = `${main.name} (${civs.map((c) => civList.find((x) => x.id === c)?.entry.label ?? c).join(', ')})`;
    for (const k of ['description', 'overview', 'tactics']) if (!v[k] && main[k]) v[k] = main[k];
  }
}

function ingest(title, wt) {
  const all = findTemplates(wt);
  let ib = all.find((t) => /^(Infobox AoE4 unit|Infobox building|Techbox)$/i.test(t.name));
  if (!ib) return;
  if (/^Infobox AoE4 unit$/i.test(ib.name)) {
    if (unitByTitle.has(title)) return;
    ib = withArmy(all, ib);
    const main = addUnit(title, wt, ib);
    main._params = ib.params;
    unitVariants(title, wt, all.filter((t) => /^Infobox AoE4 unit$/i.test(t.name)), main);
    delete main._params;
  }
  else if (/^Infobox building$/i.test(ib.name)) { if (!buildingByTitle.has(title)) addBuilding(title, wt, ib); }
  else if (!techByTitle.has(title)) addTech(title, wt, ib);
}
for (const [title, p] of pageByFinal) ingest(title, p.wikitext);

// ---------- civilizations ----------
const civs = [];
const civPageTitles = civList.map((c) => pageOf(c.entry));
const civPages = await wiki.getPages(civPageTitles);

/** "* '''Name:''' text" bullets with "**" sub-bullets folded into their parent. */
function bulletItems(body = '') {
  const out = [];
  for (const raw of body.split('\n')) {
    const m = raw.match(/^(\*+)\s*(.*)$/);
    if (!m) continue;
    const text = clean(m[2]).replace(/\n/g, ' ').trim();
    if (!text) continue;
    if (m[1].length > 1 && out.length) out.at(-1).sub.push(text);
    else out.push({ text, sub: [] });
  }
  return out.map((b) => (b.sub.length ? `${b.text.replace(/:$/, '')}: ${b.sub.join(' ')}`.replace(/::/g, ':') : b.text));
}

/** Sections under a level-2 heading: [{title, body}] (itself first). */
function sectionGroup(wt, re) {
  const secs = sections(wt);
  const i = secs.findIndex((s) => s.level === 2 && re.test(s.title));
  if (i === -1) return [];
  const out = [secs[i]];
  for (let j = i + 1; j < secs.length && secs[j].level > 2; j++) out.push(secs[j]);
  return out;
}

/** "{{#lsth:Page|Section}}": that page's section, as the wiki transcludes it. */
function transclude(body) {
  return body.replace(/\{\{#lsth:([^|}]+)\|([^}]+)\}\}/g, (all, pg, sec) => {
    const src = (civPages.get(pg.trim()) ?? pageByFinal.get(resolveTitle(pg.trim())))?.wikitext;
    return (src && sections(src).find((x) => x.title === clean(sec).trim())?.body) ?? all;
  });
}

/** The text after a unique technology's name: "([[Barracks]]) - effect" or "- effect ([[University]])". */
function techBullet(rest) {
  let r = clean(rest).replace(/\n/g, ' ').trim().replace(/^[\s:–-]+/, '');
  let at = '';
  // A building in brackets, never a counter like "(1/3)".
  const lead = r.match(/^\(([^()\d]+)\)/);
  const tail = r.match(/\(([^()\d]+)\)\s*\.?\s*$/);
  if (lead) { at = lead[1]; r = r.slice(lead[0].length); }
  else if (tail) { at = tail[1]; r = r.slice(0, tail.index); }
  return { at: at.trim(), note: r.replace(/^[\s:–-]+/, '').trim() };
}

/** The page a list bullet starts with: "* {{4icons|Name}} …", "* [[File:…]] [[Page|Name]] …" or "* [[Page]] …". */
function bulletPage(raw) {
  if (/^\*+\s*\{\{4icons/i.test(raw)) return pageOf(icons(raw)[0]);
  return raw.match(/^\*+\s*(?:\[\[(?:File|Image):[^\]]*\]\]\s*)?\[\[([^\]|#]+)/i)?.[1].trim();
}

const missingRefs = new Set();
for (const { id, entry } of civList) {
  const title = pageOf(entry);
  const page = civPages.get(title) ?? pageByFinal.get(title);
  if (!page) { console.warn('  ! no page for civ', entry.label); continue; }
  const wt = page.wikitext;
  const p = findInfobox(wt)?.params ?? {};
  const parent = p.Civilization ? [...civsIn(p.Civilization)][0] : undefined;

  const bonuses = [];
  for (const s of sectionGroup(wt, /Civilization bonuses/i)) {
    if (/Starting resources/i.test(s.title)) continue;
    const items = bulletItems(s.body);
    if (items.length) bonuses.push({ title: /Civilization bonuses/i.test(s.title) ? '' : s.title, items });
  }
  const start = sectionGroup(wt, /Civilization bonuses/i).find((s) => /Starting resources/i.test(s.title));
  const startT = start && findTemplates(start.body).find((t) => t.name.toLowerCase() === 'resources');
  const startingResources = startT ? Object.fromEntries(Object.entries(startT.params).map(([k, v]) => [k.toLowerCase(), parseFloat(clean(v).replace(/,/g, ''))])) : undefined;

  // Landmarks, grouped by the age they are built in (a "Dark Age" landmark advances you to Feudal).
  const landmarks = [];
  let landmarksFrom;
  const landmarkItem = (e, name, text) => {
    const t = pageOf(e);
    if (t && !pageByFinal.has(t)) missingRefs.add(t);
    return { name: e?.label ?? name, page: t, icon: img(e?.file, 'buildings', 96), text };
  };
  for (const s of sectionGroup(wt, /Landmarks|Age-up/i)) {
    const borrow = s.body.match(/#lsth:([^|}]+)/);
    if (borrow) landmarksFrom = civIdOf(borrow[1]);
    const items = [];
    for (const raw of s.body.split('\n')) {
      const m = raw.match(/^\*\s*\{\{4icons\|([^|}]+)[^}]*\}\}\s*:?\s*(.*)$/);
      if (m) items.push(landmarkItem(reg(m[1]), m[1], clean(m[2]).replace(/\n/g, ' ')));
    }
    if (items.length) landmarks.push({ age: ageNum(s.title) ? AGE_NAME[ageNum(s.title)] : null, items });
    // A table of age-up options (Knights Templar's Commanderies): "| target age | option | option | option".
    const table = s.body.match(/\{\|[\s\S]*?\|\}/)?.[0];
    if (table && !items.length) {
      for (const row of table.split(/\n\|-/).slice(1)) {
        const found = [...row.matchAll(/\{\{4icons\|([^|}]+)/gi)].map((m) => m[1]);
        const target = found.map(ageNum).find(Boolean);
        const opts = found.filter((n) => !ageNum(n) || reg(n)?.section !== 'Ages');
        if (target && opts.length) landmarks.push({ age: AGE_NAME[target - 1], items: opts.map((n) => landmarkItem(reg(n), n, '')) });
      }
    }
  }

  const uniqueUnitPages = new Set();
  for (const e of icons(p.Unit)) uniqueUnitPages.add(pageOf(e));
  for (const s of sectionGroup(wt, /Unique units/i)) for (const raw of s.body.split('\n')) if (/^\*/.test(raw)) uniqueUnitPages.add(bulletPage(raw));
  const uniqueTechs = [];
  for (const s of sectionGroup(wt, /Unique technolog/i)) {
    // Mongols: "Improved technologies" lists the standard techs that have no improved version.
    if (/^Improved technologies$/i.test(s.title)) continue;
    for (const raw of transclude(s.body).split('\n')) {
      // "* {{4icons|Name}} …" or "* [[File:…]] [[Page|Name]] …"
      const m = raw.match(/^\*\s*\{\{4icons\|([^|}]+)[^}]*\}\}\s*(.*)$/);
      const f = !m && raw.match(/^\*\s*\[\[File:[^\]]*\]\]\s*\[\[([^\]|]+)(?:\|([^\]]+))?\]\]\s*(.*)$/);
      const t = m ? { page: pageOf(reg(m[1])) ?? m[1], name: reg(m[1])?.label ?? m[1], ...techBullet(m[2]) }
        : f ? { page: f[1].trim(), name: (f[2] ?? f[1]).trim(), ...techBullet(f[3]) } : null;
      if (!t) continue;
      if (!t.at) t.at = s.title.match(/^Technologies at the (.+)$/i)?.[1] ?? '';
      // Listed twice (Golden Horde's Battlefield Salvage): one row, both descriptions.
      const dup = uniqueTechs.find((x) => x.name === t.name);
      if (!dup) uniqueTechs.push(t);
      else {
        dup.at ||= t.at;
        if (t.note && !dup.note.includes(t.note)) dup.note = [dup.note, t.note].filter(Boolean).join(' ');
      }
    }
  }
  const uniqueBuildingPages = new Set(icons(p.Building).map(pageOf));
  for (const s of sectionGroup(wt, /Unique buildings/i)) for (const raw of s.body.split('\n')) if (/^\*/.test(raw)) uniqueBuildingPages.add(bulletPage(raw));
  for (const t of [...uniqueUnitPages, ...uniqueBuildingPages, ...uniqueTechs.map((u) => u.page)]) if (t && !pageByFinal.has(t)) missingRefs.add(t);

  const strengths = sectionGroup(wt, /^Strengths$/i).flatMap((s) => {
    const b = bulletItems(s.body);
    if (b.length) return b;
    const q = findTemplates(s.body).find((t) => t.name.toLowerCase() === 'quote');
    const text = q ? q.positional[0] ?? '' : s.body;
    return text.split(/(?:<br\s*\/?>\s*){2,}|\n\s*\n/i).map(clean).map((l) => l.replace(/\n/g, ' ').trim()).filter((l) => l.length > 30);
  });

  civs.push({
    id,
    name: entry.label,
    wikiTitle: page.title,
    flag: img(entry.file, 'civs', 160),
    parent,
    expansion: clean(p.Intro ?? '') || 'Age of Empires IV',
    continent: clean(p.Continent ?? '').replace(/\n/g, ', '),
    focus: clean(p.Focus ?? ''),
    difficulty: parseInt(String(p.Difficulty ?? '').match(/\d/)?.[0] ?? '0', 10) || undefined,
    period: clean(p.Time ?? ''),
    overview: lead(wt),
    civOverview: sectionText(wt, /^Civilization overview$/i, 1600),
    strengths,
    bonuses,
    startingResources,
    landmarks,
    landmarksFrom,
    uniqueUnitPages: [...uniqueUnitPages].filter(Boolean),
    uniqueBuildingPages: [...uniqueBuildingPages].filter(Boolean),
    uniqueTechs,
  });
}

// Pages the civ pages point at that the registry did not: fetch and ingest them too.
if (missingRefs.size) {
  const extra = await wiki.getPages([...missingRefs]);
  for (const [k, v] of extra) if (v) { finalTitle.set(k, v.title); pageByFinal.set(v.title, v); ingest(v.title, v.wikitext); }
}

// ---------- link everything together ----------
const civIds = new Set(civs.map((c) => c.id));
for (const c of civs) {
  const uu = c.uniqueUnitPages.map(resolveTitle).map((t) => unitByTitle.get(t)).filter(Boolean);
  c.uniqueUnits = [...new Set(uu.map((u) => u.id))];
  for (const u of uu) if (!u.civs.includes(c.id)) u.civs.push(c.id);
  c.uniqueBuildings = [...new Set(c.uniqueBuildingPages.map(resolveTitle).map((t) => buildingByTitle.get(t)?.id).filter(Boolean))];
  c.uniqueTechs = c.uniqueTechs.map((t) => ({ id: techByTitle.get(resolveTitle(t.page))?.id, name: t.name, at: t.at, note: t.note || undefined }));
  for (const g of c.landmarks) for (const it of g.items) {
    const t = resolveTitle(it.page ?? '');
    const b = buildingByTitle.get(t);
    it.id = b?.id;
    if (!it.text) it.text = b?.use.join('; ') || techByTitle.get(t)?.effect || (pageByFinal.get(t) ? lead(pageByFinal.get(t).wikitext).split('\n')[0] : '');
    delete it.page;
  }
  delete c.uniqueUnitPages;
  delete c.uniqueBuildingPages;
}
for (const c of civs) {
  // "Shared with the Japanese: * {{4icons|Oda Tactics}}": the parent civ's row has the building and effect.
  const parentTechs = civs.find((x) => x.id === c.parent)?.uniqueTechs ?? [];
  for (const t of c.uniqueTechs) {
    const p = !t.at && parentTechs.find((x) => x.name === t.name);
    if (p) { t.at = p.at; t.note ??= p.note; }
  }
  if (!c.landmarks.length && c.landmarksFrom) c.landmarks = civs.find((x) => x.id === c.landmarksFrom)?.landmarks ?? [];
  delete c.landmarksFrom;
  // Some pages head each group with the age it leads to rather than the age it is built in.
  const ages = c.landmarks.map((g) => ageNum(g.age ?? ''));
  if (ages.includes(4) && !ages.includes(1)) for (const g of c.landmarks) g.age = AGE_NAME[ageNum(g.age) - 1];
  // Unlabelled groups in order: Dark, Feudal, Castle.
  if (c.landmarks.length === 3 && c.landmarks.every((g) => !g.age)) c.landmarks.forEach((g, i) => (g.age = AGE_NAME[i + 1]));
}
for (const u of units) {
  u.civs = u.civs.filter((c) => civIds.has(c)).sort();
  // Keep only the civs that get the unit in a different age than most.
  if (u.ageByCiv) for (const [c, a] of Object.entries(u.ageByCiv)) if (a === u.age || !u.civs.includes(c)) delete u.ageByCiv[c];
  if (u.ageByCiv && !Object.keys(u.ageByCiv).length) delete u.ageByCiv;
}
for (const c of civs) c.units = units.filter((u) => u.civs.includes(c.id)).map((u) => u.id);

// Duplicate ids (two pages, one slug) would break routing: keep the first.
const dedupe = (arr) => { const seen = new Set(); return arr.filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true))); };
// Two pages, one infobox name ("Militia" for the Militia Halberdier and Militia Handcannoneer): use the page names.
const byName = Map.groupBy(units, (u) => u.name);
for (const [, same] of byName) if (new Set(same.map((u) => u.wikiTitle)).size > 1) for (const u of same) u.name = stripGame(u.wikiTitle);
const outUnits = dedupe(units).sort((a, b) => a.name.localeCompare(b.name));
const outBuildings = dedupe(buildings).sort((a, b) => a.name.localeCompare(b.name));
const outTechs = dedupe(techs).sort((a, b) => a.name.localeCompare(b.name));

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(`${OUT}/civs.json`, JSON.stringify(civs, null, 1));
fs.writeFileSync(`${OUT}/units.json`, JSON.stringify(outUnits));
fs.writeFileSync(`${OUT}/buildings.json`, JSON.stringify(outBuildings));
fs.writeFileSync(`${OUT}/techs.json`, JSON.stringify(outTechs));
fs.writeFileSync(`${OUT}/meta.json`, JSON.stringify({ scraped: new Date().toISOString().slice(0, 10), source: 'https://ageofempires.fandom.com/wiki/Age_of_Empires_IV' }));
fs.writeFileSync(`${CACHE}/images-needed.json`, JSON.stringify([...images.values()]));

const noCiv = outUnits.filter((u) => !u.civs.length).map((u) => u.name);
const noHp = outUnits.filter((u) => u.hp == null).map((u) => u.name);
console.log(`Done: ${civs.length} civs, ${outUnits.length} units, ${outBuildings.length} buildings (${outBuildings.filter((b) => b.landmark).length} landmarks), ${outTechs.length} technologies, ${images.size} images.`);
console.log(`  civ rosters: ${civs.map((c) => `${c.short ?? c.id}:${c.units.length}`).join(' ')}`);
if (noCiv.length) console.log(`  units with no civ: ${noCiv.join(', ')}`);
if (noHp.length) console.log(`  units with no HP: ${noHp.join(', ')}`);
