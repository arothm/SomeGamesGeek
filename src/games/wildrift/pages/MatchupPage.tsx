import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Img from '../../../components/Img';
import { champions, championById, POSITIONS } from '../data';
import type { Champion, MetaRates, Position } from '../types';
import { analyzeMatchup, type Matchup } from '../engine/matchup';
import { ARCHETYPE_LABEL } from '../engine/kit';
import { MODES, DUEL, modeInfo, analyzeTeams, duelHref, type Mode, type TeamReport } from '../engine/team';
import ChampionPicker from '../components/ChampionPicker';
import BuildPanel from '../components/BuildPanel';
import { ChampIcon, TierBadge, WinRate } from '../components/Icons';

const laneLabel = (p: Position) => POSITIONS.find((x) => x.id === p)?.label ?? p;
const LANES = POSITIONS.map((p) => p.id);
const isLane = (x: string | null): x is Position => !!x && (LANES as string[]).includes(x);
const isMode = (x: string | null): x is Mode => !!x && (MODES.some((m) => m.id === x) || x === 'duel');

/** Picks keyed by lane, so switching modes keeps every champion that still has a slot. */
type Picks = { lanes: Partial<Record<Position, { blue?: string; red?: string }>>; me?: Position };

function readPicks(mode: Mode, p: URLSearchParams, lane: Position): Picks {
  const out: Picks = { lanes: {} };
  if (mode === 'dragon' || mode === 'team') {
    const slots = modeInfo(mode).slots;
    const blue = (p.get('blue') ?? '').split(',');
    const red = (p.get('red') ?? '').split(',');
    slots.forEach((pos, i) => { out.lanes[pos] = { blue: blue[i] || undefined, red: red[i] || undefined }; });
    out.me = slots[Math.min(Number(p.get('me') ?? 0) || 0, slots.length - 1)];
  } else {
    out.lanes[lane] = { blue: p.get('you') || undefined, red: p.get('vs') || undefined };
    out.me = lane;
  }
  return out;
}

function writePicks(mode: Mode, picks: Picks, lane?: Position): URLSearchParams {
  const next = new URLSearchParams({ mode });
  if (mode === 'dragon' || mode === 'team') {
    const slots = modeInfo(mode).slots;
    const blue = slots.map((s) => picks.lanes[s]?.blue ?? '');
    const red = slots.map((s) => picks.lanes[s]?.red ?? '');
    if (blue.some(Boolean)) next.set('blue', blue.join(','));
    if (red.some(Boolean)) next.set('red', red.join(','));
    const me = picks.me ? slots.indexOf(picks.me) : -1;
    if (me > 0) next.set('me', String(me));
  } else {
    const l = mode === 'baron' ? 'Baron lane' : mode === 'mid' ? 'Mid' : lane ?? 'Jungle';
    const x = picks.lanes[l];
    if (x?.blue) next.set('you', x.blue);
    if (x?.red) next.set('vs', x.red);
    if (mode === 'duel') next.set('lane', l);
  }
  return next;
}

/**
 * Older links (`?you=…&vs=…&lane=…`, from champion pages) have no mode: pick the one that fits the lane.
 * Baron and Mid open their 1v1 tab; Dragon lane and Support open the 2v2; a Jungle pair opens as a lane 1v1.
 */
function legacyMode(p: URLSearchParams): URLSearchParams | null {
  const you = championById.get(p.get('you') ?? '');
  const vs = championById.get(p.get('vs') ?? '');
  if (!you && !vs) return null;
  const laneParam = p.get('lane');
  const lane: Position = isLane(laneParam) ? laneParam
    : (you && vs && you.positions.find((x) => vs.positions.includes(x))) || (you ?? vs)!.positions[0] || 'Baron lane';
  const picks: Picks = { lanes: { [lane]: { blue: you?.id, red: vs?.id } }, me: lane };
  if (lane === 'Baron lane') return writePicks('baron', picks);
  if (lane === 'Mid') return writePicks('mid', picks);
  if (you && vs && lane === 'Jungle') return writePicks('duel', picks, lane);
  return writePicks(lane === 'Dragon lane' || lane === 'Support' ? 'dragon' : 'team', picks);
}

