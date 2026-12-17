/* The Wild Rift pages (all but the Matchup Advisor, in matchup.tsx): overview, champions, items, runes and counters.
   Each page is wrapped in WrPage, which scopes the theme's page styles (.wr), runs the scroll reveals and sets the tab title. */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  champions, championById, CLASSES, itemByName, itemById, items, MAX_LEVEL, meta, metaInfo, POSITIONS, ratesOf, RUNE_PATHS,
  runeByName, runes, canonRune, spellByName, spells, statAt, TIER_ORDER,
} from './data';
import type { Bracket, Champion, Item, MetaBuild, Position, Rune, SynergyLevel, ThreatLevel } from './types';
import { ARCHETYPE_LABEL, kitOf } from './engine/kit';
import { runeFit } from './engine/runeWhy';
import { analyzeMatchup } from './engine/matchup';
import { duelHref, findCounters, type CounterPick } from './engine/team';
import { runeRows } from './engine/build';
import {
  ChampChip, ChampGrid, ChampIcon, CoreCanvas, CountUp, FavorBar, Img, ItemIcon, LANE_COLOR, LaneGlyph, laneLabel, LaneSeg,
  laneShort, Minimap, Orn, PageHead, PositionPicker, pct, Rating, RuneIcon, RuneReason, Seg, Sheet, ShopTag, SpellIcon, SplitTitle, Tier, Verdict, vt, Win, WrPage,
} from './ui';

const BRACKETS: Bracket[] = ['Diamond+', 'Master+', 'Challenger', 'Legendary'];
/** Ranked brackets, plus Legendary Queue: a separate high-rank queue with its own ladder, not a rank. */
const BRACKET_LABEL: Record<Bracket, string> = { 'Diamond+': 'Diamond+', 'Master+': 'Master+', Challenger: 'Challenger', Legendary: 'Legendary Queue' };
const tierRank = (t?: string | null) => (t ? TIER_ORDER.indexOf(t) : 99);
const patch = metaInfo.patch;

/** The best-rated champions of a lane this patch (Diamond+), best first. */
function laneLeaders(lane: Position, n = 10) {
  return champions
    .map((c) => ({ c, r: c.meta?.rates[lane]?.['Diamond+'] }))
    .filter((x) => x.r?.tier)
    .sort((a, b) => tierRank(a.r!.tier) - tierRank(b.r!.tier) || (b.r!.score ?? 0) - (a.r!.score ?? 0))
    .slice(0, n);
}

/* ======================================================================= overview */

function HubView() {
  const leaders = useMemo(() => POSITIONS.map((p) => ({ lane: p.id, top: laneLeaders(p.id, 1)[0] })).filter((x) => x.top), []);
  const [spot, setSpot] = useState(() => Math.max(0, leaders.findIndex((l) => l.lane === 'Mid')));
  const hover = useRef(false);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => { if (!hover.current && !document.hidden) setSpot((s) => (s + 1) % leaders.length); }, 7000);
    return () => clearInterval(t);
  }, [leaders.length]);
  const cur = leaders[spot];
  const c = cur?.top.c;
  const legendary = items.filter((i) => i.category === 'legendary').length;

  return (
    <>
      <section className="hero" onPointerEnter={() => { hover.current = true; }} onPointerLeave={() => { hover.current = false; }}>
        {c && <Img key={c.id} src={c.splash} alt="" className="hero-bg" eager />}
        <div className="hero-veil" aria-hidden="true" />
        <div className="wrap hero-in">
          <div className="hero-copy">
            <p className="eyebrow">League of Legends{patch && <> · Patch {patch}</>}</p>
            <h1 className="hero-title"><SplitTitle text="Wild Rift" /></h1>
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
      </section>

      <div className="wrap">
        <Ways legendary={legendary} />
        {patch && <LaneTiers />}
        <AdvisorTeaser />
        <p className="note" data-rv>
          Tiers and win rates are for Diamond+ games on patch {patch}, updated {metaInfo.scraped || meta.scraped}.
        </p>
      </div>
    </>
  );
}

