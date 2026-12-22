/* Every Age of Empires III page: overview, civilizations, units and the Matchup Advisor. Each page is wrapped in A3Page,
   which scopes the theme's page styles (.a3), runs the scroll reveals and sets the tab title. */
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { resolveImage } from '../../components/Img';
import RichText from '../../components/RichText';
import { Choice, PagedFlow, PagedGrid, Screen } from '../../components/paged';
import { CIV_GROUPS, civById, civs, isLandMilitary, meta, unitById, units } from './data';
import { cardLabel, cardsByCiv, cardTags, isTeamCard } from './cards';
import { OPENINGS, profileById } from './profiles';
import { efficiency, explain, roleOf, ROLE_NAMES, type Role } from './engine/counters';
import { analyzeMatchup, type ArmyPick, type MatchupResult, type MatrixData } from './engine/matchup';
import { analyzeTeam, TEAM_ROLES, type TeamMember, type TeamResult } from './engine/team';
import type { Deck } from './engine/deck';
import type { Civ, Unit, Attack } from './types';
import {
  BannerCanvas, cap, ClashCanvas, Cost, CountUp, Flag, FlagRingHero, Img, MAX, mainDamage, Meter, Orn, Portrait,
  Radar, Res, roleName, ROMAN, Seg, SplitTitle, UnitCard, UnitMini, vt,
  A3Page,
} from './ui';
import type { RingCiv } from './scenes';

const firstLine = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)[0] ?? '';
/** One line about a civ: the profile identity, else its own features text when it says something. */
const tagline = (c: { id: string; features: string; bonuses?: string[] }) => {
  const own = firstLine(c.features);
  return profileById[c.id]?.identity ?? (own && !/^see features$/i.test(own) ? own : c.bonuses?.[1] ?? c.bonuses?.[0] ?? '');
};
const counts = meta.counts as { civs: number; units: number; cards: number; buildings: number };

/* ======================= Overview ======================= */


function HubView() {
  const ring = useMemo<RingCiv[]>(() => civs.map((c) => ({ id: c.id, name: c.name, flag: resolveImage(c.flag) ?? '' })).filter((c) => c.flag), []);
  const [front, setFront] = useState<RingCiv | null>(null);
  const fc = front ? civById.get(front.id) : undefined;

  // The overview is the 3D flag ring and the game's numbers; the sections live in the tabs above.
  return (
    <section className="hero hero-only">
      <div className="hero-stage"><FlagRingHero civs={ring} onFront={setFront} /></div>
      <div className="hero-veil" aria-hidden="true" />
      <div className="hero-copy">
        <h1 className="hero-title"><SplitTitle text="Age of Empires III" /></h1>
        <p className="hero-sub">Definitive Edition</p>
        <dl className="stats">
          <div><dt>Civilizations</dt><dd><CountUp to={counts.civs} /></dd></div>
          <div><dt>Units</dt><dd><CountUp to={counts.units} /></dd></div>
          <div><dt>Home City cards</dt><dd><CountUp to={counts.cards} dur={1800} /></dd></div>
        </dl>
      </div>
      {fc && (
        <Link to={`/aoe3de/civs/${fc.id}`} className="hero-front" key={fc.id}>
          <Flag civ={fc} className="flag-sm" />
          <span><small>Facing you</small><b>{fc.name}</b><em>{tagline(fc)}</em></span>
          <span className="arrow" aria-hidden="true">→</span>
        </Link>
      )}
      <p className="hero-hint" aria-hidden="true">Drag to turn the ring · click a flag</p>
    </section>
  );
}

/* ======================= Civilizations ======================= */

/** A page's heading in one short row, with its filters under it. */
function Head({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <>
      <header className="shead"><h1 className="shead-t"><SplitTitle text={title} /></h1>{note && <p>{note}</p>}</header>
      {children && <div className="stools">{children}</div>}
    </>
  );
}

function CivListView() {
  const [group, setGroup] = useState<string>('All');
  const [q, setQ] = useState('');
  const groups = CIV_GROUPS.filter((g) => civs.some((c) => c.group === g));
  const list = groups.flatMap((g) => civs.filter((c) => c.group === g))
    .filter((c) => (group === 'All' || c.group === group) && (!q || c.name.toLowerCase().includes(q.toLowerCase())));
  const items = [{ v: 'All', label: 'All', n: civs.length }, ...groups.map((g) => ({ v: g as string, label: g as string, n: civs.filter((c) => c.group === g).length }))];
  const pick = (v: string) => vt(() => setGroup(v));
  return (
    <Screen head={(
      <Head title="Civilizations" note="Strength by age, economy and raiding at a glance. Open one for its full guide.">
        <Choice label="Group" value={group} onChange={pick} items={items}><Seg label="Group" value={group} onChange={pick} items={items} /></Choice>
        <label className="search"><span className="sr">Search</span><input type="search" placeholder="Search civilizations" value={q} onChange={(e) => vt(() => setQ(e.target.value))} /></label>
      </Head>
    )}>
      <PagedGrid label="Civilizations" id={`${group}:${q}`} items={list} min={[158, 236]} row={[92, 112]} gap={10}
        render={(c, i) => <CivTile key={c.id} c={c} i={i} />} empty={<p className="empty">No civilization matches “{q}”.</p>} />
    </Screen>
  );
}

/** Our own 1–5 ratings (profiles.ts): army strength by age, economy and raiding. */
const POWER = (p: NonNullable<(typeof profileById)[string]>) =>
  [['Early', p.power[0]], ['Mid', p.power[1]], ['Late', p.power[2]], ['Eco', p.eco], ['Raid', p.mobility]] as const;

function CivTile({ c, i }: { c: Civ; i: number }) {
  const p = profileById[c.id];
  return (
    <Link to={`/aoe3de/civs/${c.id}`} className="ctile ctile-pow spot" data-rv style={{ '--i': i % 8, viewTransitionName: `civ-${c.id}` } as CSSProperties}>
      <Flag civ={c} className="flag-tile" />
      <span className="ctile-text"><b>{c.name}</b><small>{tagline(c)}</small></span>
      {p && (
        <span className="pow" aria-label={POWER(p).map(([l, v]) => `${l} ${v} of 5`).join(', ')}>
          {POWER(p).map(([l, v]) => (
            <span key={l}><small>{l}</small><i style={{ '--w': `${v * 20}%` } as CSSProperties} /></span>
          ))}
        </span>
      )}
    </Link>
  );
}

