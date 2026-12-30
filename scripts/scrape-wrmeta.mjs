// Reads Wild Rift meta data from wr-meta.com's free champion guide pages and writes
// src/games/wildrift/data/wrmeta.json.
//
//   node scripts/scrape-wrmeta.mjs            # pages older than 24 h are fetched again
//   node scripts/scrape-wrmeta.mjs --cached   # use cached pages whatever their age
//   node scripts/scrape-wrmeta.mjs ahri zed   # only these champions (for testing)
//
// Etiquette: one request every 2.5 s with an honest User-Agent, cached in scripts/.cache/wrmeta.
// robots.txt allows champion pages. Only facts are kept (tier, rates, base stats, build, runes,
// spells, skill order, counters, counter items, abilities); the site's written guides are not
// copied, and PRO-locked sections are skipped. The site is credited and linked wherever its data shows.
import fs from 'node:fs';
import { createFetcher, BASE } from './lib/wrmeta-fetch.mjs';
import { createWiki } from './lib/wiki.mjs';
import { parseLuaTable } from './lib/lua-table.mjs';

const OUT = 'src/games/wildrift/data/wrmeta.json';
const args = process.argv.slice(2);
const cachedOnly = args.includes('--cached');
const only = args.filter((a) => !a.startsWith('--'));
const get = createFetcher('scripts/.cache/wrmeta', { maxAgeHours: cachedOnly ? Infinity : 24 });

// wr-meta role ids → the site's lane names
const ROLE = { 1: 'Mid', 2: 'Baron lane', 3: 'Dragon lane', 4: 'Support', 5: 'Jungle' };
const BRACKET = { 1: 'Diamond+', 2: 'Master+', 3: 'Challenger', 4: 'Legendary' };
// wr-meta slugs whose champion id differs on the wiki side
const ID_FIX = { 'kha-zix': 'khazix', 'nunu-amp-willump': 'nunu-willump', vejgar: 'veigar', vukong: 'wukong' };
const NAME_FIX = { leblanc: 'LeBlanc', 'jarvan-iv': 'Jarvan IV', vukong: 'Wukong', vejgar: 'Veigar', 'nunu-amp-willump': 'Nunu & Willump', 'dr-mundo': 'Dr. Mundo' };

// --- tiny HTML helpers --------------------------------------------------------------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#039': "'", rsquo: '’', lsquo: '‘', ndash: '–', mdash: '—', hellip: '…' };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => {
  if (ENT[e.toLowerCase()] != null) return ENT[e.toLowerCase()];
  if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1));
  return m;
});
const text = (h) => decode(h
  .replace(/<(script|style|svg|template)[\s\S]*?<\/\1>/g, '')
  .replace(/<br\s*\/?>/g, '\n')
  // "45% <AP icon>" → "45% Ability Power"; other stat icons are decoration next to a label
  .replace(/%\s*(<\/span>)?\s*(<span[^>]*>)?\s*<img[^>]*alt="([^"]*)"[^>]*>/g, (m, close, open, alt) => `% ${alt} ${close ?? ''}${open ?? ''}`)
  .replace(/<img[^>]*alt="Per Level"[^>]*>/g, 'by level')
  .replace(/<img[^>]*alt="([^"]*)"[^>]*>/g, (m, alt) => (/stats\//.test(m) ? '' : alt))
  .replace(/<[^>]+>/g, ''))
  .replace(/[ \t]+/g, ' ').replace(/ +([).,])/g, '$1').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const abs = (src) => (src ? (src.startsWith('http') ? src : BASE + src) : null);
const pct = (s) => (s == null || s === '' ? null : +String(s).replace('%', ''));

