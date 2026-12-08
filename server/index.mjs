// Small API server for saving Forge Master builds under a username and a 6-digit PIN. No email, no accounts
// beyond that, no dependencies: Node 18+ only. Builds are stored as one JSON file per username.
//
//   node server/index.mjs
//
// Environment:
//   PORT=8787            port to listen on
//   HOST=127.0.0.1       address to listen on (keep it local and put nginx/Caddy in front)
//   DATA_DIR=server-data where the build files go (back this folder up)
//   TRUST_PROXY=1        take the client IP from X-Forwarded-For (set it when behind a reverse proxy)
//   STATIC_DIR=dist      optional: also serve the built site from this folder (single-page app fallback)
//
// API (POST, JSON body):
//   /api/fm/save  { username, pin, data }  -> { ok, created, savedAt }   first save claims the username
//   /api/fm/load  { username, pin }        -> { ok, data, savedAt }
//
// A 6-digit PIN can be guessed by trying them all, so wrong PINs are limited: 5 wrong tries lock the username for
// 15 minutes (doubling each time, up to a day), and one IP gets 20 wrong tries an hour across all usernames.
// PINs are stored only as salted scrypt hashes.
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const PORT = +(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? '127.0.0.1';
const DATA_DIR = path.resolve(process.env.DATA_DIR ?? 'server-data');
const BUILD_DIR = path.join(DATA_DIR, 'fm-builds');
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const STATIC_DIR = process.env.STATIC_DIR ? path.resolve(process.env.STATIC_DIR) : null;

const MAX_BODY = 200 * 1024;
const MAX_DATA = 100 * 1024;
const USER_RE = /^[a-z0-9_.-]{3,24}$/;
const PIN_RE = /^\d{6}$/;
const LOCK_AFTER = 5;
const LOCK_BASE_MS = 15 * 60 * 1000;
const LOCK_MAX_MS = 24 * 60 * 60 * 1000;
const IP_FAILS_PER_HOUR = 20;
const IP_REQUESTS_PER_MINUTE = 60;
const IP_NEW_USERS_PER_DAY = 10;

fs.mkdirSync(BUILD_DIR, { recursive: true });

// --- Helpers ----------------------------------------------------------------------------------
class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}

const hashPin = async (pin, salt) => (await scrypt(pin, salt, 32, { N: 16384, r: 8, p: 1 })).toString('base64');
const DUMMY_SALT = crypto.randomBytes(16).toString('base64');

