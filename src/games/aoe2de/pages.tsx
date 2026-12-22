/* Every Age of Empires II page: overview, civilizations and units. The Matchup Advisor is in matchup.tsx.
   Each page is one screen (components/paged.tsx) inside A2Page, which scopes the theme's page styles (.a2). */
import { Fragment, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Choice, PagedFlow, PagedGrid, Screen } from '../../components/paged';
import {
  AGE_ROMAN, ageFor, ageName, bestOfLine, buildingById, buildings, CATEGORY_NAMES, categoryOf, civById, civs, className, hasCiv, meta, statsFor, techById, techPriceFor, techsFor, totalCost,
  trainedAtFor, unitById, unitLine, units, type Age, type Building, type Category, type Civ, type Resolved, type StatIcon, type Tech, type Unit,
} from './data';
import { efficiency, explain, fieldAt, fighter, fights, forBuildings, type Fighter } from './engine/combat';
import { expected, lacks, PHASE_NAMES, PHASES, plural, type Phase } from './engine/matchup';
import { general, inFocus, pool, strengths, TYPE_NAMES, TYPES, yardstick, type Strengths, type TypeKey } from './engine/ratings';
import { A2Page, AgeGem, Bar, Cost, CountUp, Emblem, focusOf, Img, kindLabel, Pick, Portrait, RoseWindow, Search, Seg, Sheet, Stat, UnitMini, unitTo, vt, windowCiv } from './ui';
import type { WindowCiv } from './rose';
import { MatchupView } from './matchup';

/** The 56 civs side by side take a moment to work out, so the page draws first and the bars follow. */
function useStrengths() {
  const [s, set] = useState<Map<string, Strengths> | null>(null);
  useEffect(() => { const t = setTimeout(() => set(strengths()), 60); return () => clearTimeout(t); }, []);
  return s;
}
const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name);
const allCivs = [...civs].sort(byName);

/* ======================= Overview ======================= */

function HubView() {
  const ring = useMemo(() => allCivs.map(windowCiv), []);
  const [at, setAt] = useState(() => Math.floor(Math.random() * ring.length));
  const [hover, setHover] = useState<WindowCiv | null>(null);
  useEffect(() => {
    if (hover) return;
    const t = setInterval(() => setAt((i) => (i + 1) % ring.length), 5200);
    return () => clearInterval(t);
  }, [hover, ring]);
  const shown = hover ?? ring[at];
  const civ = civById.get(shown.id)!;
  const n = meta.counts;
  return (
    <section className="hero hero-only">
      <div className="hero-window"><RoseWindow civs={ring} featured={shown} onHover={setHover} /></div>
      <div className="hero-copy">
        <h1 className="hero-title">Age of Empires II</h1>
        <p className="hero-sub"><span>Definitive Edition</span></p>
        <dl className="herostats">
          <div><dt>Civilizations</dt><dd><CountUp to={n.civs} /></dd></div>
          <div><dt>Units</dt><dd><CountUp to={n.units} /></dd></div>
          <div><dt>Technologies</dt><dd><CountUp to={n.techs} /></dd></div>
          <div><dt>Buildings</dt><dd><CountUp to={n.buildings} /></dd></div>
        </dl>
        <Link to={`/aoe2de/civs/${civ.id}`} className="hero-civ" key={civ.id}>
          <Emblem civ={civ} size="l" />
          <span><b>{civ.name}</b><small>{civ.focus}</small><em>{civ.bonuses.find((b) => /unit|infantry|archer|cavalry|camel|knight|attack|HP/i.test(b)) ?? civ.bonuses[0]}</em></span>
        </Link>
        <p className="hero-hint" aria-hidden="true">Drag the window to turn it. Click a shield to open its civilization.</p>
      </div>
    </section>
  );
}

/* ======================= Civilizations ======================= */

export function Head({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <>
      <header className="shead"><h1 className="shead-t">{title}</h1>{note && <p>{note}</p>}</header>
      {children && <div className="stools">{children}</div>}
    </>
  );
}

const FOCI = ['Infantry', 'Archer', 'Cavalry', 'Camel', 'Elephant', 'Siege', 'Gunpowder', 'Monk', 'Naval', 'Defensive'] as const;
const hasFocus = (c: Civ, f: string) => focusOf(c).split(' and ').some((w) => w === f || (f === 'Archer' && /Archer$/.test(w)));
const focusLabel = (f: string) => (f === 'Archer' ? 'Archers' : f === 'Camel' ? 'Camels' : f === 'Elephant' ? 'Elephants' : f === 'Monk' ? 'Monks' : f);
type CivSort = 'name' | TypeKey | 'a2' | 'a3' | 'a4';

function CivListView() {
  const [focus, setFocus] = useState('all');
  const [sort, setSort] = useState<CivSort>('name');
  const [q, setQ] = useState('');
  const power = useStrengths();
  const items = [{ v: 'all', label: 'All', n: civs.length }, ...FOCI.map((f) => ({ v: f as string, label: focusLabel(f), n: civs.filter((c) => hasFocus(c, f)).length }))];
  const list = useMemo(() => {
    const val = (c: Civ) => { const p = power?.get(c.id); return !p || sort === 'name' ? 0 : sort[0] === 'a' && sort.length === 2 ? p.age[Number(sort[1]) as Phase] : p.type[sort as TypeKey]; };
    return allCivs.filter((c) => (focus === 'all' || hasFocus(c, focus)) && c.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => val(b) - val(a));
  }, [focus, sort, q, power]);
  const pick = (v: string) => vt(() => setFocus(v));
  return (
    <Screen head={(
      <Head title="Civilizations" note="Bars place each civ among all 56, estimated from its real unit stats in the Imperial Age.">
        <div className="focus-row"><Choice label="Focus" value={focus} onChange={pick} items={items}><Seg label="Focus" value={focus} onChange={pick} items={items} /></Choice></div>
        <Pick label="Sort by" value={sort} onChange={(v) => vt(() => setSort(v))}>
          <option value="name">Sort: A to Z</option>
          {TYPES.map((t) => <option key={t} value={t}>Best {TYPE_NAMES[t].toLowerCase()}</option>)}
          <option value="a2">Strongest in Feudal</option><option value="a3">Strongest in Castle</option><option value="a4">Strongest in Imperial</option>
        </Pick>
        <Search what="civs" value={q} onChange={setQ} />
        <p className="barkey">{TYPES.map((t) => <span key={t} className={`k-${t}`}><i />{TYPE_NAMES[t]}</span>)}</p>
      </Head>
    )}>
      <PagedGrid label="Civilizations" id={`${focus}:${sort}:${q}`} items={list} min={[140, 214]} row={[62, 112]} gap={10}
        render={(c) => <CivTile key={c.id} c={c} p={power?.get(c.id)} />} empty={<p className="empty">No civilization matches.</p>} />
    </Screen>
  );
}

