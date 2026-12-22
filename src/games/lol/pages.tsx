// The League of Legends (PC) section: overview, champions, items, runes and spells. The matchup page is in matchup.tsx.
// Every screen fits the window (components/paged.tsx): what doesn't fit goes on the next page or in a tab.
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CountUp } from '../../components/motion';
import { PagedFlow, PagedGrid, Screen } from '../../components/paged';
import {
  CC_LABEL, CLASSES, ITEM_TIERS, LANES, SHOP_CLASSES, abilityOf, attackSpeedAt, championById, champions, championsIn, formsOf, itemById, itemByName, items, meta, recipeTree, runePaths, shardRows, spells,
  splashUrl, statAt, type Ability, type AbilityForm, type AbilityKey, type Amount, type Champion, type Item, type ItemTier, type Lane, type RecipeNode, type Rune, type Spell,
} from './data';
import { buildFor } from './engine/build';
import { ARCHETYPE_LABEL, kitOf, list } from './engine/kit';
import { opponentsOf, verdictOf } from './engine/matchup';
import { BuildPath, RunePagePanel } from './parts';
import { MatchupView } from './matchup';
import { AbIcon, Banner, Face, HextechRing, Img, ItemIcon, ItemStats, LaneIcon, LaneRow, LolPage, Panel, Rate, Row, Search, Select, Sheet, Tabs, Why, fmt, itemsOf, plainStat } from './ui';

const laneLabel = (l: Lane) => LANES.find((x) => x.id === l)!.label;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const paras = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
/** Search that ignores spaces, dots and apostrophes: "khazix" finds Kha'Zix. */
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const matches = (name: string, q: string) => norm(name).includes(norm(q));

