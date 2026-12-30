// Scrapes League of Legends: Wild Rift data from the League of Legends Wiki (wiki.leagueoflegends.com) through its
// MediaWiki API (throttled, cached in scripts/.cache/lolwiki) and writes src/games/wildrift/data/*.json.
//
//   node scripts/scrape-wildrift.mjs
//
// Sources:
//   Module:ChampionDataWR/data   champion stats, classes, positions, ratings (Lua table)
//   <Champion>/WR                abilities (inline or via Template:WR Data <Champion>/<n>) and recommended builds
//   Module:WRItemData/data       items (Lua table)
//   Module:SpellDataWR/data      summoner spells (Lua table)
//   Template:WR rune path infobox/<Path> + Template:WR Rune data <Rune>   runes
import fs from 'node:fs';
import path from 'node:path';
import { createWiki } from './lib/wiki.mjs';
import { parseLuaTable } from './lib/lua-table.mjs';
import { findTemplates, parseTemplate, clean as cleanBase, splitTop } from './lib/wikitext.mjs';

const wiki = createWiki('https://wiki.leagueoflegends.com/en-us/api.php', 'scripts/.cache/lolwiki');
const OUT = 'src/games/wildrift/data';
const IMG = 'img/wildrift';
fs.mkdirSync(OUT, { recursive: true });