function CivTile({ c, p }: { c: Civ; p?: Strengths }) {
  return (
    <Link to={`/aoe2de/civs/${c.id}`} className="card civt">
      <Emblem civ={c} />
      <span className="civt-t"><b>{c.name}</b><small>{focusOf(c)}</small></span>
      <span className="bars4" aria-label={p ? TYPES.map((t) => `${TYPE_NAMES[t]} ${Math.round(p.type[t] * 100)} of 100`).join(', ') : undefined}>
        {TYPES.map((t) => <Bar key={t} label={TYPE_NAMES[t]} v={p ? p.type[t] : 0} cls={`k-${t}`} />)}
      </span>
    </Link>
  );
}

/* ======================= Civilization page ======================= */

const CIV_TABS = [
  { v: 'overview', label: 'Overview' }, { v: 'units', label: 'Units' }, { v: 'techs', label: 'Technologies' }, { v: 'tree', label: 'Tech tree' }, { v: 'strategy', label: 'Strategy' },
] as const;
type CivTab = (typeof CIV_TABS)[number]['v'];

function CivPageView() {
  const { id = '' } = useParams();
  const civ = civById.get(id);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const tab: CivTab = CIV_TABS.find((t) => t.v === params.get('tab'))?.v ?? 'overview';
  if (!civ) return <NotFoundView />;
  const setTab = (t: CivTab) => vt(() => setParams(t === 'overview' ? {} : { tab: t }, { replace: true }));
  const items = CIV_TABS.map((t) => ({ ...t }));
  return (
    <Screen className="civ-screen" head={(
      <>
        <section className="civbar" style={{ '--orn': `url("${civ.ornament}")` } as CSSProperties}>
          <Emblem civ={civ} size="xl" />
          <div className="civbar-copy">
            <nav className="crumbs" aria-label="Breadcrumb"><Link to="/aoe2de/civs">Civilizations</Link></nav>
            <h1 className="shead-t">{civ.name}</h1>
            <p>{civ.focus}</p>
          </div>
          <Pick label="Plan a 1v1 against" value="" onChange={(v) => v && navigate(`/aoe2de/1v1?you=${civ.id}&vs=${v}`)}>
            <option value="">Plan a 1v1 against…</option>
            {allCivs.filter((c) => c.id !== civ.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Pick>
        </section>
        <Choice label="Section" value={tab} onChange={setTab} items={items}><Seg label="Sections" className="seg-tabs" value={tab} onChange={setTab} items={items} /></Choice>
      </>
    )}>
      <Fragment key={tab}>
        {tab === 'overview' && <CivOverview civ={civ} />}
        {tab === 'units' && <CivUnits civ={civ} />}
        {tab === 'techs' && <CivTechs civ={civ} />}
        {tab === 'tree' && <CivTree civ={civ} />}
        {tab === 'strategy' && <CivStrategy civ={civ} />}
      </Fragment>
    </Screen>
  );
}

export const List = ({ items, cls = '' }: { items: string[]; cls?: string }) => <ul className={`dl ${cls}`}>{items.map((s, i) => <li key={i}>{s}</li>)}</ul>;

function CivOverview({ civ }: { civ: Civ }) {
  const p = useStrengths()?.get(civ.id);
  const uniques = civ.uniqueUnits.map((id) => unitById.get(id)!).filter(Boolean);
  const regionals = civ.regionalUnits.map((id) => unitById.get(id)!).filter((u) => u && u.line === u.id);
  return (
    <PagedFlow label="Overview" id="overview" col={260} maxCols={3}>
      <article className="leaf"><h2>Civilization bonuses</h2><List items={civ.bonuses} />
        <h3>Team bonus</h3><p>{civ.teamBonus}</p></article>
      <article className="leaf"><h2>Unique units</h2>
        {uniques.map((u) => <UnitMini key={u.id} u={u} civ={civ.id} sub={u.strongVs ? `Strong against ${u.strongVs}` : u.description} right={<AgeGem age={ageFor(u, civ.id)} />} />)}
      </article>
      <article className="leaf"><h2>Unique technologies</h2>
        {civ.uniqueTechs.map((t) => (
          <div key={t.id} className="trow"><Portrait u={t} size="s" /><div><b>{t.name}</b><p>{t.effect}</p><Cost cost={t.cost} /></div><AgeGem age={t.age} /></div>
        ))}
      </article>
      <article className="leaf"><h2>Place among the 56 civs</h2>
        <div className="bars-l">
          {TYPES.map((t) => <Bar key={t} label={TYPE_NAMES[t]} v={p ? p.type[t] : 0} cls={`k-${t}`} />)}
          <hr />
          {PHASES.map((a) => <Bar key={a} label={PHASE_NAMES[a]} v={p ? p.age[a] : 0} />)}
        </div>
        <p className="fine">A full bar is the best of all 56. Estimated from unit stats with this civ's bonuses and techs; economy bonuses are not counted.</p>
      </article>
      {regionals.length > 0 && (
        <article className="leaf"><h2>Regional units</h2>{regionals.map((u) => <UnitMini key={u.id} u={u} civ={civ.id} sub={kindLabel(u)} right={<AgeGem age={ageFor(u, civ.id)} />} />)}</article>
      )}
      {civ.uniqueBuildings.length > 0 && (
        <article className="leaf"><h2>Special buildings</h2>
          {civ.uniqueBuildings.map((b) => buildingById.get(b)!).filter(Boolean).map((b) => (
            <div key={b.id} className="trow"><Portrait u={b} size="s" /><div><b>{b.name}</b><p>{b.description}</p><Cost cost={statsFor(b, civ.id, { age: ageFor(b, civ.id) }).cost} /></div><AgeGem age={ageFor(b, civ.id)} /></div>
          ))}
        </article>
      )}
    </PagedFlow>
  );
}

const CATS: Category[] = ['infantry', 'archer', 'cavalry', 'cavalry-archer', 'siege', 'monk', 'naval', 'economic', 'hero'];

function CivUnits({ civ }: { civ: Civ }) {
  const own = civ.units.map((id) => unitById.get(id)!).filter(Boolean);
  const [cat, setCat] = useState<'army' | Category>('army');
  const army: Category[] = ['infantry', 'archer', 'cavalry', 'cavalry-archer', 'siege', 'hero'];
  const of = (c: 'army' | Category) => own.filter((u) => (c === 'army' ? army.includes(categoryOf(u)) : categoryOf(u) === c))
    .sort((a, b) => CATS.indexOf(categoryOf(a)) - CATS.indexOf(categoryOf(b)) || a.line.localeCompare(b.line) || ageFor(a, civ.id) - ageFor(b, civ.id) || totalCost(a.cost) - totalCost(b.cost));
  const items = [{ v: 'army' as const, label: 'Land army', n: of('army').length }, ...CATS.map((c) => ({ v: c, label: CATEGORY_NAMES[c], n: of(c).length })).filter((x) => x.n)];
  const pick = (v: 'army' | Category) => vt(() => setCat(v));
  return (
    <>
      <div className="stools stools-in"><Choice label="Kind" value={cat} onChange={pick} items={items}><Seg label="Kind" value={cat} onChange={pick} items={items} /></Choice></div>
      <UnitGrid list={of(cat)} civ={civ.id} id={cat} />
    </>
  );
}

const UnitGrid = ({ list, civ, id, steps }: { list: Unit[]; civ?: string; id: string; steps?: boolean }) => (
  <PagedGrid label="Units" id={id} items={list} min={[140, 212]} row={[52, 92]} gap={8} render={(u) => <UnitCard key={u.id} u={u} civ={civ} steps={steps} />} empty={<p className="empty">No unit matches.</p>} />
);

function UnitCard({ u, civ, steps }: { u: Unit; civ?: string; steps?: boolean }) {
  const age = ageFor(u, civ), s = statsFor(u, civ, { age });
  const n = steps ? unitLine(u.id).length : 1;
  return (
    <Link to={unitTo(u, civ)} className="card ucard">
      <span className="ucard-art"><Portrait u={u} /><AgeGem age={age} /></span>
      <span className="ucard-t"><b>{u.name}</b><Cost cost={s.cost} />
        <span className="ucard-s">
          <Stat k="hp" v={s.hp} label="Hit points" />{s.attack ? <Stat k={s.attackType === 'pierce' ? 'pierce-attack' : 'attack'} v={s.attack} label="Attack" /> : null}
          <Stat k="armor" v={`${s.armor}/${s.pierceArmor}`} label="Melee and pierce armour" />
        </span>
      </span>
      {n > 1 && <span className="steps" title={`${n} units in this line`}><span>{n} steps</span><i>+{n - 1}</i></span>}
    </Link>
  );
}

/* ---------- technologies ---------- */

const TECH_HOMES = ['blacksmith', 'university', 'castle', 'monastery', 'barracks', 'archery-range', 'stable', 'siege-workshop', 'dock', 'town-center', 'market', 'mill', 'lumber-camp', 'mining-camp'];
const homeOf = (t: Tech) => TECH_HOMES.find((b) => t.building.includes(b)) ?? t.building[0];
/** Techs that belong to a civ's tech tree: its own, and the ones crossed out there. Upgrades of units are shown as units. */
const treeTechs = (civ: Civ, has: boolean) => (has ? civ.techs : civ.missingTechs).map((id) => techById.get(id)!).filter((t) => t && t.kind !== 'age' && t.kind !== 'upgrade');

function CivTechs({ civ }: { civ: Civ }) {
  const [has, setHas] = useState<'has' | 'not'>('has');
  const [home, setHome] = useState('all');
  const [open, setOpen] = useState<Tech | null>(null);
  const all = useMemo(() => treeTechs(civ, has === 'has').sort((a, b) => Number(b.kind === 'unique') - Number(a.kind === 'unique') || TECH_HOMES.indexOf(homeOf(a)) - TECH_HOMES.indexOf(homeOf(b)) || ageFor(a, civ.id) - ageFor(b, civ.id)), [civ, has]);
  const list = all.filter((t) => home === 'all' || homeOf(t) === home);
  const homes = TECH_HOMES.filter((h) => all.some((t) => homeOf(t) === h));
  const items = [{ v: 'has' as const, label: 'Has', n: treeTechs(civ, true).length }, { v: 'not' as const, label: 'Missing', n: treeTechs(civ, false).length }];
  const pick = (v: 'has' | 'not') => vt(() => { setHas(v); setHome('all'); });
  return (
    <>
      <div className="stools stools-in">
        <Seg label="Show" value={has} onChange={pick} items={items} />
        <Pick label="Building" value={home} onChange={(v) => vt(() => setHome(v))}><option value="all">Every building</option>{homes.map((h) => <option key={h} value={h}>{buildingById.get(h)?.name ?? h}</option>)}</Pick>
      </div>
      <PagedGrid label="Technologies" id={`${has}:${home}`} items={list} min={[140, 268]} row={[64, 104]} gap={8} empty={<p className="empty">Nothing here: this civ has them all.</p>}
        render={(t) => (
          <button type="button" key={t.id} className={`card tcard ${has === 'not' ? 'off' : ''} ${t.kind === 'unique' ? 'own' : ''}`} onClick={() => setOpen(t)}>
            <span className="ucard-art"><Portrait u={t} /><AgeGem age={ageFor(t, civ.id)} /></span>
            <span className="ucard-t"><b>{t.name}</b><small>{t.effect}</small></span>
          </button>
        )} />
      {open && <TechSheet t={open} civ={civ} onClose={() => setOpen(null)} />}
    </>
  );
}

function TechSheet({ t, civ, onClose }: { t: Tech; civ?: Civ; onClose: () => void }) {
  const lacking = !!civ && !hasCiv(t, civ.id);
  const price = techPriceFor(t, civ?.id, ageFor(t, civ?.id));
  return (
    <Sheet title={t.name} onClose={onClose} className="a2dlg-s">
      <div className="tsheet">
        <Portrait u={t} size="l" />
        <div className="tsheet-f"><span><AgeGem age={ageFor(t, civ?.id)} /> {ageName(ageFor(t, civ?.id))}</span><span>{buildingById.get(homeOf(t))?.name}</span><Cost cost={price.cost} /><span>{price.time ? `${price.time} seconds` : 'Instant'}</span></div>
        {lacking && <p className="lackmark">The {civ.name} cannot research this.</p>}
        <p>{t.effect}</p>
        <p className="fine">{t.kind === 'unique' ? 'Unique technology.' : `${t.civs.length} of ${civs.length} civs have it.`}{t.requires?.length ? ` Needs ${t.requires.map((r) => techById.get(r)?.name ?? r).join(', ')} first.` : ''}</p>
      </div>
    </Sheet>
  );
}

/* ---------- tech tree ---------- */

const TREE_PARTS = { army: 'Army', upgrades: 'Upgrades', economy: 'Economy', sea: 'Navy', lack: 'What it lacks' };
type TreePart = keyof typeof TREE_PARTS;
const partOf = (b: string): TreePart => (['barracks', 'archery-range', 'stable', 'siege-workshop', 'castle', 'krepost', 'donjon'].includes(b) ? 'army' : ['blacksmith', 'university', 'monastery', 'fortified-church'].includes(b) ? 'upgrades' : ['dock', 'harbor'].includes(b) ? 'sea' : 'economy');

interface Node { key: string; name: string; icon: string; to?: string; tech?: Tech; age: Age; off: boolean; kind: string }

function CivTree({ civ }: { civ: Civ }) {
  const [open, setOpen] = useState<Tech | null>(null);
  const [part, setPart] = useState<TreePart>('army');
  const { blocks, gone } = useMemo(() => {
    const node = (u: Unit, off: boolean): Node => ({ key: u.id, name: u.name, icon: u.icon, to: unitTo(u, off ? undefined : civ.id), age: ageFor(u, civ.id), off, kind: u.kind === 'unique' ? 'n-own' : 'n-unit' });
    const tnode = (t: Tech, off: boolean): Node => ({ key: t.id, name: t.name, icon: t.icon, tech: t, age: ageFor(t, civ.id), off, kind: t.kind === 'unique' ? 'n-own' : 'n-tech' });
    const own = civ.units.map((id) => unitById.get(id)!), not = civ.missingUnits.map((id) => unitById.get(id)!);
    const ownT = treeTechs(civ, true), notT = treeTechs(civ, false);
    const order = ['barracks', 'archery-range', 'stable', 'siege-workshop', 'castle', 'blacksmith', 'university', 'monastery', 'dock', 'town-center', 'market', 'mill', 'lumber-camp', 'mining-camp'];
    const list: Building[] = buildings.filter((b) => civ.buildings.includes(b.id)).sort((a, b) => (order.indexOf(a.id) + 1 || 99) - (order.indexOf(b.id) + 1 || 99));
    const seen = new Set<string>();
    const blocks = list.map((b) => {
      const us = [...own.filter((u) => trainedAtFor(u, civ.id).some((t) => t.building === b.id)).map((u) => [u, false] as const), ...not.filter((u) => u.building === b.id).map((u) => [u, true] as const)];
      const lines = [...new Set(us.map(([u]) => u.line))].map((l) => { const steps = unitLine(l); return us.filter(([u]) => u.line === l).sort((x, y) => steps.indexOf(x[0]) - steps.indexOf(y[0])).map(([u, off]) => node(u, off)); });
      const ts = [...ownT.map((t) => [t, false] as const), ...notT.map((t) => [t, true] as const)].filter(([t]) => (homeOf(t) === b.id || (!civ.buildings.includes(homeOf(t)) && t.building.includes(b.id))) && !seen.has(t.id));
      ts.forEach(([t]) => seen.add(t.id));
      return { b, lines, techs: ts.sort((x, y) => ageFor(x[0], civ.id) - ageFor(y[0], civ.id)).map(([t, off]) => tnode(t, off)) };
    }).filter((x) => x.lines.length || x.techs.length);
    const gone = [...not.map((u) => node(u, true)), ...notT.map((t) => tnode(t, true)),
      ...civ.missingBuildings.map((id) => buildingById.get(id)!).filter((b) => b && !notT.some((t) => t.name === b.name)).map((b): Node => ({ key: `b-${b.id}`, name: b.name, icon: b.icon, age: b.age, off: true, kind: 'n-bld' }))];
    return { blocks, gone };
  }, [civ]);
  const parts = (Object.keys(TREE_PARTS) as TreePart[]).map((v) => ({ v, label: TREE_PARTS[v], ...(v === 'lack' ? { n: gone.length } : {}) }));
  const pickPart = (v: TreePart) => vt(() => setPart(v));
  const chip = (n: Node) => {
    const inner = <><Img src={n.icon} alt="" eager /><span>{n.name}</span></>;
    const cls = `tnode ${n.kind} ${n.off ? 'off' : ''}`, title = `${n.name} · ${ageName(n.age)}${n.off ? ' · missing' : ''}`;
    return n.tech ? <button type="button" key={n.key} className={cls} title={title} onClick={() => setOpen(n.tech!)}>{inner}</button>
      : n.to ? <Link key={n.key} to={n.to} className={cls} title={title}>{inner}</Link> : <span key={n.key} className={cls} title={title}>{inner}</span>;
  };
  return (
    <>
      <div className="tabnote treehead">
        <Choice label="Part" value={part} onChange={pickPart} items={parts}><Seg label="Part" value={part} onChange={pickPart} items={parts} /></Choice>
        <span className="key"><span className="tnode n-unit">Unit</span><span className="tnode n-tech">Technology</span><span className="tnode n-own">Unique</span><span className="tnode n-unit off">Missing</span></span>
      </div>
      <PagedFlow label="Tech tree" id={`tree:${part}`} key={part} col={260} gap={14} maxCols={part === 'lack' ? 1 : 4}>
        {part === 'lack' && <article className="branch lacking"><h2>What the {civ.name} lack</h2><div className="tnodes">{gone.map(chip)}</div></article>}
        {blocks.filter(({ b }) => partOf(b.id) === part).map(({ b, lines, techs: ts }) => (
          <article key={b.id} className="branch">
            <h2><Img src={b.icon} alt="" eager />{b.name}</h2>
            {lines.map((l) => <div key={l[0].key} className="tnodes line">{l.map(chip)}</div>)}
            {ts.length > 0 && <div className="tnodes">{ts.map(chip)}</div>}
          </article>
        ))}
      </PagedFlow>
      {open && <TechSheet t={open} civ={civ} onClose={() => setOpen(null)} />}
    </>
  );
}

/* ---------- strategy, worked out from the data ---------- */

function CivStrategy({ civ }: { civ: Civ }) {
  const ages = useMemo(() => PHASES.map((a) => {
    const core = expected(civ, a);
    const ups = techsFor(core[0].u, civ.id, a).filter((t) => ageFor(t, civ.id) === a).slice(0, 6);
    // What stops the main unit among the units every opponent could have.
    const stops = [...yardstick(a)].filter((f) => f.u.id !== core[0].u.id).sort((x, y) => efficiency(y, core[0]) - efficiency(x, core[0])).slice(0, 2).filter((f) => efficiency(f, core[0]) > 1.1);
    return { a, core, ups, stops };
  }), [civ]);
  const late = pool(civ.id, 4);
  const cheap = late.filter((f) => !f.s.cost.gold).sort((a, b) => general(b, 4) - general(a, 4)).slice(0, 3);
  const siege = [...new Set(['battering-ram', 'armored-elephant', 'mangonel', 'scorpion', 'trebuchet', 'bombard-cannon', 'rocket-cart', 'traction-trebuchet'].map((l) => bestOfLine(l, civ.id)).filter((u): u is Unit => !!u))];
  const holes = ages[2].core.map((f) => ({ f, no: lacks(f.u, civ.id, 4) })).filter((x) => x.no.length);
  return (
    <PagedFlow label="Strategy" id="strategy" col={260} maxCols={3}>
      {ages.map(({ a, core, ups, stops }) => (
        <article key={a} className="leaf">
          <h2><AgeGem age={a} />{PHASE_NAMES[a]}: lean on</h2>
          {core.map((f, i) => <UnitMini key={f.u.id} u={f.u} civ={civ.id} sub={i ? 'Second choice, another kind of unit' : inFocus(f.u, civ.focus) ? 'What this civ is built for' : f.u.kind === 'unique' ? 'Unique unit' : 'Best value for this civ'} />)}
          {ups.length > 0 && <><h3>Research for {plural(core[0].u)}</h3><TechRow list={ups} /></>}
          {stops.length > 0 && <><h3>Watch out for</h3>{stops.map((f) => <UnitMini key={f.u.id} u={f.u} sub={explain(f, core[0])} />)}</>}
        </article>
      ))}
      {cheap.length > 0 && <article className="leaf"><h2>When gold runs out</h2>{cheap.map((f) => <UnitMini key={f.u.id} u={f.u} civ={civ.id} sub={<Cost cost={f.s.cost} />} />)}</article>}
      {siege.length > 0 && <article className="leaf"><h2>Siege it reaches</h2><div className="tight">{siege.map((u) => <UnitMini key={u.id} u={u} civ={civ.id} sub={ageName(ageFor(u, civ.id))} />)}</div></article>}
      {holes.length > 0 && <article className="leaf"><h2>Upgrades it never gets</h2>{holes.map(({ f, no }) => <Fragment key={f.u.id}><h3>{plural(f.u)}</h3><TechRow list={no} off /></Fragment>)}</article>}
      <p className="fine onoak">Worked out from unit stats, bonuses, upgrades and the civ's own focus. Economy bonuses and Monks are not counted.</p>
    </PagedFlow>
  );
}
export const TechRow = ({ list, off }: { list: Tech[]; off?: boolean }) => (
  <div className="tnodes">{list.map((t) => <span key={t.id} className={`tnode ${t.kind === 'unique' ? 'n-own' : 'n-tech'} ${off ? 'off' : ''}`} title={t.effect}><Img src={t.icon} alt="" eager /><span>{t.name}</span></span>)}</div>
);

/* ======================= Units ======================= */

type SortKey = 'kind' | 'name' | 'cost' | 'hp' | 'attack' | 'range' | 'speed' | 'pierce';
const SORTS: Record<SortKey, { label: string; f: (s: Resolved) => number }> = {
  kind: { label: 'Sort: by kind', f: () => 0 }, name: { label: 'Sort: A to Z', f: () => 0 }, cost: { label: 'Cheapest first', f: (s) => -totalCost(s.cost) }, hp: { label: 'Most hit points', f: (s) => s.hp },
  attack: { label: 'Highest attack', f: (s) => s.attack ?? 0 }, range: { label: 'Longest range', f: (s) => s.range ?? 0 }, speed: { label: 'Fastest', f: (s) => s.speed ?? 0 }, pierce: { label: 'Most pierce armour', f: (s) => s.pierceArmor },
};

function UnitsListView() {
  const [params, setParams] = useSearchParams();
  const cat = (CATS.find((c) => c === params.get('type')) ?? 'all') as 'all' | Category;
  const civ = civById.has(params.get('civ') ?? '') ? params.get('civ')! : '';
  const [age, setAge] = useState<'lines' | 'every' | '1' | '2' | '3' | '4'>('lines');
  const [sort, setSort] = useState<SortKey>('kind');
  const [q, setQ] = useState('');
  const set = (k: string, v: string) => vt(() => { const p = new URLSearchParams(params); if (v && v !== 'all') p.set(k, v); else p.delete(k); setParams(p, { replace: true }); });
  const base = useMemo(() => {
    const word = q.trim().toLowerCase();
    if (word) return units.filter((u) => u.name.toLowerCase().includes(word) && hasCiv(u, civ));
    if (age === 'lines') return civ ? [...new Set(units.map((u) => u.line))].map((l) => bestOfLine(l, civ)).filter((u): u is Unit => !!u) : units.filter((u) => u.line === u.id);
    return units.filter((u) => hasCiv(u, civ) && (age === 'every' || ageFor(u, civ) === Number(age)));
  }, [age, q, civ]);
  const list = useMemo(() => {
    const val = new Map(base.map((u) => [u, SORTS[sort].f(statsFor(u, civ || undefined, { age: ageFor(u, civ) }))]));
    const kind = (u: Unit) => ['common', 'regional', 'unique', 'hero'].indexOf(u.kind) * 100 + CATS.indexOf(categoryOf(u));
    return base.filter((u) => cat === 'all' || categoryOf(u) === cat).sort((a, b) => (sort === 'kind' ? kind(a) - kind(b) || unitLine(a.id).indexOf(a) - unitLine(b.id).indexOf(b) : val.get(b)! - val.get(a)!) || byName(a, b));
  }, [base, cat, sort, civ]);
  const cats = [{ v: 'all' as const, label: 'All', n: base.length }, ...CATS.map((c) => ({ v: c, label: CATEGORY_NAMES[c], n: base.filter((u) => categoryOf(u) === c).length })).filter((x) => x.n || x.v === cat)];
  return (
    <Screen head={(
      <Head title="Units" note={age === 'lines' && !q ? 'One card per upgrade line. Open one for every step, what it beats and what beats it.' : `${list.length} units. Open one to see what it beats and what beats it.`}>
        <div className="kind-row"><Choice label="Kind" value={cat} onChange={(v) => set('type', v)} items={cats}><Seg label="Kind" value={cat} onChange={(v) => set('type', v)} items={cats} /></Choice></div>
        <div className="srow4">
          <Pick label="Age" value={age} onChange={(v) => vt(() => setAge(v))}>
            <option value="lines">Upgrade lines</option><option value="every">Every upgrade step</option>
            {[1, 2, 3, 4].map((a) => <option key={a} value={a}>New in the {ageName(a)}</option>)}
          </Pick>
          <Pick label="Civilization" value={civ} onChange={(v) => set('civ', v)}><option value="">All civilizations</option>{allCivs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Pick>
          <Pick label="Sort by" value={sort} onChange={(v) => vt(() => setSort(v))}>{(Object.keys(SORTS) as SortKey[]).map((k) => <option key={k} value={k}>{SORTS[k].label}</option>)}</Pick>
          <Search what="units" value={q} onChange={setQ} />
        </div>
      </Head>
    )}>
      <UnitGrid list={list} civ={civ || undefined} id={[cat, civ, age, sort, q].join(':')} steps={age === 'lines' && !civ && !q} />
    </Screen>
  );
}

/* ======================= Unit page ======================= */

const UNIT_TABS = [{ v: 'stats', label: 'Stats' }, { v: 'fights', label: 'Counters' }, { v: 'upgrades', label: 'Upgrades' }, { v: 'civs', label: 'Who has it' }] as const;
type UnitTab = (typeof UNIT_TABS)[number]['v'];

function UnitPageView() {
  const { id = '' } = useParams();
  const u = unitById.get(id);
  const [params, setParams] = useSearchParams();
  if (!u) return <NotFoundView />;
  const tab: UnitTab = UNIT_TABS.find((t) => t.v === params.get('tab'))?.v ?? 'stats';
  const civ = u.civs.includes(params.get('civ') ?? '') ? civById.get(params.get('civ')!) : undefined;
  const set = (k: string, v: string) => vt(() => { const p = new URLSearchParams(params); if (v && v !== 'stats') p.set(k, v); else p.delete(k); setParams(p, { replace: true }); });
  const items = UNIT_TABS.map((t) => ({ ...t }));
  const line = unitLine(u.id).filter((x) => !civ || x.civs.includes(civ.id));
  const s = statsFor(u, civ?.id, { age: ageFor(u, civ?.id) });
  return (
    <Screen head={(
      <>
        <section className="ubar">
          <Portrait u={u} size="l" />
          <div className="civbar-copy">
            <nav className="crumbs" aria-label="Breadcrumb"><Link to={`/aoe2de/units?type=${categoryOf(u)}`}>{CATEGORY_NAMES[categoryOf(u)]}</Link></nav>
            <h1 className="shead-t">{u.name}</h1>
            <p>{kindLabel(u)} · {ageName(ageFor(u, civ?.id))}</p>
          </div>
          <div className="ubar-cost"><Cost cost={s.cost} /><span>{s.time} s to train</span></div>
          {line.length > 1 && (
            <nav className="ubar-line" aria-label="Upgrade line">
              {line.map((x) => <Link key={x.id} to={`${unitTo(x, civ?.id)}${tab !== 'stats' ? `${civ ? '&' : '?'}tab=${tab}` : ''}`} title={x.name} aria-current={x === u ? 'page' : undefined} replace><Portrait u={x} size="s" /></Link>)}
            </nav>
          )}
          <Pick label="See it as a civilization fields it" value={civ?.id ?? ''} onChange={(v) => set('civ', v)}>
            <option value="">{u.civs.length === civs.length ? 'As every civ' : 'Without a civ'}</option>{allCivs.filter((c) => u.civs.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Pick>
        </section>
        <Choice label="Section" value={tab} onChange={(v) => set('tab', v)} items={items}><Seg label="Sections" className="seg-tabs" value={tab} onChange={(v) => set('tab', v)} items={items} /></Choice>
      </>
    )}>
      <Fragment key={tab}>
        {tab === 'stats' && <UnitStats u={u} civ={civ} />}
        {tab === 'fights' && <UnitFights u={u} civ={civ} />}
        {tab === 'upgrades' && <UnitUpgrades u={u} civ={civ} />}
        {tab === 'civs' && <UnitCivs u={u} />}
      </Fragment>
    </Screen>
  );
}

const n1 = (v?: number) => (v === undefined ? undefined : String(Math.round(v * 100) / 100));
const ROWS: { label: string; icon?: StatIcon; f: (s: Resolved) => string | undefined; low?: boolean }[] = [
  { label: 'Hit points', icon: 'hp', f: (s) => n1(s.hp) },
  { label: 'Attack', icon: 'attack', f: (s) => (s.attack ? n1(s.attack) : undefined) },
  { label: 'Melee armour', icon: 'armor', f: (s) => n1(s.armor) },
  { label: 'Pierce armour', icon: 'pierce-armor', f: (s) => n1(s.pierceArmor) },
  { label: 'Range', icon: 'range', f: (s) => (s.range ? `${s.minRange ? `${n1(s.minRange)} to ` : ''}${n1(s.range)}` : undefined) },
  { label: 'Reload, seconds', icon: 'reload', f: (s) => (s.attack && s.reload ? n1(s.reload) : undefined) },
  { label: 'Accuracy', f: (s) => (s.range && s.accuracy ? `${n1(s.accuracy)}%` : undefined) },
  { label: 'Shots per attack', icon: 'pierce-attack', f: (s) => n1(s.projectiles) },
  { label: 'Splash radius', icon: 'blast', f: (s) => (s.blastRadius ? `${n1(s.blastRadius)}${s.blastDamage && s.blastDamage < 1 ? ` (${Math.round(s.blastDamage * 100)}%)` : ''}` : undefined) },
  { label: 'Charge attack', f: (s) => ((s.charge ?? 0) > 1 ? `+${n1(s.charge)}` : undefined) },
  { label: 'Speed', icon: 'speed', f: (s) => n1(s.speed) },
  { label: 'Line of sight', f: (s) => n1(s.los) },
  { label: 'Healing per minute', icon: 'regen', f: (s) => (s.regen ? n1(s.regen) : undefined) },
  { label: 'Bonus damage resisted', f: (s) => (s.bonusResist ? `${Math.round(s.bonusResist * 100)}%` : undefined) },
  { label: 'Room inside', icon: 'garrison', f: (s) => n1(s.garrison) },
  { label: 'Seconds to train', f: (s) => n1(s.time) },
  { label: 'Population', f: (s) => n1(s.pop) },
];

function UnitStats({ u, civ }: { u: Unit; civ?: Civ }) {
  const plain = statsFor(u, undefined, { age: u.age });
  const own = civ && statsFor(u, civ.id, { age: ageFor(u, civ.id) });
  const full = fighter(u, civ?.id, 4).s;
  const cols: { h: string; s: Resolved }[] = [{ h: 'Plain', s: plain }, ...(own ? [{ h: 'Bonuses', s: own }] : []), { h: 'All techs', s: full }];
  const rows = ROWS.map((r) => ({ ...r, v: cols.map((c) => r.f(c.s)) })).filter((r) => r.v.some((x) => x !== undefined));
  const bonus = full.attacks.filter((a) => a.cls !== u.attackType && a.v > 0).sort((a, b) => b.v - a.v);
  const base = new Map(plain.attacks.map((a) => [a.cls, a.v]));
  const less = full.attacks.filter((a) => a.v < 0);
  const classes = Object.entries(full.armors);
  const at = trainedAtFor(u, civ?.id);
  const fight = useFights(u, civ);
  const say = (x: Foe) => (x.v > 1 ? explain(fight!.me, x.f) : explain(x.f, fight!.me));
  return (
    <PagedFlow label={u.name} id="stats" col={320} maxCols={3}>
      <article className="leaf"><h2>Stats{civ ? ` for the ${civ.name}` : ''}</h2>
        <table className="stt"><thead><tr><th />{cols.map((c) => <th key={c.h}>{c.h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r.label}><th>{r.icon ? <Stat k={r.icon} v="" label="" /> : <span className="mstat" />}{r.label === 'Attack' ? `Attack, ${u.attackType}` : r.label}</th>{r.v.map((x, i) => <td key={i} className={i && x !== r.v[i - 1] ? 'up' : ''}>{x ?? '–'}</td>)}</tr>)}</tbody>
        </table>
        <p className="costline"><span>Cost</span><Cost cost={(own ?? plain).cost} /></p>
        <p className="fine">{civ ? `All techs: everything the ${civ.name} can research by the Imperial Age.` : 'All techs: every common technology, researched by the Imperial Age.'}</p>
      </article>
      <article className="leaf"><h2>About</h2><p>{u.description}</p>
        <h3>Trained at</h3><p>{at.map((t) => `${buildingById.get(t.building)?.name ?? t.building}, ${AGE_ROMAN[t.age - 1]}`).filter((x, i, a) => a.indexOf(x) === i).join(' · ')}</p>
        {u.needs?.length ? <><h3>Needs</h3><p>{u.needs.map((t) => techById.get(t)?.name ?? t).join(', ')}</p></> : null}
        {u.ageByCiv && <><h3>Other ages</h3><p>{Object.entries(u.ageByCiv).map(([c, a]) => `${civById.get(c)?.name ?? c}: ${ageName(a)}`).join(', ')}</p></>}
      </article>
      {bonus.length > 0 && (
        <article className="leaf"><h2>Bonus damage</h2>
          <ul className="kv">{bonus.map((a) => <li key={a.cls}><span>{className(a.cls)}</span><b>+{n1(a.v)}{base.get(a.cls) !== a.v && <small> {base.has(a.cls) ? `from ${n1(base.get(a.cls))}` : 'from techs'}</small>}</b></li>)}</ul>
          {less.length > 0 && <p className="fine">Less against {less.map((a) => `${className(a.cls)} (${n1(a.v)})`).join(', ')}.</p>}
        </article>
      )}
      <article className="leaf"><h2>Armour classes</h2>
        <p className="fine">Takes bonus damage from anything that is strong against these.</p>
        <ul className="kv">{classes.length ? classes.map(([c, v]) => <li key={c}><span>{className(c)}</span><b>{v > 0 ? `+${n1(v)}` : n1(v)}</b></li>) : <li><span>No special class</span></li>}</ul>
      </article>
      {fight && fight.common.some((x) => x.v > 1.05) && <article className="leaf good"><h2>Good against</h2>{fight.common.filter((x) => x.v > 1.05).slice(0, 3).map((x) => <UnitMini key={x.f.key} u={x.f.u} sub={say(x)} />)}</article>}
      {fight && fight.common.some((x) => x.v < 0.95) && <article className="leaf bad"><h2>Bad against</h2>{fight.common.filter((x) => x.v < 0.95).slice(-3).reverse().map((x) => <UnitMini key={x.f.key} u={x.f.u} sub={say(x)} />)}</article>}
      {u.extraAttacks && <article className="leaf"><h2>Extra shots</h2><p>Each shot after the first does {u.extraAttacks.map((a) => `${a.v} ${className(a.cls).toLowerCase()}`).join(', ')}.</p></article>}
      {u.form && (
        <article className="leaf"><h2>{u.form.name}</h2>
          <ul className="kv">{ROWS.slice(0, 11).map((r) => [r.label, r.f({ ...plain, regen: 0, bonusResist: 0, ...u.form! })] as const).filter(([, v]) => v !== undefined).map(([l, v]) => <li key={l}><span>{l}</span><b>{v}</b></li>)}</ul>
        </article>
      )}
    </PagedFlow>
  );
}

/** A bar that grows right when the unit wins and left when it loses. */
const Balance = ({ v }: { v: number }) => {
  const t = Math.max(-1, Math.min(1, Math.log(v) / Math.log(3)));
  return <span className={`bal ${t >= 0 ? 'win' : 'lose'}`} title={`${v.toFixed(2)} times its cost`}><i style={{ '--w': `${Math.abs(t) * 50}%` } as CSSProperties} /><b>{v.toFixed(1)}×</b></span>;
};

interface Foe { f: Fighter; v: number }
/** The unit against everything of its age: the common units, and the regional and unique ones it does best and worst against. */
function useFights(u: Unit, civ?: Civ) {
  return useMemo(() => {
    if (!fights(u)) return null;
    const age = Math.max(2, ageFor(u, civ?.id)) as Phase;
    const sea = categoryOf(u) === 'naval';
    const me = fighter(u, civ?.id, age);
    const same = (f: Fighter) => (categoryOf(f.u) === 'naval') === sea && f.u.id !== u.id;
    const rank = (list: Fighter[]): Foe[] => list.filter(same).map((f) => ({ f, v: efficiency(me, f) })).sort((a, b) => b.v - a.v);
    const common = rank(fieldAt(age));
    const special = rank(fieldAt(age, undefined, true)).filter((x) => !common.some((c) => c.f === x.f));
    return { me, age, common, best: special.slice(0, 6).filter((x) => x.v > 1), worst: special.slice(-6).reverse().filter((x) => x.v < 1) };
  }, [u, civ]);
}

function UnitFights({ u, civ }: { u: Unit; civ?: Civ }) {
  const data = useFights(u, civ);
  const says = (u.strongVs || u.weakVs) && (
    <article className="leaf"><h2>In the game's words</h2>{u.strongVs && <><h3>Strong against</h3><p>{u.strongVs}</p></>}{u.weakVs && <><h3>Weak against</h3><p>{u.weakVs}</p></>}{u.upgradeNotes && !u.upgradeNotes.startsWith('at ') && <><h3>Upgrades that help</h3><p>{u.upgradeNotes}</p></>}</article>
  );
  if (!data) {
    return (
      <PagedFlow label="Counters" id="fights" col={320} maxCols={3}>
        {says}
        <article className="leaf"><h2>No fight estimate</h2><p>{forBuildings(u) ? `${plural(u)} are made to break buildings, so comparing them with soldiers says little.` : categoryOf(u) === 'monk' ? 'Monks convert instead of fighting, which these numbers do not cover.' : 'This unit is not meant to fight in an army.'}</p></article>
      </PagedFlow>
    );
  }
  const Row = ({ x }: { x: Foe }) => <UnitMini u={x.f.u} sub={x.v > 1.05 ? `Beats it: ${explain(data.me, x.f)}` : x.v < 0.95 ? `Loses: ${explain(x.f, data.me)}` : 'About even'} right={<Balance v={x.v} />} />;
  const won = data.common.filter((x) => x.v > 1), lost = data.common.filter((x) => x.v <= 1).reverse();
  return (
    <PagedFlow label="Counters" id="fights" col={320} maxCols={3}>
      <article className="leaf good"><h2>Beats these</h2>{won.length ? won.map((x) => <Row key={x.f.key} x={x} />) : <p>None of the common units, for the same resources.</p>}</article>
      <article className="leaf bad"><h2>Loses to these</h2>{lost.length ? lost.map((x) => <Row key={x.f.key} x={x} />) : <p>None of the common units, for the same resources.</p>}</article>
      {data.best.length > 0 && <article className="leaf good"><h2>Best against special units</h2>{data.best.map((x) => <Row key={x.f.key} x={x} />)}</article>}
      {data.worst.length > 0 && <article className="leaf bad"><h2>Worst special units to meet</h2>{data.worst.map((x) => <Row key={x.f.key} x={x} />)}</article>}
      {says}
      <article className="leaf"><h2>How to read this</h2><p>Armies worth the same resources fight in the {PHASE_NAMES[data.age]} with every upgrade{civ ? ` the ${civ.name} have; the other side has the common ones` : ' in common'}. 2× means this unit gets about twice its cost back.</p>
        <p className="fine">Estimated from damage, armour, hit points, range, speed and price. Terrain, Monks, special abilities and your own control are not counted.</p></article>
    </PagedFlow>
  );
}

function UnitUpgrades({ u, civ }: { u: Unit; civ?: Civ }) {
  const steps = unitLine(u.id);
  const list = techsFor(u, civ?.id);
  const shared = list.filter((t) => t.kind !== 'unique'), own = list.filter((t) => t.kind === 'unique');
  const never = civ ? techsFor(u).filter((t) => t.kind === 'common' && !hasCiv(t, civ.id)) : [];
  const row = (t: Tech, off?: boolean) => {
    const from = !civ && t.kind === 'unique' ? t.civs.map((c) => civById.get(c)?.name).join(', ') : '';
    return <div key={t.id} className={`trow ${off ? 'off' : ''}`}><Portrait u={t} size="s" /><div><b>{t.name}</b><p>{from && <em>{from}. </em>}{t.effect}</p>{!off && <Cost cost={techPriceFor(t, civ?.id).cost} />}</div><AgeGem age={ageFor(t, civ?.id)} /></div>;
  };
  return (
    <PagedFlow label="Upgrades" id="upgrades" col={260} maxCols={3}>
      <article className="leaf"><h2>Upgrade line</h2>
        {steps.map((x) => {
          const off = !!civ && !x.civs.includes(civ.id), t = x.upgradeFrom && techById.get(x.upgradeFrom.tech);
          return <div key={x.id} className={off ? 'off' : ''}><UnitMini u={x} civ={civ?.id} sub={off ? `The ${civ!.name} never get it` : x.upgradeFrom ? <Cost cost={t ? techPriceFor(t, civ?.id).cost : x.upgradeFrom.cost} /> : 'The first of the line'} right={<AgeGem age={ageFor(x, civ?.id)} />} /></div>;
        })}
      </article>
      {shared.length > 0 && <article className="leaf long"><h2>Technologies that help</h2>{shared.map((t) => row(t))}</article>}
      {own.length > 0 && <article className="leaf long"><h2>Unique technologies</h2>{own.map((t) => row(t))}</article>}
      {never.length > 0 && <article className="leaf long bad"><h2>The {civ!.name} never get</h2>{never.map((t) => row(t, true))}</article>}
      {!list.length && <article className="leaf"><h2>Technologies</h2><p>No technology changes its stats.</p></article>}
    </PagedFlow>
  );
}

function UnitCivs({ u }: { u: Unit }) {
  const list = [...allCivs].sort((a, b) => Number(u.civs.includes(b.id)) - Number(u.civs.includes(a.id)));
  return (
    <>
      <p className="tabnote"><span><b>{u.civs.length} of {civs.length} civs</b> field the {u.name}. Pick one to see its own numbers.</span></p>
      <PagedGrid label="Civilizations" id="civs" items={list} min={[108, 158]} row={[44, 52]} gap={8}
        render={(c) => u.civs.includes(c.id)
          ? <Link key={c.id} to={unitTo(u, c.id)} className="card pickciv"><Emblem civ={c} size="s" /><span>{c.name}</span></Link>
          : <span key={c.id} className="card pickciv off" title={`The ${c.name} do not have it`}><Emblem civ={c} size="s" /><span>{c.name}</span></span>} />
    </>
  );
}

/* ======================= 404 ======================= */

function NotFoundView() {
  return (
    <Screen><article className="leaf lost"><h2>Beyond the fog of war</h2><p>There is nothing at this address.</p><p><Link to="/aoe2de" className="btn2">Back to the overview</Link></p></article></Screen>
  );
}

/* ---------- routes ---------- */

export function Hub() { return <A2Page><HubView /></A2Page>; }
export function CivList() { return <A2Page title="Civilizations"><CivListView /></A2Page>; }
export function CivPage() {
  const { id = '' } = useParams();
  return <A2Page title={civById.get(id)?.name ?? 'Not found'}><CivPageView key={id} /></A2Page>;
}
export function UnitsList() { return <A2Page title="Units"><UnitsListView /></A2Page>; }
export function UnitPage() {
  const { id = '' } = useParams();
  return <A2Page title={unitById.get(id)?.name ?? 'Not found'}><UnitPageView key={id} /></A2Page>;
}
export function Matchup() { return <A2Page title="Matchup Advisor"><MatchupView /></A2Page>; }
