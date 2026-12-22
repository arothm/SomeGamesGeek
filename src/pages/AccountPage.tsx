import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PagedFlow, Screen } from '../components/paged';
import { useAccount } from '../account/AccountContext';
import { api, PIN_RE, type User } from '../account/api';
import { GAMES } from '../games/registry';

/** What a membership adds, shown on the account page. Keep it to features that exist. */
export const MEMBER_PERKS = [
  'Forge Master: My Build, your whole build saved to your account and ready for PvP on any device.',
  'Forge Master: Try a new piece, to see what something you just got changes and whether it wins, before you equip it.',
];

const date = (v: string | number | null | undefined) => (v ? new Date(v).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6);

export default function AccountPage() {
  const { loading, available, user, openSignIn } = useAccount();
  if (loading) return <div className="loading">Loading…</div>;
  return (
    <Screen className="site-screen" head={<header><h1>Your account</h1><p className="lead">One username and 6-digit PIN for every game on the site. No email.</p></header>}>
      <PagedFlow label="Your account" id="account" col={340} maxCols={2} className="site-flow">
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
      </PagedFlow>
    </Screen>
  );
}

function SignedIn({ user }: { user: User }) {
  const { signOut } = useAccount();
  const saved = GAMES.filter((g) => user.games[g.id]?.savedAt);
  return (
    <>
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
    </>
  );
}

/** Payment pages the site may send you to: the server gives the address, and nothing else is followed. */
const PAYPAL_PAGE = /^https:\/\/www\.(sandbox\.)?paypal\.com\//;
const GUMROAD_PAGE = /^https:\/\/[a-z0-9-]+\.gumroad\.com\/l\//;
const GUMROAD_MANAGE = /^https:\/\/gumroad\.com\/subscriptions\/[^/]+\/manage$/;

