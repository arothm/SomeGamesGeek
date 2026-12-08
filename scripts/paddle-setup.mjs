// One-time Paddle setup for the membership: a product, its monthly price, and the webhook destination.
//
//   node scripts/paddle-setup.mjs --key-file=/path/to/key.txt --site=https://your-domain [--amount=199] [--yes]
//
// The price is in US cents and tax is added on top of it at checkout, so Paddle's cut (5% + 50¢ of the total) is the
// only thing taken from it: 199 leaves about $1.39 a month ($1.36 even where 27% VAT is added).
//
// Without --yes it only shows what it would do. It reuses a product, price or destination it made before, so it is safe
// to run again. The price id and webhook secret go into <data dir>/server.env (made private to you), which
// server/index.mjs reads on start; nothing secret is printed. The API key can also come from PADDLE_API_KEY.
//
// Still to do by hand in the Paddle dashboard afterwards (the API can't):
//   - Developer tools > Authentication: make a client-side token, put it in server.env as PADDLE_CLIENT_TOKEN=...
//   - Checkout > Checkout settings: set the default payment link to https://your-domain/account
//   - Have your domain approved for checkout (Paddle asks for the site, pricing, terms, privacy and refund pages).
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/);
  return m ? [m[1], m[2] ?? true] : [a, true];
}));
const keyFromFile = (f) => fs.readFileSync(f, 'utf8').trim().replace(/^API Key:\s*/i, '').trim();
const KEY = args['key-file'] ? keyFromFile(args['key-file']) : process.env.PADDLE_API_KEY ?? '';
const SITE = String(args.site ?? '').replace(/\/+$/, '');
const AMOUNT = String(args.amount ?? '199'); // cents
const DATA_DIR = path.resolve(String(args['data-dir'] ?? process.env.DATA_DIR ?? 'server-data'));
const APPLY = args.yes === true;
const PRODUCT_NAME = 'SomeGamesGeek Membership';
const EVENTS = [
  'subscription.created', 'subscription.updated', 'subscription.activated', 'subscription.canceled', 'subscription.past_due',
  'subscription.paused', 'subscription.resumed', 'subscription.trialing', 'transaction.completed',
];

if (!/^pdl_(live|sdbx)_/.test(KEY)) { console.error('Give the Paddle API key with --key-file=... or PADDLE_API_KEY.'); process.exit(1); }
if (!/^https:\/\/[^/]+$/.test(SITE)) { console.error('Give the site address with --site=https://your-domain (https, no path).'); process.exit(1); }
if (!/^\d+$/.test(AMOUNT)) { console.error('--amount is in cents, e.g. 99 for $0.99.'); process.exit(1); }
const LIVE = KEY.startsWith('pdl_live_');
const API = LIVE ? 'https://api.paddle.com' : 'https://sandbox-api.paddle.com';
const WEBHOOK = `${SITE}/api/paddle/webhook`;

async function call(method, url, body) {
  const res = await fetch(API + url, {
    method, headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'Paddle-Version': '1' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${url}: ${res.status} ${json?.error?.code ?? ''} ${json?.error?.detail ?? ''}`);
  return json.data;
}

const DOLLARS = `$${(+AMOUNT / 100).toFixed(2)}`;
// What's left of one payment: the fee is 5% + 50¢ of what the buyer pays, tax included.
const net = (taxRate) => +AMOUNT / 100 - 0.05 * (+AMOUNT / 100) * (1 + taxRate) - 0.5;
console.log(`Paddle ${LIVE ? 'LIVE' : 'sandbox'} · site ${SITE} · ${DOLLARS} USD a month plus tax${APPLY ? '' : ' · dry run (add --yes to make the changes)'}`);
console.log(`You keep about $${net(0).toFixed(2)} a payment with no tax, $${net(0.27).toFixed(2)} with 27% VAT (before Paddle's payout fees).`);

const products = await call('GET', `/products?status=active&per_page=200`);
let product = products.find((p) => p.name === PRODUCT_NAME);
console.log(product ? `Product: found ${product.id}` : `Product: will make "${PRODUCT_NAME}"`);
if (!product && APPLY) {
  product = await call('POST', '/products', { name: PRODUCT_NAME, tax_category: 'standard', description: 'Monthly membership: members-only tools on SomeGamesGeek.' });
  console.log(`  made ${product.id}`);
}

let price = null;
if (product) {
  const prices = await call('GET', `/prices?product_id=${product.id}&status=active&per_page=200`);
  price = prices.find((p) => p.billing_cycle?.interval === 'month' && p.billing_cycle?.frequency === 1 && p.unit_price?.amount === AMOUNT && p.unit_price?.currency_code === 'USD' && p.tax_mode === 'external');
}
console.log(price ? `Price: found ${price.id}` : `Price: will make ${DOLLARS} a month, tax added on top`);
if (!price && APPLY) {
  price = await call('POST', '/prices', {
    product_id: product.id, description: 'Monthly membership', name: 'Monthly',
    unit_price: { amount: AMOUNT, currency_code: 'USD' }, tax_mode: 'external', billing_cycle: { interval: 'month', frequency: 1 }, quantity: { minimum: 1, maximum: 1 },
  });
  console.log(`  made ${price.id}`);
}

const dests = await call('GET', '/notification-settings');
let dest = dests.find((d) => d.destination === WEBHOOK);
console.log(dest ? `Webhook: found ${dest.id}` : `Webhook: will send events to ${WEBHOOK}`);
if (!dest && APPLY) {
  dest = await call('POST', '/notification-settings', {
    description: 'SomeGamesGeek memberships', destination: WEBHOOK, type: 'url', api_version: 1, include_sensitive_fields: false,
    subscribed_events: EVENTS,
  });
  console.log(`  made ${dest.id}`);
}

if (APPLY && price && dest) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const file = path.join(DATA_DIR, 'server.env');
  const lines = (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split(/\r?\n/) : [])
    .filter((l) => l.trim() && !/^(PADDLE_PRICE_ID|PADDLE_WEBHOOK_SECRET|PADDLE_PRICE_LABEL)=/.test(l));
  lines.push(`PADDLE_PRICE_ID=${price.id}`, `PADDLE_WEBHOOK_SECRET=${dest.endpoint_secret_key}`, `PADDLE_PRICE_LABEL=${DOLLARS} a month`);
  fs.writeFileSync(file, `${lines.join('\n')}\n`, { mode: 0o600 });
  fs.chmodSync(file, 0o600);
  console.log(`Wrote PADDLE_PRICE_ID, PADDLE_WEBHOOK_SECRET and PADDLE_PRICE_LABEL to ${file}.`);
  console.log('Next: add PADDLE_CLIENT_TOKEN (and PADDLE_API_KEY or PADDLE_API_KEY_FILE) there, then restart the server.');
}
