import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, PIN_RE, USERNAME_RE, type Billing, type User } from './api';

interface AccountState {
  /** True until the first answer from the server. */
  loading: boolean;
  /** False when there is no account server (e.g. the site is served without it). */
  available: boolean;
  user: User | null;
  billing: Billing;
  /** Members-only features are open: billing is off, or this user is a member. */
  entitled: boolean;
  refresh: () => Promise<void>;
  setUser: (u: User | null) => void;
  signOut: () => Promise<void>;
  /** Open the sign-in dialog. */
  openSignIn: (mode?: 'login' | 'signup', reason?: string) => void;
}

const Ctx = createContext<AccountState | null>(null);

export function useAccount() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAccount outside AccountProvider');
  return v;
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [available, setAvailable] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [billing, setBilling] = useState<Billing>({ enabled: false });
  const [dialog, setDialog] = useState<{ mode: 'login' | 'signup'; reason?: string } | null>(null);

  const refresh = useCallback(async () => {
    const r = await api<{ user: User | null; billing: Billing }>('GET', '/api/auth/me');
    if (r.ok) { setUser(r.user); setBilling(r.billing); setAvailable(true); } else if (r.status !== 401) setAvailable(false);
    setLoading(false);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const signOut = useCallback(async () => {
    await api('POST', '/api/auth/logout');
    setUser(null);
  }, []);

  const value = useMemo<AccountState>(() => ({
    loading, available, user, billing,
    entitled: !billing.enabled || !!user?.member,
    refresh, setUser, signOut,
    openSignIn: (mode = 'login', reason) => setDialog({ mode, reason }),
  }), [loading, available, user, billing, refresh, signOut]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {dialog && <SignInDialog mode={dialog.mode} reason={dialog.reason} onClose={() => setDialog(null)} onDone={(u) => { setUser(u); setDialog(null); refresh(); }} />}
    </Ctx.Provider>
  );
}

function SignInDialog({ mode: start, reason, onClose, onDone }: { mode: 'login' | 'signup'; reason?: string; onClose: () => void; onDone: (u: User) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState(start);
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);

  const submit = async () => {
    const u = username.trim();
    if (!USERNAME_RE.test(u)) { setError('Username: 3 to 24 letters, digits, dots, dashes or underscores.'); return; }
    if (!PIN_RE.test(pin)) { setError('The PIN is 6 digits.'); return; }
    if (mode === 'signup' && pin !== pin2) { setError("The two PINs don't match."); return; }
    setBusy(true); setError('');
    const r = await api<{ user: User }>('POST', mode === 'signup' ? '/api/auth/signup' : '/api/auth/login', { username: u, pin });
    setBusy(false);
    if (r.ok) onDone(r.user); else setError(r.error);
  };
  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6);

  return (
    <dialog ref={ref} className="account-dialog" aria-labelledby="account-dialog-title" onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <form method="dialog" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div className="panel-head">
          <h2 id="account-dialog-title" style={{ margin: 0 }}>{mode === 'signup' ? 'Create an account' : 'Sign in'}</h2>
          <button type="button" className="account-close" aria-label="Close" onClick={onClose}>×</button>
        </div>
        {reason && <p className="muted small">{reason}</p>}
        <div className="seg account-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError(''); }}>Sign in</button>
          <button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'active' : ''} onClick={() => { setMode('signup'); setError(''); }}>New account</button>
        </div>
        <label className="account-field">Username
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" maxLength={24} spellCheck={false} autoCapitalize="none" autoFocus placeholder="e.g. forge_king" />
        </label>
        <label className="account-field">6-digit PIN
          <input value={pin} onChange={(e) => setPin(digits(e.target.value))} type="password" inputMode="numeric" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} placeholder="••••••" />
        </label>
        {mode === 'signup' && (
          <label className="account-field">PIN again
            <input value={pin2} onChange={(e) => setPin2(digits(e.target.value))} type="password" inputMode="numeric" autoComplete="new-password" placeholder="••••••" />
          </label>
        )}
        <p role="alert" className="account-error">{error}</p>
        <button type="submit" className="btn btn-primary" disabled={busy} style={{ width: '100%' }}>
          {busy ? 'One moment…' : mode === 'signup' ? 'Create account' : 'Sign in'}
        </button>
        <p className="muted small" style={{ marginBottom: 0 }}>
          {mode === 'signup'
            ? "No email needed. That also means a forgotten PIN can't be reset, so keep it somewhere safe, and don't reuse a PIN you use elsewhere."
            : 'One account for every game on the site. Too many wrong PINs lock the username for a while.'}
        </p>
      </form>
    </dialog>
  );
}
