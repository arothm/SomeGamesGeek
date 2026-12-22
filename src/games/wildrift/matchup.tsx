/* The Wild Rift Matchup Advisor: Baron and Mid 1v1s, the Dragon lane 2v2 and full 5v5 drafts.
   It keeps the URL format of the earlier advisor page, so shared links still open the same picks.
   One screen, no scrolling: the champions at the top, then the result in tabs, each one paged. */
import { Fragment, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Choice, PagedGrid, Screen } from '../../components/paged';
import { championById, POSITIONS } from './data';
import type { Champion, MetaRates, Position } from './types';
import { analyzeMatchup, type Matchup } from './engine/matchup';
import { ARCHETYPE_LABEL } from './engine/kit';
import type { BuildPlan, Pick } from './engine/build';
import type { Item, Rune } from './types';
import { analyzeTeams, DUEL, duelHref, modeInfo, MODES, type Mode, type TeamReport } from './engine/team';
import {
  ChampGrid, ChampIcon, FavorBar, Flow, Img, ItemIcon, LANE_COLOR, LaneGlyph, laneLabel, laneShort, SeamCanvas, Seg,
  RuneReason, Sheet, ShopTag, SpellIcon, SplitTitle, Tier, Verdict, vt, Win, WrPage,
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
  baron: <LaneGlyph lane="Baron lane" size={20} />,
  mid: <LaneGlyph lane="Mid" size={20} />,
  dragon: <LaneGlyph lane="Dragon lane" size={20} />,
  team: <svg width="22" height="20" viewBox="0 0 30 28" aria-hidden="true" fill="currentColor"><circle cx="15" cy="7" r="4.5" /><circle cx="6" cy="10" r="3.4" /><circle cx="24" cy="10" r="3.4" /><path d="M7 26c0-5 3.6-9 8-9s8 4 8 9zM0 24c0-4 2.6-7 6-7 1 0 2 .3 2.8.8A11 11 0 0 0 5.6 24zM30 24c0-4-2.6-7-6-7-1 0-2 .3-2.8.8a11 11 0 0 1 3.2 6.2z" /></svg>,
  duel: <LaneGlyph lane="Jungle" size={20} />,
};
/** The size after the lane's name, on its own line on phones. */
const MODE_NAME: Record<Mode, [string, string]> = { baron: ['Baron', '1v1'], mid: ['Mid', '1v1'], dragon: ['Dragon', '2v2'], team: ['Full', '5v5'], duel: ['Lane', '1v1'] };

type SetParams = ReturnType<typeof useSearchParams>[1];
interface ViewProps { mode: Mode; params: URLSearchParams; setParams: SetParams; modes: ReactNode }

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

  const modes = (
    <header className="shead">
      <h1 className="shead-t"><SplitTitle text={title} /></h1>
      <div className="modes" role="tablist" aria-label="Mode">
        {MODES.map((m) => (
          <button key={m.id} type="button" role="tab" aria-selected={m.id === mode} className="mode" onClick={() => switchMode(m.id)} title={m.blurb} aria-label={m.label}>
            {MODE_ART[m.id]}<span>{MODE_NAME[m.id][0]} <b>{MODE_NAME[m.id][1]}</b></span>
          </button>
        ))}
      </div>
    </header>
  );
  const props = { mode, params, setParams, modes };
  return mode === 'dragon' || mode === 'team' ? <TeamView key={mode} {...props} /> : <DuelView {...props} lane={lane} />;
}

interface Tab<T extends string> { v: T; label: string }
/** The result's sections: buttons on wide screens, a menu on phones, with the page's actions beside them. */
function SectionBar<T extends string>({ tabs, value, onChange, children }: { tabs: Tab<T>[]; value: T; onChange: (v: T) => void; children?: ReactNode }) {
  const go = (v: T) => vt(() => onChange(v));
  return (
    <div className="stools wr-mu-bar">
      <Choice label="Section" items={tabs} value={value} onChange={go}><Seg className="seg-tabs" label="Sections" items={tabs} value={value} onChange={go} /></Choice>
      {children && <div className="wr-mu-acts">{children}</div>}
    </div>
  );
}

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