function Ways({ legendary }: { legendary: number }) {
  const icons = (ids: string[]) => ids.map((id) => championById.get(id)).filter((x): x is Champion => !!x);
  const itemArt = ['Infinity Edge', "Rabadon's Deathcap", 'Sunfire Aegis', 'Trinity Force'].map((n) => itemByName.get(n)).filter((x): x is Item => !!x);
  const keys = runes.filter((r) => r.path === 'Keystone').slice(0, 4);
  const ways = [
    { to: '/wildrift/champions', title: 'Champions', n: champions.length, text: 'Abilities, base stats by level, this patch’s tiers and builds for every champion.',
      art: <span className="w-faces">{icons(['ahri', 'yasuo', 'jinx', 'lee-sin', 'thresh']).map((c, i) => <ChampIcon key={c.id} c={c} size={52} className={`f${i}`} />)}</span> },
    { to: '/wildrift/items', title: 'Item shop', n: legendary, text: 'Every item’s stats, passives and build path. Search the effects too.',
      art: <span className="w-items">{itemArt.map((i) => <span key={i.id} className="iicon-f"><Img src={i.icon} alt="" size={50} /></span>)}</span> },
    { to: '/wildrift/runes', title: 'Runes & spells', n: runes.length, text: 'Keystones and the four paths, row by row, and every summoner spell.',
      art: <span className="w-runes">{keys.map((r) => <RuneIcon key={r.id} r={r} size={48} />)}</span> },
    { to: '/wildrift/counters', title: 'Counters', text: 'Pick a champion and see who beats it in its lane, with the reasons.',
      art: <span className="w-vs">{icons(['yasuo']).map((c) => <ChampIcon key={c.id} c={c} size={58} className="target" />)}<i>⌖</i>{icons(['malphite', 'annie']).map((c) => <ChampIcon key={c.id} c={c} size={44} />)}</span> },
  ];
  return (
    <section className="ways">
      {ways.map((w, i) => (
        <Link key={w.to} to={w.to} className="way tilt spot" data-rv style={{ '--i': i } as CSSProperties}>
          <span className="way-art">{w.art}</span>
          <span className="way-body">
            {w.n !== undefined && <b className="way-n"><CountUp to={w.n} /></b>}
            <span className="way-t">{w.title}</span>
            <span className="way-x">{w.text}</span>
          </span>
          <span className="way-go" aria-hidden="true">›</span>
        </Link>
      ))}
    </section>
  );
}

