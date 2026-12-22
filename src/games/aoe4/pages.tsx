/* Every Age of Empires IV page: overview, civilizations, units and the Matchup Advisor. Each page is wrapped in A4Page,
   which scopes the theme's page styles (.a4), runs the scroll reveals and sets the tab title. */
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import RichText from '../../components/RichText';
import { Choice, PagedFlow, PagedGrid, Screen } from '../../components/paged';
import {
  AGES, ageFor, at, buildingById, buildings, categoryOf, CATEGORY_NAMES, civById, civGroups, civs, isFieldArmy, meta, techById, techs, unitById, units,
  type Category,
} from './data';
import { efficiency, explain } from './engine/combat';
import { AGE_LABEL, analyzeMatchup, OPENINGS, PHASES, type ArmyPick, type MatchupResult, type Phase } from './engine/matchup';
import type { Attack, Civ, LandmarkOption, Unit } from './types';
import {
  AGE_NAMES, AgeGem, AtlasHero, bigFlag, cap, ClashCanvas, Cost, CountUp, damageAt, Difficulty, Flag, Img, MAX, Meter,
  Portrait, Res, roleName, Seg, SplitTitle, TapestryCanvas, UnitCard, UnitMini, vt, A4Page,
} from './ui';
import type { AtlasCiv } from './scenes';

const groups = civGroups();
const shortGroup = (g: string) => (g === 'Original civilizations' ? 'Original' : g);
const groupOf = (c: Civ) => groups.find(([, l]) => l.includes(c))?.[0] ?? '';
const nLandmarks = buildings.filter((b) => b.landmark).length;
const ageNum = (name: string | null | undefined) => (name ? AGES.indexOf(name as (typeof AGES)[number]) + 1 : 0);
/** "Name: text" bonus lines get a bold name. */
function Bonus({ text }: { text: string }) {
  const m = text.match(/^([^:]{2,48}):\s*(.*)$/);
  return m ? <><b>{m[1]}.</b> {m[2]}</> : <>{text}</>;
}
function List({ items, bold }: { items: string[]; bold?: boolean }) {
  return <ul className="dl">{items.map((s, i) => <li key={i} data-rv style={{ '--i': i } as CSSProperties}>{bold ? <Bonus text={s} /> : s}</li>)}</ul>;
}

/* ======================= Overview ======================= */

function HubView() {
  const [front, setFront] = useState<AtlasCiv | null>(null);
  const fc = front ? civById.get(front.id) : undefined;

  // The overview is the globe, the game's numbers and what each age brings; everything else has its own page in the tabs above.
  return (
    <section className="hero hero-only">
      <div className="hero-main">
        <div className="hero-stage"><AtlasHero list={civs} onFront={setFront} /></div>
        <div className="hero-veil" aria-hidden="true" />
        <div className="hero-copy">
          <h1 className="hero-title"><SplitTitle text="Age of Empires IV" /></h1>
          <p className="hero-sub"><span>Four ages</span><i aria-hidden="true" /><span>{civs.length} civilizations</span></p>
          <p className="lead">Every civilization, landmark and unit, with stats for each tier, and an advisor that plans your next game against any civilization.</p>
          <div className="actions">
            <Link className="btn btn-gold btn-lg" to="/aoe4/1v1">Plan a matchup</Link>
            <Link className="btn btn-ghost btn-lg" to="/aoe4/civs">Browse civilizations</Link>
          </div>
          <dl className="stats">
            <div><dt>Civilizations</dt><dd><CountUp to={civs.length} /></dd></div>
            <div><dt>Units</dt><dd><CountUp to={units.length} /></dd></div>
            <div><dt>Landmarks</dt><dd><CountUp to={nLandmarks} /></dd></div>
            <div><dt>Technologies</dt><dd><CountUp to={techs.length} /></dd></div>
          </dl>
          <p className="hero-date">Data last updated {new Date(meta.scraped).toLocaleDateString()}</p>
        </div>
        {fc && (
          <Link to={`/aoe4/civs/${fc.id}`} className="hero-front" key={fc.id}>
            <Flag civ={fc} className="flag-sm" />
            <span><small>Facing you · {fc.continent}</small><b>{fc.name}</b><em>{fc.focus}</em></span>
            <span className="arrow" aria-hidden="true">→</span>
          </Link>
        )}
        <p className="hero-hint" aria-hidden="true">Drag to turn the globe · click a flag</p>
      </div>
      <FourAges />
    </section>
  );
}

/** What each age brings, counted from the data: units first trained there, technologies, and the landmarks that lead on. */
function FourAges() {
  const rows = useMemo(() => [1, 2, 3, 4].map((a) => {
    const first = units.filter((u) => u.age === a);
    const army = first.filter(isFieldArmy).sort((x, y) => y.civs.length - x.civs.length || x.name.localeCompare(y.name)).slice(0, 4);
    return { a, units: first.length, techs: techs.filter((t) => t.age === a).length, landmarks: buildings.filter((b) => b.landmark && b.age === a).length, army };
  }), []);
  return (
    <nav className="ages" aria-label="Units by age">
      {rows.map((r) => (
        <Link key={r.a} to={`/aoe4/units?age=${r.a}`} className="age spot" title={`Units you first get in the ${AGE_NAMES[r.a - 1]}`}>
          <img className="age-num" src={`/img/aoe4/ui/age-ring-${r.a}.webp`} alt="" />
          <b>{AGE_NAMES[r.a - 1]}</b>
          <span className="age-facts">
            <span><i>{r.units}</i> new units</span>
            <span><i>{r.techs}</i> technologies</span>
            {r.landmarks > 0 && <span><i>{r.landmarks}</i> landmarks</span>}
          </span>
          <span className="age-army" aria-hidden="true">{r.army.map((u) => <Portrait key={u.id} u={u} size="s" />)}</span>
        </Link>
      ))}
    </nav>
  );
}