/** The two champions face to face: tap a side to change it. */
function VersusBar({ m, onPick }: { m: Matchup; onPick: (side: 'you' | 'vs') => void }) {
  const half = (c: Champion, side: 'blue' | 'red', r?: MetaRates) => (
    <button type="button" className={`vs-half ${side}`} onClick={() => onPick(side === 'blue' ? 'you' : 'vs')} aria-label={`${side === 'blue' ? 'You play' : 'Opponent'}: ${c.name}. Change`}>
      <Img src={c.splash} alt="" className="vs-art" eager />
      <span className="vs-name">
        <small>{side === 'blue' ? 'You' : 'Opponent'}<span className="wide-only"> · change</span></small>
        <b>{c.name}</b>
        {r && <span className="vs-meta"><Tier tier={r.tier} size="sm" /> <Win v={r.win} /> win</span>}
      </span>
    </button>
  );
  return (
    <section className="versus">
      {half(m.you, 'blue', m.meta.yourRates)}
      {half(m.opp, 'red', m.meta.oppRates)}
      <SeamCanvas score={m.score} />
      <div className="vs-core">
        <Verdict tone={m.verdict.tone}>{m.verdict.label}</Verdict>
        <FavorBar score={m.score} />
        <span className="small">{ARCHETYPE_LABEL[m.me.archetype]} vs {ARCHETYPE_LABEL[m.op.archetype]}{m.lane ? ` · ${laneLabel(m.lane)}` : ''}</span>
      </div>
    </section>
  );
}

const DUEL_TABS = [
  { v: 'plan', label: 'Game plan' }, { v: 'build', label: 'Build' }, { v: 'edges', label: 'Strengths' }, { v: 'threats', label: 'Threats' }, { v: 'stats', label: 'Stats' },
] as const;
type DuelTab = (typeof DUEL_TABS)[number]['v'];

function DuelView({ mode, lane, params, setParams, modes }: ViewProps & { lane: Position }) {
  const you = params.get('you') ?? '';
  const vs = params.get('vs') ?? '';
  const [sheet, setSheet] = useState<'you' | 'vs' | null>(null);
  const [tab, setTab] = useState<DuelTab>('plan');
  const set = (patch: Record<string, string>) => vt(() => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) if (v) next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  });
  const a = championById.get(you), b = championById.get(vs);
  const m = useMemo(() => (you && vs ? analyzeMatchup(you, vs, lane) : null), [you, vs, lane]);
  const tabs = DUEL_TABS.filter((t) => t.v !== 'threats' || !!m?.threats.length);
  const at = tabs.some((t) => t.v === tab) ? tab : 'plan';
  const picker = sheet && (
    <Sheet title={`${sheet === 'you' ? 'You play' : 'Opponent'} · ${laneLabel(lane)}`} side={sheet === 'you' ? 'blue' : 'red'} onClose={() => setSheet(null)}>
      <ChampGrid key={sheet} side={sheet === 'you' ? 'blue' : 'red'} value={sheet === 'you' ? you : vs} exclude={[sheet === 'you' ? vs : you]} initialLane={lane}
        onPick={(id) => {
          set(sheet === 'you' ? { you: id } : { vs: id });
          setSheet(!vs && sheet === 'you' ? 'vs' : !you && sheet === 'vs' ? 'you' : null);
        }} />
    </Sheet>
  );
  if (m) {
    return (
      <Screen className="wr-mu wr-mu-done" head={(
        <>
          {modes}
          <VersusBar m={m} onPick={setSheet} />
          <SectionBar tabs={tabs} value={at} onChange={setTab}>
            <button type="button" className="btn btn-hex btn-sm" onClick={() => set({ you: vs, vs: you })} title="Swap sides">⇄ Swap</button>
            <button type="button" className="btn btn-hex btn-sm" onClick={() => set({ you: '', vs: '' })} aria-label="New matchup">New</button>
          </SectionBar>
        </>
      )}>
        <DuelResult key={`${m.you.id}:${m.opp.id}:${at}`} m={m} tab={at} />
        {picker}
      </Screen>
    );
  }
  return (
    <Screen className="wr-mu wr-mu-pick" head={modes}>
      <p className="wr-mu-lead">
        {mode === 'duel' ? `${DUEL.label}: ${laneLabel(lane)}. Baron and Mid have their own tabs; Dragon lane is played as a 2v2.` : modeInfo(mode).blurb}{' '}
        <span>You get the matchup, a build and runes adapted to your opponent, and a short reason for every pick.</span>
      </p>
      <div className="wr-duel">
        <Slot c={a} side="blue" label="You play" onClick={() => setSheet('you')} />
        <span className="vs-hex">VS</span>
        <Slot c={b} side="red" label="Opponent" onClick={() => setSheet('vs')} />
      </div>
      <p className="hint">{!a ? 'Choose your champion first.' : 'Now choose your opponent.'}</p>
      {picker}
    </Screen>
  );
}

