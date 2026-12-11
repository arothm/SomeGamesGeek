// Extracts icons for every image the AoE IV section references from a local Age of Empires IV install
// (your own game files) and saves them as small WebP files under public/img/aoe4/.
//
//   node scripts/extract-aoe4-icons.mjs [--game="D:/SteamLibrary/steamapps/common/Age of Empires IV"] [--force] [--report] [--dry-run]
//
// --report lists every match (site name -> game icon path); --dry-run matches without writing files.
//
// How it matches: the game's attribute files (Attrib.sga: squad, entity and upgrade blueprints) pair each
// icon path with a display-name string id, which the English string table (LocaleEnglish.sga) turns into
// the name the wiki uses ("Longbowman" -> races/english/units/archer_2). Civ flags come from the race
// blueprints. The icons themselves are BC7 textures (.rrtex) inside UIArt.sga.
// Run `node scripts/resolve-images.mjs aoe4` afterwards so the site uses the local files.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { openSga } from './lib/sga.mjs';
import { parseRgd, parseUcs } from './lib/rgd.mjs';
import { decodeRrtex } from './lib/rrtex.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=');
const GAME = (arg('game') ?? 'D:/SteamLibrary/steamapps/common/Age of Empires IV').replace(/\\/g, '/').replace(/\/$/, '');
const ARCHIVES = `${GAME}/cardinal/archives/`;
const FORCE = process.argv.includes('--force');
const REPORT = process.argv.includes('--report');
const DRY = process.argv.includes('--dry-run');
if (!fs.existsSync(ARCHIVES + 'UIArt.sga')) {
  console.error(`Game archives not found in ${ARCHIVES}\nPass --game="<path to Age of Empires IV>"`);
  process.exit(1);
}

const DATA_DIR = 'src/games/aoe4/data';
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'));
const norm = (s = '') => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const loose = (s) => norm(s).replace(/s$/, '');
// The game names upgraded units by rank ("Veteran Longbowman"); the wiki uses the base name.
const TITLES = /^(early|vanguard|hardened|veteran|elite|champion|improved)\s+/i;

// Attribute race folder -> site civ id.
const RACES = {
  abbasid: 'abbasid-dynasty', abbasid_ha_01: 'ayyubids', byzantine: 'byzantines', byzantine_ha_mac: 'macedonian-dynasty',
  chinese: 'chinese', chinese_ha_01: 'zhu-xis-legacy', english: 'english', french: 'french', french_ha_01: 'jeanne-darc',
  hre: 'holy-roman-empire', hre_ha_01: 'order-of-the-dragon', japanese: 'japanese', japanese_ha_sen: 'sengoku-daimyo',
  jin_dynasty: 'jin-dynasty', lancaster: 'house-of-lancaster', malian: 'malians', mongol: 'mongols', mongol_ha_gol: 'golden-horde',
  ottoman: 'ottomans', rus: 'rus', scots: 'scots', sultanate: 'delhi-sultanate', sultanate_ha_tug: 'tughlaq-dynasty',
  templar: 'knights-templar', vikings: 'vikings',
};
const OFF_GAME = /campaign|_cmp|rogue|cheat|crucible|challenge|tutorial|scenario/;

// --- Game data -------------------------------------------------------------------
console.log('Reading game data…');
const locale = openSga(ARCHIVES + 'LocaleEnglish.sga');
const strings = parseUcs(locale.readFile(locale.files.find((f) => f.path === 'en/cardinal.en.ucs')));
const uiArt = openSga(ARCHIVES + 'UIArt.sga');
const textures = new Map(uiArt.files.map((f) => [f.path, f]));
const texture = (p) => p && (textures.get(`ui/icons/${p}.rrtex`) ?? textures.get(`ui/images/${p}.rrtex`));
const iconPath = (s) => s.replace(/\\/g, '/').toLowerCase();

