import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAccount } from '../account/AccountContext';
import { api, PIN_RE, type User } from '../account/api';
import { GAMES } from '../games/registry';

/** What a membership adds, shown on the account page. Keep it to features that exist. */
export const MEMBER_PERKS = [
  'Forge Master: My Build, your whole build saved to your account and used by Build Compare on any device.',
];

const date = (v: string | number | null | undefined) => (v ? new Date(v).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6);

export default function AccountPage() {
  const { loading, available, user, openSignIn } = useAccount();
  if (loading) return <div className="loading">Loading…</div>;
  return (
    <div className="page narrow">
      <section className="hero compact">
        <p className="eyebrow">SomeGamesGeek</p>
        <h1>Your account</h1>
        <p className="lead">One username and 6-digit PIN for every game on the site. No email.</p>
      </section>
      {!available && <div className="panel"><p style={{ margin: 0 }}>Accounts are not available right now. Try again later.</p></div>}
      {available && !user && (
        <div className="panel stack-sm">
          <p style={{ margin: 0 }}>Sign in to keep your builds on any device and to manage a membership.</p>
          <div className="hero-actions">
            <button className="btn btn-primary" onClick={() => openSignIn('login')}>Sign in</button>
            <button className="btn" onClick={() => openSignIn('signup')}>Create an account</button>
          </div>
        </div>
      )}
      {available && user && <SignedIn user={user} />}
    </div>
  );
}

function SignedIn({ user }: { user: User }) {
  const { signOut } = useAccount();
  const saved = GAMES.filter((g) => user.games[g.id]?.savedAt);
  return (
    <div className="stack">
      <div className="panel">
        <div className="panel-head">
          <h2 style={{ margin: 0 }}>{user.username}{user.member && <span className="account-member" title="Member"> ★</span>}</h2>
          <button className="btn small-btn" onClick={signOut}>Sign out</button>
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>Account made {date(user.created)}.{user.admin && <> · <Link to="/admin/feedback">Feedback inbox</Link></>}</p>
        {saved.length > 0 && (
          <ul className="account-saved">
            {saved.map((g) => <li key={g.id}><strong>{g.title}</strong> <span className="muted">saved {new Date(user.games[g.id].savedAt!).toLocaleString()}</span></li>)}
          </ul>
        )}
      </div>
      <Membership user={user} />
      <ChangePin />
      <DeleteAccount user={user} />
    </div>
  );
}

/** PayPal's own pages only: the server gives the address, and nothing else is followed. */
const PAYPAL_PAGE = /^https:\/\/www\.(sandbox\.)?paypal\.com\//;

function Membership({ user }: { user: User }) {
  const { billing, setUser, refresh } = useAccount();
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const returned = useRef(false);
  const sub = user.subscription;

  // Back from PayPal: /account?paypal=return&subscription_id=I-… (or paypal=cancel).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const how = q.get('paypal');
    if (!how || returned.current) return;
    returned.current = true;
    window.history.replaceState(null, '', window.location.pathname);
    if (how === 'cancel') { setMsg({ ok: false, text: 'Checkout cancelled. Nothing was charged.' }); return; }
    const id = q.get('subscription_id');
    if (how !== 'return' || !id) return;
    setBusy(true);
    setMsg({ ok: true, text: 'Turning on your membership…' });
    api<{ user: User; pending?: boolean }>('POST', '/api/billing/confirm', { subscriptionId: id }).then((r) => {
      setBusy(false);
      if (r.ok && r.user.member) { setUser(r.user); setMsg({ ok: true, text: 'You are a member now. Thank you!' }); }
      else if (r.ok) {
        // PayPal can take a moment to take the first payment; its notification turns the membership on.
        setMsg({ ok: true, text: 'PayPal is finishing the payment. Your membership turns on within a few minutes; reload if it does not.' });
        setTimeout(refresh, 8000);
      } else setMsg({ ok: false, text: r.error });
    });
  }, [setUser, refresh]);

  if (!billing.enabled) {
    return (
      <div className="panel">
        <h2 style={{ marginTop: 0 }}>Membership</h2>
        <p style={{ margin: 0 }}>Memberships aren't open yet, so members-only features are free for everyone for now.</p>
      </div>
    );
  }

  const subscribe = async () => {
    setBusy(true); setMsg(null);
    const r = await api<{ url: string }>('POST', '/api/billing/subscribe');
    if (r.ok && PAYPAL_PAGE.test(r.url)) { window.location.assign(r.url); return; }
    setBusy(false);
    setMsg({ ok: false, text: r.ok ? 'Could not open PayPal. Try again in a minute.' : r.error });
  };
  const cancel = async () => {
    setBusy(true); setMsg(null);
    const r = await api<{ user: User }>('POST', '/api/billing/cancel');
    setBusy(false); setSure(false);
    if (r.ok) { setUser(r.user); setMsg({ ok: true, text: 'Cancelled. You keep the membership until the end of the month you paid for.' }); }
    else setMsg({ ok: false, text: r.error });
  };
  const running = sub?.status === 'active' || sub?.status === 'past_due';

  return (
    <div className={`panel ${user.member ? 'good' : ''}`}>
      <h2 style={{ marginTop: 0 }}>Membership</h2>
      {user.member ? (
        <>
          <p>
            {sub?.status === 'past_due'
              ? 'Your last payment did not go through. PayPal will try again; check the card or balance in your PayPal account to keep your membership.'
              : !running && sub?.endsAt ? <>You are a member until <strong>{date(sub.endsAt)}</strong>. It won't renew.</>
              : <>You are a member. Next payment on <strong>{date(sub?.renewsAt)}</strong>.</>}
          </p>
          {running && (sure ? (
            <div className="hero-actions">
              <button className="btn" disabled={busy} onClick={cancel}>Yes, cancel it</button>
              <button className="btn btn-primary" disabled={busy} onClick={() => setSure(false)}>Keep my membership</button>
            </div>
          ) : <button className="btn" disabled={busy} onClick={() => setSure(true)}>Cancel membership</button>)}
          <p className="muted small" style={{ marginBottom: 0 }}>
            Payments run through PayPal. Change how you pay, see receipts or cancel from your PayPal account too, under Automatic payments.
          </p>
        </>
      ) : (
        <>
          <p className="lead" style={{ marginTop: 0 }}>{billing.price}. Cancel any time.</p>
          <ul className="members-perks">{MEMBER_PERKS.map((p) => <li key={p}>{p}</li>)}</ul>
          {(sub?.status === 'canceled' || sub?.status === 'expired') && sub.endsAt && <p className="muted small">Your last membership ended {date(sub.endsAt)}.</p>}
          {sub?.status === 'suspended' && <p className="muted small">Your last membership stopped after payments failed.</p>}
          <button className="btn btn-primary" disabled={busy} onClick={subscribe}>{busy ? 'Opening PayPal…' : 'Become a member with PayPal'}</button>
          <p className="muted small" style={{ marginBottom: 0 }}>
            You pay on PayPal's own page, with your PayPal account or a card. We never see your card. By joining you agree to
            the <Link to="/terms">terms</Link>; refunds within 30 days under the <Link to="/refunds">refund policy</Link>.
          </p>
        </>
      )}
      <p role="status" className={`account-msg ${msg ? (msg.ok ? 'ok' : 'bad') : ''}`}>{msg?.text}</p>
    </div>
  );
}