export default function MatchupPage() {
  const [params, setParams] = useSearchParams();
  const rawMode = params.get('mode');
  const legacy = useMemo(() => (isMode(rawMode) ? null : legacyMode(params)), [rawMode, params]);
  useEffect(() => { if (legacy) setParams(legacy, { replace: true }); }, [legacy, setParams]);

  const mode: Mode = isMode(rawMode) ? rawMode : 'baron';
  const laneParam = params.get('lane');
  const lane: Position = mode === 'baron' ? 'Baron lane' : mode === 'mid' ? 'Mid' : isLane(laneParam) ? laneParam : 'Jungle';
  const switchMode = (m: Mode) => setParams(writePicks(m, readPicks(mode, params, lane)), { replace: true });

  return (
    <div className="page">
      <section className="hero compact">
        <div className="eyebrow">Wild Rift · Matchups</div>
        <h1>{mode === 'team' ? 'Draft both teams' : mode === 'dragon' ? 'Bottom lane: 2v2' : 'Who are you facing?'}</h1>
        <p className="lead">Pick a mode and the champions in it. You get the matchup, a build and runes adapted to your opponents, and a short reason for every pick.</p>
      </section>

      <div className="wr-modes" role="tablist" aria-label="Mode">
        {MODES.map((m) => (
          <button key={m.id} role="tab" aria-selected={m.id === mode} className={`wr-mode ${m.id === mode ? 'active' : ''}`} onClick={() => switchMode(m.id)}>
            <strong>{m.label}</strong>
            <small>{m.blurb}</small>
          </button>
        ))}
      </div>
      {mode === 'duel' && <p className="muted small">{DUEL.label}: {laneLabel(lane)}. Baron and Mid have their own tabs; Dragon lane is played as a 2v2.</p>}

      {mode === 'dragon' || mode === 'team'
        ? <TeamView key={mode} mode={mode} params={params} setParams={setParams} />
        : <DuelView lane={lane} params={params} setParams={setParams} />}
    </div>
  );
}

type SetParams = ReturnType<typeof useSearchParams>[1];

function ChampSelect({ value, onChange, label }: { value: string; onChange: (id: string) => void; label: string }) {
  const c = championById.get(value);
  return (
    <label className="wr-select">
      <span className="muted small">{label}</span>
      <span className="wr-select-row">
        {c && <ChampIcon c={c} size={40} />}
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          {champions.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </span>
    </label>
  );
}

function DuelView({ lane, params, setParams }: { lane: Position; params: URLSearchParams; setParams: SetParams }) {
  const you = params.get('you') ?? '';
  const vs = params.get('vs') ?? '';
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) if (v) next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  };
  const m = useMemo(() => (you && vs ? analyzeMatchup(you, vs, lane) : null), [you, vs, lane]);
  return (
    <>
      {m ? (
        <div className="wr-compact-picker">
          <ChampSelect label="You" value={you} onChange={(id) => set({ you: id })} />
          <button className="wr-swap" onClick={() => set({ you: vs, vs: you })} title="Swap sides">⇄</button>
          <ChampSelect label="Opponent" value={vs} onChange={(id) => set({ vs: id })} />
          <Link to={`/wildrift/counters?c=${vs}&lane=${encodeURIComponent(lane)}`} className="btn small-btn">Who counters {m.opp.name}?</Link>
          <button className="btn small-btn" onClick={() => set({ you: '', vs: '' })}>New matchup</button>
        </div>
      ) : (
        <div className="wr-picker-pair">
          <ChampionPicker key={`you-${lane}`} label="You play" value={you} onChange={(id) => set({ you: id })} accent="blue" initialPos={lane} exclude={[vs]} />
          <div className="wr-vs">VS</div>
          <ChampionPicker key={`vs-${lane}`} label="Opponent" value={vs} onChange={(id) => set({ vs: id })} accent="red" initialPos={lane} exclude={[you]} />
        </div>
      )}
      {m && <Result m={m} />}
    </>
  );
}

