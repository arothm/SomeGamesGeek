// Builds the League of Legends (PC) data: src/games/lol/data/*.json and the icons in public/img/lol.
//
//   npm run data:lol                 use what is cached; a new patch's official data is fetched by itself
//   npm run data:lol -- --refresh    also fetch the wiki pages again (do this after a patch)
//
// Sources:
//   Data Dragon (Riot's public static data)     roster, names, tips, items on sale, runes, spells, all images
//   League of Legends Wiki, MediaWiki API       lanes, per-level attack damage, ability numbers and full texts,
//     (throttled, cached in scripts/.cache/lol)   item effects, crowd control
// No win rates, tiers or builds: neither source has them. Splash art is not downloaded; see splashUrl in data.ts.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { createWiki, UA } from './lib/wiki.mjs';
import { parseLuaTable } from './lib/lua-table.mjs';
import { createRenderer, evaluate, fields, preamble } from './lib/lol-wikitext.mjs';
import { amount, crowdControl, numbers, plain, slug, TOKEN } from './lib/lol-text.mjs';

const OUT = 'src/games/lol/data';
const PUBLIC = 'public';
const IMG = '/img/lol';
const CACHE = 'scripts/.cache/lol';
const DD = 'https://ddragon.leagueoflegends.com';
if (process.argv.includes('--refresh')) fs.rmSync(`${CACHE}/wiki`, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// --- Downloads ----------------------------------------------------------------------------------------
async function download(url, file) {
  if (fs.existsSync(file)) return fs.readFileSync(file);
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, buf);
      return buf;
    }
    if ((res.status !== 429 && res.status < 500) || attempt >= 4) throw new Error(`HTTP ${res.status}: ${url}`);
    await new Promise((r) => setTimeout(r, 3000 * attempt));
  }
}
const versions = await (await fetch(`${DD}/api/versions.json`, { headers: { 'User-Agent': UA } })).json();
const VERSION = versions[0];
const [season, minor] = VERSION.split('.').map(Number);
const PATCH = `${season + 10}.${String(minor).padStart(2, '0')}`; // data version 16.x is the game's patch 26.x
console.log(`Data version ${VERSION} (patch ${PATCH})`);
const dd = async (name) => JSON.parse(await download(`${DD}/cdn/${VERSION}/data/en_US/${name}.json`, `${CACHE}/dd/${VERSION}/${name}.json`));
const ddChampions = (await dd('championFull')).data;
const ddItems = (await dd('item')).data;
const ddRunes = await dd('runesReforged');
const ddSpells = (await dd('summoner')).data;

const images = new Map(); // site path → { url, size }
/** Queue an image and return its path on the site. */
function image(kind, name, url, size) {
  const dest = `${IMG}/${kind}/${name}.webp`;
  images.set(dest, { url: `${DD}/cdn/${url}`, size });
  return dest;
}

// --- Wiki ---------------------------------------------------------------------------------------------------
const wiki = createWiki('https://wiki.leagueoflegends.com/en-us/api.php', `${CACHE}/wiki`);
const module = async (title) => {
  const p = await wiki.getPage(title);
  if (!p) throw new Error(`missing ${title}`);
  return parseLuaTable(p.wikitext);
};
const champData = await module('Module:ChampionData/data');
const itemData = await module('Module:ItemData/data');
const spellData = await module('Module:SpellData/data');
await wiki.getPages(['Template:Tip data/Adaptive damage']);

const champStat = (name, key) => {
  const s = champData[name]?.stats ?? {};
  if (key === 'crit_base') return s.crit_base ?? 200;
  if (key === 'windup') return s.attack_cast_time && s.attack_total_time ? s.attack_cast_time / s.attack_total_time : 0.3 + (s.attack_delay_offset ?? 0);
  return s[key];
};
const render = createRenderer({
  champStat,
  itemStat: (name, key) => itemData[name]?.stats?.[key],
  page: (title) => wiki.readCached(`Template:${title[0].toUpperCase()}${title.slice(1)}`)?.wikitext,
});
const notes = []; // differences between the sources, for the report

