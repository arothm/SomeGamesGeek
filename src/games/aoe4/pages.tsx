/* Every Age of Empires IV page: overview, civilizations, units and the Matchup Advisor. Each page is wrapped in A4Page,
   which scopes the theme's page styles (.a4), runs the scroll reveals and sets the tab title. */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import RichText from '../../components/RichText';
import {
  AGES, ageFor, at, buildingById, buildings, categoryOf, CATEGORY_NAMES, civById, civGroups, civs, isFieldArmy, meta, techById, techs, unitById, units,
  type Category,
} from './data';
import { efficiency, explain } from './engine/combat';
import { AGE_LABEL, analyzeMatchup, OPENINGS, PHASES, type ArmyPick, type MatchupResult, type Phase } from './engine/matchup';
import type { Attack, Civ, LandmarkOption, Unit } from './types';
import {
  AGE_NAMES, AgeGem, AtlasHero, bigFlag, cap, ClashCanvas, Cost, CountUp, damageAt, Difficulty, Flag, Img, MAX, Meter, Orn, PageHead,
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
  const ways = useRef<HTMLDivElement>(null);

  return (
    <>
      <section className="hero">
        <div className="hero-stage"><AtlasHero list={civs} onFront={setFront} /></div>
        <div className="hero-veil" aria-hidden="true" />
        <div className="hero-copy">
          <p className="eyebrow hero-eyebrow">Field guide · Matchup Advisor</p>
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
        </div>
        {fc && (
          <Link to={`/aoe4/civs/${fc.id}`} className="hero-front" key={fc.id}>
            <Flag civ={fc} className="flag-sm" />
            <span><small>Facing you · {fc.continent}</small><b>{fc.name}</b><em>{fc.focus}</em></span>
            <span className="arrow" aria-hidden="true">→</span>
          </Link>
        )}
        <p className="hero-hint" aria-hidden="true">Drag to turn the globe · click a flag</p>
        <button type="button" className="hero-scroll" aria-label="Scroll down" onClick={() => ways.current?.scrollIntoView({ behavior: 'smooth' })}><i /></button>
      </section>

      <div className="wrap" ref={ways}>
        <section className="ways">
          <WayCard to="/aoe4/civs" title="Civilizations" n={civs.length} text="Bonuses, landmark choices, unique units and technologies for every civilization and variant." i={0} art={
            <span className="way-flags">{['english', 'mongols', 'japanese', 'malians', 'byzantines'].map((id) => <Flag key={id} civ={civById.get(id)} className="flag-md" />)}</span>} />
          <WayCard to="/aoe4/units" title="Units" n={units.length} text="Stats for every tier, bonus damage, and what each unit beats or loses to." i={1} art={
            <span className="way-ports">{['spearman', 'archer', 'knight', 'mangonel', 'handcannoneer'].map((id) => unitById.get(id)).filter((u): u is Unit => !!u).map((u) => <Portrait key={u.id} u={u} />)}</span>} />
          <WayCard to="/aoe4/1v1" title="Matchup Advisor" text="Pick two civilizations: get an opening, landmark picks, an army for each age and the counters to watch." i={2} art={
            <span className="way-duel"><Flag civ={civById.get('french')} className="flag-md p1" /><span className="crest">VS</span><Flag civ={civById.get('holy-roman-empire')} className="flag-md p2" /></span>} />
        </section>

        <FourAges />

        {groups.map(([g, list]) => (
          <section key={g} className="group">
            <Orn>{g}</Orn>
            <div className="ctiles">
              {list.map((c, i) => (
                <Link key={c.id} to={`/aoe4/civs/${c.id}`} className="ctile spot" data-rv style={{ '--i': i } as CSSProperties}>
                  <Flag civ={c} className="flag-tile" />
                  <span className="ctile-text"><b>{c.name}</b><small>{c.focus}</small></span>
                </Link>
              ))}
            </div>
          </section>
        ))}

        <AgeUpShowcase />

        <AdvisorTeaser />
        <p className="small muted center">Data last updated {new Date(meta.scraped).toLocaleDateString()}.</p>
      </div>
    </>
  );
}

