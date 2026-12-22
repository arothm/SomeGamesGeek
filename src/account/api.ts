// Calls to the account server (server/index.mjs). One account, a username and a 6-digit PIN, works for every game.

export interface Subscription {
  provider: 'gumroad' | 'paypal'; status: string; renewsAt: string | null; endsAt: string | null;
  /** Set during a free trial: when it ends and the first payment is taken. */
  trialEndsAt?: string;
  /** Gumroad's page for this membership (cancel, change card), while it runs. */
  manageUrl?: string;
}
export interface User {
  username: string;
  created: number;
  member: boolean;
  subscription: Subscription | null;
  games: Record<string, { savedAt: number | null }>;
  /** Can read the feedback inbox. */
  admin?: boolean;
  /** A membership given for good: no payment and nothing to cancel. */
  gifted?: boolean;
}
export interface Billing {
  enabled: boolean;
  /** Who takes new memberships. */
  provider?: 'gumroad' | 'paypal';
  sandbox?: boolean;
  price?: string;
  /** New members start with a free trial of this many days. */
  trialDays?: number;
  /** Gumroad checkout for the signed-in account. */
  checkoutUrl?: string;
}

export type ApiError = { ok: false; error: string; status: number; signedOut?: boolean; members?: boolean };
export type ApiResult<T> = ({ ok: true } & T) | ApiError;

const wait = (s: number) => (s >= 3600 ? `${Math.ceil(s / 3600)} h` : `${Math.ceil(s / 60)} min`);

export async function api<T extends object = object>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: method === 'GET' ? undefined : { 'Content-Type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
    const json = await res.json().catch(() => null);
    if (json?.ok) return json;
    if (json?.error) {
      return { ok: false, status: res.status, error: json.error + (json.retryAfter ? ` (${wait(json.retryAfter)})` : ''), signedOut: json.signedOut, members: json.members };
    }
    const down = res.status === 404 || res.status === 502 || res.status === 503 || res.status === 504;
    return { ok: false, status: res.status, error: down ? 'Accounts are not available right now.' : `Server error (${res.status}).` };
  } catch {
    return { ok: false, status: 0, error: 'Could not reach the server. Check your connection.' };
  }
}

export const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,24}$/;
export const PIN_RE = /^\d{6}$/;
