import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { champions, CLASSES, POSITIONS } from '../data';
import type { Position } from '../types';
import { ChampIcon, PositionBadge } from '../components/Icons';

export default function ChampionList() {
  const [params, setParams] = useSearchParams();
  const pos = (params.get('pos') ?? '') as Position | '';
  const cls = params.get('class') ?? '';
  const [q, setQ] = useState('');
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  };
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return champions.filter((c) => (!s || c.name.toLowerCase().includes(s)) && (!pos || c.positions.includes(pos)) && (!cls || c.classes.includes(cls)));
  }, [q, pos, cls]);

  return (
    <div className="page">
      <section className="hero compact">
        <div className="eyebrow">Wild Rift</div>
        <h1>Champions</h1>
        <p className="lead">{champions.length} champions with abilities, base stats and recommended builds.</p>
      </section>
      <div className="toolbar">
        <input placeholder="Search champions…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search champions" />
        <div className="seg">
          <button className={!pos ? 'active' : ''} onClick={() => set('pos', '')}>All lanes</button>
          {POSITIONS.map((p) => <button key={p.id} className={pos === p.id ? 'active' : ''} onClick={() => set('pos', p.id)}>{p.short}</button>)}
        </div>
        <select value={cls} onChange={(e) => set('class', e.target.value)} aria-label="Class">
          <option value="">All classes</option>
          {CLASSES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <span className="muted small">{list.length} shown</span>
      </div>
      <div className="wr-champ-grid">
        {list.map((c) => (
          <Link key={c.id} to={`/wildrift/champions/${c.id}`} className="wr-champ-card">
            <ChampIcon c={c} size={72} />
            <div className="wr-champ-card-body">
              <strong>{c.name}</strong>
              <span className="muted small">{c.classes.join(' · ')}</span>
              <span className="wr-pos-row">{c.positions.map((p) => <PositionBadge key={p} p={p} />)}</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