function LandmarkCard({ it, picked, faded }: { it: LandmarkOption; picked?: boolean; faded?: boolean }) {
  const b = it.id ? buildingById.get(it.id) : undefined;
  return (
    <article className={`lm spot ${picked ? 'picked' : ''} ${faded ? 'faded' : ''}`}>
      <span className="lm-art"><Img src={it.icon ?? b?.icon} alt="" /></span>
      <span className="lm-body">
        <b>{it.name}{picked && <span className="lm-pick">Pick</span>}</b>
        <span>{it.text.replace(/^-\s*/, '')}</span>
        {b && (b.hp || Object.keys(b.cost).length > 0) ? (
          <span className="lm-meta">{b.hp ? <span>{fmtHp(b.hp)} HP</span> : null}<Cost cost={b.cost} /></span>
        ) : null}
      </span>
    </article>
  );
}

/** One step up an age: which ages, the reason for a pick when there is one, and the landmarks to choose between. */
function LandmarkStep({ age, why, children }: { age: string | null; why?: string; children: ReactNode[] }) {
  const a = ageNum(age);
  return (
    <section className="lmgroup" data-rv>
      <header className="lmgroup-head">
        {a > 0 && <span className="lmgroup-ages"><AgeGem age={a} /><i className="lmgroup-arrow" aria-hidden="true" /><AgeGem age={a + 1} /></span>}
        <span><b>{a ? `${AGE_NAMES[a - 1]} → ${AGE_NAMES[a] ?? 'next age'}` : 'Landmark'}</b>{children.length > 1 && <small>Choose one of {children.length}</small>}</span>
      </header>
      {why && <p className="lmgroup-why">{why}</p>}
      {children.map((c, i) => <div key={i} className="lmopt">{i > 0 && <span className="or" aria-hidden="true">or</span>}{c}</div>)}
    </section>
  );
}
const fmtHp = (n: number) => n.toLocaleString('en-US');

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
  const list = groups.flatMap(([, l]) => l).filter((c) => (group === 'All' || groupOf(c) === group) && (!q || c.name.toLowerCase().includes(q.toLowerCase())));
  const items = [{ v: 'All', label: 'All', n: civs.length }, ...groups.map(([g, l]) => ({ v: g, label: shortGroup(g), n: l.length }))];
  const pick = (v: string) => vt(() => setGroup(v));
  return (
    <Screen head={(
      <Head title="Civilizations" note={`${civs.length} civilizations and variants, each with its own landmarks, bonuses and unique units.`}>
        <Choice label="Released in" value={group} onChange={pick} items={items}><Seg label="Released in" value={group} onChange={pick} items={items} /></Choice>
        <label className="search"><span className="sr">Search</span><input type="search" placeholder="Search civilizations" value={q} onChange={(e) => vt(() => setQ(e.target.value))} /></label>
      </Head>
    )}>
      <PagedGrid label="Civilizations" id={`${group}:${q}`} items={list} min={[140, 234]} row={[86, 112]} gap={10}
        render={(c, i) => <CivCard key={c.id} c={c} i={i} />} empty={<p className="empty">No civilization matches “{q}”.</p>} />
    </Screen>
  );
}

function CivCard({ c, i }: { c: Civ; i: number }) {
  const parent = c.parent ? civById.get(c.parent) : undefined;
  return (
    <Link to={`/aoe4/civs/${c.id}`} className="ccard spot" data-rv style={{ '--i': i % 8, viewTransitionName: `civ-${c.id}` } as CSSProperties}>
      <span className="ccard-flag"><img src={bigFlag(c)} alt="" decoding="async" /></span>
      <span className="ccard-body">
        <b>{c.name}</b>
        <span className="ccard-focus">{c.focus}</span>
        <span className="ccard-from">{parent ? `Variant of ${parent.name}` : c.continent}</span>
        <Difficulty value={c.difficulty} />
      </span>
    </Link>
  );
}

/* ======================= Civilization page ======================= */

const CIV_TABS = [
  { v: 'overview', label: 'Overview' },
  { v: 'landmarks', label: 'Landmarks' },
  { v: 'units', label: 'Units' },
  { v: 'techs', label: 'Technologies' },
] as const;
type CivTab = (typeof CIV_TABS)[number]['v'];

function CivPageView() {
  const { id = '' } = useParams();
  const civ = civById.get(id);
  const [params, setParams] = useSearchParams();
  const tab = (CIV_TABS.find((t) => t.v === params.get('tab'))?.v ?? 'overview') as CivTab;
  if (!civ) return <NotFoundView />;
  const setTab = (t: CivTab) => vt(() => setParams(t === 'overview' ? {} : { tab: t }, { replace: true }));
  const items = CIV_TABS.map((t) => ({ v: t.v, label: t.label }));

  return (
    <Screen className="civ-screen" head={(
      <>
        <section className="cbar" style={{ '--flag': `url("${bigFlag(civ)}")` } as CSSProperties}>
          <div className="cbar-flag"><TapestryCanvas civ={civ} /></div>
          <div className="cbar-copy">
            <nav className="crumbs" aria-label="Breadcrumb"><Link to="/aoe4/civs">Civilizations</Link><span aria-hidden="true">›</span><span>{shortGroup(groupOf(civ))}</span></nav>
            <h1 className="shead-t"><SplitTitle text={civ.name} /></h1>
            <p className="cbar-tag">{civ.focus}</p>
          </div>
          <dl className="cbar-meta">
            {counts(civ).map(([l, n]) => <div key={l}><dt>{l}</dt><dd><CountUp to={n} /></dd></div>)}
          </dl>
          <VersusSelect civ={civ} />
        </section>
        <Choice label="Section" value={tab} onChange={setTab} items={items}><Seg label="Sections" className="seg-tabs" value={tab} onChange={setTab} items={items} /></Choice>
      </>
    )}>
      <Fragment key={tab}>
        {tab === 'overview' && <CivOverview civ={civ} />}
        {tab === 'landmarks' && <CivLandmarks civ={civ} />}
        {tab === 'units' && <CivUnits civ={civ} />}
        {tab === 'techs' && <CivTechs civ={civ} />}
      </Fragment>
    </Screen>
  );
}

