// Small API server for SomeGamesGeek accounts: a username and a 6-digit PIN, no email. One account works for every
// game on the site, keeps a little saved data per game, and can hold a membership paid through Gumroad.
// No dependencies: Node 18+ only. Each account is one JSON file.
//
//   node server/index.mjs
//
// Environment (or KEY=VALUE lines in DATA_DIR/server.env, which never override real environment variables):
//   PORT=8787               port to listen on
//   HOST=127.0.0.1          address to listen on (keep it local and put nginx/Caddy in front)
//   DATA_DIR=server-data    where accounts go (back this folder up)
//   TRUST_PROXY=1           take the client IP and https from X-Forwarded-For / X-Forwarded-Proto (behind a proxy)
//   STATIC_DIR=dist         optional: also serve the built site from this folder (single-page app fallback)
//   ADMIN_USERS=name,name   accounts that can read the feedback inbox (/admin/feedback on the site)
//   GIFTED_MEMBERS=name,name  accounts that are members for good, free (no payment, nothing to cancel)
//   FEEDBACK_WEBHOOK_URL=   optional: Discord or Slack incoming webhook that gets each new feedback message
//   SESSION_SECRET=...      optional: signs sign-in cookies; made and kept in DATA_DIR/session-secret if not set
//
// Membership through Gumroad (until GUMROAD_PRODUCT_ID, GUMROAD_PRODUCT_URL and GUMROAD_PING_KEY are set, new memberships are off):
//   GUMROAD_PRODUCT_ID      the membership's product id (Gumroad > product > Content > license key block)
//   GUMROAD_PRODUCT_URL     its page, e.g. https://you.gumroad.com/l/membership
//   GUMROAD_PING_KEY        a long random string; Gumroad's Ping URL is PUBLIC_URL/api/gumroad/ping/<this key>
//   GUMROAD_PING_SECRET     optional: Gumroad's ping signing secret (or GUMROAD_PING_SECRET_FILE), checked when set
//   GUMROAD_PRICE_LABEL     price shown on the site, e.g. "$1.99 every 6 months" (the default)
//   GUMROAD_TRIAL=1         say on the site that new members get a 7-day free trial. Turn it on together with the product's own
//                           "Offer a free trial" (one week) in Gumroad; trials are recognised either way
// Every purchase is checked with Gumroad's license API before it counts, so a ping is only ever a hint.
// When neither Gumroad nor PayPal is set up, members-only features are open to everyone.
//
// PayPal (memberships taken before the move to Gumroad keep working; new ones go to Gumroad when it is set up):
//   PAYPAL_CLIENT_ID        client id of the REST app (developer.paypal.com > Apps & Credentials)
//   PAYPAL_CLIENT_SECRET    its secret (or PAYPAL_CLIENT_SECRET_FILE: a file holding it). Never put it in the site.
//   PAYPAL_PLAN_ID          the monthly plan (scripts/paypal-setup.mjs makes it)
//   PAYPAL_WEBHOOK_ID       id of the webhook that points at /api/paypal/webhook (scripts/paypal-setup.mjs makes it)
//   PAYPAL_ENV=live         or sandbox, for testing with PayPal's sandbox accounts
//   PAYPAL_PRICE_LABEL      price shown on the site (scripts/paypal-setup.mjs sets it), default "monthly"
//   PUBLIC_URL              the site's address, e.g. https://somegamesgeek.online, where PayPal sends people back
//                           and where Gumroad's "Continue shopping" button leads
//
// API (JSON):
//   GET  /api/auth/me                                -> { ok, user|null, billing }
//   POST /api/auth/signup  { username, pin }         -> { ok, user }   sets the session cookie
//   POST /api/auth/login   { username, pin }         -> { ok, user }
//   POST /api/auth/logout                            -> { ok }
//   POST /api/auth/pin     { pin, newPin }           -> { ok }         signs out every other device
//   POST /api/auth/delete  { pin }                   -> { ok }
//   GET  /api/data/:game                             -> { ok, data, savedAt }
//   PUT  /api/data/:game   { data }                  -> { ok, savedAt } members only while billing is on
//   POST /api/billing/subscribe                      -> { ok, url }    Gumroad checkout (or PayPal's page when only PayPal is set up)
//   POST /api/billing/link { licenseKey }            -> { ok, user }   links a Gumroad purchase made without the site's checkout link
//   POST /api/billing/refresh                        -> { ok, user }   re-reads the membership from Gumroad or PayPal now
//   POST /api/billing/confirm { subscriptionId }     -> { ok, user, pending? }   PayPal: checks it after the return
//   POST /api/billing/cancel                         -> { ok, user }   PayPal: cancels; membership runs to the paid date
//   POST /api/gumroad/ping/:key                      Gumroad Ping (sales and refunds); each purchase is re-checked with Gumroad
//   POST /api/paypal/webhook                         PayPal notifications (checked with PayPal, then re-read from it)
//   POST /api/feedback     { game, page, kind, message, contact?, named? } -> { ok }   anyone, rate limited
//   GET  /api/admin/feedback?status=new|done|all     -> { ok, items }     admins only
//   POST /api/admin/feedback/:id { status }          -> { ok }            new, done or deleted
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
const DATA_DIR = path.resolve(process.env.DATA_DIR ?? 'server-data');
loadEnvFile(path.join(DATA_DIR, 'server.env'));

