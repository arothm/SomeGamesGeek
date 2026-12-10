import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api } from '../account/api';
import { useAccount } from '../account/AccountContext';

const KINDS = [
  { id: 'bug', label: 'Something is broken' },
  { id: 'data', label: 'Some data is wrong' },
  { id: 'idea', label: 'An idea' },
  { id: 'other', label: 'Something else' },
] as const;
type Kind = (typeof KINDS)[number]['id'];
const MAX = 2000;

/** The floating "Feedback" button on every page, and its form. */
export default function FeedbackButton({ game }: { game?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="feedback-fab" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label="Feedback" title="Feedback">
        <span aria-hidden="true">✎</span><b className="fab-text"> Feedback</b>
      </button>
      {open && <FeedbackDialog game={game} onClose={() => setOpen(false)} />}
    </>
  );
}

function FeedbackDialog({ game, onClose }: { game?: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { pathname } = useLocation();
  const { user } = useAccount();
  const [kind, setKind] = useState<Kind>('bug');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [named, setNamed] = useState(true);
  const [website, setWebsite] = useState(''); // hidden from people; bots fill it in
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);

  const submit = async () => {
    if (message.trim().length < 5) { setError('Write a little more, please.'); return; }
    setBusy(true); setError('');
    const r = await api('POST', '/api/feedback', { game, page: pathname, kind, message, contact, named: !!user && named, website });
    setBusy(false);
    if (r.ok) setSent(true); else setError(r.status === 0 || r.error.startsWith('Accounts are not') ? 'Feedback is not available right now. Please try again later.' : r.error);
  };

  return (
    <dialog ref={ref} className="account-dialog feedback-dialog" aria-labelledby="feedback-title" onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      {sent ? (
        <div className="feedback-sent">
          <div className="feedback-check" aria-hidden="true">✓</div>
          <h2 id="feedback-title">Thank you!</h2>
          <p className="muted">Your message is in. Every one gets read, and it helps decide what to fix and build next.</p>
          <button type="button" className="btn btn-primary" onClick={onClose} autoFocus>Close</button>
        </div>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <div className="panel-head">
            <h2 id="feedback-title" style={{ margin: 0 }}>Send feedback</h2>
            <button type="button" className="account-close" aria-label="Close" onClick={onClose}>×</button>
          </div>
          <div className="feedback-kinds" role="radiogroup" aria-label="What is it about?">
            {KINDS.map((k) => (
              <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} className={kind === k.id ? 'active' : ''} onClick={() => setKind(k.id)}>{k.label}</button>
            ))}
          </div>
          <label className="account-field">Your message
            <textarea value={message} onChange={(e) => setMessage(e.target.value.slice(0, MAX))} rows={5} autoFocus
              placeholder={kind === 'data' ? 'Which page, and what should it say?' : kind === 'bug' ? 'What happened, and what did you expect?' : 'Tell me what would make the site better.'} />
            <span className="feedback-count muted small">{message.length} / {MAX}</span>
          </label>
          <label className="account-field">Reply to (optional)
            <input value={contact} onChange={(e) => setContact(e.target.value.slice(0, 120))} placeholder="Email or Discord name, only if you want an answer" autoComplete="off" />
          </label>
          <label className="feedback-hp" aria-hidden="true">Website<input tabIndex={-1} value={website} onChange={(e) => setWebsite(e.target.value)} autoComplete="off" /></label>
          {user && (
            <label className="feedback-named small">
              <input type="checkbox" checked={named} onChange={(e) => setNamed(e.target.checked)} /> Send with my username ({user.username})
            </label>
          )}
          <p role="alert" className="account-error">{error}</p>
          <button type="submit" className="btn btn-primary" disabled={busy} style={{ width: '100%' }}>{busy ? 'Sending…' : 'Send'}</button>
          <p className="muted small" style={{ margin: 0 }}>
            Your message, this page's address and anything you add above are kept for up to 12 months. No IP address is stored. <Link to="/privacy" onClick={onClose}>Privacy</Link>
          </p>
        </form>
      )}
    </dialog>
  );
}