const THREAT_TXT = { minor: 'a minor threat', even: 'an even matchup', major: 'a major threat', extreme: 'an extreme threat' } as const;

function DuelResult({ m, tab }: { m: Matchup; tab: DuelTab }) {
  const id = `${tab}:${m.you.id}:${m.opp.id}`;
  if (tab === 'build') return <Flow label="Your build" id={id} col={330} maxCols={3}><BuildPanels b={m.build} title="Your build" /></Flow>;
  if (tab === 'edges') {
    return (
      <Flow label="Strengths and weaknesses" id={id} col={320} maxCols={3}>
        <section className="frame pad tone-good">
          <h3>Your advantages</h3>
          {m.yourEdges.length ? <ul className="dots">{m.yourEdges.map((p) => <li key={p.text}>{p.text}</li>)}</ul> : <p className="muted">No clear edge on paper: outplay them.</p>}
        </section>
        <section className="frame pad tone-bad">
          <h3>{m.opp.name}’s advantages</h3>
          {m.theirEdges.length ? <ul className="dots">{m.theirEdges.map((p) => <li key={p.text}>{p.text}</li>)}</ul> : <p className="muted">Nothing stands out.</p>}
        </section>
        <section className="frame pad tone-warn">
          <h3>{m.opp.name}’s weaknesses</h3>
          <ul className="dots">{m.weaknesses.map((w) => <li key={w.text}><b>{w.text}</b> {w.exploit}</li>)}</ul>
        </section>
      </Flow>
    );
  }
  if (tab === 'threats') {
    return (
      <>
        <p className="tabnote">Respect these abilities of {m.opp.name}.</p>
        <Flow label="Abilities to respect" id={id} col={320} maxCols={3}>
          {m.threats.map((t) => (
            <div key={t.a.ability.name} className="threat frame pad">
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
        </Flow>
      </>
    );
  }
  if (tab === 'stats') {
    return (
      <Flow label="Stats" id={id} col={320} maxCols={3}>
        {m.stats.map((s) => (
          <section key={s.level} className="frame pad cmp">
            <h3>Level {s.level}</h3>
            <div className="cmp-hd"><b className="blue">{m.you.name}</b><b className="red">{m.opp.name}</b></div>
            {s.rows.map((r) => {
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
          </section>
        ))}
        <p className="small muted">Base stats for the current patch. — = not listed yet; est. = estimated attack range or move speed.</p>
      </Flow>
    );
  }
  return (
    <Flow label="Game plan" id={id} col={330} maxCols={3}>
      <section className={`frame pad summary tone-${m.verdict.tone === 'up' ? 'good' : m.verdict.tone === 'down' ? 'bad' : 'warn'}`}>
        <h3>In short</h3>
        <p className="headline">{m.headline}</p>
        {(m.meta.theyThreatenYou || m.meta.youThreatenThem) && (
          <p className="small muted">
            Match results: {m.meta.theyThreatenYou && <>{m.opp.name} is {THREAT_TXT[m.meta.theyThreatenYou]} for {m.you.name}. </>}
            {m.meta.youThreatenThem && <>{m.you.name} is {THREAT_TXT[m.meta.youThreatenThem]} for {m.opp.name}.</>}
          </p>
        )}
        {m.warnings.map((w) => <p key={w} className="warn">{w}</p>)}
        <div className="links">
          <Link to={`/wildrift/counters?c=${m.opp.id}${m.lane ? `&lane=${encodeURIComponent(m.lane)}` : ''}`} className="more">Who counters {m.opp.name}? ›</Link>
          <Link to={`/wildrift/champions/${m.you.id}`} className="more">{m.you.name}’s page ›</Link>
          <Link to={`/wildrift/champions/${m.opp.id}`} className="more">{m.opp.name}’s page ›</Link>
        </div>
      </section>
      <section className="wr-phases frame pad">
        <h3>Who is stronger when</h3>
        {m.phases.map((p) => (
          <div key={p.label} className="phase">
            <div className="phase-hd"><b>{p.label}</b><small>{p.levels}</small></div>
            <div className="tug"><i className="b" style={{ width: `${(p.you / (p.you + p.opp)) * 100}%` }} /><i className="r" /></div>
            <span className="small">{p.note}</span>
          </div>
        ))}
      </section>
      <section className="frame pad">
        <h3>Game plan</h3>
        <ol className="wr-plan">{m.plan.map((p) => <li key={p.phase}><b>{p.phase}</b><span>{p.text}</span></li>)}</ol>
      </section>
    </Flow>
  );
}

/* ---------- the adapted build ---------- */

const gist = (i: Item) => i.stats.slice(0, 3).map((s) => `${s.value}${s.percent ? '%' : ''} ${s.label.toLowerCase()}`).join(', ');

function RuneWhy({ p, size }: { p: Pick<Rune>; size: number }) {
  return <RuneReason r={p.value} why={p.why} size={size} changed={p.changed} />;
}

/** The build as panels for a PagedFlow: what to buy in order, then the runes and spells with their reasons. */
function BuildPanels({ b, title, note }: { b: BuildPlan; title: string; note?: ReactNode }) {
  // The buy order: items 1…5 with the boots slotted where the build buys them (usually second).
  const steps: { p: Pick<Item>; boots: boolean }[] = b.items.map((p) => ({ p, boots: false }));
  if (b.boots) steps.splice(b.bootsAfter, 0, { p: b.boots, boots: true });
  return (
    <>
      <section className="frame pad">
        <h3>{title} <small>· {b.source}</small></h3>
        {note}
        <p className="buy-note">Buy in this order, top to bottom. The tag shows the shop tab each item is under.</p>
        <ol className="build-items">
          {steps.map(({ p, boots }, k) => (
            <li key={p.value.id} className={`bpick ${p.changed ? 'changed' : ''}`}>
              <span className="bn">{k + 1}</span>
              <ItemIcon i={p.value} size={42} />
              <div>
                <b>{p.value.name}<ShopTag i={p.value} /></b>
                <small>{boots ? `Boots · ${p.why ?? ''}` : p.why}</small>
                {!boots && p.value.stats.length > 0 && <small className="gist">{p.value.cost ? `${p.value.cost} gold · ` : ''}{gist(p.value)}</small>}
              </div>
            </li>
          ))}
        </ol>
      </section>
      <section className="frame pad">
        <h3>Runes, and why</h3>
        <div className="whys">
          {b.keystone && <RuneWhy p={b.keystone} size={44} />}
          {b.primary.map((p) => <RuneWhy key={p.value.id} p={p} size={34} />)}
          {b.secondary && <RuneWhy p={b.secondary} size={34} />}
        </div>
      </section>
      <section className="frame pad">
        <h3>Summoner spells</h3>
        <div className="whys">
          {b.spells.map((s) => (
            <div key={s.value.id} className={`wr-why ${s.changed ? 'changed' : ''}`}>
              <SpellIcon s={s.value} size={38} />
              <div><b>{s.value.name}</b>{s.why && <small>{s.why}</small>}</div>
            </div>
          ))}
        </div>
        <p className="small muted"><i className="changed-key" /> Changed for this matchup. Hover or tap an icon for its full text.</p>
      </section>
    </>
  );
}

/* ---------- 2v2 and 5v5 ---------- */

type Side = 'blue' | 'red';
interface SlotRef { side: Side; i: number }

function TeamView({ mode, params, setParams, modes }: ViewProps) {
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
    const next = firstEmpty(b, r);
    setActive(next);
    if (!next) setTab('lanes');
  };
  const clear = (ref: SlotRef) => {
    const b = [...blue], r = [...red];
    (ref.side === 'blue' ? b : r)[ref.i] = '';
    write(b, r, me);
  };
  const report = useMemo(() => analyzeTeams(blue, red, slots, me), [blue.join(), red.join(), me, slots]); // eslint-disable-line react-hooks/exhaustive-deps
  const duo = slots.length === 2;

  const [tab, setTab] = useState<TeamTab>(() => (report ? 'lanes' : 'draft'));
  const at = report ? tab : 'draft';

  const team = (side: Side) => (
    <div className={`team ${side}`}>
      <h2>{side === 'blue' ? (duo ? 'Your duo' : 'Your team') : duo ? 'Their duo' : 'Enemy team'}</h2>
      {slots.map((pos, i) => {
        const c = championById.get((side === 'blue' ? blue : red)[i]);
        return (
          <div key={pos} className={`tslot2 ${c ? 'full' : ''} ${side === 'blue' && i === me ? 'me' : ''}`} style={{ '--lane': LANE_COLOR[pos] } as CSSProperties}>
            <button type="button" className="tslot2-main" onClick={() => setActive({ side, i })} aria-label={`${side === 'blue' ? 'Your' : 'Enemy'} ${laneLabel(pos)}: ${c?.name ?? 'choose'}`}>
              {c ? <ChampIcon c={c} size={46} /> : <span className="tslot2-empty">+</span>}
              <span className="tslot2-text">
                <small><LaneGlyph lane={pos} size={13} />{laneShort(pos)}</small>
                <b>{c?.name ?? 'Choose'}</b>
              </span>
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
    <Screen className={`wr-mu ${report ? 'wr-mu-done' : 'wr-mu-pick'}`} head={(
      <>
        {modes}
        {report && (
          <SectionBar tabs={TEAM_TABS} value={at} onChange={setTab}>
            <button type="button" className="btn btn-hex btn-sm" onClick={() => { setTab('draft'); write([], [], 0); }} aria-label={duo ? 'New matchup' : 'New draft'}>New</button>
          </SectionBar>
        )}
      </>
    )}>
      {at === 'draft' && (
        <div className="draft">
          {!report && <p className="wr-mu-lead">{modeInfo(mode).blurb}</p>}
          <div className={`teams ${duo ? 'two' : ''}`}>
            {team('blue')}
            <span className="vs-hex">VS</span>
            {team('red')}
          </div>
          {report ? (
            <p className="hint">{firstEmpty(blue, red) ? 'Empty slots are fine. ' : ''}<button type="button" className="more" onClick={() => vt(() => setTab('lanes'))}>See the analysis ›</button></p>
          ) : (
            <p className="hint">
              Choose your champion (marked <b>You</b>) and at least one enemy. Empty slots are fine.{' '}
              <button type="button" className="more" onClick={() => setActive(firstEmpty(blue, red))}>Start picking ›</button>
            </p>
          )}
        </div>
      )}
      {report && at !== 'draft' && <TeamResult key={at} report={report} duo={duo} tab={at} />}
      {active && (
        <Sheet title={`${active.side === 'blue' ? (active.i === me ? 'You' : 'Ally') : 'Enemy'} · ${laneLabel(slots[active.i])}`} side={active.side} onClose={() => setActive(null)}>
          <ChampGrid key={`${active.side}-${active.i}`} side={active.side} value={(active.side === 'blue' ? blue : red)[active.i]} exclude={taken}
            initialLane={slots[active.i]} onPick={(id) => pickInto(active, id)} />
        </Sheet>
      )}
    </Screen>
  );
}

const TEAM_TABS = [{ v: 'draft', label: 'Draft' }, { v: 'lanes', label: 'Lanes' }, { v: 'comp', label: 'Comparison' }, { v: 'builds', label: 'Builds' }] as const satisfies Tab<string>[];
type TeamTab = (typeof TEAM_TABS)[number]['v'];

function TeamResult({ report, duo, tab }: { report: TeamReport; duo: boolean; tab: TeamTab }) {
  if (tab === 'comp') return <TeamComp report={report} duo={duo} />;
  if (tab === 'builds') return <TeamBuilds report={report} duo={duo} />;
  const overall = report.laneScore;
  const tone = overall == null ? 'even' : overall > 0.04 ? 'up' : overall < -0.04 ? 'down' : 'even';
  const cells: ('sum' | TeamReport['lanes'][number])[] = overall != null || report.synergies.length ? ['sum', ...report.lanes] : report.lanes;
  return (
    <PagedGrid label="Lane by lane" id="lanes" items={cells} min={[270, 300]} row={[172, 178]} gap={12} maxCols={3}
      render={(l) => (l === 'sum' ? (
        <section key="sum" className="lduel sum">
          <h3>{duo ? 'Dragon Lane' : 'Lane by lane'}</h3>
          {overall != null && <div><Verdict tone={tone}>{tone === 'up' ? 'Your lanes are ahead' : tone === 'down' ? 'Their lanes are ahead' : 'Lanes are even'}</Verdict></div>}
          {report.synergies.map((s) => (
            <p key={s.side} className={`duo ${s.side}`}>
              {s.level === 'ok' ? `${s.a.name} + ${s.b.name} is a good duo` : `${s.a.name} + ${s.b.name} is a weak duo`}{s.side === 'blue' ? '.' : ' (their side).'}
            </p>
          ))}
        </section>
      ) : (
        <section key={l.pos} className="lduel" style={{ '--lane': LANE_COLOR[l.pos] } as CSSProperties}>
          <span className="lduel-side b">{l.blue ? <><ChampIcon c={l.blue} size={42} /><b>{l.blue.name}</b></> : <small className="muted">Not picked</small>}</span>
          <span className="lduel-lane"><LaneGlyph lane={l.pos} size={18} />{laneShort(l.pos)}</span>
          <span className="lduel-side r">{l.red ? <><ChampIcon c={l.red} size={42} /><b>{l.red.name}</b></> : <small className="muted">Not picked</small>}</span>
          <div className="lduel-mid">
            {l.m ? (
              <>
                <Verdict tone={l.m.verdict.tone}>{l.m.verdict.label}</Verdict>
                <FavorBar score={l.m.score} />
                <small>{l.m.headline}</small>
                <Link to={duelHref(l.blue!.id, l.red!.id, l.pos)} className="more">Full lane analysis ›</Link>
              </>
            ) : <small className="muted">Pick both sides to compare this lane.</small>}
          </div>
        </section>
      ))} />
  );
}

function TeamComp({ report, duo }: { report: TeamReport; duo: boolean }) {
  if (!report.comp.length) return <p className="empty">Nothing to compare yet.</p>;
  return (
    <Flow label={duo ? 'Duo comparison' : 'Team comparison'} id="comp" col={330} maxCols={3}>
      {report.comp.map((r) => (
        <section key={r.label} className="frame pad comp">
          <h3>{r.label}</h3>
          <div className="comp-row">
            <span className={r.tone === 'up' ? 'ahead' : ''}><b className="blue">{duo ? 'Your duo' : 'Your team'}</b>{r.blue}</span>
            <span className={r.tone === 'down' ? 'ahead' : ''}><b className="red">{duo ? 'Their duo' : 'Enemy team'}</b>{r.red}</span>
          </div>
          {r.note && <p className="comp-note">{r.note}</p>}
        </section>
      ))}
      <p className="small muted">From each champion's kit and in-game ratings; power curves are estimates by champion type.</p>
    </Flow>
  );
}

function TeamBuilds({ report, duo }: { report: TeamReport; duo: boolean }) {
  const [k, setK] = useState(() => Math.max(0, report.allies.findIndex((a) => a.me)));
  const n = Math.min(k, report.allies.length - 1);
  const ally = report.allies[n];
  const teamfight = ally.duel?.plan.find((p) => p.phase === 'Teamfights');
  const go = (v: number) => vt(() => setK(v));
  const name = (a: (typeof report.allies)[number]) => (a.me ? `You · ${a.c.name}` : a.c.name);
  return (
    <>
      {report.allies.length > 1 && (
        <div className="stools stools-in">
          <Choice label="Build for" value={n} onChange={go} items={report.allies.map((a, v) => ({ v, label: name(a) }))}>
            <Seg className="ally-seg" label="Build for" value={n} onChange={go} items={report.allies.map((a, v) => ({ v, label: <><ChampIcon c={a.c} size={24} /><span>{name(a)}</span></> }))} />
          </Choice>
        </div>
      )}
      <Fragment key={ally.c.id}>
        <Flow label="Builds" id={`builds:${ally.c.id}`} col={330} maxCols={3}>
          <BuildPanels b={ally.build} title={ally.me ? `Your build · ${ally.c.name}` : `${ally.c.name}’s build`}
            note={
              <p className="small">
                {ally.lead && <>Lane-phase picks answer <b>{ally.lead.name}</b>{ally.duel ? ` (your lane: ${ally.duel.verdict.label.toLowerCase()})` : ''}; </>}
                {ally.lead ? 'boots' : 'Boots'}, defensive items and anti-heal answer the whole enemy {duo ? 'duo' : 'team'}.
              </p>
            } />
          {teamfight && <section className="frame pad"><h3>Teamfights</h3><p className="small">{teamfight.text}</p></section>}
        </Flow>
      </Fragment>
    </>
  );
}

export function MatchupPage() {
  return <WrPage title="Matchups"><MatchupView /></WrPage>;
}
