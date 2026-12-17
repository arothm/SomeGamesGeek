/* The Wild Rift Matchup Advisor: Baron and Mid 1v1s, the Dragon lane 2v2 and full 5v5 drafts.
   It keeps the URL format of the earlier advisor page, so shared links still open the same picks. */
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { championById, POSITIONS } from './data';
import type { Champion, MetaRates, Position } from './types';
import { analyzeMatchup, type Matchup } from './engine/matchup';
import { ARCHETYPE_LABEL } from './engine/kit';
import type { BuildPlan, Pick } from './engine/build';
import type { Item, Rune } from './types';
import { analyzeTeams, DUEL, duelHref, modeInfo, MODES, type Mode, type TeamReport } from './engine/team';
import {
  ChampGrid, ChampIcon, FavorBar, Img, ItemIcon, LANE_COLOR, LaneGlyph, laneLabel, laneShort, Orn, PageHead, SeamCanvas, Seg,
  RuneReason, Sheet, ShopTag, SpellIcon, Tier, Verdict, vt, Win, WrPage,
} from './ui';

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

/** Older links (`?you=…&vs=…&lane=…`) have no mode: pick the one that fits the lane. */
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

const MODE_ART: Record<Mode, ReactNode> = {
  baron: <LaneGlyph lane="Baron lane" size={28} />,
  mid: <LaneGlyph lane="Mid" size={28} />,
  dragon: <><LaneGlyph lane="Dragon lane" size={24} /><LaneGlyph lane="Support" size={24} /></>,
  team: <svg width="30" height="28" viewBox="0 0 30 28" aria-hidden="true" fill="currentColor"><circle cx="15" cy="7" r="4.5" /><circle cx="6" cy="10" r="3.4" /><circle cx="24" cy="10" r="3.4" /><path d="M7 26c0-5 3.6-9 8-9s8 4 8 9zM0 24c0-4 2.6-7 6-7 1 0 2 .3 2.8.8A11 11 0 0 0 5.6 24zM30 24c0-4-2.6-7-6-7-1 0-2 .3-2.8.8a11 11 0 0 1 3.2 6.2z" /></svg>,
  duel: <LaneGlyph lane="Jungle" size={28} />,
};

function MatchupView() {
  const [params, setParams] = useSearchParams();
  const rawMode = params.get('mode');
  const legacy = useMemo(() => (isMode(rawMode) ? null : legacyMode(params)), [rawMode, params]);
  useEffect(() => { if (legacy) setParams(legacy, { replace: true }); }, [legacy, setParams]);

  const mode: Mode = isMode(rawMode) ? rawMode : 'baron';
  const laneParam = params.get('lane');
  const lane: Position = mode === 'baron' ? 'Baron lane' : mode === 'mid' ? 'Mid' : isLane(laneParam) ? laneParam : 'Jungle';
  const switchMode = (m: Mode) => vt(() => setParams(writePicks(m, readPicks(mode, params, lane)), { replace: true }));
  const title = mode === 'team' ? 'Draft both teams' : mode === 'dragon' ? 'Dragon Lane 2v2' : 'Who are you facing?';

  return (
    <>
      <PageHead eyebrow="Wild Rift · Matchup advisor" title={title}
        lead="Pick a mode and the champions in it. You get the matchup, a build and runes adapted to your opponents, and a short reason for every pick." />
      <div className="wrap">
        <div className="modes" role="tablist" aria-label="Mode">
          {MODES.map((m) => (
            <button key={m.id} type="button" role="tab" aria-selected={m.id === mode} className="mode spot" onClick={() => switchMode(m.id)}>
              <span className="mode-art">{MODE_ART[m.id]}</span>
              <b>{m.label}</b>
              <small>{m.blurb}</small>
            </button>
          ))}
        </div>
        {mode === 'duel' && <p className="small muted">{DUEL.label}: {laneLabel(lane)}. Baron and Mid have their own tabs; Dragon lane is played as a 2v2.</p>}
        {mode === 'dragon' || mode === 'team'
          ? <TeamView key={mode} mode={mode} params={params} setParams={setParams} />
          : <DuelView lane={lane} params={params} setParams={setParams} />}
      </div>
    </>
  );
}

