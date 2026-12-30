// Reads Forge Master game data (items, weapons, pets, mounts, skills, substats and the battle rules)
// from forgemaster.pro's public data pages and writes src/games/forgemaster/data/game.json.
//
//   node scripts/scrape-forgemaster.mjs            # pages older than 24 h are fetched again
//   node scripts/scrape-forgemaster.mjs --cached   # use cached pages whatever their age
//
// Etiquette: one request every 2.5 s with an honest User-Agent, cached in scripts/.cache/fmpro.
// Only game facts are kept (numbers, names, rules). Player and clan pages are never requested, and
// usage counts are kept only as anonymous totals ("9 of 28 server #1s"). The site's art is not copied.
import fs from 'node:fs';
import { createFetcher } from './lib/fmpro-fetch.mjs';

const OUT = 'src/games/forgemaster/data/game.json';
const cachedOnly = process.argv.includes('--cached');
const get = createFetcher('scripts/.cache/fmpro', { maxAgeHours: cachedOnly ? Infinity : 24 });

const problems = [];

// --- HTML helpers ---------------------------------------------------------------------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#x27': "'", '#39': "'" };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
  if (ENT[e.toLowerCase()] != null) return ENT[e.toLowerCase()];
  if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1));
  return m;
});
const text = (h) => decode(h.replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, '').replace(/<br\s*\/?>/g, ' ')
  .replace(/<\/?(div|p|li|td|th|tr|h\d|section|summary|details|ul|ol|table|b|small)[^>]*>/g, ' ').replace(/<[^>]+>/g, ''))
  .replace(/\s+/g, ' ').replace(/ ([.,:;])/g, '$1').trim();
const main = (h) => h.slice(h.indexOf('<main'), h.lastIndexOf('</main>'));
const num = (s) => {
  if (s == null) return null;
  const m = String(s).replace(/,/g, '').match(/-?[\d.]+(e[+-]?\d+)?\s*([kmbtq])?/i);
  if (!m) return null;
  const mult = { k: 1e3, m: 1e6, b: 1e9, t: 1e12, q: 1e15 }[m[2]?.toLowerCase()] ?? 1;
  return +m[0].replace(/[kmbtq\s]/gi, '') * mult;
};