// --- Wikitext → text for this wiki's templates ------------------------------------
const unknownTemplates = new Map();
const evalNum = (s) => {
  s = s.trim();
  if (!/^[\d.\s*+\-/()]+$/.test(s)) return s;
  try {
    const v = Function(`"use strict";return (${s})`)();
    return Number.isFinite(v) ? String(+v.toFixed(2)) : s;
  } catch { return s; }
};
function range(spec, levelled) {
  // "40 to 145 4", "2 to 6 for 15", "1.25;1.5;1.75"
  const m = spec.match(/^(.+?)\s+to\s+(.+?)(?:\s+(?:for\s+)?\d+)?$/);
  if (m) return `${evalNum(m[1])}–${evalNum(m[2])}${levelled ? ' (by level)' : ''}`;
  if (spec.includes(';')) return spec.split(';').map(evalNum).join(' / ');
  return evalNum(spec);
}
function renderWR(n, pos, params) {
  const p0 = pos[0] ?? '';
  switch (n) {
    case 'as': case 'sbc': case 'tt': case 'fd': case 'nowrap': case 'sic': case 'ft': case 'tooltip':
      return p0;
    case 'tip': case 'wrtip': case 'sti': case 'stil': case 'tip/wr':
      return params.icononly ? '' : (pos[1] || p0);
    case 'ui': case 'wrc': case 'ci': case 'cis': case 'wri': case 'wrs': case 'wrr': case 'ii': case 'rutip': case 'wr rune': case 'wr spell icon':
      return params.text || (n === 'cis' ? `${p0}'s` : p0);
    case 'ai': case 'wra': case 'ais':
      return pos[2] || p0;
    case 'cai': case 'cais': {
      const k = { I: 'passive', P: 'passive' }[p0] ?? p0;
      return pos[1] ? `${pos[1]}'s ${k}` : k;
    }
    case 'g': return `${p0} gold`;
    case 'ap': return range(p0, false);
    case 'pp': {
      const key = params.key ?? '';
      if (!pos[1]) return range(p0, true).replace(' (by level)', `${key} (by level)`);
      const lv = pos[1].replace(/\s+for\s+\d+$/, '').replace(/\s+to\s+/, '–').replace(/;/g, ' / ');
      return `${range(p0, false)}${key} (levels ${lv})`;
    }
    case 'pplevel': {
      // By champion level: "1 to 2", or a line in x, the level ("10 + 5*x"). Wild Rift goes to level 15.
      const f = p0.match(/^([\d.]+)\s*\+\s*([\d.]+)\s*\*\s*x$/);
      const span = f ? `${+f[1] + +f[2]} to ${+f[1] + +f[2] * 15}` : p0;
      return range(span, true).replace(' (by level)', `${params.key ?? ''} (by level)`);
    }
    case 'rd': return `${p0} (melee) / ${pos[1] ?? p0} (ranged)`;
    case 'dv': return pos.filter(Boolean).join(' / ');
    case 'adaptive': return `${range(p0, / to /.test(p0))} adaptive force`;
    case 'unique': return pos[1] ? `${p0}: ${pos[1]}` : p0;
    case 'column': return pos[1] ?? '';
    case 'wrb': return pos[1] || p0;
    case 'ccs': case 'wrui': return p0;
    case 'cci': return pos[2] || pos[1] || '';
    case 'ccib': case 'anchor': return '';
    case 'equals': return '=';
    case 'degree': return '°';
    case 'times': return '×';
    case 'rutngt': return `${p0} seconds`;
    case 'critical damage': return p0 ? `${range(p0, false)}%` : 'critical damage';
    case 'cwrcd': case 'ccd': {
      // Champion data lookups: {{CWRcd|Hecarim|crit_base}} (Wild Rift), {{ccd|Viego|as_base}} (PC)
      const d = (n === 'cwrcd' ? champData : pcData)?.[p0];
      const v = d?.stats?.[pos[1]] ?? d?.[pos[1]];
      return v == null || typeof v === 'object' ? '' : String(v);
    }
    case 'st': {
      const out = [];
      for (let i = 0; i < pos.length; i += 2) out.push(`${pos[i]}: ${pos[i + 1] ?? ''}`);
      return out.join('; ') + '\n';
    }
    case 'bug': case 'effect at cast time end': case 'pending for test': case 'clr': case 'clear': case 'edit':
    case 'stub': case 'references':
      return '';
    default:
      if (n.startsWith('#expr:')) {
        // {{#expr: 20*2.1 round 3}} → 42
        const m = n.slice(6).trim().match(/^(.*?)(?:\s+round\s+(\d+))?$/);
        if (m && /^[\d.\s*+\-/()]+$/.test(m[1])) {
          try {
            const v = Function(`"use strict";return (${m[1]})`)();
            if (Number.isFinite(v)) return String(+v.toFixed(m[2] ? +m[2] : 2));
          } catch { /* fall through */ }
        }
      }
      if (n.startsWith('#var:')) return '';
      unknownTemplates.set(n, (unknownTemplates.get(n) ?? 0) + 1);
      return undefined;
  }
}
const clean = (t) => cleanBase(t ?? '', renderWR).replace(/\(\s*\+\s*\)/g, '').replace(/[ \t]+\n/g, '\n').trim();
const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/['.]/g, '').replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const images = []; // {file, dest, width}
const image = (file, kind, name, width) => {
  if (!file) return null;
  const ext = path.extname(file).toLowerCase() || '.png';
  const dest = `${IMG}/${kind}/${slug(name)}${ext}`;
  images.push({ file, dest, width });
  return '/' + dest;
};

const module = async (title) => {
  const p = await wiki.getPage(title);
  if (!p) throw new Error(`missing ${title}`);
  return parseLuaTable(p.wikitext);
};

// --- Champions ------------------------------------------------------------------------
console.log('Champions…');
const champData = await module('Module:ChampionDataWR/data');
const rosterPage = await wiki.getPage('Champion (Wild Rift)');
const roster = [...new Set([...rosterPage.wikitext.matchAll(/\{\{WRc\|([^}|]+)/g)].map((m) => m[1].trim()))];
const names = Object.keys(champData).sort();
// Each champion's Wild Rift page is "WR:<Champion>" (older ones also redirect from "<Champion>/WR").
const pages = await wiki.getPages(names.map((n) => `WR:${n}`));
const champPage = (n) => pages.get(`WR:${n}`)?.wikitext ?? '';

const SKILL_KEY = { I: 'P', P: 'P', 1: 'Q', 2: 'W', 3: 'E', 4: 'R', Q: 'Q', W: 'W', E: 'E', R: 'R' };
/** The ability data templates a champion page shows, in page order: {{WR Data X/1|WR Ability}} and {{Grouped ability/WR|X|1}}. */
const abilityRefs = (wikitext) => [...wikitext.matchAll(/\{\{\s*(?:(WR Data [^|}]+?)\s*\|\s*WR Ability|Grouped ability\/WR\s*\|\s*([^|}]+?)\s*\|\s*([^|}]+?))\s*\}\}/g)]
  .map((m) => 'Template:' + (m[1] ?? `WR Data ${m[2]}/${m[3]}`));