const PORT = +(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? '127.0.0.1';
const ACCOUNT_DIR = path.join(DATA_DIR, 'accounts');
const LEGACY_DIR = path.join(DATA_DIR, 'fm-builds'); // saves from before accounts covered the whole site
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const STATIC_DIR = process.env.STATIC_DIR ? path.resolve(process.env.STATIC_DIR) : null;

const GAMES = new Set(['aoe2de', 'aoe3de', 'aoe4', 'lol', 'wildrift', 'forgemaster']);
/** Saved data that needs a membership while billing is on. */
const MEMBERS_ONLY_DATA = new Set(['forgemaster']);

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
const FEEDBACK_DIR = path.join(DATA_DIR, 'feedback');
const FEEDBACK_KINDS = new Set(['bug', 'idea', 'data', 'other']);
const FEEDBACK_PER_IP_HOUR = 5;
const FEEDBACK_PER_IP_DAY = 20;
const FEEDBACK_PER_DAY = 500; // everyone together, so a flood can't fill the disk
const FEEDBACK_KEEP_MS = 365 * 24 * 3600e3; // the privacy notice promises at most 12 months
const ADMINS = new Set(String(process.env.ADMIN_USERS ?? '').split(',').map((u) => u.trim().toLowerCase()).filter(Boolean));
const GIFTED = new Set(String(process.env.GIFTED_MEMBERS ?? '').split(',').map((u) => u.trim().toLowerCase()).filter(Boolean));
const FEEDBACK_WEBHOOK = process.env.FEEDBACK_WEBHOOK_URL ?? '';
const COOKIE = 'sgg_session';
const SESSION_DAYS = 30;
const SESSION_RENEW_MS = 7 * 24 * 3600e3;

fs.mkdirSync(ACCOUNT_DIR, { recursive: true });
fs.mkdirSync(FEEDBACK_DIR, { recursive: true });

function loadEnvFile(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return; }
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

// --- PayPal settings --------------------------------------------------------------------------
function readKeyFile(file) {
  try { return fs.readFileSync(file, 'utf8').trim().replace(/^(client\s*)?secret:\s*/i, '').trim(); } catch { return ''; }
}
const PAYPAL = {
  clientId: process.env.PAYPAL_CLIENT_ID ?? '',
  secret: process.env.PAYPAL_CLIENT_SECRET || (process.env.PAYPAL_CLIENT_SECRET_FILE ? readKeyFile(process.env.PAYPAL_CLIENT_SECRET_FILE) : ''),
  planId: process.env.PAYPAL_PLAN_ID ?? '',
  webhookId: process.env.PAYPAL_WEBHOOK_ID ?? '',
  priceLabel: process.env.PAYPAL_PRICE_LABEL || 'monthly',
  sandbox: (process.env.PAYPAL_ENV ?? 'live').toLowerCase() === 'sandbox',
  publicUrl: String(process.env.PUBLIC_URL ?? '').replace(/\/+$/, ''),
};
PAYPAL.api = PAYPAL.sandbox ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';
PAYPAL.enabled = !!(PAYPAL.clientId && PAYPAL.secret && PAYPAL.planId && PAYPAL.webhookId);

// --- Gumroad settings -------------------------------------------------------------------------
const GUMROAD = {
  productId: process.env.GUMROAD_PRODUCT_ID ?? '',
  productUrl: String(process.env.GUMROAD_PRODUCT_URL ?? '').replace(/\/+$/, ''),
  pingKey: process.env.GUMROAD_PING_KEY ?? '',
  pingSecret: process.env.GUMROAD_PING_SECRET || (process.env.GUMROAD_PING_SECRET_FILE ? readKeyFile(process.env.GUMROAD_PING_SECRET_FILE) : ''),
  priceLabel: process.env.GUMROAD_PRICE_LABEL || '$1.99 every 6 months',
  trial: process.env.GUMROAD_TRIAL === '1',
  api: String(process.env.GUMROAD_API_BASE || 'https://api.gumroad.com').replace(/\/+$/, ''), // only changed for tests
};
GUMROAD.urlOk = /^https:\/\/[a-z0-9-]+\.gumroad\.com\/l\/[A-Za-z0-9_-]+$/.test(GUMROAD.productUrl);
GUMROAD.enabled = !!(GUMROAD.productId && GUMROAD.urlOk && GUMROAD.pingKey.length >= 16);
const gumroadMissing = Object.entries({ GUMROAD_PRODUCT_ID: GUMROAD.productId, GUMROAD_PRODUCT_URL: GUMROAD.urlOk, GUMROAD_PING_KEY: GUMROAD.pingKey.length >= 16 })
  .filter(([, v]) => !v).map(([k]) => k);
/** Members-only features need a membership once either provider is set up. */
const BILLING_ON = GUMROAD.enabled || PAYPAL.enabled;
const missing = Object.entries({ PAYPAL_CLIENT_ID: PAYPAL.clientId, PAYPAL_CLIENT_SECRET: PAYPAL.secret, PAYPAL_PLAN_ID: PAYPAL.planId, PAYPAL_WEBHOOK_ID: PAYPAL.webhookId })
  .filter(([, v]) => !v).map(([k]) => k);

// --- Helpers ----------------------------------------------------------------------------------
class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}

const hashPin = async (pin, salt) => (await scrypt(pin, salt, 32, { N: 16384, r: 8, p: 1 })).toString('base64');
const DUMMY_SALT = crypto.randomBytes(16).toString('base64');

function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const file = path.join(DATA_DIR, 'session-secret');
  try { return fs.readFileSync(file, 'utf8').trim(); } catch { /* make one */ }
  const s = crypto.randomBytes(32).toString('base64url');
  fs.writeFileSync(file, s, { mode: 0o600 });
  return s;
}
const SECRET = sessionSecret();

async function readJsonFile(file) {
  try { return JSON.parse(await fsp.readFile(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
async function writeJsonFile(file, rec) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(rec));
  await fsp.rename(tmp, file);
}
const accountFile = (u) => path.join(ACCOUNT_DIR, `${u}.json`);
const readAccount = (u) => readJsonFile(accountFile(u));
async function writeAccount(rec) {
  await writeJsonFile(accountFile(rec.username), rec);
  indexBilling(rec);
}

/** One operation at a time per username, so two writes can't interleave. */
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
const isHttps = (req) => req.socket.encrypted || (TRUST_PROXY && String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim() === 'https');

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw new HttpError(413, 'Too big.');
    chunks.push(c);
  }
  return Buffer.concat(chunks).toString('utf8');
}
async function readJson(req) {
  if (!(req.headers['content-type'] ?? '').startsWith('application/json')) throw new HttpError(415, 'Send JSON.');
  const text = await readBody(req);
  if (!text) return {};
  try { return JSON.parse(text); } catch { throw new HttpError(400, 'Bad JSON.'); }
}

const checkUsername = (v) => {
  const username = String(v ?? '').trim().toLowerCase();
  if (!USER_RE.test(username)) throw new HttpError(400, 'Username: 3 to 24 letters, digits, dots, dashes or underscores.');
  return username;
};
const checkPin = (v, what = 'The PIN') => {
  const pin = String(v ?? '');
  if (!PIN_RE.test(pin)) throw new HttpError(400, `${what} is 6 digits.`);
  return pin;
};

/** Check the PIN with lockout. Throws 401/423 on a wrong PIN or a locked username. */
async function verify(rec, pin, ip, save = writeAccount) {
  const now = Date.now();
  if (rec.lockedUntil && rec.lockedUntil > now) {
    throw new HttpError(423, 'Too many wrong PINs for this username. Try again later.', { retryAfter: Math.ceil((rec.lockedUntil - now) / 1000) });
  }
  const given = Buffer.from(await hashPin(pin, rec.salt), 'base64');
  if (crypto.timingSafeEqual(given, Buffer.from(rec.hash, 'base64'))) {
    if (rec.failures || rec.lockLevel) { rec.failures = 0; rec.lockLevel = 0; rec.lockedUntil = 0; await save(rec); }
    return rec;
  }
  note(`fail:${ip}`, 3600e3);
  rec.failures = (rec.failures ?? 0) + 1;
  if (rec.failures >= LOCK_AFTER) {
    rec.lockLevel = (rec.lockLevel ?? 0) + 1;
    rec.lockedUntil = now + Math.min(LOCK_MAX_MS, LOCK_BASE_MS * 2 ** (rec.lockLevel - 1));
    rec.failures = 0;
  }
  await save(rec);
  throw new HttpError(401, 'Wrong username or PIN.');
}