type Side = 'blue' | 'red';
interface SlotRef { side: Side; i: number }

function TeamView({ mode, params, setParams }: { mode: Mode; params: URLSearchParams; setParams: SetParams }) {
  const slots = modeInfo(mode).slots;
  const ids = (k: Side) => { const a = (params.get(k) ?? '').split(','); return slots.map((_, i) => a[i] ?? ''); };
  const blue = ids('blue');
  const red = ids('red');
  const me = Math.min(Number(params.get('me') ?? 0) || 0, slots.length - 1);
  const write = (b: string[], r: string[], m: number) => {
    const next = new URLSearchParams({ mode });
    if (b.some(Boolean)) next.set('blue', b.join(','));
    if (r.some(Boolean)) next.set('red', r.join(','));
    if (m > 0) next.set('me', String(m));
    setParams(next, { replace: true });
  };
  // The slot being picked: your own first, then your team, then theirs.
  const order: SlotRef[] = [{ side: 'blue', i: me }, ...slots.map((_, i) => ({ side: 'blue' as Side, i })).filter((s) => s.i !== me), ...slots.map((_, i) => ({ side: 'red' as Side, i }))];
  const firstEmpty = (b: string[], r: string[]) => order.find((s) => !(s.side === 'blue' ? b : r)[s.i]) ?? null;
  const [active, setActive] = useState<SlotRef | null>(() => firstEmpty(blue, red));
  const taken = [...blue, ...red].filter(Boolean);

  const pickInto = (ref: SlotRef, id: string) => {
    const b = [...blue];
    const r = [...red];
    (ref.side === 'blue' ? b : r)[ref.i] = id;
    write(b, r, me);
    setActive(firstEmpty(b, r));
  };
  const clear = (ref: SlotRef) => {
    const b = [...blue];
    const r = [...red];
    (ref.side === 'blue' ? b : r)[ref.i] = '';
    write(b, r, me);
    setActive(ref);
  };

  const report = useMemo(() => analyzeTeams(blue, red, slots, me), [blue.join(), red.join(), me, slots]); // eslint-disable-line react-hooks/exhaustive-deps

  const team = (side: Side) => (
    <div className={`wr-team ${side}`}>
      <h3>{side === 'blue' ? (slots.length === 2 ? 'Your duo' : 'Your team') : slots.length === 2 ? 'Their duo' : 'Enemy team'}</h3>
      <div className="wr-slots">
        {slots.map((pos, i) => {
          const c = championById.get((side === 'blue' ? blue : red)[i]);
          const isActive = active?.side === side && active.i === i;
          return (
            <div key={pos} role="button" tabIndex={0} className={`wr-slot ${isActive ? 'active' : ''}`} onClick={() => setActive({ side, i })}
              onKeyDown={(e) => { if (e.key === 'Enter') setActive({ side, i }); }}>
              <span className="wr-slot-pos">{POSITIONS.find((p) => p.id === pos)?.short}</span>
              {c ? <ChampIcon c={c} size={48} /> : <span className="wr-slot-empty">+</span>}
              <span className="wr-slot-name">{c?.name ?? 'Pick'}</span>
              {c && <button className="wr-slot-x link-btn" title={`Remove ${c.name}`} onClick={(e) => { e.stopPropagation(); clear({ side, i }); }}>×</button>}
              {side === 'blue' && (
                <button className={`wr-me ${i === me ? 'on' : ''}`} onClick={(e) => { e.stopPropagation(); write(blue, red, i); }} title="The champion you play">
                  {i === me ? 'You' : 'Me?'}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      <div className="wr-teams">
        {team('blue')}
        {team('red')}
      </div>
      {active && (
        <ChampionPicker
          key={`${active.side}-${active.i}`}
          label={`${active.side === 'blue' ? (active.i === me ? 'You' : 'Ally') : 'Enemy'} · ${laneLabel(slots[active.i])}`}
          value={(active.side === 'blue' ? blue : red)[active.i]}
          onChange={(id) => pickInto(active, id)}
          accent={active.side}
          initialPos={slots[active.i]}
          exclude={taken}
        />
      )}
      {report ? <TeamResult report={report} mode={mode} /> : (
        <p className="muted">Pick your champion (marked <strong>You</strong>) and at least one enemy to get the analysis. Empty slots are fine.</p>
      )}
    </>
  );
}

function Verdict({ m }: { m: Matchup }) {
  const pct = Math.round(50 + m.score * 50);
  return (
    <>
      <span className={`favor favor-${m.verdict.tone}`}>{m.verdict.label}</span>
      <div className="wr-favor-bar" title={`${pct}% / ${100 - pct}%`}><i style={{ width: `${pct}%` }} /></div>
    </>
  );
}

function TeamResult({ report, mode }: { report: TeamReport; mode: Mode }) {
  const [tab, setTab] = useState(0);
  const ally = report.allies[Math.min(tab, report.allies.length - 1)];
  const overall = report.laneScore;
  const tone = overall == null ? 'even' : overall > 0.04 ? 'up' : overall < -0.04 ? 'down' : 'even';
  const teamfight = ally.duel?.plan.find((p) => p.phase === 'Teamfights');
  return (
    <div className="result">
      <section className="panel wr-panel">
        <div className="panel-head">
          <h2>{mode === 'dragon' ? 'Bottom lane' : 'Lane by lane'}</h2>
          {overall != null && <span className={`favor favor-${tone} small`}>{tone === 'up' ? 'Your lanes are ahead' : tone === 'down' ? 'Their lanes are ahead' : 'Lanes are even'} on average</span>}
        </div>
        <div className="wr-lane-duels">
          {report.lanes.map((l) => (
            <div key={l.pos} className="wr-lane-duel">
              <span className="wr-slot-pos">{laneLabel(l.pos)}</span>
              <span className="side">{l.blue ? <><ChampIcon c={l.blue} size={40} /> <strong>{l.blue.name}</strong></> : <span className="muted small">—</span>}</span>
              <div className="wr-lane-duel-mid">
                {l.m ? (
                  <>
                    <Verdict m={l.m} />
                    <span className="small">{l.m.headline}</span>
                    <Link to={duelHref(l.blue!.id, l.red!.id, l.pos)} className="small">Full lane analysis →</Link>
                  </>
                ) : <span className="muted small">{l.blue || l.red ? 'Pick both sides to compare this lane.' : 'Not picked.'}</span>}
              </div>
              <span className="side red">{l.red ? <><strong>{l.red.name}</strong> <ChampIcon c={l.red} size={40} /></> : <span className="muted small">—</span>}</span>
            </div>
          ))}
        </div>
        {report.synergies.map((s) => (
          <p key={s.side} className="small">
            <span className="wr-meta-badge">WR-META</span>{' '}
            {s.level === 'ok' ? `rates ${s.a.name} + ${s.b.name} as a good duo` : `rates ${s.a.name} + ${s.b.name} as a weak duo`}
            {s.side === 'blue' ? '.' : ' (their side).'}
          </p>
        ))}
      </section>

      {report.comp.length > 0 && (
        <section className="panel wr-panel wr-strategy">
          <h2>{mode === 'dragon' ? 'Duo comparison' : 'Team comparison'}</h2>
          <table className="wr-comp">
            <thead><tr><th /><th>{mode === 'dragon' ? 'Your duo' : 'Your team'}</th><th>{mode === 'dragon' ? 'Their duo' : 'Enemy team'}</th></tr></thead>
            <tbody>
              {report.comp.map((r) => [
                <tr key={r.label}>
                  <th>{r.label}</th>
                  <td className={`blue ${r.tone === 'up' ? 'up' : ''}`}>{r.blue}</td>
                  <td className={`red ${r.tone === 'down' ? 'up' : ''}`}>{r.red}</td>
                </tr>,
                r.note && <tr key={`${r.label}-n`} className="note"><td /><td colSpan={2}>{r.note}</td></tr>,
              ])}
            </tbody>
          </table>
          <p className="muted small">From each champion's kit and in-game ratings; power curves are estimates by champion type.</p>
        </section>
      )}

      <div className="tabs" role="tablist" aria-label="Builds">
        {report.allies.map((a, k) => (
          <button key={a.c.id} role="tab" aria-selected={k === tab} className={k === tab ? 'active' : ''} onClick={() => setTab(k)}>
            {a.me ? 'Your build' : a.c.name} <span className="muted small">· {laneLabel(a.pos)}</span>
          </button>
        ))}
      </div>
      <BuildPanel
        key={ally.c.id}
        b={ally.build}
        title={ally.me ? `Your build — ${ally.c.name}` : `${ally.c.name}'s build`}
        note={
          <p className="small">
            {ally.lead && <>Lane-phase picks answer <strong>{ally.lead.name}</strong>{ally.duel ? ` (your lane: ${ally.duel.verdict.label.toLowerCase()})` : ''}; </>}
            boots, defensive items and anti-heal answer the whole enemy {mode === 'dragon' ? 'duo' : 'team'}.
            {teamfight && <><br /><span className="plan-phase">Teamfights</span> {teamfight.text}</>}
          </p>
        }
      />
    </div>
  );
}

function Side({ c, side, r }: { c: Champion; side: 'blue' | 'red'; r?: MetaRates }) {
  return (
    <Link to={`/wildrift/champions/${c.id}`} className={`wr-banner-side ${side}`}>
      <Img src={c.splash} alt={c.name} className="wr-banner-art" />
      <span className="wr-banner-name">
        <strong>{c.name}</strong>
        <small>{c.title}</small>
        {r && <small className="wr-banner-meta"><TierBadge tier={r.tier} size="sm" /> <WinRate v={r.win} /> win</small>}
      </span>
    </Link>
  );
}

const THREAT_TXT = { minor: 'a minor threat', even: 'an even matchup', major: 'a major threat', extreme: 'an extreme threat' } as const;

function Result({ m }: { m: Matchup }) {
  const [lvl, setLvl] = useState(0);
  const b = m.build;
  const pct = Math.round(50 + m.score * 50);
  return (
    <div className="result">
      <section className="wr-banner">
        <Side c={m.you} side="blue" r={m.meta.yourRates} />
        <div className="wr-banner-mid">
          <span className={`favor favor-${m.verdict.tone}`}>{m.verdict.label}</span>
          <div className="wr-favor-bar" title={`${pct}% / ${100 - pct}%`}><i style={{ width: `${pct}%` }} /></div>
          <p className="small">{m.headline}</p>
          <span className="muted small">{ARCHETYPE_LABEL[m.me.archetype]} vs {ARCHETYPE_LABEL[m.op.archetype]}{m.lane ? ` · ${m.lane}` : ''}</span>
          {(m.meta.theyThreatenYou || m.meta.youThreatenThem) && (
            <span className="small wr-banner-wrmeta">
              <span className="wr-meta-badge">WR-META</span>{' '}
              {m.meta.theyThreatenYou && <>{m.opp.name} is {THREAT_TXT[m.meta.theyThreatenYou]} for {m.you.name}. </>}
              {m.meta.youThreatenThem && <>{m.you.name} is {THREAT_TXT[m.meta.youThreatenThem]} for {m.opp.name}.</>}
            </span>
          )}
        </div>
        <Side c={m.opp} side="red" r={m.meta.oppRates} />
      </section>

      {m.warnings.map((w) => <p key={w} className="watch small">{w}</p>)}

      <section className="panel wr-panel wr-strategy">
        <h2>Game plan</h2>
        <ol className="plan">
          {m.plan.map((p) => <li key={p.phase}><span className="plan-phase">{p.phase}</span><span>{p.text}</span></li>)}
        </ol>
        <div className="wr-phases">
          {m.phases.map((p) => (
            <div key={p.label} className="wr-phase">
              <div className="wr-phase-head"><strong>{p.label}</strong><span className="muted small">{p.levels}</span></div>
              <div className="wr-duel-bar">
                <i className="blue" style={{ width: `${(p.you / (p.you + p.opp)) * 100}%` }} />
                <i className="red" />
              </div>
              <span className="small">{p.note}</span>
            </div>
          ))}
        </div>
      </section>

      <BuildPanel b={b} />

      <section className="grid-3">
        <div className="panel wr-panel good">
          <h3>Your advantages</h3>
          {m.yourEdges.length ? <ul>{m.yourEdges.map((p) => <li key={p.text}>{p.text}</li>)}</ul> : <p className="muted">No clear edge on paper — outplay them.</p>}
        </div>
        <div className="panel wr-panel bad">
          <h3>{m.opp.name}'s advantages</h3>
          {m.theirEdges.length ? <ul>{m.theirEdges.map((p) => <li key={p.text}>{p.text}</li>)}</ul> : <p className="muted">Nothing stands out.</p>}
        </div>
        <div className="panel wr-panel warn">
          <h3>{m.opp.name}'s weaknesses</h3>
          <ul>{m.weaknesses.map((w) => <li key={w.text}><b>{w.text}</b> {w.exploit}</li>)}</ul>
        </div>
      </section>

      {m.threats.length > 0 && (
        <section className="panel wr-panel">
          <h2>Respect these abilities</h2>
          <div className="wr-threats">
            {m.threats.map((t) => (
              <div key={t.a.ability.name} className="wr-threat">
                <div className="wr-ability-icon">
                  <Img src={t.a.ability.icon} alt={t.a.ability.name} size={48} />
                  <span className="wr-key">{t.a.ability.key}</span>
                </div>
                <div>
                  <strong>{t.a.ability.name}</strong>
                  <span className="meta-row small">
                    {t.tags.map((x) => <span key={x} className="tag down">{x}</span>)}
                    {t.a.cooldown && <span>⏱ {t.a.ability.cooldown}s</span>}
                    {t.a.range && <span>↔ {t.a.range}</span>}
                  </span>
                  <p className="small">{t.advice}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="panel wr-panel">
        <div className="panel-head">
          <h2>Stats</h2>
          <div className="seg">
            {m.stats.map((s, k) => <button key={s.level} className={lvl === k ? 'active' : ''} onClick={() => setLvl(k)}>Level {s.level}</button>)}
          </div>
        </div>
        <table className="wr-compare">
          <thead><tr><th>{m.you.name}</th><th /><th>{m.opp.name}</th></tr></thead>
          <tbody>
            {m.stats[lvl].rows.map((r) => {
              const both = r.you != null && r.opp != null;
              const max = Math.max(r.you ?? 0, r.opp ?? 0) || 1;
              const cell = (v: number | null, side: 'blue' | 'red', win: boolean) => (
                <td className={both && win ? 'win' : ''}>
                  {side === 'red' && (v == null ? '—' : Math.round(v))}
                  {v != null && <span className={`wr-bar ${side}`} style={{ width: `${(v / max) * 70}%` }} />}
                  {side === 'blue' && (v == null ? '—' : Math.round(v))}
                </td>
              );
              return (
                <tr key={r.label}>
                  {cell(r.you, 'blue', (r.you ?? 0) > (r.opp ?? 0))}
                  <th>{r.label}{r.estimated && <sup title="From League of Legends PC data: no Wild Rift value is listed yet"> est.</sup>}</th>
                  {cell(r.opp, 'red', (r.opp ?? 0) > (r.you ?? 0))}
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="muted small">Base stats from WR-META (current patch) where it lists them, else the wiki. — = not listed yet; est. = attack range/move speed from League of Legends PC data.</p>
      </section>
    </div>
  );
}
