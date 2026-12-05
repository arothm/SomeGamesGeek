// Works out where every image the scraped data references comes from and writes
// src/games/aoe3de/data/image-sources.json:
//   { base: "<wiki image CDN prefix>",
//     local:  [ files present in public/: the data path itself or its .webp variant ],  // e.g. icons extracted from the game
//     remote: { "/img/...data path": "<wiki url suffix>" } }        // fallback
// The site prefers the local file and falls back to the wiki image.
// Wiki URLs come from batched, throttled API calls cached in scripts/.cache, so re-runs are instant.
//
//   node scripts/resolve-images.mjs
import fs from 'node:fs';
import path from 'node:path';
import { getImageUrls } from './lib/wiki.mjs';

const BASE = 'https://static.wikia.nocookie.net/ageofempires/images/';
const manifest = JSON.parse(fs.readFileSync('scripts/.cache/images-needed.json', 'utf8'));
const remote = {};
const local = new Set();
for (const m of manifest) {
  const dataPath = '/' + m.dest;
  const candidates = [dataPath, dataPath.replace(/\.[a-z]+$/i, '.webp')];
  const found = candidates.find((p) => fs.existsSync(path.join('public', p)));
  if (found) local.add(found);
}
let missing = 0;
const isLocal = (p) => local.has(p) || local.has(p.replace(/\.[a-z]+$/i, '.webp'));
const needRemote = manifest.filter((m) => !isLocal('/' + m.dest));
for (const w of new Set(needRemote.map((m) => m.width))) {
  const items = needRemote.filter((m) => m.width === w);
  const urls = await getImageUrls(items.map((m) => m.file), w);
  for (const m of items) {
    const u = urls.get(m.file);
    if (!u) { missing++; continue; }
    remote['/' + m.dest] = u.startsWith(BASE) ? u.slice(BASE.length).replace(/\?cb=\d+$/, '') : u;
  }
}
fs.writeFileSync('src/games/aoe3de/data/image-sources.json', JSON.stringify({ base: BASE, local: [...local], remote }));
console.log(`${local.size} images served locally, ${Object.keys(remote).length} from the wiki, ${missing} unavailable.`);
