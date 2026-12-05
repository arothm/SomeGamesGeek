// Polite MediaWiki API client for fandom wikis.
// - Every request is throttled (one at a time, fixed delay between them).
// - Every page is cached on disk so re-runs never hit the site again.
// - Pages are fetched in batches of up to 50 titles per request.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const UA = 'SomeGamesGeek-dev/0.1 (fan game-data project; throttled)';
const API_DELAY_MS = 1500;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let lastCall = 0;
async function throttle(delay) {
  const wait = lastCall + delay - Date.now();
  if (wait > 0) await sleep(wait);
  lastCall = Date.now();
}

/**
 * A client for one wiki. `cacheDir` keeps its pages apart from other wikis' pages.
 * @param {string} api  e.g. https://ageofempires.fandom.com/api.php
 * @param {string} cacheDir  e.g. scripts/.cache
 */
export function createWiki(api, cacheDir) {
  cacheDir = path.resolve(cacheDir);
  const pagesDir = path.join(cacheDir, 'pages');
  fs.mkdirSync(pagesDir, { recursive: true });

  async function apiGet(params, attempt = 1) {
    await throttle(API_DELAY_MS);
    const url = api + '?' + new URLSearchParams({ format: 'json', formatversion: '2', ...params });
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.status === 429 || res.status >= 500) {
      if (attempt > 5) throw new Error(`API ${res.status} after retries: ${url}`);
      const backoff = 5000 * attempt;
      console.warn(`  ! HTTP ${res.status}, backing off ${backoff / 1000}s`);
      await sleep(backoff);
      return apiGet(params, attempt + 1);
    }
    if (!res.ok) throw new Error(`API ${res.status}: ${url}`);
    return res.json();
  }

  const cacheFile = (title) =>
    path.join(pagesDir, crypto.createHash('sha1').update(title).digest('hex').slice(0, 16) + '.json');

  function readCached(title) {
    const f = cacheFile(title);
    return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : undefined;
  }

  /**
   * Returns Map<requestedTitle, {title, wikitext} | null> (null = page missing).
   * Follows redirects.
   */
  async function getPages(titles) {
    const out = new Map();
    const todo = [];
    for (const t of new Set(titles)) {
      const c = readCached(t);
      if (c !== undefined) out.set(t, c.missing ? null : c);
      else todo.push(t);
    }
    for (let i = 0; i < todo.length; i += 50) {
      const batch = todo.slice(i, i + 50);
      console.log(`  fetching ${batch.length} page(s) [${i + batch.length}/${todo.length}]`);
      const data = await apiGet({
        action: 'query',
        prop: 'revisions',
        rvprop: 'content',
        rvslots: 'main',
        redirects: '1',
        titles: batch.join('|'),
      });
      const q = data.query ?? {};
      // map requested title -> final title through normalization and redirects
      const hop = new Map();
      for (const n of q.normalized ?? []) hop.set(n.from, n.to);
      for (const r of q.redirects ?? []) hop.set(r.from, r.to);
      const resolve = (t) => {
        const seen = new Set();
        while (hop.has(t) && !seen.has(t)) { seen.add(t); t = hop.get(t); }
        return t;
      };
      const byTitle = new Map((q.pages ?? []).map((p) => [p.title, p]));
      for (const t of batch) {
        const p = byTitle.get(resolve(t));
        const rec = !p || p.missing || !p.revisions
          ? { missing: true }
          : { title: p.title, wikitext: p.revisions[0].slots.main.content };
        fs.writeFileSync(cacheFile(t), JSON.stringify(rec));
        out.set(t, rec.missing ? null : rec);
      }
    }
    return out;
  }

  async function getPage(title) {
    return (await getPages([title])).get(title);
  }

  /** Resolve File: titles to (thumbnail) URLs. Returns Map<fileName, url|null>. */
  async function getImageUrls(fileNames, width) {
    const cacheF = path.join(cacheDir, 'imageinfo.json');
    const cache = fs.existsSync(cacheF) ? JSON.parse(fs.readFileSync(cacheF, 'utf8')) : {};
    const key = (f) => `${width}|${f}`;
    const todo = [...new Set(fileNames)].filter((f) => !(key(f) in cache));
    for (let i = 0; i < todo.length; i += 50) {
      const batch = todo.slice(i, i + 50);
      console.log(`  resolving image urls [${i + batch.length}/${todo.length}]`);
      const data = await apiGet({
        action: 'query',
        prop: 'imageinfo',
        iiprop: 'url',
        ...(width ? { iiurlwidth: String(width) } : {}),
        redirects: '1',
        titles: batch.map((f) => 'File:' + f).join('|'),
      });
      const q = data.query ?? {};
      const hop = new Map();
      for (const n of q.normalized ?? []) hop.set(n.from, n.to);
      for (const r of q.redirects ?? []) hop.set(r.from, r.to);
      const resolve = (t) => { let n = 0; while (hop.has(t) && n++ < 5) t = hop.get(t); return t; };
      const byTitle = new Map((q.pages ?? []).map((p) => [p.title, p]));
      for (const f of batch) {
        const p = byTitle.get(resolve('File:' + f));
        const ii = p?.imageinfo?.[0];
        cache[key(f)] = ii ? (ii.thumburl ?? ii.url) : null;
      }
      fs.writeFileSync(cacheF, JSON.stringify(cache, null, 1));
    }
    return new Map([...new Set(fileNames)].map((f) => [f, cache[key(f)] ?? null]));
  }

  return { api, apiGet, readCached, getPages, getPage, getImageUrls };
}

// The Age of Empires wiki (the original cache layout is kept so existing caches stay valid).
const aoe = createWiki('https://ageofempires.fandom.com/api.php', 'scripts/.cache');
export const API = aoe.api;
export const { apiGet, readCached, getPages, getPage, getImageUrls } = aoe;
