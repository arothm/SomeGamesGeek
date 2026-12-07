import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { championById, itemByName, POSITIONS, ratesOf } from '../data';
import type { Position } from '../types';
import { findCounters, duelHref, type CounterPick } from '../engine/team';
import ChampionPicker from '../components/ChampionPicker';
import { ChampIcon, ItemIcon, TierBadge, WinRate } from '../components/Icons';

const laneLabel = (p: Position) => POSITIONS.find((x) => x.id === p)?.label ?? p;

function Row({ p, rank, target, lane, weak }: { p: CounterPick; rank: number; target: string; lane: Position; weak?: boolean }) {
  const r = ratesOf(p.c, lane);
  const pct = Math.round(50 + p.m.score * 50);
  const t = championById.get(target)!;
  // Free WR-META lists only: the counter's page rating the target a minor threat, or the target's page rating the counter one.
  const metaNote = p.m.meta.theyThreatenYou === 'minor' ? `rates ${t.name} only a minor threat for ${p.c.name}`
    : p.m.meta.youThreatenThem === 'minor' ? `rates ${p.c.name} only a minor threat for ${t.name}`
    : p.m.meta.theyThreatenYou === 'even' || p.m.meta.youThreatenThem === 'even' ? 'rates this an even matchup' : null;
  const reasons = weak ? p.m.theirEdges.filter((e) => !e.text.startsWith('WR-META')).slice(0, 2).map((e) => e.text) : p.reasons;
  return (
    <Link to={duelHref(p.c.id, target, lane)} className="wr-counter-row" title={`Open the full ${p.c.name} vs ${t.name} analysis`}>
      <span className="rank">{rank}</span>
      <ChampIcon c={p.c} size={52} />
      <div>
        <strong>{p.c.name}</strong>{' '}
        {r && <span className="small"><TierBadge tier={r.tier} size="sm" /> <WinRate v={r.win} /> win in {laneLabel(lane)}</span>}
        {reasons.length > 0 && <ul>{reasons.map((x) => <li key={x}>{weak ? `${t.name}: ${x}` : x}</li>)}</ul>}
      </div>
      <div className="right">
        <span className={`favor favor-${p.m.verdict.tone}`}>{p.m.verdict.label}</span>
        <div className="wr-favor-bar" title={`${pct}% / ${100 - pct}%`}><i style={{ width: `${pct}%` }} /></div>
        {metaNote && <span className="small"><span className="wr-meta-badge">WR-META</span> {metaNote}</span>}
      </div>
    </Link>
  );
}

export default function CountersPage() {
  const [params, setParams] = useSearchParams();
  const id = params.get('c') ?? '';
  const c = championById.get(id);
  const lanes = c?.positions.length ? c.positions : POSITIONS.map((p) => p.id);
  const laneParam = params.get('lane') as Position | null;
  const lane = laneParam && lanes.includes(laneParam) ? laneParam : lanes[0];
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) if (v) next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  };
  const ranked = useMemo(() => (c ? findCounters(c.id, lane) : []), [c, lane]);
  const best = ranked.slice(0, 10);
  const worst = ranked.slice(-5).reverse();
  const items = (c?.meta?.counterItems ?? []).map((n) => itemByName.get(n.replace(/[’‘]/g, "'"))).filter((i) => !!i);

  return (
    <div className="page">
      <section className="hero compact">
        <div className="eyebrow">Wild Rift · Counters</div>
        <h1>{c ? `Who counters ${c.name}?` : 'Who counters your opponent?'}</h1>
        {!c && <p className="lead">Pick a champion and see which champions in the same lane beat it, with the reasons. Open any of them for the full lane matchup, build and runes.</p>}
      </section>

      {!c ? (
        <ChampionPicker label="Champion to beat" value={id} onChange={(x) => set({ c: x, lane: '' })} accent="red" />
      ) : (
        <>
          <div className="wr-target">
            <ChampIcon c={c} size={56} />
            <div>
              <h2>{c.name}</h2>
              <span className="muted small">{c.title}</span>
            </div>
            <div className="seg" role="tablist" aria-label="Lane">
              {lanes.map((p) => <button key={p} className={p === lane ? 'active' : ''} onClick={() => set({ lane: p })}>{laneLabel(p)}</button>)}
            </div>
            <Link to={`/wildrift/champions/${c.id}`} className="btn small-btn">{c.name}'s page</Link>
            <button className="btn small-btn" onClick={() => setParams({}, { replace: true })}>Change champion</button>
          </div>

          <section className="panel wr-panel">
            <div className="panel-head">
              <h2>Best picks against {c.name} <span className="muted small">· {laneLabel(lane)}</span></h2>
            </div>
            <p className="muted small">
              Champions played in {laneLabel(lane)}, ranked by the matchup engine: both kits, WR-META's free matchup lists and this patch's
              Diamond+ win rates. The reasons are what each pick has over {c.name}. Click one for the full matchup with an adapted build and runes.
            </p>
            <div className="wr-counter-list">
              {best.map((p, k) => <Row key={p.c.id} p={p} rank={k + 1} target={c.id} lane={lane} />)}
            </div>
          </section>

          {worst.length > 0 && ranked.length > 15 && (
            <section className="panel wr-panel bad">
              <h2>Avoid these into {c.name}</h2>
              <p className="muted small">The lowest-rated picks, with what {c.name} has over them.</p>
              <div className="wr-counter-list">
                {worst.map((p, k) => <Row key={p.c.id} p={p} rank={ranked.length - k} target={c.id} lane={lane} weak />)}
              </div>
            </section>
          )}

          {items.length > 0 && (
            <section className="panel wr-panel">
              <h3>Buy against {c.name} <span className="wr-meta-badge">WR-META</span></h3>
              <div className="wr-build-row">{items.map((i) => <ItemIcon key={i!.id} i={i!} size={44} label />)}</div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
