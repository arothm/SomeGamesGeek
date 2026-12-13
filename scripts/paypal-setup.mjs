// One-time PayPal setup for the membership: a product, its monthly plan, and the webhook that keeps memberships current.
//
//   node scripts/paypal-setup.mjs --client-id=... --secret-file=/path/to/secret.txt --site=https://your-domain
//                                 [--env=sandbox|live] [--amount=1.99] [--yes]
//
// The client id and secret come from a REST app at developer.paypal.com > Apps & Credentials (Sandbox or Live, to match
// --env, which defaults to live). The secret file holds only the secret (a leading "Secret:" label is ignored); it can
// also come from PAYPAL_CLIENT_SECRET.
//
// Without --yes it only shows what it would do. It reuses a product, plan or webhook it made before, so it is safe to
// run again. It writes PAYPAL_ENV, PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET_FILE, PAYPAL_PLAN_ID, PAYPAL_WEBHOOK_ID,
// PAYPAL_PRICE_LABEL and PUBLIC_URL into <data dir>/server.env (made private to you), which server/index.mjs reads on
// start. Nothing secret is printed or written there: the server reads the secret from the same file.
import fs from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/);
  return m ? [m[1], m[2] ?? true] : [a, true];
}));
const secretFile = args['secret-file'] ? path.resolve(String(args['secret-file'])) : '';
const readSecret = (f) => fs.readFileSync(f, 'utf8').trim().replace(/^(client\s*)?secret:\s*/i, '').trim();
const CLIENT_ID = String(args['client-id'] ?? process.env.PAYPAL_CLIENT_ID ?? '');
const SECRET = secretFile ? readSecret(secretFile) : process.env.PAYPAL_CLIENT_SECRET ?? '';
const ENV = String(args.env ?? 'live').toLowerCase();
const SITE = String(args.site ?? '').replace(/\/+$/, '');
const AMOUNT = String(args.amount ?? '1.99');
const DATA_DIR = path.resolve(String(args['data-dir'] ?? process.env.DATA_DIR ?? 'server-data'));
const APPLY = args.yes === true;
const PRODUCT_NAME = 'SomeGamesGeek Membership';
const PLAN_NAME = `SomeGamesGeek Membership, $${AMOUNT} a month`;
const EVENTS = [
  'BILLING.SUBSCRIPTION.ACTIVATED', 'BILLING.SUBSCRIPTION.UPDATED', 'BILLING.SUBSCRIPTION.RE-ACTIVATED',
  'BILLING.SUBSCRIPTION.CANCELLED', 'BILLING.SUBSCRIPTION.SUSPENDED', 'BILLING.SUBSCRIPTION.EXPIRED',
  'BILLING.SUBSCRIPTION.PAYMENT.FAILED', 'PAYMENT.SALE.COMPLETED',
];

const fail = (m) => { console.error(m); process.exit(1); };
if (!CLIENT_ID) fail('Give the REST app client id with --client-id=...');
if (!SECRET) fail('Give the REST app secret with --secret-file=/path/to/secret.txt (or PAYPAL_CLIENT_SECRET).');
if (ENV !== 'live' && ENV !== 'sandbox') fail('--env is live or sandbox.');
if (!/^https:\/\/[^/]+$/.test(SITE)) fail('Give the site address with --site=https://your-domain (https, no path).');
if (!/^\d+(\.\d{1,2})?$/.test(AMOUNT)) fail('--amount is in US dollars, e.g. 1.99.');
const API = ENV === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
const WEBHOOK = `${SITE}/api/paypal/webhook`;

