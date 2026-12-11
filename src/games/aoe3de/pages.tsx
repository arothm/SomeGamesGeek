/* Every Age of Empires III page: overview, civilizations, units and the Matchup Advisor. Each page is wrapped in A3Page,
   which scopes the theme's page styles (.a3), runs the scroll reveals and sets the tab title. */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { resolveImage } from '../../components/Img';
import RichText from '../../components/RichText';
import { CIV_GROUPS, civById, civs, isLandMilitary, meta, unitById, units } from './data';
import { cardLabel, cardsByCiv, cardTags, isTeamCard } from './cards';
import { OPENINGS, profileById } from './profiles';
import { efficiency, explain, roleOf, ROLE_NAMES, type Role } from './engine/counters';
import { analyzeMatchup, type ArmyPick, type MatchupResult, type MatrixData } from './engine/matchup';
import { analyzeTeam, TEAM_ROLES, type TeamMember, type TeamResult } from './engine/team';
import type { Deck } from './engine/deck';
import type { Civ, Unit, Attack } from './types';
import {
  BannerCanvas, cap, ClashCanvas, Cost, CountUp, Flag, FlagRingHero, Img, MAX, mainDamage, Meter, Orn, PageHead, Portrait,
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
  const ways = useRef<HTMLDivElement>(null);

  return (
    <>
      <section className="hero">
        <div className="hero-stage"><FlagRingHero civs={ring} onFront={setFront} /></div>
        <div className="hero-veil" aria-hidden="true" />
        <div className="hero-copy">
          <p className="eyebrow hero-eyebrow">Definitive Edition · Field guide &amp; Matchup Advisor</p>
          <h1 className="hero-title"><SplitTitle text="Age of Empires III" /></h1>
          <p className="hero-sub">Definitive Edition</p>
          <p className="lead">Every civilization, unit and Home City card, and an advisor that plans your next game against any civilization.</p>
          <div className="actions">
            <Link className="btn btn-leather btn-lg" to="/aoe3de/1v1">Plan a matchup</Link>
            <Link className="btn btn-ghost btn-lg" to="/aoe3de/civs">Browse civilizations</Link>
          </div>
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
        <button type="button" className="hero-scroll" aria-label="Scroll down" onClick={() => ways.current?.scrollIntoView({ behavior: 'smooth' })}><i /></button>
      </section>

      <div className="wrap" ref={ways}>
        <section className="ways">
          <WayCard to="/aoe3de/civs" title="Civilizations" n={counts.civs} text="Bonuses, units, Home City decks, tech trees and strategy for every civilization." art={
            <span className="way-flags">{civs.slice(0, 5).map((c) => <Flag key={c.id} civ={c} className="flag-md" />)}</span>} i={0} />
          <WayCard to="/aoe3de/units" title="Units" n={counts.units} text="Full stats, bonus damage, and what each unit beats or loses to." art={
            <span className="way-ports">{['musketeer', 'hussar', 'falconet', 'grenadier', 'uhlan'].map((id) => { const u = unitById.get(id); return u ? <Portrait key={id} u={u} /> : null; })}</span>} i={1} />
          <WayCard to="/aoe3de/1v1" title="Matchup Advisor" text="Pick two civilizations: get a game plan, an army, a deck and the full unit matrix." art={
            <span className="way-duel"><Flag civ={civById.get('british')} className="flag-md" /><span className="seal">VS</span><Flag civ={civById.get('french')} className="flag-md" /></span>} i={2} />
        </section>
      </div>


      <div className="wrap">
        {CIV_GROUPS.map((g) => {
          const list = civs.filter((c) => c.group === g);
          if (!list.length) return null;
          return (
            <section key={g} className="group">
              <Orn>{g === 'Federal American' ? 'Federal' : g} civilizations</Orn>
              <div className="ctiles">
                {list.map((c, i) => (
                  <Link key={c.id} to={`/aoe3de/civs/${c.id}`} className="ctile spot" data-rv style={{ '--i': i } as CSSProperties}>
                    <Flag civ={c} className="flag-tile" />
                    <span className="ctile-text"><b>{c.name}</b><small>{tagline(c)}</small></span>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}

        <DeckShowcase />

        <AdvisorTeaser />
      </div>
    </>
  );
}

function WayCard({ to, title, n, text, art, i }: { to: string; title: string; n?: number; text: string; art: ReactNode; i: number }) {
  return (
    <Link to={to} className="way spot tilt" data-rv style={{ '--i': i } as CSSProperties}>
      <span className="way-art" aria-hidden="true">{art}</span>
      <span className="way-body">
        {n !== undefined && <span className="way-n"><CountUp to={n} /></span>}
        <b>{title}</b>
        <span>{text}</span>
        <span className="way-go">Open <span aria-hidden="true">→</span></span>
      </span>
    </Link>
  );
}

function DeckShowcase() {
  const civ = civById.get('british')!;
  const hand = useMemo(() => {
    const all = cardsByCiv[civ.id] ?? [];
    const out = [1, 2, 3, 4, 5].map((a) => all.find((c) => c.age === a && c.icon)).filter(Boolean) as typeof all;
    return out.concat(all.filter((c) => c.icon && !out.includes(c)).slice(0, 7 - out.length));
  }, [civ.id]);
  return (
    <section className="deckshow">
      <div className="deckshow-text" data-rv>
        <p className="eyebrow">Home City</p>
        <h2 className="h-gold"><CountUp to={counts.cards} dur={1800} /> Home City cards</h2>
        <p>Every civilization's deck, card by card, with the age it unlocks in and what it does. The Matchup Advisor builds a deck for each game from these.</p>
        <Link to={`/aoe3de/civs/${civ.id}?tab=cards`} className="btn btn-ghost">See the {civ.name} deck</Link>
      </div>
      <div className="fan" data-rv>
        {hand.map((c, i) => (
          <div key={c.id} className="fan-card" style={{ '--k': i - (hand.length - 1) / 2 } as CSSProperties} title={c.description}>
            <Img src={c.icon} alt="" />
            <b>{cardLabel(c.name)}</b>
            {c.age ? <span className="agegem">{ROMAN[c.age - 1]}</span> : null}
          </div>
        ))}
      </div>
    </section>
  );
}

function AdvisorTeaser() {
  const [a, setA] = useState('british');
  const [b, setB] = useState('ottomans');
  const navigate = useNavigate();
  return (
    <section className="teaser" data-rv>
      <div className="teaser-in">
        <p className="eyebrow">Matchup Advisor</p>
        <h2 className="h-gold">Who are you facing?</h2>
        <div className="teaser-pick">
          <MiniCivSelect value={a} onChange={setA} label="You play" />
          <span className="seal">VS</span>
          <MiniCivSelect value={b} onChange={setB} label="They play" />
        </div>
        <button className="btn btn-leather btn-lg" onClick={() => navigate(`/aoe3de/1v1?you=${a}&vs=${b}`)}>Plan this matchup</button>
      </div>
    </section>
  );
}

function MiniCivSelect({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const civ = civById.get(value);
  return (
    <label className="mcs">
      <span className="mcs-l">{label}</span>
      <Flag civ={civ} className="flag-md" />
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {civs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </label>
  );
}

/* ======================= Civilizations ======================= */

function CivListView() {
  const [group, setGroup] = useState<string>('All');
  const [q, setQ] = useState('');
  const groups = CIV_GROUPS.filter((g) => civs.some((c) => c.group === g));
  const list = civs.filter((c) => (group === 'All' || c.group === group) && (!q || c.name.toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="wrap">
      <PageHead eyebrow="Age of Empires III" title="Civilizations" lead={`${civs.length} civilizations, each with its own bonuses, units, Home City deck and way to win.`} />
      <div className="toolbar" data-rv>
        <Seg label="Group" value={group} onChange={(v) => vt(() => setGroup(v))}
          items={[{ v: 'All', label: 'All', n: civs.length }, ...groups.map((g) => ({ v: g, label: g, n: civs.filter((c) => c.group === g).length }))]} />
        <label className="search"><span className="sr">Search</span><input type="search" placeholder="Search civilizations" value={q} onChange={(e) => vt(() => setQ(e.target.value))} /></label>
      </div>
      <div className="banners">
        {list.map((c, i) => <CivBanner key={c.id} c={c} i={i} />)}
      </div>
      {!list.length && <p className="empty">No civilization matches “{q}”.</p>}
    </div>
  );
}

function CivBanner({ c, i }: { c: Civ; i: number }) {
  const p = profileById[c.id];
  return (
    <Link to={`/aoe3de/civs/${c.id}`} className="banner" data-rv style={{ '--i': i % 8, viewTransitionName: `civ-${c.id}` } as CSSProperties}>
      <span className="banner-rod" aria-hidden="true" />
      <span className="banner-cloth spot">
        <Flag civ={c} className="banner-flag" />
        <span className="banner-body">
          <small>{c.group}</small>
          <b>{c.name}</b>
          <span className="banner-id">{tagline(c)}</span>
          {p && (
            <span className="banner-pow">
              {([['Early', p.power[0]], ['Mid', p.power[1]], ['Late', p.power[2]], ['Eco', p.eco], ['Raid', p.mobility]] as const).map(([l, v]) => (
                <span key={l} title={`${l}: ${v} of 5`}><i style={{ '--h': `${v * 20}%` } as CSSProperties} /><small>{l}</small></span>
              ))}
            </span>
          )}
        </span>
      </span>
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
  const tabsRef = useRef<HTMLDivElement>(null);
  if (!civ) return <NotFoundView />;
  const flag = resolveImage(civ.flag) ?? '';
  const setTab = (t: CivTab) => {
    vt(() => setParams(t === 'overview' ? {} : { tab: t }, { replace: true }));
    const top = tabsRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 60) tabsRef.current?.scrollIntoView({ behavior: 'smooth' });
  };
  const nCards = cardsByCiv[civ.id]?.length ?? 0;

  return (
    <>
      <section className="chero" style={{ '--flag': `url("${flag}")` } as CSSProperties}>
        <div className="chero-bg" aria-hidden="true" />
        <div className="wrap chero-in">
          <div className="chero-copy">
            <nav className="crumbs" aria-label="Breadcrumb"><Link to="/aoe3de/civs">Civilizations</Link><span aria-hidden="true">›</span><span>{civ.group}</span></nav>
            <h1 className="chero-title"><SplitTitle text={civ.name} /></h1>
            <p className="lead">{tagline(civ)}</p>
            <dl className="chero-meta">
              {civ.homeCity && <div><dt>Home City</dt><dd>{civ.homeCity}</dd></div>}
              {civ.personality && <div><dt>Leader</dt><dd>{civ.personality}</dd></div>}
              {civ.architecture && <div><dt>Architecture</dt><dd>{civ.architecture}</dd></div>}
            </dl>
            <label className="chero-vs">
              <span>Plan a 1v1 against</span>
              <select defaultValue="" onChange={(e) => e.target.value && navigate(`/aoe3de/1v1?you=${civ.id}&vs=${e.target.value}`)}>
                <option value="" disabled>Choose an opponent…</option>
                {civs.filter((c) => c.id !== civ.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          </div>
          <div className="chero-flag"><BannerCanvas flag={flag} name={civ.name} /></div>
        </div>
        <div className="wrap">
          <dl className="cstats">
            <div><dt>Units</dt><dd><CountUp to={civ.units.length} /></dd></div>
            <div><dt>Home City cards</dt><dd><CountUp to={nCards} /></dd></div>
            <div><dt>Buildings</dt><dd><CountUp to={civ.buildings.length} /></dd></div>
            <div><dt>Bonuses</dt><dd><CountUp to={civ.bonuses.length} /></dd></div>
          </dl>
        </div>
      </section>

      <div className="ctabs" ref={tabsRef}>
        <div className="wrap"><Seg label="Sections" className="seg-tabs" value={tab} onChange={setTab} items={CIV_TABS.map((t) => ({ v: t.v, label: t.label }))} /></div>
      </div>

      <div className="wrap tabpane" key={tab}>
        {tab === 'overview' && <CivOverview civ={civ} />}
        {tab === 'units' && <CivUnits civ={civ} />}
        {tab === 'cards' && <CivCards civ={civ} />}
        {tab === 'tree' && <CivTree civ={civ} />}
        {tab === 'strategy' && <CivStrategy civ={civ} />}
      </div>
    </>
  );
}

function List({ items, cls = '' }: { items: string[]; cls?: string }) {
  return <ul className={`dl ${cls}`}>{items.map((s, i) => <li key={i} data-rv style={{ '--i': i } as CSSProperties}>{s}</li>)}</ul>;
}

function CivOverview({ civ }: { civ: Civ }) {
  const p = profileById[civ.id];
  return (
    <div className="cols">
      <div className="stack">
        <article className="parch" data-rv>
          <h3 className="ph3">Civilization bonuses</h3>
          <List items={civ.bonuses} />
        </article>
        {civ.uniqueUnitsText.length > 0 && <article className="panel" data-rv><h3 className="ph3">Unique units</h3><List items={civ.uniqueUnitsText} /></article>}
        {civ.uniqueBuildingsText.length > 0 && <article className="panel" data-rv><h3 className="ph3">Unique buildings</h3><List items={civ.uniqueBuildingsText} /></article>}
        {civ.overview && <article className="panel prose" data-rv><h3 className="ph3">Overview</h3><RichText text={civ.overview} /></article>}
      </div>
      {p && (
        <div className="stack">
          <div className="duo">
            <article className="panel tone-good" data-rv><h3 className="ph3"><span className="badge-good" aria-hidden="true">▲</span>Strengths</h3><List items={p.strengths} /></article>
            <article className="panel tone-bad" data-rv><h3 className="ph3"><span className="badge-bad" aria-hidden="true">▼</span>Weaknesses</h3><List items={p.weaknesses} /></article>
          </div>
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
        </div>
      )}
    </div>
  );
}

function CivUnits({ civ }: { civ: Civ }) {
  const list = civ.units.map((id) => unitById.get(id)).filter((u): u is Unit => !!u);
  const mil = list.filter(isLandMilitary);
  const other = list.filter((u) => !isLandMilitary(u));
  return (
    <>
      <Orn as="h3">Land military · {mil.length}</Orn>
      <div className="ugrid">{mil.map((u, i) => <UnitCard key={u.id} u={u} civ={civ.id} i={i} />)}</div>
      <Orn as="h3">Economic, naval &amp; support · {other.length}</Orn>
      <div className="ugrid">{other.map((u, i) => <UnitCard key={u.id} u={u} civ={civ.id} i={i} />)}</div>
    </>
  );
}

function CivCards({ civ }: { civ: Civ }) {
  const all = cardsByCiv[civ.id] ?? [];
  const [age, setAge] = useState(0);
  const [q, setQ] = useState('');
  const list = useMemo(() => all.filter((c) => (!age || c.age === age) && (!q || `${c.name} ${c.description}`.toLowerCase().includes(q.toLowerCase()))), [all, age, q]);
  return (
    <>
      <div className="toolbar">
        <Seg label="Age" value={age} onChange={(v) => vt(() => setAge(v))}
          items={[{ v: 0, label: 'All', n: all.length }, ...[1, 2, 3, 4, 5].map((a) => ({ v: a, label: `Age ${ROMAN[a - 1]}`, n: all.filter((c) => c.age === a).length }))]} />
        <label className="search"><span className="sr">Search cards</span><input type="search" placeholder="Search cards" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>
      <div className="hcgrid">
        {list.map((c, i) => (
          <article key={c.id} className="hcc spot" data-rv style={{ '--i': i % 10, viewTransitionName: `hc-${c.id}` } as CSSProperties}>
            <span className="hcc-art"><Img src={c.icon} alt="" />{c.age ? <span className="agegem">{ROMAN[c.age - 1]}</span> : null}</span>
            <span className="hcc-body">
              <b>{cardLabel(c.name)}</b>
              <span className="hcc-tags">{cardTags(c).map((t) => <span key={t.label} className="chip chip-xs" title={t.title}>{t.label}</span>)}{c.tab && <small>{c.tab}</small>}</span>
              <span className="hcc-desc">{c.description}</span>
            </span>
          </article>
        ))}
      </div>
      {!list.length && <p className="empty">No card matches.</p>}
    </>
  );
}

function CivTree({ civ }: { civ: Civ }) {
  const groups = civ.tree ?? [];
  const cats = [...new Set(groups.map((g) => g.category))];
  if (!groups.length) return <p className="empty">No tech tree for this civilization yet.</p>;
  return (
    <>
      {cats.map((cat) => (
        <section key={cat}>
          <Orn as="h3">{cat}</Orn>
          <div className="tree">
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
          </div>
        </section>
      ))}
    </>
  );
}

function CivStrategy({ civ }: { civ: Civ }) {
  const p = profileById[civ.id];
  return (
    <div className="stack">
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
    </div>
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
  return (
    <div className="wrap">
      <PageHead eyebrow="Age of Empires III" title="Units" lead="Every unit with its cost, hit points, attacks and bonus damage. Open one to see what it beats." />
      <div className="toolbar toolbar-stack" data-rv>
        <Seg label="Role" value={role} onChange={(v) => vt(() => { setRole(v); if (v !== 'all') setLand(true); })}
          items={[{ v: 'all' as const, label: 'All roles', n: count('all') }, ...ROLES.map((r) => ({ v: r, label: ROLE_NAMES[r], n: count(r) }))]} />
        <div className="toolbar-row">
          <label className="search"><span className="sr">Search units</span><input type="search" placeholder="Search units" value={q} onChange={(e) => vt(() => setQ(e.target.value))} /></label>
          <label className="sel"><span>Civilization</span>
            <select value={civ} onChange={(e) => vt(() => setCiv(e.target.value))}>
              <option value="">All civilizations</option>
              {civs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="sel"><span>Sort by</span>
            <select value={sort} onChange={(e) => vt(() => setSort(e.target.value as SortKey))}>
              {SORTS.map((s) => <option key={s.v} value={s.v}>{s.label}</option>)}
            </select>
          </label>
          <label className="switch"><input type="checkbox" checked={land} onChange={(e) => vt(() => { setLand(e.target.checked); if (!e.target.checked) setRole('all'); })} /><i aria-hidden="true" /><span>Land military only</span></label>
        </div>
      </div>
      <p className="count" aria-live="polite"><b>{list.length}</b> units</p>
      <div className="ugrid">{list.map((u, i) => <UnitCard key={u.id} u={u} civ={civ || undefined} i={i} />)}</div>
      {!list.length && <p className="empty">No unit matches.</p>}
    </div>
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
    <div className="wrap">
      <section className="uhero">
        <div className="uhero-port tilt"><Portrait u={u} size="l" /><i className="glint" aria-hidden="true" /></div>
        <div className="uhero-copy">
          <nav className="crumbs" aria-label="Breadcrumb"><Link to="/aoe3de/units">Units</Link><span aria-hidden="true">›</span><span>{roleName(u)}</span></nav>
          <h1 className="ph-title"><SplitTitle text={u.name} /></h1>
          <p className="eyebrow">{roleName(u)}{u.age ? ` · ${u.age}` : ''}</p>
          {u.description && <p className="quote">“{u.description}”</p>}
          <div className="chips">{u.types.map((t) => <span key={t} className="chip">{t}</span>)}</div>
          {u.ageByCiv && <p className="small muted">Different age for: {Object.entries(u.ageByCiv).map(([c, a]) => `${civById.get(c)?.name ?? c} (${a})`).join(', ')}</p>}
        </div>
        <div className="uhero-cost panel">
          <small>Cost</small>
          <Cost cost={u.cost} big />
          <dl className="uhero-mini">
            {u.pop !== undefined && <div><dt>Population</dt><dd><Res k="pop" />{u.pop}</dd></div>}
            {u.trainTime !== undefined && <div><dt>Train time</dt><dd><Res k="time" />{u.trainTime}s</dd></div>}
          </dl>
        </div>
      </section>

      <div className="cols">
        <div className="stack">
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
          <div className="atks">
            <AttackCard label="Ranged attack" a={u.attacks.ranged} />
            <AttackCard label="Melee attack" a={u.attacks.hand} />
            <AttackCard label="Siege attack" a={u.attacks.siege} />
          </div>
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
        </div>
        {ranked && (
          <div className="stack">
            <article className="panel tone-good" data-rv>
              <h3 className="ph3"><span className="badge-good" aria-hidden="true">▲</span>Strong against</h3>
              <div className="minis">{ranked.good.map(({ o }) => <UnitMini key={o.id} u={o} sub={explain(u, o)} />)}</div>
            </article>
            <article className="panel tone-bad" data-rv>
              <h3 className="ph3"><span className="badge-bad" aria-hidden="true">▼</span>Weak against</h3>
              <div className="minis">{ranked.weak.map(({ o }) => <UnitMini key={o.id} u={o} sub={explain(o, u)} />)}</div>
            </article>
            <p className="small muted">Counters are estimated from base stats (damage, bonus multipliers, resists, hit points and cost). Upgrades and micro change real fights.</p>
          </div>
        )}
      </div>

      {(prev || next) && (
        <nav className="pager" aria-label={`Other ${roleName(u).toLowerCase()} units`}>
          {prev ? <Link to={`/aoe3de/units/${prev.id}`} className="pager-a"><span aria-hidden="true">←</span><Portrait u={prev} size="s" /><span><small>Previous</small><b>{prev.name}</b></span></Link> : <span />}
          {next ? <Link to={`/aoe3de/units/${next.id}`} className="pager-a next"><span><small>Next</small><b>{next.name}</b></span><Portrait u={next} size="s" /><span aria-hidden="true">→</span></Link> : <span />}
        </nav>
      )}
    </div>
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

  return (
    <div className="wrap">
      <PageHead eyebrow="Age of Empires III" title="Matchup Advisor"
        lead={size === 1 ? 'Pick your civilization and your opponent’s. You get a game plan, an army, a deck and the strengths and weaknesses on both sides.'
          : 'Pick every civilization on both teams. You get your role, a game plan, an army that works with your allies’, a deck with the right TEAM cards, and who answers each enemy unit.'} />
      <div className="toolbar center" data-rv>
        <Seg label="Game size" value={size} onChange={(n) => vt(() => write(n, team, vs))} items={SIZES.map((n) => ({ v: n, label: `${n}v${n}` }))} />
      </div>

      <section className={`duel ${size > 1 ? 'duel-team' : ''}`} data-rv>
        <div className="duel-side">
          <small className="duel-l">{size === 1 ? 'You play' : 'Your team'}</small>
          {team.map((id, i) => <SlotButton key={i} id={id} who={label({ side: 'team', i })} big={size === 1} onClick={() => setSheet({ side: 'team', i })} />)}
        </div>
        <div className="duel-mid">
          <span className="seal seal-lg">VS</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={swap} disabled={!you && !vs[0]}>⇄ Swap sides</button>
        </div>
        <div className="duel-side right">
          <small className="duel-l">{size === 1 ? 'Opponent plays' : 'Enemy team'}</small>
          {vs.map((id, i) => <SlotButton key={i} id={id} who={label({ side: 'enemy', i })} big={size === 1} onClick={() => setSheet({ side: 'enemy', i })} />)}
        </div>
      </section>
      {!result && !teamResult && <p className="empty">Choose {size === 1 ? 'both civilizations' : 'a civilization for every slot'} to see the matchup.</p>}

      {result && <Result r={result} key={`${you}-${vs[0]}`} />}
      {teamResult && <TeamView r={teamResult} key={key} />}

      {sheet && <CivSheet title={`Choose a civilization: ${label(sheet)}`} value={(sheet.side === 'team' ? team : vs)[sheet.i]} onPick={pick} onClose={() => setSheet(null)} />}
    </div>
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
        <div className="sheet-scroll">
          {CIV_GROUPS.map((g) => {
            const list = civs.filter((c) => c.group === g && (!q || c.name.toLowerCase().includes(q.toLowerCase())));
            if (!list.length) return null;
            return (
              <section key={g}>
                <h3 className="sheet-g">{g}</h3>
                <div className="sheet-grid">
                  {list.map((c) => (
                    <button key={c.id} type="button" className={`pickciv spot ${c.id === value ? 'on' : ''}`} onClick={() => onPick(c.id)}>
                      <Flag civ={c} className="flag-sm" /><span>{c.name}</span>
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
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
    <div className="result">
      <section className="clash" data-rv>
        <ClashCanvas left={resolveImage(r.you.flag) ?? ''} right={resolveImage(r.opp.flag) ?? ''} favor={r.favor} />
        <Verdict favor={r.favor} label={r.favorLabel} left={<Link to={`/aoe3de/civs/${r.you.id}`}>{r.you.name}</Link>} right={<Link to={`/aoe3de/civs/${r.opp.id}`}>{r.opp.name}</Link>} />
      </section>
      <Strategy eyebrow="Recommended strategy" name={r.openingName} summary={OPENINGS[r.opening].summary} why={r.openingWhy} plan={r.plan}
        watch={<><b>What the {r.opp.name} usually do.</b> {r.watchOut}</>} />
      <div className="cols">
        <ArmyPanel title="Army · Commerce Age" age="II" picks={r.army.age2} />
        <ArmyPanel title="Army · Fortress Age" age="III" picks={r.army.age3} />
      </div>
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
      <div className="cols3">
        <article className="panel tone-good" data-rv><h3 className="ph3">Your advantages</h3><List items={r.yourAdvantages} /></article>
        <article className="panel tone-bad" data-rv><h3 className="ph3">Their advantages</h3><List items={r.oppAdvantages} /></article>
        <article className="panel tone-warn" data-rv>
          <h3 className="ph3">Their weaknesses</h3><List items={r.oppWeaknesses} />
          <h4>How to exploit them</h4><List items={r.oppP.exploit} />
        </article>
      </div>
      <DeckView deck={r.deck} note={<>★ marks a core card for the {r.you.name}; the rest fit this army and opening.</>} />
      <Matrix m={r.matrix} />
      <p className="small muted center">Advice is generated from unit stats and civilization profiles. Balance patches change things: treat it as a starting point.</p>
    </div>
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
  return (
    <section className="deckv" data-rv>
      <header className="deckv-head"><h3 className="ph3">Your deck · {deck.size} cards</h3><p className="small muted">{note}</p></header>
      <div className="deckv-cols">
        {([1, 2, 3, 4] as const).map((a) => (
          <div key={a} className="deckv-col">
            <p className="deckv-age"><span className="agegem">{ROMAN[a - 1]}{a === 4 ? '+' : ''}</span>{AGE_LABEL[a]} · {AGE_SUB[a]} <small>{deck.byAge[a].length}</small></p>
            {deck.byAge[a].map(({ card, key, why }, i) => (
              <div key={card.id} className={`dcard spot ${key ? 'key' : ''}`} title={card.description} data-rv style={{ '--i': i } as CSSProperties}>
                <Img src={card.icon} alt="" />
                <span><b>{key && <span className="star" aria-label="Core card">★</span>}{cardLabel(card.name)}{isTeamCard(card) && <span className="chip chip-xs">Team</span>}</b><small>{why}</small></span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function heat(v: number) {
  const t = Math.max(-1, Math.min(1, Math.log(v) / Math.log(2.5)));
  return t >= 0 ? `rgba(111, 168, 84, ${0.14 + t * 0.6})` : `rgba(196, 74, 52, ${0.14 - t * 0.6})`;
}

function Matrix({ m }: { m: MatrixData }) {
  const [all, setAll] = useState(false);
  const g = all ? m.all : m;
  const extra = m.all.mine.length + m.all.theirs.length - m.mine.length - m.theirs.length;
  const picked = new Set([...m.mine, ...m.theirs].map((u) => u.id));
  const rec = (u: Unit) => (all && picked.has(u.id) ? 'rec' : '');
  return (
    <section className="panel" data-rv>
      <header className="matrix-head">
        <h3 className="ph3">Unit matchup matrix</h3>
        {extra > 0 && <label className="switch"><input type="checkbox" checked={all} onChange={(e) => vt(() => setAll(e.target.checked))} /><i aria-hidden="true" /><span>Show all units</span></label>}
      </header>
      <p className="small muted">Cost-efficiency of your units (rows) against theirs (columns). Above 1.0, your unit wins an equal-resource fight.{all ? ' Recommended armies are outlined.' : ''}</p>
      <div className="matrix-wrap">
        <table className="matrix">
          <thead><tr><th />{g.theirs.map((t) => <th key={t.id} className={rec(t)} title={t.name}><Portrait u={t} size="s" /><small>{t.name}</small></th>)}</tr></thead>
          <tbody>
            {g.mine.map((u, i) => (
              <tr key={u.id}>
                <th className={`rowh ${rec(u)}`}><Portrait u={u} size="s" /><span>{u.name}</span></th>
                {g.values[i].map((v, j) => <td key={j} style={{ background: heat(v) }}>{v.toFixed(2)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function TeamView({ r }: { r: TeamResult }) {
  const you = r.team[0], facing = r.enemies[0];
  const names = (ms: TeamMember[]) => ms.map((m) => m.civ.name).join(' · ');
  return (
    <div className="result">
      <section className="clash" data-rv>
        <ClashCanvas left={resolveImage(you.civ.flag) ?? ''} right={resolveImage(facing.civ.flag) ?? ''} favor={r.favor} />
        <Verdict favor={r.favor} label={r.favorLabel} left={names(r.team)} right={names(r.enemies)} />
      </section>
      <Strategy eyebrow={`Your role · ${TEAM_ROLES[you.role].name}`} name={r.openingName} summary={OPENINGS[r.opening].summary} why={r.openingWhy} plan={r.plan}
        watch={<><b>What the {facing.civ.name} across from you usually do.</b> {facing.p.gameplan}</>} />
      <div className="cols">
        <ArmyPanel title="Your army · Commerce Age" age="II" picks={you.army.age2} />
        <ArmyPanel title="Your army · Fortress Age" age="III" picks={you.army.age3} />
      </div>
      <div className="cols">
        <article className="panel tone-good" data-rv><h3 className="ph3">Your team</h3>{r.team.map((m, i) => <Member key={i} m={m} you={i === 0} />)}</article>
        <article className="panel tone-bad" data-rv><h3 className="ph3">Enemy team</h3>{r.enemies.map((m, i) => <Member key={i} m={m} enemy />)}</article>
      </div>
      <article className="panel" data-rv>
        <h3 className="ph3">Who answers each enemy unit</h3>
        <p className="small muted">Each unit in the enemy Fortress Age armies, and the units on your team that win an equal-resource fight against it.</p>
        <div className="cover">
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
        </div>
      </article>
      <div className="cols">
        <article className="panel tone-good" data-rv><h3 className="ph3">Your team’s advantages</h3>{r.teamAdvantages.length ? <List items={r.teamAdvantages} /> : <p className="small muted">No clear edge on our ratings.</p>}</article>
        <article className="panel tone-bad" data-rv><h3 className="ph3">Enemy team’s advantages</h3>{r.enemyAdvantages.length ? <List items={r.enemyAdvantages} /> : <p className="small muted">No clear edge on our ratings.</p>}</article>
      </div>
      <DeckView deck={r.deck} note={<>★ marks a core card for the {you.civ.name}. Team cards also help your allies.</>} />
      <Matrix m={r.matrix} />
    </div>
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
      <Link to="/aoe3de/aoe3de" className="btn btn-leather">Back to the overview</Link>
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