const counts = (civ: Civ): [string, number][] => [
  ['Units', civ.units.length], ['Unique units', civ.uniqueUnits.length],
  ['Landmark choices', civ.landmarks.reduce((s, g) => s + g.items.length, 0)], ['Unique techs', civ.uniqueTechs.length],
];

function VersusSelect({ civ }: { civ: Civ }) {
  const navigate = useNavigate();
  return (
    <label className="chero-vs">
      <span>Plan a 1v1 against</span>
      <select defaultValue="" onChange={(e) => e.target.value && navigate(`/aoe4/1v1?you=${civ.id}&vs=${e.target.value}`)}>
        <option value="" disabled>Choose an opponent…</option>
        {civs.filter((c) => c.id !== civ.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </label>
  );
}

function CivOverview({ civ }: { civ: Civ }) {
  const uniques = civ.uniqueUnits.map((id) => unitById.get(id)).filter((u): u is Unit => !!u);
  const ubs = civ.uniqueBuildings.map((id) => buildingById.get(id)).filter(Boolean);
  const about = [civ.overview, civ.civOverview].filter(Boolean).join('\n');
  const parent = civ.parent ? civById.get(civ.parent) : undefined;
  const variants = civs.filter((c) => c.parent === civ.id);
  return (
    <PagedFlow label="Overview" id="overview" col={260}>
      <article className="panel" data-rv>
        <h3 className="ph3">At a glance</h3>
        <dl className="facts">
          {civ.difficulty ? <div><dt>Difficulty</dt><dd><Difficulty value={civ.difficulty} /></dd></div> : null}
          {civ.continent && <div><dt>Continent</dt><dd>{civ.continent}</dd></div>}
          {civ.period && <div><dt>Period</dt><dd>{civ.period}</dd></div>}
          {parent && <div><dt>Variant of</dt><dd><Link to={`/aoe4/civs/${parent.id}`}>{parent.name}</Link></dd></div>}
          {variants.length > 0 && <div><dt>Variants</dt><dd>{variants.map((v, i) => <span key={v.id}>{i > 0 && ', '}<Link to={`/aoe4/civs/${v.id}`}>{v.name}</Link></span>)}</dd></div>}
          {counts(civ).map(([l, n]) => <div key={l} className="facts-n"><dt>{l}</dt><dd>{n}</dd></div>)}
        </dl>
        <VersusSelect civ={civ} />
      </article>
      {civ.strengths.length > 0 && <article className="panel tone-good flowing" data-rv><h3 className="ph3"><span className="badge-good" aria-hidden="true">▲</span>Strengths</h3><List items={civ.strengths} /></article>}
      <article className="vellum" data-rv>
        <h3 className="ph3">Civilization bonuses</h3>
        {civ.bonuses.map((g, i) => (
          <Fragment key={i}>
            {g.title && <h4>{g.title}</h4>}
            <List items={g.items} bold />
          </Fragment>
        ))}
        {civ.startingResources && (
          <div className="start">
            <h4>Starting resources</h4>
            <Cost cost={civ.startingResources} big />
          </div>
        )}
      </article>
      {uniques.length > 0 && (
        <article className="panel flowing" data-rv>
          <h3 className="ph3">Unique units</h3>
          <div className="minis">{uniques.map((u) => <UnitMini key={u.id} u={u} sub={`${roleName(u)}${ageFor(u, civ.id) ? ` · ${AGE_NAMES[ageFor(u, civ.id)! - 1]}` : ''}`} />)}</div>
        </article>
      )}
      {ubs.length > 0 && (
        <article className="panel flowing" data-rv>
          <h3 className="ph3">Unique buildings</h3>
          <div className="minis">
            {ubs.map((b) => b && (
              <span key={b.id} className="umini"><span className="port port-s"><Img src={b.icon} alt="" /></span><span><b>{b.name}</b><small>{b.age ? AGE_NAMES[b.age - 1] : b.type[0] ?? ''}</small></span></span>
            ))}
          </div>
        </article>
      )}
      {about && <article className="panel prose" data-rv><h3 className="ph3">About</h3><RichText text={about} /></article>}
    </PagedFlow>
  );
}

function CivLandmarks({ civ }: { civ: Civ }) {
  if (!civ.landmarks.length) return <p className="empty">No landmarks are listed for this civilization.</p>;
  return (
    <PagedFlow label="Landmarks" id="landmarks" col={260} maxCols={3}>
      {civ.landmarks.map((g, i) => <LandmarkStep key={i} age={g.age}>{g.items.map((it) => <LandmarkCard key={it.name} it={it} />)}</LandmarkStep>)}
    </PagedFlow>
  );
}

const ORDER: Category[] = ['infantry', 'ranged', 'cavalry', 'siege', 'religious', 'hero', 'economic', 'naval'];

const UnitGrid = ({ list, civ, id }: { list: Unit[]; civ?: string; id: string }) => (
  <PagedGrid label="Units" id={id} items={list} min={[140, 218]} row={[46, 82]} gap={6}
    render={(u, i) => <UnitCard key={u.id} u={u} civ={civ} i={i} />} empty={<p className="empty">No unit matches.</p>} />
);

function CivUnits({ civ }: { civ: Civ }) {
  const [cat, setCat] = useState<'all' | Category>('all');
  const all = useMemo(() => civ.units.map((id) => unitById.get(id)).filter((u): u is Unit => !!u)
    .sort((a, b) => ORDER.indexOf(categoryOf(a)) - ORDER.indexOf(categoryOf(b)) || (ageFor(a, civ.id) ?? 9) - (ageFor(b, civ.id) ?? 9) || a.name.localeCompare(b.name)), [civ]);
  const of = (c: 'all' | Category) => all.filter((u) => c === 'all' || categoryOf(u) === c);
  const items = [{ v: 'all' as 'all' | Category, label: 'All', n: all.length }, ...ORDER.map((c) => ({ v: c, label: CATEGORY_NAMES[c], n: of(c).length })).filter((x) => x.n > 0)];
  const pick = (v: 'all' | Category) => vt(() => setCat(v));
  return (
    <>
      <div className="stools stools-in"><Choice label="Category" value={cat} onChange={pick} items={items}><Seg label="Category" value={cat} onChange={pick} items={items} /></Choice></div>
      <p className="tabnote">Units from a landmark or an event may be missing here.</p>
      <UnitGrid list={of(cat)} civ={civ.id} id={cat} />
    </>
  );
}

function CivTechs({ civ }: { civ: Civ }) {
  if (!civ.uniqueTechs.length) return <p className="empty">No unique technologies are listed for this civilization.</p>;
  return (
    <PagedFlow label="Unique technologies" id="techs" col={260} gap={12}>
      {civ.uniqueTechs.map((t, i) => {
        const tech = t.id ? techById.get(t.id) : undefined;
        return (
          <article key={i} className="tech spot" data-rv style={{ '--i': i % 6 } as CSSProperties}>
            <header>
              <span className="tech-art"><Img src={tech?.icon} alt="" /></span>
              <span><b>{t.name}</b><small>{t.at || tech?.building.join(', ')}</small></span>
              <AgeGem age={tech?.age} />
            </header>
            <p>{tech?.effect || t.note}</p>
            {tech && (
              <footer><Cost cost={tech.cost} />{tech.time ? <span className="tech-time"><Res k="time" />{tech.time}s</span> : null}</footer>
            )}
          </article>
        );
      })}
    </PagedFlow>
  );
}

/* ======================= Units ======================= */

type SortKey = 'name' | 'age' | 'hp' | 'dmg' | 'cost';
const SORTS: { v: SortKey; label: string; f: (u: Unit) => number | string; dir: number }[] = [
  { v: 'name', label: 'Name', f: (u) => u.name, dir: 1 },
  { v: 'age', label: 'Age', f: (u) => u.age ?? 9, dir: 1 },
  { v: 'hp', label: 'Hit points', f: (u) => at(u.hp, 0) ?? 0, dir: -1 },
  { v: 'dmg', label: 'Damage', f: (u) => damageAt(u, 0), dir: -1 },
  { v: 'cost', label: 'Cost', f: (u) => Object.values(u.cost).reduce((s, x) => s + (x ?? 0), 0), dir: -1 },
];

function UnitsListView() {
  const [params, setParams] = useSearchParams();
  const cat = (params.get('cat') ?? 'all') as 'all' | Category;
  const age = Number(params.get('age')) || 0;
  const [q, setQ] = useState('');
  const [civ, setCiv] = useState('');
  const [sort, setSort] = useState<SortKey>('name');
  const set = (k: string, v: string) => vt(() => {
    const next = new URLSearchParams(params);
    if (!v || v === 'all' || v === '0') next.delete(k); else next.set(k, v);
    setParams(next, { replace: true });
  });
  const base = units.filter((u) => (!civ || u.civs.includes(civ)) && (!q || u.name.toLowerCase().includes(q.toLowerCase())));
  const list = useMemo(() => {
    const s = SORTS.find((x) => x.v === sort)!;
    return base
      .filter((u) => (cat === 'all' || categoryOf(u) === cat) && (!age || ageFor(u, civ || undefined) === age))
      .sort((a, b) => {
        const x = s.f(a), y = s.f(b);
        return typeof x === 'string' ? x.localeCompare(y as string) : ((x as number) - (y as number)) * s.dir || a.name.localeCompare(b.name);
      });
  }, [base, cat, age, sort, civ]);
  const count = (c: 'all' | Category) => base.filter((u) => (c === 'all' || categoryOf(u) === c) && (!age || ageFor(u, civ || undefined) === age)).length;
  const cats = [{ v: 'all' as 'all' | Category, label: 'All units', n: count('all') }, ...ORDER.map((c) => ({ v: c, label: CATEGORY_NAMES[c], n: count(c) })).filter((x) => x.n > 0 || x.v === cat)];
  const ages = [{ v: 0, label: 'All ages' }, ...[1, 2, 3, 4].map((a) => ({ v: a, label: AGE_NAMES[a - 1] }))];
  const pickCat = (v: 'all' | Category) => set('cat', v);
  const pickAge = (v: number) => set('age', String(v));
  return (
    <Screen head={(
      <Head title="Units" note={<><b aria-live="polite">{list.length}</b> units. Open one to see its stats for each tier and what it beats.</>}>
        <div className="choice-wide"><Seg label="Category" value={cat} onChange={pickCat} items={cats} /></div>
        <div className="srow">
          <div className="choice-wide"><Seg label="Age" className="seg-ages" value={age} onChange={pickAge}
            items={ages.map((x) => ({ v: x.v, label: x.v ? <span className="seg-age"><AgeGem age={x.v} /><span>{x.label.replace(' Age', '')}</span></span> : x.label }))} /></div>
          <Choice label="Category" value={cat} onChange={pickCat} items={cats}>{null}</Choice>
          <Choice label="Age" value={age} onChange={pickAge} items={ages}>{null}</Choice>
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
      <UnitGrid list={list} civ={civ || undefined} id={[cat, age, q, civ, sort].join(':')} />
    </Screen>
  );
}

/* ======================= Unit page ======================= */

function AttackCard({ label, a, t }: { label: string; a?: Attack; t: number }) {
  if (!a) return null;
  const bonus = a.bonus.map((b) => ({ vs: b.vs.join(', '), v: at(b.v, t) ?? 0 })).filter((b) => b.v);
  return (
    <article className="atk panel" data-rv>
      <header><small>{label}{a.area ? ' · area' : ''}</small><b className="atk-dmg">{at(a.damage, t)}</b><span>damage</span></header>
      <dl>
        {a.range ? <div><dt>Range</dt><dd>{a.range}</dd></div> : null}
        {a.rof ? <div><dt>Attack speed</dt><dd>{a.rof}s</dd></div> : null}
      </dl>
      {bonus.length > 0 && <div className="mults">{bonus.map((b, i) => <span key={i} className="chip chip-xs up">+{b.v} vs {b.vs}</span>)}</div>}
    </article>
  );
}

function UnitPageView() {
  const { id = '' } = useParams();
  const u = unitById.get(id);
  const [tier, setTier] = useState(0);
  useEffect(() => setTier(0), [id]);
  const ranked = useMemo(() => {
    if (!u || !isFieldArmy(u)) return null;
    const age = Math.max(3, u.age ?? 3);
    const others = units.filter((o) => o.id !== u.id && isFieldArmy(o) && o.hp && (o.age ?? 4) <= age && o.civs.length);
    const rows = others.map((o) => ({ o, v: efficiency(u, o, age).value, r: efficiency(o, u, age).value }));
    // Every army beats unescorted siege in melee: list real fights unless this is an anti-siege unit.
    const vsSiege = [u.attacks.melee, u.attacks.ranged].some((a) => a?.bonus.some((b) => b.vs.includes('siege')));
    const good = rows.filter((x) => vsSiege || categoryOf(x.o) !== 'siege').sort((a, b) => b.v - a.v).slice(0, 6);
    return { age, good, weak: [...rows].sort((a, b) => b.r - a.r).slice(0, 6) };
  }, [u]);
  if (!u) return <NotFoundView />;
  const cat = categoryOf(u);
  const siblings = units.filter((o) => categoryOf(o) === cat).sort((a, b) => a.name.localeCompare(b.name));
  const idx = siblings.findIndex((o) => o.id === u.id);
  const prev = idx > 0 ? siblings[idx - 1] : undefined, next = idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : undefined;
  const t = Math.min(tier, Math.max(0, u.tiers.length - 1));
  const hp = at(u.hp, t), armor = at(u.armor, t), pierce = at(u.pierceArmor, t), charge = at(u.charge, t);
  const dmg = damageAt(u, t);
  const rng = Math.max(u.attacks.ranged?.range ?? 0, u.attacks.siege?.range ?? 0);
  const civList = u.civs.map((c) => civById.get(c)).filter((c): c is Civ => !!c);

  return (
    <Screen head={(
      <section className="ubar">
        <Portrait u={u} size="l" />
        <div className="cbar-copy">
          <nav className="crumbs" aria-label="Breadcrumb"><Link to="/aoe4/units">Units</Link><span aria-hidden="true">›</span><Link to={`/aoe4/units?cat=${cat}`}>{CATEGORY_NAMES[cat]}</Link></nav>
          <h1 className="shead-t"><SplitTitle text={u.name} /></h1>
          <p className="cbar-tag">{roleName(u)}{u.age ? <><AgeGem age={u.age} />{AGE_NAMES[u.age - 1]}</> : null}</p>
        </div>
        <div className="ubar-cost">
          <Cost cost={u.cost} big />
          <span className="ubar-mini">{u.pop !== undefined && <span><Res k="pop" label />{u.pop}</span>}{u.trainTime !== undefined && <span><Res k="time" label />{u.trainTime}s</span>}</span>
        </div>
        {(prev || next) && (
          <nav className="ubar-nav" aria-label={`Other ${CATEGORY_NAMES[cat].toLowerCase()} units`}>
            {prev ? <Link to={`/aoe4/units/${prev.id}`} title={prev.name} aria-label={`Previous: ${prev.name}`}>‹ <Portrait u={prev} size="s" /></Link> : null}
            {next ? <Link to={`/aoe4/units/${next.id}`} title={next.name} aria-label={`Next: ${next.name}`}><Portrait u={next} size="s" /> ›</Link> : null}
          </nav>
        )}
      </section>
    )}>
      <PagedFlow label={u.name} id="unit" col={260}>
        <article className="panel" data-rv>
          <h3 className="ph3">Stats</h3>
          {u.tiers.length > 1 && <Seg label="Tier" className="seg-tier" value={t} onChange={setTier} items={u.tiers.map((name, i) => ({ v: i, label: name.replace(' Age', '') }))} />}
          {hp !== undefined && <Meter label="Hit points" value={hp} max={MAX.hp} />}
          {dmg > 0 && <Meter label="Attack" value={dmg} max={MAX.dmg} />}
          {rng > 0 && <Meter label="Range" value={rng} max={MAX.range} />}
          {u.speed !== undefined && <Meter label="Speed" value={u.speed} max={MAX.speed} show={String(+u.speed.toFixed(2))} />}
          {u.los !== undefined && <Meter label="Line of sight" value={u.los} max={MAX.los} show={String(+u.los.toFixed(1))} />}
          <div className="resists">
            {armor !== undefined && <span className="shield"><b>{armor}</b><small>Melee armor</small></span>}
            {pierce !== undefined && <span className="shield"><b>{pierce}</b><small>Ranged armor</small></span>}
            {u.rangedResist ? <span className="shield"><b>{u.rangedResist}%</b><small>Ranged resist</small></span> : null}
            {charge ? <span className="shield"><b>{charge}</b><small>Charge</small></span> : null}
          </div>
          <p className="small muted">A full bar means the top tenth of field army units.</p>
        </article>
        <AttackCard label="Melee attack" a={u.attacks.melee} t={t} />
        <AttackCard label="Ranged attack" a={u.attacks.ranged} t={t} />
        <AttackCard label="Siege attack" a={u.attacks.siege} t={t} />
        {ranked && (
          <>
            <article className="panel tone-good flowing" data-rv>
              <h3 className="ph3"><span className="badge-good" aria-hidden="true">▲</span>Strong against</h3>
              <div className="minis">{ranked.good.map(({ o }) => <UnitMini key={o.id} u={o} sub={explain(u, o, ranked.age)} />)}</div>
            </article>
            <article className="panel tone-bad flowing" data-rv>
              <h3 className="ph3"><span className="badge-bad" aria-hidden="true">▼</span>Weak against</h3>
              <div className="minis">{ranked.weak.map(({ o }) => <UnitMini key={o.id} u={o} sub={explain(o, u, ranked.age)} />)}</div>
              <p className="small muted">Estimated for the {AGE_NAMES[ranked.age - 1]} from base stats: damage and bonus damage, armor, hit points, range and cost. Upgrades and micro change real fights.</p>
            </article>
          </>
        )}
        <article className="panel" data-rv>
          <h3 className="ph3">About</h3>
          {u.description && <p className="quote">“{u.description}”</p>}
          <div className="chips">{u.type.map((x) => <span key={x} className="chip">{x}</span>)}{u.limit ? <span className="chip">Limit {u.limit}</span> : null}</div>
          {u.trainedAt && u.trainedAt.length > 0 && <p className="small"><b>Trained at</b> {u.trainedAt.join(', ')}</p>}
          {u.batch ? <p className="small"><b>Trained in batches of</b> {u.batch}</p> : null}
          {u.ageByCiv && <p className="small muted">Different age for: {Object.entries(u.ageByCiv).map(([c, a]) => `${civById.get(c)?.name ?? c} (${AGE_NAMES[a - 1]})`).join(', ')}</p>}
        </article>
        {u.abilities && u.abilities.length > 0 && <article className="panel" data-rv><h3 className="ph3">Abilities</h3><div className="chips">{u.abilities.map((a) => <span key={a} className="chip">{a}</span>)}</div></article>}
        <article className="panel flowing" data-rv>
          <h3 className="ph3">Available to · {civList.length}</h3>
          <div className="flagrow">
            {civList.map((c) => (
              <Link key={c.id} to={`/aoe4/civs/${c.id}`} className="flaglink" title={c.name}><Flag civ={c} className="flag-xs" />{c.name}</Link>
            ))}
          </div>
          {u.costByCiv && <p className="small muted">Different price for: {Object.keys(u.costByCiv).map((c) => civById.get(c)?.name ?? c).join(', ')}.</p>}
        </article>
        {u.overview && <article className="panel prose" data-rv><h3 className="ph3">Overview</h3><RichText text={u.overview} /></article>}
        {u.tactics && <article className="panel prose" data-rv><h3 className="ph3">Tactics</h3><RichText text={u.tactics} /></article>}
        {(prev || next) && (
          <nav className="pager" aria-label={`Other ${CATEGORY_NAMES[cat].toLowerCase()} units`}>
            {prev && <Link to={`/aoe4/units/${prev.id}`} className="umini"><Portrait u={prev} size="s" /><span><small>Previous</small><b>{prev.name}</b></span></Link>}
            {next && <Link to={`/aoe4/units/${next.id}`} className="umini"><Portrait u={next} size="s" /><span><small>Next</small><b>{next.name}</b></span></Link>}
          </nav>
        )}
      </PagedFlow>
    </Screen>
  );
}

/* ======================= Matchup Advisor ======================= */

type Side = 'you' | 'vs';

function MatchupView() {
  const [params, setParams] = useSearchParams();
  const you = civById.has(params.get('you') ?? '') ? params.get('you')! : '';
  const vs = civById.has(params.get('vs') ?? '') ? params.get('vs')! : '';
  const [sheet, setSheet] = useState<Side | null>(null);
  const result = useMemo(() => (you && vs ? analyzeMatchup(you, vs) : null), [you, vs]);
  const write = (a: string, b: string) => {
    const next = new URLSearchParams();
    if (a) next.set('you', a);
    if (b) next.set('vs', b);
    setParams(next, { replace: true });
  };
  const pick = (id: string) => { write(sheet === 'you' ? id : you, sheet === 'vs' ? id : vs); setSheet(null); };
  const swap = () => vt(() => write(vs, you));

  return (
    <Screen className={`mu-screen ${result ? 'mu-done' : ''}`} head={(
      <>
        {!result && (
          <header className="mu-intro">
            <h1 className="shead-t"><SplitTitle text="Matchup Advisor" /></h1>
            <p>Pick your civilization and your opponent’s. You get an opening, landmark picks, an army for each age and the counters to watch for, worked out from both rosters.</p>
          </header>
        )}
        {result && <h1 className="sr">Matchup Advisor: {result.you.name} against {result.opp.name}</h1>}
        <section className="duel" data-rv>
          <div className="duel-side p1"><SlotButton id={you} who="You" big={!result} onClick={() => setSheet('you')} /></div>
          <div className="duel-mid">
            <button type="button" className="crest" onClick={swap} disabled={!you && !vs} title="Swap sides" aria-label="Swap sides"><span>VS</span><i aria-hidden="true">⇄</i></button>
          </div>
          <div className="duel-side p2 right"><SlotButton id={vs} who="Opponent" big={!result} onClick={() => setSheet('vs')} /></div>
        </section>
        {!result && <p className="mu-next">{you || vs ? `Now choose ${you ? 'your opponent’s' : 'your'} civilization.` : 'Choose both civilizations to see the matchup.'}</p>}
      </>
    )}>
      {result && <Result r={result} key={`${you}-${vs}`} />}
      {sheet && <CivSheet title={`Choose a civilization: ${sheet === 'you' ? 'you' : 'opponent'}`} value={sheet === 'you' ? you : vs} onPick={pick} onClose={() => setSheet(null)} />}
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

function SlotButton({ id, who, big, onClick }: { id: string; who: string; big: boolean; onClick: () => void }) {
  const civ = civById.get(id);
  return (
    <button type="button" className={`slot spot ${big ? 'slot-big' : ''} ${civ ? '' : 'empty'}`} onClick={onClick}>
      {civ ? <Flag civ={civ} className={big ? 'flag-lg' : 'flag-sm'} /> : <span className="slot-blank" aria-hidden="true">+</span>}
      <span className="slot-text"><small>{who}</small><b>{civ ? civ.name : 'Choose…'}</b>{big && civ && <em>{civ.focus}</em>}</span>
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
        <PagedGrid label="Civilizations" id={`sheet:${q}`} min={[126, 176]} row={56} gap={8}
          items={groups.flatMap(([, l]) => l).filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()))}
          empty={<p className="empty">No civilization matches.</p>}
          render={(c) => (
            <button key={c.id} type="button" className={`pickciv spot ${c.id === value ? 'on' : ''}`} onClick={() => onPick(c.id)}>
              <Flag civ={c} className="flag-sm" /><span><b>{c.name}</b><small>{shortGroup(groupOf(c))}</small></span>
            </button>
          )} />
      </div>
    </dialog>
  );
}

const pct = (v: number) => `${v >= 0 ? '+' : '−'}${Math.round((Math.exp(Math.abs(v)) - 1) * 100)}%`;
const AGE_OF: Record<string, number> = { 'Dark Age': 1, 'Feudal Age': 2, 'Castle Age': 3, 'Imperial Age': 4 };

function Result({ r }: { r: MatchupResult }) {
  const share = Math.round(50 + r.favor * 40);
  return (
    <Tabs tabs={[
      { v: 'plan', label: 'Game plan', body: (
        <PagedFlow label="Game plan" id="plan" col={260} maxCols={2}>
          <section className="clash each" data-rv>
            <ClashCanvas you={r.you} opp={r.opp} favor={r.favor} />
            <div className="verdict">
              <div className="verdict-sides">
                <Link to={`/aoe4/civs/${r.you.id}`} className="p1">{r.you.name}</Link>
                <Link to={`/aoe4/civs/${r.opp.id}`} className="p2">{r.opp.name}</Link>
              </div>
              <p className={`verdict-l ${r.favor > 0.08 ? 'up' : r.favor < -0.08 ? 'down' : 'even'}`}>{r.favorLabel}</p>
              <div className="favor" title={`Estimated edge: ${share}%`}><i style={{ '--w': `${share}%` } as CSSProperties} /><span className="favor-tick" /></div>
              <p className="edges-l">Your army’s trades by age</p>
              <div className="edges">
                {PHASES.map((a) => (
                  <span key={a} className={`chip ${r.edges[a] > 0.03 ? 'up' : r.edges[a] < -0.03 ? 'down' : ''}`} title={`Army trade efficiency in the ${AGE_LABEL[a]}`}>
                    <AgeGem age={a} />{AGE_LABEL[a].replace(' Age', '')} {pct(r.edges[a])}
                  </span>
                ))}
              </div>
            </div>
          </section>
          <section className="strategy vellum each" data-rv>
            <p className="eyebrow">Recommended strategy</p>
            <h2 className="strategy-t">{OPENINGS[r.opening].name}</h2>
            <p className="strategy-sum">{OPENINGS[r.opening].summary}</p>
            <p><b>Why.</b> {cap(r.openingWhy)}</p>
            <ol className="plan">
              {r.plan.map((s, i) => (
                <li key={i} data-rv style={{ '--i': i } as CSSProperties}>
                  <span className="plan-phase"><AgeGem age={AGE_OF[s.phase]} />{s.phase}</span><span>{s.text}</span>
                </li>
              ))}
            </ol>
          </section>
          <p className="small muted">Advice is worked out from both rosters and unit stats. Balance patches change things: treat it as a starting point.</p>
        </PagedFlow>
      ) },
      ...(r.landmarks.length ? [{ v: 'landmarks', label: 'Landmarks', body: (
        <PagedFlow label="Landmarks to build" id="mlandmarks" col={260} maxCols={3}>
          {r.landmarks.map((l, i) => (
            <LandmarkStep key={i} age={l.age} why={l.why}>
              {[<LandmarkCard key={l.pick.name} it={l.pick} picked />, ...l.other.map((o) => <LandmarkCard key={o.name} it={o} faded />)]}
            </LandmarkStep>
          ))}
        </PagedFlow>
      ) }] : []),
      { v: 'army', label: 'Your army', body: (
        <PagedFlow label="Your army" id="army" col={260} maxCols={3}>
          {PHASES.map((a) => <ArmyPanel key={a} age={a} picks={r.army[a]} />)}
        </PagedFlow>
      ) },
      { v: 'theirs', label: 'Their army', body: (
        <PagedFlow label="Their army" id="theirs" col={260} maxCols={2}>
          <article className="panel p2-panel each" data-rv>
            <h3 className="ph3">What the {r.opp.name} will likely field</h3>
            {PHASES.map((a) => (
              <div key={a} className="armyrow">
                <span className="armyrow-age"><AgeGem age={a} />{AGE_LABEL[a]}</span>
                <div className="armyrow-units">{r.expected[a].map((u) => <UnitMini key={u.id} u={u} />)}</div>
              </div>
            ))}
          </article>
          {r.threats.length > 0 && (
            <article className="panel each" data-rv>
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
        <PagedFlow label="Strengths and weaknesses" id="edges" col={260} maxCols={3}>
          <article className="panel tone-good each" data-rv><h3 className="ph3">Your advantages</h3>{r.yourAdvantages.length ? <List items={r.yourAdvantages} /> : <p className="small muted">No clear edge on our numbers.</p>}</article>
          <article className="panel tone-bad each" data-rv><h3 className="ph3">Their advantages</h3>{r.oppAdvantages.length ? <List items={r.oppAdvantages} /> : <p className="small muted">No clear edge on our numbers.</p>}</article>
          <article className="panel tone-warn each" data-rv><h3 className="ph3">Their weaknesses</h3><List items={r.oppWeaknesses} /></article>
        </PagedFlow>
      ) },
      { v: 'matrix', label: 'Unit matrix', body: <Matrix m={r.matrix} /> },
    ]} />
  );
}

function ArmyPanel({ age, picks }: { age: Phase; picks: ArmyPick[] }) {
  return (
    <article className="panel army each" data-rv>
      <h3 className="ph3"><AgeGem age={age} />{AGE_LABEL[age]}</h3>
      <div className="mix" aria-hidden="true">{picks.map((p, i) => <i key={p.unit.id} className={`mix-${i}`} style={{ '--w': `${p.share}%` } as CSSProperties} />)}</div>
      <div className="picks">
        {picks.map((p, i) => (
          <div key={p.unit.id} className="pick">
            <span className={`ring mix-${i}`} style={{ '--p': p.share } as CSSProperties}><b>{Math.round(p.share)}%</b></span>
            <UnitMini u={p.unit} sub={p.role} />
            <span className="pick-why">{p.reason}</span>
          </div>
        ))}
      </div>
    </article>
  );
}

function heat(v: number) {
  const t = Math.max(-1, Math.min(1, Math.log(v) / Math.log(2.5)));
  return t >= 0 ? `rgba(77, 143, 230, ${0.14 + t * 0.62})` : `rgba(224, 87, 74, ${0.14 - t * 0.62})`;
}

/** Unit against unit. It shows as many rows and columns as fit; the rest are on the next pages. */
function Matrix({ m }: { m: MatchupResult['matrix'] }) {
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
  const small = size.w < 700;
  const nc = Math.max(1, Math.floor((size.w - (small ? 102 : 200)) / (small ? 47 : 82))), nr = Math.max(1, Math.floor((size.h - (small ? 62 : 80)) / 46));
  const cp = Math.max(1, Math.ceil(m.theirs.length / nc)), rp = Math.max(1, Math.ceil(m.mine.length / nr));
  const c = Math.min(at.c, cp - 1), r = Math.min(at.r, rp - 1);
  const cols = m.theirs.slice(c * nc, (c + 1) * nc), rows = m.mine.slice(r * nr, (r + 1) * nr);
  const step = (what: string, i: number, n: number, set: (i: number) => void) => n > 1 && (
    <span className="mxstep">
      <button type="button" className="pgbtn" disabled={!i} onClick={() => set(i - 1)} aria-label={`Previous: ${what}`}>‹</button>
      <span>{what} {i + 1}/{n}</span>
      <button type="button" className="pgbtn" disabled={i >= n - 1} onClick={() => set(i + 1)} aria-label={`Next: ${what}`}>›</button>
    </span>
  );
  return (
    <>
      <p className="tabnote">Your units (rows) against theirs in the {AGE_LABEL[m.age]}, at equal cost. Above 1.0, yours wins.</p>
      <div className="pgbox" ref={box}>
        {size.w > 0 && (
          <table className="matrix">
            <thead><tr><th />{cols.map((t) => <th key={t.id} title={t.name}><Link to={`/aoe4/units/${t.id}`}><Portrait u={t} size="s" /><small>{t.name}</small></Link></th>)}</tr></thead>
            <tbody>
              {rows.map((u, i) => (
                <tr key={u.id}>
                  <th className="rowh"><Link to={`/aoe4/units/${u.id}`}><Portrait u={u} size="s" /><span>{u.name}</span></Link></th>
                  {cols.map((t, j) => { const v = m.values[r * nr + i][c * nc + j]; return <td key={t.id} style={{ background: heat(v) }}>{v.toFixed(2)}</td>; })}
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

/* ======================= 404 ======================= */

function NotFoundView() {
  return (
    <div className="wrap nf">
      <p className="eyebrow">Off the map</p>
      <h1 className="ph-title">Lost in the fog</h1>
      <p className="lead">This page is not on our map.</p>
      <Link to="/aoe4" className="btn btn-gold">Back to the overview</Link>
    </div>
  );
}

/* ---------- routes ---------- */

export function Hub() {
  return <A4Page><HubView /></A4Page>;
}
export function CivList() {
  return <A4Page title="Civilizations"><CivListView /></A4Page>;
}
export function CivPage() {
  const { id = '' } = useParams();
  return <A4Page title={civById.get(id)?.name ?? 'Not found'}><CivPageView key={id} /></A4Page>;
}
export function UnitsList() {
  return <A4Page title="Units"><UnitsListView /></A4Page>;
}
export function UnitPage() {
  const { id = '' } = useParams();
  return <A4Page title={unitById.get(id)?.name ?? 'Not found'}><UnitPageView key={id} /></A4Page>;
}
export function Matchup() {
  return <A4Page title="Matchup Advisor"><MatchupView /></A4Page>;
}
