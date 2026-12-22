/* The Matchup Advisor, 1v1: pick two civs, then read the plan, the army per age, both sides' edges and the unit matrix. */
import { Fragment, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Choice, PagedFlow, PagedGrid, Screen } from '../../components/paged';
import { civById, civs, type Civ, type Tech } from './data';
import type { Fighter } from './engine/combat';
import { analyzeMatchup, matrixOf, OPENINGS, PHASE_NAMES, PHASES, pct, plural, type MatchupResult, type Phase, type PhasePlan } from './engine/matchup';
import { AgeGem, Emblem, focusOf, Img, Portrait, Search, Seg, Sheet, UnitMini, unitTo, vt } from './ui';

const sorted = [...civs].sort((a, b) => a.name.localeCompare(b.name));
type Side = 'you' | 'vs';

export function MatchupView() {
  const [params, setParams] = useSearchParams();
  const you = civById.get(params.get('you') ?? ''), vs = civById.get(params.get('vs') ?? '');
  const [sheet, setSheet] = useState<Side | null>(null);
  const write = (a?: string, b?: string) => { const p = new URLSearchParams(); if (a) p.set('you', a); if (b) p.set('vs', b); setParams(p, { replace: true }); };
  const r = useMemo(() => (you && vs ? analyzeMatchup(you.id, vs.id) : null), [you, vs]);
  const put = (side: Side, id: string) => { if (side === 'you') write(id, vs?.id); else write(you?.id, id); setSheet(null); };
  // Until both are chosen the civs lie on the table: the first pick is yours, the second the opponent's.
  const [want, setWant] = useState<Side | null>(null);
  const turn: Side = want ?? (you ? 'vs' : 'you');
  const [q, setQ] = useState('');
  return (
    <Screen className={`a2mu ${r ? 'a2mu-done' : ''}`} head={(
      <>
        <header className="shead"><h1 className="shead-t">Matchup Advisor</h1>{!r && <p>Pick two civs for a plan, an army for every age and both sides' strengths and weaknesses.</p>}</header>
        <section className="versus">
          <Slot civ={you} who="You" onClick={() => (r ? setSheet('you') : setWant('you'))} now={!r && turn === 'you'} />
          <button type="button" className="swapb" onClick={() => vt(() => write(vs?.id, you?.id))} disabled={!you && !vs} aria-label="Swap sides" title="Swap sides">⇄</button>
          <Slot civ={vs} who="Opponent" onClick={() => (r ? setSheet('vs') : setWant('vs'))} now={!r && turn === 'vs'} right />
        </section>
        {!r && <Search what="civs" value={q} onChange={setQ} />}
      </>
    )}>
      {r ? <Result r={r} key={`${you!.id}-${vs!.id}`} /> : <CivGrid id="table" q={q} value={(turn === 'you' ? you : vs)?.id} onPick={(id) => { put(turn, id); setWant(null); setQ(''); }} />}
      {sheet && <CivSheet title={sheet === 'you' ? 'Your civilization' : 'Your opponent'} value={(sheet === 'you' ? you : vs)?.id} onPick={(id) => put(sheet, id)} onClose={() => setSheet(null)} />}
    </Screen>
  );
}

function Slot({ civ, who, onClick, now, right }: { civ?: Civ; who: string; onClick: () => void; now?: boolean; right?: boolean }) {
  return (
    <button type="button" className={`civslot ${now ? 'now' : ''} ${right ? 'right' : ''}`} aria-pressed={now} onClick={onClick}>
      {civ ? <Emblem civ={civ} /> : <span className="emb emb-m emb-none" aria-hidden="true">+</span>}
      <span><small>{who}</small><b>{civ?.name ?? 'Choose a civ'}</b><em>{civ ? focusOf(civ) : now ? 'Pick one' : 'Not chosen yet'}</em></span>
    </button>
  );
}

function CivSheet({ title, value, onPick, onClose }: { title: string; value?: string; onPick: (id: string) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  return (
    <Sheet title={title} onClose={onClose} className="a2dlg-l">
      <Search what="civs" value={q} onChange={setQ} />
      <CivGrid id="sheet" q={q} value={value} onPick={onPick} />
    </Sheet>
  );
}
function CivGrid({ id, q, value, onPick }: { id: string; q: string; value?: string; onPick: (id: string) => void }) {
  const list = sorted.filter((c) => c.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <PagedGrid label="Civilizations" id={`${id}:${q}`} min={[108, 150]} row={[42, 50]} gap={8} items={list} empty={<p className="empty">No civilization matches.</p>}
      render={(c) => <button key={c.id} type="button" className={`card pickciv ${c.id === value ? 'on' : ''}`} onClick={() => onPick(c.id)}><Emblem civ={c} size="s" /><span>{c.name}</span></button>} />
  );
}

const TABS = [{ v: 'plan', label: 'Game plan' }, { v: 'army', label: 'Army by age' }, { v: 'edges', label: 'Strengths & weaknesses' }, { v: 'matrix', label: 'Unit matrix' }];

function Result({ r }: { r: MatchupResult }) {
  const [tab, setTab] = useState('plan');
  const go = (v: string) => vt(() => setTab(v));
  return (
    <>
      <div className="stools stools-in"><Choice label="Section" value={tab} onChange={go} items={TABS}><Seg label="Sections" className="seg-tabs" value={tab} onChange={go} items={TABS} /></Choice></div>
      <Fragment key={tab}>
        {tab === 'plan' && <Plan r={r} />}
        {tab === 'army' && <Army r={r} />}
        {tab === 'edges' && <Edges r={r} />}
        {tab === 'matrix' && <Matrix r={r} />}
      </Fragment>
    </>
  );
}

const Points = ({ items, none }: { items: string[]; none: string }) => (items.length ? <ul className="dl">{items.map((s) => <li key={s}>{s}</li>)}</ul> : <p>{none}</p>);
export const Techs = ({ list }: { list: Tech[] }) => (
  <div className="tnodes">{list.map((t) => <span key={t.id} className={`tnode ${t.kind === 'unique' ? 'n-own' : 'n-tech'}`} title={t.effect}><Img src={t.icon} alt="" eager /><span>{t.name}</span></span>)}</div>
);

function Plan({ r }: { r: MatchupResult }) {
  const share = Math.round(50 + r.favor * 40), o = OPENINGS[r.opening];
  return (
    <PagedFlow label="Game plan" id="plan" col={260} maxCols={3}>
      <article className="leaf judge">
        <div className="scales">
          <Link to={`/aoe2de/civs/${r.you.id}`}><Emblem civ={r.you} size="l" /></Link>
          <div><b className={r.favor > 0.07 ? 'up' : r.favor < -0.07 ? 'down' : ''}>{r.favorLabel}</b><small>{share} to {100 - share}, estimated from the armies</small></div>
          <Link to={`/aoe2de/civs/${r.opp.id}`}><Emblem civ={r.opp} size="l" /></Link>
        </div>
        <div className="beam" style={{ '--w': `${share}%` } as CSSProperties} aria-hidden="true"><i /></div>
        <div className="agebeams">{PHASES.map((a) => { const e = r.phases[a].edge; return <span key={a} className={e > 0.04 ? 'up' : e < -0.04 ? 'down' : ''}><AgeGem age={a} />{e > 0.04 ? 'You' : e < -0.04 ? 'Them' : 'Even'}</span>; })}</div>
      </article>
      <article className="leaf"><h2>{o.name}</h2><p>{o.summary}</p><h3>Why</h3><p>{r.openingWhy}</p></article>
      {r.plan.map((s, i) => <article key={s.phase} className="leaf step"><h2><AgeGem age={(i + 1) as 1 | Phase} />{s.phase}</h2><p>{s.text}</p></article>)}
      <article className="leaf"><h2>What to expect</h2><p>{r.watch}</p><p className="fine">These numbers compare units, upgrades and prices. Economy bonuses, Monks, maps and your own control are not in them.</p></article>
    </PagedFlow>
  );
}

const AgeSeg = ({ age, set }: { age: Phase; set: (a: Phase) => void }) => (
  <Seg label="Age" value={age} onChange={set} items={PHASES.map((a) => ({ v: a, label: <><AgeGem age={a} /><span className="lab">{PHASE_NAMES[a].replace(' Age', '')}</span></> }))} />
);

function Army({ r }: { r: MatchupResult }) {
  const [age, setAge] = useState<Phase>(2);
  const e = r.phases[age].edge;
  return (
    <>
      <div className="tabnote mxhead"><AgeSeg age={age} set={(a) => vt(() => setAge(a))} /><span className="mxnote">{e > 0.04 ? `Your army trades about ${pct(e)} better here.` : e < -0.04 ? `Their army trades about ${pct(e)} better here.` : 'Close to even in this age.'}</span></div>
      <PagedFlow label="Army by age" id={`army:${age}`} key={age} col={260} maxCols={r.phases[age].army.length + r.phases[age].also.length > 3 || age === 4 ? 3 : 2}><PhaseLeaf a={age} p={r.phases[age]} r={r} /></PagedFlow>
    </>
  );
}
function PhaseLeaf({ a, p, r }: { a: Phase; p: PhasePlan; r: MatchupResult }) {
  return (
    <>
      <article className="leaf phase"><h2><AgeGem age={a} />{PHASE_NAMES[a]}</h2>
        <div className="mix" aria-hidden="true">{p.army.map((x, i) => <i key={x.f.key} className={`m${i}`} style={{ width: `${x.share}%` }} />)}</div>
        {p.army.map((x, i) => (
          <div key={x.f.key} className="armypick"><UnitMini u={x.f.u} civ={r.you.id} sub={x.role} right={<b className={`share m${i}`}>{x.share}%</b>} /><p>{x.reason}</p></div>
        ))}
      </article>
      {p.upgrades.length > 0 && <article className="leaf"><h3>Research for this army</h3><Techs list={p.upgrades} /></article>}
      {p.also.length > 0 && <article className="leaf"><h3>Also good against them</h3>{p.also.map((f) => <UnitMini key={f.key} u={f.u} civ={r.you.id} />)}</article>}
      <article className="leaf"><h3>They likely build</h3>{p.expected.map((f) => <UnitMini key={f.key} u={f.u} civ={r.opp.id} />)}</article>
      {p.threats.length > 0 && (
        <article className="leaf bad"><h3>Their answers to your army</h3>{p.threats.map((t) => <UnitMini key={t.f.key} u={t.f.u} civ={r.opp.id} sub={`Beats your ${plural(t.vs.u)}: ${t.reason}`} />)}</article>
      )}
      {a === 4 && r.noGold.length > 0 && <article className="leaf"><h3>When gold runs out</h3>{r.noGold.map((f) => <UnitMini key={f.key} u={f.u} civ={r.you.id} />)}</article>}
      {a > 2 && r.breakers.some((b) => b.age === a) && <article className="leaf"><h3>For their buildings</h3>{r.breakers.filter((b) => b.age === a).map((b) => <UnitMini key={b.u.id} u={b.u} civ={r.you.id} />)}</article>}
    </>
  );
}

function Edges({ r }: { r: MatchupResult }) {
  return (
    <PagedFlow label="Strengths and weaknesses" id="edges" col={260} maxCols={3}>
      <article className="leaf good"><h2>Your strengths</h2><Points items={r.yourAdvantages} none="No clear edge in the numbers." /></article>
      <article className="leaf good"><h2>Their weak spots</h2><Points items={r.oppWeaknesses} none="No hole in their tech tree that matters here." /></article>
      <article className="leaf bad"><h2>Their strengths</h2><Points items={r.oppAdvantages} none="No clear edge in the numbers." /></article>
      <article className="leaf bad"><h2>Your weak spots</h2><Points items={r.yourWeaknesses} none="No hole in your tech tree that matters here." /></article>
      {[r.you, r.opp].map((c, i) => <article key={c.id} className="leaf"><h2><Emblem civ={c} size="s" />{i ? 'Their' : 'Your'} civ bonuses</h2><ul className="dl">{c.bonuses.map((b) => <li key={b}>{b}</li>)}</ul><p className="fine">Team bonus: {c.teamBonus}</p></article>)}
    </PagedFlow>
  );
}

const heat = (v: number) => { const t = Math.max(-1, Math.min(1, Math.log(v) / Math.log(2.8))); return t >= 0 ? `rgba(62, 122, 52, ${0.1 + t * 0.72})` : `rgba(168, 48, 34, ${0.1 - t * 0.72})`; };

/** Unit against unit. It shows as many rows and columns as fit; the rest are on the next pages. */
function Matrix({ r }: { r: MatchupResult }) {
  const [age, setAge] = useState<Phase>(3);
  const [all, setAll] = useState(() => innerWidth >= 1000 && innerHeight >= 700); // a big screen has room for every unit
  const [at, setAt] = useState({ r: 0, c: 0 });
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const m = useMemo(() => matrixOf(r, age, all), [r, age, all]);
  const small = size.w < 700;
  const tight = size.h > 0 && size.h < 230; // a phone on its side: shorter rows, icons only on top
  const nc = Math.max(1, Math.floor((size.w - (small ? 106 : 210)) / (small ? 48 : 84))), nr = Math.max(1, Math.floor((size.h - (tight ? 42 : small ? 60 : 78)) / (tight ? 38 : 44)));
  const cp = Math.max(1, Math.ceil(m.theirs.length / nc)), rp = Math.max(1, Math.ceil(m.mine.length / nr));
  const c = Math.min(at.c, cp - 1), rr = Math.min(at.r, rp - 1);
  const cols = m.theirs.slice(c * nc, (c + 1) * nc), rows = m.mine.slice(rr * nr, (rr + 1) * nr);
  const rec = (f: Fighter) => (all && m.picked.has(f.key) ? 'rec' : '');
  const step = (what: string, i: number, n: number, set: (i: number) => void): ReactNode => n > 1 && (
    <span className="mxstep">
      <button type="button" className="pgbtn" disabled={!i} onClick={() => set(i - 1)} aria-label={`Previous: ${what}`}>‹</button><span>{what} {i + 1}/{n}</span>
      <button type="button" className="pgbtn" disabled={i >= n - 1} onClick={() => set(i + 1)} aria-label={`Next: ${what}`}>›</button>
    </span>
  );
  return (
    <>
      <div className="tabnote mxhead">
        <AgeSeg age={age} set={(v) => { setAt({ r: 0, c: 0 }); setAge(v); }} />
        <label className="switch"><input type="checkbox" checked={all} onChange={(e) => { setAt({ r: 0, c: 0 }); setAll(e.target.checked); }} /><i aria-hidden="true" /><span>All units</span></label>
        <span className="mxnote">Your units (rows) against theirs for the same resources. Above 1, yours win.</span>
      </div>
      <div className="pgbox" ref={box}>
        {size.w > 0 && (
          <table className={`matrix ${tight ? 'mxtight' : ''}`}>
            <thead><tr><th />{cols.map((t) => <th key={t.key} className={rec(t)} title={t.u.name}><Link to={unitTo(t.u, r.opp.id)}><Portrait u={t.u} size="s" /><small>{t.u.name.replace(/^Elite /, '')}</small></Link></th>)}</tr></thead>
            <tbody>
              {rows.map((u, i) => (
                <tr key={u.key}>
                  <th className={`rowh ${rec(u)}`}><Link to={unitTo(u.u, r.you.id)}><Portrait u={u.u} size="s" /><span>{u.u.name}</span></Link></th>
                  {cols.map((t, j) => { const v = m.values[rr * nr + i][c * nc + j]; return <td key={t.key} style={{ '--h': heat(v) } as CSSProperties}>{v.toFixed(1)}</td>; })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="pgbar">{step('Yours', rr, rp, (i) => setAt({ r: i, c }))}{step('Theirs', c, cp, (i) => setAt({ r: rr, c: i }))}</div>
    </>
  );
}