/** Every <table> on a page: header texts and rows of cells ({ t: text, v: data-v value }). */
function tables(html) {
  return [...html.matchAll(/<table[\s\S]*?<\/table>/g)].map(([t]) => {
    const head = [...(t.match(/<thead[\s\S]*?<\/thead>/)?.[0] ?? '').matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((m) => text(m[1]));
    const body = t.match(/<tbody[\s\S]*?<\/tbody>/)?.[0] ?? t;
    const rows = [...body.matchAll(/<tr[\s\S]*?<\/tr>/g)].map(([r]) =>
      [...r.matchAll(/<(td|th)([^>]*)>([\s\S]*?)<\/\1>/g)].map((c) => {
        const v = c[2].match(/data-v="([^"]*)"/)?.[1];
        return { t: text(c[3]), v: v != null && v !== '' && !isNaN(+v) ? +v : null, html: c[3] };
      }));
    return { head, rows };
  });
}
const findTable = (html, ...cols) => tables(html).find((t) => cols.every((c) => t.head.some((h) => h.toLowerCase() === c.toLowerCase())));
/** The index of a column, by any of the names it has had. A missing one is a problem, never a silent gap. */
const col = (t, ...names) => {
  const i = t.head.findIndex((h) => names.some((n) => h.toLowerCase() === n.toLowerCase()));
  if (i < 0) { const m = `column not found: ${names.join(' / ')} in ${t.head.join(', ')}`; if (!problems.includes(m)) problems.push(m); }
  return i;
};
/** A column only some tables have (a buff skill gives Damage or Health, not always both). */
const colIf = (t, name) => t.head.findIndex((h) => h.toLowerCase() === name.toLowerCase());
const cellNum = (c) => (c == null ? null : c.v ?? num(c.t));
const slug = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** "Used by 9 of 28" style anonymous counts from a "What the server #1s use" list. */
const usage = (html, kind) => {
  const m = text(main(html)).match(/What the server #1s use #?\s*Equipped, out of (\d+) #1s\.(.*?)(\d+ others|Note|Our reading)/);
  if (!m) return { of: 0, used: {} };
  const used = {};
  for (const u of m[2].matchAll(/([A-Z][A-Za-z' &-]+?)\s*(\d+) of \d+/g)) used[slug(u[1])] = +u[2];
  return { of: +m[1], used, kind };
};

const RARITIES = ['Common', 'Rare', 'Epic', 'Legendary', 'Ultimate', 'Mythic', 'Heroic', 'Infinite', 'Eternal'];
const AGES = ['Primitive', 'Medieval', 'Early-Modern', 'Modern', 'Space', 'Interstellar', 'Multiverse', 'Quantum', 'Underworld', 'Divine', 'Heroic', 'Infinite', 'Eternal'];
const SLOTS = ['Weapon', 'Helmet', 'Armour', 'Gloves', 'Necklace', 'Ring', 'Shoes', 'Belt'];

// --- Items (and weapons' combat values) ---------------------------------------------------
const itemHtml = await get('forge/item-stats.html');
const items = [];
for (const m of itemHtml.matchAll(/id="item-(\d+)-([a-z]+)-(\d+)" data-tip="([^"]*)"/g)) {
  const [, age, , , tipRaw] = m;
  const tip = decode(tipRaw);
  const parts = tip.split(/\s+[^\w\s(&'.,-]\s+/);
  const name = parts[0];
  const slot = SLOTS.find((s) => parts.includes(s));
  const dmg = tip.match(/Damage ([\d.,]+[kmbtq]?)/);
  const hp = tip.match(/Health ([\d.,]+[kmbtq]?)/);
  if (!slot) problems.push(`item without slot: ${tip}`);
  items.push({
    id: slug(name), name, slot: slot?.toLowerCase(), age: +age,
    damage: dmg ? num(dmg[1]) : 0, health: hp ? num(hp[1]) : 0,
    ...(slot === 'Weapon' ? { kind: parts.includes('Ranged') ? 'ranged' : 'melee' } : {}),
  });
}
const weaponHtml = await get('equipment/weapons.html');
const wt = findTable(weaponHtml, 'Weapon', 'Type', 'Range', 'Windup', 'Projectile');
for (const r of wt?.rows ?? []) {
  const name = r[col(wt, 'Weapon')].t;
  const it = items.find((i) => i.slot === 'weapon' && i.name === name);
  if (!it) { problems.push(`weapon not in items: ${name}`); continue; }
  const proj = r[col(wt, 'Projectile')].t.match(/speed ([\d.]+)/);
  it.range = cellNum(r[col(wt, 'Range')]);
  it.windup = cellNum(r[col(wt, 'Windup')]);
  // Flight time to full range: range ÷ projectile speed.
  it.flight = proj ? Math.round((it.range / +proj[1]) * 1000) / 1000 : 0;
}
// Every age is ×4 the one before (Primitive: 5 Damage, 40 Health at Lv 1). The tooltips round big
// numbers ("1.28k"), so each item keeps its share of its age's base and the exact value is rebuilt.
const ageBase = AGES.map((name, i) => ({ id: slug(name), name, damage: 5 * 4 ** i, health: 40 * 4 ** i }));
for (const it of items) {
  for (const k of ['damage', 'health']) {
    if (!it[k]) continue;
    const share = Math.round((it[k] / ageBase[it.age][k]) * 20) / 20;
    if (Math.abs(share * ageBase[it.age][k] - it[k]) / it[k] > 0.01) problems.push(`${it.name}: ${k} ${it[k]} is not a clean share of its age`);
    it[k] = share * ageBase[it.age][k];
  }
}

// --- Substats ---------------------------------------------------------------------------------
const subHtml = await get('stats/substats.html');
const st = findTable(subHtml, 'Substat', 'Min', 'Max');
const COMPOUND = new Set(['Melee Damage', 'Ranged Damage', 'Skill Damage']);
const substats = (st?.rows ?? []).map((r) => {
  const name = r[0].t;
  return { id: slug(name), name, min: cellNum(r[1]), max: cellNum(r[2]), layer: COMPOUND.has(name) ? 'compound' : 'add', affects: r[5]?.t ?? '' };
});
const subText = text(main(subHtml));
const perAge = subText.match(/Substats per gear piece, by age.*?((?:[A-Z][a-z-]+\d\s*){13})/)?.[1];
const gearSubCount = AGES.map((a) => +(perAge?.match(new RegExp(`${a}(\\d)`))?.[1] ?? (AGES.indexOf(a) >= 7 ? 2 : AGES.indexOf(a) >= 3 ? 1 : 0)));
const perRarity = subText.match(/Substats per pet or mount, by rarity.*?((?:[A-Z][a-z]+\d\s*){9})/)?.[1];
const petSubCount = RARITIES.map((r) => +(perRarity?.match(new RegExp(`${r}(\\d)`))?.[1] ?? (RARITIES.indexOf(r) >= 3 ? 2 : 1)));
// Attack speed steps: "1.5 s | +7.15%" …
const speedTable = findTable(subHtml, 'Time between hits', 'Attack Speed needed');
const speedSteps = (speedTable?.rows ?? []).map((r) => ({ interval: num(r[0].t), needs: r[1].t }));

// --- Pets -----------------------------------------------------------------------------------
const petHtml = await get('pets/pets.html');
const pt = findTable(petHtml, 'Pet', 'Rarity', 'Type');
const petUse = usage(petHtml, 'pets');
const pets = (pt?.rows ?? []).map((r) => {
  const name = r[col(pt, 'Pet')].t;
  return {
    id: slug(name), name, rarity: r[col(pt, 'Rarity')].t.toLowerCase(), type: r[col(pt, 'Type')].t.toLowerCase(),
    damage: cellNum(r[col(pt, 'Damage Lv 1', 'Dmg Lv 1')]), health: cellNum(r[col(pt, 'HP Lv 1')]),
    damage100: cellNum(r[col(pt, 'Damage Lv 100', 'Dmg Lv 100')]), health100: cellNum(r[col(pt, 'HP Lv 100')]),
    topUse: petUse.used[slug(name)] ?? 0,
  };
});

// --- Mounts ----------------------------------------------------------------------------------
const mountHtml = await get('mounts/');
const mt = findTable(mountHtml, 'Mount', 'Rarity', 'Damage (Lv 1)');
const mountUse = usage(mountHtml, 'mounts');
const mounts = (mt?.rows ?? []).map((r) => {
  const name = r[col(mt, 'Mount')].t;
  return {
    id: slug(name), name, rarity: r[col(mt, 'Rarity')].t.toLowerCase(),
    damage: cellNum(r[col(mt, 'Damage (Lv 1)')]), health: cellNum(r[col(mt, 'Health (Lv 1)')]),
    damage100: cellNum(r[col(mt, 'Damage (Lv 100)')]), health100: cellNum(r[col(mt, 'Health (Lv 100)')]),
    topUse: mountUse.used[slug(name)] ?? 0,
  };
});

// --- Skills ----------------------------------------------------------------------------------
const skillIndex = await get('skills/');
const sk = findTable(skillIndex, 'Skill', 'Rarity', 'Cooldown');
const skills = [];
for (const r of sk?.rows ?? []) {
  const name = r[col(sk, 'Skill')].t;
  const href = r[col(sk, 'Skill')].html.match(/href="([^"]+)"/)?.[1];
  const page = href ? await get(`skills/${href.replace(/^\.\.\/skills\//, '').replace(/^\.\//, '')}`) : '';
  const body = text(main(page));
  const lt = tables(page).find((t) => t.head[0] === 'Lv' && t.head.includes('Passive Damage'));
  const c = (h) => (lt ? col(lt, h) : -1);
  const levels = (lt?.rows ?? []).map((row) => ({
    damage: colIf(lt, 'Damage') >= 0 ? cellNum(row[colIf(lt, 'Damage')]) : 0,
    health: colIf(lt, 'Health') >= 0 ? cellNum(row[colIf(lt, 'Health')]) : 0,
    passiveDamage: cellNum(row[c('Passive Damage')]),
    passiveHealth: cellNum(row[c('Passive Health')]),
  }));
  if (levels.length !== 100) problems.push(`skill ${name}: ${levels.length} levels`);
  const desc = page.match(/Level 1<\/b><\/th><td>([\s\S]*?)<\/td>/)?.[1];
  const duration = r[col(sk, 'Duration')].t;
  const durationS = num(duration.match(/[\d.]+s/)?.[0]) ?? (body.match(/for (\d+) s(?:econds)?/)?.[1] ? +body.match(/for (\d+) s(?:econds)?/)[1] : 0);
  const hits = body.match(/Hits(.*?)(Users|Arena)/)?.[1]?.trim() ?? '';
  const arena = body.match(/About (\d+) casts in a 60 s fight, the first at ([\d.]+) s/);
  if (!desc) problems.push(`skill ${name}: no description`);
  const kind = /fight by your side/i.test(desc ?? '') ? 'summon' : /increase your (damage|health)/i.test(desc ?? '') ? 'buff' : 'damage';
  skills.push({
    id: slug(name), name, rarity: r[col(sk, 'Rarity')].t.toLowerCase(),
    cooldown: num(r[col(sk, 'Cooldown')].t), duration: kind === 'damage' ? 0 : durationS,
    kind, description: desc ? text(desc) : '',
    healsOnCast: /Heals you by that much on cast/.test(body),
    // Share of the skill's damage that lands on one target (Arrow Rain: 10 of 15 arrows).
    oneTarget: (() => { const m = hits.match(/(\d+) arrows.*?One target takes (\d+) at most/); return m ? +m[2] / +m[1] : 1; })(),
    firstCast: arena ? +arena[2] : 4,
    levels,
  });
}

// --- Rules (constants used by the simulator) -----------------------------------------------
const baseHtml = await get('stats/base-stats.html');
const bt = findTable(baseHtml, 'Damage', '10') ?? null;
const baseText = text(main(baseHtml));
const pvpText = text(main(await get('pvp/battles.html')));
const rule = (re, fallback, what) => {
  const m = re.exec(baseText + ' ' + pvpText);
  if (!m) problems.push(`rule not found: ${what} (using ${fallback})`);
  return m ? +m[1] : fallback;
};
const rules = {
  baseDamage: rule(/Damage (\d+) Health \d+ Critical Damage/, 10, 'base damage'),
  baseHealth: rule(/Damage \d+ Health (\d+) Critical Damage/, 80, 'base health'),
  baseCritDamage: rule(/Critical Damage \(base bonus\) \+(\d+)%/, 20, 'base crit damage') / 100,
  meleeMultiplier: rule(/Melee weapon damage multiplier ×([\d.]+)/, 1.6, 'melee multiplier'),
  attackInterval: 1.7,
  tick: 0.1,
  regenPeriod: 1,
  powerDamage: 24,
  powerHealth: 3,
  arenaSeconds: rule(/Match timer (\d+) seconds/, 60, 'arena timer'),
  hpPerPet: rule(/Added per equipped pet \+([\d.]+)/, 0.5, 'hp per pet'),
  hpPerSkill: rule(/Added per equipped skill \+([\d.]+)/, 0.5, 'hp per skill'),
  hpForMount: rule(/Added for an equipped mount \+([\d.]+)/, 2, 'hp for mount'),
  itemLevelGrowth: 1.01,
  itemMaxLevel: 99,
  itemMaxLevelResearch: 149,
  ascension: [1, 50, 2500, 125000],
  speedSteps,
};
void bt;

// --- Meta (anonymous totals only) ------------------------------------------------------------
// --- Skins and skin sets ---------------------------------------------------------------------
// A skin rolls one stat (Damage % or Health %) in a range; each level adds a fixed step up to its max level.
// Wearing all pieces of one set adds the set bonus. Skin ids are "<slot>-<game number>" (helmet-0).
const skinHtml = await get('cosmetics/skins.html');
const skinText = text(main(skinHtml));
const skinStep = (num(skinText.match(/\+(\d+)% per level/)?.[1]) ?? 10) / 100;
const pctRange = (s) => {
  const m = s.match(/([\d.]+)% to ([\d.]+)%/) ?? s.match(/([\d.]+)%/);
  return m ? [+m[1] / 100, +(m[2] ?? m[1]) / 100] : null;
};
const skins = [];
for (const t of tables(skinHtml).filter((t) => t.head[0] === 'Skin' && t.head.includes('Rolls (1 of)'))) {
  for (const r of t.rows) {
    const idm = r[0].html.match(/id="skin-(helmet|armour|weapon)-(\d+)"/);
    if (!idm) continue;
    const rolls = r[col(t, 'Rolls (1 of)')].html.split(/<br\s*\/?>/).map((x) => text(x));
    const dmg = pctRange(rolls.find((x) => /^Damage/.test(x)) ?? '');
    const hp = pctRange(rolls.find((x) => /^Health/.test(x)) ?? '');
    const range = dmg ?? hp;
    if (!range) { problems.push(`skin ${r[0].t}: no roll`); continue; }
    const setName = r[col(t, 'Set')].t;
    skins.push({
      id: `${idm[1]}-${idm[2]}`, name: r[0].t, slot: idm[1], set: setName && setName !== '—' ? slug(setName) : null,
      stats: [dmg && 'damage', hp && 'health'].filter(Boolean), min: range[0], max: range[1],
      maxLevel: cellNum(r[col(t, 'Max Lv', 'Max lvl')]) ?? 0,
    });
  }
}
const setHtml = await get('cosmetics/sets.html');
const setTable = findTable(setHtml, 'Set', 'Pieces', 'Skins', 'Bonus');
const skinSets = (setTable?.rows ?? []).map((r) => {
  const bonus = r[3].t;
  const pieces = [...r[2].html.matchAll(/#skin-(helmet|armour|weapon)-(\d+)/g)].map((m) => `${m[1]}-${m[2]}`);
  return {
    id: slug(r[0].t), name: r[0].t, pieces,
    damage: (num(bonus.match(/Damage \+([\d.]+)%/)?.[1]) ?? 0) / 100,
    health: (num(bonus.match(/Health \+([\d.]+)%/)?.[1]) ?? 0) / 100,
  };
});
for (const s of skinSets) for (const p of s.pieces) {
  const sk = skins.find((x) => x.id === p);
  if (!sk) problems.push(`set ${s.name}: unknown skin ${p}`);
  else if (sk.set !== s.id) sk.set = s.id; // the skins table names a few sets differently (e.g. "Granite Warden")
}

// --- Fairies ---------------------------------------------------------------------------------
// One of three a season. Most give a stat for every step of another stat you have equipped ("+3.35% Double Chance for
// every 10% Lifesteal"), growing evenly from level 1 to 20. Any other kind keeps only its name.
const fairyHtml = await get('cosmetics/fairies.html');
const fairyIds = Object.fromEntries(substats.map((s) => [s.name.toLowerCase(), s.id]));
const fairies = [...fairyHtml.matchAll(/id="fairy-([a-z-]+)"[\s\S]*?<\/a>/g)].map((m) => {
  const t = text(m[0].replace(/^[^>]*>/, ''));
  const name = text(m[0].match(/<bdi>([\s\S]*?)<\/bdi>/)?.[1] ?? m[1]);
  const g = t.match(/Gain \+([\d.]+)% ([A-Za-z ]+?) for every ([\d.]+)% ([A-Za-z ]+?) you have equipped/), top = t.match(/\+([\d.]+)% per step at level 20/);
  const stat = g && fairyIds[g[2].toLowerCase()], by = g && fairyIds[g[4].toLowerCase()];
  if (!g || !top || !stat || !by) { problems.push(`fairy ${name}: bonus not understood: ${t.slice(0, 120)}`); return { id: m[1], name }; }
  return { id: m[1], name, stat, by, per: +g[3] / 100, at1: +g[1] / 100, at20: +top[1] / 100 };
});
const fairyEnds = text(main(fairyHtml)).match(/The season ends on (\d+ \w+)/)?.[1] ?? null;
if (fairies.length !== 3) problems.push(`${fairies.length} fairies`);

const home = text(main(await get('')));
const version = (await get('')).match(/Game version <b>([\d.]+)<\/b>/)?.[1] ?? home.match(/Forge Master ([\d.]+)/)?.[1] ?? null;
if (!version) problems.push('game version not found');
const melee = home.match(/Melee: (\d+) of the (\d+) server #1s/);

const data = {
  version, scraped: new Date().toISOString().slice(0, 10),
  ages: ageBase, rarities: RARITIES.map((r) => r.toLowerCase()), slots: SLOTS.map((s) => s.toLowerCase()),
  gearSubCount, petSubCount, substats, items, pets, mounts, skills, skins, skinSets, skinStep, fairies, fairyEnds, rules,
  meta: { topPlayers: petUse.of || mountUse.of, meleeShare: melee ? { melee: +melee[1], of: +melee[2] } : null },
};

// --- Checks ---------------------------------------------------------------------------------
if (items.length < 250) problems.push(`only ${items.length} items`);
if (items.filter((i) => i.slot === 'weapon' && i.windup == null).length) problems.push(`weapons without windup: ${items.filter((i) => i.slot === 'weapon' && i.windup == null).map((i) => i.name).join(', ')}`);
if (pets.length < 30 || pets.some((p) => !p.damage || !p.health)) problems.push('pets incomplete');
if (mounts.length < 20 || mounts.some((p) => !p.damage || !p.health)) problems.push('mounts incomplete');
if (skills.length < 25) problems.push(`only ${skills.length} skills`);
if (substats.length !== 13) problems.push(`${substats.length} substats`);
if (skins.length < 100 || skinSets.length < 25) problems.push(`only ${skins.length} skins, ${skinSets.length} sets`);

// The pages change their layout now and then: never save half-read data over good data.
if (problems.length && !process.argv.includes('--force')) {
  for (const p of problems) console.log('  ! ' + p);
  console.log('Nothing saved. Fix the reader, or pass --force.');
  process.exitCode = 1;
} else {
  fs.mkdirSync('src/games/forgemaster/data', { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(data, null, 1) + '\n');
  console.log(`Done: v${version}, ${items.length} items (${items.filter((i) => i.slot === 'weapon').length} weapons), ${pets.length} pets, ${mounts.length} mounts, ${skills.length} skills, ${substats.length} substats, ${skins.length} skins in ${skinSets.length} sets.`);
  for (const p of problems) console.log('  ! ' + p);
}