const userFile = (u) => path.join(BUILD_DIR, `${u}.json`);
async function readUser(u) {
  try { return JSON.parse(await fsp.readFile(userFile(u), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
async function writeUser(u, rec) {
  const tmp = `${userFile(u)}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(rec));
  await fsp.rename(tmp, userFile(u));
}

/** One operation at a time per username, so two saves can't interleave. */
const queues = new Map();
function withUser(u, fn) {
  const prev = queues.get(u) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => {});
  queues.set(u, tail);
  tail.then(() => { if (queues.get(u) === tail) queues.delete(u); });
  return run;
}

/** Sliding-window counters per IP, in memory. */
const windows = new Map();
function hits(key, windowMs) {
  const now = Date.now();
  const list = (windows.get(key) ?? []).filter((t) => now - t < windowMs);
  windows.set(key, list);
  return list;
}
const count = (key, windowMs) => hits(key, windowMs).length;
const note = (key, windowMs) => hits(key, windowMs).push(Date.now());
setInterval(() => {
  const now = Date.now();
  for (const [k, list] of windows) if (!list.some((t) => now - t < 24 * 3600e3)) windows.delete(k);
}, 10 * 60e3).unref();

function clientIp(req) {
  if (TRUST_PROXY) {
    const fwd = req.headers['x-forwarded-for'];
    if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress ?? 'unknown';
}

async function readJson(req) {
  if (!(req.headers['content-type'] ?? '').startsWith('application/json')) throw new HttpError(415, 'Send JSON.');
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw new HttpError(413, 'Too big.');
    chunks.push(c);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new HttpError(400, 'Bad JSON.'); }
}

function credentials(body) {
  const username = String(body?.username ?? '').trim().toLowerCase();
  const pin = String(body?.pin ?? '');
  if (!USER_RE.test(username)) throw new HttpError(400, 'Username: 3 to 24 letters, digits, dots, dashes or underscores.');
  if (!PIN_RE.test(pin)) throw new HttpError(400, 'The PIN is 6 digits.');
  return { username, pin };
}

/** Check the PIN with lockout. Returns the record; throws 401/423 on a wrong PIN or a locked username. */
async function verify(rec, username, pin, ip) {
  const now = Date.now();
  if (rec.lockedUntil && rec.lockedUntil > now) {
    throw new HttpError(423, 'Too many wrong PINs for this username. Try again later.', { retryAfter: Math.ceil((rec.lockedUntil - now) / 1000) });
  }
  const given = Buffer.from(await hashPin(pin, rec.salt), 'base64');
  if (crypto.timingSafeEqual(given, Buffer.from(rec.hash, 'base64'))) {
    if (rec.failures || rec.lockLevel) { rec.failures = 0; rec.lockLevel = 0; rec.lockedUntil = 0; await writeUser(username, rec); }
    return rec;
  }
  note(`fail:${ip}`, 3600e3);
  rec.failures = (rec.failures ?? 0) + 1;
  if (rec.failures >= LOCK_AFTER) {
    rec.lockLevel = (rec.lockLevel ?? 0) + 1;
    rec.lockedUntil = now + Math.min(LOCK_MAX_MS, LOCK_BASE_MS * 2 ** (rec.lockLevel - 1));
    rec.failures = 0;
  }
  await writeUser(username, rec);
  throw new HttpError(401, 'Wrong username or PIN.');
}

// --- API ----------------------------------------------------------------------------------------
async function save(body, ip) {
  const { username, pin } = credentials(body);
  const data = body?.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(400, 'Nothing to save.');
  const json = JSON.stringify(data);
  if (json.length > MAX_DATA) throw new HttpError(413, 'This build is too big to save.');
  return withUser(username, async () => {
    const now = Date.now();
    let rec = await readUser(username);
    let created = false;
    if (!rec) {
      if (count(`new:${ip}`, 24 * 3600e3) >= IP_NEW_USERS_PER_DAY) throw new HttpError(429, 'Too many new usernames from your network today.');
      const salt = crypto.randomBytes(16).toString('base64');
      rec = { username, salt, hash: await hashPin(pin, salt), created: now, failures: 0, lockLevel: 0, lockedUntil: 0 };
      note(`new:${ip}`, 24 * 3600e3);
      created = true;
    } else {
      await verify(rec, username, pin, ip);
    }
    rec.data = JSON.parse(json);
    rec.savedAt = now;
    await writeUser(username, rec);
    return { ok: true, created, savedAt: now };
  });
}

async function load(body, ip) {
  const { username, pin } = credentials(body);
  return withUser(username, async () => {
    const rec = await readUser(username);
    if (!rec) {
      await hashPin(pin, DUMMY_SALT); // same time as a real check, so unknown names don't stand out
      note(`fail:${ip}`, 3600e3);
      throw new HttpError(401, 'Wrong username or PIN.');
    }
    await verify(rec, username, pin, ip);
    return { ok: true, data: rec.data ?? null, savedAt: rec.savedAt ?? null };
  });
}

const ROUTES = { '/api/fm/save': save, '/api/fm/load': load };

// --- Static site (optional) -------------------------------------------------------------------------
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};
async function serveStatic(req, res) {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = path.join(STATIC_DIR, path.normalize(url).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(STATIC_DIR)) { res.writeHead(403).end(); return; }
  let stat = await fsp.stat(file).catch(() => null);
  if (stat?.isDirectory()) { file = path.join(file, 'index.html'); stat = await fsp.stat(file).catch(() => null); }
  if (!stat) { file = path.join(STATIC_DIR, 'index.html'); stat = await fsp.stat(file).catch(() => null); }
  if (!stat) { res.writeHead(404).end('Not found'); return; }
  const ext = path.extname(file);
  res.writeHead(200, {
    'Content-Type': TYPES[ext] ?? 'application/octet-stream',
    'Cache-Control': file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (req.method === 'HEAD') { res.end(); return; }
  fs.createReadStream(file).pipe(res);
}

// --- Server ---------------------------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  const ip = clientIp(req);
  const pathname = new URL(req.url, 'http://x').pathname;
  if (pathname.startsWith('/api/')) {
    const send = (status, body, headers = {}) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
      res.end(JSON.stringify(body));
    };
    try {
      const route = ROUTES[pathname];
      if (!route) throw new HttpError(404, 'Not found.');
      if (req.method !== 'POST') throw new HttpError(405, 'Use POST.');
      if (count(`req:${ip}`, 60e3) >= IP_REQUESTS_PER_MINUTE) throw new HttpError(429, 'Slow down a little.', { retryAfter: 60 });
      note(`req:${ip}`, 60e3);
      if (count(`fail:${ip}`, 3600e3) >= IP_FAILS_PER_HOUR) throw new HttpError(429, 'Too many wrong PINs from your network. Try again in an hour.', { retryAfter: 3600 });
      send(200, await route(await readJson(req), ip));
    } catch (e) {
      if (e instanceof HttpError) {
        send(e.status, { ok: false, error: e.message, ...e.extra }, e.extra.retryAfter ? { 'Retry-After': String(e.extra.retryAfter) } : {});
      } else {
        console.error(e);
        send(500, { ok: false, error: 'Server error.' });
      }
    }
    return;
  }
  if (STATIC_DIR && (req.method === 'GET' || req.method === 'HEAD')) { await serveStatic(req, res).catch(() => res.writeHead(500).end()); return; }
  res.writeHead(404).end('Not found');
});
server.listen(PORT, HOST, () => console.log(`Build saves on http://${HOST}:${PORT} (data in ${DATA_DIR}${STATIC_DIR ? `, site from ${STATIC_DIR}` : ''})`));