function ChangePin() {
  const [pin, setPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newPin2, setNewPin2] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = async () => {
    if (!PIN_RE.test(pin) || !PIN_RE.test(newPin)) { setMsg({ ok: false, text: 'PINs are 6 digits.' }); return; }
    if (newPin !== newPin2) { setMsg({ ok: false, text: "The new PINs don't match." }); return; }
    setBusy(true);
    const r = await api('POST', '/api/auth/pin', { pin, newPin });
    setBusy(false);
    if (r.ok) { setPin(''); setNewPin(''); setNewPin2(''); }
    setMsg(r.ok ? { ok: true, text: 'PIN changed. Other devices are signed out.' } : { ok: false, text: r.error });
  };
  return (
    <details className="panel account-more">
      <summary><h2>Change PIN</h2></summary>
      <form className="account-form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <input type="text" autoComplete="username" hidden readOnly />
        <label className="account-field">Current PIN<input value={pin} onChange={(e) => setPin(digits(e.target.value))} type="password" inputMode="numeric" autoComplete="current-password" /></label>
        <label className="account-field">New PIN<input value={newPin} onChange={(e) => setNewPin(digits(e.target.value))} type="password" inputMode="numeric" autoComplete="new-password" /></label>
        <label className="account-field">New PIN again<input value={newPin2} onChange={(e) => setNewPin2(digits(e.target.value))} type="password" inputMode="numeric" autoComplete="new-password" /></label>
        <button type="submit" className="btn" disabled={busy}>Change PIN</button>
      </form>
      <p role="status" className={`account-msg ${msg ? (msg.ok ? 'ok' : 'bad') : ''}`}>{msg?.text}</p>
    </details>
  );
}

function DeleteAccount({ user }: { user: User }) {
  const { setUser } = useAccount();
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const submit = async () => {
    if (!PIN_RE.test(pin)) { setMsg('Type your 6-digit PIN.'); return; }
    if (!confirm(`Delete "${user.username}" and everything saved under it? This can't be undone.`)) return;
    setBusy(true);
    const r = await api('POST', '/api/auth/delete', { pin });
    setBusy(false);
    if (r.ok) setUser(null); else setMsg(r.error);
  };
  return (
    <details className="panel account-more">
      <summary><h2>Delete account</h2></summary>
      <p className="muted small">
        Deletes the account and everything saved under it, for good.
        {user.member && !user.subscription?.endsAt && <> Cancel your membership first under Manage membership.</>}
      </p>
      <form className="account-form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label className="account-field">Your PIN<input value={pin} onChange={(e) => setPin(digits(e.target.value))} type="password" inputMode="numeric" autoComplete="current-password" /></label>
        <button type="submit" className="btn account-danger" disabled={busy}>Delete account</button>
      </form>
      <p role="alert" className="account-msg bad">{msg}</p>
      <p className="muted small" style={{ marginBottom: 0 }}>Back to <Link to="/">the games</Link>.</p>
    </details>
  );
}
