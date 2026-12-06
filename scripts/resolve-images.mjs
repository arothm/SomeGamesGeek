// Works out where every image a game's scraped data references comes from and writes
// src/games/<game>/data/image-sources.json:
//   { base: "<wiki image CDN prefix>",
//     local:  [ files present in public/: the data path itself or its .webp variant ],  // e.g. icons extracted from a game
//     remote: { "/img/...data path": "<wiki url suffix>" } }                       // fallback: the wiki's image
// The site prefers the local file and falls back to the wiki image.
// Wiki URLs come from batched, throttled API calls cached in scripts/.cache, so re-runs are instant.
//
//   node scripts/resolve-images.mjs [aoe3de|aoe4|wildrift]     (default aoe3de)
import fs from 'node:fs';
import path from 'node:path';
import { createWiki, getImageUrls as aoeImageUrls } from './lib/wiki.mjs';

const GAMES = {
  aoe3de: {
    imageUrls: aoeImageUrls,
    base: 'https://static.wikia.nocookie.net/ageofempires/images/',
    manifest: 'scripts/.cache/images-needed.json',
  },
  aoe4: {
    imageUrls: createWiki('https://ageofempires.fandom.com/api.php', 'scripts/.cache/aoe4').getImageUrls,
    base: 'https://static.wikia.nocookie.net/ageofempires/images/',
    manifest: 'scripts/.cache/aoe4/images-needed.json',
  },
  wildrift: {
    imageUrls: createWiki('https://leagueoflegends.fandom.com/api.php', 'scripts/.cache/wildrift').getImageUrls,
    base: 'https://static.wikia.nocookie.net/leagueoflegends/images/',
    manifest: 'scripts/.cache/wildrift/images-needed.json',
  },
};
const game = process.argv[2] ?? 'aoe3de';
const cfg = GAMES[game];
if (!cfg) throw new Error(`Unknown game "${game}". Known: ${Object.keys(GAMES).join(', ')}`);
const BASE = cfg.base;
const manifest = JSON.parse(fs.readFileSync(cfg.manifest, 'utf8'));
const remote = {};
const local = new Set();
for (const m of manifest) {
  const dataPath = '/' + m.dest;
  const candidates = [dataPath, dataPath.replace(/\.[a-z]+$/i, '.webp')];
  const found = candidates.find((p) => fs.existsSync(path.join('public', p)));
  if (found) local.add(found);
}
let missing = 0;
const missed = [];
const isLocal = (p) => local.has(p) || local.has(p.replace(/\.[a-z]+$/i, '.webp'));
const needRemote = manifest.filter((m) => !isLocal('/' + m.dest));
for (const w of new Set(needRemote.map((m) => m.width))) {
  const items = needRemote.filter((m) => m.width === w);
  const urls = await cfg.imageUrls(items.map((m) => m.file), w);
  for (const m of items) {
    const u = urls.get(m.file);
    if (!u) { missing++; missed.push(m.file); continue; }
    remote['/' + m.dest] = u.startsWith(BASE) ? u.slice(BASE.length).replace(/\?cb=\d+$/, '') : u;
  }
}
fs.writeFileSync(`src/games/${game}/data/image-sources.json`, JSON.stringify({ base: BASE, local: [...local], remote }));
console.log(`${game}: ${local.size} images served locally, ${Object.keys(remote).length} from the wiki, ${missing} unavailable.`);
if (missed.length) console.log('  e.g. ' + missed.slice(0, 12).join('; '));