function WayCard({ to, title, n, text, art, i }: { to: string; title: string; n?: number; text: string; art: ReactNode; i: number }) {
  return (
    <Link to={to} className="way frame spot tilt" data-rv style={{ '--i': i } as CSSProperties}>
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

/** What each age brings, counted from the data: units first trained there, technologies, and the landmarks that lead on. */
function FourAges() {
  const rows = useMemo(() => [1, 2, 3, 4].map((a) => {
    const first = units.filter((u) => u.age === a);
    const army = first.filter(isFieldArmy).sort((x, y) => y.civs.length - x.civs.length || x.name.localeCompare(y.name)).slice(0, 4);
    return { a, units: first.length, techs: techs.filter((t) => t.age === a).length, landmarks: buildings.filter((b) => b.landmark && b.age === a).length, army };
  }), []);
  return (
    <section className="ages">
      <Orn>The four ages</Orn>
      <div className="ages-row">
        {rows.map((r, i) => (
          <Link key={r.a} to={`/aoe4/units?age=${r.a}`} className="age frame spot" data-rv style={{ '--i': i } as CSSProperties}>
            <span className="age-num"><img src={`/img/aoe4/ui/age-ring-${r.a}.webp`} alt="" /></span>
            <b>{AGE_NAMES[r.a - 1]}</b>
            <dl>
              <div><dt>New units</dt><dd>{r.units}</dd></div>
              <div><dt>Technologies</dt><dd>{r.techs}</dd></div>
              {r.landmarks > 0 && <div><dt>Landmarks to {AGE_NAMES[r.a].replace(' Age', '')}</dt><dd>{r.landmarks}</dd></div>}
            </dl>
            <span className="age-army">{r.army.map((u) => <Portrait key={u.id} u={u} size="s" />)}</span>
            {i < 3 && <span className="age-arrow" aria-hidden="true" />}
          </Link>
        ))}
      </div>
    </section>
  );
}

/** The in-game age-up choice, on any civilization's real landmarks. */
function AgeUpShowcase() {
  const pickable = civs.filter((c) => c.landmarks.some((g) => g.items.length > 1));
  const [id, setId] = useState('english');
  const civ = civById.get(id) ?? pickable[0];
  const steps = civ.landmarks.filter((g) => g.items.length > 0);
  const [step, setStep] = useState(0);
  const g = steps[Math.min(step, steps.length - 1)];
  const from = ageNum(g?.age);
  return (
    <section className="ageup">
      <div className="ageup-text" data-rv>
        <p className="eyebrow">Landmarks</p>
        <h2 className="h-gold"><CountUp to={nLandmarks} /> landmarks</h2>
        <p>Each civilization advances by building one of two landmarks, and the one you choose shapes the rest of the game. Every civilization's choices are here, with what each landmark does.</p>
        <label className="sel"><span>Civilization</span>
          <select value={civ.id} onChange={(e) => vt(() => { setId(e.target.value); setStep(0); })}>
            {pickable.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      </div>
      <div className="ageup-panel frame" data-rv>
        <Seg label="Age up" value={Math.min(step, steps.length - 1)} onChange={(v) => vt(() => setStep(v))}
          items={steps.map((s, i) => ({ v: i, label: <span className="seg-age"><AgeGem age={ageNum(s.age)} />→<AgeGem age={ageNum(s.age) + 1} /></span> }))} />
        {g && (
          <div className="ageup-choice" key={civ.id + step}>
            <p className="ageup-q">{from ? `${AGE_NAMES[from - 1]} → ${AGE_NAMES[from] ?? 'next age'}` : 'Landmark'}{g.items.length > 1 ? ` · choose one of ${g.items.length}` : ''}</p>
            <div className={`lms n${g.items.length}`}>
              {g.items.map((it, i) => <Fragmented key={it.name} first={i === 0}><LandmarkCard it={it} /></Fragmented>)}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
/** Puts an "or" seal before every choice but the first. */
function Fragmented({ first, children }: { first: boolean; children: ReactNode }) {
  return <>{!first && <span className="or" aria-hidden="true">or</span>}{children}</>;
}

function LandmarkCard({ it, picked, faded }: { it: LandmarkOption; picked?: boolean; faded?: boolean }) {
  const b = it.id ? buildingById.get(it.id) : undefined;
  return (
    <article className={`lm spot ${picked ? 'picked' : ''} ${faded ? 'faded' : ''}`}>
      <span className="lm-art"><Img src={it.icon ?? b?.icon} alt="" /></span>
      <b>{it.name}</b>
      <p>{it.text}</p>
      {b && (b.hp || Object.keys(b.cost).length > 0) ? (
        <span className="lm-meta">{b.hp ? <span>{fmtHp(b.hp)} HP</span> : null}<Cost cost={b.cost} /></span>
      ) : null}
    </article>
  );
}
const fmtHp = (n: number) => n.toLocaleString('en-US');

function AdvisorTeaser() {
  const [a, setA] = useState('english');
  const [b, setB] = useState('french');
  const navigate = useNavigate();
  return (
    <section className="teaser frame" data-rv>
      <p className="eyebrow">Matchup Advisor</p>
      <h2 className="h-gold">Who are you facing?</h2>
      <div className="teaser-pick">
        <MiniCivSelect value={a} onChange={setA} label="You play" side="p1" />
        <span className="crest">VS</span>
        <MiniCivSelect value={b} onChange={setB} label="They play" side="p2" />
      </div>
      <button className="btn btn-gold btn-lg" onClick={() => navigate(`/aoe4/1v1?you=${a}&vs=${b}`)}>Plan this matchup</button>
    </section>
  );
}

function MiniCivSelect({ value, onChange, label, side }: { value: string; onChange: (v: string) => void; label: string; side: 'p1' | 'p2' }) {
  return (
    <label className={`mcs ${side}`}>
      <span className="mcs-l">{label}</span>
      <Flag civ={civById.get(value)} className="flag-md" />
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
  const list = civs.filter((c) => (group === 'All' || groupOf(c) === group) && (!q || c.name.toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="wrap">
      <PageHead eyebrow="Age of Empires IV" title="Civilizations" lead={`${civs.length} civilizations and variants, each with its own landmarks, bonuses and unique units.`} />
      <div className="toolbar" data-rv>
        <Seg label="Released in" className="seg-wrap" value={group} onChange={(v) => vt(() => setGroup(v))}
          items={[{ v: 'All', label: 'All', n: civs.length }, ...groups.map(([g, l]) => ({ v: g, label: shortGroup(g), n: l.length }))]} />
        <label className="search"><span className="sr">Search</span><input type="search" placeholder="Search civilizations" value={q} onChange={(e) => vt(() => setQ(e.target.value))} /></label>
      </div>
      <div className="ccards">
        {list.map((c, i) => <CivCard key={c.id} c={c} i={i} />)}
      </div>
      {!list.length && <p className="empty">No civilization matches “{q}”.</p>}
    </div>
  );
}

function CivCard({ c, i }: { c: Civ; i: number }) {
  const parent = c.parent ? civById.get(c.parent) : undefined;
  return (
    <Link to={`/aoe4/civs/${c.id}`} className="ccard frame spot tilt" data-rv style={{ '--i': i % 8, viewTransitionName: `civ-${c.id}` } as CSSProperties}>
      <span className="ccard-flag"><img src={bigFlag(c)} alt="" loading="lazy" decoding="async" /></span>
      <span className="ccard-body">
        <small>{shortGroup(groupOf(c))}{parent ? ` · Variant of ${parent.name}` : ''}</small>
        <b>{c.name}</b>
        <span className="ccard-focus">{c.focus}</span>
        <span className="ccard-foot"><span>{c.continent}</span><Difficulty value={c.difficulty} /></span>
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
  const navigate = useNavigate();
  const tabsRef = useRef<HTMLDivElement>(null);
  if (!civ) return <NotFoundView />;
  const parent = civ.parent ? civById.get(civ.parent) : undefined;
  const variants = civs.filter((c) => c.parent === civ.id);
  const setTab = (t: CivTab) => {
    vt(() => setParams(t === 'overview' ? {} : { tab: t }, { replace: true }));
    const top = tabsRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 60) tabsRef.current?.scrollIntoView({ behavior: 'smooth' });
  };
  const choices = civ.landmarks.reduce((s, g) => s + g.items.length, 0);

  return (
    <>
      <section className="chero" style={{ '--flag': `url("${bigFlag(civ)}")` } as CSSProperties}>
        <div className="chero-bg" aria-hidden="true" />
        <div className="wrap chero-in">
          <div className="chero-copy">
            <nav className="crumbs" aria-label="Breadcrumb"><Link to="/aoe4/civs">Civilizations</Link><span aria-hidden="true">›</span><span>{shortGroup(groupOf(civ))}</span></nav>
            <h1 className="chero-title"><SplitTitle text={civ.name} /></h1>
            <p className="lead">{civ.focus}</p>
            <dl className="chero-meta">
              {civ.continent && <div><dt>Continent</dt><dd>{civ.continent}</dd></div>}
              {civ.period && <div><dt>Period</dt><dd>{civ.period}</dd></div>}
              {civ.difficulty ? <div><dt>Difficulty</dt><dd><Difficulty value={civ.difficulty} /></dd></div> : null}
              {parent && <div><dt>Variant of</dt><dd><Link to={`/aoe4/civs/${parent.id}`}>{parent.name}</Link></dd></div>}
              {variants.length > 0 && <div><dt>Variants</dt><dd>{variants.map((v, i) => <span key={v.id}>{i > 0 && ', '}<Link to={`/aoe4/civs/${v.id}`}>{v.name}</Link></span>)}</dd></div>}
            </dl>
            <label className="chero-vs">
              <span>Plan a 1v1 against</span>
              <select defaultValue="" onChange={(e) => e.target.value && navigate(`/aoe4/1v1?you=${civ.id}&vs=${e.target.value}`)}>
                <option value="" disabled>Choose an opponent…</option>
                {civs.filter((c) => c.id !== civ.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          </div>
          <div className="chero-flag"><TapestryCanvas civ={civ} /></div>
        </div>
        <div className="wrap">
          <dl className="cstats">
            <div><dt>Units</dt><dd><CountUp to={civ.units.length} /></dd></div>
            <div><dt>Unique units</dt><dd><CountUp to={civ.uniqueUnits.length} /></dd></div>
            <div><dt>Landmark choices</dt><dd><CountUp to={choices} /></dd></div>
            <div><dt>Unique technologies</dt><dd><CountUp to={civ.uniqueTechs.length} /></dd></div>
          </dl>
        </div>
      </section>

      <div className="ctabs" ref={tabsRef}>
        <div className="wrap"><Seg label="Sections" className="seg-tabs" value={tab} onChange={setTab} items={CIV_TABS.map((t) => ({ v: t.v, label: t.label }))} /></div>
      </div>

      <div className="wrap tabpane" key={tab}>
        {tab === 'overview' && <CivOverview civ={civ} />}
        {tab === 'landmarks' && <CivLandmarks civ={civ} />}
        {tab === 'units' && <CivUnits civ={civ} />}
        {tab === 'techs' && <CivTechs civ={civ} />}
      </div>
    </>
  );
}

function CivOverview({ civ }: { civ: Civ }) {
  const uniques = civ.uniqueUnits.map((id) => unitById.get(id)).filter((u): u is Unit => !!u);
  const ubs = civ.uniqueBuildings.map((id) => buildingById.get(id)).filter(Boolean);
  const about = [civ.overview, civ.civOverview].filter(Boolean).join('\n');
  return (
    <div className="cols">
      <div className="stack">
        <article className="vellum" data-rv>
          <h3 className="ph3">Civilization bonuses</h3>
          {civ.bonuses.map((g, i) => (
            <div key={i}>
              {g.title && <h4>{g.title}</h4>}
              <List items={g.items} bold />
            </div>
          ))}
          {civ.startingResources && (
            <div className="start">
              <h4>Starting resources</h4>
              <Cost cost={civ.startingResources} big />
            </div>
          )}
        </article>
        {about && <article className="panel prose" data-rv><h3 className="ph3">About</h3><RichText text={about} /></article>}
      </div>
      <div className="stack">
        {civ.strengths.length > 0 && <article className="panel tone-good" data-rv><h3 className="ph3"><span className="badge-good" aria-hidden="true">▲</span>Strengths</h3><List items={civ.strengths} /></article>}
        {uniques.length > 0 && (
          <article className="panel" data-rv>
            <h3 className="ph3">Unique units</h3>
            <div className="minis">{uniques.map((u) => <UnitMini key={u.id} u={u} sub={`${roleName(u)}${ageFor(u, civ.id) ? ` · ${AGE_NAMES[ageFor(u, civ.id)! - 1]}` : ''}`} />)}</div>
          </article>
        )}
        {ubs.length > 0 && (
          <article className="panel" data-rv>
            <h3 className="ph3">Unique buildings</h3>
            <div className="minis">
              {ubs.map((b) => b && (
                <span key={b.id} className="umini"><span className="port port-s"><Img src={b.icon} alt="" /></span><span><b>{b.name}</b><small>{b.age ? AGE_NAMES[b.age - 1] : b.type[0] ?? ''}</small></span></span>
              ))}
            </div>
          </article>
        )}
        <article className="panel" data-rv>
          <h3 className="ph3">Age up</h3>
          <p className="small muted">The landmarks this civilization chooses between, age by age.</p>
          <div className="lm-strip">
            {civ.landmarks.map((g, i) => (
              <div key={i} className="lm-strip-row">
                <span className="lm-strip-age"><AgeGem age={ageNum(g.age) || undefined} />{ageNum(g.age) ? <>→<AgeGem age={ageNum(g.age) + 1} /></> : null}</span>
                <span className="lm-strip-items">{g.items.map((it) => <span key={it.name} className="lm-chip" title={it.text}><Img src={it.icon} alt="" />{it.name}</span>)}</span>
              </div>
            ))}
          </div>
        </article>
      </div>
    </div>
  );
}

function CivLandmarks({ civ }: { civ: Civ }) {
  if (!civ.landmarks.length) return <p className="empty">No landmarks are listed for this civilization.</p>;
  return (
    <div className="stack">
      {civ.landmarks.map((g, i) => {
        const a = ageNum(g.age);
        return (
          <section key={i} className="lmgroup frame" data-rv style={{ '--i': i } as CSSProperties}>
            <header className="lmgroup-head">
              <span className="lmgroup-ages">{a ? <><AgeGem age={a} /><i className="lmgroup-arrow" aria-hidden="true" /><AgeGem age={a + 1} /></> : null}</span>
              <span><b>{a ? `${AGE_NAMES[a - 1]} → ${AGE_NAMES[a] ?? 'next age'}` : 'Landmark'}</b>{g.items.length > 1 && <small>Choose one of {g.items.length}</small>}</span>
            </header>
            <div className={`lms n${g.items.length}`}>
              {g.items.map((it, k) => <Fragmented key={it.name} first={k === 0}><LandmarkCard it={it} /></Fragmented>)}
            </div>
          </section>
        );
      })}
    </div>
  );
}

const ORDER: Category[] = ['infantry', 'ranged', 'cavalry', 'siege', 'religious', 'hero', 'economic', 'naval'];

function CivUnits({ civ }: { civ: Civ }) {
  const list = civ.units.map((id) => unitById.get(id)).filter((u): u is Unit => !!u);
  return (
    <>
      {ORDER.map((cat) => {
        const us = list.filter((u) => categoryOf(u) === cat).sort((a, b) => (ageFor(a, civ.id) ?? 9) - (ageFor(b, civ.id) ?? 9) || a.name.localeCompare(b.name));
        if (!us.length) return null;
        return (
          <section key={cat}>
            <Orn as="h3">{CATEGORY_NAMES[cat]} · {us.length}</Orn>
            <div className="ugrid">{us.map((u, i) => <UnitCard key={u.id} u={u} civ={civ.id} i={i} />)}</div>
          </section>
        );
      })}
      <p className="small muted center">Units a civilization gets through a landmark or an event may be missing from its roster.</p>
    </>
  );
}

function CivTechs({ civ }: { civ: Civ }) {
  if (!civ.uniqueTechs.length) return <p className="empty">No unique technologies are listed for this civilization.</p>;
  return (
    <div className="techs">
      {civ.uniqueTechs.map((t, i) => {
        const tech = t.id ? techById.get(t.id) : undefined;
        return (
          <article key={i} className="tech frame spot" data-rv style={{ '--i': i % 10 } as CSSProperties}>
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
    </div>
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
  return (
    <div className="wrap">
      <PageHead eyebrow="Age of Empires IV" title="Units" lead="Every unit with its cost, stats for each tier and bonus damage. Open one to see what it beats." />
      <div className="toolbar toolbar-stack" data-rv>
        <Seg label="Category" value={cat} onChange={(v) => set('cat', v)}
          items={[{ v: 'all' as const, label: 'All', n: count('all') }, ...ORDER.map((c) => ({ v: c, label: CATEGORY_NAMES[c], n: count(c) })).filter((x) => x.n > 0 || x.v === cat)]} />
        <div className="toolbar-row">
          <Seg label="Age" className="seg-ages" value={age} onChange={(v) => set('age', String(v))}
            items={[{ v: 0, label: 'All ages' }, ...[1, 2, 3, 4].map((a) => ({ v: a, label: <span className="seg-age"><AgeGem age={a} /><span>{AGE_NAMES[a - 1].replace(' Age', '')}</span></span> }))]} />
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
        </div>
      </div>
      <p className="count" aria-live="polite"><b>{list.length}</b> units</p>
      <div className="ugrid">{list.map((u, i) => <UnitCard key={u.id} u={u} civ={civ || undefined} i={i} />)}</div>
      {!list.length && <p className="empty">No unit matches.</p>}
    </div>
  );
}

/* ======================= Unit page ======================= */

function AttackCard({ label, a, t }: { label: string; a?: Attack; t: number }) {
  if (!a) return null;
  const bonus = a.bonus.map((b) => ({ vs: b.vs.join(', '), v: at(b.v, t) ?? 0 })).filter((b) => b.v);
  return (
    <article className="atk frame" data-rv>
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
    <div className="wrap">
      <section className="uhero">
        <div className="uhero-port tilt"><Portrait u={u} size="l" /><i className="glint" aria-hidden="true" /></div>
        <div className="uhero-copy">
          <nav className="crumbs" aria-label="Breadcrumb"><Link to="/aoe4/units">Units</Link><span aria-hidden="true">›</span><Link to={`/aoe4/units?cat=${cat}`}>{CATEGORY_NAMES[cat]}</Link></nav>
          <h1 className="ph-title"><SplitTitle text={u.name} /></h1>
          <p className="eyebrow uhero-sub">{roleName(u)}{u.age ? <><AgeGem age={u.age} />{AGE_NAMES[u.age - 1]}</> : null}</p>
          {u.description && <p className="quote">“{u.description}”</p>}
          <div className="chips">{u.type.map((x) => <span key={x} className="chip">{x}</span>)}{u.limit ? <span className="chip">Limit {u.limit}</span> : null}</div>
          {u.ageByCiv && <p className="small muted">Different age for: {Object.entries(u.ageByCiv).map(([c, a]) => `${civById.get(c)?.name ?? c} (${AGE_NAMES[a - 1]})`).join(', ')}</p>}
        </div>
        <div className="uhero-cost frame">
          <small>Cost</small>
          <Cost cost={u.cost} big />
          <dl className="uhero-mini">
            {u.pop !== undefined && <div><dt>Population</dt><dd><Res k="pop" />{u.pop}</dd></div>}
            {u.trainTime !== undefined && <div><dt>Train time</dt><dd><Res k="time" />{u.trainTime}s</dd></div>}
            {u.batch ? <div><dt>Trained in batches of</dt><dd>{u.batch}</dd></div> : null}
          </dl>
          {u.trainedAt && u.trainedAt.length > 0 && <p className="small"><b>Trained at</b> {u.trainedAt.join(', ')}</p>}
        </div>
      </section>

      <div className="cols">
        <div className="stack">
          <article className="panel" data-rv>
            <header className="stat-head">
              <h3 className="ph3">Stats</h3>
              {u.tiers.length > 1 && <Seg label="Tier" value={t} onChange={setTier} items={u.tiers.map((name, i) => ({ v: i, label: name }))} />}
            </header>
            <p className="small muted">A full bar means the top tenth of field army units{u.tiers.length > 1 ? `. Showing the ${u.tiers[t]} tier` : ''}.</p>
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
          </article>
          <div className="atks">
            <AttackCard label="Melee attack" a={u.attacks.melee} t={t} />
            <AttackCard label="Ranged attack" a={u.attacks.ranged} t={t} />
            <AttackCard label="Siege attack" a={u.attacks.siege} t={t} />
          </div>
          {u.abilities && u.abilities.length > 0 && <article className="panel" data-rv><h3 className="ph3">Abilities</h3><div className="chips">{u.abilities.map((a) => <span key={a} className="chip">{a}</span>)}</div></article>}
          <article className="panel" data-rv>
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
        </div>
        {ranked && (
          <div className="stack">
            <article className="panel tone-good" data-rv>
              <h3 className="ph3"><span className="badge-good" aria-hidden="true">▲</span>Strong against</h3>
              <div className="minis">{ranked.good.map(({ o }) => <UnitMini key={o.id} u={o} sub={explain(u, o, ranked.age)} />)}</div>
            </article>
            <article className="panel tone-bad" data-rv>
              <h3 className="ph3"><span className="badge-bad" aria-hidden="true">▼</span>Weak against</h3>
              <div className="minis">{ranked.weak.map(({ o }) => <UnitMini key={o.id} u={o} sub={explain(o, u, ranked.age)} />)}</div>
            </article>
            <p className="small muted">Estimated for the {AGE_NAMES[ranked.age - 1]} from base stats: damage and bonus damage, armor, hit points, range and cost. Upgrades and micro change real fights.</p>
          </div>
        )}
      </div>

      {(prev || next) && (
        <nav className="pager" aria-label={`Other ${CATEGORY_NAMES[cat].toLowerCase()} units`}>
          {prev ? <Link to={`/aoe4/units/${prev.id}`} className="pager-a"><span aria-hidden="true">←</span><Portrait u={prev} size="s" /><span><small>Previous</small><b>{prev.name}</b></span></Link> : <span />}
          {next ? <Link to={`/aoe4/units/${next.id}`} className="pager-a next"><span><small>Next</small><b>{next.name}</b></span><Portrait u={next} size="s" /><span aria-hidden="true">→</span></Link> : <span />}
        </nav>
      )}
    </div>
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

  return (
    <div className="wrap">
      <PageHead eyebrow="Age of Empires IV" title="Matchup Advisor"
        lead="Pick your civilization and your opponent’s. You get an opening, landmark picks, an army for each age and the counters to watch for, worked out from both rosters." />
      <section className="duel" data-rv>
        <div className="duel-side p1">
          <small className="duel-l">You play</small>
          <SlotButton id={you} who="Player 1 · Blue" onClick={() => setSheet('you')} />
        </div>
        <div className="duel-mid">
          <span className="crest crest-lg">VS</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => vt(() => write(vs, you))} disabled={!you && !vs}>⇄ Swap sides</button>
        </div>
        <div className="duel-side p2 right">
          <small className="duel-l">Opponent plays</small>
          <SlotButton id={vs} who="Player 2 · Red" onClick={() => setSheet('vs')} />
        </div>
      </section>
      {!result && <p className="empty">Choose both civilizations to see the matchup.</p>}
      {result && <Result r={result} key={`${you}-${vs}`} />}
      {sheet && <CivSheet title={`Choose a civilization: ${sheet === 'you' ? 'you' : 'opponent'}`} value={sheet === 'you' ? you : vs} onPick={pick} onClose={() => setSheet(null)} />}
    </div>
  );
}

function SlotButton({ id, who, onClick }: { id: string; who: string; onClick: () => void }) {
  const civ = civById.get(id);
  return (
    <button type="button" className={`slot spot ${civ ? '' : 'empty'}`} onClick={onClick}>
      {civ ? <Flag civ={civ} className="flag-lg" /> : <span className="slot-blank" aria-hidden="true">+</span>}
      <span className="slot-text"><small>{who}</small><b>{civ ? civ.name : 'Choose…'}</b>{civ && <em>{civ.focus}</em>}</span>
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
          {groups.map(([g, all]) => {
            const list = all.filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()));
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

const pct = (v: number) => `${v >= 0 ? '+' : '−'}${Math.round((Math.exp(Math.abs(v)) - 1) * 100)}%`;
const AGE_OF: Record<string, number> = { 'Dark Age': 1, 'Feudal Age': 2, 'Castle Age': 3, 'Imperial Age': 4 };

function Result({ r }: { r: MatchupResult }) {
  const share = Math.round(50 + r.favor * 40);
  return (
    <div className="result">
      <section className="clash" data-rv>
        <ClashCanvas you={r.you} opp={r.opp} favor={r.favor} />
        <div className="verdict">
          <div className="verdict-sides">
            <Link to={`/aoe4/civs/${r.you.id}`} className="p1">{r.you.name}</Link>
            <Link to={`/aoe4/civs/${r.opp.id}`} className="p2">{r.opp.name}</Link>
          </div>
          <p className={`verdict-l ${r.favor > 0.08 ? 'up' : r.favor < -0.08 ? 'down' : 'even'}`}>{r.favorLabel}</p>
          <div className="favor" title={`Estimated edge: ${share}%`}><i style={{ '--w': `${share}%` } as CSSProperties} /><span className="favor-tick" /></div>
          <div className="edges">
            {PHASES.map((a) => (
              <span key={a} className={`chip ${r.edges[a] > 0.03 ? 'up' : r.edges[a] < -0.03 ? 'down' : ''}`} title={`Army trade efficiency in the ${AGE_LABEL[a]}`}>
                <AgeGem age={a} />{AGE_LABEL[a].replace(' Age', '')} {pct(r.edges[a])}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="strategy vellum" data-rv>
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

      {r.landmarks.length > 0 && (
        <section className="panel" data-rv>
          <h3 className="ph3">Landmarks to build</h3>
          <div className="lmpicks">
            {r.landmarks.map((l, i) => {
              const a = ageNum(l.age);
              return (
                <div key={i} className="lmpick" data-rv style={{ '--i': i } as CSSProperties}>
                  <span className="lmgroup-ages">{a ? <><AgeGem age={a} /><i className="lmgroup-arrow" aria-hidden="true" /><AgeGem age={a + 1} /></> : null}</span>
                  <div className="lms">
                    <LandmarkCard it={l.pick} picked />
                    {l.other.map((o) => <Fragmented key={o.name} first={false}><LandmarkCard it={o} faded /></Fragmented>)}
                  </div>
                  <p className="small lmpick-why">{l.why}</p>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="cols3">
        {PHASES.map((a) => <ArmyPanel key={a} age={a} picks={r.army[a]} />)}
      </div>

      <article className="panel p2-panel" data-rv>
        <h3 className="ph3">What the {r.opp.name} will likely field</h3>
        {PHASES.map((a) => (
          <div key={a} className="armyrow">
            <span className="armyrow-age"><AgeGem age={a} />{AGE_LABEL[a]}</span>
            <div className="armyrow-units">{r.expected[a].map((u) => <UnitMini key={u.id} u={u} />)}</div>
          </div>
        ))}
      </article>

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
        <article className="panel tone-good" data-rv><h3 className="ph3">Your advantages</h3>{r.yourAdvantages.length ? <List items={r.yourAdvantages} /> : <p className="small muted">No clear edge on our numbers.</p>}</article>
        <article className="panel tone-bad" data-rv><h3 className="ph3">Their advantages</h3>{r.oppAdvantages.length ? <List items={r.oppAdvantages} /> : <p className="small muted">No clear edge on our numbers.</p>}</article>
        <article className="panel tone-warn" data-rv><h3 className="ph3">Their weaknesses</h3><List items={r.oppWeaknesses} /></article>
      </div>

      <Matrix m={r.matrix} you={r.you.name} opp={r.opp.name} />
      <p className="small muted center">Advice is worked out from both rosters and unit stats. Balance patches change things: treat it as a starting point.</p>
    </div>
  );
}

function ArmyPanel({ age, picks }: { age: Phase; picks: ArmyPick[] }) {
  return (
    <article className="panel army" data-rv>
      <h3 className="ph3"><AgeGem age={age} />Army · {AGE_LABEL[age]}</h3>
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

function Matrix({ m, you, opp }: { m: MatchupResult['matrix']; you: string; opp: string }) {
  return (
    <section className="panel" data-rv>
      <h3 className="ph3">Unit matchup matrix · {AGE_LABEL[m.age]}</h3>
      <p className="small muted">Cost-efficiency of the {you} units (rows) against the {opp} units (columns). Above 1.0, your unit wins a fight for equal resources.</p>
      <div className="matrix-wrap">
        <table className="matrix">
          <thead><tr><th />{m.theirs.map((t) => <th key={t.id} title={t.name}><Portrait u={t} size="s" /><small>{t.name}</small></th>)}</tr></thead>
          <tbody>
            {m.mine.map((u, i) => (
              <tr key={u.id}>
                <th className="rowh"><Portrait u={u} size="s" /><span>{u.name}</span></th>
                {m.values[i].map((v, j) => <td key={j} style={{ background: heat(v) }}>{v.toFixed(2)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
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
  return <A4Page hero><HubView /></A4Page>;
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