type SetParams = ReturnType<typeof useSearchParams>[1];

/* ---------- 1v1 ---------- */

function Slot({ c, side, label, onClick }: { c?: Champion; side: 'blue' | 'red'; label: string; onClick: () => void }) {
  return (
    <button type="button" className={`dslot ${side} ${c ? 'full' : ''}`} onClick={onClick}>
      {c && <Img src={c.splash} alt="" className="dslot-art" />}
      <span className="dslot-in">
        <small>{label}</small>
        {c ? <><ChampIcon c={c} size={64} /><b>{c.name}</b><em>Change</em></> : <><span className="dslot-plus">+</span><b>Choose a champion</b></>}
      </span>
    </button>
  );
}

function DuelView({ lane, params, setParams }: { lane: Position; params: URLSearchParams; setParams: SetParams }) {
  const you = params.get('you') ?? '';
  const vs = params.get('vs') ?? '';
  const [sheet, setSheet] = useState<'you' | 'vs' | null>(null);
  const set = (patch: Record<string, string>) => vt(() => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) if (v) next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  });
  const a = championById.get(you), b = championById.get(vs);
  const m = useMemo(() => (you && vs ? analyzeMatchup(you, vs, lane) : null), [you, vs, lane]);
  return (
    <>
      <div className="duel">
        <Slot c={a} side="blue" label="You play" onClick={() => setSheet('you')} />
        <div className="duel-mid">
          <span className="vs-hex">VS</span>
          {a && b && <button type="button" className="btn btn-hex btn-sm" onClick={() => set({ you: vs, vs: you })} title="Swap sides">⇄ Swap</button>}
        </div>
        <Slot c={b} side="red" label="Opponent" onClick={() => setSheet('vs')} />
      </div>
      {m && (
        <div className="duel-links">
          <Link to={`/wildrift/counters?c=${vs}&lane=${encodeURIComponent(lane)}`} className="more">Who counters {m.opp.name}? ›</Link>
          <button type="button" className="more" onClick={() => set({ you: '', vs: '' })}>New matchup</button>
        </div>
      )}
      {!m && <p className="hint">{!a ? 'Choose your champion first.' : 'Now choose your opponent.'}</p>}
      {m && <Result m={m} />}
      {sheet && (
        <Sheet title={`${sheet === 'you' ? 'You play' : 'Opponent'} · ${laneLabel(lane)}`} side={sheet === 'you' ? 'blue' : 'red'} onClose={() => setSheet(null)}>
          <ChampGrid side={sheet === 'you' ? 'blue' : 'red'} value={sheet === 'you' ? you : vs} exclude={[sheet === 'you' ? vs : you]} initialLane={lane}
            onPick={(id) => {
              set(sheet === 'you' ? { you: id } : { vs: id });
              setSheet(!vs && sheet === 'you' ? 'vs' : !you && sheet === 'vs' ? 'you' : null);
            }} />
        </Sheet>
      )}
    </>
  );
}

const THREAT_TXT = { minor: 'a minor threat', even: 'an even matchup', major: 'a major threat', extreme: 'an extreme threat' } as const;

function Half({ c, side, r }: { c: Champion; side: 'blue' | 'red'; r?: MetaRates }) {
  return (
    <Link to={`/wildrift/champions/${c.id}`} className={`vs-half ${side}`}>
      <Img src={c.splash} alt="" className="vs-art" eager />
      <span className="vs-name">
        <small>{side === 'blue' ? 'You' : 'Opponent'}</small>
        <b>{c.name}</b>
        {r && <span className="vs-meta"><Tier tier={r.tier} size="sm" /> <Win v={r.win} /> win</span>}
      </span>
    </Link>
  );
}

