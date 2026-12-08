// My Build: one Forge Master build per browser, shared by My Build and Build Compare, and synced to the account of a
// signed-in member. The newer side wins when the two differ, so editing on a phone then a PC just works.
import { useEffect, useSyncExternalStore } from 'react';
import { api } from '../../account/api';
import { useAccount } from '../../account/AccountContext';
import { normalizeBuild } from './components/BuildParts';
import type { Build } from './engine/build';

const BUILD_KEY = 'fm:build';
const EDITED_KEY = 'fm:build-edited';
const GAME = 'forgemaster';
const SAVE_DELAY = 1200;

export type SyncStatus =
  | { state: 'local' }
  | { state: 'syncing' }
  | { state: 'saved'; at: number }
  | { state: 'error'; error: string };

interface Snapshot { build: Build; editedAt: number; sync: SyncStatus }

function read(): Snapshot {
  let build: Build;
  let editedAt = 0;
  try {
    build = normalizeBuild(JSON.parse(localStorage.getItem(BUILD_KEY) ?? 'null'));
    editedAt = +(localStorage.getItem(EDITED_KEY) ?? 0) || 0;
  } catch { build = normalizeBuild(null); }
  return { build, editedAt, sync: { state: 'local' } };
}

let snap = read();
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const persist = () => {
  try { localStorage.setItem(BUILD_KEY, JSON.stringify(snap.build)); localStorage.setItem(EDITED_KEY, String(snap.editedAt)); } catch { /* full or private */ }
};

let account: string | null = null; // signed-in member we sync with
let timer: ReturnType<typeof setTimeout> | null = null;

function setSync(sync: SyncStatus) { snap = { ...snap, sync }; emit(); }

async function push() {
  if (!account) return;
  const who = account;
  setSync({ state: 'syncing' });
  const r = await api<{ savedAt: number }>('PUT', `/api/data/${GAME}`, { data: { v: 2, build: snap.build, editedAt: snap.editedAt } });
  if (account !== who) return;
  setSync(r.ok ? { state: 'saved', at: r.savedAt } : { state: 'error', error: r.error });
}

/** Change the build (and save it to the account a moment later). */
export function setBuild(next: Build | ((b: Build) => Build)) {
  const build = typeof next === 'function' ? next(snap.build) : next;
  snap = { ...snap, build, editedAt: Date.now() };
  persist();
  emit();
  if (account) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; push(); }, SAVE_DELAY);
  }
}

/** Start syncing with this account: take the saved build if it is newer, else save ours. */
async function connect(username: string | null) {
  if (account === username) return;
  account = username;
  if (timer) { clearTimeout(timer); timer = null; }
  if (!username) { setSync({ state: 'local' }); return; }
  setSync({ state: 'syncing' });
  const r = await api<{ data: { build?: Partial<Build>; editedAt?: number } | null; savedAt: number | null }>('GET', `/api/data/${GAME}`);
  if (account !== username) return;
  if (!r.ok) { setSync({ state: 'error', error: r.error }); return; }
  const remote = r.data?.build ? r.data : null;
  const remoteEdited = remote ? remote.editedAt ?? r.savedAt ?? 0 : 0;
  if (remote && remoteEdited >= snap.editedAt) {
    snap = { ...snap, build: normalizeBuild(remote.build), editedAt: remoteEdited, sync: { state: 'saved', at: r.savedAt ?? remoteEdited } };
    persist();
    emit();
  } else if (Object.keys(snap.build.gear).length || remote) {
    await push();
  } else {
    setSync({ state: 'saved', at: 0 });
  }
}

/** The build, its sync state, and the setter. Syncs while a member (or anyone, while memberships are off) is signed in. */
export function useMyBuild() {
  const s = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => snap);
  const { user, entitled, loading } = useAccount();
  const who = !loading && user && entitled ? user.username : null;
  useEffect(() => { if (!loading) connect(who); }, [who, loading]);
  return { build: s.build, sync: s.sync, setBuild };
}