/* ======================= Civilization page ======================= */

const CIV_TABS = [
  { v: 'overview', label: 'Overview' },
  { v: 'units', label: 'Units' },
  { v: 'cards', label: 'Home City Cards' },
  { v: 'tree', label: 'Tech Tree' },
  { v: 'strategy', label: 'Strategy' },
] as const;
type CivTab = (typeof CIV_TABS)[number]['v'];

function CivPageView() {
  const { id = '' } = useParams();
  const civ = civById.get(id);
  const [params, setParams] = useSearchParams();
  const tab = (CIV_TABS.find((t) => t.v === params.get('tab'))?.v ?? 'overview') as CivTab;
  const navigate = useNavigate();
  if (!civ) return <NotFoundView />;
  const flag = resolveImage(civ.flag) ?? '';
  const setTab = (t: CivTab) => vt(() => setParams(t === 'overview' ? {} : { tab: t }, { replace: true }));
  const items = CIV_TABS.map((t) => ({ v: t.v, label: t.label }));

  return (
    <Screen className="civ-screen" head={(
      <>
        <section className="cbar" style={{ '--flag': `url("${flag}")` } as CSSProperties}>
          <div className="cbar-flag"><BannerCanvas flag={flag} name={civ.name} /></div>
          <div className="cbar-copy">
            <nav className="crumbs" aria-label="Breadcrumb"><Link to="/aoe3de/civs">Civilizations</Link><span aria-hidden="true">›</span><span>{civ.group}</span></nav>
            <h1 className="shead-t"><SplitTitle text={civ.name} /></h1>
            <p className="cbar-tag">{tagline(civ)}</p>
          </div>
          <dl className="cbar-meta">
            {civ.homeCity && <div><dt>Home City</dt><dd>{civ.homeCity}</dd></div>}
            {civ.personality && <div><dt>Leader</dt><dd>{civ.personality}</dd></div>}
          </dl>
          <label className="chero-vs">
            <span>Plan a 1v1 against</span>
            <select defaultValue="" onChange={(e) => e.target.value && navigate(`/aoe3de/1v1?you=${civ.id}&vs=${e.target.value}`)}>
              <option value="" disabled>Choose an opponent…</option>
              {civs.filter((c) => c.id !== civ.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        </section>
        <Choice label="Section" value={tab} onChange={setTab} items={items}><Seg label="Sections" className="seg-tabs" value={tab} onChange={setTab} items={items} /></Choice>
      </>
    )}>
      <Fragment key={tab}>
        {tab === 'overview' && <CivOverview civ={civ} />}
        {tab === 'units' && <CivUnits civ={civ} />}
        {tab === 'cards' && <CivCards civ={civ} />}
        {tab === 'tree' && <CivTree civ={civ} />}
        {tab === 'strategy' && <CivStrategy civ={civ} />}
      </Fragment>
    </Screen>
  );
}

function List({ items, cls = '' }: { items: string[]; cls?: string }) {
  return <ul className={`dl ${cls}`}>{items.map((s, i) => <li key={i} data-rv style={{ '--i': i } as CSSProperties}>{s}</li>)}</ul>;
}

function CivOverview({ civ }: { civ: Civ }) {
  const p = profileById[civ.id];
  return (
    <PagedFlow label="Overview" id="overview" col={330}>
      <>
        <article className="parch" data-rv>
          <h3 className="ph3">Civilization bonuses</h3>
          <List items={civ.bonuses} />
        </article>
        {civ.uniqueUnitsText.length > 0 && <article className="panel" data-rv><h3 className="ph3">Unique units</h3><List items={civ.uniqueUnitsText} /></article>}
        {civ.uniqueBuildingsText.length > 0 && <article className="panel" data-rv><h3 className="ph3">Unique buildings</h3><List items={civ.uniqueBuildingsText} /></article>}
        {civ.overview && <article className="panel prose" data-rv><h3 className="ph3">Overview</h3><RichText text={civ.overview} /></article>}
      </>
      {p && (
        <>
            <article className="panel tone-good" data-rv><h3 className="ph3"><span className="badge-good" aria-hidden="true">▲</span>Strengths</h3><List items={p.strengths} /></article>
            <article className="panel tone-bad" data-rv><h3 className="ph3"><span className="badge-bad" aria-hidden="true">▼</span>Weaknesses</h3><List items={p.weaknesses} /></article>
          <article className="panel" data-rv>
            <h3 className="ph3">Core army</h3>
            {([['Commerce Age', p.army.age2, 'II'], ['Fortress Age', p.army.age3, 'III'], ['Late game', p.army.late, 'IV+']] as const).map(([label, ids, n]) => (
              <div key={label} className="armyrow">
                <span className="armyrow-age"><span className="agegem">{n}</span>{label}</span>
                <div className="armyrow-units">
                  {ids.map((uid) => unitById.get(uid)).filter((u): u is Unit => !!u).map((u) => <UnitMini key={u.id} u={u} />)}
                </div>
              </div>
            ))}
          </article>
          {civ.revolutions.length > 0 && (
            <article className="panel" data-rv>
              <h3 className="ph3">Revolutions</h3>
              <div className="chips">{civ.revolutions.map((r) => <span key={r} className="chip">{r}</span>)}</div>
            </article>
          )}
        </>
      )}
    </PagedFlow>
  );
}

function CivUnits({ civ }: { civ: Civ }) {
  const [kind, setKind] = useState<'mil' | 'other'>('mil');
  const list = civ.units.map((id) => unitById.get(id)).filter((u): u is Unit => !!u);
  const of = (k: 'mil' | 'other') => list.filter((u) => isLandMilitary(u) === (k === 'mil'));
  const items = [{ v: 'mil' as const, label: 'Land military', n: of('mil').length }, { v: 'other' as const, label: 'Economy, navy & support', n: of('other').length }];
  const pick = (v: 'mil' | 'other') => vt(() => setKind(v));
  return (
    <>
      <div className="stools stools-in"><Choice label="Kind" value={kind} onChange={pick} items={items}><Seg label="Kind" value={kind} onChange={pick} items={items} /></Choice></div>
      <UnitGrid list={of(kind)} civ={civ.id} id={kind} />
    </>
  );
}

const UnitGrid = ({ list, civ, id }: { list: Unit[]; civ?: string; id: string }) => (
  <PagedGrid label="Units" id={id} items={list} min={[158, 140]} row={[52, 184]} gap={8}
    render={(u, i) => <UnitCard key={u.id} u={u} civ={civ} i={i} />} empty={<p className="empty">No unit matches.</p>} />
);

function CivCards({ civ }: { civ: Civ }) {
  const all = cardsByCiv[civ.id] ?? [];
  const [age, setAge] = useState(0);
  const [q, setQ] = useState('');
  const ages = [{ v: 0, label: 'All ages', n: all.length }, ...[1, 2, 3, 4, 5].map((a) => ({ v: a, label: `Age ${ROMAN[a - 1]}`, n: all.filter((c) => c.age === a).length }))];
  const pick = (v: number) => vt(() => setAge(v));
  const list = useMemo(() => all.filter((c) => (!age || c.age === age) && (!q || `${c.name} ${c.description}`.toLowerCase().includes(q.toLowerCase()))), [all, age, q]);
  return (
    <>
      <div className="stools stools-in">
        <Choice label="Age" value={age} onChange={pick} items={ages}><Seg label="Age" value={age} onChange={pick} items={ages} /></Choice>
        <label className="search"><span className="sr">Search cards</span><input type="search" placeholder="Search cards" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>
      <PagedGrid label="Home City cards" id={`${age}:${q}`} items={list} min={[158, 262]} row={[84, 122]} gap={10} empty={<p className="empty">No card matches.</p>}
        render={(c, i) => (
          <article key={c.id} className="hcc spot" title={c.description} data-rv style={{ '--i': i % 10 } as CSSProperties}>
            <span className="hcc-art"><Img src={c.icon} alt="" />{c.age ? <span className="agegem">{ROMAN[c.age - 1]}</span> : null}</span>
            <span className="hcc-body">
              <b>{cardLabel(c.name)}</b>
              <span className="hcc-tags">{cardTags(c).map((t) => <span key={t.label} className="chip chip-xs" title={t.title}>{t.label}</span>)}{c.tab && <small>{c.tab}</small>}</span>
              <span className="hcc-desc">{c.description}</span>
            </span>
          </article>
        )} />
    </>
  );
}

function CivTree({ civ }: { civ: Civ }) {
  const groups = civ.tree ?? [];
  const cats = [...new Set(groups.map((g) => g.category))];
  if (!groups.length) return <p className="empty">No tech tree for this civilization yet.</p>;
  return (
    <PagedFlow label="Tech tree" id="tree" col={300} gap={14}>
      {cats.map((cat) => (
        <Fragment key={cat}>
          <Orn as="h3">{cat}</Orn>
            {groups.filter((g) => g.category === cat).map((g, gi) => (
              <article key={gi} className="tnode panel" data-rv style={{ '--i': gi % 8 } as CSSProperties}>
                <header className="tnode-head"><Img src={g.icon} alt="" /><b>{g.label}</b><small>{g.items.length}</small></header>
                <div className="tnode-items">
                  {g.items.map((it, j) => {
                    const inner = <><Img src={it.icon} alt="" /><span>{it.label}</span></>;
                    return it.id && unitById.has(it.id)
                      ? <Link key={j} to={`/aoe3de/units/${it.id}`} className="titem unit" title={it.label}>{inner}</Link>
                      : <span key={j} className={`titem ${it.kind}`} title={it.label}>{inner}</span>;
                  })}
                </div>
              </article>
            ))}
        </Fragment>
      ))}
    </PagedFlow>
  );
}

function CivStrategy({ civ }: { civ: Civ }) {
  const p = profileById[civ.id];
  return (
    <PagedFlow label="Strategy" id="strategy" col={360}>
      {p && (
        <article className="panel strat" data-rv>
          <div className="strat-radar"><Radar values={[p.power[0], p.power[1], p.power[2], p.eco, p.mobility]} labels={['Commerce', 'Fortress', 'Late', 'Economy', 'Mobility']} /></div>
          <div className="strat-text">
            <h3 className="ph3">Competitive profile</h3>
            <p><b>Usual game plan.</b> {p.gameplan}</p>
            <p className="strat-open"><b>Preferred openings</b></p>
            <div className="chips">{p.openings.map((o, i) => <span key={o} className={`chip ${i === 0 ? 'chip-gold' : ''}`} title={OPENINGS[o].summary}>{OPENINGS[o].name}</span>)}</div>
          </div>
        </article>
      )}
      {civ.strategyIntro && <article className="parch prose" data-rv><RichText text={civ.strategyIntro} /></article>}
      {civ.strategy.length === 0 && <p className="empty">No strategy guide for this civilization yet.</p>}
      {civ.strategy.map((s, i) => (
        <article key={i} className="panel prose" data-rv>
          {s.level <= 2 ? <h3 className="ph3">{s.title}</h3> : <h4>{s.title}</h4>}
          <RichText text={s.text} />
        </article>
      ))}
    </PagedFlow>
  );
}

/* ======================= Units ======================= */

type SortKey = 'name' | 'cost' | 'hp' | 'dmg' | 'range' | 'speed';
const SORTS: { v: SortKey; label: string; f: (u: Unit) => number | string; dir: 1 | -1 }[] = [
  { v: 'name', label: 'Name', f: (u) => u.name, dir: 1 },
  { v: 'cost', label: 'Cost', f: (u) => Object.values(u.cost).reduce((a, b) => a + (b ?? 0), 0), dir: -1 },
  { v: 'hp', label: 'Hit points', f: (u) => u.hp ?? 0, dir: -1 },
  { v: 'dmg', label: 'Attack', f: mainDamage, dir: -1 },
  { v: 'range', label: 'Range', f: (u) => u.attacks.ranged?.range ?? 0, dir: -1 },
  { v: 'speed', label: 'Speed', f: (u) => u.speed ?? 0, dir: -1 },
];
const ROLES = Object.keys(ROLE_NAMES) as Role[];

function UnitsListView() {
  const [role, setRole] = useState<'all' | Role>('all');
  const [q, setQ] = useState('');
  const [civ, setCiv] = useState('');
  const [sort, setSort] = useState<SortKey>('name');
  const [land, setLand] = useState(true);
  const list = useMemo(() => {
    const s = SORTS.find((x) => x.v === sort)!;
    return units
      .filter((u) => (!land || isLandMilitary(u)) && (role === 'all' || (isLandMilitary(u) && roleOf(u) === role)))
      .filter((u) => (!civ || u.civs.includes(civ)) && (!q || u.name.toLowerCase().includes(q.toLowerCase())))
      .sort((a, b) => {
        const x = s.f(a), y = s.f(b);
        return typeof x === 'string' ? x.localeCompare(y as string) : ((x as number) - (y as number)) * s.dir || a.name.localeCompare(b.name);
      });
  }, [role, q, civ, sort, land]);
  const count = (r: 'all' | Role) => units.filter((u) => isLandMilitary(u) && (r === 'all' || roleOf(u) === r) && (!civ || u.civs.includes(civ))).length;
  const roles = [{ v: 'all' as const, label: 'Land military', n: count('all') }, ...ROLES.map((r) => ({ v: r, label: ROLE_NAMES[r], n: count(r) })),
    { v: 'every' as const, label: 'Every unit', n: units.filter((u) => !civ || u.civs.includes(civ)).length }];
  const kind = land ? role : 'every' as const;
  const pickRole = (v: 'all' | 'every' | Role) => vt(() => { setLand(v !== 'every'); setRole(v === 'every' ? 'all' : v); });
  return (
    <Screen head={(
      <Head title="Units" note={<><b>{list.length}</b> units. Open one to see what it beats.</>}>
        <div className="choice-wide"><Seg label="Role" value={kind} onChange={pickRole} items={roles} /></div>
        <div className="srow4">
          <Choice label="Role" value={kind} onChange={pickRole} items={roles}>{null}</Choice>
          <label className="search"><span className="sr">Search units</span><input type="search" placeholder="Search units" value={q} onChange={(e) => vt(() => setQ(e.target.value))} /></label>
          <label className="sel"><span className="sr">Civilization</span>
            <select value={civ} onChange={(e) => vt(() => setCiv(e.target.value))}>
              <option value="">All civilizations</option>
              {civs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="sel"><span className="sr">Sort by</span>
            <select value={sort} onChange={(e) => vt(() => setSort(e.target.value as SortKey))}>
              {SORTS.map((x) => <option key={x.v} value={x.v}>Sort: {x.label}</option>)}
            </select>
          </label>
        </div>
      </Head>
    )}>
      <UnitGrid list={list} civ={civ || undefined} id={[role, q, civ, sort, land].join(':')} />
    </Screen>
  );
}

/* ======================= Unit page ======================= */

function AttackCard({ label, a }: { label: string; a?: Attack }) {
  if (!a) return null;
  return (
    <article className="atk" data-rv>
      <header><small>{label}</small><b className="atk-dmg">{a.damage}</b><span>damage</span></header>
      <dl>
        {a.range ? <div><dt>Range</dt><dd>{a.range}</dd></div> : null}
        {a.rof ? <div><dt>Rate of fire</dt><dd>{a.rof}s</dd></div> : null}
      </dl>
      {a.multipliers.length > 0 && (
        <div className="mults">{a.multipliers.map((m, i) => <span key={i} className={`chip chip-xs ${m.x >= 1 ? 'up' : 'down'}`}>{m.x}× vs {m.vs.replace(/\*$/, '')}</span>)}</div>
      )}
    </article>
  );
}

function UnitPageView() {
  const { id = '' } = useParams();
  const u = unitById.get(id);
  const ranked = useMemo(() => {
    if (!u || !isLandMilitary(u)) return null;
    const others = units.filter((o) => o.id !== u.id && isLandMilitary(o) && o.hp).map((o) => ({ o, v: efficiency(u, o).value, r: efficiency(o, u).value }));
    return { good: [...others].sort((a, b) => b.v - a.v).slice(0, 6), weak: [...others].sort((a, b) => b.r - a.r).slice(0, 6) };
  }, [u]);
  if (!u) return <NotFoundView />;
  const mil = isLandMilitary(u);
  const siblings = mil ? units.filter((o) => isLandMilitary(o) && roleOf(o) === roleOf(u)).sort((a, b) => a.name.localeCompare(b.name)) : [];
  const at = siblings.findIndex((o) => o.id === u.id);
  const prev = at > 0 ? siblings[at - 1] : undefined, next = at >= 0 && at < siblings.length - 1 ? siblings[at + 1] : undefined;

  return (
    <Screen head={(
      <section className="ubar">
        <Portrait u={u} size="l" />
        <div className="cbar-copy">
          <nav className="crumbs" aria-label="Breadcrumb"><Link to="/aoe3de/units">Units</Link><span aria-hidden="true">›</span><span>{roleName(u)}</span></nav>
          <h1 className="shead-t"><SplitTitle text={u.name} /></h1>
          <p className="cbar-tag">{roleName(u)}{u.age ? ` · ${u.age}` : ''}</p>
        </div>
        <div className="ubar-cost">
          <Cost cost={u.cost} big />
          <span className="ubar-mini">{u.pop !== undefined && <span><Res k="pop" label />{u.pop}</span>}{u.trainTime !== undefined && <span><Res k="time" label />{u.trainTime}s</span>}</span>
        </div>
        {(prev || next) && (
          <nav className="ubar-nav" aria-label={`Other ${roleName(u).toLowerCase()} units`}>
            {prev ? <Link to={`/aoe3de/units/${prev.id}`} title={prev.name} aria-label={`Previous: ${prev.name}`}>‹ <Portrait u={prev} size="s" /></Link> : <span />}
            {next ? <Link to={`/aoe3de/units/${next.id}`} title={next.name} aria-label={`Next: ${next.name}`}><Portrait u={next} size="s" /> ›</Link> : <span />}
          </nav>
        )}
      </section>
    )}>
      <PagedFlow label={u.name} id="unit" col={320}>
          <article className="panel" data-rv>
            <h3 className="ph3">Stats</h3>
            <p className="small muted">Bars compare with the strongest land military unit.</p>
            {u.hp !== undefined && <Meter label="Hit points" value={u.hp} max={MAX.hp} />}
            {mainDamage(u) > 0 && <Meter label="Attack" value={mainDamage(u)} max={MAX.dmg} />}
            {u.attacks.ranged?.range ? <Meter label="Range" value={u.attacks.ranged.range} max={MAX.range} /> : null}
            {u.speed !== undefined && <Meter label="Speed" value={u.speed} max={MAX.speed} />}
            {u.los !== undefined && <Meter label="Line of sight" value={u.los} max={MAX.los} />}
            <div className="resists">
              {u.resist.hand !== undefined && <span className="shield"><b>{u.resist.hand}%</b><small>Melee resist</small></span>}
              {u.resist.ranged !== undefined && <span className="shield"><b>{u.resist.ranged}%</b><small>Ranged resist</small></span>}
              {u.resist.siege !== undefined && <span className="shield"><b>{u.resist.siege}%</b><small>Siege resist</small></span>}
            </div>
          </article>
          <AttackCard label="Ranged attack" a={u.attacks.ranged} />
          <AttackCard label="Melee attack" a={u.attacks.hand} />
          <AttackCard label="Siege attack" a={u.attacks.siege} />
          {(u.description || u.types.length > 0) && (
            <article className="panel" data-rv>
              <h3 className="ph3">About</h3>
              {u.description && <p className="quote">“{u.description}”</p>}
              <div className="chips">{u.types.map((t) => <span key={t} className="chip">{t}</span>)}</div>
              {u.ageByCiv && <p className="small muted">Different age for: {Object.entries(u.ageByCiv).map(([c, a]) => `${civById.get(c)?.name ?? c} (${a})`).join(', ')}</p>}
            </article>
          )}
          <article className="panel" data-rv>
            <h3 className="ph3">Available to</h3>
            <div className="flagrow">
              {u.civs.map((c) => civById.get(c)).filter((c): c is Civ => !!c).map((c) => (
                <Link key={c.id} to={`/aoe3de/civs/${c.id}`} className="flaglink" title={c.name}><Flag civ={c} className="flag-xs" />{c.name}</Link>
              ))}
            </div>
            {u.trainedAt.length > 0 && <p className="small"><b>Trained at:</b> {u.trainedAt.join(', ')}</p>}
          </article>
          {u.overview && <article className="panel prose" data-rv><h3 className="ph3">Overview</h3><RichText text={u.overview} /></article>}
        {ranked && (
          <>
            <article className="panel tone-good" data-rv>
              <h3 className="ph3"><span className="badge-good" aria-hidden="true">▲</span>Strong against</h3>
              <div className="minis">{ranked.good.map(({ o }) => <UnitMini key={o.id} u={o} sub={explain(u, o)} />)}</div>
            </article>
            <article className="panel tone-bad" data-rv>
              <h3 className="ph3"><span className="badge-bad" aria-hidden="true">▼</span>Weak against</h3>
              <div className="minis">{ranked.weak.map(({ o }) => <UnitMini key={o.id} u={o} sub={explain(o, u)} />)}</div>
            </article>
            <p className="small muted">Counters are estimated from base stats (damage, bonus multipliers, resists, hit points and cost). Upgrades and micro change real fights.</p>
          </>
        )}
      </PagedFlow>
    </Screen>
  );
}

/* ======================= Matchup Advisor ======================= */

const SIZES = [1, 2, 3, 4] as const;
const AGE_LABEL = { 1: 'Age I', 2: 'Age II', 3: 'Age III', 4: 'Age IV+' } as const;
const AGE_SUB = { 1: 'Exploration', 2: 'Commerce', 3: 'Fortress', 4: 'Industrial / Imperial' } as const;
const idList = (s: string | null, n: number) => {
  const a = (s ?? '').split(',');
  return Array.from({ length: n }, (_, i) => (civById.has(a[i]) ? a[i] : ''));
};
type Slot = { side: 'team' | 'enemy'; i: number };

function MatchupView() {
  const [params, setParams] = useSearchParams();
  const size = Math.min(4, Math.max(1, Number((params.get('mode') ?? '1')[0]) || 1));
  const you = idList(params.get('you'), 1)[0];
  const allies = idList(params.get('allies'), size - 1);
  const vs = idList(params.get('vs'), size);
  const team = [you, ...allies];
  const [sheet, setSheet] = useState<Slot | null>(null);

  const write = (n: number, t: string[], e: string[]) => {
    const next = new URLSearchParams();
    if (n > 1) next.set('mode', `${n}v${n}`);
    next.set('you', t[0] ?? '');
    if (n > 1) next.set('allies', t.slice(1, n).join(','));
    next.set('vs', e.slice(0, n).join(','));
    setParams(next, { replace: true });
  };
  const result = useMemo(() => (size === 1 && you && vs[0] ? analyzeMatchup(you, vs[0]) : null), [size, you, vs[0]]);
  const key = size > 1 ? `${team.join(',')}|${vs.join(',')}` : '';
  const teamResult = useMemo(() => {
    const [t, e] = key.split('|').map((x) => x.split(','));
    return key && t.every(Boolean) && e.every(Boolean) ? analyzeTeam(t, e) : null;
  }, [key]);

  const pick = (id: string) => {
    if (!sheet) return;
    const t = [...team], e = [...vs];
    (sheet.side === 'team' ? t : e)[sheet.i] = id;
    write(size, t, e);
    setSheet(null);
  };
  const label = (s: Slot) => (s.side === 'team' ? (s.i === 0 ? 'You' : `Ally ${s.i}`) : size === 1 ? 'Opponent' : `Enemy ${s.i + 1}`);
  const swap = () => vt(() => write(size, vs, team));

  const done = !!(result || teamResult);
  const sizes = SIZES.map((n) => ({ v: n, label: `${n}v${n}` }));
  const setSize = (n: (typeof SIZES)[number]) => vt(() => write(n, team, vs));

  return (
    <Screen className={`mu-screen ${done ? 'mu-done' : ''}`} head={(
      <>
        <header className="shead"><h1 className="shead-t"><SplitTitle text="Matchup Advisor" /></h1><Seg label="Game size" value={size as (typeof SIZES)[number]} onChange={setSize} items={sizes} /></header>
        {!done && <p className="mu-lead">{size === 1 ? 'Pick your civilization and your opponent’s to get a game plan, an army, a deck and both sides’ strengths and weaknesses.'
          : 'Pick every civilization on both teams to get your role, a game plan, an army and a deck that fit your allies, and who answers each enemy unit.'}</p>}
        <section className={`duel ${size > 1 ? 'duel-team' : ''}`} data-rv>
          <div className="duel-side">
            {team.map((id, i) => <SlotButton key={i} id={id} who={label({ side: 'team', i })} big={size === 1 && !done} onClick={() => setSheet({ side: 'team', i })} />)}
          </div>
          <div className="duel-mid">
            <button type="button" className="seal seal-lg" onClick={swap} disabled={!you && !vs[0]} title="Swap sides" aria-label="Swap sides">VS</button>
          </div>
          <div className="duel-side right">
            {vs.map((id, i) => <SlotButton key={i} id={id} who={label({ side: 'enemy', i })} big={size === 1 && !done} onClick={() => setSheet({ side: 'enemy', i })} />)}
          </div>
        </section>
      </>
    )}>
      {result && <Result r={result} key={`${you}-${vs[0]}`} />}
      {teamResult && <TeamView r={teamResult} key={key} />}
      {sheet && <CivSheet title={`Choose a civilization: ${label(sheet)}`} value={(sheet.side === 'team' ? team : vs)[sheet.i]} onPick={pick} onClose={() => setSheet(null)} />}
    </Screen>
  );
}

/** The matchup's sections as tabs, each one paged. */
function Tabs({ tabs }: { tabs: { v: string; label: string; body: ReactNode }[] }) {
  const [tab, setTab] = useState(tabs[0].v);
  const go = (v: string) => vt(() => setTab(v));
  return (
    <>
      <div className="stools stools-in"><Choice label="Section" value={tab} onChange={go} items={tabs}><Seg label="Sections" className="seg-tabs" value={tab} onChange={go} items={tabs} /></Choice></div>
      <Fragment key={tab}>{tabs.find((t) => t.v === tab)?.body}</Fragment>
    </>
  );
}

function SlotButton({ id, who, big, onClick }: { id: string; who: string; big?: boolean; onClick: () => void }) {
  const civ = civById.get(id);
  return (
    <button type="button" className={`slot spot ${big ? 'slot-big' : ''} ${civ ? '' : 'empty'}`} onClick={onClick}>
      {civ ? <Flag civ={civ} className={big ? 'flag-lg' : 'flag-sm'} /> : <span className="slot-blank" aria-hidden="true">+</span>}
      <span className="slot-text"><small>{who}</small><b>{civ ? civ.name : 'Choose…'}</b>{big && civ && <em>{profileById[civ.id]?.identity}</em>}</span>
    </button>
  );
}

function CivSheet({ title, value, onPick, onClose }: { title: string; value: string; onPick: (id: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState('');
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} className="dlg sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="dlg-in sheet-in">
        <button className="dlg-x" onClick={onClose} aria-label="Close">×</button>
        <h2 className="sheet-t">{title}</h2>
        <label className="search"><span className="sr">Search</span><input type="search" autoFocus placeholder="Search civilizations" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <PagedGrid label="Civilizations" id={`sheet:${q}`} min={[140, 176]} row={56} gap={8}
          items={CIV_GROUPS.flatMap((g) => civs.filter((c) => c.group === g)).filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()))}
          empty={<p className="empty">No civilization matches.</p>}
          render={(c) => (
            <button key={c.id} type="button" className={`pickciv spot ${c.id === value ? 'on' : ''}`} onClick={() => onPick(c.id)}>
              <Flag civ={c} className="flag-sm" /><span>{c.name}</span>
            </button>
          )} />
      </div>
    </dialog>
  );
}

function Verdict({ favor, label, left, right }: { favor: number; label: string; left: ReactNode; right: ReactNode }) {
  const pct = Math.round(50 + favor * 40);
  return (
    <div className="verdict">
      <div className="verdict-sides"><span>{left}</span><span>{right}</span></div>
      <p className={`verdict-l ${favor > 0.08 ? 'up' : favor < -0.08 ? 'down' : 'even'}`}>{label}</p>
      <div className="favor" title={`Estimated edge: ${pct}%`}><i style={{ '--w': `${pct}%` } as CSSProperties} /><span className="favor-tick" /></div>
      <p className="small muted center">Estimated edge {pct}% · {100 - pct}%</p>
    </div>
  );
}

function Result({ r }: { r: MatchupResult }) {
  return (
    <Tabs tabs={[
      { v: 'plan', label: 'Game plan', body: (
        <PagedFlow label="Game plan" id="plan" col={340}>
          <section className="clash" data-rv>
            <ClashCanvas left={resolveImage(r.you.flag) ?? ''} right={resolveImage(r.opp.flag) ?? ''} favor={r.favor} />
            <Verdict favor={r.favor} label={r.favorLabel} left={<Link to={`/aoe3de/civs/${r.you.id}`}>{r.you.name}</Link>} right={<Link to={`/aoe3de/civs/${r.opp.id}`}>{r.opp.name}</Link>} />
          </section>
          <Strategy eyebrow="Recommended strategy" name={r.openingName} summary={OPENINGS[r.opening].summary} why={r.openingWhy} plan={r.plan}
            watch={<><b>What the {r.opp.name} usually do.</b> {r.watchOut}</>} />
        </PagedFlow>
      ) },
      { v: 'army', label: 'Army', body: (
        <PagedFlow label="Army" id="army" col={340}>
          <ArmyPanel title="Commerce Age" age="II" picks={r.army.age2} />
          <ArmyPanel title="Fortress Age" age="III" picks={r.army.age3} />
          {r.threats.length > 0 && (
            <article className="panel" data-rv>
              <h3 className="ph3">Their counters to watch for</h3>
              <div className="threats">
                {r.threats.map((t) => (
                  <div key={t.unit.id + t.vs.id} className="threat">
                    <UnitMini u={t.unit} sub={t.reason} /><span className="threat-arrow">beats your</span><UnitMini u={t.vs} />
                  </div>
                ))}
              </div>
            </article>
          )}
        </PagedFlow>
      ) },
      { v: 'edges', label: 'Strengths & weaknesses', body: (
        <PagedFlow label="Strengths and weaknesses" id="edges" col={320}>
          <article className="panel tone-good" data-rv><h3 className="ph3">Your advantages</h3><List items={r.yourAdvantages} /></article>
          <article className="panel tone-bad" data-rv><h3 className="ph3">Their advantages</h3><List items={r.oppAdvantages} /></article>
          <article className="panel tone-warn" data-rv><h3 className="ph3">Their weaknesses</h3><List items={r.oppWeaknesses} /></article>
          <article className="panel tone-warn" data-rv><h3 className="ph3">How to exploit them</h3><List items={r.oppP.exploit} /></article>
        </PagedFlow>
      ) },
      { v: 'deck', label: 'Deck', body: <DeckView deck={r.deck} note={<>★ marks a core card for the {r.you.name}; the rest fit this army and opening.</>} /> },
      { v: 'matrix', label: 'Unit matrix', body: <Matrix m={r.matrix} /> },
    ]} />
  );
}

function Strategy({ eyebrow, name, summary, why, plan, watch }: { eyebrow: string; name: string; summary: string; why: string; plan: { phase: string; text: string }[]; watch: ReactNode }) {
  return (
    <section className="strategy parch" data-rv>
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="strategy-t">{name}</h2>
      <p className="strategy-sum">{summary}</p>
      <p><b>Why.</b> {cap(why)}</p>
      <ol className="plan">
        {plan.map((s, i) => (
          <li key={i} data-rv style={{ '--i': i } as CSSProperties}><span className="plan-phase">{s.phase}</span><span>{s.text}</span></li>
        ))}
      </ol>
      <p className="watch">{watch}</p>
    </section>
  );
}

function ArmyPanel({ title, age, picks }: { title: string; age: string; picks: ArmyPick[] }) {
  return (
    <article className="panel army" data-rv>
      <h3 className="ph3"><span className="agegem">{age}</span>{title}</h3>
      <div className="mix" aria-hidden="true">{picks.map((p, i) => <i key={p.unit.id} className={`mix-${i}`} style={{ '--w': `${p.share}%` } as CSSProperties} />)}</div>
      <div className="picks">
        {picks.map((p, i) => (
          <div key={p.unit.id} className="pick">
            <span className={`ring mix-${i}`} style={{ '--p': p.share } as CSSProperties}><b>{p.share}%</b></span>
            <UnitMini u={p.unit} sub={p.role} />
            <span className="pick-why">{p.reason}</span>
          </div>
        ))}
      </div>
    </article>
  );
}

function DeckView({ deck, note }: { deck: Deck; note: ReactNode }) {
  const cards = ([1, 2, 3, 4] as const).flatMap((a) => deck.byAge[a].map((c) => ({ ...c, a })));
  return (
    <>
      <p className="tabnote"><b>{deck.size} cards.</b> {note}</p>
      <PagedGrid label="Deck" id="deck" items={cards} min={[158, 230]} row={[74, 78]} gap={8} maxCols={5}
        render={({ card, key, why, a }, i) => (
          <div key={card.id} className={`dcard spot ${key ? 'key' : ''}`} title={card.description} data-rv style={{ '--i': i } as CSSProperties}>
            <span className="dcard-art"><Img src={card.icon} alt="" /><span className="agegem" title={`${AGE_LABEL[a]} · ${AGE_SUB[a]}`}>{ROMAN[a - 1]}{a === 4 ? '+' : ''}</span></span>
            <span><b>{key && <span className="star" aria-label="Core card">★</span>}{cardLabel(card.name)}{isTeamCard(card) && <span className="chip chip-xs">Team</span>}</b><small>{why}</small></span>
          </div>
        )} />
    </>
  );
}

function heat(v: number) {
  const t = Math.max(-1, Math.min(1, Math.log(v) / Math.log(2.5)));
  return t >= 0 ? `rgba(111, 168, 84, ${0.14 + t * 0.6})` : `rgba(196, 74, 52, ${0.14 - t * 0.6})`;
}

/** Unit against unit. It shows as many rows and columns as fit; the rest are on the next pages. */
function Matrix({ m }: { m: MatrixData }) {
  const [all, setAll] = useState(false);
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
  const g = all ? m.all : m;
  const extra = m.all.mine.length + m.all.theirs.length - m.mine.length - m.theirs.length;
  const picked = new Set([...m.mine, ...m.theirs].map((u) => u.id));
  const rec = (u: Unit) => (all && picked.has(u.id) ? 'rec' : '');
  const small = size.w < 700;
  const nc = Math.max(1, Math.floor((size.w - (small ? 104 : 190)) / (small ? 50 : 76))), nr = Math.max(1, Math.floor((size.h - (small ? 62 : 76)) / 46));
  const cp = Math.max(1, Math.ceil(g.theirs.length / nc)), rp = Math.max(1, Math.ceil(g.mine.length / nr));
  const c = Math.min(at.c, cp - 1), r = Math.min(at.r, rp - 1);
  const cols = g.theirs.slice(c * nc, (c + 1) * nc), rows = g.mine.slice(r * nr, (r + 1) * nr);
  const step = (what: string, i: number, n: number, set: (i: number) => void) => n > 1 && (
    <span className="mxstep">
      <button type="button" className="pgbtn" disabled={!i} onClick={() => set(i - 1)} aria-label={`Previous: ${what}`}>‹</button>
      <span>{what} {i + 1}/{n}</span>
      <button type="button" className="pgbtn" disabled={i >= n - 1} onClick={() => set(i + 1)} aria-label={`Next: ${what}`}>›</button>
    </span>
  );
  return (
    <>
      <div className="tabnote matrix-head">
        <span>Your units (rows) against theirs, at equal cost. Above 1.0, yours wins.</span>
        {extra > 0 && <label className="switch"><input type="checkbox" checked={all} onChange={(e) => { setAt({ r: 0, c: 0 }); setAll(e.target.checked); }} /><i aria-hidden="true" /><span>All units</span></label>}
      </div>
      <div className="pgbox" ref={box}>
        {size.w > 0 && (
          <table className="matrix">
            <thead><tr><th />{cols.map((t) => <th key={t.id} className={rec(t)} title={t.name}><Link to={`/aoe3de/units/${t.id}`}><Portrait u={t} size="s" /><small>{t.name}</small></Link></th>)}</tr></thead>
            <tbody>
              {rows.map((u, i) => (
                <tr key={u.id}>
                  <th className={`rowh ${rec(u)}`}><Portrait u={u} size="s" /><span>{u.name}</span></th>
                  {cols.map((t, j) => { const v = g.values[r * nr + i][c * nc + j]; return <td key={t.id} style={{ background: heat(v) }}>{v.toFixed(2)}</td>; })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="pgbar">{step('Yours', r, rp, (i) => setAt({ r: i, c }))}{step('Theirs', c, cp, (i) => setAt({ r, c: i }))}</div>
    </>
  );
}

function TeamView({ r }: { r: TeamResult }) {
  const you = r.team[0], facing = r.enemies[0];
  const names = (ms: TeamMember[]) => ms.map((m) => m.civ.name).join(' · ');
  return (
    <Tabs tabs={[
      { v: 'plan', label: 'Game plan', body: (
        <PagedFlow label="Game plan" id="tplan" col={340}>
          <section className="clash" data-rv>
            <ClashCanvas left={resolveImage(you.civ.flag) ?? ''} right={resolveImage(facing.civ.flag) ?? ''} favor={r.favor} />
            <Verdict favor={r.favor} label={r.favorLabel} left={names(r.team)} right={names(r.enemies)} />
          </section>
          <Strategy eyebrow={`Your role · ${TEAM_ROLES[you.role].name}`} name={r.openingName} summary={OPENINGS[r.opening].summary} why={r.openingWhy} plan={r.plan}
            watch={<><b>What the {facing.civ.name} across from you usually do.</b> {facing.p.gameplan}</>} />
        </PagedFlow>
      ) },
      { v: 'army', label: 'Your army', body: (
        <PagedFlow label="Your army" id="tarmy" col={340}>
          <ArmyPanel title="Commerce Age" age="II" picks={you.army.age2} />
          <ArmyPanel title="Fortress Age" age="III" picks={you.army.age3} />
        </PagedFlow>
      ) },
      { v: 'teams', label: 'Teams', body: (
        <PagedFlow label="Teams" id="teams" col={340}>
          {r.team.map((m, i) => <article key={`t${i}`} className="panel tone-good" data-rv><Member m={m} you={i === 0} /></article>)}
          {r.enemies.map((m, i) => <article key={`e${i}`} className="panel tone-bad" data-rv><Member m={m} enemy /></article>)}
          <article className="panel tone-good" data-rv><h3 className="ph3">Your team’s advantages</h3>{r.teamAdvantages.length ? <List items={r.teamAdvantages} /> : <p className="small muted">No clear edge on our ratings.</p>}</article>
          <article className="panel tone-bad" data-rv><h3 className="ph3">Enemy team’s advantages</h3>{r.enemyAdvantages.length ? <List items={r.enemyAdvantages} /> : <p className="small muted">No clear edge on our ratings.</p>}</article>
        </PagedFlow>
      ) },
      { v: 'cover', label: 'Who answers what', body: (
        <PagedFlow label="Who answers what" id="cover" col={360}>
          <p className="small muted">Each unit in the enemy Fortress Age armies, and the units on your team that win an equal-resource fight against it.</p>
          {r.coverage.map((c) => (
            <div key={c.unit.id} className="cover-row">
              <UnitMini u={c.unit} sub={c.owners.map((o) => o.name).join(', ')} />
              <div className="cover-ans">
                {c.answers.length ? c.answers.map((a) => (
                  <span key={a.who.id + a.unit.id} className="ans" title={a.why}><Portrait u={a.unit} size="s" /><span><b>{a.unit.name}</b><small>{a.who.name} · {a.value.toFixed(2)}×</small></span></span>
                )) : <span className="bad-text">Nobody on your team trades cost-efficiently into it: avoid even fights.</span>}
              </div>
            </div>
          ))}
        </PagedFlow>
      ) },
      { v: 'deck', label: 'Deck', body: <DeckView deck={r.deck} note={<>★ marks a core card for the {you.civ.name}. Team cards also help your allies.</>} /> },
      { v: 'matrix', label: 'Unit matrix', body: <Matrix m={r.matrix} /> },
    ]} />
  );
}

function Member({ m, you, enemy }: { m: TeamMember; you?: boolean; enemy?: boolean }) {
  return (
    <div className="member">
      <div className="member-head">
        <Flag civ={m.civ} className="flag-xs" />
        <Link to={`/aoe3de/civs/${m.civ.id}`}><b>{m.civ.name}</b></Link>
        {you && <span className="chip chip-xs chip-gold">You</span>}
        <span className="chip chip-xs">{TEAM_ROLES[m.role].name}</span>
      </div>
      <p className="small muted">{cap(m.roleWhy)} · faces the {m.facing.name}</p>
      <div className="member-army">
        {[...m.army.age2, ...m.army.age3].filter((p, i, a) => a.findIndex((x) => x.unit.id === p.unit.id) === i).map((p) => (
          <Link key={p.unit.id} to={`/aoe3de/units/${p.unit.id}`} title={p.unit.name}><Portrait u={p.unit} size="s" /></Link>
        ))}
      </div>
      {enemy && (
        <details className="member-more">
          <summary>What they do and how to beat them</summary>
          <p className="small">{m.p.gameplan}</p>
          <List items={[...m.p.weaknesses, ...m.p.exploit]} />
        </details>
      )}
    </div>
  );
}

/* ======================= 404 ======================= */

function NotFoundView() {
  return (
    <div className="wrap nf">
      <p className="eyebrow">Off the map</p>
      <h1 className="ph-title">Uncharted territory</h1>
      <p className="lead">This page is not on our charts.</p>
      <Link to="/aoe3de" className="btn btn-leather">Back to the overview</Link>
    </div>
  );
}

/* ---------- routes ---------- */

export function Hub() {
  return <A3Page hero><HubView /></A3Page>;
}
export function CivList() {
  return <A3Page title="Civilizations"><CivListView /></A3Page>;
}
export function CivPage() {
  const { id = '' } = useParams();
  return <A3Page title={civById.get(id)?.name ?? 'Not found'}><CivPageView key={id} /></A3Page>;
}
export function UnitsList() {
  return <A3Page title="Units"><UnitsListView /></A3Page>;
}
export function UnitPage() {
  const { id = '' } = useParams();
  return <A3Page title={unitById.get(id)?.name ?? 'Not found'}><UnitPageView key={id} /></A3Page>;
}
export function Matchup() {
  return <A3Page title="Matchup Advisor"><MatchupView /></A3Page>;
}
