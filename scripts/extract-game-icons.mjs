// Extracts icons for every image the site references from a local Age of Empires III: Definitive
// Edition install (your own game files) and saves them as small WebP files under public/img/aoe3de/.
//
//   node scripts/extract-game-icons.mjs [--game="D:/SteamLibrary/steamapps/common/AoE3DE"] [--force]
//
// How it matches: the scraped data names each unit / building / card / tech / civ. The game's
// data files (protoy, techtreey, civs, homecity*.xml, English string table) link those display
// names to icon paths, which live as PNGs inside UI/UIResources*.bar.
// Run `node scripts/resolve-images.mjs` afterwards so the site uses the local files.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { BarArchive } from './lib/bar.mjs';
import { parseXmb, child, childText, childrenNamed } from './lib/xmb.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=');
const GAME = (arg('game') ?? 'D:/SteamLibrary/steamapps/common/AoE3DE').replace(/\\/g, '/') + '/Game/';
const FORCE = process.argv.includes('--force');
if (!fs.existsSync(GAME)) {
  console.error(`Game folder not found: ${GAME}\nPass --game="<path to AoE3DE>"`);
  process.exit(1);
}

const DATA_DIR = 'src/games/aoe3de/data';
const readJson = (f) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), 'utf8'));
const norm = (s = '') =>
  s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^team\s+/, '').replace(/[^a-z0-9]/g, '');
const loose = (s) => norm(s).replace(/s$/, '');
// The game names many base units by their upgraded title ("Veteran Halberdier").
const TITLES = /^(veteran|guard|imperial|elite|champion|legendary|disciplined|honored|exalted)\s+/i;

/** Look a name up in a Map keyed by norm(): exact, singular, each "A/B" part, then closest containment. */
function fuzzy(map, name) {
  const parts = [name, ...name.split('/').map((x) => x.trim())];
  for (const n of parts) for (const k of [norm(n), loose(n)]) if (map.has(k)) return map.get(k);
  const target = norm(parts[1] ?? name);
  if (target.length < 6) return undefined;
  let best;
  for (const k of map.keys()) {
    if (k.length < 6 || !(k.includes(target) || target.includes(k))) continue;
    if (!best || Math.abs(k.length - target.length) < Math.abs(best.length - target.length)) best = k;
  }
  return best ? map.get(best) : undefined;
}

// --- Game data ---------------------------------------------------------------
console.log('Reading game data…');
const dataBar = new BarArchive(GAME + 'Data/Data.bar');
const xml = (name) => parseXmb(dataBar.get(name));

const strings = new Map();
for (const f of ['stringtabley', 'unithelpstringsy', 'unithelpstringsx', 'unithelpstrings']) {
  const e = dataBar.byName.get(`data/strings/english/${f}.xml.xmb`);
  if (!e) continue;
  const root = parseXmb(dataBar.get(e));
  for (const lang of root.children) for (const s of lang.children) if (s.attrs._locid && !strings.has(s.attrs._locid)) strings.set(s.attrs._locid, s.text);
}
const display = (n) => strings.get(childText(n, 'displaynameid') ?? '') ?? '';

const SPECIAL = /^(spc|xpspc|despc|sp[A-Z]|ypsp|campaign|tutorial|hc|ypHC|story)/i;
/** name -> [{proto, icon}] keyed by normalized display name */
const protoByDisplay = new Map();
for (const p of xml('data/protoy.xml.xmb').children) {
  const icon = childText(p, 'icon');
  const name = p.attrs.name ?? '';
  const d = display(p);
  if (!icon || !d) continue;
  const rank = (SPECIAL.test(name) ? 2 : 0) + (name.toLowerCase() === norm(d) ? -1 : 0);
  for (const k of new Set([norm(d), norm(d.replace(TITLES, ''))])) {
    if (!protoByDisplay.has(k)) protoByDisplay.set(k, []);
    protoByDisplay.get(k).push({ name, icon, rank, display: d });
  }
}
for (const l of protoByDisplay.values()) l.sort((a, b) => a.rank - b.rank);

const techByName = new Map();
const techByDisplay = new Map();
for (const t of xml('data/techtreey.xml.xmb').children) {
  const icon = childText(t, 'icon');
  const d = display(t);
  const rec = { name: t.attrs.name, icon, display: d };
  techByName.set(t.attrs.name?.toLowerCase(), rec);
  if (!icon || !d) continue;
  const k = norm(d);
  if (!techByDisplay.has(k)) techByDisplay.set(k, []);
  techByDisplay.get(k).push(rec);
}

const CIV_NAMES = {
  british: 'British', dutch: 'Dutch', french: 'French', germans: 'Germans', ottomans: 'Ottomans', portuguese: 'Portuguese',
  russians: 'Russians', spanish: 'Spanish', swedes: 'DESwedish', italians: 'DEItalians', maltese: 'DEMaltese', danes: 'DEDanish',
  poles: 'DEPolish', aztecs: 'XPAztec', haudenosaunee: 'XPIroquois', lakota: 'XPSioux', inca: 'DEInca', chinese: 'Chinese',
  indians: 'Indians', japanese: 'Japanese', ethiopians: 'DEEthiopians', hausa: 'DEHausa', 'united-states': 'DEAmericans', mexicans: 'DEMexicans',
};
const gameCivs = new Map(xml('data/civs.xml.xmb').children.map((c) => [childText(c, 'name'), c]));