function LaneTiers() {
  const [lane, setLane] = useState<Position>('Mid');
  const rows = useMemo(() => laneLeaders(lane, 10), [lane]);
  const maxWin = Math.max(...rows.map((x) => x.r!.win ?? 50), 52);
  return (
    <section className="lanes" style={{ '--lane': LANE_COLOR[lane] } as CSSProperties}>
      <Orn aside={<>Diamond+ · patch {patch}</>}>Tier list by lane</Orn>
      <PositionPicker value={lane} onChange={(p) => vt(() => setLane(p))} label="Lane" />
      <div className="lanes-in">
        <div className="lanes-map" data-rv>
          <Minimap value={lane} onChange={(p) => vt(() => setLane(p))} />
        </div>
        <div className="frame tl" data-rv>
          <div className="tl-hd">
            <span className="tl-lane"><LaneGlyph lane={lane} size={22} /> {laneLabel(lane)}</span>
            <Link to={`/wildrift/champions?pos=${encodeURIComponent(lane)}`} className="more">All {laneShort(lane).toLowerCase()} champions ›</Link>
          </div>
          <ol className="tl-list" key={lane}>
            {rows.map(({ c, r }, i) => (
              <li key={c.id} style={{ '--i': i } as CSSProperties}>
                <Link to={`/wildrift/champions/${c.id}`} className="tl-row spot">
                  <span className="tl-rank">{i + 1}</span>
                  <ChampIcon c={c} size={42} />
                  <span className="tl-name"><b>{c.name}</b><small>{c.classes.join(' · ')}</small></span>
                  <Tier tier={r!.tier} size="sm" />
                  <span className="tl-bar" aria-hidden="true"><i style={{ '--w': `${Math.max(6, ((r!.win ?? 50) - 44) / (maxWin - 44) * 100)}%` } as CSSProperties} /></span>
                  <span className="tl-win"><Win v={r!.win} /><small>Win</small></span>
                  <span className="tl-pick">{pct(r!.pick, 1)}<small>Pick</small></span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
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
    <section className="teaser frame" data-rv>
      <div className="teaser-copy">
        <p className="eyebrow">Matchup advisor</p>
        <h2>Who wins the lane?</h2>
        <p className="muted">Swap either champion. The advisor reads both kits, real matchup results and this patch’s win rates, then adapts your build.</p>
      </div>
      <div className="teaser-duel">
        <button type="button" className="tslot blue" onClick={() => setSheet('you')}>
          <ChampIcon c={a} size={72} /><b>{a.name}</b><small>You · change</small>
        </button>
        <div className="teaser-mid">
          <Verdict tone={m.verdict.tone}>{m.verdict.label}</Verdict>
          <FavorBar score={m.score} />
          <small>{lane ? laneLabel(lane) : ''}</small>
        </div>
        <button type="button" className="tslot red" onClick={() => setSheet('vs')}>
          <ChampIcon c={b} size={72} /><b>{b.name}</b><small>Opponent · change</small>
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

const SORTS = { tier: 'Tier', win: 'Win rate', pick: 'Pick rate', ban: 'Ban rate', name: 'Name' } as const;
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
    <>
      <PageHead eyebrow={<>Wild Rift{patch && ` · Patch ${patch}`}</>} title="Champions"
        lead={`${champions.length} champions with abilities, base stats, builds and this patch's tiers and win rates.`} />
      <div className="wrap">
        <div className="toolbar frame">
          <input className="search" type="search" placeholder="Search champions" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search champions" />
          <LaneSeg value={pos} onChange={(p) => set('pos', p)} all="All lanes" />
          <Seg items={[{ v: '', label: 'All classes' }, ...CLASSES.map((c) => ({ v: c as string, label: c }))]} value={cls} onChange={(v) => set('class', v)} label="Class" className="cls-seg" />
          <div className="toolbar-row">
            <label className="sel"><span>Sort</span>
              <select value={sort} onChange={(e) => set('sort', e.target.value === 'tier' ? '' : e.target.value)}>
                {Object.entries(SORTS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </label>
            <label className="sel"><span>Rank</span>
              <select value={bracket} onChange={(e) => set('rank', e.target.value === 'Diamond+' ? '' : e.target.value)}>
                <optgroup label="Ranked">{BRACKETS.filter((b) => b !== 'Legendary').map((b) => <option key={b} value={b}>{BRACKET_LABEL[b]}</option>)}</optgroup>
                <optgroup label="Other queue"><option value="Legendary">{BRACKET_LABEL.Legendary}</option></optgroup>
              </select>
            </label>
            <span className="count">{list.length} shown</span>
          </div>
        </div>
        <div className="cards">
          {list.map(({ c, r }, i) => (
            <Link key={c.id} to={`/wildrift/champions/${c.id}`} className="ccard tilt spot" style={{ '--i': Math.min(i, 24), viewTransitionName: `c-${c.id}` } as CSSProperties}>
              <span className="ccard-art"><Img src={c.icon} alt="" /></span>
              {r?.tier && <Tier tier={r.tier} size="sm" />}
              <span className="ccard-body">
                <b>{c.name}</b>
                <small>{c.classes.join(' · ')}</small>
                <span className="ccard-foot">
                  <span className="ccard-lanes">{c.positions.slice(0, 3).map((p) => <LaneGlyph key={p} lane={p} size={14} />)}</span>
                  {r?.win != null && <Win v={r.win} />}
                </span>
              </span>
            </Link>
          ))}
          {!list.length && <p className="empty">No champion matches.</p>}
        </div>
        <p className="note">Tiers and rates: {BRACKET_LABEL[bracket]}{pos ? `, ${laneLabel(pos)}` : ', each champion’s main lane'}{metaInfo.scraped && ` · updated ${metaInfo.scraped}`}.</p>
      </div>
    </>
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
  const tabsRef = useRef<HTMLDivElement>(null);
  if (!c) return <NotFoundView />;
  const kit = kitOf(c);
  const r = ratesOf(c);
  const go = (t: CTab) => {
    vt(() => setParams(t === 'overview' ? {} : { tab: t }, { replace: true }));
    const top = tabsRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0 || top > innerHeight * 0.6) tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <section className="chero">
        <Img src={c.splash} alt="" className="chero-art" eager />
        <div className="chero-veil" aria-hidden="true" />
        <div className="wrap chero-in">
          <nav className="crumbs" aria-label="Breadcrumb"><Link to="/wildrift/champions">Champions</Link><span>›</span><span>{c.classes.join(' · ')}</span></nav>
          <p className="eyebrow">{ARCHETYPE_LABEL[kit.archetype]}</p>
          <h1 className="chero-name"><SplitTitle text={c.name} /></h1>
          <p className="chero-title">{c.title}</p>
          <div className="chero-lanes">
            {c.positions.map((p) => <span key={p} className="lane-chip" style={{ '--lane': LANE_COLOR[p] } as CSSProperties}><LaneGlyph lane={p} size={15} />{laneShort(p)}</span>)}
            {c.estimated && <span className="muted small" title="This champion's position or subclass is estimated from community consensus.">estimated</span>}
          </div>
          {r && (
            <dl className="chero-rates">
              <div className="cr-tier"><dt>Tier</dt><dd><Tier tier={r.tier} size="lg" /></dd></div>
              <div><dt>Win</dt><dd><Win v={r.win} d={2} /></dd></div>
              <div><dt>Pick</dt><dd>{pct(r.pick, 2)}</dd></div>
              <div><dt>Ban</dt><dd>{pct(r.ban, 2)}</dd></div>
            </dl>
          )}
          {r && <p className="small muted">{laneLabel(c.positions[0])}, Diamond+{patch && `, patch ${patch}`}</p>}
          <div className="chero-cta">
            <Link to={`/wildrift/1v1?you=${c.id}`} className="btn btn-play"><span>Play {c.name} in a matchup</span></Link>
            <Link to={`/wildrift/counters?c=${c.id}`} className="btn btn-hex">Who counters {c.name}?</Link>
          </div>
        </div>
      </section>

      <div className="ctabs" ref={tabsRef}>
        <div className="wrap"><Seg items={CTABS.map((t) => ({ v: t.v, label: t.label }))} value={tab} onChange={go} label="Champion sections" /></div>
      </div>

      <div className="wrap cpane" key={tab}>
        {tab === 'overview' && <ChampOverview c={c} />}
        {tab === 'abilities' && <ChampAbilities c={c} />}
        {tab === 'builds' && <ChampBuilds c={c} />}
        {tab === 'matchups' && <ChampMatchups c={c} />}
      </div>
    </>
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
    <div className="cgrid2">
      <section className="frame pad" data-rv>
        <div className="pane-hd">
          <h3>Base stats {c.statsFromMeta && patch && <small>· patch {patch}</small>}</h3>
          <label className="lvl">
            <span>Level</span><b>{level}</b>
            <input type="range" min={1} max={MAX_LEVEL} value={level} onChange={(e) => setLevel(+e.target.value)} style={{ '--v': `${((level - 1) / (MAX_LEVEL - 1)) * 100}%` } as CSSProperties} />
          </label>
        </div>
        <div className="stats">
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

      <section className="frame pad" data-rv>
        <h3>Kit at a glance</h3>
        <div className="ratings">
          {(['damage', 'toughness', 'utility', 'difficulty'] as const).map((k) => <Rating key={k} label={k} value={c.ratings[k]} />)}
        </div>
        <dl className="kit">
          <div><dt>Crowd control</dt><dd>{kit.hardCC.length ? kit.hardCC.map((t) => `${t.ability.name} (${t.hardCC.join('/')})`).join(', ') : 'None (hard)'}</dd></div>
          <div><dt>Mobility</dt><dd>{kit.dashes.length ? kit.dashes.map((t) => t.ability.name).join(', ') : 'No dashes'}</dd></div>
          <div><dt>Sustain</dt><dd>{[...kit.sustain, ...kit.shields].map((t) => t.ability.name).filter((v, i, a) => a.indexOf(v) === i).join(', ') || '—'}</dd></div>
          <div><dt>Longest skill shot</dt><dd>{kit.longestPoke ? `${kit.longestPoke} range` : '—'}</dd></div>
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
    </div>
  );
}

function PatchRates({ c }: { c: Champion }) {
  const [bracket, setBracket] = useState<Bracket>('Diamond+');
  const rates = c.meta!.rates;
  return (
    <section className="frame pad span2" data-rv>
      <div className="pane-hd">
        <h3>This patch {patch && <small>· {patch}</small>}</h3>
        <Seg items={BRACKETS.map((b) => ({ v: b, label: BRACKET_LABEL[b] }))} value={bracket} onChange={setBracket} label="Rank bracket" />
      </div>
      <div className="rates">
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
      {c.meta!.updated && <p className="small muted">Updated {c.meta!.updated.toLowerCase()}.</p>}
    </section>
  );
}

const KEY_LABEL = { P: 'Passive', Q: 'Q', W: 'W', E: 'E', R: 'Ultimate' } as const;

function ChampAbilities({ c }: { c: Champion }) {
  const [k, setK] = useState(0);
  if (!c.abilities.length) return <p className="empty">No ability data for this champion yet.</p>;
  const a = c.abilities[Math.min(k, c.abilities.length - 1)];
  return (
    <section className="abil" data-rv>
      <div className="abil-keys" role="tablist" aria-label="Abilities">
        {c.abilities.map((x, i) => (
          <button key={i} type="button" role="tab" aria-selected={i === k} className="abil-key" onClick={() => vt(() => setK(i))}
            onKeyDown={(e) => { if (e.key === 'ArrowRight') setK((i + 1) % c.abilities.length); if (e.key === 'ArrowLeft') setK((i - 1 + c.abilities.length) % c.abilities.length); }}>
            <span className="abil-ic"><Img src={x.icon} alt="" size={64} /></span>
            <b>{x.key}</b>
          </button>
        ))}
      </div>
      <article className="frame pad abil-card" key={k}>
        <div className="abil-hd">
          <span className="abil-ic big"><Img src={a.icon} alt="" size={84} /></span>
          <div>
            <p className="eyebrow">{KEY_LABEL[a.key]}</p>
            <h3>{a.name}</h3>
            <div className="abil-tags">
              {a.cooldown && <span>Cooldown <b>{a.cooldown}s</b></span>}
              {a.cost && <span>Cost <b>{a.cost}</b></span>}
              {a.range && <span>Range <b>{a.range}</b></span>}
              {a.damageType && <span>{a.damageType}</span>}
            </div>
          </div>
        </div>
        <p className="abil-desc">{a.description}</p>
        {a.leveling && <p className="abil-lv">{a.leveling}</p>}
      </article>
    </section>
  );
}

const findItem = (n: string) => itemByName.get(n.replace(/[’‘]/g, "'"));

function ItemRow({ names, label }: { names: string[]; label: string }) {
  const known = names.map((n) => ({ n, i: findItem(n) }));
  if (!known.length) return null;
  return (
    <div className="stage">
      <h4>{label}</h4>
      <div className="icons">{known.map(({ n, i }, k) => (i ? <ItemIcon key={k} i={i} size={48} /> : <span key={k} className="tag">{n}</span>))}</div>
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
              {i ? <ItemIcon i={i} size={44} /> : null}
              <span className="bo-text"><b>{i?.name ?? n}</b>{i && <ShopTag i={i} />}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function MetaBuildView({ b, c }: { b: MetaBuild; c: Champion }) {
  const kit = useMemo(() => kitOf(c), [c]);
  const rs = b.runes ? [b.runes.keystone, ...b.runes.primary, b.runes.secondary].map((n) => ({ n, r: runeByName.get(canonRune(n)) })) : [];
  return (
    <div className="mbuild">
      <div className="stages">
        <ItemRow names={b.start} label="Start" />
        <BuyOrder names={b.example.length ? b.example : b.core} />
        <ItemRow names={b.boots} label="Boots options" />
      </div>
      <div className="stages side">
        {rs.length > 0 && (
          <div className="stage"><h4>Runes, and why</h4>
            <div className="whys">{rs.map(({ n, r }, k) => (r ? <RuneReason key={k} r={r} why={runeFit(r, kit)} size={k === 0 ? 46 : 34} /> : <span key={k} className="tag">{n}</span>))}</div>
          </div>
        )}
        <div className="stage"><h4>Summoner spells</h4>
          <div className="icons">{b.spells.map((n) => spellByName.get(n)).map((s, k) => (s ? <SpellIcon key={k} s={s} size={44} /> : <span key={k} className="tag">{b.spells[k]}</span>))}</div>
        </div>
        {b.skillMax.length > 0 && (
          <div className="stage"><h4>Skill order</h4>
            <span className="skillmax">Max {b.skillMax.map((k, n) => <span key={k}>{n > 0 && <i>›</i>}<b>{k}</b></span>)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function ChampBuilds({ c }: { c: Champion }) {
  const builds = c.meta?.builds ?? [];
  const [k, setK] = useState(0);
  const b = builds[Math.min(k, builds.length - 1)];
  return (
    <>
      {b && (
        <section className="frame pad" data-rv>
          <div className="pane-hd">
            <h3>Current build {b.role && <small>· {laneLabel(b.role)}</small>}</h3>
            {builds.length > 1 && <Seg items={builds.map((x, i) => ({ v: i, label: x.role ? laneShort(x.role) : `Build ${i + 1}` }))} value={k} onChange={setK} label="Lane" />}
          </div>
          <MetaBuildView b={b} c={c} />
          {patch && <p className="small muted">Patch {patch}{c.meta?.updated && ` · updated ${c.meta.updated.toLowerCase()}`}</p>}
        </section>
      )}
      {c.builds.length > 0 && (
        <>
          <Orn aside={c.buildDate}>Recommended builds</Orn>
          <div className="rbuilds">
            {c.builds.map((rb) => (
              <section key={rb.title} className="frame pad" data-rv>
                <h3>{rb.title}</h3>
                <div className="icons">{rb.items.map((n) => itemByName.get(n)).map((i, k) => (i ? <ItemIcon key={k} i={i} size={46} /> : <span key={k} className="tag gone" title="Not in the current item list">{rb.items[k]}</span>))}</div>
                <div className="icons">
                  {rb.runes.map((n) => runeByName.get(n)).map((r, k) => (r ? <RuneIcon key={k} r={r} size={36} /> : <span key={k} className="tag">{rb.runes[k]}</span>))}
                  <i className="sep" />
                  {rb.spells.map((n) => spellByName.get(n)).map((sp, k) => sp && <SpellIcon key={k} s={sp} size={36} />)}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
      {!b && !c.builds.length && <p className="empty">No build listed for this champion yet.</p>}
    </>
  );
}

// Only the free threat lists are read: major and extreme threats, and strong and ideal synergies, are never shown.
const THREATS: { lv: ThreatLevel; label: string; tone: string }[] = [
  { lv: 'minor', label: 'Good matchups', tone: 'good' },
  { lv: 'even', label: 'Even matchups', tone: '' },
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
  return (
    <>
      <div className="cgrid2">
        <section className="frame pad tone-good" data-rv>
          <h3>Strong against {lane && <small>· {laneLabel(lane)}</small>}</h3>
          <div className="chips">{best.map(({ o, m }) => <ChampChip key={o.id} c={o} sub={m.verdict.label} to={to(o, lane)} />)}</div>
        </section>
        <section className="frame pad tone-bad" data-rv>
          <h3>Struggles against <Link to={`/wildrift/counters?c=${c.id}`} className="more">All counters ›</Link></h3>
          <div className="chips">{worst.map(({ o, m }) => <ChampChip key={o.id} c={o} sub={m.verdict.label} to={to(o, lane)} />)}</div>
        </section>
      </div>
      {ct && (
        <section className="frame pad" data-rv>
          <div className="pane-hd">
            <h3>Match results {ct.role && <small>· {laneLabel(ct.role)}</small>}</h3>
            {counters.length > 1 && <Seg items={counters.map((x, i) => ({ v: i, label: x.role ? laneShort(x.role) : `Lane ${i + 1}` }))} value={k} onChange={setK} label="Lane" />}
          </div>
          <div className="cgrid2 tight">
            {THREATS.filter((t) => ct.threats[t.lv].length).map((t) => (
              <div key={t.lv} className={`group tone-${t.tone}`}>
                <h4>{t.label} <small>{ct.threats[t.lv].length}</small></h4>
                <div className="chips">{ct.threats[t.lv].map((x) => championById.get(x)).filter((x): x is Champion => !!x).map((o) => <ChampChip key={o.id} c={o} to={to(o, ct.role)} />)}</div>
              </div>
            ))}
            {SYNERGIES.filter((s) => ct.synergies[s.lv].length).map((s) => (
              <div key={s.lv} className="group">
                <h4>{s.label}</h4>
                <div className="chips">{ct.synergies[s.lv].map((x) => championById.get(x)).filter((x): x is Champion => !!x).map((o) => <ChampChip key={o.id} c={o} />)}</div>
              </div>
            ))}
          </div>
        </section>
      )}
      {buy.length > 0 && (
        <section className="frame pad" data-rv>
          <h3>Buy against {c.name}</h3>
          <div className="icons">{buy.map((i) => <ItemIcon key={i.id} i={i} size={46} label />)}</div>
        </section>
      )}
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
  const [sheet, setSheet] = useState(false);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items
      .filter((i) => i.category !== 'trinket')
      .filter((i) => (!cat || i.category === cat) && (!stat || i.stats.some((x) => x.key === stat)))
      .filter((i) => !s || i.name.toLowerCase().includes(s) || i.effects.some((e) => e.text.toLowerCase().includes(s)))
      .sort((a, b) => (a.cost ?? 0) - (b.cost ?? 0) || a.name.localeCompare(b.name));
  }, [q, cat, stat]);
  const select = (i: Item) => {
    vt(() => setParams({ item: i.id }, { replace: true }));
    if (!matchMedia('(min-width: 981px)').matches) setSheet(true);
  };

  return (
    <>
      <PageHead eyebrow="Wild Rift" title="Item shop" lead="Every item with its stats, passives and build path. Search matches effect text too: try “grievous” or “shield”." />
      <div className="wrap">
        <div className="toolbar frame">
          <input className="search" type="search" placeholder="Search items or effects" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search items" />
          <Seg items={CATS.map((c) => ({ v: c.v, label: c.label }))} value={cat} onChange={(v) => vt(() => setCat(v))} label="Category" />
          <Seg items={STAT_FILTERS.map(([v, label]) => ({ v: v as string, label }))} value={stat} onChange={(v) => vt(() => setStat(v))} label="Stat" className="stat-seg" />
          <span className="count">{list.length} items</span>
        </div>
        <div className="shop">
          <div className="shop-grid">
            {list.map((i) => (
              <button key={i.id} type="button" className={`shop-item spot ${selected?.id === i.id ? 'on' : ''}`} onClick={() => select(i)} style={{ viewTransitionName: `i-${i.id}` } as CSSProperties}>
                <span className="iicon-f"><Img src={i.icon} alt="" size={56} /></span>
                <span className="shop-name">{i.name}</span>
                <span className="gold">{i.cost ?? '—'}</span>
              </button>
            ))}
            {!list.length && <p className="empty">No item matches.</p>}
          </div>
          <aside className="shop-detail frame pad">
            {selected ? <ItemDetail i={selected} onPick={select} /> : <p className="muted">Choose an item to see its stats, effects and build path.</p>}
          </aside>
        </div>
      </div>
      {sheet && selected && (
        <Sheet title={selected.name} onClose={() => setSheet(false)}>
          <ItemDetail i={selected} onPick={select} />
        </Sheet>
      )}
    </>
  );
}

function ItemDetail({ i, onPick }: { i: Item; onPick: (i: Item) => void }) {
  const from = i.recipe.map((n) => itemByName.get(n)).filter((x): x is Item => !!x);
  const into = i.buildsInto.map((n) => itemByName.get(n)).filter((x): x is Item => !!x);
  const node = (x: Item, k: number) => (
    <button key={`${x.id}-${k}`} type="button" className="tree-node" onClick={() => onPick(x)} title={x.name}>
      <span className="iicon-f"><Img src={x.icon} alt={x.name} size={40} /></span><span className="gold">{x.cost ?? '—'}</span>
    </button>
  );
  return (
    <div className="idetail" key={i.id}>
      <div className="idetail-hd">
        <span className="iicon-f big"><Img src={i.icon} alt="" size={72} /></span>
        <div>
          <h3>{i.name}</h3>
          <span className="gold big">{i.cost ?? '—'}</span> <span className="tag">{i.category}</span>
        </div>
      </div>
      {i.stats.length > 0 && <ul className="istats">{i.stats.map((s) => <li key={s.key}><b>+{s.value}{s.percent ? '%' : ''}</b> {s.label}</li>)}</ul>}
      {i.effects.map((e, k) => (
        <div key={k} className="effect">
          <b>{e.unique ? 'Unique ' : ''}{e.kind}{e.name ? ` · ${e.name}` : ''}</b>{e.cooldown && <small> ({e.cooldown}s)</small>}
          <p>{e.text}</p>
        </div>
      ))}
      {i.limit && <p className="small muted">{i.limit}</p>}
      {(from.length > 0 || into.length > 0) && (
        <div className="tree">
          {from.length > 0 && <div className="tree-row"><small>Builds from</small><div>{from.map(node)}</div></div>}
          <div className="tree-me"><span className="iicon-f"><Img src={i.icon} alt="" size={44} /></span></div>
          {into.length > 0 && <div className="tree-row"><small>Builds into</small><div>{into.map(node)}</div></div>}
        </div>
      )}
    </div>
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

function RunesView() {
  const [path, setPath] = useState<Rune['path']>('Keystone');
  const rows = useMemo(() => (path === 'Keystone' ? [runeRows(path).flat()] : runeRows(path)), [path]);
  const [sel, setSel] = useState<string | null>(null);
  const chosen = rows.flat().find((r) => r.id === sel) ?? rows[0]?.[0];
  return (
    <>
      <PageHead eyebrow="Wild Rift" title="Runes & spells" lead="A rune page is one keystone, three runes from a primary path (one per row) and one rune from a secondary path." />
      <div className="wrap">
        <Seg items={RUNE_PATHS.map((p) => ({ v: p, label: <span className="path-l" style={{ '--path': PATH_INFO[p].color } as CSSProperties}><i />{p}</span> }))}
          value={path} onChange={(p) => vt(() => { setPath(p); setSel(null); })} label="Rune path" className="path-seg" />
        <div className="runes" style={{ '--path': PATH_INFO[path].color } as CSSProperties} key={path}>
          <div className="frame pad rune-rows">
            <h2 className="path-t">{path}</h2>
            <p className="muted">{PATH_INFO[path].blurb}</p>
            {rows.map((row, k) => (
              <div key={k} className="rune-row" style={{ '--i': k } as CSSProperties}>
                {path !== 'Keystone' && <span className="rune-slot">{row[0].slot}</span>}
                <div className="rune-btns">
                  {row.map((r) => (
                    <button key={r.id} type="button" className={`rune-btn ${chosen?.id === r.id ? 'on' : ''}`} onClick={() => setSel(r.id)} aria-pressed={chosen?.id === r.id}>
                      <span className="rune-ic"><Img src={r.icon} alt="" size={path === 'Keystone' ? 60 : 46} /></span>
                      <span>{r.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {chosen && (
            <aside className="frame pad rune-detail" key={chosen.id} aria-live="polite">
              <span className="rune-ic big"><Img src={chosen.icon} alt="" size={88} /></span>
              <p className="eyebrow">{chosen.path}{chosen.path !== 'Keystone' && ` · ${chosen.slot}`}</p>
              <h3>{chosen.name}</h3>
              <p>{chosen.description}</p>
            </aside>
          )}
        </div>

        <Orn>Summoner spells</Orn>
        <div className="spells">
          {spells.map((s, i) => (
            <div key={s.id} className="spell frame spot" data-rv style={{ '--i': i % 6 } as CSSProperties}>
              <span className="sicon"><Img src={s.icon} alt="" size={56} /></span>
              <div>
                <b>{s.name}</b> {!!s.cooldown && String(s.cooldown) !== "0" && <span className="cd">{s.cooldown}s</span>}
                <p>{s.effect}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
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
    <Link to={duelHref(p.c.id, target.id, lane)} className={`crow spot ${weak ? 'weak' : ''}`} style={{ '--i': Math.min(rank, 12) } as CSSProperties}>
      <span className="crow-rank">{rank}</span>
      <ChampIcon c={p.c} size={56} />
      <span className="crow-body">
        <span className="crow-name"><b>{p.c.name}</b>{r && <><Tier tier={r.tier} size="sm" /><Win v={r.win} /></>}</span>
        {reasons.length > 0 && <ul>{reasons.map((x) => <li key={x}>{x}</li>)}</ul>}
        {note && <small className="muted">{note}</small>}
      </span>
      <span className="crow-verdict"><Verdict tone={p.m.verdict.tone}>{p.m.verdict.label}</Verdict><FavorBar score={p.m.score} /></span>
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

  if (!c) {
    return (
      <>
        <PageHead eyebrow="Wild Rift · Counters" title="Who counters your opponent?"
          lead="Pick a champion and see which champions in the same lane beat it, with the reasons. Open any of them for the full lane matchup, build and runes." />
        <div className="wrap"><div className="frame pad"><ChampGrid side="red" onPick={(id) => set({ c: id, lane: '' })} /></div></div>
      </>
    );
  }
  return (
    <>
      <section className="target">
        <Img src={c.splash} alt="" className="target-art" eager />
        <div className="target-veil" aria-hidden="true" />
        <div className="wrap target-in">
          <p className="eyebrow">Wild Rift · Counters</p>
          <h1 className="target-t"><SplitTitle text={`Who counters ${c.name}?`} /></h1>
          <p className="muted">{c.title}</p>
          {lanes.length > 1 && <LaneSeg value={lane} onChange={(p) => p && set({ lane: p })} lanes={lanes} />}
          <div className="target-cta">
            <Link to={`/wildrift/champions/${c.id}`} className="btn btn-hex btn-sm">{c.name}’s page</Link>
            <button type="button" className="btn btn-hex btn-sm" onClick={() => navigate('/wildrift/counters', { replace: true })}>Change champion</button>
          </div>
        </div>
      </section>
      <div className="wrap">
        <Orn aside={laneLabel(lane)}>Best picks against {c.name}</Orn>
        <p className="muted small" data-rv>
          Champions played in {laneLabel(lane)}, ranked by the matchup engine: both kits, real matchup results and this patch’s Diamond+ win rates.
          Each one opens the full matchup with an adapted build and runes.
        </p>
        <div className="clist" key={lane}>{best.map((p, k) => <CounterRow key={p.c.id} p={p} rank={k + 1} target={c} lane={lane} />)}</div>

        {worst.length > 0 && ranked.length > 15 && (
          <>
            <Orn>Avoid these into {c.name}</Orn>
            <p className="muted small" data-rv>The lowest-rated picks, with what {c.name} has over them.</p>
            <div className="clist">{worst.map((p, k) => <CounterRow key={p.c.id} p={p} rank={ranked.length - k} target={c} lane={lane} weak />)}</div>
          </>
        )}
        {buy.length > 0 && (
          <section className="frame pad" data-rv>
            <h3>Buy against {c.name}</h3>
            <div className="icons">{buy.map((i) => <ItemIcon key={i.id} i={i} size={48} label />)}</div>
          </section>
        )}
      </div>
    </>
  );
}

/* ======================================================================= not found */

function NotFoundView(): ReactNode {
  return (
    <section className="nf wrap">
      <p className="eyebrow">Error 404</p>
      <h1><SplitTitle text="Lost in the jungle" /></h1>
      <p className="muted">This page isn't on the Rift. It may have moved, or the link is wrong.</p>
      <Link to="/wildrift" className="btn btn-play"><span>Back to the overview</span></Link>
    </section>
  );
}

export function Hub() {
  return <WrPage hero><HubView /></WrPage>;
}
export function Champions() {
  return <WrPage title="Champions"><ChampionsView /></WrPage>;
}
export function ChampionPage() {
  const { id = '' } = useParams();
  const c = championById.get(id);
  return <WrPage title={c?.name ?? 'Not found'} hero={!!c}><ChampionView key={id} /></WrPage>;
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