let token = '';
async function call(method, url, body) {
  if (!token) {
    const res = await fetch(`${API}/v1/oauth2/token`, {
      method: 'POST',
      headers: { Authorization: `Basic ${Buffer.from(`${CLIENT_ID}:${SECRET}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.access_token) fail(`PayPal refused the client id and secret (${res.status}). Check they are the ${ENV} ones.`);
    token = json.access_token;
  }
  const res = await fetch(API + url, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = res.status === 204 ? {} : await res.json().catch(() => null);
  if (!res.ok) fail(`PayPal ${method} ${url}: ${res.status} ${json?.name ?? ''} ${json?.details?.map((d) => d.issue).join(', ') ?? json?.message ?? ''}`);
  return json;
}

console.log(`PayPal ${ENV}, site ${SITE}${APPLY ? '' : ' (dry run: add --yes to make these)'}`);

// Product
const products = (await call('GET', '/v1/catalogs/products?page_size=20&total_required=true')).products ?? [];
let product = products.find((p) => p.name === PRODUCT_NAME);
if (product) console.log(`- product: reusing ${product.id}`);
else if (APPLY) {
  product = await call('POST', '/v1/catalogs/products', {
    name: PRODUCT_NAME, type: 'DIGITAL', category: 'SOFTWARE',
    description: 'Monthly membership for SomeGamesGeek: member features such as saving your Forge Master build to your account.',
    home_url: SITE,
  });
  console.log(`- product: made ${product.id}`);
} else console.log(`- product: would make "${PRODUCT_NAME}"`);

// Plan
let plan = null;
if (product) {
  const plans = (await call('GET', `/v1/billing/plans?product_id=${product.id}&page_size=20`)).plans ?? [];
  plan = plans.find((p) => p.name === PLAN_NAME && p.status === 'ACTIVE') ?? null;
}
if (plan) console.log(`- plan: reusing ${plan.id}`);
else if (APPLY) {
  plan = await call('POST', '/v1/billing/plans', {
    product_id: product.id,
    name: PLAN_NAME,
    description: 'Renews every month until cancelled.',
    status: 'ACTIVE',
    billing_cycles: [{
      frequency: { interval_unit: 'MONTH', interval_count: 1 },
      tenure_type: 'REGULAR', sequence: 1, total_cycles: 0,
      pricing_scheme: { fixed_price: { value: AMOUNT, currency_code: 'USD' } },
    }],
    payment_preferences: { auto_bill_outstanding: true, payment_failure_threshold: 2 },
  });
  console.log(`- plan: made ${plan.id} ($${AMOUNT} USD a month)`);
} else console.log(`- plan: would make "${PLAN_NAME}" ($${AMOUNT} USD a month, retried once before it stops)`);

// Webhook
const hooks = (await call('GET', '/v1/notifications/webhooks')).webhooks ?? [];
let hook = hooks.find((h) => h.url === WEBHOOK);
if (hook) {
  const have = new Set(hook.event_types.map((e) => e.name));
  if (EVENTS.some((e) => !have.has(e)) && APPLY) {
    await call('PATCH', `/v1/notifications/webhooks/${hook.id}`, [{ op: 'replace', path: '/event_types', value: EVENTS.map((name) => ({ name })) }]);
    console.log(`- webhook: updated the events of ${hook.id}`);
  } else console.log(`- webhook: reusing ${hook.id}`);
} else if (APPLY) {
  hook = await call('POST', '/v1/notifications/webhooks', { url: WEBHOOK, event_types: EVENTS.map((name) => ({ name })) });
  console.log(`- webhook: made ${hook.id} -> ${WEBHOOK}`);
} else console.log(`- webhook: would send ${EVENTS.length} subscription events to ${WEBHOOK}`);

if (!APPLY) process.exit(0);

// server.env: replace our keys, keep everything else.
const envFile = path.join(DATA_DIR, 'server.env');
fs.mkdirSync(DATA_DIR, { recursive: true });
const values = {
  PAYPAL_ENV: ENV,
  PAYPAL_CLIENT_ID: CLIENT_ID,
  ...(secretFile ? { PAYPAL_CLIENT_SECRET_FILE: secretFile } : {}),
  PAYPAL_PLAN_ID: plan.id,
  PAYPAL_WEBHOOK_ID: hook.id,
  PAYPAL_PRICE_LABEL: `$${AMOUNT} a month`,
  PUBLIC_URL: SITE,
};
const lines = (fs.existsSync(envFile) ? fs.readFileSync(envFile, 'utf8').split(/\r?\n/) : [])
  .filter((l) => l.trim() && !Object.keys(values).some((k) => l.startsWith(`${k}=`)));
fs.writeFileSync(envFile, [...lines, ...Object.entries(values).map(([k, v]) => `${k}=${v}`)].join('\n') + '\n', { mode: 0o600 });
console.log(`Wrote ${Object.keys(values).join(', ')} to ${envFile}.`);
if (!secretFile) console.log('Give the server the secret too: PAYPAL_CLIENT_SECRET=... in that file or the environment.');
console.log('Restart the server; its log should say "Memberships on (PayPal ' + ENV + ')".');