const attrib = openSga(ARCHIVES + 'Attrib.sga');
const KIND = { sbps: 'units', ebps: 'buildings', upgrade: 'techs' };
/** norm(display name) -> [{ display, icon, kind, civ, offGame, title }] */
const byName = new Map();
/** norm(icon file name) -> same records, for names the string table words differently */
const byIconName = new Map();
const add = (map, k, rec) => {
  if (!k) return;
  if (!map.has(k)) map.set(k, []);
  map.get(k).push(rec);
};
const raceFlags = new Map();
for (const f of attrib.files) {
  const m = f.path.match(/^attrib\/(sbps|ebps|upgrade|racebps)\/(?:races\/)?([^/]+)/);
  if (!m) continue;
  const data = parseRgd(attrib.readFile(f));
  if (m[1] === 'racebps') {
    const race = m[2].replace(/\.rgd$/, '');
    const icon = data.default?.race_bag?.icon;
    if (RACES[race] && icon) raceFlags.set(RACES[race], iconPath(icon));
    continue;
  }
  const seen = new Set();
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (typeof o.icon_name === 'string' && o.icon_name && typeof o.screen_name === 'number') {
      const display = strings.get(o.screen_name);
      const icon = iconPath(o.icon_name);
      if (display && texture(icon) && !seen.has(display + icon)) {
        seen.add(display + icon);
        const rec = { display, icon, kind: KIND[m[1]], civ: RACES[m[2]], offGame: OFF_GAME.test(f.path) };
        add(byName, norm(display), rec);
        const bare = display.replace(TITLES, '');
        if (bare !== display) add(byName, norm(bare), { ...rec, title: true });
        add(byIconName, norm(icon.split('/').pop().replace(/_(age)?\d$/, '').replace(/^building_(landmark_|wonder_)?(age\d_)?/, '').replace(/_[a-z]{3}$/, '')), rec);
      }
    }
    for (const v of Object.values(o)) walk(v);
  };
  walk(data.default ?? data);
}

/** Pick the record that best fits a site entry: same kind, same civ, base game, base rank. */
function best(recs, kind, civs) {
  const score = (r) =>
    (r.kind === kind ? 0 : 4) + (civs.includes(r.civ) ? 0 : r.civ ? 2 : 1) + (r.offGame ? 8 : 0) + (r.title ? 1 : 0) +
    (r.icon.startsWith('races/common/') ? 0 : 0.5);
  if (!recs?.length) return undefined;
  // Ties go to the icon most blueprints of that name use.
  const uses = new Map();
  for (const r of recs) uses.set(r.icon, (uses.get(r.icon) ?? 0) + 1);
  return [...recs].sort((a, b) => score(a) - score(b) || uses.get(b.icon) - uses.get(a.icon))[0];
}
function lookup(names, kind, civs) {
  for (const map of [byName, byIconName]) {
    for (const n of names) {
      const variants = [n, n.replace(/\s*\(.*?\)\s*/g, ' ').trim(), n.replace(TITLES, '')];
      for (const v of variants) for (const k of [norm(v), loose(v)]) {
        const hit = best(map.get(k), kind, civs);
        if (hit) return hit;
      }
    }
  }
  return undefined;
}

// --- Match site images to game icons ------------------------------------------------
const manifest = new Map(
  (fs.existsSync('scripts/.cache/aoe4/images-needed.json') ? JSON.parse(fs.readFileSync('scripts/.cache/aoe4/images-needed.json', 'utf8')) : [])
    .map((e) => ['/' + e.dest, e.file]),
);
/** wiki file "AoE4 HorseArcher.png" / "Torguud AoE4.png" -> "HorseArcher" / "Torguud" */
const fileName = (dest) => manifest.get(dest)?.replace(/\.png$/i, '').replace(/\s*\bAoE4\b\s*/g, ' ').replace(/\bHoW\b/, '').trim();

const items = new Map(); // dest -> { kind, names, civs }
const want = (dest, kind, name, civs = []) => {
  if (!dest) return;
  const it = items.get(dest) ?? { kind, names: [], civs: [] };
  it.names.push(name);
  it.civs.push(...civs);
  items.set(dest, it);
};
for (const u of readJson('units.json')) want(u.icon, 'units', u.name, u.civs);
for (const b of readJson('buildings.json')) want(b.icon, 'buildings', b.name, b.civs);
for (const t of readJson('techs.json')) want(t.icon, 'techs', t.name, t.civs);