function Membership({ user }: { user: User }) {
  const { billing, setUser, refresh } = useAccount();
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [managing, setManaging] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const returned = useRef(false);
  const sub = user.subscription;
  const gumroad = billing.provider === 'gumroad';
  // Offered to people who never had a membership here; Gumroad itself decides who can still take one.
  const trial = gumroad && !sub ? billing.trialDays : undefined;
  const checkout = gumroad && billing.checkoutUrl && GUMROAD_PAGE.test(billing.checkoutUrl) ? billing.checkoutUrl : null;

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
        setMsg({ ok: true, text: 'PayPal is finishing the payment. Your membership turns on within a few minutes; reload if it does not.' });
        setTimeout(refresh, 8000);
      } else setMsg({ ok: false, text: r.error });
    });
  }, [setUser, refresh]);

  // Gumroad's checkout opens in a new tab (the site loads no payment scripts). Gumroad tells the server about the payment
  // within seconds, so this tab looks again now and then, and when you come back to it.
  useEffect(() => {
    if (!waiting) return;
    if (user.member) { setWaiting(false); setMsg({ ok: true, text: 'You are a member now. Thank you!' }); return; }
    const look = () => { if (document.visibilityState === 'visible') refresh(); };
    const timer = setInterval(look, 5000);
    const stop = setTimeout(() => setWaiting(false), 15 * 60e3);
    window.addEventListener('focus', look);
    return () => { clearInterval(timer); clearTimeout(stop); window.removeEventListener('focus', look); };
  }, [waiting, user.member, refresh]);

  // After opening Gumroad's membership page: when this tab is back in front, read the membership again (a cancel shows here).
  useEffect(() => {
    if (!managing) return;
    const back = () => {
      if (document.visibilityState !== 'visible') return;
      api<{ user: User }>('POST', '/api/billing/refresh').then((r) => { if (r.ok) setUser(r.user); });
    };
    window.addEventListener('focus', back);
    const stop = setTimeout(() => setManaging(false), 30 * 60e3);
    return () => { window.removeEventListener('focus', back); clearTimeout(stop); };
  }, [managing, setUser]);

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
    setMsg({ ok: false, text: r.ok ? 'Could not open the checkout. Try again in a minute.' : r.error });
  };
  const cancel = async () => {
    setBusy(true); setMsg(null);
    const r = await api<{ user: User }>('POST', '/api/billing/cancel');
    setBusy(false); setSure(false);
    if (r.ok) { setUser(r.user); setMsg({ ok: true, text: 'Cancelled. You keep the membership until the end of the month you paid for.' }); }
    else setMsg({ ok: false, text: r.error });
  };
  const check = async () => {
    setBusy(true); setMsg(null);
    const r = await api<{ user: User }>('POST', '/api/billing/refresh');
    setBusy(false);
    if (r.ok) { setUser(r.user); setMsg({ ok: true, text: 'Up to date.' }); } else setMsg({ ok: false, text: r.error });
  };
  const running = sub?.status === 'active' || sub?.status === 'past_due';
  const viaGumroad = sub?.provider === 'gumroad';
  const manage = viaGumroad && sub?.manageUrl && GUMROAD_MANAGE.test(sub.manageUrl) ? sub.manageUrl : null;

  return (
    <div className={`panel ${user.member ? 'good' : ''}`}>
      <h2 style={{ marginTop: 0 }}>Membership</h2>
      {user.gifted ? (
        <p style={{ marginBottom: 0 }}>You have a <strong>lifetime membership</strong>, a gift from SomeGamesGeek. There is nothing to pay or renew. Thank you!</p>
      ) : user.member ? (
        <>
          <p>
            {sub?.status === 'past_due'
              ? (viaGumroad
                ? 'Your last payment did not go through. Gumroad will try again; to keep your membership, update your card on your Gumroad membership page (the Unsubscribe button below opens it).'
                : 'Your last payment did not go through. PayPal will try again; check the card or balance in your PayPal account to keep your membership.')
              : sub?.trialEndsAt && running ? <>Your free trial runs until <strong>{date(sub.trialEndsAt)}</strong>. The first payment of {billing.price} is taken then; unsubscribe before that and you pay nothing.</>
              : sub?.trialEndsAt ? <>Your free trial runs until <strong>{date(sub.trialEndsAt)}</strong>. It's cancelled, so you won't be charged.</>
              : !running && sub?.endsAt ? <>You are a member until <strong>{date(sub.endsAt)}</strong>. It won't renew.</>
              : sub?.renewsAt ? <>You are a member. Next payment on <strong>{date(sub.renewsAt)}</strong>.</>
              : 'You are a member. Thank you!'}
          </p>
          {viaGumroad ? (
            <>
              {running && manage && (
                <a className="btn" href={manage} target="_blank" rel="noopener noreferrer" onClick={() => { setManaging(true); setMsg(null); }}>Unsubscribe</a>
              )}
              <p className="muted small">
                {running && manage
                  ? "Cancel or change your card on Gumroad; it may email you a link first to confirm it's you. "
                  : running ? 'To cancel or change your card, open your latest Gumroad receipt email and choose Manage membership. ' : ''}
                {sub?.trialEndsAt ? 'You keep member features until the trial ends.' : 'You keep member features until the end of the month you paid for.'}
              </p>
              <button className="btn small-btn" disabled={busy} onClick={check}>{busy ? 'Checking…' : 'Check my membership'}</button>
            </>
          ) : (
            <>
              {running && (sure ? (
                <div className="hero-actions">
                  <button className="btn" disabled={busy} onClick={cancel}>Yes, cancel it</button>
                  <button className="btn btn-primary" disabled={busy} onClick={() => setSure(false)}>Keep my membership</button>
                </div>
              ) : <button className="btn" disabled={busy} onClick={() => setSure(true)}>Unsubscribe</button>)}
              <p className="muted small" style={{ marginBottom: 0 }}>
                Payments run through PayPal. Change how you pay, see receipts or cancel from your PayPal account too, under Automatic payments.
              </p>
            </>
          )}
        </>
      ) : (
        <>
          <p className="lead" style={{ marginTop: 0 }}>{trial ? <>Free for {trial} days, then {billing.price}. Cancel any time.</> : <>{billing.price}. Cancel any time.</>}</p>
          <ul className="members-perks">{MEMBER_PERKS.map((p) => <li key={p}>{p}</li>)}</ul>
          {(sub?.status === 'canceled' || sub?.status === 'ended' || sub?.status === 'expired') && sub.endsAt && <p className="muted small">Your last membership ended {date(sub.endsAt)}.</p>}
          {sub?.status === 'refunded' && <p className="muted small">Your last membership was refunded.</p>}
          {sub?.status === 'suspended' && <p className="muted small">Your last membership stopped after payments failed.</p>}
          {gumroad ? (
            checkout ? (
              <a className="btn btn-primary" href={checkout} target="_blank" rel="noopener noreferrer" onClick={() => { setWaiting(true); setMsg(null); }}>{trial ? `Start the ${trial}-day free trial` : 'Become a member'}</a>
            ) : <button className="btn btn-primary" disabled>Become a member</button>
          ) : (
            <button className="btn btn-primary" disabled={busy} onClick={subscribe}>{busy ? 'One moment…' : 'Become a member'}</button>
          )}
          {trial && <p className="muted small">The checkout asks for a card but takes nothing today. One trial per person; if you've had one, you pay from the first day.</p>}
          {waiting && <p className="account-msg ok">{trial ? 'Finish the checkout in the Gumroad tab. Your trial starts here within seconds.' : 'Finish paying in the Gumroad tab. Your membership turns on here as soon as the payment goes through.'}</p>}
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
        {user.member && !user.subscription?.endsAt && <> Cancel your membership first{user.subscription?.provider === 'gumroad' ? ' (Manage membership in your Gumroad receipt email)' : ''}.</>}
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