function Result({ m }: { m: Matchup }) {
  const [lvl, setLvl] = useState(0);
  return (
    <div className="result">
      <section className="versus" data-rv>
        <Half c={m.you} side="blue" r={m.meta.yourRates} />
        <Half c={m.opp} side="red" r={m.meta.oppRates} />
        <SeamCanvas score={m.score} />
        <div className="vs-core">
          <Verdict tone={m.verdict.tone}>{m.verdict.label}</Verdict>
          <FavorBar score={m.score} />
          <span className="small">{ARCHETYPE_LABEL[m.me.archetype]} vs {ARCHETYPE_LABEL[m.op.archetype]}{m.lane ? ` · ${laneLabel(m.lane)}` : ''}</span>
        </div>
      </section>
      <p className="headline" data-rv>{m.headline}</p>
      {(m.meta.theyThreatenYou || m.meta.youThreatenThem) && (
        <p className="small muted center" data-rv>
          Match results: {m.meta.theyThreatenYou && <>{m.opp.name} is {THREAT_TXT[m.meta.theyThreatenYou]} for {m.you.name}. </>}
          {m.meta.youThreatenThem && <>{m.you.name} is {THREAT_TXT[m.meta.youThreatenThem]} for {m.opp.name}.</>}
        </p>
      )}
      {m.warnings.map((w) => <p key={w} className="warn" data-rv>{w}</p>)}

      <Orn>Game plan</Orn>
      <div className="plan-grid">
        <div className="phases frame pad" data-rv>
          {m.phases.map((p, i) => (
            <div key={p.label} className="phase" style={{ '--i': i } as CSSProperties}>
              <div className="phase-hd"><b>{p.label}</b><small>{p.levels}</small></div>
              <div className="tug"><i className="b" style={{ width: `${(p.you / (p.you + p.opp)) * 100}%` }} /><i className="r" /></div>
              <span className="small">{p.note}</span>
            </div>
          ))}
        </div>
        <ol className="plan frame pad" data-rv>
          {m.plan.map((p, i) => <li key={p.phase} style={{ '--i': i } as CSSProperties}><b>{p.phase}</b><span>{p.text}</span></li>)}
        </ol>
      </div>

      <BuildView b={m.build} title="Your build" />

      <div className="edges">
        <section className="frame pad tone-good" data-rv>
          <h3>Your advantages</h3>
          {m.yourEdges.length ? <ul className="dots">{m.yourEdges.map((p) => <li key={p.text}>{p.text}</li>)}</ul> : <p className="muted">No clear edge on paper: outplay them.</p>}
        </section>
        <section className="frame pad tone-bad" data-rv>
          <h3>{m.opp.name}’s advantages</h3>
          {m.theirEdges.length ? <ul className="dots">{m.theirEdges.map((p) => <li key={p.text}>{p.text}</li>)}</ul> : <p className="muted">Nothing stands out.</p>}
        </section>
        <section className="frame pad tone-warn" data-rv>
          <h3>{m.opp.name}’s weaknesses</h3>
          <ul className="dots">{m.weaknesses.map((w) => <li key={w.text}><b>{w.text}</b> {w.exploit}</li>)}</ul>
        </section>
      </div>

      {m.threats.length > 0 && (
        <>
          <Orn>Respect these abilities</Orn>
          <div className="threats">
            {m.threats.map((t, i) => (
              <div key={t.a.ability.name} className="threat frame pad" data-rv style={{ '--i': i } as CSSProperties}>
                <span className="abil-ic"><Img src={t.a.ability.icon} alt="" size={56} /><b>{t.a.ability.key}</b></span>
                <div>
                  <b>{t.a.ability.name}</b>
                  <span className="threat-tags">
                    {t.tags.map((x) => <span key={x} className="tag bad">{x}</span>)}
                    {t.a.cooldown && <span className="tag">{t.a.ability.cooldown}s</span>}
                    {t.a.range && <span className="tag">{t.a.range} range</span>}
                  </span>
                  <p className="small">{t.advice}</p>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <section className="frame pad cmp" data-rv>
        <div className="pane-hd">
          <h3>Stats</h3>
          <Seg items={m.stats.map((s, k) => ({ v: k, label: `Level ${s.level}` }))} value={lvl} onChange={setLvl} label="Level" />
        </div>
        <div className="cmp-hd"><b className="blue">{m.you.name}</b><b className="red">{m.opp.name}</b></div>
        {m.stats[lvl].rows.map((r) => {
          const max = Math.max(r.you ?? 0, r.opp ?? 0) || 1;
          const both = r.you != null && r.opp != null;
          return (
            <div key={r.label} className="cmp-row">
              <span className={`cmp-v ${both && (r.you ?? 0) > (r.opp ?? 0) ? 'win' : ''}`}>{r.you == null ? '—' : Math.round(r.you)}</span>
              <span className="cmp-bar b"><i style={{ width: `${((r.you ?? 0) / max) * 100}%` }} /></span>
              <span className="cmp-l">{r.label}{r.estimated && <sup title="Estimated: no Wild Rift value is listed yet"> est.</sup>}</span>
              <span className="cmp-bar r"><i style={{ width: `${((r.opp ?? 0) / max) * 100}%` }} /></span>
              <span className={`cmp-v ${both && (r.opp ?? 0) > (r.you ?? 0) ? 'win' : ''}`}>{r.opp == null ? '—' : Math.round(r.opp)}</span>
            </div>
          );
        })}
        <p className="small muted">Base stats for the current patch. — = not listed yet; est. = estimated attack range or move speed.</p>
      </section>
    </div>
  );
}

/* ---------- the adapted build ---------- */

const gist = (i: Item) => i.stats.slice(0, 3).map((s) => `${s.value}${s.percent ? '%' : ''} ${s.label.toLowerCase()}`).join(', ');

function RuneWhy({ p, size }: { p: Pick<Rune>; size: number }) {
  return <RuneReason r={p.value} why={p.why} size={size} changed={p.changed} />;
}

function BuildView({ b, title, note }: { b: BuildPlan; title: string; note?: ReactNode }) {
  // The buy order: items 1…5 with the boots slotted where the build buys them (usually second).
  const steps: { p: Pick<Item>; boots: boolean }[] = b.items.map((p) => ({ p, boots: false }));
  if (b.boots) steps.splice(b.bootsAfter, 0, { p: b.boots, boots: true });
  return (
    <section className="build frame pad" data-rv>
      <div className="pane-hd"><h2>{title}</h2><small className="muted">{b.source}</small></div>
      {note}
      <div className="build-in">
        <div>
          <p className="buy-note">Buy in this order, top to bottom. The tag shows the shop tab each item is under.</p>
          <ol className="build-items">
            {steps.map(({ p, boots }, k) => (
              <li key={p.value.id} className={`bpick ${p.changed ? 'changed' : ''}`} style={{ '--i': k } as CSSProperties}>
                <span className="bn">{k + 1}</span>
                <ItemIcon i={p.value} size={52} />
                <div>
                  <b>{p.value.name}<ShopTag i={p.value} /></b>
                  <small>{boots ? `Boots · ${p.why ?? ''}` : p.why}</small>
                  {!boots && p.value.stats.length > 0 && <small className="gist">{p.value.cost ? `${p.value.cost} gold · ` : ''}{gist(p.value)}</small>}
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="build-side">
          <h4>Runes</h4>
          <div className="whys">
            {b.keystone && <RuneWhy p={b.keystone} size={48} />}
            {b.primary.map((p) => <RuneWhy key={p.value.id} p={p} size={34} />)}
            {b.secondary && <RuneWhy p={b.secondary} size={34} />}
          </div>
          <h4>Summoner spells</h4>
          <div className="whys">
            {b.spells.map((s) => (
              <div key={s.value.id} className={`why ${s.changed ? 'changed' : ''}`}>
                <SpellIcon s={s.value} size={38} />
                <div><b>{s.value.name}</b>{s.why && <small>{s.why}</small>}</div>
              </div>
            ))}
          </div>
          <p className="small muted"><i className="changed-key" /> Changed for this matchup. Hover or tap an icon for its full text.</p>
        </div>
      </div>
    </section>
  );
}

/* ---------- 2v2 and 5v5 ---------- */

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
    vt(() => setParams(next, { replace: true }));
  };
  // Picking order: your own slot first, then your team, then theirs.
  const order: SlotRef[] = [{ side: 'blue', i: me }, ...slots.map((_, i) => ({ side: 'blue' as Side, i })).filter((s) => s.i !== me), ...slots.map((_, i) => ({ side: 'red' as Side, i }))];
  const firstEmpty = (b: string[], r: string[]) => order.find((s) => !(s.side === 'blue' ? b : r)[s.i]) ?? null;
  const [active, setActive] = useState<SlotRef | null>(null);
  const taken = [...blue, ...red].filter(Boolean);
  const pickInto = (ref: SlotRef, id: string) => {
    const b = [...blue], r = [...red];
    (ref.side === 'blue' ? b : r)[ref.i] = id;
    write(b, r, me);
    setActive(firstEmpty(b, r));
  };
  const clear = (ref: SlotRef) => {
    const b = [...blue], r = [...red];
    (ref.side === 'blue' ? b : r)[ref.i] = '';
    write(b, r, me);
  };
  const report = useMemo(() => analyzeTeams(blue, red, slots, me), [blue.join(), red.join(), me, slots]); // eslint-disable-line react-hooks/exhaustive-deps
  const duo = slots.length === 2;

  const team = (side: Side) => (
    <div className={`team ${side}`}>
      <h3>{side === 'blue' ? (duo ? 'Your duo' : 'Your team') : duo ? 'Their duo' : 'Enemy team'}</h3>
      {slots.map((pos, i) => {
        const c = championById.get((side === 'blue' ? blue : red)[i]);
        return (
          <div key={pos} className={`tslot2 ${c ? 'full' : ''} ${side === 'blue' && i === me ? 'me' : ''}`} style={{ '--lane': LANE_COLOR[pos] } as CSSProperties}>
            <button type="button" className="tslot2-main" onClick={() => setActive({ side, i })} aria-label={`${side === 'blue' ? 'Your' : 'Enemy'} ${laneLabel(pos)}: ${c?.name ?? 'choose'}`}>
              <span className="tslot2-lane"><LaneGlyph lane={pos} size={16} /><small>{laneShort(pos)}</small></span>
              {c ? <ChampIcon c={c} size={48} /> : <span className="tslot2-empty">+</span>}
              <b>{c?.name ?? 'Choose'}</b>
            </button>
            {side === 'blue' && (
              <button type="button" className={`me-btn ${i === me ? 'on' : ''}`} onClick={() => write(blue, red, i)} title="The champion you play" aria-pressed={i === me}>
                {i === me ? 'You' : 'Me?'}
              </button>
            )}
            {c && <button type="button" className="x" title={`Remove ${c.name}`} aria-label={`Remove ${c.name}`} onClick={() => clear({ side, i })}>×</button>}
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      <div className={`teams ${duo ? 'duo' : ''}`}>
        {team('blue')}
        <span className="vs-hex">VS</span>
        {team('red')}
      </div>
      {!report && (
        <p className="hint">
          Choose your champion (marked <b>You</b>) and at least one enemy to get the analysis. Empty slots are fine.{' '}
          <button type="button" className="more" onClick={() => setActive(firstEmpty(blue, red))}>Start picking ›</button>
        </p>
      )}
      {report && <TeamResult report={report} mode={mode} />}
      {active && (
        <Sheet title={`${active.side === 'blue' ? (active.i === me ? 'You' : 'Ally') : 'Enemy'} · ${laneLabel(slots[active.i])}`} side={active.side} onClose={() => setActive(null)}>
          <ChampGrid key={`${active.side}-${active.i}`} side={active.side} value={(active.side === 'blue' ? blue : red)[active.i]} exclude={taken}
            initialLane={slots[active.i]} onPick={(id) => pickInto(active, id)} />
        </Sheet>
      )}
    </>
  );
}

function TeamResult({ report, mode }: { report: TeamReport; mode: Mode }) {
  const [tab, setTab] = useState(0);
  const ally = report.allies[Math.min(tab, report.allies.length - 1)];
  const overall = report.laneScore;
  const tone = overall == null ? 'even' : overall > 0.04 ? 'up' : overall < -0.04 ? 'down' : 'even';
  const teamfight = ally.duel?.plan.find((p) => p.phase === 'Teamfights');
  const duo = mode === 'dragon';
  return (
    <div className="result">
      <Orn aside={overall != null && <Verdict tone={tone}>{tone === 'up' ? 'Your lanes are ahead' : tone === 'down' ? 'Their lanes are ahead' : 'Lanes are even'}</Verdict>}>
        {duo ? 'Dragon Lane' : 'Lane by lane'}
      </Orn>
      <div className="lduels">
        {report.lanes.map((l, i) => (
          <div key={l.pos} className="lduel frame" data-rv style={{ '--i': i, '--lane': LANE_COLOR[l.pos] } as CSSProperties}>
            <span className="lduel-lane"><LaneGlyph lane={l.pos} size={16} />{laneShort(l.pos)}</span>
            <span className="lduel-side b">{l.blue ? <><ChampIcon c={l.blue} size={44} /><b>{l.blue.name}</b></> : <small className="muted">—</small>}</span>
            <span className="lduel-mid">
              {l.m ? (
                <>
                  <Verdict tone={l.m.verdict.tone}>{l.m.verdict.label}</Verdict>
                  <FavorBar score={l.m.score} />
                  <small>{l.m.headline}</small>
                  <Link to={duelHref(l.blue!.id, l.red!.id, l.pos)} className="more">Full lane analysis ›</Link>
                </>
              ) : <small className="muted">{l.blue || l.red ? 'Pick both sides to compare this lane.' : 'Not picked.'}</small>}
            </span>
            <span className="lduel-side r">{l.red ? <><b>{l.red.name}</b><ChampIcon c={l.red} size={44} /></> : <small className="muted">—</small>}</span>
          </div>
        ))}
      </div>
      {report.synergies.map((s) => (
        <p key={s.side} className={`duo ${s.side}`}>
          {s.level === 'ok' ? `${s.a.name} + ${s.b.name} is a good duo` : `${s.a.name} + ${s.b.name} is a weak duo`}{s.side === 'blue' ? '.' : ' (their side).'}
        </p>
      ))}

      {report.comp.length > 0 && (
        <section className="frame pad comp" data-rv>
          <h3>{duo ? 'Duo comparison' : 'Team comparison'}</h3>
          <div className="comp-hd"><span /><b className="blue">{duo ? 'Your duo' : 'Your team'}</b><b className="red">{duo ? 'Their duo' : 'Enemy team'}</b></div>
          {report.comp.map((r) => (
            <div key={r.label} className="comp-row">
              <span className="comp-l">{r.label}</span>
              <span className={`comp-v blue ${r.tone === 'up' ? 'ahead' : ''}`}>{r.blue}</span>
              <span className={`comp-v red ${r.tone === 'down' ? 'ahead' : ''}`}>{r.red}</span>
              {r.note && <small className="comp-note">{r.note}</small>}
            </div>
          ))}
          <p className="small muted">From each champion's kit and in-game ratings; power curves are estimates by champion type.</p>
        </section>
      )}

      <Orn>Builds</Orn>
      <Seg items={report.allies.map((a, k) => ({ v: k, label: <><ChampIcon c={a.c} size={24} /><span>{a.me ? 'Your build' : a.c.name}</span></> }))} value={tab} onChange={(k) => vt(() => setTab(k))} label="Builds" className="ally-seg" />
      <BuildView key={ally.c.id} b={ally.build} title={ally.me ? `Your build · ${ally.c.name}` : `${ally.c.name}’s build`}
        note={
          <p className="small">
            {ally.lead && <>Lane-phase picks answer <b>{ally.lead.name}</b>{ally.duel ? ` (your lane: ${ally.duel.verdict.label.toLowerCase()})` : ''}; </>}
            boots, defensive items and anti-heal answer the whole enemy {duo ? 'duo' : 'team'}.
            {teamfight && <><br /><b className="plan-k">Teamfights</b> {teamfight.text}</>}
          </p>
        } />
    </div>
  );
}

export function MatchupPage() {
  return <WrPage title="Matchups"><MatchupView /></WrPage>;
}