/** A page's heading in one short row, with its filters under it. */
function Head({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return <><header className="shead"><h1 className="shead-t">{title}</h1>{note && <p>{note}</p>}</header>{children}</>;
}

/* ======================= Overview ======================= */
function HubView() {
  // One champion for each lane, new ones every day.
  const five = useMemo(() => {
    const day = Math.floor(Date.now() / 86400000), taken = new Set<string>();
    return LANES.map(({ id }, i) => {
      const pool = championsIn(id, true).filter((c) => !taken.has(c.id));
      const c = pool[(day * 7 + i * 13) % pool.length];
      taken.add(c.id);
      return { lane: id, c };
    });
  }, []);
  const newest = useMemo(() => [...champions].filter((c) => c.released).sort((a, b) => b.released!.localeCompare(a.released!))[0], []);
  return (
    <section className="hero-only lhero">
      <HextechRing />
      <div className="lhero-copy">
        <p className="lhero-patch">Patch {meta.patch}</p>
        <h1>League of Legends</h1>
        <p className="lhero-sub">Every champion, item and rune in the PC game, with builds and matchups worked out from the kits.</p>
        <div className="lhero-go"><Link to="/lol/1v1" className="lbtn lbtn-main">Compare two champions</Link><Link to="/lol/champions" className="lbtn">All champions</Link></div>
        <dl className="lcounts">
          <div><dt>Champions</dt><dd><CountUp value={meta.counts.champions} /></dd></div>
          <div><dt>Items</dt><dd><CountUp value={meta.counts.items} /></dd></div>
          <div><dt>Runes</dt><dd><CountUp value={meta.counts.runes} /></dd></div>
          <div className="lcounts-new"><dt>Newest</dt><dd><Link to={`/lol/champions/${newest.id}`}>{newest.name}</Link></dd></div>
        </dl>
      </div>
      <div className="banners" aria-label="A champion for each lane today">{five.map((x, i) => <Banner key={x.lane} c={x.c} lane={x.lane} i={i} />)}</div>
    </section>
  );
}

/* ======================= Champions ======================= */
function ChampionsView() {
  const [sp, setSp] = useSearchParams();
  const lane = (LANES.some((l) => l.id === sp.get('lane')) ? sp.get('lane') : '') as Lane | '', cls = sp.get('class') ?? '', sort = sp.get('sort') ?? 'name', q = sp.get('q') ?? '';
  const set = (k: string, v: string) => setSp((p) => { const n = new URLSearchParams(p); if (v && !(k === 'sort' && v === 'name')) n.set(k, v); else n.delete(k); return n; }, { replace: true });
  const shown = champions.filter((c) => (!lane || c.lanes.includes(lane)) && (!cls || c.classes.includes(cls as Champion['classes'][number])) && matches(c.name, q))
    .sort((a, b) => (sort === 'new' ? (b.released ?? '').localeCompare(a.released ?? '') : sort === 'old' ? (a.released ?? '9').localeCompare(b.released ?? '9') : a.name.localeCompare(b.name)));
  return (
    <Screen head={(
      <Head title="Champions" note={`${shown.length} of ${champions.length}`}>
        <div className="stools champ-tools">
          <LaneRow value={lane} onChange={(v) => set('lane', v)} any />
          <div className="tool-set">
            <Search value={q} onChange={(v) => set('q', v)} placeholder="Search" />
            <Select label="Class" value={cls} onChange={(v) => set('class', v)} items={[{ v: '', label: 'All classes' }, ...CLASSES.map((c) => ({ v: c, label: c }))]} />
            <Select label="Sort" value={sort} onChange={(v) => set('sort', v)} items={[{ v: 'name', label: 'By name' }, { v: 'new', label: 'Newest first' }, { v: 'old', label: 'Oldest first' }]} />
          </div>
        </div>
      </Head>
    )}>
      <PagedGrid label="Champions" id={`${lane}:${cls}:${sort}:${q}`} items={shown} min={[62, 88]} row={[76, 110]} gap={8} empty={<p className="empty">No champion matches these filters.</p>}
        render={(c) => (
          <Link key={c.id} to={`/lol/champions/${c.id}`} className="ctile">
            <span className="ctile-i"><Img src={c.icon} alt="" eager /></span><b>{c.name}</b>
          </Link>
        )} />
    </Screen>
  );
}

/* ======================= Champion page ======================= */
type ChampTab = 'overview' | 'abilities' | 'builds' | 'matchups';
const CHAMP_TABS: { v: ChampTab; label: string }[] = [{ v: 'overview', label: 'Overview' }, { v: 'abilities', label: 'Abilities' }, { v: 'builds', label: 'Builds' }, { v: 'matchups', label: 'Matchups' }];

function ChampionView() {
  const { id = '' } = useParams();
  const c = championById.get(id);
  const [sp, setSp] = useSearchParams();
  if (!c) return <NotFoundView what="champion" />;
  const tab = CHAMP_TABS.find((t) => t.v === sp.get('tab'))?.v ?? 'overview';
  const lane = c.lanes.find((l) => l === sp.get('lane')) ?? c.mainLanes[0] ?? c.lanes[0];
  const go = (patch: Record<string, string>) => setSp((p) => { const n = new URLSearchParams(p); for (const [k, v] of Object.entries(patch)) n.set(k, v); return n; }, { replace: true });
  const sorted = champions.map((x) => x).sort((a, b) => a.name.localeCompare(b.name)), at = sorted.indexOf(c);
  const prev = sorted[(at - 1 + sorted.length) % sorted.length], next = sorted[(at + 1) % sorted.length];
  return (
    <LolPage title={c.name} key={c.id}>
      <Screen className="champ-screen" head={(
        <>
          <header className="cbar">
            <span className="cbar-art" aria-hidden="true"><img src={splashUrl(c)} alt="" referrerPolicy="no-referrer" decoding="async" onError={(e) => { e.currentTarget.style.display = 'none'; }} /></span>
            <Face c={c} size={76} className="cbar-face" />
            <div className="cbar-t">
              <h1>{c.name}</h1>
              <p>{cap(c.title)}</p>
              <ul className="chips">{c.classes.map((x) => <li key={x}>{x}</li>)}{c.lanes.map((l) => <li key={l} className={c.mainLanes.includes(l) ? 'main' : ''}><LaneIcon lane={l} size={13} />{LANES.find((x) => x.id === l)!.short}</li>)}</ul>
            </div>
            <nav className="cbar-nav" aria-label="Other champions"><Link to={`/lol/champions/${prev.id}`} title={prev.name} aria-label={`Previous: ${prev.name}`}><Face c={prev} size={36} /></Link><Link to={`/lol/champions/${next.id}`} title={next.name} aria-label={`Next: ${next.name}`}><Face c={next} size={36} /></Link></nav>
          </header>
          <div className="ctabs"><Tabs label="Section" items={CHAMP_TABS} value={tab} onChange={(v) => go({ tab: v })} /></div>
        </>
      )}>
        {tab === 'overview' && <ChampOverview c={c} />}
        {tab === 'abilities' && <ChampAbilities c={c} />}
        {tab === 'builds' && <ChampBuilds c={c} lane={lane} onLane={(l) => go({ lane: l })} />}
        {tab === 'matchups' && <ChampMatchups c={c} lane={lane} onLane={(l) => go({ lane: l })} />}
      </Screen>
    </LolPage>
  );
}

function ChampOverview({ c }: { c: Champion }) {
  const [level, setLevel] = useState(1);
  const k = kitOf(c), s = c.stats, cap18 = (base: number | null, grow: number | null) => (base == null ? 0 : statAt(base, grow, 18)!);
  const pool = c.resource && s.mp != null ? c.resource : null;
  const rows: [string, number, number, number, number?][] = [
    ['Health', statAt(s.hp, s.hpLvl, level)!, cap18(s.hp, s.hpLvl), 3000], ['Health regen', statAt(s.hp5, s.hp5Lvl, level)!, cap18(s.hp5, s.hp5Lvl), 25, 1],
    ...(pool ? [[pool, statAt(s.mp, s.mpLvl, level)!, cap18(s.mp, s.mpLvl), 1500], [`${pool} regen`, statAt(s.mp5, s.mp5Lvl, level) ?? 0, cap18(s.mp5, s.mp5Lvl), 60, 1]] as [string, number, number, number, number?][] : []),
    ['Attack damage', statAt(s.ad, s.adLvl, level)!, cap18(s.ad, s.adLvl), 160], ['Attack speed', attackSpeedAt(c, level), attackSpeedAt(c, 18), 1.3, 2],
    ['Armor', statAt(s.armor, s.armorLvl, level)!, cap18(s.armor, s.armorLvl), 150], ['Magic resist', statAt(s.mr, s.mrLvl, level)!, cap18(s.mr, s.mrLvl), 80],
    ['Attack range', s.range, s.range, 650], ['Move speed', s.ms, s.ms, 360],
  ];
  const facts: [string, string][] = [
    ['Class', c.classes.join(', ')], ['Lanes', c.lanes.map(laneLabel).join(', ')], ['Plays like', ARCHETYPE_LABEL[k.archetype]], ['Subclass', c.roles.join(', ')], ['Attacks', `${c.rangeType}, ${s.range} range${k.range > s.range ? ` (${k.range} later)` : ''}`], ['Resource', c.resource || 'None'],
    ['Main damage', k.damageType === 'mixed' ? 'Physical and magic' : cap(k.damageType)], ['Bonus damage type', c.adaptive], ...(c.abilityReliance != null ? [['Relies on', c.abilityReliance >= 65 ? 'Abilities' : c.abilityReliance <= 35 ? 'Basic attacks' : 'Abilities and attacks']] as [string, string][] : []),
    ['Known for', c.tags.join(', ') || 'A bit of everything'], ...(c.released ? [['Released', new Date(`${c.released}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })]] as [string, string][] : []), ...(c.changed ? [['Last changed', `Patch ${c.changed}`]] as [string, string][] : []),
  ];
  const does: [string, string][] = ([
    ['Crowd control', c.cc.map((x) => CC_LABEL[x]).join(', ')], ['Ways to move', list(k.dashes.map((a) => a.name))], ['Heals from', list(k.heals.map((a) => a.name))], ['Shields from', list(k.shields.map((a) => a.name))],
    ['Helps allies with', list(k.helps.map((a) => a.name))], ['Dodges or blocks with', list(k.evades.map((a) => a.name))], ['Longest basic ability', k.poke ? `${k.poke.name}, ${fmt(k.poke.reach)} units` : ''],
  ] as [string, string][]).filter(([, v]) => v);
  return (
    <PagedFlow label="Overview" id="overview" col={258} gap={16}>
      <Panel title="Stats" aside={`Level ${level}`}>
        <label className="lvl"><span className="sr">Champion level</span><input type="range" min={1} max={18} value={level} onChange={(e) => setLevel(Number(e.target.value))} style={{ '--p': `${((level - 1) / 17) * 100}%` } as CSSProperties} /></label>
        <dl className="stats">{rows.map(([l, v, max, of, d]) => <div key={l}><dt>{l}</dt><dd>{plainStat(v, d ?? 0)}</dd><span className="stat-b" aria-hidden="true"><i className="ghost" style={{ width: `${Math.min(100, (max / of) * 100)}%` }} /><i style={{ width: `${Math.min(100, (v / of) * 100)}%` }} /></span></div>)}</dl>
      </Panel>
      <Panel title="Kit at a glance"><ul className="glance">{c.abilities.map((a) => <li key={a.key}><AbIcon icon={a.icon} name={a.name} k={a.key} size={40} /><div><b>{a.name}</b><p>{a.summary}</p></div></li>)}</ul></Panel>
      <Panel title="Strengths"><div className="rates">{(['damage', 'toughness', 'control', 'mobility', 'utility', 'difficulty'] as const).map((r) => <Rate key={r} label={cap(r)} value={c.ratings[r]} />)}</div></Panel>
      <Panel title="What the kit does"><dl className="facts">{does.map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl></Panel>
      <Panel title="Profile"><dl className="facts">{facts.map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl></Panel>
      {c.allyTips.length > 0 && <Panel title={`Playing ${c.name}`}><ul className="tips">{c.allyTips.map((t) => <li key={t}>{t}</li>)}</ul></Panel>}
      {c.enemyTips.length > 0 && <Panel title={`Playing against ${c.name}`} className="lpan-red"><ul className="tips">{c.enemyTips.map((t) => <li key={t}>{t}</li>)}</ul></Panel>}
    </PagedFlow>
  );
}

/** Splits "10 / 60 / 110 (+ 140% AD) (+ 5% of …)" into the values by rank and what is added to them. */
function amountParts(a: Amount): { ranks: string[] | null; more: string[]; unit: string } {
  const open = a.text.indexOf(' (+');
  const main = (open < 0 ? a.text : a.text.slice(0, open)).trim(), rest = open < 0 ? '' : a.text.slice(open + 1);
  const more: string[] = [];
  let depth = 0, from = 0;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '(' && depth++ === 0) from = i;
    if (rest[i] === ')' && --depth === 0) more.push(rest.slice(from + 1, i).trim());
  }
  const tail = rest.slice(rest.lastIndexOf(')') + 1).trim();
  if (tail && more.length) more[more.length - 1] += ` ${tail}`;
  const m = main.match(/^((?:[\d.]+%?\s*\/\s*){2,5}[\d.]+)(%?)\s*(.*)$/);
  if (!m) return { ranks: null, more: [], unit: '' };
  return { ranks: m[1].split('/').map((x) => `${x.trim()}${m[2]}`), more, unit: m[3] };
}
/** One set of numbers: a cell for each rank when it changes by rank. */
function Numbers({ label, a }: { label: string; a: Amount }) {
  const { ranks, more, unit } = amountParts(a);
  return (
    <div className="num">
      <span className="num-l">{label}{ranks && unit ? <small> {unit}</small> : null}</span>
      {ranks ? <span className="num-r" style={{ '--n': ranks.length } as CSSProperties}>{ranks.map((r, i) => <i key={i}>{r}</i>)}</span> : <span className="num-t">{a.text}</span>}
      {more.length > 0 && <span className="num-m">{more.map((x, i) => <em key={i}>{x}</em>)}</span>}
    </div>
  );
}
const row = (label: string, text: string): Amount => ({ label, text, base: null, ratios: [] });

function FormView({ f, a, first }: { f: AbilityForm; a: Ability; first: boolean }) {
  const facts: [string, string | undefined][] = [['Range', f.range], ['Radius', f.effectRadius], ['Cast time', f.castTime], ['Aimed at', f.targeting], ['Affects', f.affects], ['Damage', f.damageTypes.map(cap).join(', ')], ['Crowd control', f.cc.map((x) => CC_LABEL[x]).join(', ')]];
  const shown = facts.filter((x): x is [string, string] => !!x[1]), many = !!a.forms?.length;
  return (
    <>
      <Panel keep={false} className="ab-text" title={many || first ? f.name : undefined} aside={a.key === 'P' ? 'Passive' : a.key === 'R' ? 'Ultimate' : a.key}>
        {f.summary && <p className="ab-sum">{f.summary.split('\n').join(' ')}</p>}
        {paras(f.description).map((t, i) => <p key={i} className={/^•/.test(t) ? 'bul' : ''}>{t.replace(/^•\s*/, '')}</p>)}
      </Panel>
      {(f.scaling.length > 0 || f.cooldown || f.cost) && (
        <Panel keep={false} className="ab-nums" title={many ? `${f.name}: numbers` : 'Numbers'} aside={a.key === 'P' ? undefined : 'By rank'}>
          {f.cooldown && <Numbers label={f.recharge ? 'Recharge (seconds)' : 'Cooldown (seconds)'} a={row('', f.cooldown)} />}
          {f.cost && <Numbers label="Cost" a={row('', f.cost)} />}
          {f.scaling.map((s, i) => <Numbers key={i} label={s.label} a={s} />)}
        </Panel>
      )}
      {shown.length > 0 && <Panel title={many ? `${f.name}: details` : 'Details'}><dl className="facts">{shown.map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl></Panel>}
    </>
  );
}
function ChampAbilities({ c }: { c: Champion }) {
  const [key, setKey] = useState<AbilityKey>('P');
  const a = abilityOf(c, key), length = formsOf(a).reduce((s, f) => s + f.description.length + f.scaling.length * 130 + 150, 0);
  return (
    <>
      <div className="abrow" role="group" aria-label="Ability">
        {c.abilities.map((x) => <button key={x.key} type="button" className={x.key === key ? 'on' : ''} aria-pressed={x.key === key} onClick={() => setKey(x.key)}><AbIcon icon={x.icon} name={x.name} k={x.key} size={46} /><span><b>{x.name}</b><small>{x.key === 'P' ? 'Passive' : x.key === 'R' ? 'Ultimate' : x.forms?.length ? `${x.forms.length + 1} forms` : `Key ${x.key}`}</small></span></button>)}
      </div>
      <PagedFlow label={a.name} id={`ab:${key}`} col={258} gap={16} maxCols={length < 1500 ? 2 : 3}>{formsOf(a).map((f, i) => <FormView key={i} f={f} a={a} first={i === 0} />)}</PagedFlow>
    </>
  );
}

function ChampBuilds({ c, lane, onLane }: { c: Champion; lane: Lane; onLane: (l: Lane) => void }) {
  const b = buildFor(c, lane);
  return (
    <>
      {c.lanes.length > 1 && <div className="tabhead"><LaneRow value={lane} lanes={c.lanes} onChange={(l) => l && onLane(l)} /></div>}
      <PagedFlow label="Build" id={`build:${lane}`} col={258} gap={16}>
        <BuildPath b={b} lane={lane} title={`Suggested ${lane === 'Support' ? 'support' : lane.toLowerCase()} build`} />
        <RunePagePanel r={b.runes} />
        <Panel title="Summoner spells"><ul className="whys">{b.spells.map((s) => <Why key={s.value.id} p={s} icon={<span className="si"><Img src={s.value.icon} alt="" size={38} eager /></span>} />)}</ul></Panel>
        {b.options.length > 0 && <Panel title="Also worth a slot"><ul className="whys">{b.options.map((s) => <Why key={s.value.id} p={s} icon={<ItemIcon i={s.value} size={38} />} />)}</ul></Panel>}
      </PagedFlow>
    </>
  );
}

function ChampMatchups({ c, lane, onLane }: { c: Champion; lane: Lane; onLane: (l: Lane) => void }) {
  const [side, setSide] = useState<'good' | 'bad' | 'all'>('good');
  const ranked = useMemo(() => opponentsOf(c, lane), [c, lane]);
  const good = ranked.filter((r) => r.score > 0.05), bad = ranked.filter((r) => r.score < -0.05).reverse(), shown = side === 'good' ? good : side === 'bad' ? bad : [...ranked].sort((a, b) => a.c.name.localeCompare(b.c.name));
  return (
    <>
      <div className="tabhead">
        {c.lanes.length > 1 && <LaneRow value={lane} lanes={c.lanes} onChange={(l) => l && onLane(l)} />}
        <Row kind="pills" label="Show" value={side} onChange={setSide} items={[{ v: 'good', label: `Good (${good.length})` }, { v: 'bad', label: `Hard (${bad.length})` }, { v: 'all', label: `All (${ranked.length})` }]} />
        <p className="tabnote">Everyone who plays {lane === 'Support' ? 'support' : lane.toLowerCase()}, compared by kits, stats and ranges.</p>
      </div>
      <PagedGrid label="Opponents" id={`mu:${lane}:${side}`} items={shown} min={[280, 320]} row={[74, 92]} gap={8} empty={<p className="empty">{side === 'good' ? `No clearly good matchups in this lane.` : 'No clearly hard matchups in this lane.'}</p>}
        render={(r) => {
          const v = verdictOf(r.score);
          return <Link key={r.c.id} to={`/lol/1v1?lane=${lane}&you=${c.id}&opp=${r.c.id}`} className={`opp tone-${v.tone}`}><Face c={r.c} size={46} /><span><b>{r.c.name}<em>{v.label}</em></b><small>{r.reason}</small></span></Link>;
        }} />
    </>
  );
}

/* ======================= Items ======================= */
function ItemsView() {
  const [sp, setSp] = useSearchParams();
  const tier = (ITEM_TIERS.find((t) => t.id === sp.get('tier'))?.id ?? 'legendary') as ItemTier, cls = sp.get('for') ?? '', q = sp.get('q') ?? '';
  const open = itemById.get(Number(sp.get('item')));
  const set = (k: string, v: string) => setSp((p) => { const n = new URLSearchParams(p); if (v) n.set(k, v); else n.delete(k); return n; }, { replace: k !== 'item' });
  // A search looks through the whole shop.
  const shown = items.filter((i) => (q ? matches(i.name, q) : i.tier === tier) && (!cls || i.menu.includes(cls))).sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
  return (
    <Screen head={(
      <Head title="Items" note={q ? `${shown.length} in the whole shop` : `${shown.length} shown, cheapest first`}>
        <div className="stools item-tools">
          <Tabs label="Kind" items={ITEM_TIERS.map((t) => ({ v: t.id, label: t.label, n: items.filter((i) => i.tier === t.id).length }))} value={tier} onChange={(v) => setSp((p) => { const n = new URLSearchParams(p); n.set('tier', v); n.delete('q'); return n; }, { replace: true })} />
          <div className="tool-set">
            <Select label="Class" value={cls} onChange={(v) => set('for', v)} items={[{ v: '', label: 'For everyone' }, ...SHOP_CLASSES.map((c) => ({ v: c, label: `${cap(c)} items` }))]} />
            <Search value={q} onChange={(v) => set('q', v)} placeholder="Search" />
          </div>
        </div>
      </Head>
    )}>
      <PagedGrid label="Items" id={`${tier}:${cls}:${q}`} items={shown} min={[140, 214]} row={[56, 66]} gap={8} empty={<p className="empty">No item matches.{cls ? ' Try all classes.' : ''}</p>}
        render={(i) => <button key={i.id} type="button" className="itile" onClick={() => set('item', String(i.id))}><Img src={i.icon} alt="" size={42} eager /><span><b>{i.name}</b><small className="gold">{i.cost ? fmt(i.cost) : 'Free'}</small></span></button>} />
      {open && <ItemSheet key={open.id} i={open} onOpen={(x) => set('item', String(x.id))} onClose={() => set('item', '')} />}
    </Screen>
  );
}

function Tree({ node, onOpen, top }: { node: RecipeNode; onOpen: (i: Item) => void; top?: boolean }) {
  return (
    <li>
      <button type="button" className={`node ${top ? 'node-top' : ''}`} onClick={() => onOpen(node.item)} disabled={top}><Img src={node.item.icon} alt="" size={top ? 44 : 34} eager /><span><b>{node.item.name}</b><small className="gold">{fmt(node.item.cost)}{node.from.length > 0 && <i> ({fmt(node.item.recipeCost)} to combine)</i>}</small></span></button>
      {node.from.length > 0 && <ul>{node.from.map((n, i) => <Tree key={i} node={n} onOpen={onOpen} />)}</ul>}
    </li>
  );
}
function ItemSheet({ i, onOpen, onClose }: { i: Item; onOpen: (i: Item) => void; onClose: () => void }) {
  const into = itemsOf(i.into), quest = i.upgradeOf != null ? itemById.get(i.upgradeOf) : undefined, ups = items.filter((x) => x.upgradeOf === i.id), who = i.champion ? championById.get(i.champion) : undefined;
  const chips = (xs: Item[]) => <div className="ichips">{xs.map((x) => <button key={x.id} type="button" onClick={() => onOpen(x)}><Img src={x.icon} alt="" size={30} eager /><span>{x.name}</span></button>)}</div>;
  return (
    <Sheet title={i.name} icon={<Img src={i.icon} alt="" size={46} eager />} onClose={onClose}>
      <PagedFlow label={i.name} id={`item:${i.id}`} col={290} gap={16} maxCols={3} className="sheet-flow">
        <Panel title="Stats" aside={i.menu.filter((m) => (SHOP_CLASSES as readonly string[]).includes(m)).map(cap).join(', ')}>
          <ItemStats i={i} />
          <dl className="facts"><div><dt>Price</dt><dd className="gold">{i.cost ? fmt(i.cost) : 'Free'}</dd></div>{i.from.length > 0 && <div><dt>To combine</dt><dd className="gold">{fmt(i.recipeCost)}</dd></div>}<div><dt>Sells for</dt><dd className="gold">{fmt(i.sell)}</dd></div>{who && <div><dt>Only for</dt><dd><Link to={`/lol/champions/${who.id}`}>{who.name}</Link></dd></div>}{i.group?.length ? <div><dt>One of a kind</dt><dd>{i.group.join(', ')}</dd></div> : null}</dl>
          {i.limit && <p className="fine">{cap(i.limit)}</p>}
        </Panel>
        {i.effects.map((e, k) => <Panel key={k} keep={e.text.length < 500} title={e.name || e.kind} aside={[e.name ? e.kind : '', e.cooldown && `${e.cooldown} seconds`, e.range && `${e.range} range`, e.charges && `${e.charges} charges`].filter(Boolean).join(', ')}>{paras(e.text).map((t, n) => <p key={n} className={/^•/.test(t) ? 'bul' : ''}>{t.replace(/^•\s*/, '')}</p>)}</Panel>)}
        {i.evolvesInto && <Panel title={`Becomes ${i.evolvesInto.name}`}><p className="evo"><Img src={i.evolvesInto.icon} alt="" size={38} eager /><span>{i.evolvesInto.stats.map((s) => `${plainStat(s.value, 1)}${s.percent ? '%' : ''} ${s.label}`).join(', ')}</span></p>{i.evolvesInto.effects.map((e, k) => <p key={k}><b>{e.name || e.kind}</b> {e.text.split('\n').join(' ')}</p>)}</Panel>}
        {i.from.length > 0 && <Panel title="Built from"><ul className="tree"><Tree node={recipeTree(i)} onOpen={onOpen} top /></ul></Panel>}
        {quest && <Panel title="How to get it"><p>{i.requirement ?? `A free upgrade of ${quest.name}.`}</p>{chips([quest])}</Panel>}
        {!quest && i.requirement && <Panel title="Needs"><p>{i.requirement}</p></Panel>}
        {ups.length > 0 && <Panel title="Free upgrades">{chips(ups)}</Panel>}
        {into.length > 0 && <Panel title="Builds into" keep={into.length < 9}>{chips(into)}</Panel>}
      </PagedFlow>
    </Sheet>
  );
}

/* ======================= Runes and spells ======================= */
function RunesView() {
  const [sp, setSp] = useSearchParams();
  const tabs = [...runePaths.map((p) => ({ v: p.id, label: p.name, icon: <Img src={p.icon} alt="" size={20} eager /> })), { v: 'shards', label: 'Shards' }, { v: 'spells', label: 'Spells' }];
  const tab = tabs.find((t) => t.v === sp.get('tab'))?.v ?? tabs[0].v, path = runePaths.find((p) => p.id === tab);
  const [rune, setRune] = useState<Rune>(), [spell, setSpell] = useState<Spell>();
  return (
    <Screen head={<Head title="Runes & Spells" note={path ? path.about : tab === 'shards' ? 'One from each row, on top of the two trees' : 'Two for every champion'}><div className="stools rune-tools"><Tabs label="Tree" items={tabs} value={tab} onChange={(v) => setSp({ tab: v }, { replace: true })} /></div></Head>}>
      {path && (
        <PagedGrid label={path.name} id={path.id} items={path.slots.flatMap((s) => s.runes.map((r) => ({ r, s })))} min={[300, 320]} row={[82, 104]} gap={8}
          render={({ r, s }) => <button key={r.id} type="button" className={`rcard ${s.keystone ? 'rcard-k' : ''}`} onClick={() => setRune(r)}><span className={`ri ${s.keystone ? 'ri-k' : ''}`}><Img src={r.icon} alt="" size={s.keystone ? 48 : 38} eager /></span><span><b>{r.name}<em>{s.keystone ? 'Keystone' : `Row ${s.row}`}</em></b><small>{r.summary}</small></span></button>} />
      )}
      {tab === 'shards' && (
        <PagedFlow label="Shards" id="shards" col={300} gap={16}>
          {shardRows.map((r) => <Panel key={r.row} title={r.name} aside="Pick one"><ul className="whys">{r.options.map((o) => <li key={o.id} className="why"><span className="ri"><Img src={o.icon} alt="" size={34} eager /></span><div><b>{o.name}</b><p>{o.text}</p></div></li>)}</ul></Panel>)}
          <Panel title="How a page works"><ul className="tips"><li>Pick one main tree: a keystone and one rune from each of its three rows.</li><li>Pick a second tree and take two runes from two different rows.</li><li>Add three shards, one from each row here.</li></ul></Panel>
        </PagedFlow>
      )}
      {tab === 'spells' && (
        <PagedGrid label="Summoner spells" id="spells" items={spells} min={[300, 320]} row={[82, 120]} gap={8}
          render={(s) => <button key={s.id} type="button" className="rcard" onClick={() => setSpell(s)}><span className="si"><Img src={s.icon} alt="" size={46} eager /></span><span><b>{s.name}<em>{s.cooldown} s</em></b><small>{s.summary}</small></span></button>} />
      )}
      {rune && (
        <Sheet title={rune.name} icon={<span className="ri"><Img src={rune.icon} alt="" size={46} eager /></span>} onClose={() => setRune(undefined)}>
          <PagedFlow label={rune.name} id={`rune:${rune.id}`} col={300} gap={16} maxCols={2} className="sheet-flow">
            <Panel title="In short" aside={rune.cooldown ? `${rune.cooldown} seconds` : undefined}><p>{rune.summary}</p></Panel>
            <Panel title="What it does" keep={false}>{paras(rune.description).map((t, i) => <p key={i} className={/^•/.test(t) ? 'bul' : ''}>{t.replace(/^•\s*/, '')}</p>)}</Panel>
            {rune.details && <Panel title="Exact rules" keep={false}>{paras(rune.details).map((t, i) => <p key={i} className={/^•/.test(t) ? 'bul' : ''}>{t.replace(/^•\s*/, '')}</p>)}</Panel>}
          </PagedFlow>
        </Sheet>
      )}
      {spell && (
        <Sheet title={spell.name} icon={<span className="si"><Img src={spell.icon} alt="" size={46} eager /></span>} onClose={() => setSpell(undefined)}>
          <PagedFlow label={spell.name} id={`spell:${spell.id}`} col={300} gap={16} maxCols={2} className="sheet-flow">
            <Panel title="Details"><dl className="facts"><div><dt>Cooldown</dt><dd>{spell.cooldown} seconds</dd></div>{spell.recharge && <div><dt>New charge every</dt><dd>{spell.recharge} seconds</dd></div>}{spell.charges && <div><dt>Charges</dt><dd>{spell.charges}</dd></div>}{spell.range && <div><dt>Range</dt><dd>{spell.range}</dd></div>}<div><dt>Account level</dt><dd>{spell.level}</dd></div></dl></Panel>
            <Panel title="What it does" keep={false}>{paras(spell.effect).map((t, i) => <p key={i} className={/^•/.test(t) ? 'bul' : ''}>{t.replace(/^•\s*/, '')}</p>)}</Panel>
          </PagedFlow>
        </Sheet>
      )}
    </Screen>
  );
}

/* ======================= Not found ======================= */
function NotFoundView({ what = 'page' }: { what?: string }) {
  const nav = useNavigate();
  return (
    <LolPage title="Not found">
      <section className="hero-only lhero lhero-404"><HextechRing /><div className="lhero-copy"><h1>No such {what}</h1><p className="lhero-sub">The link may be old, or the name has changed.</p><div className="lhero-go"><Link to="/lol/champions" className="lbtn lbtn-main">All champions</Link><button type="button" className="lbtn" onClick={() => nav(-1)}>Go back</button></div></div></section>
    </LolPage>
  );
}

export function Hub() { return <LolPage><HubView /></LolPage>; }
export function Champions() { return <LolPage title="Champions"><ChampionsView /></LolPage>; }
export function ChampionPage() { return <ChampionView />; }
export function Items() { return <LolPage title="Items"><ItemsView /></LolPage>; }
export function Runes() { return <LolPage title="Runes & Spells"><RunesView /></LolPage>; }
export function Matchup() { return <LolPage title="Matchups"><MatchupView /></LolPage>; }
export function NotFound() { return <NotFoundView />; }

// Sanity: the build engine relies on these names; a data update that renames one should fail loudly in development.
if (import.meta.env.DEV) for (const n of ['World Atlas', 'Health Potion', "Berserker's Greaves", 'Plated Steelcaps', "Mercury's Treads"]) if (!itemByName.has(n)) console.error(`LoL data: no item called ${n}`);
