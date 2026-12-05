// Polite fetcher for wr-meta.com: one request at a time, a fixed delay between them, an honest
// User-Agent, and a disk cache so pages are downloaded once. Only free, public champion guide pages
// are read (robots.txt allows them); PRO-locked content is never requested or worked around.
import fs from 'node:fs';
import path from 'node:path';
import { UA, sleep } from './wiki.mjs';

export const BASE = 'https://wr-meta.com';
const DELAY_MS = 2500;
let last = 0;

export function createFetcher(cacheDir, { maxAgeHours = 24 } = {}) {
  fs.mkdirSync(cacheDir, { recursive: true });
  const fileFor = (url) => path.join(cacheDir, url.replace(BASE, '').replace(/^\/+/, '').replace(/[^a-z0-9.-]+/gi, '_') || 'index.html');

  return async function get(url, { fresh = false } = {}) {
    const file = fileFor(url);
    if (!fresh && fs.existsSync(file)) {
      const age = (Date.now() - fs.statSync(file).mtimeMs) / 3_600_000;
      if (age < maxAgeHours) return fs.readFileSync(file, 'utf8');
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const wait = last + DELAY_MS - Date.now();
      if (wait > 0) await sleep(wait);
      last = Date.now();
      const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' } });
      if (res.ok) {
        const text = await res.text();
        fs.writeFileSync(file, text);
        return text;
      }
      if (res.status === 403 || res.status === 404) throw new Error(`${res.status} for ${url}`);
      await sleep(10_000 * (attempt + 1)); // 429/5xx: back off, then retry
    }
    throw new Error(`Gave up on ${url}`);
  };
}