// --- Sessions -----------------------------------------------------------------------------------
// The cookie holds username, issue time and the account's session version, signed with SECRET. Changing the PIN or
// deleting the account bumps the version, which signs out every device.
const sign = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');
function makeToken(rec) {
  const body = `${Buffer.from(rec.username).toString('base64url')}.${Date.now()}.${rec.sessionVersion ?? 0}`;
  return `${body}.${sign(body)}`;
}
function parseToken(token) {
  const parts = String(token ?? '').split('.');
  if (parts.length !== 4) return null;
  const body = parts.slice(0, 3).join('.');
  const want = Buffer.from(sign(body));
  const got = Buffer.from(parts[3]);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  const issued = +parts[1];
  if (!Number.isFinite(issued) || Date.now() - issued > SESSION_DAYS * 24 * 3600e3) return null;
  return { username: Buffer.from(parts[0], 'base64url').toString('utf8'), issued, version: +parts[2] };
}
function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function sessionCookie(req, value, maxAge) {
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${isHttps(req) ? '; Secure' : ''}`;
}
const setSession = (ctx, rec) => ctx.cookies.push(sessionCookie(ctx.req, makeToken(rec), SESSION_DAYS * 24 * 3600));
const clearSession = (ctx) => ctx.cookies.push(sessionCookie(ctx.req, '', 0));

/** The signed-in account, or null. Renews the cookie once a week. */
async function currentAccount(ctx) {
  const t = parseToken(cookies(ctx.req)[COOKIE]);
  if (!t || !USER_RE.test(t.username)) return null;
  const rec = await readAccount(t.username);
  if (!rec || (rec.sessionVersion ?? 0) !== t.version) { clearSession(ctx); return null; }
  if (Date.now() - t.issued > SESSION_RENEW_MS) setSession(ctx, rec);
  return rec;
}
async function requireAccount(ctx) {
  const rec = await currentAccount(ctx);
  if (!rec) throw new HttpError(401, 'Sign in first.', { signedOut: true });
  return rec;
}

// --- Membership ---------------------------------------------------------------------------------
// A membership is on while Gumroad or PayPal says the subscription is running (also while a failed payment is being
// retried), and after a cancel until the end of the period already paid for. Accounts in GIFTED_MEMBERS are members for good.
const gifted = (rec) => !!rec && GIFTED.has(rec.username);
const isMember = (rec) => {
  if (gifted(rec)) return true;
  const b = rec?.billing;
  if (!b) return false;
  if (b.status === 'active' || b.status === 'past_due') return true;
  return !!b.paidThrough && Date.parse(b.paidThrough) > Date.now();
};
/** Members-only features are open to everyone while billing is off. */
const entitled = (rec) => !BILLING_ON || isMember(rec);
const running = (b) => b?.status === 'active' || b?.status === 'past_due';

function publicUser(rec) {
  const b = rec.billing;
  const on = running(b);
  return {
    username: rec.username,
    created: rec.created,
    member: isMember(rec),
    subscription: b ? {
      provider: b.provider ?? 'paypal', status: b.status,
      renewsAt: on ? b.nextBillingAt ?? null : null, endsAt: on ? null : b.paidThrough ?? null,
      ...(b.trialEndsAt && Date.parse(b.trialEndsAt) > Date.now() && isMember(rec) ? { trialEndsAt: b.trialEndsAt } : {}),
      // Gumroad's own page for this membership, where the member cancels or changes the card (Gumroad has no cancel API).
      // A buyer who isn't signed in to Gumroad gets a one-time link by email to confirm it's them.
      ...(on && b.provider === 'gumroad' && b.subscriptionId
        ? { manageUrl: `https://gumroad.com/subscriptions/${encodeURIComponent(b.subscriptionId)}/manage` } : {}),
    } : null,
    games: Object.fromEntries(Object.entries(rec.games ?? {}).map(([g, v]) => [g, { savedAt: v.savedAt ?? null }])),
    ...(ADMINS.has(rec.username) ? { admin: true } : {}),
    ...(gifted(rec) ? { gifted: true } : {}),
  };
}
/** What the site needs to offer a membership. The Gumroad checkout link carries a signed reference to the account. */
function billingInfo(rec) {
  if (GUMROAD.enabled) {
    return { enabled: true, provider: 'gumroad', price: GUMROAD.priceLabel, ...(GUMROAD.trial ? { trialDays: 7 } : {}), ...(rec ? { checkoutUrl: gumroadCheckoutUrl(rec.username) } : {}) };
  }
  if (PAYPAL.enabled) return { enabled: true, provider: 'paypal', sandbox: PAYPAL.sandbox, price: PAYPAL.priceLabel };
  return { enabled: false };
}

/** Subscription id or Gumroad license key -> username, so notifications and checks still find the account. */
const billingIndex = new Map();
function indexBilling(rec) {
  if (rec.billing?.subscriptionId) billingIndex.set(rec.billing.subscriptionId, rec.username);
  if (rec.billing?.licenseKey) billingIndex.set(rec.billing.licenseKey, rec.username);
}
function unindexBilling(b) {
  for (const k of [b?.subscriptionId, b?.licenseKey, b?.customerId]) if (k) billingIndex.delete(k);
}
for (const f of fs.readdirSync(ACCOUNT_DIR)) {
  if (!f.endsWith('.json')) continue;
  try { indexBilling(JSON.parse(fs.readFileSync(path.join(ACCOUNT_DIR, f), 'utf8'))); } catch { /* skip a bad file */ }
}

