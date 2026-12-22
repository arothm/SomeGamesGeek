// Matchups: pick a lane and two champions, then read the verdict, the plan, an answering build, runes and the power curve.
import { useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PagedFlow, Screen } from '../../components/paged';
import { LANES, championById, type Champion, type Lane } from './data';
import { ARCHETYPE_LABEL } from './engine/kit';
import { analyze, statRows, type Matchup, type Point } from './engine/matchup';
import { BuildPath, RunePagePanel } from './parts';
import { AbIcon, Face, HextechRing, Img, ItemIcon, LaneRow, Panel, PickSheet, Tabs, Why, plainStat } from './ui';

type Tab = 'verdict' | 'plan' | 'build' | 'runes' | 'curve';
const TABS: { v: Tab; label: string }[] = [{ v: 'verdict', label: 'Verdict' }, { v: 'plan', label: 'How to play it' }, { v: 'build', label: 'Your build' }, { v: 'runes', label: 'Runes & spells' }, { v: 'curve', label: 'Power curve' }];

function Slot({ c, who, side, onClick }: { c: Champion | undefined; who: string; side: 'blue' | 'red'; onClick: () => void }) {
  return (
    <button type="button" className={`slot slot-${side} ${c ? '' : 'empty-slot'}`} onClick={onClick} aria-label={c ? `${who}: ${c.name}. Change` : `Pick ${who.toLowerCase()}`}>
      {c ? <Face c={c} size={54} /> : <span className="slot-q" aria-hidden="true">+</span>}
      <span><small>{who}</small><b>{c?.name ?? 'Choose a champion'}</b></span>
    </button>
  );
}

export function MatchupView() {
  const [sp, setSp] = useSearchParams();
  const lane = (LANES.find((l) => l.id === sp.get('lane'))?.id ?? 'Top') as Lane;
  const you = championById.get(sp.get('you') ?? ''), opp = championById.get(sp.get('opp') ?? '');
  const tab = TABS.find((t) => t.v === sp.get('tab'))?.v ?? 'verdict';
  const [pick, setPick] = useState<'you' | 'opp' | null>(null);
  const set = (patch: Record<string, string>) => setSp((p) => { const n = new URLSearchParams(p); for (const [k, v] of Object.entries(patch)) n.set(k, v); return n; }, { replace: true });
  const m = you && opp && you.id !== opp.id ? analyze(you, opp, lane) : null;
  const other = (c: Champion | undefined) => c && !c.lanes.includes(lane);
  const off = [you, opp].filter(other).map((c) => c!.name);
  return (
    <Screen className={`mu ${m ? 'mu-done' : ''}`} head={(
      <>
        {!m && <HextechRing />}
        <header className="shead"><h1 className="shead-t">Matchups</h1><LaneRow value={lane} onChange={(l) => l && set({ lane: l })} /></header>
        <div className="duel">
          <Slot c={you} who="You" side="blue" onClick={() => setPick('you')} />
          <div className="duel-mid">
            {m ? <div className={`verdict tone-${m.verdict.tone}`} role="img" aria-label={`${m.verdict.label} for ${m.you.name}`}><b>{m.verdict.label}</b><span className="favor" style={{ '--f': `${50 + m.score * 50}%` } as CSSProperties}><i /></span></div> : <b className="vs">VS</b>}
            {you && opp && <button type="button" className="swap" onClick={() => set({ you: opp.id, opp: you.id })}>Swap sides</button>}
          </div>
          <Slot c={opp} who="Opponent" side="red" onClick={() => setPick('opp')} />
        </div>
        {m ? <Tabs label="Section" items={TABS} value={tab} onChange={(v) => set({ tab: v })} />
          : <p className="mu-lead">{you && opp ? 'Pick two different champions.' : 'Pick a lane and two champions. You get the verdict, how to play it, and a build that answers your opponent, all worked out from kits, stats and ranges.'}</p>}
      </>
    )}>
      {m && <Result m={m} tab={tab} off={off} />}
      {pick && <PickSheet title={pick === 'you' ? 'Your champion' : 'Your opponent'} lane={lane} not={(pick === 'you' ? opp : you)?.id} onClose={() => setPick(null)} onPick={(c) => { set({ [pick]: c.id }); setPick(null); }} />}
    </Screen>
  );
}