// --- Icon archives -------------------------------------------------------------
const iconBars = ['UI/UIResources1.bar', 'UI/UIResources2.bar', 'UI/UIResources3.bar', 'UI/UIResources4.bar']
  .filter((f) => fs.existsSync(GAME + f)).map((f) => new BarArchive(GAME + f));
const iconIndex = new Map();
for (const b of iconBars) for (const e of b.entries) iconIndex.set(e.name, { bar: b, e });
function findIcon(p) {
  if (!p) return undefined;
  const base = p.replace(/\\/g, '/').toLowerCase().replace(/^\/+/, '');
  for (const cand of [`data/wpfg/${base}`, base, `data/wpfg/resources/${base}`]) {
    const hit = iconIndex.get(cand) ?? iconIndex.get(cand.replace(/\.(png|tga|dds|ddt)$/, '') + '.png');
    if (hit) return hit;
  }
  return undefined;
}

// --- Match site images to game icons ------------------------------------------
const civs = readJson('civs.json');
const units = readJson('units.json');
const buildings = readJson('buildings.json');
const cards = readJson('cards.json');
const wanted = new Map(); // dest path ("/img/...") -> { game icon path, kind }
const misses = { flags: [], units: [], buildings: [], cards: [], techs: [] };
const want = (dest, iconPath, kind, label) => {
  if (!dest || wanted.has(dest)) return;
  if (iconPath && findIcon(iconPath)) wanted.set(dest, { iconPath, kind });
  else misses[kind].push(label);
};
const protoIcon = (name) => fuzzy(protoByDisplay, name)?.[0]?.icon;
const techIcon = (name) => fuzzy(techByDisplay, name)?.[0]?.icon;

for (const c of civs) {
  const g = gameCivs.get(CIV_NAMES[c.id]);
  want(c.flag, g && childText(g, 'homecityflagiconwpf'), 'flags', c.name);
}
for (const u of units) want(u.icon, protoIcon(u.name), 'units', u.name);
for (const b of buildings) want(b.icon, protoIcon(b.name), 'buildings', b.name);

for (const c of civs) {
  for (const g of c.tree ?? []) {
    want(g.icon, protoIcon(g.label), 'buildings', g.label);
    for (const it of g.items) {
      if (it.kind === 'tech') want(it.icon, techIcon(it.label) ?? techIcon(it.target), 'techs', it.label);
      else want(it.icon, protoIcon(it.label), 'units', it.label);
    }
  }
}

// Home City cards: the civ's homecity file lists its card techs; match by display name.
for (const c of civs) {
  const g = gameCivs.get(CIV_NAMES[c.id]);
  const file = g && childText(g, 'homecityfilename');
  const e = file && dataBar.byName.get(`data/${file.toLowerCase()}.xmb`);
  const byName = new Map();
  if (e) {
    const root = parseXmb(dataBar.get(e));
    for (const cardsNode of childrenNamed(root, 'cards')) {
      for (const card of cardsNode.children) {
        const t = techByName.get(childText(card, 'name')?.toLowerCase());
        if (!t?.icon || !t.display) continue;
        if (!byName.has(norm(t.display))) byName.set(norm(t.display), t.icon);
      }
    }
  }
  for (const card of cards[c.id] ?? []) {
    const icon = fuzzy(byName, card.name) ?? techIcon(card.name);
    want(card.icon, icon, 'cards', `${c.name}: ${card.name}`);
  }
}

// The in-game HUD resource icons (food, wood, coin, ...) for costs and stats.
const misses_ui = [];
for (const r of ['food', 'wood', 'gold', 'influence', 'export', 'pop', 'shipment', 'xp', 'villagers', 'time']) {
  const src = `resources/images/hud/resource_${r}.png`;
  if (findIcon(src)) wanted.set(`/img/aoe3de/ui/resource-${r}.png`, { iconPath: src, kind: 'ui' });
  else misses_ui.push(r);
}
if (misses_ui.length) console.log(`  ui: no HUD icon for ${misses_ui.join(', ')}`);

// --- Write WebP files ------------------------------------------------------------
const SIZE = { flags: 256, units: 128, buildings: 128, cards: 128, techs: 96, ui: 64 };
let written = 0, skipped = 0;
console.log(`Extracting ${wanted.size} icons…`);
for (const [dest, { iconPath, kind }] of wanted) {
  const out = path.join('public', dest.replace(/\.[a-z]+$/i, '.webp'));
  if (!FORCE && fs.existsSync(out)) { skipped++; continue; }
  const { bar, e } = findIcon(iconPath);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await sharp(bar.get(e))
    .resize({ width: SIZE[kind], height: kind === 'flags' ? undefined : SIZE[kind], fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82, alphaQuality: 90 })
    .toFile(out);
  if (++written % 250 === 0) console.log(`  ${written}…`);
}

const total = Object.values(misses).reduce((a, l) => a + l.length, 0);
console.log(`Done: ${written} written, ${skipped} already present, ${total} without a game icon (kept on the wiki fallback).`);
for (const [k, l] of Object.entries(misses)) {
  if (l.length) console.log(`  ${k}: ${l.length} unmatched — e.g. ${[...new Set(l)].slice(0, 8).join('; ')}`);
}
