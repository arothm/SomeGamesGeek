/* The Wild Rift pages (all but the Matchup Advisor, in matchup.tsx): overview, champions, items, runes and counters.
   Every page is one screen that never scrolls: a slim head, then content in pages (components/paged.tsx).
   WrPage scopes the theme's page styles (.wr) and sets the tab title. */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Choice, PagedGrid, Screen } from '../../components/paged';
import {
  champions, championById, CLASSES, itemByName, itemById, items, MAX_LEVEL, meta, metaInfo, POSITIONS, ratesOf, RUNE_PATHS,
  runeByName, runes, canonRune, spellByName, spells, statAt, TIER_ORDER,
} from './data';
import type { Ability, Bracket, Champion, Item, MetaBuild, Position, Rune, Spell, SynergyLevel, ThreatLevel } from './types';
import { ARCHETYPE_LABEL, kitOf } from './engine/kit';
import { runeFit } from './engine/runeWhy';
import { analyzeMatchup } from './engine/matchup';
import { duelHref, findCounters, type CounterPick } from './engine/team';
import { runeRows } from './engine/build';
import {
  ChampChip, ChampGrid, ChampIcon, CoreCanvas, CountUp, FavorBar, Flow, Head, IconTabs, Img, ItemIcon, LANE_COLOR, LaneGlyph, laneLabel, LaneSeg,
  laneShort, Minimap, PHONE, PositionPicker, pct, Rating, RuneIcon, RuneReason, Seg, Sheet, ShopTag, SpellIcon, SplitTitle, Tier, useMedia, Verdict, vt, Win, WrPage,
} from './ui';

const BRACKETS: Bracket[] = ['Diamond+', 'Master+', 'Challenger', 'Legendary'];
/** Ranked brackets, plus Legendary Queue: a separate high-rank queue with its own ladder, not a rank. */
const BRACKET_LABEL: Record<Bracket, string> = { 'Diamond+': 'Diamond+', 'Master+': 'Master+', Challenger: 'Challenger', Legendary: 'Legendary Queue' };
const tierRank = (t?: string | null) => (t ? TIER_ORDER.indexOf(t) : 99);
const patch = metaInfo.patch;
/** '19 NOV 2026' in the data, '19 Nov 2026' on the page. */
const day = (s: string) => s.replace(/[A-Z]{3}/, (m) => m[0] + m.slice(1).toLowerCase());

/** The rated champions of a lane this patch (Diamond+), best first. */
function laneLeaders(lane: Position, n = Infinity) {
  return champions
    .map((c) => ({ c, r: c.meta?.rates[lane]?.['Diamond+'] }))
    .filter((x) => x.r?.tier)
    .sort((a, b) => tierRank(a.r!.tier) - tierRank(b.r!.tier) || (b.r!.score ?? 0) - (a.r!.score ?? 0))
    .slice(0, n);
}

/** The rank a table is for: the ranked brackets, and Legendary Queue apart from them. */
function BracketSelect({ value, onChange }: { value: Bracket; onChange: (b: Bracket) => void }) {
  return (
    <label className="sel"><span>Rank</span>
      <select value={value} onChange={(e) => onChange(e.target.value as Bracket)}>
        <optgroup label="Ranked">{BRACKETS.filter((b) => b !== 'Legendary').map((b) => <option key={b} value={b}>{BRACKET_LABEL[b]}</option>)}</optgroup>
        <optgroup label="Other queue"><option value="Legendary">{BRACKET_LABEL.Legendary}</option></optgroup>
      </select>
    </label>
  );
}

/* ======================================================================= overview */

const HTABS = [{ v: 'home', label: 'Home' }, { v: 'tiers', label: 'Tier list' }, { v: 'lane', label: 'Lane check' }] as const;
type HTab = (typeof HTABS)[number]['v'];

