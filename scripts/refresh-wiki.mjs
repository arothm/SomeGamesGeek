// Drops cached wiki pages that changed since they were saved, so the next scrape fetches only those.
//
//   node scripts/refresh-wiki.mjs aoe3 | aoe4 | wildrift      (then run that game's scrape)
//
// It only asks for the pages' last-edit times (50 titles per request, throttled); the pages themselves are fetched
// by the scraper. Pages that were missing last time are dropped too, in case they exist now.
import fs from 'node:fs';
import path from 'node:path';
import { sleep, UA } from './lib/wiki.mjs';

const AOE = 'https://ageofempires.fandom.com/api.php';
const WIKIS = {
  aoe3: [AOE, 'scripts/.cache'],
  aoe4: [AOE, 'scripts/.cache/aoe4'],
  wildrift: ['https://wiki.leagueoflegends.com/en-us/api.php', 'scripts/.cache/lolwiki'],
};
const [api, dir] = WIKIS[process.argv[2]] ?? [];
if (!api) { console.error(`Usage: node scripts/refresh-wiki.mjs ${Object.keys(WIKIS).join(' | ')}`); process.exit(1); }

const pages = path.resolve(dir, 'pages');
const byTitle = new Map(); // final title -> [{ file, saved }]
let missing = 0;
for (const f of fs.readdirSync(pages)) {
  const file = path.join(pages, f), rec = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (rec.missing) { fs.unlinkSync(file); missing++; continue; }
  if (!byTitle.has(rec.title)) byTitle.set(rec.title, []);
  byTitle.get(rec.title).push({ file, saved: fs.statSync(file).mtimeMs });
}

const titles = [...byTitle.keys()], changed = [];
for (let i = 0; i < titles.length; i += 50) {
  if (i) await sleep(1500);
  const q = new URLSearchParams({ format: 'json', formatversion: '2', action: 'query', prop: 'revisions', rvprop: 'timestamp', titles: titles.slice(i, i + 50).join('|') });
  const res = await fetch(api, { method: 'POST', headers: { 'User-Agent': UA }, body: q });
  if (!res.ok) throw new Error(`API ${res.status}: stopped; pages not checked yet keep their saved copy`);
  for (const p of (await res.json()).query?.pages ?? []) {
    const t = Date.parse(p.revisions?.[0]?.timestamp ?? '');
    for (const c of byTitle.get(p.title) ?? []) if (p.missing || t > c.saved) { fs.unlinkSync(c.file); changed.push(p.title); }
  }
}
console.log(`${titles.length} pages checked, ${changed.length} changed, ${missing} missing ones to try again`);
console.log([...new Set(changed)].slice(0, 80).join(', '));