const Points = ({ xs }: { xs: Point[] }) => <ul className="points">{xs.map((x) => <li key={x.text}>{x.text}</li>)}</ul>;

function Result({ m, tab, off }: { m: Matchup; tab: Tab; off: string[] }) {
  const key = `${m.you.id}:${m.opp.id}:${m.lane}`, n = m.opp.name;
  if (tab === 'verdict') return (
    <PagedFlow label="Verdict" id={`v:${key}`} col={258} gap={16} maxCols={3}>
      <Panel className={`tone-${m.verdict.tone} lead-pan`} title={m.verdict.tone === 'even' ? 'An even matchup' : `${m.verdict.label} for ${m.you.name}`}>
        <p className="lead-t">{m.headline}</p>
        <p>{ARCHETYPE_LABEL[m.me.archetype]} against {ARCHETYPE_LABEL[m.op.archetype].toLowerCase()}. {m.lane === 'Bot' || m.lane === 'Support' ? 'Bot lane is played two against two, so partners matter as well.' : ''}</p>
        <p className="fine">Worked out from kits, base stats and ranges, not from match statistics.{off.length > 0 && ` ${off.join(' and ')} ${off.length > 1 ? 'are' : 'is'} not usually played in this role.`}</p>
      </Panel>
      <Panel title="What you have" className="lpan-blue"><Points xs={m.yourEdges} /></Panel>
      <Panel title={`What ${n} has`} className="lpan-red"><Points xs={m.theirEdges} /></Panel>
      <Panel title={`Where ${n} is weak`}><ul className="weak">{m.weaknesses.map((w) => <li key={w.text}><b>{w.text}</b><p>{w.exploit}</p></li>)}</ul></Panel>
    </PagedFlow>
  );
  if (tab === 'plan') return (
    <PagedFlow label="How to play it" id={`p:${key}`} col={258} gap={16} maxCols={2}>
      <Panel title="Step by step" keep={false}><ol className="plan">{m.plan.map((p) => <li key={p.phase}><b>{p.phase}</b><p>{p.text}</p></li>)}</ol></Panel>
      <Panel title="Watch out for" className="lpan-red"><ul className="threats">{m.threats.map((t) => <li key={t.a.ability.key}><AbIcon icon={t.a.ability.icon} name={t.a.name} k={t.a.ability.key} size={42} /><div><b>{t.a.name}{t.tags.length > 0 && <small>{t.tags.join(', ')}</small>}</b><p>{t.advice}</p></div></li>)}</ul></Panel>
    </PagedFlow>
  );
  if (tab === 'build') return (
    <PagedFlow label="Your build" id={`b:${key}`} col={258} gap={16} maxCols={3}>
      <BuildPath b={m.build} lane={m.lane} title={`Against ${n}`} />
      {m.build.options.length > 0 && <Panel title="Also worth a slot"><ul className="whys">{m.build.options.map((s) => <Why key={s.value.id} p={s} icon={<ItemIcon i={s.value} size={38} />} />)}</ul></Panel>}
    </PagedFlow>
  );
  if (tab === 'runes') return (
    <PagedFlow label="Runes and spells" id={`r:${key}`} col={258} gap={16}>
      <RunePagePanel r={m.build.runes} />
      <Panel title="Summoner spells"><ul className="whys">{m.build.spells.map((s) => <Why key={s.value.id} p={s} icon={<span className="si"><Img src={s.value.icon} alt="" size={38} eager /></span>} />)}</ul></Panel>
    </PagedFlow>
  );
  return <Curve m={m} />;
}

