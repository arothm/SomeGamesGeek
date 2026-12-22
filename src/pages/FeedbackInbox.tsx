import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../account/api';
import { useAccount } from '../account/AccountContext';
import { PagedFlow, Screen } from '../components/paged';
import { GAMES } from '../games/registry';

interface Item {
  id: string;
  at: number;
  status: 'new' | 'done';
  kind: 'bug' | 'idea' | 'data' | 'other';
  game: string;
  page: string;
  message: string;
  contact: string | null;
  username: string | null;
}
const KIND_LABEL = { bug: 'Bug', idea: 'Idea', data: 'Data is wrong', other: 'Other' };
const gameName = (id: string) => GAMES.find((g) => g.id === id)?.title ?? 'Site';

/** Messages sent with the Feedback button. Only accounts named in the server's ADMIN_USERS can open it. */
export default function FeedbackInbox() {
  const { loading, user, openSignIn } = useAccount();
  const [status, setStatus] = useState<'new' | 'done' | 'all'>('new');
  const [game, setGame] = useState('');
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    const r = await api<{ items: Item[] }>('GET', `/api/admin/feedback?status=${status}`);
    if (r.ok) setItems(r.items); else { setItems(null); setError(r.error); }
  }, [status]);
  useEffect(() => { if (user?.admin) load(); }, [user, load]);

  const set = async (id: string, next: 'new' | 'done' | 'deleted') => {
    if (next === 'deleted' && !confirm('Delete this message for good?')) return;
    const r = await api('POST', `/api/admin/feedback/${id}`, { status: next });
    if (!r.ok) { setError(r.error); return; }
    // Leaves the list unless it still belongs in the tab you're on.
    const stays = next !== 'deleted' && (status === 'all' || status === next);
    setItems((xs) => (xs ?? []).flatMap((x) => (x.id !== id ? [x] : stays ? [{ ...x, status: next as Item['status'] }] : [])));
  };

  if (loading) return <div className="loading">Loading…</div>;
  if (!user) {
    return (
      <div className="page narrow"><div className="panel stack-sm">
        <p style={{ margin: 0 }}>Sign in with an admin account to read feedback.</p>
        <div><button className="btn btn-primary" onClick={() => openSignIn('login')}>Sign in</button></div>
      </div></div>
    );
  }
  if (!user.admin) return <div className="page narrow"><div className="panel"><p style={{ margin: 0 }}>This page is for site admins.</p></div></div>;

  const shown = (items ?? []).filter((x) => !game || x.game === game);
  return (
    <Screen className="site-screen" head={(<>
      <h1>Feedback inbox</h1>
      <div className="feedback-toolbar">
        <div className="seg">
          {(['new', 'done', 'all'] as const).map((s) => (
            <button key={s} className={status === s ? 'active' : ''} onClick={() => setStatus(s)}>{s === 'new' ? 'New' : s === 'done' ? 'Done' : 'All'}</button>
          ))}
        </div>
        <select value={game} onChange={(e) => setGame(e.target.value)} aria-label="Game">
          <option value="">Every game</option>
          {GAMES.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
        </select>
        <button className="btn" onClick={load}>Refresh</button>
        <span className="muted small">{items ? `${shown.length} message${shown.length === 1 ? '' : 's'}` : ''}</span>
      </div>
      {error && <p className="account-error">{error}</p>}
    </>)}>
      <PagedFlow label="Feedback" id={`${status}:${game}`} col={340} maxCols={2} className="site-flow">
        {items && !shown.length && <div className="panel"><p className="muted" style={{ margin: 0 }}>Nothing here.</p></div>}
        {shown.map((x) => (
          <article key={x.id} className={`panel feedback-item kind-${x.kind}${x.status === 'done' ? ' done' : ''}`}>
            <header>
              <span className="feedback-kind">{KIND_LABEL[x.kind]}</span>
              <span>{gameName(x.game)}</span>
              {x.page && <Link to={x.page} className="small">{x.page}</Link>}
              <time className="muted small" dateTime={new Date(x.at).toISOString()}>{new Date(x.at).toLocaleString()}</time>
            </header>
            <p className="feedback-message">{x.message}</p>
            <footer>
              <span className="muted small">
                {x.username ? <>From <b>{x.username}</b></> : 'Anonymous'}{x.contact && <> · Reply to <b>{x.contact}</b></>}
              </span>
              <span className="feedback-actions">
                {x.status === 'new'
                  ? <button className="btn btn-primary" onClick={() => set(x.id, 'done')}>Mark done</button>
                  : <button className="btn" onClick={() => set(x.id, 'new')}>Back to new</button>}
                <button className="btn" onClick={() => set(x.id, 'deleted')}>Delete</button>
              </span>
            </footer>
          </article>
        ))}
      </PagedFlow>
    </Screen>
  );
}