let token = { value: '', until: 0 };
async function paypalToken() {
  if (token.value && Date.now() < token.until) return token.value;
  const res = await fetch(`${PAYPAL.api}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${PAYPAL.clientId}:${PAYPAL.secret}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  const json = res ? await res.json().catch(() => null) : null;
  if (!res?.ok || !json?.access_token) {
    console.error(`PayPal sign-in: ${res?.status ?? 'no response'} ${json?.error ?? ''}`);
    throw new HttpError(502, 'The payment provider did not answer. Try again in a minute.');
  }
  token = { value: json.access_token, until: Date.now() + Math.max(60, (json.expires_in ?? 3600) - 120) * 1000 };
  return token.value;
}

/** A PayPal REST call. body may be an object or a ready JSON string. */
async function paypal(method, url, body) {
  if (!PAYPAL.clientId || !PAYPAL.secret) throw new HttpError(503, 'Payments are not set up.');
  const res = await fetch(PAYPAL.api + url, {
    method,
    headers: { Authorization: `Bearer ${await paypalToken()}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  if (res?.status === 204) return {};
  const json = res ? await res.json().catch(() => null) : null;
  if (!res?.ok) {
    console.error(`PayPal ${method} ${url}: ${res?.status ?? 'no response'} ${json?.name ?? ''} ${json?.details?.[0]?.issue ?? ''}`);
    if (res?.status === 401) token = { value: '', until: 0 };
    throw new HttpError(502, 'The payment provider did not answer. Try again in a minute.');
  }
  return json ?? {};
}

const getSubscription = (id) => paypal('GET', `/v1/billing/subscriptions/${encodeURIComponent(id)}`);
const SUB_ID = /^I-[A-Z0-9]{6,40}$/;
/** A date some months later; the 31st becomes the last day of a shorter month. */
function addMonths(iso, months) {
  const d = new Date(iso), day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return d.toISOString();
}
const addMonth = (iso) => addMonths(iso, 1); // PayPal memberships are monthly

/** Store a PayPal subscription on its account, unless we already have a newer state of it. */
async function applySubscription(sub, hint) {
  if (sub.plan_id !== PAYPAL.planId) { console.warn(`PayPal subscription ${sub.id} is for another plan`); return null; }
  const username = [sub.custom_id, hint, billingIndex.get(sub.id)]
    .map((u) => String(u ?? '').toLowerCase()).find((u) => USER_RE.test(u));
  if (!username) { console.warn(`PayPal subscription ${sub.id} has no account`); return null; }
  return withUser(username, async () => {
    const rec = await readAccount(username);
    if (!rec) { console.warn(`PayPal subscription ${sub.id} for missing account ${username}`); return null; }
    const raw = String(sub.status ?? '').toLowerCase();
    const info = sub.billing_info ?? {};
    const status = raw === 'active' ? ((info.failed_payments_count ?? 0) > 0 ? 'past_due' : 'active')
      : raw === 'cancelled' ? 'canceled' : raw === 'approval_pending' || raw === 'approved' ? 'pending' : raw; // suspended, expired
    const updatedAt = Date.parse(sub.status_update_time ?? sub.update_time ?? '') || Date.now();
    const old = rec.billing;
    const same = old?.subscriptionId === sub.id;
    // A different subscription that never got going must not overwrite a live membership.
    if (old && !same && isMember(rec) && status !== 'active') return rec;
    // Paid up to: the next billing date while it runs; after a cancel, what we knew, or a month after the last payment.
    const lastPaid = info.last_payment?.time ?? null;
    let paidThrough = same ? old.paidThrough ?? null : null;
    if (status === 'active' && info.next_billing_time) paidThrough = info.next_billing_time;
    else if (lastPaid && (!paidThrough || Date.parse(addMonth(lastPaid)) > Date.parse(paidThrough))) paidThrough = addMonth(lastPaid);
    if (status === 'pending') paidThrough = same ? old.paidThrough ?? null : null;
    rec.billing = {
      subscriptionId: sub.id,
      status,
      nextBillingAt: info.next_billing_time ?? null,
      paidThrough,
      checkedAt: Date.now(),
      updatedAt: same && old.updatedAt > updatedAt ? old.updatedAt : updatedAt,
    };
    await writeAccount(rec);
    return rec;
  });
}

/** Re-read a membership from Gumroad or PayPal once in a while (or now, with force), in case a notification went missing. */
async function refreshBilling(rec, force = false) {
  const b = rec?.billing;
  if (!b) return rec;
  if (!force && Date.now() - (b.checkedAt ?? 0) < (b.provider === 'gumroad' ? 6 : 12) * 3600e3) return rec;
  if (!force && !running(b) && !isMember(rec)) return rec; // ended long ago: nothing will change by itself
  try {
    if (b.provider === 'gumroad') {
      if (!GUMROAD.productId || !b.licenseKey) return rec;
      const purchase = await verifyLicense(b.licenseKey);
      return (purchase ? await applyPurchase(purchase, rec.username) : null) ?? rec;
    }
    if (!PAYPAL.enabled || !b.subscriptionId) return rec;
    return (await applySubscription(await getSubscription(b.subscriptionId), rec.username)) ?? rec;
  } catch (e) {
    if (force) throw e;
    return rec;
  }
}

/** PayPal checks its own signature. The event is sent back exactly as it came, since re-encoding it can break the check. */
async function verifyWebhook(raw, h) {
  const header = (k) => JSON.stringify(String(h[k] ?? ''));
  const body = `{"auth_algo":${header('paypal-auth-algo')},"cert_url":${header('paypal-cert-url')},"transmission_id":${header('paypal-transmission-id')},`
    + `"transmission_sig":${header('paypal-transmission-sig')},"transmission_time":${header('paypal-transmission-time')},`
    + `"webhook_id":${JSON.stringify(PAYPAL.webhookId)},"webhook_event":${raw}}`;
  const r = await paypal('POST', '/v1/notifications/verify-webhook-signature', body);
  return r.verification_status === 'SUCCESS';
}

async function webhook(req) {
  if (!PAYPAL.enabled) throw new HttpError(503, 'Not set up.');
  const raw = await readBody(req);
  let event;
  try { event = JSON.parse(raw); } catch { throw new HttpError(400, 'Bad JSON.'); }
  if (!(await verifyWebhook(raw, req.headers))) throw new HttpError(401, 'Bad signature.');
  const type = String(event.event_type ?? '');
  const r = event.resource ?? {};
  const id = type.startsWith('BILLING.SUBSCRIPTION.') ? r.id : r.billing_agreement_id;
  // Whatever the notification says, the state stored is the one PayPal gives when asked.
  if (SUB_ID.test(String(id ?? ''))) await applySubscription(await getSubscription(id));
  return { ok: true };
}

// --- Gumroad ------------------------------------------------------------------------------------
const LICENSE_RE = /^[A-F0-9]{8}-[A-F0-9]{8}-[A-F0-9]{8}-[A-F0-9]{8}$/i;
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** username.signature: tells the ping which account a checkout was for, and can't be made up for another account. */
const gumroadRef = (username) => `${username}.${sign(`gumroad:${username}`).slice(0, 22)}`;
function refUser(ref) {
  const s = String(ref ?? '');
  const i = s.lastIndexOf('.');
  const u = s.slice(0, i);
  return i > 0 && USER_RE.test(u) && safeEqual(s, gumroadRef(u)) ? u : null;
}
// referrer: where Gumroad's "Continue shopping" button goes (otherwise it's Gumroad's marketplace). Gumroad keeps it out of url_params.
const gumroadCheckoutUrl = (username) => `${GUMROAD.productUrl}?wanted=true&sgg=${encodeURIComponent(gumroadRef(username))}`
  + (PAYPAL.publicUrl ? `&referrer=${encodeURIComponent(`${PAYPAL.publicUrl}/account`)}` : '');

/** Gumroad's own answer about a purchase, found by its license key. null when Gumroad doesn't know the key. */
async function verifyLicense(licenseKey) {
  const res = await fetch(`${GUMROAD.api}/v2/licenses/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ product_id: GUMROAD.productId, license_key: licenseKey, increment_uses_count: 'false' }).toString(),
    signal: AbortSignal.timeout(4000),
  }).catch(() => null);
  const json = res ? await res.json().catch(() => null) : null;
  if (res?.ok && json?.success && json.purchase) return json.purchase;
  if (res && res.status === 404) return null;
  console.error(`Gumroad license check: ${res?.status ?? 'no response'} ${json?.message ?? ''}`);
  throw new HttpError(502, 'Gumroad did not answer. Try again in a minute.');
}

const stamp = (v) => { const t = Date.parse(v ?? ''); return Number.isFinite(t) ? t : null; };
/** Whether a discount code made the membership free ("100%", or an amount off that covers the price). */
function codeMadeItFree(purchase) {
  const off = String(purchase.offer_code?.displayed_amount_off ?? '');
  const n = parseFloat(off.replace(/[^\d.]/g, ''));
  if (!Number.isFinite(n)) return false;
  return off.includes('%') ? n >= 100 : n >= (Number(GUMROAD.priceLabel.match(/\d+(\.\d+)?/)?.[0]) || Infinity);
}
/** When a free trial ends (Gumroad's one-week trial), or null. A trial starts at price 0 without a code that makes it free. */
const TRIAL_MS = 7 * 24 * 3600e3;
function trialEnd(purchase) {
  const start = stamp(purchase.sale_timestamp ?? purchase.created_at);
  return start && Number(purchase.price) === 0 && purchase.subscription_id && !codeMadeItFree(purchase) ? new Date(start + TRIAL_MS).toISOString() : null;
}
/** Months between two payments, by the period Gumroad gives for the purchase. New memberships are billed every 6 months. */
const PERIOD_MONTHS = { monthly: 1, quarterly: 3, biannually: 6, yearly: 12, every_two_years: 24 };
/** The next charge after now, counted from the first payment (the start, or the end of a free trial). */
function nextCharge(startIso, months) {
  const start = stamp(startIso);
  if (!start) return null;
  const from = new Date(start).toISOString();
  let next = from;
  for (let n = 1; n < 1200 && Date.parse(next) <= Date.now(); n++) next = addMonths(from, months * n);
  return next;
}

/** Store a Gumroad purchase (as the license API describes it) on its account. */
async function applyPurchase(purchase, hint, opts = {}) {
  if (purchase.product_id !== GUMROAD.productId) { console.warn(`Gumroad purchase ${purchase.sale_id} is for another product`); return null; }
  const key = String(purchase.license_key ?? '');
  const subId = String(purchase.subscription_id ?? '') || null;
  // An account a purchase is already linked to wins over a checkout reference.
  const username = [billingIndex.get(key), subId && billingIndex.get(subId), hint].map((u) => String(u ?? '')).find((u) => USER_RE.test(u));
  if (!username) { console.warn(`Gumroad purchase ${purchase.sale_id} has no account`); return null; }
  if (opts.test && !ADMINS.has(username)) { console.warn(`Gumroad test purchase for ${username} ignored (not an admin)`); return null; }
  return withUser(username, async () => {
    const rec = await readAccount(username);
    if (!rec) { console.warn(`Gumroad purchase ${purchase.sale_id} for missing account ${username}`); return null; }
    const now = Date.now();
    const ended = stamp(purchase.subscription_ended_at), cancelled = stamp(purchase.subscription_cancelled_at), failed = stamp(purchase.subscription_failed_at);
    let status, paidThrough = null;
    if (purchase.refunded || purchase.chargebacked || (purchase.disputed && !purchase.dispute_won)) status = 'refunded';
    else if (ended && ended <= now) { status = 'ended'; paidThrough = new Date(ended).toISOString(); }
    else if (cancelled) { status = 'canceled'; paidThrough = new Date(cancelled).toISOString(); }
    else if (failed) status = 'past_due';
    else status = 'active';
    const trialEndsAt = trialEnd(purchase);
    const old = rec.billing;
    const same = old && (old.licenseKey === key || (subId && old.subscriptionId === subId));
    // Another membership that isn't running must not replace a live one.
    if (old && !same && isMember(rec) && !running({ status })) return rec;
    if (old && !same) unindexBilling(old);
    rec.billing = {
      provider: 'gumroad', subscriptionId: subId, licenseKey: key, saleId: purchase.sale_id ?? null,
      status, nextBillingAt: running({ status }) ? nextCharge(trialEndsAt ?? purchase.sale_timestamp ?? purchase.created_at, PERIOD_MONTHS[purchase.recurrence] ?? 6) : null,
      ...(trialEndsAt ? { trialEndsAt } : {}),
      paidThrough, checkedAt: now, updatedAt: now,
    };
    await writeAccount(rec);
    return rec;
  });
}

/** Gumroad signs pings when signing is on: HMAC-SHA256 of "t.body", with t within five minutes. */
function gumroadSignatureOk(raw, header) {
  const parts = Object.fromEntries(String(header ?? '').split(',').map((kv) => kv.trim().split('=')));
  const t = parts.t, v1 = parts.v1;
  if (!/^\d+$/.test(t ?? '') || !v1 || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const expected = crypto.createHmac('sha256', GUMROAD.pingSecret).update(`${t}.`).update(raw).digest('hex');
  return safeEqual(expected, v1);
}

/** A ping only says "look at this purchase": what counts is what the license API says about it. */
async function gumroadPing(req, key) {
  if (!GUMROAD.enabled) throw new HttpError(503, 'Not set up.');
  if (!safeEqual(key, GUMROAD.pingKey)) throw new HttpError(404, 'Not found.');
  if (count('gumroad:ping', 60e3) >= 120) throw new HttpError(429, 'Slow down.');
  note('gumroad:ping', 60e3);
  const raw = await readBody(req);
  if (GUMROAD.pingSecret && !gumroadSignatureOk(raw, req.headers['x-gumroad-signature'])) throw new HttpError(401, 'Bad signature.');
  const p = new URLSearchParams(raw);
  if (p.get('product_id') !== GUMROAD.productId) return { ok: true };
  const licenseKey = p.get('license_key') ?? '';
  if (!LICENSE_RE.test(licenseKey)) { console.warn(`Gumroad ping ${p.get('sale_id')} has no license key: turn license keys on for the product`); return { ok: true }; }
  let ref = p.get('url_params[sgg]');
  if (!ref) { try { ref = JSON.parse(p.get('url_params') ?? '{}').sgg; } catch { /* not JSON */ } }
  const purchase = await verifyLicense(licenseKey); // a failure answers 502, so Gumroad tries again
  if (purchase) await applyPurchase(purchase, refUser(ref), { test: p.get('test') === 'true' });
  return { ok: true };
}

// --- API ------------------------------------------------------------------------------------------
/** A save from the old Forge Master-only server: same username and PIN, so it becomes an account on first sign-in. */
async function legacyRecord(username) {
  const old = await readJsonFile(path.join(LEGACY_DIR, `${username}.json`));
  if (!old?.salt || !old?.hash) return null;
  return {
    username, salt: old.salt, hash: old.hash, created: old.created ?? Date.now(), failures: old.failures ?? 0,
    lockLevel: old.lockLevel ?? 0, lockedUntil: old.lockedUntil ?? 0, sessionVersion: 0,
    games: old.data ? { forgemaster: { data: old.data, savedAt: old.savedAt ?? Date.now() } } : {},
  };
}

async function signup(ctx) {
  const username = checkUsername(ctx.body?.username);
  const pin = checkPin(ctx.body?.pin);
  return withUser(username, async () => {
    if ((await readAccount(username)) || (await legacyRecord(username))) throw new HttpError(409, 'That username is taken. Pick another, or sign in.');
    if (count(`new:${ctx.ip}`, 24 * 3600e3) >= IP_NEW_USERS_PER_DAY) throw new HttpError(429, 'Too many new accounts from your network today.');
    const salt = crypto.randomBytes(16).toString('base64');
    const rec = { username, salt, hash: await hashPin(pin, salt), created: Date.now(), failures: 0, lockLevel: 0, lockedUntil: 0, sessionVersion: 0, games: {} };
    await writeAccount(rec);
    note(`new:${ctx.ip}`, 24 * 3600e3);
    setSession(ctx, rec);
    return { ok: true, user: publicUser(rec) };
  });
}

async function login(ctx) {
  const username = checkUsername(ctx.body?.username);
  const pin = checkPin(ctx.body?.pin);
  return withUser(username, async () => {
    let rec = await readAccount(username);
    if (!rec) {
      const legacy = await legacyRecord(username);
      if (legacy) {
        const saveLegacy = async (r) => { // wrong PINs count against the old file until it moves over
          const old = await readJsonFile(path.join(LEGACY_DIR, `${username}.json`));
          await writeJsonFile(path.join(LEGACY_DIR, `${username}.json`), { ...old, failures: r.failures, lockLevel: r.lockLevel, lockedUntil: r.lockedUntil });
        };
        rec = await verify(legacy, pin, ctx.ip, saveLegacy);
        await writeAccount(rec);
        await fsp.rename(path.join(LEGACY_DIR, `${username}.json`), path.join(LEGACY_DIR, `${username}.json.moved`)).catch(() => {});
      } else {
        await hashPin(pin, DUMMY_SALT); // same time as a real check, so unknown names don't stand out
        note(`fail:${ctx.ip}`, 3600e3);
        throw new HttpError(401, 'Wrong username or PIN.');
      }
    } else {
      await verify(rec, pin, ctx.ip);
    }
    setSession(ctx, rec);
    return { ok: true, user: publicUser(rec) };
  });
}

async function logout(ctx) {
  clearSession(ctx);
  return { ok: true };
}

async function me(ctx) {
  const rec = await refreshBilling(await currentAccount(ctx));
  return { ok: true, user: rec ? publicUser(rec) : null, billing: billingInfo(rec) };
}

async function changePin(ctx) {
  const pin = checkPin(ctx.body?.pin, 'Your current PIN');
  const newPin = checkPin(ctx.body?.newPin, 'The new PIN');
  const { username } = await requireAccount(ctx);
  return withUser(username, async () => {
    const rec = await readAccount(username);
    await verify(rec, pin, ctx.ip);
    rec.salt = crypto.randomBytes(16).toString('base64');
    rec.hash = await hashPin(newPin, rec.salt);
    rec.sessionVersion = (rec.sessionVersion ?? 0) + 1;
    await writeAccount(rec);
    setSession(ctx, rec);
    return { ok: true };
  });
}

async function deleteAccount(ctx) {
  const pin = checkPin(ctx.body?.pin);
  const { username } = await requireAccount(ctx);
  return withUser(username, async () => {
    const rec = await readAccount(username);
    await verify(rec, pin, ctx.ip);
    if (running(rec.billing)) {
      throw new HttpError(409, rec.billing.provider === 'gumroad'
        ? 'Cancel your membership first (Manage membership in your Gumroad receipt email), then delete the account.'
        : 'Cancel your membership first, then delete the account.');
    }
    await fsp.rm(accountFile(username), { force: true });
    unindexBilling(rec.billing);
    clearSession(ctx);
    return { ok: true };
  });
}

function gameParam(ctx) {
  const game = ctx.params.game;
  if (!GAMES.has(game)) throw new HttpError(404, 'Unknown game.');
  return game;
}

async function getData(ctx) {
  const game = gameParam(ctx);
  const rec = await requireAccount(ctx);
  const g = rec.games?.[game];
  return { ok: true, data: g?.data ?? null, savedAt: g?.savedAt ?? null };
}

async function putData(ctx) {
  const game = gameParam(ctx);
  const data = ctx.body?.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(400, 'Nothing to save.');
  const json = JSON.stringify(data);
  if (json.length > MAX_DATA) throw new HttpError(413, 'This is too big to save.');
  const { username } = await requireAccount(ctx);
  return withUser(username, async () => {
    const rec = await readAccount(username);
    if (!rec) throw new HttpError(401, 'Sign in first.', { signedOut: true });
    if (MEMBERS_ONLY_DATA.has(game) && !entitled(rec)) throw new HttpError(402, 'Saving this needs a membership.', { members: true });
    const now = Date.now();
    rec.games = { ...(rec.games ?? {}), [game]: { data: JSON.parse(json), savedAt: now } };
    await writeAccount(rec);
    return { ok: true, savedAt: now };
  });
}

/** Where PayPal sends people back: PUBLIC_URL, or the address this request came to. */
function siteUrl(req) {
  if (PAYPAL.publicUrl) return PAYPAL.publicUrl;
  const host = String((TRUST_PROXY && req.headers['x-forwarded-host']) || req.headers.host || '').split(',')[0].trim();
  if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) throw new HttpError(400, 'Bad host.');
  return `${isHttps(req) ? 'https' : 'http'}://${host}`;
}

async function subscribe(ctx) {
  if (!BILLING_ON) throw new HttpError(503, 'Payments are not set up.');
  const rec = await requireAccount(ctx);
  if (gifted(rec) || (isMember(rec) && running(rec.billing))) throw new HttpError(409, 'You are a member already.');
  if (GUMROAD.enabled) return { ok: true, url: gumroadCheckoutUrl(rec.username) };
  if (count(`sub:${rec.username}`, 3600e3) >= 10) throw new HttpError(429, 'Too many tries. Try again in an hour.', { retryAfter: 3600 });
  note(`sub:${rec.username}`, 3600e3);
  const site = siteUrl(ctx.req);
  const sub = await paypal('POST', '/v1/billing/subscriptions', {
    plan_id: PAYPAL.planId,
    custom_id: rec.username,
    application_context: {
      brand_name: 'SomeGamesGeek',
      shipping_preference: 'NO_SHIPPING',
      user_action: 'SUBSCRIBE_NOW',
      return_url: `${site}/account?paypal=return`,
      cancel_url: `${site}/account?paypal=cancel`,
    },
  });
  const url = sub.links?.find((l) => l.rel === 'approve')?.href;
  if (!url) throw new HttpError(502, 'The payment provider did not answer. Try again in a minute.');
  return { ok: true, url };
}

async function confirm(ctx) {
  if (!PAYPAL.enabled) throw new HttpError(503, 'Payments are not set up.');
  const id = String(ctx.body?.subscriptionId ?? '');
  if (!SUB_ID.test(id)) throw new HttpError(400, 'Bad subscription.');
  const rec = await requireAccount(ctx);
  const sub = await getSubscription(id);
  if (String(sub.custom_id ?? '').toLowerCase() !== rec.username) throw new HttpError(403, 'This subscription belongs to another account.');
  const updated = await applySubscription(sub, rec.username);
  if (!updated) throw new HttpError(400, 'This is not a membership subscription.');
  return { ok: true, pending: !isMember(updated), user: publicUser(updated) };
}

async function cancel(ctx) {
  const rec = await requireAccount(ctx);
  if (rec.billing?.provider === 'gumroad') throw new HttpError(409, 'Cancel from Manage membership in your latest Gumroad receipt email.');
  if (!PAYPAL.enabled) throw new HttpError(503, 'Payments are not set up.');
  const id = rec.billing?.subscriptionId;
  if (!id || !['active', 'past_due', 'suspended'].includes(rec.billing.status)) throw new HttpError(404, 'No running membership on this account.');
  await paypal('POST', `/v1/billing/subscriptions/${encodeURIComponent(id)}/cancel`, { reason: 'Cancelled on the site' });
  const updated = await applySubscription(await getSubscription(id), rec.username);
  return { ok: true, user: publicUser(updated ?? rec) };
}

/** Links a Gumroad purchase by its license key (from the receipt), for buyers who didn't come through the site. */
async function linkPurchase(ctx) {
  if (!GUMROAD.enabled) throw new HttpError(503, 'Payments are not set up.');
  const licenseKey = String(ctx.body?.licenseKey ?? '').trim().toUpperCase();
  const rec = await requireAccount(ctx);
  if (count(`link:${rec.username}`, 3600e3) >= 10) throw new HttpError(429, 'Too many tries. Try again in an hour.', { retryAfter: 3600 });
  note(`link:${rec.username}`, 3600e3);
  if (!LICENSE_RE.test(licenseKey)) throw new HttpError(400, 'A license key looks like XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX.');
  const owner = billingIndex.get(licenseKey);
  if (owner && owner !== rec.username) throw new HttpError(409, 'This purchase is linked to another account.');
  const purchase = await verifyLicense(licenseKey);
  if (!purchase || purchase.product_id !== GUMROAD.productId) throw new HttpError(404, 'Gumroad does not know this license key for the membership.');
  const subId = String(purchase.subscription_id ?? '');
  if (subId && billingIndex.get(subId) && billingIndex.get(subId) !== rec.username) throw new HttpError(409, 'This purchase is linked to another account.');
  const updated = await applyPurchase(purchase, rec.username);
  if (!updated) throw new HttpError(400, 'This purchase could not be linked.');
  if (updated.billing?.licenseKey !== licenseKey) throw new HttpError(409, 'Your account already has a running membership.');
  return { ok: true, user: publicUser(updated) };
}

/** Re-reads the membership now, e.g. right after a cancel or a card change on Gumroad. */
async function refreshNow(ctx) {
  const rec = await requireAccount(ctx);
  if (count(`refresh:${rec.username}`, 3600e3) >= 20) throw new HttpError(429, 'Too many tries. Try again in an hour.', { retryAfter: 3600 });
  note(`refresh:${rec.username}`, 3600e3);
  const updated = await refreshBilling(rec, true);
  return { ok: true, user: publicUser(updated ?? rec) };
}

// --- Feedback -----------------------------------------------------------------------------------
// One JSON file per message in DATA_DIR/feedback. No IP address is stored; the username only when the sender chose to.
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);

async function notifyFeedback(item) {
  if (!FEEDBACK_WEBHOOK) return;
  const head = `New ${item.kind} feedback · ${item.game || 'site'}${item.page ? ` · ${item.page}` : ''}${item.username ? ` · from ${item.username}` : ''}`;
  const text = `${head}\n${item.message}${item.contact ? `\nContact: ${item.contact}` : ''}`.slice(0, 1900);
  await fetch(FEEDBACK_WEBHOOK, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    // Discord reads content, Slack reads text; no @mentions from what visitors typed.
    body: JSON.stringify({ content: text, text, allowed_mentions: { parse: [] } }),
    signal: AbortSignal.timeout(8000),
  }).catch((e) => console.warn(`Feedback webhook failed: ${e.message}`));
}