function HubView() {
  const [params, setParams] = useSearchParams();
  const tab = (HTABS.find((t) => t.v === params.get('view'))?.v ?? 'home') as HTab;
  const leaders = useMemo(() => POSITIONS.map((p) => ({ lane: p.id, top: laneLeaders(p.id, 1)[0] })).filter((x) => x.top), []);
  const [spot, setSpot] = useState(() => Math.max(0, leaders.findIndex((l) => l.lane === 'Mid')));
  const hover = useRef(false);
  useEffect(() => {
    if (tab !== 'home' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => { if (!hover.current && !document.hidden) setSpot((s) => (s + 1) % leaders.length); }, 7000);
    return () => clearInterval(t);
  }, [leaders.length, tab]);
  const cur = leaders[spot];
  const c = cur?.top.c;
  const legendary = items.filter((i) => i.category === 'legendary').length;

  return (
    <section className={`hero hub-${tab}`} onPointerEnter={() => { hover.current = true; }} onPointerLeave={() => { hover.current = false; }}>
      {c && <Img key={c.id} src={c.splash} alt="" className="hero-bg" eager />}
      <div className="hero-veil" aria-hidden="true" />
      <Screen className="hub-screen" head={(
        <Seg className="hub-tabs" items={HTABS.map((t) => ({ v: t.v, label: t.label }))} value={tab} label="Overview"
          onChange={(t) => vt(() => setParams(t === 'home' ? {} : { view: t }, { replace: true }))} />
      )}>
        {tab === 'home' && (
          <>
            <div className="hero-in">
              <div className="hero-copy">
                <div className="hero-hd">
                  <p className="eyebrow">League of Legends{patch && <> · Patch {patch}</>}</p>
                  <h1 className="hero-title"><SplitTitle text="Wild Rift" /></h1>
                </div>
                <p className="lead">
                  Every champion's abilities, stats and builds, the item shop and rune pages, and an advisor for Baron and Mid 1v1s,
                  the Dragon Lane 2v2 and full 5v5 drafts. Plus a counter finder for any champion.
                </p>
                <dl className="hero-stats">
                  <div><dt>Champions</dt><dd><CountUp to={champions.length} /></dd></div>
                  <div><dt>Legendary items</dt><dd><CountUp to={legendary} /></dd></div>
                  <div><dt>Runes</dt><dd><CountUp to={runes.length} /></dd></div>
                  <div><dt>Spells</dt><dd><CountUp to={spells.length} /></dd></div>
                </dl>
                <div className="hero-cta">
                  <Link to="/wildrift/1v1" className="btn btn-play"><span>Open the matchup advisor</span></Link>
                  <Link to="/wildrift/counters" className="btn btn-hex">Find a counter</Link>
                </div>
              </div>

              {c && (
                <div className="spotlight" style={{ '--lane': LANE_COLOR[cur.lane] } as CSSProperties}>
                  <CoreCanvas color={LANE_COLOR[cur.lane]} />
                  <Link to={`/wildrift/champions/${c.id}`} className="spot-card tilt" key={c.id} aria-label={`${c.name}, top ${laneLabel(cur.lane)} pick this patch`}>
                    <span className="spot-art"><Img src={c.splash} alt="" eager /></span>
                    <span className="spot-shine" aria-hidden="true" />
                    <span className="spot-info">
                      <span className="spot-lane"><LaneGlyph lane={cur.lane} size={14} /> Top {laneShort(cur.lane)} pick</span>
                      <b className="spot-name">{c.name}</b>
                      <span className="spot-rates"><Tier tier={cur.top.r!.tier} size="sm" /> <Win v={cur.top.r!.win} /> win · {pct(cur.top.r!.pick, 2)} pick</span>
                    </span>
                  </Link>
                  <div className="spot-dots" role="group" aria-label="Top pick per lane">
                    {leaders.map((l, i) => (
                      <button key={l.lane} type="button" aria-pressed={i === spot} onClick={() => setSpot(i)} title={`${laneLabel(l.lane)}: ${l.top.c.name}`}
                        style={{ '--lane': LANE_COLOR[l.lane] } as CSSProperties}>
                        <ChampIcon c={l.top.c} size={40} />
                        <LaneGlyph lane={l.lane} size={14} />
                        {i === spot && <i className="spot-timer" key={spot} />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <Ways legendary={legendary} />
          </>
        )}
        {tab === 'tiers' && <LaneTiers />}
        {tab === 'lane' && <AdvisorTeaser />}
      </Screen>
    </section>
  );
}

/** The way to each section, as a strip of tiles under the hero (phones have the tab bar for this). */
function Ways({ legendary }: { legendary: number }) {
  const icons = (ids: string[]) => ids.map((id) => championById.get(id)).filter((x): x is Champion => !!x);
  const itemArt = ['Infinity Edge', "Rabadon's Deathcap", 'Sunfire Aegis'].map((n) => itemByName.get(n)).filter((x): x is Item => !!x);
  const keys = runes.filter((r) => r.path === 'Keystone').slice(0, 3);
  const ways = [
    { to: '/wildrift/champions', title: 'Champions', n: champions.length, text: 'Abilities, base stats by level, this patch’s tiers and builds.',
      art: <span className="w-faces">{icons(['ahri', 'yasuo', 'jinx']).map((c, i) => <ChampIcon key={c.id} c={c} size={40} className={`f${i}`} />)}</span> },
    { to: '/wildrift/items', title: 'Item shop', n: legendary, text: 'Every item’s stats, passives and build path. Search the effects too.',
      art: <span className="w-items">{itemArt.map((i) => <span key={i.id} className="iicon-f"><Img src={i.icon} alt="" size={34} /></span>)}</span> },
    { to: '/wildrift/runes', title: 'Runes & spells', n: runes.length, text: 'Keystones and the four paths, row by row, and every summoner spell.',
      art: <span className="w-runes">{keys.map((r) => <span key={r.id} className="ricon key" style={{ width: 34, height: 34 }}><Img src={r.icon} alt="" size={34} /></span>)}</span> },
    { to: '/wildrift/counters', title: 'Counters', text: 'Pick a champion and see who beats it in its lane, with the reasons.',
      art: <span className="w-vs">{icons(['yasuo']).map((c) => <ChampIcon key={c.id} c={c} size={40} className="target-ic" />)}<i>⌖</i>{icons(['malphite']).map((c) => <ChampIcon key={c.id} c={c} size={34} />)}</span> },
  ];
  return (
    <nav className="ways" aria-label="Sections">
      {ways.map((w) => (
        <Link key={w.to} to={w.to} className="way spot">
          <span className="way-art">{w.art}</span>
          <span className="way-body">
            <span className="way-t">{w.title}{w.n !== undefined && <b className="way-n">{w.n}</b>}</span>
            <span className="way-x">{w.text}</span>
          </span>
          <span className="way-go" aria-hidden="true">›</span>
        </Link>
      ))}
    </nav>
  );
}

/** Every rated champion of a lane, best first, in compact rows. */
function LaneTiers() {
  const [lane, setLane] = useState<Position>('Mid');
  const rows = useMemo(() => laneLeaders(lane).map((x, i) => ({ ...x, rank: i + 1 })), [lane]);
  const pick = (p: Position) => vt(() => setLane(p));
  return (
    <div className="wr-lanes" style={{ '--lane': LANE_COLOR[lane] } as CSSProperties}>
      <PositionPicker value={lane} onChange={pick} label="Lane" />
      <div className="tl-hd">
        <h2 className="tl-lane"><LaneGlyph lane={lane} size={20} /> {laneLabel(lane)}</h2>
        <small>Diamond+{patch && ` · patch ${patch}`} · updated {metaInfo.scraped || meta.scraped}</small>
        <Link to={`/wildrift/champions?pos=${encodeURIComponent(lane)}`} className="more">All {laneShort(lane).toLowerCase()} champions ›</Link>
      </div>
      <div className="lanes-in">
        <div className="lanes-map"><Minimap value={lane} onChange={pick} /></div>
        <div className="lanes-list">
          <PagedGrid label={`${laneLabel(lane)} tier list`} id={`tiers:${lane}`} items={rows} min={[142, 236]} row={[40, 44]} gap={6} empty={<p className="empty">No tiers for this patch yet.</p>}
            render={({ c, r, rank }) => (
              <Link key={c.id} to={`/wildrift/champions/${c.id}`} className="tl-row spot">
                <span className="tl-rank">{rank}</span>
                <ChampIcon c={c} size={34} />
                <span className="tl-name"><b>{c.name}</b><small><Win v={r!.win} /> win<span> · {pct(r!.pick, 1)} pick</span></small></span>
                <Tier tier={r!.tier} size="sm" />
              </Link>
            )} />
        </div>
      </div>
    </div>
  );
}

function AdvisorTeaser() {
  const [you, setYou] = useState('ahri');
  const [vs, setVs] = useState('yasuo');
  const [sheet, setSheet] = useState<'you' | 'vs' | null>(null);
  const a = championById.get(you), b = championById.get(vs);
  const lane = (a && b && a.positions.find((p) => b.positions.includes(p))) || a?.positions[0];
  const m = useMemo(() => (a && b ? analyzeMatchup(a.id, b.id, lane) : null), [a, b, lane]);
  if (!a || !b || !m) return null;
  return (
    <section className="teaser frame">
      <div className="teaser-copy">
        <p className="eyebrow">Matchup advisor</p>
        <h2>Who wins the lane?</h2>
        <p className="muted">Swap either champion. The advisor reads both kits, real matchup results and this patch’s win rates, then adapts your build.</p>
      </div>
      <div className="teaser-duel">
        <button type="button" className="tslot blue" onClick={() => setSheet('you')}>
          <ChampIcon c={a} size={96} /><b>{a.name}</b><small>You · change</small>
        </button>
        <div className="teaser-mid">
          <Verdict tone={m.verdict.tone}>{m.verdict.label}</Verdict>
          <FavorBar score={m.score} />
          <small>{lane ? laneLabel(lane) : ''}</small>
        </div>
        <button type="button" className="tslot red" onClick={() => setSheet('vs')}>
          <ChampIcon c={b} size={96} /><b>{b.name}</b><small>Opponent · change</small>
        </button>
      </div>
      <p className="teaser-head">{m.headline}</p>
      <Link to={duelHref(a.id, b.id, lane ?? 'Mid')} className="btn btn-play"><span>Full matchup, build and runes</span></Link>
      {sheet && (
        <Sheet title={sheet === 'you' ? 'You play' : 'Opponent'} side={sheet === 'you' ? 'blue' : 'red'} onClose={() => setSheet(null)}>
          <ChampGrid value={sheet === 'you' ? you : vs} exclude={[sheet === 'you' ? vs : you]} side={sheet === 'you' ? 'blue' : 'red'}
            onPick={(id) => { (sheet === 'you' ? setYou : setVs)(id); setSheet(null); }} />
        </Sheet>
      )}
    </section>
  );
}

/* ======================================================================= champions */

const SORTS = { tier: 'By tier', win: 'By win rate', pick: 'By pick rate', ban: 'By ban rate', name: 'By name' } as const;
type Sort = keyof typeof SORTS;

function ChampionsView() {
  const [params, setParams] = useSearchParams();
  const pos = (params.get('pos') ?? '') as Position | '';
  const cls = params.get('class') ?? '';
  const sort = (params.get('sort') ?? 'tier') as Sort;
  const bracket = (params.get('rank') ?? 'Diamond+') as Bracket;
  const [q, setQ] = useState('');
  const set = (k: string, v: string) => vt(() => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  });
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    const rows = champions
      .filter((c) => (!s || c.name.toLowerCase().includes(s)) && (!pos || c.positions.includes(pos)) && (!cls || c.classes.includes(cls)))
      .map((c) => ({ c, r: ratesOf(c, pos || undefined, bracket) }));
    const by: Record<Sort, (a: (typeof rows)[0], b: (typeof rows)[0]) => number> = {
      name: (a, b) => a.c.name.localeCompare(b.c.name),
      tier: (a, b) => tierRank(a.r?.tier) - tierRank(b.r?.tier) || (b.r?.score ?? 0) - (a.r?.score ?? 0),
      win: (a, b) => (b.r?.win ?? 0) - (a.r?.win ?? 0),
      pick: (a, b) => (b.r?.pick ?? 0) - (a.r?.pick ?? 0),
      ban: (a, b) => (b.r?.ban ?? 0) - (a.r?.ban ?? 0),
    };
    return rows.sort(by[sort] ?? by.name);
  }, [q, pos, cls, sort, bracket]);

  return (
    <Screen head={(
      <Head plain title="Champions" note={<>{BRACKET_LABEL[bracket]}{pos ? `, ${laneLabel(pos)}` : ', each champion’s main lane'}{patch && ` · patch ${patch}`}{metaInfo.scraped && ` · updated ${metaInfo.scraped}`}</>}>
        <input className="search" type="search" placeholder={`Search ${champions.length} champions`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search champions" />
        <LaneSeg value={pos} onChange={(p) => set('pos', p)} all="All" />
        <div className="sels">
          <label className="sel"><span>Class</span>
            <select value={cls} onChange={(e) => set('class', e.target.value)}>
              <option value="">All classes</option>
              {CLASSES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="sel"><span>Sort</span>
            <select value={sort} onChange={(e) => set('sort', e.target.value === 'tier' ? '' : e.target.value)}>
              {Object.entries(SORTS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
          <BracketSelect value={bracket} onChange={(b) => set('rank', b === 'Diamond+' ? '' : b)} />
        </div>
      </Head>
    )}>
      <PagedGrid label="Champions" id={[pos, cls, sort, bracket, q].join(':')} items={list} min={[68, 116]} row={[78, 128]} gap={6} empty={<p className="empty">No champion matches.</p>}
        render={({ c, r }) => (
          <Link key={c.id} to={`/wildrift/champions/${c.id}`} className="ccard spot" style={{ viewTransitionName: `c-${c.id}` } as CSSProperties}>
            <span className="ccard-art"><Img src={c.icon} alt="" /></span>
            {r?.tier && <Tier tier={r.tier} size="sm" />}
            <span className="ccard-body">
              <b>{c.name}</b>
              <span className="ccard-foot">
                <span className="ccard-lanes">{c.positions.slice(0, 3).map((p) => <LaneGlyph key={p} lane={p} size={14} />)}</span>
                {sort === 'pick' ? <span>{pct(r?.pick, 1)}</span> : sort === 'ban' ? <span>{pct(r?.ban, 1)}</span> : r?.win != null && <Win v={r.win} />}
              </span>
            </span>
          </Link>
        )} />
    </Screen>
  );
}

/* ======================================================================= champion */

const CTABS = [
  { v: 'overview', label: 'Overview' }, { v: 'abilities', label: 'Abilities' }, { v: 'builds', label: 'Builds' }, { v: 'matchups', label: 'Matchups' },
] as const;
type CTab = (typeof CTABS)[number]['v'];

function ChampionView() {
  const { id = '' } = useParams();
  const c = championById.get(id);
  const [params, setParams] = useSearchParams();
  const tab = (CTABS.find((t) => t.v === params.get('tab'))?.v ?? 'overview') as CTab;
  if (!c) return <NotFoundView />;
  const kit = kitOf(c);
  const r = ratesOf(c);
  const go = (t: CTab) => vt(() => setParams(t === 'overview' ? {} : { tab: t }, { replace: true }));

  return (
    <Screen head={(
      <>
        <header className="wr-cbar">
          <Img src={c.splash} alt="" className="wr-cbar-art" eager />
          <span className="cbar-veil" aria-hidden="true" />
          <ChampIcon c={c} size={84} />
          <div className="cbar-main">
            <nav className="crumbs" aria-label="Breadcrumb"><Link to="/wildrift/champions">Champions</Link><span>›</span><span>{c.classes.join(' · ')}</span></nav>
            <h1 className="shead-t"><SplitTitle text={c.name} /></h1>
            <p className="cbar-sub"><em>{c.title}</em><span>{ARCHETYPE_LABEL[kit.archetype]}</span></p>
            <div className="cbar-lanes">
              {c.positions.map((p) => <span key={p} className="lane-chip" style={{ '--lane': LANE_COLOR[p] } as CSSProperties}><LaneGlyph lane={p} size={14} />{laneShort(p)}</span>)}
              {c.estimated && <span className="muted small" title="This champion's position or subclass is estimated from community consensus.">estimated</span>}
            </div>
          </div>
          {r && (
            <div className="cbar-rates">
              <dl>
                <div className="cr-tier"><dt>Tier</dt><dd><Tier tier={r.tier} /></dd></div>
                <div><dt>Win</dt><dd><Win v={r.win} d={2} /></dd></div>
                <div><dt>Pick</dt><dd>{pct(r.pick, 2)}</dd></div>
                <div><dt>Ban</dt><dd>{pct(r.ban, 2)}</dd></div>
              </dl>
              <small>{laneLabel(c.positions[0])}, Diamond+{patch && `, patch ${patch}`}</small>
            </div>
          )}
          <div className="cbar-cta">
            <Link to={`/wildrift/1v1?you=${c.id}`} className="btn btn-play btn-sm"><span>Matchup</span></Link>
            <Link to={`/wildrift/counters?c=${c.id}`} className="btn btn-hex btn-sm">Counters</Link>
          </div>
        </header>
        <Seg className="seg-tabs" items={CTABS.map((t) => ({ v: t.v, label: t.label }))} value={tab} onChange={go} label="Champion sections" />
      </>
    )}>
      {tab === 'overview' && <ChampOverview c={c} />}
      {tab === 'abilities' && <ChampAbilities c={c} />}
      {tab === 'builds' && <ChampBuilds c={c} />}
      {tab === 'matchups' && <ChampMatchups c={c} />}
    </Screen>
  );
}

function ChampOverview({ c }: { c: Champion }) {
  const [level, setLevel] = useState(1);
  const kit = kitOf(c);
  const s = c.stats;
  // Each bar is measured against the highest value any champion has at this level.
  const top = useMemo(() => {
    const best = (f: (x: Champion) => number | null) => Math.max(1, ...champions.map((x) => f(x) ?? 0));
    return {
      hp: best((x) => statAt(x.stats.hp, x.stats.hpLvl, level)), ad: best((x) => statAt(x.stats.ad, x.stats.adLvl, level)),
      as: best((x) => x.stats.as), armor: best((x) => statAt(x.stats.armor, x.stats.armorLvl, level)), mr: best((x) => statAt(x.stats.mr, x.stats.mrLvl, level)),
      hp5: best((x) => statAt(x.stats.hp5, x.stats.hp5Lvl, level)), range: best((x) => x.stats.range), ms: best((x) => x.stats.ms),
      mp: best((x) => statAt(x.stats.mp, x.stats.mpLvl, level)),
    };
  }, [level]);
  const row = (label: string, v: number | null, max: number, base: string, digits = 0) => (
    <div className="srow" key={label}>
      <span className="srow-l">{label}</span>
      <span className="srow-bar"><i style={{ width: v == null ? 0 : `${Math.min(100, (v / max) * 100)}%` }} /></span>
      <b>{v == null ? '—' : v.toFixed(digits)}</b>
      <small>{base}</small>
    </div>
  );
  const per = (b: number | null, g: number | null) => (b == null ? 'not listed yet' : `${b}${g ? ` + ${g}/lvl` : ''}`);

  return (
    <Flow label="Overview" id="overview" col={320} maxCols={3}>
      <section className="frame pad">
        <div className="pane-hd">
          <h3>Base stats {c.statsFromMeta && patch && <small>· patch {patch}</small>}</h3>
          <label className="wr-lvl">
            <span>Level</span><b>{level}</b>
            <input type="range" min={1} max={MAX_LEVEL} value={level} onChange={(e) => setLevel(+e.target.value)} style={{ '--v': `${((level - 1) / (MAX_LEVEL - 1)) * 100}%` } as CSSProperties} />
          </label>
        </div>
        <div className="wr-stats">
          {row('Health', statAt(s.hp, s.hpLvl, level), top.hp, per(s.hp, s.hpLvl))}
          {s.mp ? row(c.resource || 'Mana', statAt(s.mp, s.mpLvl, level), top.mp, per(s.mp, s.mpLvl)) : null}
          {row('Attack damage', statAt(s.ad, s.adLvl, level), top.ad, per(s.ad, s.adLvl))}
          {row('Attack speed', s.as, top.as, s.as == null ? 'not listed yet' : `${s.as}`, 3)}
          {row('Armor', statAt(s.armor, s.armorLvl, level), top.armor, per(s.armor, s.armorLvl), 1)}
          {row('Magic resist', statAt(s.mr, s.mrLvl, level), top.mr, per(s.mr, s.mrLvl), 1)}
          {row('Health regen', statAt(s.hp5, s.hp5Lvl, level), top.hp5, per(s.hp5, s.hp5Lvl), 1)}
          {row('Attack range', s.range, top.range, c.estimatedStats.includes('range') ? 'estimated from LoL PC' : '')}
          {row('Move speed', s.ms, top.ms, c.estimatedStats.includes('ms') ? 'estimated from LoL PC' : '')}
        </div>
        <p className="small muted">A full bar is the highest value of any champion at this level.</p>
      </section>

      <section className="frame pad">
        <h3>Kit at a glance</h3>
        <div className="ratings">
          {(['damage', 'toughness', 'utility', 'difficulty'] as const).map((k) => <Rating key={k} label={k} value={c.ratings[k]} />)}
        </div>
        <dl className="kit">
          <div><dt>Crowd control</dt><dd>{kit.hardCC.length ? kit.hardCC.map((t) => `${t.ability.name} (${t.hardCC.join('/')})`).join(', ') : 'None (hard)'}</dd></div>
          <div><dt>Mobility</dt><dd>{kit.dashes.length ? kit.dashes.map((t) => t.ability.name).join(', ') : 'No dashes'}</dd></div>
          <div><dt>Sustain</dt><dd>{[...kit.sustain, ...kit.shields].map((t) => t.ability.name).filter((v, i, a) => a.indexOf(v) === i).join(', ') || '—'}</dd></div>
          <div><dt>Longest skill shot</dt><dd>{kit.longestPoke ? `${kit.longestPoke} range` : '—'}</dd></div>
          <div><dt>Class</dt><dd>{c.classes.join(' · ') || '—'}</dd></div>
          {c.title && <div><dt>Title</dt><dd>{c.title}</dd></div>}
          <div><dt>Type</dt><dd>{[c.rangeType || (kit.ranged ? 'Ranged' : 'Melee'), c.adaptive && `${c.adaptive} damage`, c.resource || 'No resource'].filter(Boolean).join(' · ')}</dd></div>
        </dl>
        <div className="curve" aria-label="Power curve">
          <span className="curve-l">Power curve</span>
          {(['early', 'mid', 'late'] as const).map((k, i) => (
            <span key={k} className="curve-c"><i style={{ '--h': `${kit.curve[k] * 100}%`, '--i': i } as CSSProperties} /><small>{k}</small></span>
          ))}
        </div>
        {kit.incomplete && <p className="small muted">Only {c.abilities.length} of this champion's abilities are listed.</p>}
      </section>

      {c.meta && Object.keys(c.meta.rates).length > 0 && <PatchRates c={c} />}
    </Flow>
  );
}

function PatchRates({ c }: { c: Champion }) {
  const [bracket, setBracket] = useState<Bracket>('Diamond+');
  const rates = c.meta!.rates;
  return (
    <section className="frame pad">
      <div className="pane-hd">
        <h3>This patch {patch && <small>· {patch}</small>}</h3>
        <BracketSelect value={bracket} onChange={setBracket} />
      </div>
      <div className="wr-rates">
        {(Object.entries(rates) as [Position, NonNullable<(typeof rates)[Position]>][]).map(([lane, by]) => {
          const r = by[bracket];
          return (
            <div key={lane} className="rate-card" style={{ '--lane': LANE_COLOR[lane] } as CSSProperties}>
              <span className="rate-lane"><LaneGlyph lane={lane} size={18} />{laneLabel(lane)}</span>
              <Tier tier={r?.tier} />
              <dl>
                <div><dt>Win</dt><dd><Win v={r?.win} d={2} /></dd></div>
                <div><dt>Pick</dt><dd>{pct(r?.pick, 2)}</dd></div>
                <div><dt>Ban</dt><dd>{pct(r?.ban, 2)}</dd></div>
                <div><dt>Trend</dt><dd className={r?.trend == null ? '' : r.trend > 0 ? 'up' : r.trend < 0 ? 'down' : ''}>{r?.trend == null ? '—' : `${r.trend > 0 ? '+' : ''}${r.trend}`}</dd></div>
              </dl>
            </div>
          );
        })}
      </div>
      {c.meta!.updated && <p className="small muted">Updated {day(c.meta!.updated)}.</p>}
    </section>
  );
}

const KEY_LABEL: Partial<Record<Ability['key'], string>> = { P: 'Passive', R: 'Ultimate' };

/** Every ability in full: one panel each, or one at a time under its icon on phones. */
function ChampAbilities({ c }: { c: Champion }) {
  const phone = useMedia(PHONE);
  if (!c.abilities.length) return <p className="empty">No ability data for this champion yet.</p>;
  const panel = (a: Ability, i = 0) => (
    <article key={i} className="frame pad abil-card">
      <div className="abil-hd">
        <span className="abil-ic"><Img src={a.icon} alt="" size={48} /><b>{a.key}</b></span>
        <h3>{a.name}{KEY_LABEL[a.key] && <small>{KEY_LABEL[a.key]}</small>}</h3>
      </div>
      {(a.cooldown || a.cost || a.range || a.damageType) && (
        <div className="abil-tags">
          {a.cooldown && <span>Cooldown <b>{a.cooldown}s</b></span>}
          {a.cost && <span>Cost <b>{a.cost}</b></span>}
          {a.range && <span>Range <b>{a.range}</b></span>}
          {a.damageType && <span>{a.damageType}</span>}
        </div>
      )}
      <p className="abil-desc">{a.description}</p>
      {a.leveling && <p className="abil-lv">{a.leveling}</p>}
    </article>
  );
  if (phone) return <IconTabs items={c.abilities} label="Abilities" id="ability" icon={(a) => a.icon} name={(a) => a.name} badge={(a) => a.key}>{(a) => panel(a)}</IconTabs>;
  return <Flow label="Abilities" id="abilities" col={330} maxCols={3}>{c.abilities.map(panel)}</Flow>;
}

const findItem = (n: string) => itemByName.get(n.replace(/[’‘]/g, "'"));

function ItemRow({ names, label }: { names: string[]; label: string }) {
  const known = names.map((n) => ({ n, i: findItem(n) }));
  if (!known.length) return null;
  return (
    <div className="stage">
      <h4>{label}</h4>
      <div className="icons">{known.map(({ n, i }, k) => (i ? <ItemIcon key={k} i={i} size={40} /> : <span key={k} className="tag">{n}</span>))}</div>
    </div>
  );
}

/** The full build as a numbered buy order, each item with the shop tab it's under. */
function BuyOrder({ names }: { names: string[] }) {
  if (!names.length) return null;
  return (
    <div className="stage">
      <h4>Buy order</h4>
      <ol className="buy-order">
        {names.map((n, k) => {
          const i = findItem(n);
          return (
            <li key={k} style={{ '--i': k } as CSSProperties}>
              <span className="bn">{k + 1}</span>
              {i ? <ItemIcon i={i} size={40} /> : null}
              <span className="bo-text"><b>{i?.name ?? n}</b>{i && <ShopTag i={i} />}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function BuildPanels({ b, c }: { b: MetaBuild; c: Champion }) {
  const kit = useMemo(() => kitOf(c), [c]);
  const rs = b.runes ? [b.runes.keystone, ...b.runes.primary, b.runes.secondary].map((n) => ({ n, r: runeByName.get(canonRune(n)) })) : [];
  return (
    <>
      <section className="frame pad stages">
        <h3>Current build {b.role && <small>· {laneLabel(b.role)}</small>}</h3>
        <ItemRow names={b.start} label="Start" />
        <BuyOrder names={b.example.length ? b.example : b.core} />
      </section>
      {rs.length > 0 && (
        <section className="frame pad">
          <h3>Runes, and why</h3>
          <div className="whys">{rs.map(({ n, r }, k) => (r ? <RuneReason key={k} r={r} why={runeFit(r, kit)} size={k === 0 ? 44 : 34} /> : <span key={k} className="tag">{n}</span>))}</div>
        </section>
      )}
      <section className="frame pad stages">
        <h3>Spells, skills and boots</h3>
        <div className="stage"><h4>Summoner spells</h4>
          <div className="icons">{b.spells.map((n) => spellByName.get(n)).map((s, k) => (s ? <span key={k} className="named"><SpellIcon s={s} size={40} />{s.name}</span> : <span key={k} className="tag">{b.spells[k]}</span>))}</div>
        </div>
        {b.skillMax.length > 0 && (
          <div className="stage"><h4>Skill order</h4>
            <span className="skillmax">Max {b.skillMax.map((k, n) => <span key={k}>{n > 0 && <i>›</i>}<b>{k}</b></span>)}</span>
          </div>
        )}
        <ItemRow names={b.boots} label="Boots options" />
        {patch && <p className="small muted">Patch {patch}{c.meta?.updated && ` · updated ${day(c.meta.updated)}`}</p>}
      </section>
    </>
  );
}

function ChampBuilds({ c }: { c: Champion }) {
  const builds = c.meta?.builds ?? [];
  const [k, setK] = useState(0);
  const b = builds[Math.min(k, builds.length - 1)];
  if (!b && !c.builds.length) return <p className="empty">No build listed for this champion yet.</p>;
  const roles = builds.map((x, i) => ({ v: i, label: x.role ? laneShort(x.role) : `Build ${i + 1}` }));
  return (
    <>
      {builds.length > 1 && <div className="stools stools-in"><Seg items={roles} value={k} onChange={(v) => vt(() => setK(v))} label="Lane" /></div>}
      <Flow label="Builds" id={`builds:${k}`} col={330} maxCols={3}>
        {b && <BuildPanels b={b} c={c} />}
        {c.builds.map((rb) => (
          <section key={rb.title} className="frame pad stages">
            <h3>{rb.title} <small>· recommended{c.buildDate && `, ${c.buildDate}`}</small></h3>
            <div className="icons">{rb.items.map((x) => itemByName.get(x)).map((i, n) => (i ? <ItemIcon key={n} i={i} size={42} /> : <span key={n} className="tag gone" title="Not in the current item list">{rb.items[n]}</span>))}</div>
            <div className="icons">
              {rb.runes.map((x) => runeByName.get(x)).map((r, n) => (r ? <RuneIcon key={n} r={r} size={34} /> : <span key={n} className="tag">{rb.runes[n]}</span>))}
              <i className="sep" />
              {rb.spells.map((x) => spellByName.get(x)).map((sp, n) => sp && <SpellIcon key={n} s={sp} size={34} />)}
            </div>
          </section>
        ))}
      </Flow>
    </>
  );
}

// Only the free threat lists are read: major and extreme threats, and strong and ideal synergies, are never shown.
const THREATS: { lv: ThreatLevel; label: string; tone: string }[] = [
  { lv: 'minor', label: 'Good matchups', tone: 'good' },
  { lv: 'even', label: 'Even matchups', tone: 'warn' },
];
const SYNERGIES: { lv: SynergyLevel; label: string }[] = [{ lv: 'ok', label: 'Good duo partners' }];

function ChampMatchups({ c }: { c: Champion }) {
  const lane = c.positions[0];
  const scored = useMemo(() => {
    const rivals = champions.filter((o) => o.id !== c.id && (!lane || o.positions.includes(lane)));
    return rivals.map((o) => ({ o, m: analyzeMatchup(c.id, o.id, lane)! })).sort((a, b) => b.m.score - a.m.score);
  }, [c, lane]);
  const best = scored.slice(0, 6), worst = scored.slice(-6).reverse();
  const counters = c.meta?.counters ?? [];
  const [k, setK] = useState(0);
  const ct = counters[Math.min(k, counters.length - 1)];
  const buy = (c.meta?.counterItems ?? []).map((n) => itemByName.get(n.replace(/[’‘]/g, "'"))).filter((i): i is Item => !!i);
  const to = (o: Champion, l?: Position | null) => (l ? duelHref(c.id, o.id, l) : `/wildrift/1v1?you=${c.id}&vs=${o.id}`);
  const list = (ids: string[]) => ids.map((x) => championById.get(x)).filter((x): x is Champion => !!x);
  return (
    <>
      {counters.length > 1 && (
        <div className="stools stools-in">
          <span className="small muted">Match results for</span>
          <Seg items={counters.map((x, i) => ({ v: i, label: x.role ? laneShort(x.role) : `Lane ${i + 1}` }))} value={k} onChange={(v) => vt(() => setK(v))} label="Lane" />
        </div>
      )}
      <Flow label="Matchups" id={`matchups:${k}`} col={330} maxCols={4}>
        <section className="frame pad tone-good">
          <h3>Strong against {lane && <small>· {laneLabel(lane)}</small>}</h3>
          <div className="wr-chips">{best.map(({ o, m }) => <ChampChip key={o.id} c={o} sub={m.verdict.label} to={to(o, lane)} />)}</div>
        </section>
        <section className="frame pad tone-bad">
          <h3>Struggles against</h3>
          <div className="wr-chips">{worst.map(({ o, m }) => <ChampChip key={o.id} c={o} sub={m.verdict.label} to={to(o, lane)} />)}</div>
          <Link to={`/wildrift/counters?c=${c.id}`} className="more">All counters ›</Link>
        </section>
        {ct && THREATS.filter((t) => ct.threats[t.lv].length).map((t) => (
          <section key={t.lv} className={`frame pad long tone-${t.tone}`}>
            <h3>{t.label} <small>· {ct.threats[t.lv].length}{ct.role && `, ${laneLabel(ct.role)}`}</small></h3>
            <div className="wr-chips">{list(ct.threats[t.lv]).map((o) => <ChampChip key={o.id} c={o} to={to(o, ct.role)} />)}</div>
          </section>
        ))}
        {ct && SYNERGIES.filter((x) => ct.synergies[x.lv].length).map((x) => (
          <section key={x.lv} className="frame pad long">
            <h3>{x.label} <small>· {ct.synergies[x.lv].length}</small></h3>
            <div className="wr-chips">{list(ct.synergies[x.lv]).map((o) => <ChampChip key={o.id} c={o} />)}</div>
          </section>
        ))}
        {buy.length > 0 && (
          <section className="frame pad long">
            <h3>Buy against {c.name}</h3>
            <div className="buys">{buy.map((i) => <ItemIcon key={i.id} i={i} size={36} label />)}</div>
          </section>
        )}
      </Flow>
    </>
  );
}

/* ======================================================================= items */

const CATS: { v: Item['category'] | ''; label: string }[] = [
  { v: 'legendary', label: 'Legendary' }, { v: 'epic', label: 'Epic' }, { v: 'basic', label: 'Basic' }, { v: 'boots', label: 'Boots' }, { v: '', label: 'All' },
];
const STAT_FILTERS = [
  ['', 'Any stat'], ['ad', 'Attack damage'], ['ap', 'Ability power'], ['as', 'Attack speed'], ['crit', 'Crit'],
  ['hp', 'Health'], ['armor', 'Armor'], ['mr', 'Magic resist'], ['ah', 'Ability haste'], ['mana', 'Mana'],
] as const;

function ItemsView() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Item['category'] | ''>('legendary');
  const [stat, setStat] = useState('');
  const selected = itemById.get(params.get('item') ?? '');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items
      .filter((i) => i.category !== 'trinket')
      .filter((i) => (!cat || i.category === cat) && (!stat || i.stats.some((x) => x.key === stat)))
      .filter((i) => !s || i.name.toLowerCase().includes(s) || i.effects.some((e) => e.text.toLowerCase().includes(s)))
      .sort((a, b) => (a.cost ?? 0) - (b.cost ?? 0) || a.name.localeCompare(b.name));
  }, [q, cat, stat]);
  const wide = useMedia('(min-width: 981px) and (min-height: 521px)');
  // A link to an item opens it: beside the list on wide screens, in the dialog on phones.
  const [sheet, setSheet] = useState(!wide && !!selected);
  const select = (i: Item) => {
    vt(() => setParams({ item: i.id }, { replace: true }));
    if (!wide) setSheet(true);
  };
  const shown = selected ?? list[0];

  return (
    <Screen head={(
      <Head plain title="Item shop" note="Every item with its stats, passives and build path. The search reads effects too: try “grievous” or “shield”.">
        <input className="search" type="search" placeholder="Search items or effects" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search items" />
        <Choice label="Category" value={cat} onChange={(v) => vt(() => setCat(v))} items={CATS}><Seg items={CATS} value={cat} onChange={(v) => vt(() => setCat(v))} label="Category" /></Choice>
        <label className="sel"><span>Stat</span>
          <select value={stat} onChange={(e) => setStat(e.target.value)}>{STAT_FILTERS.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>
        </label>
        <span className="count">{list.length} items</span>
      </Head>
    )}>
      <div className="shop">
        <div className="shop-list">
          <PagedGrid label="Items" id={[cat, stat, q].join(':')} items={list} min={wide ? 96 : 68} row={wide ? 104 : 84} gap={6} empty={<p className="empty">No item matches.</p>}
            render={(i) => (
              <button key={i.id} type="button" className={`shop-item spot ${wide && shown?.id === i.id ? 'on' : ''}`} onClick={() => select(i)} style={{ viewTransitionName: `i-${i.id}` } as CSSProperties}>
                <span className="iicon-f"><Img src={i.icon} alt="" size={48} /></span>
                <span className="shop-name">{i.name}</span>
                <span className="gold">{i.cost ?? '—'}</span>
              </button>
            )} />
        </div>
        {wide && shown && <aside className="shop-detail"><ItemDetail i={shown} onPick={select} keys={false} /></aside>}
      </div>
      {sheet && !wide && selected && (
        <Sheet title="Item" onClose={() => setSheet(false)}>
          <ItemDetail i={selected} onPick={select} />
        </Sheet>
      )}
    </Screen>
  );
}

/** keys: whether the arrow keys turn its pages (not beside the item list, which uses them). */
function ItemDetail({ i, onPick, keys }: { i: Item; onPick: (i: Item) => void; keys?: boolean }) {
  const from = i.recipe.map((n) => itemByName.get(n)).filter((x): x is Item => !!x);
  const into = i.buildsInto.map((n) => itemByName.get(n)).filter((x): x is Item => !!x);
  const node = (x: Item, k: number) => (
    <button key={`${x.id}-${k}`} type="button" className="tree-node" onClick={() => onPick(x)} title={x.name}>
      <span className="iicon-f"><Img src={x.icon} alt={x.name} size={36} /></span><span className="gold">{x.cost ?? '—'}</span>
    </button>
  );
  return (
    <Flow label={i.name} id={`item:${i.id}`} col={280} maxCols={2} keys={keys} className="idetail">
      <div className="idetail-hd">
        <span className="iicon-f big"><Img src={i.icon} alt="" size={60} /></span>
        <div>
          <h3>{i.name}</h3>
          <span className="gold big">{i.cost ?? '—'}</span> <span className="tag">{i.category}</span>{i.category !== 'boots' && <ShopTag i={i} />}
        </div>
      </div>
      {i.stats.length > 0 && <ul className="wr-istats">{i.stats.map((s) => <li key={s.key}><b>+{s.value}{s.percent ? '%' : ''}</b> {s.label}</li>)}</ul>}
      {i.effects.map((e, k) => (
        <div key={k} className="effect">
          <b>{e.unique ? 'Unique ' : ''}{e.kind}{e.name ? ` · ${e.name}` : ''}</b>{e.cooldown && <small> ({e.cooldown}s)</small>}
          <p>{e.text}</p>
        </div>
      ))}
      {i.limit && <p className="small muted">{i.limit}</p>}
      {(from.length > 0 || into.length > 0) && (
        <div className="wr-tree">
          {from.length > 0 && <div className="tree-row"><small>Builds from</small><div>{from.map(node)}</div></div>}
          <div className="tree-me"><span className="iicon-f"><Img src={i.icon} alt="" size={40} /></span></div>
          {into.length > 0 && <div className="tree-row"><small>Builds into</small><div>{into.map(node)}</div></div>}
        </div>
      )}
    </Flow>
  );
}

/* ======================================================================= runes */

const PATH_INFO: Record<Rune['path'], { blurb: string; color: string }> = {
  Keystone: { blurb: 'The strongest effect of a page: pick one.', color: '#f0c25e' },
  Domination: { blurb: 'Burst damage and reaching your target.', color: '#ff5d6c' },
  Precision: { blurb: 'Stronger attacks and sustained damage.', color: '#e8c56a' },
  Resolve: { blurb: 'Durability and crowd control.', color: '#6fdc8c' },
  Inspiration: { blurb: 'Creative tools and rule bending.', color: '#5ec8ff' },
};

type RTab = Rune['path'] | 'Spells';
const RTABS: RTab[] = [...RUNE_PATHS, 'Spells'];
const rtabLabel = (t: RTab) => (t === 'Spells' ? 'Summoner spells' : t);
const rtabColor = (t: RTab) => (t === 'Spells' ? '#5ef2e4' : PATH_INFO[t].color);

function RunesView() {
  const [tab, setTab] = useState<RTab>('Keystone');
  const go = (t: RTab) => vt(() => setTab(t));
  const phone = useMedia(PHONE);
  const path = { '--path': rtabColor(tab) } as CSSProperties;
  const list: (Rune | Spell)[] = tab === 'Spells' ? spells : runeRows(tab).flat();
  const card = (r: Rune | Spell) => {
    const rune = 'path' in r;
    const cd = !rune && !!r.cooldown && String(r.cooldown) !== '0';
    return (
      <article className="rune" style={path}>
        <div className="rune-hd">
          <span className={rune ? 'rune-ic' : 'sicon'}><Img src={r.icon} alt="" size={38} /></span>
          <b>{r.name}</b>
          {cd && <span className="cd">{r.cooldown}s</span>}
          {rune && phone && tab !== 'Keystone' && <small>{r.slot}</small>}
        </div>
        <p>{rune ? r.description : r.effect}</p>
      </article>
    );
  };
  return (
    <Screen head={(
      <Head plain title="Runes & spells" note="A rune page is one keystone, three runes from a primary path (one per row) and one rune from a secondary path.">
        <Choice label="Path" value={tab} onChange={go} items={RTABS.map((p) => ({ v: p, label: rtabLabel(p) }))}>
          <Seg items={RTABS.map((p) => ({ v: p, label: <span className="path-l" style={{ '--path': rtabColor(p) } as CSSProperties}><i />{rtabLabel(p)}</span> }))} value={tab} onChange={go} label="Rune path" />
        </Choice>
        {tab !== 'Spells' && <span className="path-note">{PATH_INFO[tab].blurb}</span>}
      </Head>
    )}>
      {phone ? (
        <IconTabs key={tab} items={list} label={rtabLabel(tab)} id={tab} icon={(r) => r.icon} name={(r) => r.name}>{(r) => card(r)}</IconTabs>
      ) : (
        <Flow key={tab} label={rtabLabel(tab)} id={tab} col={300} maxCols={4} gap={14}>
          {list.map((r, k) => {
            const slot = 'path' in r && tab !== 'Keystone' && (k === 0 || (list[k - 1] as Rune).slot !== r.slot) ? r.slot : null;
            return <div key={r.id} className="rune-cell" style={path}>{slot && <h2 className="rune-slot">{slot}</h2>}{card(r)}</div>;
          })}
        </Flow>
      )}
    </Screen>
  );
}

/* ======================================================================= counters */

function CounterRow({ p, rank, target, lane, weak }: { p: CounterPick; rank: number; target: Champion; lane: Position; weak?: boolean }) {
  const r = ratesOf(p.c, lane);
  // The free lists only: the counter's page rating the target a minor threat, or the target's page rating the counter one.
  const note = p.m.meta.theyThreatenYou === 'minor' ? `Match results: ${target.name} is only a minor threat for ${p.c.name}`
    : p.m.meta.youThreatenThem === 'minor' ? `Match results: ${p.c.name} is only a minor threat for ${target.name}`
    : p.m.meta.theyThreatenYou === 'even' || p.m.meta.youThreatenThem === 'even' ? 'Match results: an even matchup' : null;
  const reasons = weak ? p.m.theirEdges.filter((e) => !e.meta).slice(0, 2).map((e) => `${target.name}: ${e.text}`) : p.reasons;
  return (
    <Link to={duelHref(p.c.id, target.id, lane)} className={`crow spot ${weak ? 'wr-weak' : ''}`}>
      <span className="crow-top">
        <span className="crow-rank">{rank}</span>
        <ChampIcon c={p.c} size={46} />
        <span className="crow-name"><b>{p.c.name}</b>{r && <span><Tier tier={r.tier} size="sm" /><Win v={r.win} /></span>}</span>
        <span className="crow-verdict"><Verdict tone={p.m.verdict.tone}>{p.m.verdict.label}</Verdict><FavorBar score={p.m.score} /></span>
      </span>
      {reasons.length > 0 && <ul>{reasons.map((x) => <li key={x}>{x}</li>)}</ul>}
      {note && <small className="muted">{note}</small>}
    </Link>
  );
}

function CountersView() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const c = championById.get(params.get('c') ?? '');
  const lanes = c?.positions.length ? c.positions : POSITIONS.map((p) => p.id);
  const laneParam = params.get('lane') as Position | null;
  const lane = laneParam && lanes.includes(laneParam) ? laneParam : lanes[0];
  const set = (patch: Record<string, string>) => vt(() => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) if (v) next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  });
  const ranked = useMemo(() => (c ? findCounters(c.id, lane) : []), [c, lane]);
  const best = ranked.slice(0, 10);
  const worst = ranked.slice(-5).reverse();
  const buy = (c?.meta?.counterItems ?? []).map((n) => itemByName.get(n.replace(/[’‘]/g, "'"))).filter((i): i is Item => !!i);

  const [tab, setTab] = useState<'best' | 'avoid' | 'buy'>('best');

  if (!c) {
    return (
      <Screen head={<Head title="Who counters your opponent?" note="Pick a champion to see who beats it in its lane, with the reasons." />}>
        <ChampGrid side="red" onPick={(id) => set({ c: id, lane: '' })} />
      </Screen>
    );
  }
  const tabs = [
    { v: 'best' as const, label: 'Best picks' },
    ...(ranked.length > 15 ? [{ v: 'avoid' as const, label: 'Avoid' }] : []),
    ...(buy.length ? [{ v: 'buy' as const, label: 'Items to buy' }] : []),
  ];
  const at = tabs.some((t) => t.v === tab) ? tab : 'best';
  return (
    <Screen head={(
      <>
        <header className="wr-cbar target">
          <Img src={c.splash} alt="" className="wr-cbar-art" eager />
          <span className="cbar-veil" aria-hidden="true" />
          <ChampIcon c={c} size={64} />
          <div className="cbar-main">
            <h1 className="shead-t"><SplitTitle text={`Who counters ${c.name}?`} /></h1>
            <p className="cbar-sub"><em>{c.title}</em><span>{laneLabel(lane)}</span></p>
          </div>
          <div className="cbar-cta">
            <Link to={`/wildrift/champions/${c.id}`} className="btn btn-hex btn-sm"><span className="wide-only">Champion </span>page</Link>
            <button type="button" className="btn btn-hex btn-sm" onClick={() => navigate('/wildrift/counters', { replace: true })}>Change<span className="wide-only"> champion</span></button>
          </div>
        </header>
        <div className="stools">
          <Seg className="seg-tabs" items={tabs} value={at} onChange={(t) => vt(() => setTab(t))} label="Sections" />
          {lanes.length > 1 && <LaneSeg value={lane} onChange={(p) => p && set({ lane: p })} lanes={lanes} />}
        </div>
      </>
    )}>
      {at !== 'buy' && (
        <p className="tabnote">
          {at === 'best' ? 'Ranked by both kits, match results and Diamond+ win rates. Open one for its full matchup.'
            : `The lowest-rated picks, with what ${c.name} has over them.`}
        </p>
      )}
      {at === 'buy'
        ? <PagedGrid label={`Items against ${c.name}`} id={`buy:${c.id}`} items={buy} min={[150, 230]} row={[50, 58]} gap={8} className="buys-grid" render={(i) => <ItemIcon key={i.id} i={i} size={40} label />} />
        : (
          <Flow key={`${c.id}:${lane}:${at}`} label={at === 'best' ? 'Best picks' : 'Picks to avoid'} id={`${c.id}:${lane}:${at}`} col={350} maxCols={3} gap={14}>
            {at === 'best' ? best.map((p, k) => <CounterRow key={p.c.id} p={p} rank={k + 1} target={c} lane={lane} />)
              : worst.map((p, k) => <CounterRow key={p.c.id} p={p} rank={ranked.length - k} target={c} lane={lane} weak />)}
          </Flow>
        )}
    </Screen>
  );
}

/* ======================================================================= not found */

function NotFoundView(): ReactNode {
  return (
    <section className="nf">
      <p className="eyebrow">Error 404</p>
      <h1><SplitTitle text="Lost in the jungle" /></h1>
      <p className="muted">This page isn't on the Rift. It may have moved, or the link is wrong.</p>
      <Link to="/wildrift" className="btn btn-play"><span>Back to the overview</span></Link>
    </section>
  );
}

export function Hub() {
  return <WrPage><HubView /></WrPage>;
}
export function Champions() {
  return <WrPage title="Champions"><ChampionsView /></WrPage>;
}
export function ChampionPage() {
  const { id = '' } = useParams();
  const c = championById.get(id);
  return <WrPage title={c?.name ?? 'Not found'}><ChampionView key={id} /></WrPage>;
}
export function Items() {
  return <WrPage title="Items"><ItemsView /></WrPage>;
}
export function Runes() {
  return <WrPage title="Runes & Spells"><RunesView /></WrPage>;
}
export function Counters() {
  return <WrPage title="Counters"><CountersView /></WrPage>;
}
export function NotFound() {
  return <WrPage title="Not found"><NotFoundView /></WrPage>;
}
