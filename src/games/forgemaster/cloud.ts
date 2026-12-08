// Saving builds online under a username and a 6-digit PIN (server/index.mjs).
import type { Build, Candidate } from './engine/build';

export interface SavedBuild { build: Build; candidate: Candidate | null }
export interface CloudResult<T> { ok: true; value: T; savedAt: number | null }
export interface CloudError { ok: false; error: string }

const USER_KEY = 'fm:cloud-user';
export const rememberedUser = () => { try { return localStorage.getItem(USER_KEY) ?? ''; } catch { return ''; } };
const rememberUser = (u: string) => { try { localStorage.setItem(USER_KEY, u); } catch { /* private mode */ } };

async function call(path: string, body: unknown): Promise<{ ok: true; [k: string]: unknown } | CloudError> {
  try {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => null);
    if (json?.ok) return json;
    if (json?.error) {
      const wait = json.retryAfter ? ` (${json.retryAfter >= 3600 ? `${Math.ceil(json.retryAfter / 3600)} h` : `${Math.ceil(json.retryAfter / 60)} min`})` : '';
      return { ok: false, error: json.error + wait };
    }
    return { ok: false, error: res.status === 404 || res.status === 502 || res.status === 504 ? 'Saving online is not available right now.' : `Server error (${res.status}).` };
  } catch {
    return { ok: false, error: 'Could not reach the server. Check your connection.' };
  }
}

export async function saveOnline(username: string, pin: string, value: SavedBuild): Promise<CloudResult<boolean> | CloudError> {
  const r = await call('/api/fm/save', { username, pin, data: { v: 1, ...value } });
  if (!r.ok) return r;
  rememberUser(username);
  return { ok: true, value: !!r.created, savedAt: (r.savedAt as number) ?? null };
}

export async function loadOnline(username: string, pin: string): Promise<CloudResult<SavedBuild | null> | CloudError> {
  const r = await call('/api/fm/load', { username, pin });
  if (!r.ok) return r;
  rememberUser(username);
  const d = r.data as Partial<SavedBuild> | null;
  return { ok: true, value: d?.build ? { build: d.build, candidate: d.candidate ?? null } : null, savedAt: (r.savedAt as number) ?? null };
}