const abilityTitles = new Set(names.flatMap((n) => abilityRefs(champPage(n))));
/** Fill in a data template's own {{#vardefine:x|v}} values wherever it uses {{#var:x}}. */
function withVars(wikitext) {
  const vars = new Map([...wikitext.matchAll(/\{\{\s*#vardefine:\s*([^|}]+?)\s*\|([^{}]*)\}\}/g)].map((m) => [m[1].toLowerCase(), m[2].trim()]));
  return wikitext.replace(/\{\{\s*#var:\s*([^|}]+?)\s*\}\}/g, (all, k) => vars.get(k.toLowerCase()) ?? all);
}
const abilityPages = await wiki.getPages([...abilityTitles]);

function abilityFrom(t, champ) {
  const p = t.params;
  const key = SKILL_KEY[String(p.skill ?? t.positional[0] ?? '').trim().toUpperCase()] ?? '?';
  const name = clean(p.name ?? p.disp_name ?? t.positional[/^ability$/i.test(t.name) ? 1 : 0] ?? '');
  if (!name) return null;
  const description = ['description', 'description2', 'description3', 'description4', 'description5']
    .map((k) => clean(p[k])).filter(Boolean).join('\n');
  return {
    key, name,
    icon: image(/\.(png|jpe?g|gif|webp)$/i.test(p.icon ?? '') ? p.icon : `${champ} ${name} WR.png`, 'abilities', `${champ}-${key}-${name}`, 64),
    description,
    leveling: clean(p.leveling) || undefined,
    cooldown: clean(p.cooldown) || undefined,
    cost: clean(p.cost) ? `${clean(p.cost)} ${clean(p.costtype)}`.trim() : undefined,
    range: clean(p.range) || undefined,
    targeting: clean(p.targeting) || undefined,
    damageType: clean(p.damagetype) || undefined,
  };
}

function buildsFrom(wikitext) {
  const rec = findTemplates(wikitext).find((t) => t.name === 'Infobox recommended/WR');
  if (!rec) return { date: undefined, builds: [] };
  const builds = [];
  for (const [k, v] of Object.entries(rec.params)) {
    if (!/^loadout\d+$/.test(k)) continue;
    const t = findTemplates(v)[0];
    if (!t) continue;
    const get = (prefix) => Object.keys(t.params).filter((x) => new RegExp(`^${prefix}\\d+$`).test(x))
      .sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1))).map((x) => clean(t.params[x]).replace(/\s*\(Wild Rift\)$/, '')).filter(Boolean);
    builds.push({ title: clean(t.params.title) || 'Recommended', items: get('i'), runes: get('r'), spells: get('s') });
  }
  return { date: clean(rec.params.date) || undefined, builds };
}

// The WR data module still has placeholder values (1) for many champions. Treat those as unknown, and fill
// attack range / move speed (which the advisor needs) from the League of Legends PC data on the same wiki.
const pcData = await module('Module:ChampionData/data');
const bogus = (v, min) => v == null || typeof v !== 'number' || v <= min;
function cleanStats(s, name) {
  const pair = (base, lvl, minBase, minLvl) => {
    const b = bogus(base, minBase) ? null : base;
    return [b, b === null || bogus(lvl, minLvl) ? null : lvl];
  };
  const [hp, hpLvl] = pair(s.hp_base, s.hp_lvl, 1, 1);
  const [mp, mpLvl] = pair(s.mp_base, s.mp_lvl, 1, 0.5);
  const [armor, armorLvl] = pair(s.arm_base, s.arm_lvl, 1, 1);
  const [mr, mrLvl] = pair(s.mr_base, s.mr_lvl, 1, 0);
  const [hp5, hp5Lvl] = pair(s.hp5_base, s.hp5_lvl, 1, 0);
  const [ad, adLvl] = pair(s.dam_base, s.dam_lvl, 1, 1);
  const as = bogus(s.as_base, 0.1) || s.as_base === 1 ? null : s.as_base;
  const pc = pcData[name]?.stats ?? pcData[name.replace(' & Willump', '')]?.stats ?? {};
  return {
    hp, hpLvl, mp, mpLvl, armor, armorLvl, mr, mrLvl, hp5, hp5Lvl, ad, adLvl, as, asLvl: as === null ? null : s.as_lvl ?? 0,
    range: bogus(s.range, 1) ? (pc.range ?? null) : s.range,
    ms: bogus(s.ms, 1) ? (pc.ms ?? null) : s.ms,
  };
}
const estimatedStats = (s, name) => {
  const pc = pcData[name]?.stats ?? pcData[name.replace(' & Willump', '')]?.stats ?? {};
  return [bogus(s.range, 1) && pc.range ? 'range' : null, bogus(s.ms, 1) && pc.ms ? 'ms' : null].filter(Boolean);
};

const list = (v) => (Array.isArray(v) ? v : v ? String(v).split(',').map((x) => x.trim()) : []).filter(Boolean);
const champions = [];
for (const name of names) {
  const d = champData[name];
  const id = slug(name);
  const page = champPage(name);
  const abilities = [];
  for (const title of abilityRefs(page)) {
    const ap = abilityPages.get(title);
    // Some data templates set variables ({{#vardefine:…}}) before the ability itself.
    const t = ap && findTemplates(withVars(ap.wikitext)).find((x) => x.params.skill != null || x.params.champion != null);
    if (!t) continue;
    // "{{{{{1|WR Ability data}}}|Orb of Deception|..." – the ability name is the first positional
    const a = abilityFrom({ ...t, positional: t.positional, params: { name: t.positional[0], ...t.params } }, name);
    if (a) abilities.push(a);
  }
  for (const t of findTemplates(page).filter((t) => /^ability$/i.test(t.name))) {
    const a = abilityFrom(t, name);
    if (a) abilities.push(a);
  }
  const order = { P: 0, Q: 1, W: 2, E: 3, R: 4, '?': 5 };
  abilities.sort((a, b) => order[a.key] - order[b.key]);
  if (abilities.some((a) => a.key !== '?')) abilities.splice(0, abilities.length, ...abilities.filter((a) => a.key !== '?'));
  const { date: buildDate, builds } = buildsFrom(page);
  const s = d.stats ?? {};
  champions.push({
    id, name,
    title: d.title ?? '',
    classes: list(d.herotype),
    roles: list(d.role),
    positions: list(d.position),
    rangeType: d.rangetype ?? '',
    adaptive: d.adaptivetype ?? '',
    resource: d.resource ?? '',
    ratings: { damage: d.damage ?? 0, toughness: d.toughness ?? 0, utility: d.utility ?? 0, difficulty: d.difficulty ?? 0 },
    stats: cleanStats(s, name),
    estimatedStats: estimatedStats(s, name),
    released: d.date || undefined,
    patch: d.patch || undefined,
    price: { bm: d.bm, wc: d.wc },
    icon: image(`${name} OriginalSquare WR.png`, 'champions', name, 120),
    splash: image(`${name} OriginalLoading WR.png`, 'splash', name, 360),
    abilities,
    buildDate,
    builds,
  });
}
const withoutData = roster.filter((r) => !champData[r] && !champions.some((c) => c.name.startsWith(r)));

// --- Items ------------------------------------------------------------------------------
console.log('Items…');
const itemData = await module('Module:WRItemData/data');
const STAT_NAMES = {
  ad: 'Attack Damage', ap: 'Ability Power', as: 'Attack Speed', crit: 'Critical Rate', hp: 'Health', mana: 'Mana',
  armor: 'Armor', mr: 'Magic Resist', ah: 'Ability Haste', ms: 'Move Speed', msflat: 'Move Speed', mp5: 'Mana Regen',
  hp5: 'Health Regen', pvamp: 'Physical Vamp', omnivamp: 'Omnivamp', mpen: 'Magic Pen', mpenflat: 'Magic Pen',
  armpen: 'Armor Pen', armpenflat: 'Armor Pen', lifesteal: 'Life Steal', tenacity: 'Tenacity', hsp: 'Heal & Shield Power',
};
const PERCENT = new Set(['as', 'crit', 'ms', 'pvamp', 'omnivamp', 'mpen', 'armpen', 'lifesteal', 'tenacity', 'hsp']);
// An upgraded item (e.g. tier-3 boots) writes "=>Gluttonous Greaves" for a stat or effect it keeps from that item.
const inherit = (field, key, v, depth = 0) => {
  const m = typeof v === 'string' && v.match(/^=>\s*(.+)$/);
  if (!m || depth >= 5) return v;
  const from = itemData[m[1].trim()];
  return inherit(field, key, field ? from?.[field]?.[key] : from?.[key], depth + 1);
};
const items = [];
for (const [name, it] of Object.entries(itemData)) {
  if (it.modes && !it.modes.classic && it.modes.classic !== undefined) continue;
  const type = (it.type ?? [])[0] ?? null;
  const tier = it.tier ?? null;
  if (type === 'Enchantment') continue; // boot enchantments left the game in patch 7.2
  const category = type === 'Boots' ? 'boots' : type === 'Trinket' ? 'trinket'
    : tier === 1 ? 'basic' : tier === 2 ? 'epic' : 'legendary';
  const effects = Object.entries(it.effects ?? {}).map(([k, e]) => [k, inherit('effects', k, e)]).filter(([, e]) => e && typeof e === 'object').map(([k, e]) => ({
    kind: k.startsWith('act') ? 'Active' : 'Passive',
    name: clean(e.name ?? ''),
    unique: !!e.unique,
    text: [e.description, e.description2, e.description3].map(clean).filter(Boolean).join('\n'),
    cooldown: e.cd ? clean(String(e.cd)) : undefined,
  }));
  items.push({
    id: slug(name), name, category, tier,
    menu: Object.entries(it.menu ?? {}).filter(([, v]) => v).map(([k]) => k),
    stats: Object.entries(it.stats ?? {}).map(([k, v]) => ({ key: k, label: STAT_NAMES[k] ?? k, value: inherit('stats', k, v), percent: PERCENT.has(k) }))
      .filter((st) => typeof st.value === 'number'),
    effects,
    recipe: it.recipe ?? [],
    cost: typeof inherit(null, 'buy', it.buy) === 'number' ? inherit(null, 'buy', it.buy) : null,
    limit: it.limit ? clean(it.limit) : undefined,
    icon: image(`${name} WR item.png`, 'items', name, 64),
  });
}
for (const it of items) it.buildsInto = items.filter((o) => o.recipe.includes(it.name)).map((o) => o.name);
items.sort((a, b) => a.name.localeCompare(b.name));

// --- Summoner spells ------------------------------------------------------------------------
console.log('Spells…');
const spellData = await module('Module:SpellDataWR/data');
const spells = Object.entries(spellData)
  .filter(([, s]) => !s.removed && s.maps?.wr !== false)
  .map(([name, s]) => ({
    id: slug(name), name: s.disp_name ?? name,
    cooldown: s.cooldown ? Number(s.cooldown) || s.cooldown : undefined,
    effect: [s.effect, s.effect2].map(clean).filter(Boolean).join('\n'),
    icon: image(`${name}.png`, 'spells', name, 64),
  }));

// --- Runes ------------------------------------------------------------------------------------
console.log('Runes…');
const PATHS = ['Keystone', 'Domination', 'Precision', 'Resolve', 'Inspiration'];
const pathPages = await wiki.getPages(PATHS.map((p) => `Template:WR rune path infobox/${p}`));
const runeSlots = [];
for (const p of PATHS) {
  const t = findTemplates(pathPages.get(`Template:WR rune path infobox/${p}`)?.wikitext ?? '')[0];
  if (!t) continue;
  for (let i = 1; t.params[`slot${i}`]; i++) {
    for (const r of splitTop(t.params[`slot${i}`].replace(/<!--[\s\S]*?-->/g, ''), ',').map((x) => x.trim()).filter(Boolean)) {
      runeSlots.push({ name: r, path: p, slot: p === 'Keystone' ? 'Keystone' : clean(t.params[`name${i}`] ?? `Slot ${i}`), row: i });
    }
  }
}
const runePages = await wiki.getPages(runeSlots.map((r) => `Template:WR Rune data ${r.name}`));
const runes = runeSlots.map((r) => {
  const t = findTemplates(withVars(runePages.get(`Template:WR Rune data ${r.name}`)?.wikitext ?? '')).find((x) => x.params.description != null);
  return {
    id: slug(r.name), name: r.name, path: r.path, slot: r.slot, row: r.row,
    description: t ? ['description', 'description2', 'description3'].map((k) => clean(t.params[k]).replace(/^(Passive:\s*){2,}/, 'Passive: ')).filter(Boolean).join('\n') : '',
    icon: image(`${r.name.replace(/:/g, '-')} WR rune.png`, 'runes', r.name, 64),
  };
});

// --- Write ----------------------------------------------------------------------------------------
const write = (f, v) => fs.writeFileSync(path.join(OUT, f), JSON.stringify(v, null, 1));
write('champions.json', champions);
write('items.json', items);
write('spells.json', spells);
write('runes.json', runes);
write('meta.json', {
  source: 'https://wiki.leagueoflegends.com/en-us/Wild_Rift',
  scraped: new Date().toISOString().slice(0, 10),
  withoutData,
  counts: { champions: champions.length, items: items.length, runes: runes.length, spells: spells.length },
});
fs.mkdirSync('scripts/.cache/wildrift', { recursive: true });
fs.writeFileSync('scripts/.cache/wildrift/images-needed.json', JSON.stringify(images));

const noAb = champions.filter((c) => c.abilities.length < 4).map((c) => c.name);
console.log(`Done: ${champions.length} champions (${noAb.length} with < 4 abilities: ${noAb.join(', ')}), ${items.length} items, ${runes.length} runes, ${spells.length} spells, ${images.length} images.`);
console.log(`Roster champions without wiki data: ${withoutData.join(', ') || 'none'}`);
if (unknownTemplates.size) console.log('Unhandled templates:', [...unknownTemplates].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => `${k}×${v}`).join(', '));
