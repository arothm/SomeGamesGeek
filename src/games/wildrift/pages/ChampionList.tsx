import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { champions, CLASSES, POSITIONS, ratesOf, TIER_ORDER, metaInfo } from '../data';
import type { Bracket, Position } from '../types';
import Img from '../../../components/Img';
import { TierBadge, WinRate } from '../components/Icons';

const BRACKETS: Bracket[] = ['Diamond+', 'Master+', 'Challenger', 'Legendary'];
const SORTS = { tier: 'Tier', win: 'Win rate', pick: 'Pick rate', ban: 'Ban rate', name: 'Name' } as const;
type Sort = keyof typeof SORTS;

export default function ChampionList() {
  const [params, setParams] = useSearchParams();
  const pos = (params.get('pos') ?? '') as Position | '';
  const cls = params.get('class') ?? '';
  const sort = (params.get('sort') ?? 'tier') as Sort;
  const bracket = (params.get('rank') ?? 'Diamond+') as Bracket;
  const [q, setQ] = useState('');
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  };
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const rows = champions
      .filter((c) => (!s || c.name.toLowerCase().includes(s)) && (!pos || c.positions.includes(pos)) && (!cls || c.classes.includes(cls)))
      .map((c) => ({ c, r: ratesOf(c, pos || undefined, bracket) }));
    const tierRank = (t?: string | null) => (t ? TIER_ORDER.indexOf(t) : 99);
    const by: Record<Sort, (a: (typeof rows)[0], b: (typeof rows)[0]) => number> = {
      name: (a, b) => a.c.name.localeCompare(b.c.name),
      tier: (a, b) => tierRank(a.r?.tier) - tierRank(b.r?.tier) || (b.r?.score ?? 0) - (a.r?.score ?? 0),
      win: (a, b) => (b.r?.win ?? 0) - (a.r?.win ?? 0),
      pick: (a, b) => (b.r?.pick ?? 0) - (a.r?.pick ?? 0),
      ban: (a, b) => (b.r?.ban ?? 0) - (a.r?.ban ?? 0),
    };
    return rows.sort(by[sort] ?? by.name);
  }, [q, pos, cls, sort, bracket]);

  return (
    <div className="page">
      <section className="hero compact">
        <div className="eyebrow">Wild Rift{metaInfo.patch && ` · Patch ${metaInfo.patch}`}</div>
        <h1>Champions</h1>
        <p className="lead">{champions.length} champions with abilities, base stats, builds and this patch's tiers and win rates.</p>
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
        <select value={sort} onChange={(e) => set('sort', e.target.value === 'tier' ? '' : e.target.value)} aria-label="Sort by">
          {Object.entries(SORTS).map(([k, label]) => <option key={k} value={k}>Sort: {label}</option>)}
        </select>
        <select value={bracket} onChange={(e) => set('rank', e.target.value === 'Diamond+' ? '' : e.target.value)} aria-label="Rank bracket">
          {BRACKETS.map((b) => <option key={b}>{b}</option>)}
        </select>
        <span className="muted small">{list.length} shown</span>
      </div>
      <div className="wr-grid">
        {list.map(({ c, r }) => (
          <Link key={c.id} to={`/wildrift/champions/${c.id}`} className="wr-ch rv-item">
            <span className="wr-pic">
              <span className="wr-clip"><Img src={c.icon} alt="" /></span>
              <TierBadge tier={r?.tier} size="sm" />
            </span>
            <b>{c.name}</b>
            <small>{c.classes.join(' · ')}</small>
            {r?.win != null && <small><WinRate v={r.win} /> win</small>}
          </Link>
        ))}
        {list.length === 0 && <p className="muted">No champion matches.</p>}
      </div>
      <p className="muted small">
        Tiers and rates: {bracket}
        {pos ? `, ${pos}` : ', each champion’s main lane'}{metaInfo.scraped && ` · updated ${metaInfo.scraped}`}.
      </p>
    </div>
  );
}