const wanted = new Map(); // dest -> { tex, kind }
const misses = { units: [], buildings: [], techs: [], civs: [] };
for (const [dest, it] of items) {
  const names = [...it.names, fileName(dest)].filter(Boolean);
  // The wiki file name says which icon the wiki shows, so it outranks the record names.
  const rec = lookup([fileName(dest), ...it.names].filter(Boolean), it.kind, it.civs);
  if (rec) wanted.set(dest, { tex: texture(rec.icon), kind: it.kind, from: `${names[0]} -> ${rec.icon}` });
  else misses[it.kind].push(names[0]);
}
for (const c of readJson('civs.json')) {
  const tex = texture(raceFlags.get(c.id));
  if (c.flag && tex) wanted.set(c.flag, { tex, kind: 'civs', from: `${c.name} -> ${raceFlags.get(c.id)}` });
  else misses.civs.push(c.name);
  // The same flag at full size (civ_flags/flag_*), for the 3D scenes. The file names shorten some civs.
  const small = raceFlags.get(c.id)?.split('/').pop()?.replace(/^civ_icon_(medium|large|small)_/, '');
  const ALIAS = { britons: 'english', holy_roman_empirel: 'hre', mongols: 'mongol', vikings: 'vik', sultinates: 'sultanates', knights_templar: 'knights_templar_hd_1080p', house_of_lancaster: 'house_of_lancaster_hd_1080p', tem: 'knights_templar_hd_1080p' };
  const big = small && [ALIAS[small], small].filter(Boolean).map((s) => textures.get(`ui/images/civ_flags/flag_${s}.rrtex`)).find(Boolean);
  if (big) wanted.set(`/img/aoe4/flags/${c.id}.png`, { tex: big, kind: 'flags', from: `${c.name} (large) -> flag_${ALIAS[small] ?? small}` });
  else misses.flags = [...(misses.flags ?? []), `${c.name} (${small})`];
}
// HUD art the pages draw with: the resource icons from the top bar, the build-time clock and the age numerals.
const UI = {
  'resource-food': 'resources/resource_food_icon', 'resource-wood': 'resources/resource_wood_icon',
  'resource-gold': 'resources/resource_gold_icon', 'resource-stone': 'resources/resource_stone_icon',
  'resource-oliveoil': 'resources/resource_olive_oil', 'resource-silver': 'resources/resource_silver_icon', 'resource-pop': 'resources/resource_popcap_icon',
  'resource-time': 'common/time_to_build',
  ...Object.fromEntries([1, 2, 3, 4].flatMap((a) => [[`age-${a}`, `hud/age/age_display_persistent_${a}`], [`age-ring-${a}`, `races/common/abilities/age_${a}`]])),
};
for (const [name, p] of Object.entries(UI)) {
  const tex = texture(p);
  if (tex) wanted.set(`/img/aoe4/ui/${name}.png`, { tex, kind: 'ui', from: `${name} -> ${p}` });
  else misses.ui = [...(misses.ui ?? []), name];
}
if (REPORT) for (const w of wanted.values()) console.log('  ' + w.from);

// --- Write WebP files ------------------------------------------------------------------
const SIZE = { civs: 256, units: 128, buildings: 128, techs: 128, ui: 96, flags: 512 };
let written = 0, skipped = 0;
console.log(`Extracting ${wanted.size} of ${items.size + readJson('civs.json').length} icons…`);
for (const [dest, { tex, kind }] of wanted) {
  const out = path.join('public', dest.replace(/\.[a-z]+$/i, '.webp'));
  if (DRY || (!FORCE && fs.existsSync(out))) { skipped++; continue; }
  const { width, height, rgba } = decodeRrtex(uiArt.readFile(tex));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp(rgba, { raw: { width, height, channels: 4 } })
    .resize({ width: SIZE[kind], height: kind === 'civs' || kind === 'ui' || kind === 'flags' ? undefined : SIZE[kind], fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 85, alphaQuality: 90 })
    .toFile(out);
  if (++written % 200 === 0) console.log(`  ${written}…`);
}

const total = Object.values(misses).reduce((a, l) => a + l.length, 0);
console.log(DRY
  ? `Dry run: ${wanted.size} matched, ${total} without a game icon.`
  : `Done: ${written} written, ${skipped} already present, ${total} without a game icon (kept on the wiki fallback).`);
for (const [k, l] of Object.entries(misses)) {
  if (l.length) console.log(`  ${k}: ${l.length} unmatched — ${REPORT ? l.join('; ') : `e.g. ${l.slice(0, 8).join('; ')}`}`);
}
