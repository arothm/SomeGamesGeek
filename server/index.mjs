// Small API server for SomeGamesGeek accounts: a username and a 6-digit PIN, no email. One account works for every
// game on the site, keeps a little saved data per game, and can hold a monthly membership paid through PayPal.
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
//   FEEDBACK_WEBHOOK_URL=   optional: Discord or Slack incoming webhook that gets each new feedback message
//   SESSION_SECRET=...      optional: signs sign-in cookies; made and kept in DATA_DIR/session-secret if not set
//
// Membership (all optional: until all four PayPal values are set, billing is off and members-only features are open to everyone):
//   PAYPAL_CLIENT_ID        client id of the REST app (developer.paypal.com > Apps & Credentials)
//   PAYPAL_CLIENT_SECRET    its secret (or PAYPAL_CLIENT_SECRET_FILE: a file holding it). Never put it in the site.
//   PAYPAL_PLAN_ID          the monthly plan (scripts/paypal-setup.mjs makes it)
//   PAYPAL_WEBHOOK_ID       id of the webhook that points at /api/paypal/webhook (scripts/paypal-setup.mjs makes it)
//   PAYPAL_ENV=live         or sandbox, for testing with PayPal's sandbox accounts
//   PAYPAL_PRICE_LABEL      price shown on the site (scripts/paypal-setup.mjs sets it), default "monthly"
//   PUBLIC_URL              the site's address, e.g. https://somegamesgeek.online, where PayPal sends people back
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
//   POST /api/billing/subscribe                      -> { ok, url }    PayPal's page to approve the subscription
//   POST /api/billing/confirm { subscriptionId }     -> { ok, user, pending? }   checks it with PayPal after the return
//   POST /api/billing/cancel                         -> { ok, user }   cancels at PayPal; membership runs to the paid date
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

const GAMES = new Set(['aoe3de', 'aoe4', 'wildrift', 'forgemaster']);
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
// A membership is on while PayPal says the subscription is active (it stays active while PayPal retries a failed
// payment), and after a cancel until the end of the month already paid for.
const isMember = (rec) => {
  const b = rec?.billing;
  if (!b) return false;
  if (b.status === 'active' || b.status === 'past_due') return true;
  return !!b.paidThrough && Date.parse(b.paidThrough) > Date.now();
};
/** Members-only features are open to everyone while billing is off. */
const entitled = (rec) => !PAYPAL.enabled || isMember(rec);

function publicUser(rec) {
  const b = rec.billing;
  const running = b && (b.status === 'active' || b.status === 'past_due');
  return {
    username: rec.username,
    created: rec.created,
    member: isMember(rec),
    subscription: b ? { status: b.status, renewsAt: running ? b.nextBillingAt ?? null : null, endsAt: running ? null : b.paidThrough ?? null } : null,
    games: Object.fromEntries(Object.entries(rec.games ?? {}).map(([g, v]) => [g, { savedAt: v.savedAt ?? null }])),
    ...(ADMINS.has(rec.username) ? { admin: true } : {}),
  };
}
const billingInfo = () => ({
  enabled: PAYPAL.enabled,
  ...(PAYPAL.enabled ? { sandbox: PAYPAL.sandbox, price: PAYPAL.priceLabel } : {}),
});

/** Subscription id -> username, so notifications still find the account. */
const billingIndex = new Map();
function indexBilling(rec) {
  if (rec.billing?.subscriptionId) billingIndex.set(rec.billing.subscriptionId, rec.username);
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
const addMonth = (iso) => { const d = new Date(iso); d.setUTCMonth(d.getUTCMonth() + 1); return d.toISOString(); };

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

/** Re-read a membership from PayPal once in a while, in case a notification went missing. */
async function refreshBilling(rec) {
  const b = rec?.billing;
  if (!PAYPAL.enabled || !b?.subscriptionId || Date.now() - (b.checkedAt ?? 0) < 12 * 3600e3) return rec;
  if (b.status === 'canceled' || b.status === 'expired') { if (!isMember(rec)) return rec; }
  try { return (await applySubscription(await getSubscription(b.subscriptionId), rec.username)) ?? rec; }
  catch { return rec; }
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
  return { ok: true, user: rec ? publicUser(rec) : null, billing: billingInfo() };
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
    if (isMember(rec) && !rec.billing.cancelAt) throw new HttpError(409, 'Cancel your membership first (Manage membership), then delete the account.');
    await fsp.rm(accountFile(username), { force: true });
    if (rec.billing?.subscriptionId) billingIndex.delete(rec.billing.subscriptionId);
    if (rec.billing?.customerId) billingIndex.delete(rec.billing.customerId);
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
  if (!PAYPAL.enabled) throw new HttpError(503, 'Payments are not set up.');
  const rec = await requireAccount(ctx);
  if (isMember(rec) && (rec.billing.status === 'active' || rec.billing.status === 'past_due')) throw new HttpError(409, 'You are a member already.');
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
  if (!PAYPAL.enabled) throw new HttpError(503, 'Payments are not set up.');
  const rec = await requireAccount(ctx);
  const id = rec.billing?.subscriptionId;
  if (!id || !['active', 'past_due', 'suspended'].includes(rec.billing.status)) throw new HttpError(404, 'No running membership on this account.');
  await paypal('POST', `/v1/billing/subscriptions/${encodeURIComponent(id)}/cancel`, { reason: 'Cancelled on the site' });
  const updated = await applySubscription(await getSubscription(id), rec.username);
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
  console.log(PAYPAL.enabled
    ? `Memberships on (PayPal ${PAYPAL.sandbox ? 'sandbox' : 'live'}).`
    : `Memberships off: members-only features are open to everyone.${missing.length < 4 ? ` Missing: ${missing.join(', ')}.` : ''}`);
});