function Curve({ m }: { m: Matchup }) {
  const [level, setLevel] = useState(6);
  const rows = statRows(m.you, m.opp, level);
  return (
    <PagedFlow label="Power curve" id={`c:${m.you.id}:${m.opp.id}`} col={258} gap={16} maxCols={3}>
      <Panel title="Who is stronger when">
        <ul className="phases">{m.phases.map((p) => (
          <li key={p.label}>
            <b>{p.label}<small>{p.levels}</small></b>
            <span className="ph blue" aria-label={`${m.you.name}: ${Math.round(p.you * 100)} of 100`}><i style={{ width: `${p.you * 100}%` }} /><em>{m.you.name}</em></span>
            <span className="ph red" aria-label={`${m.opp.name}: ${Math.round(p.opp * 100)} of 100`}><i style={{ width: `${p.opp * 100}%` }} /><em>{m.opp.name}</em></span>
            <p>{p.note}</p>
          </li>))}</ul>
      </Panel>
      <Panel title="One full trade" aside="Without items"><TradeChart m={m} level={level} /><p className="fine">Share of the other's health that one round of abilities and three attacks takes at each level, from base numbers.</p></Panel>
      <Panel title="Stats side by side" aside={`Level ${level}`}>
        <label className="lvl"><span className="sr">Level</span><input type="range" min={1} max={18} value={level} onChange={(e) => setLevel(Number(e.target.value))} style={{ '--p': `${((level - 1) / 17) * 100}%` } as CSSProperties} /></label>
        <table className="vs-t"><thead><tr><th scope="col">{m.you.name}</th><td /><th scope="col">{m.opp.name}</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.label}><td className={r.you > r.opp ? 'win' : ''}>{plainStat(r.you)}</td><th scope="row">{r.label}</th><td className={r.opp > r.you ? 'win' : ''}>{plainStat(r.opp)}</td></tr>)}</tbody></table>
        <p className="fine"><Link to={`/lol/champions/${m.you.id}`}>{m.you.name}</Link> and <Link to={`/lol/champions/${m.opp.id}`}>{m.opp.name}</Link> in full</p>
      </Panel>
    </PagedFlow>
  );
}

/** Two lines over levels 1 to 18: blue is you, red is the opponent. */
function TradeChart({ m, level }: { m: Matchup; level: number }) {
  const W = 320, H = 170, L = 34, B = 20, T = 8, top = Math.max(0.4, ...m.trade.you, ...m.trade.opp), max = Math.ceil(top * 5) / 5;
  const x = (i: number) => L + (i / 17) * (W - L - 8), y = (v: number) => T + (1 - v / max) * (H - T - B);
  const line = (vs: number[]) => vs.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  const marks = [0, max / 2, max], at = level - 1, pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <figure className="trade">
      <figcaption><span className="k-blue">{m.you.name} <b>{pct(m.trade.you[at])}</b></span><span className="k-red">{m.opp.name} <b>{pct(m.trade.opp[at])}</b></span><small>at level {level}</small></figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Trade damage by level. At level ${level}: ${m.you.name} ${pct(m.trade.you[at])}, ${m.opp.name} ${pct(m.trade.opp[at])}`}>
        {marks.map((v) => <g key={v}><line x1={L} x2={W - 8} y1={y(v)} y2={y(v)} /><text x={L - 6} y={y(v) + 4} textAnchor="end">{pct(v)}</text></g>)}
        {[1, 6, 11, 16].map((l) => <text key={l} x={x(l - 1)} y={H - 4} textAnchor="middle">{l}</text>)}
        <line className="now" x1={x(at)} x2={x(at)} y1={T} y2={H - B} />
        <path className="l-red" d={line(m.trade.opp)} /><path className="l-blue" d={line(m.trade.you)} />
        <circle className="d-red" cx={x(at)} cy={y(m.trade.opp[at])} r="4" /><circle className="d-blue" cx={x(at)} cy={y(m.trade.you[at])} r="4" />
      </svg>
    </figure>
  );
}