async function sendFeedback(ctx) {
  const b = ctx.body ?? {};
  if (b.website) return { ok: true }; // a field people can't see: only bots fill it in
  const kind = FEEDBACK_KINDS.has(b.kind) ? b.kind : 'other';
  const game = GAMES.has(b.game) ? b.game : '';
  const message = clean(b.message, 2000);
  if (message.length < 5) throw new HttpError(400, 'Write a little more, please.');
  if (count(`fb:${ctx.ip}`, 3600e3) >= FEEDBACK_PER_IP_HOUR || count(`fbd:${ctx.ip}`, 24 * 3600e3) >= FEEDBACK_PER_IP_DAY) {
    throw new HttpError(429, 'Thanks! You have sent a lot today; please try again later.', { retryAfter: 3600 });
  }
  if (count('fb:all', 24 * 3600e3) >= FEEDBACK_PER_DAY) throw new HttpError(503, 'Feedback is closed for today. Please try again tomorrow.');
  const rec = b.named ? await currentAccount(ctx) : null;
  const item = {
    id: `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`,
    at: Date.now(), status: 'new', kind, game,
    page: clean(b.page, 200).replace(/[?#].*$/, ''),
    message, contact: clean(b.contact, 120) || null, username: rec?.username ?? null,
  };
  await writeJsonFile(path.join(FEEDBACK_DIR, `${item.id}.json`), item);
  note(`fb:${ctx.ip}`, 3600e3); note(`fbd:${ctx.ip}`, 24 * 3600e3); note('fb:all', 24 * 3600e3);
  notifyFeedback(item);
  return { ok: true };
}

/** Deletes feedback older than 12 months. Runs at start and once a day. */
async function pruneFeedback() {
  const cutoff = Date.now() - FEEDBACK_KEEP_MS;
  for (const f of await fsp.readdir(FEEDBACK_DIR).catch(() => [])) {
    if (!f.endsWith('.json')) continue;
    const item = await readJsonFile(path.join(FEEDBACK_DIR, f)).catch(() => null);
    if (item && item.at < cutoff) await fsp.rm(path.join(FEEDBACK_DIR, f), { force: true });
  }
}
pruneFeedback();
setInterval(pruneFeedback, 24 * 3600e3).unref();

async function requireAdmin(ctx) {
  const rec = await requireAccount(ctx);
  if (!ADMINS.has(rec.username)) throw new HttpError(403, 'Only site admins can see this.');
  return rec;
}

async function listFeedback(ctx) {
  await requireAdmin(ctx);
  const want = new URL(ctx.req.url, 'http://x').searchParams.get('status') ?? 'new';
  const files = (await fsp.readdir(FEEDBACK_DIR)).filter((f) => f.endsWith('.json'));
  const items = (await Promise.all(files.map((f) => readJsonFile(path.join(FEEDBACK_DIR, f)).catch(() => null))))
    .filter((x) => x && (want === 'all' || x.status === want))
    .sort((a, b) => b.at - a.at)
    .slice(0, 500);
  return { ok: true, items };
}

async function updateFeedback(ctx) {
  await requireAdmin(ctx);
  const id = ctx.params.id;
  const file = path.join(FEEDBACK_DIR, `${id}.json`);
  const item = await readJsonFile(file);
  if (!item) throw new HttpError(404, 'Not found.');
  const status = ctx.body?.status;
  if (status === 'deleted') { await fsp.rm(file, { force: true }); return { ok: true }; }
  if (status !== 'new' && status !== 'done') throw new HttpError(400, 'Status is new, done or deleted.');
  item.status = status;
  await writeJsonFile(file, item);
  return { ok: true };
}

const ROUTES = [
  ['POST', /^\/api\/feedback$/, sendFeedback],
  ['GET', /^\/api\/admin\/feedback$/, listFeedback],
  ['POST', /^\/api\/admin\/feedback\/(?<id>[a-z0-9]+-[a-f0-9]{8})$/, updateFeedback],
  ['GET', /^\/api\/auth\/me$/, me],
  ['POST', /^\/api\/auth\/signup$/, signup],
  ['POST', /^\/api\/auth\/login$/, login],
  ['POST', /^\/api\/auth\/logout$/, logout],
  ['POST', /^\/api\/auth\/pin$/, changePin],
  ['POST', /^\/api\/auth\/delete$/, deleteAccount],
  ['GET', /^\/api\/data\/(?<game>[a-z0-9]+)$/, getData],
  ['PUT', /^\/api\/data\/(?<game>[a-z0-9]+)$/, putData],
  ['POST', /^\/api\/billing\/subscribe$/, subscribe],
  ['POST', /^\/api\/billing\/confirm$/, confirm],
  ['POST', /^\/api\/billing\/cancel$/, cancel],
  ['POST', /^\/api\/billing\/link$/, linkPurchase],
  ['POST', /^\/api\/billing\/refresh$/, refreshNow],
];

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
    const ctx = { req, ip, cookies: [], params: {}, body: null };
    const send = (status, body, headers = {}) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
        ...(ctx.cookies.length ? { 'Set-Cookie': ctx.cookies } : {}), ...headers,
      });
      res.end(JSON.stringify(body));
    };
    try {
      const ping = /^\/api\/gumroad\/ping\/([A-Za-z0-9_-]{1,200})$/.exec(pathname);
      if (ping) {
        if (req.method !== 'POST') throw new HttpError(405, 'Use POST.');
        send(200, await gumroadPing(req, ping[1]));
        return;
      }
      if (pathname === '/api/paypal/webhook') {
        if (req.method !== 'POST') throw new HttpError(405, 'Use POST.');
        send(200, await webhook(req));
        return;
      }
      const matches = ROUTES.map(([m, re, fn]) => [m, re.exec(pathname), fn]).filter(([, hit]) => hit);
      if (!matches.length) throw new HttpError(404, 'Not found.');
      const route = matches.find(([m]) => m === req.method);
      if (!route) throw new HttpError(405, `Use ${matches.map(([m]) => m).join(' or ')}.`);
      if (count(`req:${ip}`, 60e3) >= IP_REQUESTS_PER_MINUTE) throw new HttpError(429, 'Slow down a little.', { retryAfter: 60 });
      note(`req:${ip}`, 60e3);
      if (count(`fail:${ip}`, 3600e3) >= IP_FAILS_PER_HOUR) throw new HttpError(429, 'Too many wrong PINs from your network. Try again in an hour.', { retryAfter: 3600 });
      ctx.params = route[1].groups ?? {};
      // Writes must be JSON: a plain cross-site form can't send that, which keeps other sites from acting for you.
      if (req.method !== 'GET') ctx.body = await readJson(req);
      send(200, await route[2](ctx));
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
server.listen(PORT, HOST, () => {
  console.log(`Accounts on http://${HOST}:${PORT} (data in ${DATA_DIR}${STATIC_DIR ? `, site from ${STATIC_DIR}` : ''})`);
  if (GUMROAD.enabled) console.log(`Memberships on (Gumroad${GUMROAD.pingSecret ? ', signed pings' : ''}).`);
  else if (gumroadMissing.length < 3) console.log(`Gumroad memberships off. Missing or wrong: ${gumroadMissing.join(', ')}.`);
  if (PAYPAL.enabled) console.log(`PayPal ${PAYPAL.sandbox ? 'sandbox' : 'live'} on${GUMROAD.enabled ? ' for memberships taken through PayPal' : ''}.`);
  else if (missing.length < 4) console.log(`PayPal off. Missing: ${missing.join(', ')}.`);
  if (GIFTED.size) console.log(`Gifted memberships: ${GIFTED.size} account${GIFTED.size > 1 ? 's' : ''}.`);
  if (!BILLING_ON) console.log('Memberships off: members-only features are open to everyone.');
});