// --- Champions --------------------------------------------------------------------------------------------------
console.log('Champions…');
const SLOTS = [['P', 'skill_i'], ['Q', 'skill_q'], ['W', 'skill_w'], ['E', 'skill_e'], ['R', 'skill_r']];
const wikiChampion = new Map(Object.entries(champData).map(([name, d]) => [String(d.id), { name, d }]));
// These two have a second entry (their other form) under the same id.
for (const name of ['Kled', 'Gnar']) wikiChampion.set(String(champData[name].id), { name, d: champData[name] });
const skillPage = (champ, skill) => `Template:Data ${champ}/${skill}`;
const skillPages = await wiki.getPages(Object.values(ddChampions).flatMap((c) => {
  const w = wikiChampion.get(c.key);
  return w ? SLOTS.flatMap(([, k]) => [].concat(w.d[k] ?? []).map((s) => skillPage(w.name, s))) : [];
}));

const TYPES = [['physical', /physical/i], ['magic', /magic/i], ['true', /true/i]];
const ccLog = [];

/** One ability (or one form of it) from its wiki data page. */
function abilityFrom(page, slot, champ) {
  const f = fields(page.wikitext);
  const ctx = { ranks: slot === 'R' ? 3 : 5, vars: new Map() };
  render.text(preamble(page.wikitext), ctx);
  const get = (k) => (f[k] ? render.text(f[k], ctx) : '');
  const name = get('disp_name') || get('name') || page.title.replace(/^Template:Data [^/]+\//, '');
  const numbered = (k) => Object.keys(f).filter((x) => new RegExp(`^${k}\\d*$`).test(x)).sort((a, b) => (+a.slice(k.length) || 1) - (+b.slice(k.length) || 1));
  const description = numbered('description').map(get).filter(Boolean).join('\n');
  const scaling = numbered('leveling').flatMap((k) => get(k).split(/;\s+|\n/)).map((x) => x.replace(/;$/, '').trim()).filter(Boolean)
    .map((x) => x.match(/^([^:]+):\s*(.+)$/)).filter(Boolean).map((m) => amount(m[1].trim(), m[2].trim()));
  const cdKey = ['cooldown', 'static', 'recharge'].find((k) => get(k));
  const cd = cdKey && get(cdKey);
  const costType = get('costtype').replace(/\b(Mana|Energy|Health|Charge|Ammo|Current|Maximum)\b/g, (x) => x.toLowerCase());
  const cost = get('cost');
  const range = get('target range') || get('range') || undefined;
  const ranges = (range?.match(/\d[\d.]*/g) ?? []).map(Number);
  return {
    name, description,
    summary: numbered('blurb').map(get).filter((x) => x && !x.endsWith(':')).join('\n') || undefined, // "…his ability will be:" leads to a picture
    scaling,
    cooldown: cd || undefined,
    cooldowns: cd ? numbers(cd) ?? undefined : undefined,
    ...(cdKey === 'recharge' ? { recharge: true } : {}),
    cost: cost ? `${cost} ${costType}`.trim() : undefined,
    costs: cost ? numbers(cost) ?? undefined : undefined,
    range,
    reach: /global/i.test(range ?? '') ? 25000 : ranges.length ? Math.max(...ranges) : undefined,
    effectRadius: get('effect radius') || undefined,
    castTime: get('cast time') || undefined,
    targeting: get('targeting') || undefined,
    affects: get('affects') || undefined,
    damageTypes: TYPES.filter(([, re]) => re.test(get('damagetype'))).map(([t]) => t),
    cc: crowdControl(numbered('description').map((k) => render.text(f[k], { ...ctx, markTips: true })), champ, slot, name, ccLog),
  };
}

const LANES = { Top: 'Top', Jungle: 'Jungle', Middle: 'Mid', Bottom: 'Bot', Support: 'Support' };
const champions = [];
for (const c of Object.values(ddChampions).sort((a, b) => a.name.localeCompare(b.name))) {
  const w = wikiChampion.get(c.key);
  if (!w) throw new Error(`${c.name}: no wiki data`);
  const { name: wikiName, d } = w;
  const id = slug(c.name);
  const official = [
    { ...c.passive, icon: image('abilities', `${id}-p`, `${VERSION}/img/passive/${encodeURIComponent(c.passive.image.full)}`, 64) },
    ...c.spells.map((s, i) => ({ ...s, icon: image('abilities', `${id}-${'qwer'[i]}`, `${VERSION}/img/spell/${encodeURIComponent(s.image.full)}`, 64) })),
  ];
  const abilities = SLOTS.map(([key, list], i) => {
    const o = official[i];
    const name = o.name.trim().replace(/ \| /g, ' / ');
    const seen = new Set();
    // Several names in the wiki's list are the same page (icon variants): keep each page once.
    const forms = [].concat(d[list] ?? []).map((s) => skillPages.get(skillPage(wikiName, s))).filter((p) => p && !seen.has(p.title) && seen.add(p.title))
      .map((p) => abilityFrom(p, key, c.name)).filter((a) => a.description);
    const [main, ...others] = forms;
    if (!main) notes.push(`${c.name} ${key}: no ability page`);
    if (main?.cooldowns && !main.recharge && o.cooldown) {
      const a = main.cooldowns.length === 1 ? o.cooldown.map(() => main.cooldowns[0]) : main.cooldowns;
      if (a.join() !== o.cooldown.join()) notes.push(`${c.name} ${key} cooldown: wiki ${main.cooldown} / official ${o.cooldownBurn}`);
    }
    return {
      key,
      ...(main ?? { description: plain(o.description), scaling: [], damageTypes: [], cc: [] }),
      name, icon: o.icon, summary: plain(o.description),
      ...(others.length ? { formName: main.name, forms: others } : {}),
    };
  });
  const s = d.stats, b = c.stats;
  // Lanes: the client's own first, then others the champion is commonly played in.
  const lane = (l) => (l ?? []).map((p) => LANES[p]).filter(Boolean);
  const client = lane(d.client_positions);
  const lanes = [...new Set([...client, ...lane(d.external_positions)])];
  const mana = d.resource === 'Mana' || d.resource === 'Energy'; // both sources have leftover mana values on some others
  const tags = [...new Set((d.client_tags ?? []).map((t) => t.trim().replace(/^Aoe$/, 'AoE')))];
  champions.push({
    id, key: c.id, riotId: Number(c.key), name: c.name, title: c.title,
    classes: c.tags, roles: d.role ?? [], tags: tags.filter((t) => !/^(Physical|Magic|Mixed)$/.test(t)),
    lanes, mainLanes: client.length ? client : lanes.slice(0, 1),
    rangeType: d.rangetype, resource: d.resource === 'None' ? '' : d.resource,
    adaptive: d.adaptivetype,
    damageType: tags.includes('Mixed') ? 'Mixed' : d.adaptivetype,
    ratings: { damage: d.damage ?? 0, toughness: d.toughness ?? 0, control: d.control ?? 0, mobility: d.mobility ?? 0, utility: d.utility ?? 0, difficulty: d.difficulty ?? 0 },
    abilityReliance: d.style ?? null,
    stats: {
      hp: b.hp, hpLvl: b.hpperlevel, hp5: b.hpregen, hp5Lvl: b.hpregenperlevel,
      mp: mana ? b.mp : null, mpLvl: mana ? b.mpperlevel : null, mp5: mana ? b.mpregen : null, mp5Lvl: mana ? b.mpregenperlevel : null,
      armor: b.armor, armorLvl: b.armorperlevel, mr: b.spellblock, mrLvl: b.spellblockperlevel,
      // The official file has 0 attack damage per level for everyone, so that one comes from the wiki.
      ad: b.attackdamage, adLvl: b.attackdamageperlevel || s.dam_lvl, as: b.attackspeed, asLvl: s.as_lvl ?? b.attackspeedperlevel, asRatio: +(s.as_ratio ?? b.attackspeed).toFixed(3),
      range: s.range ?? b.attackrange, ms: s.ms ?? b.movespeed,
    },
    cc: [...new Set(abilities.flatMap((a) => [a, ...(a.forms ?? [])]).flatMap((a) => a.cc))],
    allyTips: c.allytips.map(plain).filter(Boolean), enemyTips: c.enemytips.map(plain).filter(Boolean),
    released: d.date, changed: /^V\d/.test(d.changes ?? '') ? d.changes.slice(1) : undefined,
    icon: image('champions', id, `${VERSION}/img/champion/${encodeURIComponent(c.image.full)}`, 96),
    abilities,
  });
}

// --- Items -----------------------------------------------------------------------------------------------------------
console.log('Items…');
const STAT = {
  'Attack Damage': 'ad', 'Ability Power': 'ap', 'Attack Speed': 'as', 'Critical Strike Chance': 'crit', 'Critical Strike Damage': 'critdamage', Health: 'hp', Mana: 'mana', Armor: 'armor',
  'Magic Resist': 'mr', 'Ability Haste': 'ah', 'Move Speed': 'ms', 'Base Health Regen': 'hp5', 'Base Mana Regen': 'mp5', 'Life Steal': 'lifesteal', Omnivamp: 'omnivamp', Lethality: 'lethality',
  'Armor Penetration': 'armpen', 'Magic Penetration': 'mpen', Tenacity: 'tenacity', 'Heal and Shield Power': 'hsp', 'Gold Per 10 Seconds': 'gp10',
};
const LABEL = Object.fromEntries(Object.entries(STAT).map(([label, key]) => [key, label]));
const WIKI_STAT = { msflat: 'ms', mpenflat: 'mpen', hp5flat: 'hp5' };
const WIKI_PERCENT = new Set(['as', 'crit', 'critdamage', 'ms', 'hp5', 'mp5', 'lifesteal', 'omnivamp', 'armpen', 'mpen', 'tenacity', 'hsp']);
const wikiItem = (id) => Object.values(itemData).find((d) => d.id === Number(id));
/** Follow "=>Other Item" values (an upgrade that keeps the other item's value). */
const inherit = (v, get, depth = 0) => {
  const m = typeof v === 'string' && v.match(/^=>\s*(.+)$/);
  return m && depth < 6 ? inherit(get(itemData[m[1].trim()] ?? {}), get, depth + 1) : v;
};
const onRift = ([id, i]) => {
  if (!i.maps['11'] || !i.gold.purchasable || i.hideFromAll || Number(id) > 9999) return false;
  // Some other-mode items (Guardian's items, Cappa Juice, spare jungle pets) are also flagged for this map.
  return !!inherit(wikiItem(id)?.modes, (x) => x.modes)?.['classic sr 5v5'];
};
const sold = Object.entries(ddItems).filter(onRift).sort((a, b) => a[1].name.localeCompare(b[1].name));
const soldIds = new Set(sold.map(([id]) => Number(id)));

function statsOf(id, w) {
  const official = (ddItems[id].description.match(/<stats>([\s\S]*?)<\/stats>/)?.[1] ?? '').split('<br>').map((l) => plain(l).match(/^([\d.]+)(%?) (.+)$/)).filter(Boolean)
    .map((m) => ({ key: STAT[m[3]] ?? slug(m[3]), label: m[3], value: Number(m[1]), percent: !!m[2] }));
  const fromWiki = Object.keys(w?.stats ?? {}).map((k) => {
    const raw = inherit(w.stats[k], (x) => x.stats?.[k]);
    const key = WIKI_STAT[k] ?? k;
    return { key, label: LABEL[key] ?? key, value: typeof raw === 'number' ? raw : evaluate(render.text(raw, {})), percent: WIKI_PERCENT.has(k) };
  }).filter((s) => Number.isFinite(s.value) && s.key !== 'spec');
  const flat = (l) => l.map((s) => `${s.key} ${s.value}${s.percent ? '%' : ''}`).sort().join(', ');
  if (official.length && flat(official) !== flat(fromWiki)) notes.push(`${ddItems[id].name} stats: official ${flat(official)} / wiki ${flat(fromWiki)}`);
  // The official list leaves out Doran's Shield's flat health regeneration.
  return official.length ? [...official, ...fromWiki.filter((s) => !official.some((o) => o.key === s.key))] : fromWiki;
}
function effectsOf(id, w) {
  const vars = new Map();
  const t = (v) => render.text(String(v), { vars });
  const out = [];
  for (const [k, raw] of Object.entries(w?.effects ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
    const e = inherit(raw, (x) => x.effects?.[k]);
    if (!e) continue;
    const kind = k.startsWith('pass') ? 'Passive' : k === 'consume' ? 'Consume' : 'Active';
    const text = (typeof e === 'string' ? [e] : [e.description, e.description2, e.description3]).map((v) => (v ? t(v) : '')).filter(Boolean).join('\n');
    if (!text) continue;
    const cd = [e.cd, e.recharge].map((v) => (v == null ? '' : t(v))).find(Boolean);
    out.push({
      kind, name: e.name ? t(e.name) : '', text,
      ...(cd ? { cooldown: cd } : {}), ...(e.range ? { range: t(e.range) } : {}), ...(e.charges ? { charges: t(e.charges) } : {}),
    });
  }
  if (!out.length) {
    const text = plain(ddItems[id].description.replace(/<stats>[\s\S]*?<\/stats>/, ''));
    if (text && !TOKEN.test(text)) out.push({ kind: 'Passive', name: '', text });
  }
  return out;
}
/** What an item does beyond its stats, for the matchup advice. */
const TRAITS = [
  ['antiheal', /Grievous Wounds/i],
  ['stasis', /\bin stasis\b/i],
  ['spellshield', /spell shield/i],
  ['cleanse', /(removes?|cleans\w+)[^.]*(crowd control|disables|debuffs?)/i],
  ['shield', /\b(gain|grant|give|form|provide|become|convert)[^.]*(?<!spell )\bshield\b(?! power)/i],
  ['antishield', /reduc\w+ (any|all)[^.]*\bshields\b/i],
  ['armor-shred', /\barmor reduction|reduc\w* (their|the target's) armor/i],
  ['mr-shred', /magic resistance reduction|reduc\w* (their|the target's) magic resist/i],
  ['slow', /\bslow(s|ing|ed)?\b[^.]*\bby \d/i],
  ['execute', /\bexecut[^.]*champion|champion[^.]*\bexecut/i],
  ['on-hit', /on-hit/i],
  ['revive', /resurrect|revive/i],
];
const categoryOf = (w) => {
  const types = [].concat(inherit(w.type, (x) => x.type) ?? []);
  if (types.includes('Boots')) return 'boots';
  if (types.includes('Trinket')) return 'trinket';
  if (types.includes('Consumable') || types.includes('Potion')) return 'consumable';
  if (types.includes('Starter')) return 'starter';
  return types.includes('Legendary') ? 'legendary' : types.includes('Epic') ? 'epic' : 'basic';
};
/** Items that turn into another one by themselves once stacked: Archangel's Staff, Manamune, Winter's Approach, Whispering Circlet. */
const EVOLVES = { 3003: 3040, 3004: 3042, 3119: 3121, 2526: 2530 };
const itemImage = (id, name) => image('items', slug(name), `${VERSION}/img/item/${id}.png`, 64);
const items = [];
for (const [sid, i] of sold) {
  const id = Number(sid);
  const w = wikiItem(id);
  const category = categoryOf(w);
  // Quest rewards replace another item for free. The support ones come from steps that aren't sold (Runic Compass,
  // Bounty of Worlds), so go down to the one that is.
  let from = (i.from ?? []).map(Number);
  let upgradeOf;
  if (i.gold.base === 0 && from.length === 1) {
    upgradeOf = from[0];
    while (!soldIds.has(upgradeOf)) {
      const next = ddItems[upgradeOf]?.from?.[0] ?? itemData[wikiItem(upgradeOf)?.recipe?.[0]]?.id;
      if (!next) throw new Error(`${i.name}: nothing on sale upgrades into it`);
      upgradeOf = Number(next);
    }
    from = [];
  }
  const effects = effectsOf(id, w);
  const all = effects.map((e) => e.text).join('\n');
  const evo = EVOLVES[id];
  items.push({
    id, slug: slug(i.name), name: i.name,
    category, tier: category === 'basic' || category === 'epic' ? 'component' : category,
    tags: i.tags,
    menu: Object.entries(inherit(w.menu, (x) => x.menu) ?? {}).filter(([, v]) => v).map(([k]) => k),
    summary: i.plaintext ? plain(i.plaintext) : undefined,
    stats: statsOf(id, w), effects,
    traits: TRAITS.filter(([, re]) => re.test(all)).map(([t]) => t),
    cost: i.gold.total, recipeCost: i.gold.base, sell: i.gold.sell,
    from, ...(upgradeOf ? { upgradeOf } : {}),
    ...(w.req ? { requirement: render.text(w.req, {}) } : {}),
    ...(w.limit ? { limit: render.text(w.limit, {}) } : {}),
    ...(w.itemlimit ? { group: [w.itemlimit, w.itemlimit2].filter(Boolean).map((x) => render.text(x, {})) } : {}),
    ...(i.requiredChampion ? { champion: slug(i.requiredChampion) } : {}),
    ...(evo ? { evolvesInto: { name: ddItems[evo].name, icon: itemImage(evo, ddItems[evo].name), stats: statsOf(evo, wikiItem(evo)), effects: effectsOf(evo, wikiItem(evo)) } } : {}),
    icon: itemImage(id, i.name),
  });
}
for (const it of items) it.into = items.filter((o) => o.from.includes(it.id) || o.upgradeOf === it.id).map((o) => o.id);

// --- Runes ---------------------------------------------------------------------------------------------------------------
console.log('Runes…');
const runePage = (name) => `Template:Rune data ${name === 'Jack Of All Trades' ? 'Jack of All Trades' : name}`;
const runePages = await wiki.getPages([...ddRunes.flatMap((t) => t.slots.flatMap((s) => s.runes.map((r) => runePage(r.name)))), 'Rune']);
const PATHS = {
  Precision: 'Improved attacks and sustained damage', Domination: 'Burst damage and target access', Sorcery: 'Empowered abilities and resource manipulation',
  Resolve: 'Durability and crowd control', Inspiration: 'Creative tools and rule bending',
};
const order = Object.keys(PATHS);
const paths = [...ddRunes].sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name)).map((t) => ({
  id: slug(t.name), riotId: t.id, name: t.name, about: PATHS[t.name] ?? '',
  icon: image('runes', `path-${slug(t.name)}`, `img/${t.icon}`, 48),
  slots: t.slots.map((s, row) => ({
    name: row === 0 ? 'Keystone' : `Slot ${row}`, row, keystone: row === 0,
    runes: s.runes.map((r) => {
      const page = runePages.get(runePage(r.name));
      if (!page) notes.push(`rune ${r.name}: no page`);
      const f = fields(page?.wikitext ?? '');
      const ctx = { vars: new Map() };
      render.text(preamble(page?.wikitext ?? ''), ctx);
      const full = ['description', 'description2', 'description3', 'description4'].map((k) => (f[k] ? render.text(f[k], ctx) : '')).filter(Boolean).join('\n');
      const cooldown = f.cooldown ? render.text(f.cooldown, ctx) : '';
      const official = plain(r.longDesc), short = plain(r.shortDesc);
      // A few official texts have unfilled values (@HealAmount@): use the wiki's for those.
      return {
        id: slug(r.name), riotId: r.id, name: r.name,
        summary: TOKEN.test(short) ? full.split('\n')[0] : short,
        description: TOKEN.test(official) ? full : official,
        ...(full && !TOKEN.test(official) ? { details: full } : {}),
        ...(cooldown ? { cooldown } : {}),
        icon: image('runes', slug(r.name), `img/${r.icon}`, 64),
      };
    }),
  })),
}));
// Stat shards aren't in the official file: the wiki's rune page has the table, and the official icons still exist.
const SHARDS = {
  'Adaptive Force': 'StatModsAdaptiveForceIcon', 'Attack Speed': 'StatModsAttackSpeedIcon', 'Cooldown Reduction': 'StatModsCDRScalingIcon', 'Movement Speed': 'StatModsMovementSpeedIcon',
  'Health Scaling': 'StatModsHealthPlusIcon', Health: 'StatModsHealthScalingIcon', 'Tenacity and Slow Resist': 'StatModsTenacityIcon',
};
const shardTable = runePages.get('Rune').wikitext.split('=== Shards ===')[1].split('\n|}')[0];
const shards = shardTable.split(/^\|-$/m).slice(1).map((row, i) => ({
  name: row.match(/\{\{sbc\|([^}]+)\}\}/)[1], row: i + 1,
  options: [...row.matchAll(/^\|\s*\[\[File:Rune shard ([^|]+?)\.png[^\]]*\]\]\s*<br\s*\/?>(.+)$/gm)].map((m) => ({
    id: slug(m[1]), name: m[1] === 'Cooldown Reduction' ? 'Ability Haste' : m[1],
    text: render.text(m[2], {}).replace(/^[a-z]/, (c) => c.toUpperCase()),
    icon: image('runes', `shard-${slug(m[1])}`, `img/perk-images/StatMods/${SHARDS[m[1]]}.png`, 48),
  })),
}));

// --- Summoner spells ---------------------------------------------------------------------------------------------------------
console.log('Spells…');
const spells = Object.values(ddSpells).filter((s) => s.modes.includes('CLASSIC')).sort((a, b) => a.name.localeCompare(b.name)).map((s) => {
  const w = spellData[s.name];
  return {
    id: slug(s.name), key: s.id, name: s.name, cooldown: s.cooldown[0], level: s.summonerLevel,
    ...(w?.recharge ? { recharge: Number(w.recharge), charges: Number(w.charges) } : {}),
    range: w?.range ? render.text(w.range, {}).replace(/ \(Quick cast\)/, '') : undefined,
    summary: plain(s.description),
    effect: [w?.effect, w?.effect2].map((v) => (v ? render.text(v, {}) : '')).filter(Boolean).join('\n') || plain(s.description),
    icon: image('spells', slug(s.name), `${VERSION}/img/spell/${s.image.full}`, 64),
  };
});

// --- Images ----------------------------------------------------------------------------------------------------------------------
console.log(`Images (${images.size})…`);
const queue = [...images];
await Promise.all(Array.from({ length: 5 }, async () => {
  for (let job; (job = queue.pop());) {
    const [dest, { url, size }] = job;
    const file = path.join(PUBLIC, dest);
    // Raw files are cached per data version, so a new patch picks up changed art.
    const raw = path.join(CACHE, 'img', url.slice(DD.length + 5).replace(/[^\w.-]+/g, '_'));
    if (fs.existsSync(file) && fs.existsSync(raw) && fs.statSync(file).mtimeMs >= fs.statSync(raw).mtimeMs) continue;
    const buf = await download(url, raw);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await sharp(buf).resize(size, size, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82, effort: 6 }).toFile(file);
  }
}));
// Icons of things that left the game.
for (const kind of fs.readdirSync(path.join(PUBLIC, IMG))) {
  for (const f of fs.readdirSync(path.join(PUBLIC, IMG, kind))) if (!images.has(`${IMG}/${kind}/${f}`)) fs.rmSync(path.join(PUBLIC, IMG, kind, f));
}

// --- Checks ------------------------------------------------------------------------------------------------------------------------
const problems = [];
const walk = (v, at) => {
  if (typeof v === 'string') {
    if (TOKEN.test(v)) problems.push(`leftover markup at ${at}: "${v.match(TOKEN)[0]}" in "${v.slice(0, 140)}"`);
  } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${at}.${x?.id ?? x?.key ?? k}`);
};
walk({ champions, items, paths, shards, spells }, '');
for (const c of champions) {
  if (c.abilities.length !== 5 || c.abilities.some((a) => !a.description || !a.name)) problems.push(`${c.name}: abilities incomplete`);
  if (!c.lanes.length) problems.push(`${c.name}: no lane`);
  if (Object.values(c.stats).some((v) => v === undefined || Number.isNaN(v))) problems.push(`${c.name}: stat missing`);
}
if (new Set(items.map((i) => i.slug)).size !== items.length) problems.push('duplicate item names');
for (const i of items) for (const x of [...i.from, ...i.into, i.upgradeOf].filter(Boolean)) if (!soldIds.has(x)) problems.push(`${i.name}: unknown item ${x}`);
for (const f of images.keys()) if (!fs.existsSync(path.join(PUBLIC, f))) problems.push(`missing image ${f}`);

// --- Write ----------------------------------------------------------------------------------------------------------------------------
const write = (f, v, indent = 1) => fs.writeFileSync(path.join(OUT, f), JSON.stringify(v, null, indent)
  .replace(/\[[\d\s,.-]+\]/g, (m) => m.replace(/\s+/g, ''))); // lists of numbers on one line
write('champions.json', champions);
write('items.json', items);
write('runes.json', { paths, shards });
write('spells.json', spells);
write('image-sources.json', { base: '', local: [...images.keys()].sort(), remote: {} }, 0);
const runeCount = paths.flatMap((p) => p.slots.flatMap((s) => s.runes)).length;
write('meta.json', {
  patch: PATCH, version: VERSION, updated: new Date().toISOString().slice(0, 10),
  counts: { champions: champions.length, items: items.length, runes: runeCount, shards: shards.flatMap((s) => s.options).length, spells: spells.length, images: images.size },
});
fs.writeFileSync(`${CACHE}/report.txt`, [...notes, '', ...ccLog].join('\n'));

console.log(`Done: ${champions.length} champions, ${items.length} items, ${runeCount} runes, ${spells.length} spells, ${images.size} images.`);
console.log(`${notes.length} differences between the sources, and every crowd control match, are in ${CACHE}/report.txt`);
if (render.unknown.size) console.log('Unhandled templates:', [...render.unknown].map(([k, v]) => `${k}×${v}`).join(', '));
if (problems.length) {
  console.error(`${problems.length} problem(s):\n${problems.slice(0, 40).join('\n')}`);
  process.exitCode = 1;
}