/** The HTML from the element with this id/attribute up to the next sibling marker. */
function slice(html, start, endMarkers) {
  const a = html.indexOf(start);
  if (a < 0) return '';
  let b = html.length;
  for (const m of endMarkers) {
    const i = html.indexOf(m, a + start.length);
    if (i > 0 && i < b) b = i;
  }
  return html.slice(a, b);
}
const iconLabels = (h) => [...h.matchAll(/class="wrm2-game-icon[^"]*"[^>]*aria-label="([^"]+)"/g)].map((m) => decode(m[1]).replace(/^Trinket: /, ''));

/** Champion names capitalise after apostrophes too (Kha'Zix, K'Sante); ability names don't (Assassin's Mark). */
const titleCase = (s, apostrophe = false) =>
  s.toLowerCase().replace(apostrophe ? /(^|[\s'.&(-])([a-z])/g : /(^|[\s.&(-])([a-z])/g, (m, p, c) => p + c.toUpperCase());

// --- item / rune / spell catalog from the icon tooltips ----------------------------------
// The wiki's item list lags behind the game, so items, runes and spells named in WR-META builds are
// collected from its tooltips (name, icon, stats, effects, cost) and merged in where the wiki has none.
const catalog = { items: {}, runes: {}, spells: {} };
const STAT_KEYS = [
  [/^ability power$/i, 'ap'], [/^(max(imum)? )?mana$/i, 'mana'], [/^ability haste$/i, 'ah'], [/^(max(imum)? )?health$/i, 'hp'],
  [/^magic resist(ance)?$/i, 'mr'], [/^armor$/i, 'armor'], [/^attack damage$/i, 'ad'], [/^attack speed$/i, 'as'],
  [/^crit(ical)?( strike)?( rate| chance)?$/i, 'crit'], [/^move(ment)? speed$/i, 'ms'], [/^magic penetration$/i, 'mpen'],
  [/^armor penetration$/i, 'apen'], [/^lethality$/i, 'lethality'], [/^physical vamp$/i, 'pvamp'], [/^omnivamp$/i, 'omnivamp'],
  [/^(base )?health regen(eration)?$/i, 'hp5'], [/^(base )?mana regen(eration)?$/i, 'mp5'], [/^tenacity$/i, 'tenacity'],
  [/^heal (and|&) shield power$/i, 'hsp'], [/^life ?steal$/i, 'lifesteal'],
];
function parseItemTooltip(tip) {
  const stats = [];
  for (const m of tip.matchAll(/<strong><img[^>]*>\s*\+?([\d.]+)(%?)\s*([^<]+)<\/strong>/g)) {
    const label = decode(m[3]).trim();
    let key = STAT_KEYS.find(([re]) => re.test(label))?.[1];
    if (!key) continue;
    if (key === 'ms' && !m[2]) key = 'msflat';
    if (key === 'mpen' && !m[2]) key = 'mpenflat';
    stats.push({ key, label, value: +m[1], percent: !!m[2] });
  }
  const effects = [];
  for (const m of tip.matchAll(/<strong><span[^>]*>([^<:]+):<\/span><\/strong>([\s\S]*?)(?=<br><br>|<strong><span|$)/g)) {
    effects.push({ kind: 'Passive', name: decode(m[1]).trim(), unique: true, text: text(m[2]) });
  }
  const cost = tip.match(/alt="Gold"[^>]*>\s*<span[^>]*>(\d+)<\/span>/)?.[1];
  const summary = tip.match(/^<strong>([^<]+)<\/strong>/)?.[1];
  return { stats, effects, cost: cost ? +cost : null, summary: summary ? decode(summary) : null };
}
function collectCatalog(html) {
  for (const m of html.matchAll(/class="(?:champ-rune-game-node )?wrm2-game-icon wrm2-game-icon--(item|rune)[^"]*"[^>]*?data-tone="([^"]*)"[^>]*?aria-label="([^"]+)"[^>]*>\s*<span class="wrm2-game-icon__frame"><img src="([^"]+)"[\s\S]*?<span class="wrm2-game-tooltip-content">([\s\S]*?)<\/span>(?:<span class="wrm2-game-tips">|<\/span><\/(?:span|button)>)/g)) {
    const [, kind, tone, rawName, src, tip] = m;
    const name = decode(rawName).replace(/^Trinket: /, '');
    if (kind === 'rune') {
      const r = (catalog.runes[name] ??= { name, icon: abs(src), tone: tone.replace('img-bg2-', ''), keystone: false, summary: null, description: '' });
      if (/is-keystone/.test(m[0])) r.keystone = true;
      if (!r.description) {
        r.summary = decode(tip.match(/<b class="iname">[^<]*<\/b><br><strong>([^<]+)<\/strong>/)?.[1] ?? '') || null;
        r.description = text(tip.replace(/^<b class="iname">[^<]*<\/b><br>(<strong>[^<]*<\/strong><br>)?/, ''));
      }
    } else if (!catalog.items[name]) {
      catalog.items[name] = { name, icon: abs(src), tone: tone.replace('img-bg2-', ''), ...parseItemTooltip(tip), description: itemText(tip) };
    }
  }
  // Compact icons (community builds, rune alternatives) name the rune path in the image alt text.
  for (const m of html.matchAll(/class="wrm2-game-icon wrm2-game-icon--(item|rune) wrm2-game-icon--compact"[^>]*?data-tone="([^"]*)"[^>]*?aria-label="([^"]+)"[^>]*>\s*<span class="wrm2-game-icon__frame"><img[^>]*?data-src="([^"]+)"[^>]*?alt="Wild Rift ([^"]*?)(?:&#58;|:)[^"]*"[\s\S]*?<div class="wrm2-game-tooltip-content">([\s\S]*?)<\/div>/g)) {
    const [, kind, tone, rawName, src, group, tip] = m;
    const name = decode(rawName).replace(/^Trinket: /, '');
    if (kind === 'rune') {
      const path = group.replace(/ Runes?$/, '');
      const r = (catalog.runes[name] ??= { name, icon: abs(src), tone: tone.replace('img-bg2-', ''), keystone: false, summary: null, description: text(tip) });
      r.path = path;
      if (path === 'Keystone') r.keystone = true;
    } else if (!catalog.items[name]) {
      catalog.items[name] = { name, icon: abs(src), tone: tone.replace('img-bg2-', ''), ...parseItemTooltip(tip), description: itemText(tip) };
    }
  }
}
const itemText = (tip) => text(tip.replace(/<img[^>]*alt="Gold"[\s\S]*$/, ''));

// --- page parser ----------------------------------------------------------------------
function parseChampion(html, slug, url) {
  const name = NAME_FIX[slug] ?? titleCase(decode(html.match(/data-wrm2-guide-title>[\s\S]*?<span>([^<]+)<\/span>/)?.[1] ?? slug), true);
  const classes = [...(html.match(/<h1 data-wrm2-guide-title>[\s\S]*?<\/h1>/)?.[0] ?? '').matchAll(/title="([^"]+)"/g)].map((m) => m[1]);
  const header = JSON.parse(html.match(/<script type="application\/json" data-wrm2-guide-header-data>([\s\S]*?)<\/script>/)?.[1] ?? '{}');
  const updated = html.match(/last updated ([0-9]{1,2} [A-Z]{3} [0-9]{4})/)?.[1] ?? null;

  // Tier and rates per rank bracket and role. Bracket 1 (Diamond+) is the default view.
  const stats = {};
  for (const [bracket, byRole] of Object.entries(header.buckets ?? {})) {
    for (const [role, v] of Object.entries(byRole)) {
      if (!ROLE[role]) continue;
      (stats[ROLE[role]] ??= {})[BRACKET[bracket] ?? bracket] = {
        tier: v.tier || null, win: pct(v.win), pick: pct(v.pick), ban: pct(v.ban), trend: pct(v.trend), score: v.score ? +v.score : null,
      };
    }
  }

  // Base stats: "52 (3.6)" = level-1 value (growth per level)
  const STAT = { 'Attack Damage': 'ad', Heal: 'hp', Health: 'hp', 'Health Regeneration': 'hpRegen', 'Attack Speed': 'as', Mana: 'mana', Energy: 'mana', 'Mana Regeneration': 'manaRegen', 'Energy Regeneration': 'manaRegen', 'Movement Speed': 'ms', Armor: 'armor', 'Magic Resistance': 'mr', 'Attack Range': 'range' };
  const base = {};
  // Values are sometimes split by inline tags ("4<b>.5</b>"): keep only the stat icons.
  const table = (html.match(/data-wrm2-dna-table>([\s\S]*?)<\/table>/)?.[1] ?? '').replace(/<(?!img)[^>]*>/g, '');
  for (const m of table.matchAll(/alt="([^"]+)"[^>]*>\s*([\d.]+)%?\s*\(\s*([\d.]+)\s*\)/g)) {
    const k = STAT[decode(m[1])];
    if (k && !(k in base)) base[k] = [+m[2], +m[3]];
  }
  if (base.mana && !base.mana[0]) delete base.mana;
  if (base.manaRegen && !base.manaRegen[0]) delete base.manaRegen;
  const resource = /alt="Energy"/.test(table) ? 'Energy' : base.mana ? 'Mana' : null;
  // Playstyle profile, 0–100 per axis
  const ratings = Object.fromEntries([...html.matchAll(/data-wrm2-dna-trait="(\w+)">(\d+)</g)].map((m) => [m[1], +m[2]]));

  // Abilities (used for champions the wiki doesn't cover yet)
  const abilities = [];
  for (const key of ['P', 'Q', 'W', 'E', 'R']) {
    const h = slice(html, `id="wrm2-ability-panel-${key}"`, ['id="wrm2-ability-panel-', '</section>']);
    if (!h) continue;
    const form = slice(h, 'data-wrm2-ability-form-panel="0"', ['data-wrm2-ability-form-panel="1"']) || h;
    const nm = form.match(/<h3>([^<]+)<\/h3>/)?.[1];
    if (!nm) continue;
    const cost = Object.fromEntries([...form.matchAll(/<b>([A-Z ]+):<\/b><span>([^<]*)<\/span>/g)].map((m) => [m[1].trim(), decode(m[2])]));
    const desc = form.match(/class="wrm2-guide-ability-description[^"]*">([\s\S]*?)<\/div>/)?.[1] ?? '';
    abilities.push({
      key,
      name: titleCase(decode(nm.trim())),
      icon: abs(form.match(/wrm2-guide-ability-portrait[\s\S]*?<img src="([^"]+)"/)?.[1]),
      cooldown: cost.COOLDOWN?.replace(/s$/, '') ?? null,
      cost: Object.entries(cost).filter(([k]) => k !== 'COOLDOWN').map(([k, v]) => `${v} ${titleCase(k)}`).join(', ') || null,
      effects: [...form.matchAll(/data-wrm2-effect-tone="[^"]*">([^<]+)</g)].map((m) => m[1].trim()),
      description: text(desc),
    });
  }

  // Recommended build per role
  const builds = [];
  const buildPanel = slice(html, 'id="wrm2-guide-panel-build"', ['data-wrm2-legacy-section-head="community-builds"', 'id="wrm2-guide-panel-dna"']);
  for (const m of buildPanel.matchAll(/data-wrm2-legacy-build="(\d+)" data-wrm2-legacy-role="(\d+)"/g)) {
    const slot = m[1];
    const h = slice(buildPanel, m[0], ['data-wrm2-legacy-build="']);
    const stage = (title) => iconLabels(slice(h, `<h4>${title}</h4>`, ['<h4>', '</section>']));
    const runeIntro = slice(h, `id="wrm2-rune-intro-${slot}"`, ['</p>']);
    const runes = [...runeIntro.matchAll(/wrm2-rune-intro-piece[^>]*>\s*<img[^>]*>\s*<b>([^<]+)<\/b>/g)].map((r) => decode(r[1]).trim());
    const max = [...(h.match(/class="champ-max-order">([\s\S]*?)<\/span>/)?.[1] ?? '').matchAll(/skill-key-(\w)/g)].map((k) => k[1].toUpperCase());
    builds.push({
      role: ROLE[m[2]] ?? null,
      spells: stage('SUMMONER SPELLS'),
      start: stage('START').filter((x) => !/Totem|Ward|Lens|Trinket/i.test(x)),
      core: stage('CORE'),
      boots: stage('BOOTS'),
      example: stage('EXAMPLE BUILD'),
      runes: runes.length >= 5 ? { keystone: runes[0], primary: runes.slice(1, -1), secondary: runes.at(-1) } : null,
      skillMax: max,
    });
  }

  // Counters per role: threats (how hard they are for this champion) and synergies (duo partners)
  const counters = [];
  for (const m of html.matchAll(/data-wrm2-matchups-slot="(\d+)" data-wrm2-matchups-role="(\d+)"/g)) {
    const [, slot, role] = m;
    const group = (type, levels) => Object.fromEntries(levels.map((lv) => {
      const panel = slice(html, `id="wrm2-match-panel-${slot}-${type}-${lv}"`, ['class="wrm2-matchups-panel"', '</section>']);
      return [lv, [...panel.matchAll(/href="https:\/\/wr-meta\.com\/\d+-([a-z0-9-]+)\.html"/g)].map((x) => ID_FIX[x[1]] ?? x[1])];
    }));
    counters.push({ role: ROLE[role] ?? null, threats: group('threats', ['minor', 'even', 'major', 'extreme']), synergies: group('synergies', ['low', 'ok', 'strong', 'ideal']) });
  }

  // Counter items: what to buy against this champion, grouped by reason
  const ci = slice(html, 'id="wrm2-guide-panel-counter-items"', ['<section class="wrm2-guide-panel"']);
  const counterItems = [...new Set([...ci.matchAll(/alt="Wild Rift Item: ([^"]+)"/g)].map((x) => decode(x[1])).filter((x) => !/^Trinket:/.test(x)))];

  return {
    slug,
    id: ID_FIX[slug] ?? slug,
    name,
    url,
    classes,
    updated,
    portrait: abs(html.match(/class="champ-profile-avatar" src="([^"]+)"/)?.[1]),
    splash: abs(html.match(/class="champ-profile-art" style="background-image:url\('([^']+)'\)/)?.[1]),
    resource,
    ratings,
    stats,
    base,
    builds,
    counters,
    counterItems,
    abilities,
  };
}

// --- run -------------------------------------------------------------------------------
const home = await get(`${BASE}/`);
const patch = home.match(/PATCH\s*([0-9]+\.[0-9]+[A-Z]?)/i)?.[1] ?? null;
let slugs = [...new Set([...home.matchAll(/href="https:\/\/wr-meta\.com\/(\d+-[a-z0-9-]+)\.html"[^>]*aria-label="[^"]*Wild Rift guide"/g)].map((m) => m[1]))];
if (only.length) slugs = slugs.filter((s) => only.some((o) => s.endsWith(`-${o}`)));
console.log(`wr-meta: ${slugs.length} champion pages (patch ${patch ?? '?'})`);

const champions = {};
const failed = [];
let n = 0;
for (const s of slugs) {
  const url = `${BASE}/${s}.html`;
  const slug = s.replace(/^\d+-/, '');
  try {
    const html = await get(url);
    const c = parseChampion(html, slug, url);
    collectCatalog(html);
    champions[c.id] = c;
    if (++n % 20 === 0) console.log(`  ${n}/${slugs.length}`);
  } catch (e) {
    failed.push(`${slug}: ${e.message}`);
  }
}

// League of Legends PC data from the wiki (already cached by scrape:wildrift) fills what wr-meta doesn't
// list: title, subclass, attack range, ranged/melee and damage type. Shown as estimates.
const wiki = createWiki('https://leagueoflegends.fandom.com/api.php', 'scripts/.cache/wildrift');
const pcData = parseLuaTable((await wiki.getPage('Module:ChampionData/data')).wikitext);
const pcByKey = new Map(Object.entries(pcData).map(([k, v]) => [k.toLowerCase().replace(/[^a-z]/g, ''), v]));
for (const c of Object.values(champions)) {
  const pc = pcByKey.get(c.name.toLowerCase().replace(/[^a-z]/g, '')) ?? pcByKey.get(c.name.toLowerCase().replace(/&.*/, '').replace(/[^a-z]/g, ''));
  c.pc = pc ? { title: pc.title ?? '', classes: [pc.herotype, pc.alttype].filter(Boolean), roles: (pc.role ?? []).filter(Boolean), rangeType: pc.rangetype ?? '', adaptive: pc.adaptivetype ?? '', range: pc.stats?.range ?? null, ms: pc.stats?.ms ?? null } : null;
}

// Pages for champions not (yet) in Wild Rift carry no stats, builds or rates: flag them.
for (const c of Object.values(champions)) c.placeholder = !Object.keys(c.stats).length && !c.builds.length && !c.base.hp;

// Summoner spells share the item icon markup: split them out by the builds' spell lists.
const spellNames = new Set(Object.values(champions).flatMap((c) => c.builds.flatMap((b) => b.spells)));
const bootNames = new Set(Object.values(champions).flatMap((c) => c.builds.flatMap((b) => b.boots)));
for (const n of Object.keys(catalog.items)) {
  if (spellNames.has(n)) {
    const it = catalog.items[n];
    catalog.spells[n] = { name: n, icon: it.icon, description: it.description, cooldown: it.description.match(/Cooldown:\s*([\d.]+)/)?.[1] ?? null };
    delete catalog.items[n];
  } else if (bootNames.has(n)) catalog.items[n].boots = true;
}

// Keep the bundle lean: abilities only for champions whose abilities the wiki doesn't have (some it lists without any); placeholders only by id.
const wikiIds = new Set(fs.existsSync('src/games/wildrift/data/champions.json') ? JSON.parse(fs.readFileSync('src/games/wildrift/data/champions.json', 'utf8')).filter((c) => c.abilities.length).map((c) => c.id) : []);
const placeholders = [];
for (const [id, c] of Object.entries(champions)) {
  if (c.placeholder) { placeholders.push(id); delete champions[id]; continue; }
  if (wikiIds.has(id)) delete c.abilities;
  delete c.placeholder;
  delete c.slug;
}

const out = { source: BASE, patch, scraped: new Date().toISOString().slice(0, 10), placeholders, champions, catalog };
if (only.length && fs.existsSync(OUT)) {
  const prev = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  out.champions = { ...prev.champions, ...champions };
  for (const k of ['items', 'runes', 'spells']) out.catalog[k] = { ...prev.catalog?.[k], ...catalog[k] };
}
fs.writeFileSync(OUT, JSON.stringify(out));

const list = Object.values(champions);
console.log('  placeholder pages (not in Wild Rift yet?):', placeholders.join(' ') || '-');
const missing = (f) => list.filter(f).map((c) => c.id);
console.log(`Done: ${list.length} champions, ${Object.keys(catalog.items).length} items, ${Object.keys(catalog.runes).length} runes, ${Object.keys(catalog.spells).length} spells → ${OUT}`);
console.log('  no tier data:', missing((c) => !Object.keys(c.stats).length).join(' ') || '-');
console.log('  no build:', missing((c) => !c.builds.length).join(' ') || '-');
console.log('  build without runes:', missing((c) => c.builds.some((b) => !b.runes)).join(' ') || '-');
console.log('  no counters:', missing((c) => !c.counters.length).join(' ') || '-');
console.log('  no PC data:', missing((c) => !c.pc).join(' ') || '-');
console.log('  incomplete base stats:', missing((c) => !['hp', 'ad', 'armor', 'mr'].every((k) => c.base[k])).join(' ') || '-');
if (failed.length) console.log('  failed:', failed.join('; '));
