/* Forge Master pages: overview, items, pets, mounts and skills. Styled after the game's own menus (src/themes/forgemaster.css). */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Choice, PagedFlow, PagedGrid } from '../../components/paged';
import {
  ages, ASCENSION_NAMES, data, gearSubs, items, itemStats, MAX_MOUNT_LEVEL, MAX_PET_LEVEL, MAX_SKILL_LEVEL, mounts, mountStats,
  petStats, petSubs, pets, rarities, rarityIndex, RARITY_NAMES, rules, skillAt, skills, SLOT_NAMES, slots,
  type Item, type Mount, type Pet, type Rarity, type Skill, type Slot,
} from './data';
import {
  ageColor, AgePill, FmPage, AscStars, CountUp, fmt, GameIcon, Help, Out, Page, Popup, RarityPill, RarityPills, rarityColor, Scene,
  SCENES, Seg, Stepper, Sword, Heart, Tile, useSparks, Vals, Win,
} from './ui';

const CAND_KEY = 'fm:candidate';
/** Put a piece in Build Compare's "new piece" slot and go there. */
function useTryIt() {
  const nav = useNavigate();
  return (cand: unknown) => {
    try { localStorage.setItem(CAND_KEY, JSON.stringify(cand)); } catch { /* private mode */ }
    nav('/forgemaster/compare');
  };
}
const byRarityDesc = <T extends { rarity: Rarity; name: string }>(xs: T[]) => [...xs].sort((a, b) => rarityIndex(b.rarity) - rarityIndex(a.rarity) || a.name.localeCompare(b.name));
const TYPE_NAMES = { balanced: 'Balanced', damage: 'Damage', health: 'Health' } as const;
const KIND_NAMES = { damage: 'Damage', buff: 'Buff', summon: 'Summon' } as const;

/* =====================================================================================
   Overview
   ===================================================================================== */

function HubView() {
  const [age, setAge] = useState(Math.max(0, ages.findIndex((a) => a.id === 'medieval')));
  const [open, setOpen] = useState<'numbers' | 'top' | null>(null);
  const a = ages[age];
  const sparks = useSparks();
  const top = data.meta.topPlayers;
  return (
    <>
      <section className="hero hero-only" style={{ '--accent': SCENES[a.id]?.accent } as CSSProperties}>
        <Scene age={a.id} />
        <canvas ref={sparks.ref} className="sparks" aria-hidden="true" />
        <div className="hero-in">
          <div className="hero-copy">
            <p className="eyebrow">Version {data.version} · updated {new Date(data.scraped).toLocaleDateString()}</p>
            <h1 className="title"><Out>Forge</Out><Out className="t2">Master</Out></h1>
            <p className="lead">
              Every item, pet, mount and skill with its stats at any level, the rules behind the fights, and Build Compare:
              add a piece you just forged and see who wins a simulated Arena fight.
            </p>
            <div className="counts">
              {([
                [items.length, 'Items', 'items', 'katana'],
                [pets.length, 'Pets', 'pets', 'cat'],
                [mounts.length, 'Mounts', 'mounts', 'brown-horse'],
                [skills.length, 'Skills', 'skills', 'meteorite'],
              ] as const).map(([n, label, kind, id], i) => (
                <Link key={label} to={`/forgemaster/${kind}`} className="count" style={{ '--i': i } as CSSProperties}>
                  <GameIcon kind={kind} id={id} size={34} /><b><CountUp to={n} /></b><small>{label}</small>
                </Link>
              ))}
            </div>
            <div className="actions">
              <Link className="btn b-green big" to="/forgemaster/compare"><GameIcon kind="ui" id="power" size={26} /><span>Build Compare</span></Link>
              <Link className="btn b-blue big" to="/forgemaster/build"><GameIcon kind="ui" id="forge" size={26} /><span>My Build</span></Link>
            </div>
            <div className="sides">
              <button type="button" className="side-btn" onClick={() => setOpen('numbers')}><GameIcon kind="ui" id="up" size={26} /><span>How the numbers work</span></button>
              {top > 0 && <button type="button" className="side-btn" onClick={() => setOpen('top')}><GameIcon kind="ui" id="arena-7" size={26} /><span>What top players use</span></button>}
            </div>
          </div>
          <Forge age={age} burst={sparks.burst} canvas={sparks.ref} />
        </div>
        <AgeRoad value={age} onChange={setAge} />
      </section>
      {open === 'numbers' && <NumbersPop onClose={() => setOpen(null)} />}
      {open === 'top' && <TopPop onClose={() => setOpen(null)} />}
    </>
  );
}

/** The rules every page's numbers come from. */
function NumbersPop({ onClose }: { onClose: () => void }) {
  const weapons = items.filter((i) => i.slot === 'weapon');
  const last = ages[ages.length - 1];
  const melee = weapons.find((w) => w.kind === 'melee'), ranged = weapons.find((w) => w.kind === 'ranged');
  const facts = [
    ['ui', 'forge', '×4', 'Item stats per new age. One age up beats 98 item levels: each level is only ×1.01.'],
    ['items', melee?.id ?? 'katana', `×${rules.meleeMultiplier}`, `Damage of a melee weapon. Ranged weapons hit from about ${ranged?.range} away instead of ${melee?.range}.`],
    ['ui', 'clock', `${rules.attackInterval} s`, 'Between hits with no Attack Speed. Speed works in 0.1 s steps: +66.67% gets you to 1 s.'],
    ['ui', 'up', `+${rules.baseCritDamage * 100}%`, 'Critical Damage everyone starts with. It only matters with Critical Chance.'],
    ['ui', 'power', `${rules.powerDamage}·D + ${rules.powerHealth}·H`, 'Power: Damage counts 8× Health. Substats are not in Power but do change fights.'],
    ['ui', 'arena-5', `×${1 + 3 * rules.hpPerPet + 3 * rules.hpPerSkill + rules.hpForMount}`, `Arena Health with 3 pets, 3 skills and a mount. ${rules.arenaSeconds} s timer, then the higher Health % wins.`],
    ['ages', last.id, fmt(last.damage), `Damage of a level 1 ${last.name} item, the newest age (${fmt(last.health)} Health for armour pieces).`],
    ['ui', 'ascension', `×${fmt(rules.ascension[3])}`, `Stats at Ascension 3 (×${rules.ascension[1]} per step) for gear, pets, mounts and skills.`],
  ] as const;
  return (
    <Popup title="How the numbers work" tone="red" wide h={600} onClose={onClose}>
      <PagedGrid label="How the numbers work" id="numbers" items={[...facts]} min={[250, 180]} row={[88, 180]} gap={10} maxCols={4}
        render={([kind, id, big, text]) => (
          <div key={text} className="fact">
            <GameIcon kind={kind} id={id} size={52} />
            <b><Out>{big}</Out></b>
            <p>{text}</p>
          </div>
        )} />
    </Popup>
  );
}

function TopPop({ onClose }: { onClose: () => void }) {
  const top = data.meta.topPlayers, share = data.meta.meleeShare;
  return (
    <Popup title="What the top players use" wide h={600} onClose={onClose}>
      <p className="pop-note">Equipped by the #1 player of each of {top} servers.</p>
      <PagedFlow label="What the top players use" id="top" col={250}>
        <TopList title="Pets" list={pets} kind="pets" top={top} />
        <TopList title="Mounts" list={mounts} kind="mounts" top={top} />
        {share && (
          <section className="block keep center">
            <h4>Weapons</h4>
            <div className="donut" style={{ '--p': share.melee / share.of } as CSSProperties}>
              <span><Sword size={26} /><b>{share.melee}</b><small>of {share.of}</small></span>
            </div>
            <p className="small">fight with a melee weapon: it hits ×{rules.meleeMultiplier} harder but has to walk up first.</p>
          </section>
        )}
      </PagedFlow>
    </Popup>
  );
}

function TopList<T extends { id: string; name: string; rarity: Rarity; topUse: number }>({ title, list, kind, top }: { title: string; list: T[]; kind: 'pets' | 'mounts'; top: number }) {
  const rows = [...list].filter((x) => x.topUse > 0).sort((a, b) => b.topUse - a.topUse);
  return (
    <section className="block">
      <h4>{title}</h4>
      <ul className="bars">
        {rows.map((x, i) => (
          <li key={x.id} style={{ '--w': x.topUse / top, '--rc': rarityColor(x.rarity), '--i': i } as CSSProperties}>
            <span className="bar-ic"><GameIcon kind={kind} id={x.id} size={34} /></span>
            <span className="bar-t"><b>{x.name}</b><RarityPill r={x.rarity} /></span>
            <span className="bar-track"><i /></span>
            <span className="bar-n">{x.topUse}<small>/{top}</small></span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The forge: an anvil, a hammer and the item you get. Press Forge for a random item of the chosen age. */
function Forge({ age, burst, canvas }: { age: number; burst: (x: number, y: number, c: string[], n?: number) => void; canvas: React.RefObject<HTMLCanvasElement | null> }) {
  const list = useMemo(() => items.filter((i) => i.age === age), [age]);
  const first = list.find((i) => i.slot === 'weapon') ?? list[0];
  const [it, setIt] = useState<Item | undefined>(first);
  const [n, setN] = useState(0);
  const [swing, setSwing] = useState(false);
  const anvil = useRef<HTMLDivElement>(null);
  useEffect(() => { setIt(first); }, [first]);
  const press = () => {
    if (swing || !list.length) return;
    setSwing(true);
    setTimeout(() => {
      const pool = list.filter((x) => x.id !== it?.id);
      setIt(pool[Math.floor(Math.random() * pool.length)] ?? list[0]);
      setN((k) => k + 1);
      const c = canvas.current?.getBoundingClientRect(), r = anvil.current?.getBoundingClientRect();
      if (c && r) burst(r.left - c.left + r.width / 2, r.top - c.top + r.height * 0.3, ['#ffcd34', '#ff8a2a', '#fff3b0', ageColor(age)], 54);
    }, 230);
    setTimeout(() => setSwing(false), 520);
  };
  if (!it) return null;
  const s = itemStats(it, 1);
  return (
    <div className="forge" style={{ '--tc': ageColor(age) } as CSSProperties}>
      <div className="forge-art">
        <div className="reward" key={`${it.id}-${n}`}>
          <i className="rays" aria-hidden="true" />
          <Tile kind="items" id={it.id} name={it.name} color={ageColor(age)} size={128} level={1} label="" />
        </div>
        <div className="anvil" ref={anvil} aria-hidden="true">
          <svg viewBox="0 0 200 120" className={`hammer ${swing ? 'swing' : ''}`}>
            <g className="hm">
              <rect x="96" y="6" width="12" height="78" rx="5" fill="#a8683a" stroke="#1e1c28" strokeWidth="5" />
              <rect x="66" y="0" width="72" height="34" rx="7" fill="#b9c2d0" stroke="#1e1c28" strokeWidth="5" />
              <rect x="72" y="5" width="60" height="9" rx="4" fill="#e3e8f0" />
            </g>
          </svg>
          <svg viewBox="0 0 220 110" className="anvil-svg">
            <path d="M28 18h150c10 0 26 4 34 12-12 2-30 4-40 14l-8 8H64c-14 0-26-8-36-20z" fill="#8a94a6" stroke="#1e1c28" strokeWidth="6" strokeLinejoin="round" />
            <path d="M36 22h140" stroke="#c3cad6" strokeWidth="6" strokeLinecap="round" />
            <path d="M80 52h70l8 26H72z" fill="#6c7487" stroke="#1e1c28" strokeWidth="6" strokeLinejoin="round" />
            <path d="M52 78h126c6 0 10 4 10 10v8H42v-8c0-6 4-10 10-10z" fill="#5b6275" stroke="#1e1c28" strokeWidth="6" strokeLinejoin="round" />
          </svg>
        </div>
      </div>
      <div className="forge-side">
        <div className="forged">
          <b><Out>{it.name}</Out></b>
          <span className="forged-tags"><AgePill age={age} /><span className="pill">{SLOT_NAMES[it.slot]}</span>{it.kind && <span className="pill">{it.kind === 'melee' ? 'Melee' : 'Ranged'}</span>}</span>
          <Vals damage={s.damage} health={s.health} big />
        </div>
        <button type="button" className="btn b-yellow big forge-btn" onClick={press} disabled={swing}>
          <GameIcon kind="ui" id="hammer" size={30} /><span>Forge</span>
        </button>
        <p className="forge-note">A random item of the {ages[age].name} age, at level 1.</p>
      </div>
    </div>
  );
}

/** The ages along the road, like the game's age path. */
function AgeRoad({ value, onChange }: { value: number; onChange: (i: number) => void }) {
  return (
    <div className="road" role="group" aria-label="Ages">
      {ages.map((g, i) => (
        <button key={g.id} type="button" className={`age ${i === value ? 'on' : ''} ${i < value ? 'past' : ''}`} aria-pressed={i === value} aria-label={g.name} title={g.name}
          onClick={() => onChange(i)} style={{ '--ac': SCENES[g.id]?.accent } as CSSProperties}>
          <span className="age-disc"><GameIcon kind="ages" id={g.id} size={40} /></span>
          <small>{g.name}</small>
        </button>
      ))}
    </div>
  );
}

/* =====================================================================================
   Items
   ===================================================================================== */

function ItemsView() {
  const [params, setParams] = useSearchParams();
  const slot = (params.get('slot') ?? '') as Slot | '';
  const ageP = params.get('age') ?? '';
  const open = params.get('item');
  const [q, setQ] = useState('');
  const [level, setLevel] = useState(1);
  const [asc, setAsc] = useState(0);
  const [view, setView] = useState<'grid' | 'table'>('grid');
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v); else next.delete(k);
    setParams(next, { replace: k !== 'item' });
  };
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items
      .filter((i) => (!slot || i.slot === slot) && (ageP === '' || i.age === +ageP) && (!s || i.name.toLowerCase().includes(s)))
      .sort((a, b) => b.age - a.age || slots.indexOf(a.slot) - slots.indexOf(b.slot) || a.name.localeCompare(b.name));
  }, [slot, ageP, q]);
  const sel = open ? items.find((i) => i.id === open) : null;
  const sceneAge = ageP !== '' ? ages[+ageP]?.id : 'medieval';
  const slotItems = [{ v: '' as Slot | '', label: 'All slots' }, ...slots.map((s) => ({ v: s as Slot | '', label: SLOT_NAMES[s] }))];
  const ageItems = [{ v: '', label: 'All ages' }, ...ages.map((a, i) => ({ v: String(i), label: a.name }))];
  const chosen = ageP !== '' ? ages[+ageP] : undefined;
  const key = `${view}:${slot}:${ageP}:${q}`;
  const none = <p className="empty">No items match.</p>;
  return (
    <>
      <Page scene={sceneAge} title="Item Library" className="lib" note={`All ${items.length} items you can forge, in ${ages.length} ages. Each age is ×4 the one before.`} head={(
        <div className="tools">
          <label className="search"><SearchIcon /><input placeholder="Search items…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search items" /></label>
          <Choice label="Slot" value={slot} onChange={(v) => set('slot', v)} items={slotItems}>
            <Seg label="Slot" className="slot-seg" value={slot} onChange={(v) => set('slot', v)}
              items={slotItems.map((s) => ({ id: s.v, label: s.v ? s.label : 'All', title: s.label, icon: s.v ? <GameIcon kind="slots" id={s.v} size={22} /> : undefined }))} />
          </Choice>
          <Choice label="Age" value={ageP} onChange={(v) => set('age', v)} items={ageItems}>
            <div className="age-discs" role="group" aria-label="Age">
              <button type="button" className={`ad-all ${ageP === '' ? 'on' : ''}`} aria-pressed={ageP === ''} onClick={() => set('age', '')}>All ages</button>
              {ages.map((a, i) => (
                <button type="button" key={a.id} className={ageP === String(i) ? 'on' : ''} aria-pressed={ageP === String(i)} aria-label={a.name} title={a.name}
                  onClick={() => set('age', ageP === String(i) ? '' : String(i))} style={{ '--ac': SCENES[a.id]?.accent } as CSSProperties}>
                  <GameIcon kind="ages" id={a.id} size={24} />
                </button>
              ))}
            </div>
          </Choice>
          <Stepper value={level} max={rules.itemMaxLevelResearch} onChange={setLevel} label="Item level" />
          <AscStars value={asc} onChange={setAsc} />
          <Seg label="View" className="view-seg" value={view} onChange={setView} items={[
            { id: 'grid', label: 'Grid', title: 'Grid', icon: <ViewIcon table={false} /> }, { id: 'table', label: 'Table', title: 'Table', icon: <ViewIcon table /> }]} />
          <Help title="Item Library">
            <p>All {items.length} items you can forge, in {ages.length} ages. Each age is ×4 the one before; each level adds ×1.01 (max level {rules.itemMaxLevel}, {rules.itemMaxLevelResearch} with research).</p>
            <p>Melee weapon Damage includes the ×{rules.meleeMultiplier} melee multiplier. Windup is the time from swing to hit; flight is how long a projectile takes at full range.</p>
            <h4>Each age at level 1</h4>
            <ul className="agelist">
              {ages.map((a, i) => { const n = data.gearSubCount[i] ?? 0; return <li key={a.id}><AgePill age={i} /><Vals damage={a.damage} health={a.health} /><small>{n || 'no'} substat{n === 1 ? '' : 's'}</small></li>; })}
            </ul>
          </Help>
        </div>
      )}>
        <Win fill className="inv">
          {chosen && <p className="tabnote"><AgePill age={+ageP} /><span>Level 1:</span><Vals damage={chosen.damage} health={chosen.health} /><span>{data.gearSubCount[+ageP] || 'no'} substat{data.gearSubCount[+ageP] === 1 ? '' : 's'}</span><span className="tb-count">{list.length} items</span></p>}
          {view === 'grid'
            ? <PagedGrid label="Items" id={key} items={list} min={[74, 108]} row={[86, 112]} gap={8} className="inv-grid" empty={none}
                render={(it) => {
                  const s = itemStats(it, level, asc);
                  return (
                    <Tile key={it.id} kind="items" id={it.id} name={it.name} color={ageColor(it.age)} size={58} onClick={() => set('item', it.id)}
                      sub={s.damage ? <span className="v-d"><Sword size={13} />{fmt(s.damage)}</span> : <span className="v-h"><Heart size={13} />{fmt(s.health)}</span>} />
                  );
                }} />
            : <PagedGrid label="Items" id={key} items={list} min={[270, 560]} row={[46, 44]} gap={6} empty={none}
                render={(it) => <ItemRow key={it.id} it={it} level={level} asc={asc} onOpen={() => set('item', it.id)} />} />}
        </Win>
      </Page>
      {sel && <ItemPop it={sel} level={level} asc={asc} onClose={() => set('item', '')} onPick={(id) => set('item', id)} />}
    </>
  );
}

const attack = (it: Item) => `${it.kind === 'ranged' ? 'Ranged' : 'Melee'} · windup ${it.windup?.toFixed(2)} s${it.flight ? ` · flight ${it.flight.toFixed(2)} s` : ''}`;

/** One line of the table: what it is, its stats, substats and, for a weapon, how it attacks. */
function ItemRow({ it, level, asc, onOpen }: { it: Item; level: number; asc: number; onOpen: () => void }) {
  const s = itemStats(it, level, asc), n = gearSubs(it);
  return (
    <button type="button" className="irow" onClick={onOpen}>
      <span className="mini-tile" style={{ '--tc': ageColor(it.age) } as CSSProperties}><GameIcon kind="items" id={it.id} size={30} /></span>
      <span className="irow-t"><b>{it.name}</b><small>{SLOT_NAMES[it.slot]}<i className="irow-age"> · {ages[it.age].name}</i>{it.slot === 'weapon' && <i> · {attack(it)}</i>}</small></span>
      <AgePill age={it.age} />
      <Vals damage={s.damage} health={s.health} />
      <span className="irow-n">{n ? `${n} substat${n === 1 ? '' : 's'}` : 'No substats'}</span>
    </button>
  );
}

const ViewIcon = ({ table }: { table: boolean }) => (
  <svg viewBox="0 0 20 20" width="18" height="18" fill="currentColor" aria-hidden="true">
    {table ? <><rect x="2" y="3" width="16" height="4" rx="1.5" /><rect x="2" y="8.5" width="16" height="4" rx="1.5" /><rect x="2" y="14" width="16" height="4" rx="1.5" /></>
      : <><rect x="2" y="2" width="7" height="7" rx="2" /><rect x="11" y="2" width="7" height="7" rx="2" /><rect x="2" y="11" width="7" height="7" rx="2" /><rect x="11" y="11" width="7" height="7" rx="2" /></>}
  </svg>
);

function ItemPop({ it, level, asc, onClose, onPick }: { it: Item; level: number; asc: number; onClose: () => void; onPick: (id: string) => void }) {
  const tryIt = useTryIt();
  const s = itemStats(it, level, asc);
  const next = items.filter((x) => x.slot === it.slot && x.age === it.age + 1);
  const row = (lv: number) => { const v = itemStats(it, lv, asc); return <Vals damage={v.damage} health={v.health} />; };
  return (
    <Popup title={it.name} onClose={onClose} tone="blue" h={next.length > 5 ? 650 : 570}
      foot={<button type="button" className="btn b-green" onClick={() => tryIt({ kind: 'gear', piece: { item: it.id, level, subs: [] } })}><GameIcon kind="ui" id="power" size={22} /><span>Try it in Build Compare</span></button>}>
      <PagedFlow label={it.name} id={`item:${it.id}`} col={300}>
        <div className="pop-hero keep" style={{ '--tc': ageColor(it.age) } as CSSProperties}>
          <i className="rays" aria-hidden="true" />
          <Tile kind="items" id={it.id} name={it.name} color={ageColor(it.age)} size={104} level={level} stars={asc} label="" />
          <div>
            <div className="pills"><AgePill age={it.age} /><span className="pill">{SLOT_NAMES[it.slot]}</span>{it.kind && <span className="pill">{it.kind === 'melee' ? 'Melee' : 'Ranged'}</span>}</div>
            <Vals damage={s.damage} health={s.health} big />
            <p className="small muted">Level {level}{asc ? `, ${ASCENSION_NAMES[asc]}` : ''}</p>
          </div>
        </div>
        <dl className="kv keep">
          <dt>Level 1</dt><dd>{row(1)}</dd>
          <dt>Level {rules.itemMaxLevel}</dt><dd>{row(rules.itemMaxLevel)}</dd>
          <dt>Level {rules.itemMaxLevelResearch}</dt><dd>{row(rules.itemMaxLevelResearch)} <span className="muted small">with research</span></dd>
          <dt>Substats</dt><dd>{gearSubs(it) || 'None'}</dd>
          {it.slot === 'weapon' && <><dt>Attack</dt><dd>{it.kind === 'ranged' ? 'Ranged' : 'Melee'} · range {it.range} · windup {it.windup?.toFixed(2)} s{it.flight ? ` · flight ${it.flight.toFixed(2)} s` : ''}</dd></>}
        </dl>
        {next.length > 0 && (
          <section className="keep">
            <h4 className="pop-h4">Same slot, next age (×4)</h4>
            <div className="tiles">
              {next.map((x) => <Tile key={x.id} kind="items" id={x.id} name={x.name} color={ageColor(x.age)} size={56} onClick={() => onPick(x.id)} />)}
            </div>
          </section>
        )}
      </PagedFlow>
    </Popup>
  );
}

const SearchIcon = () => <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="3" /><path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" /></svg>;

/* =====================================================================================
   Pets
   ===================================================================================== */

function PetsView() {
  const [level, setLevel] = useState(1);
  const [asc, setAsc] = useState(0);
  const [rar, setRar] = useState<Rarity | ''>('');
  const [type, setType] = useState<Pet['type'] | ''>('');
  const [open, setOpen] = useState<Pet | null>(null);
  const list = byRarityDesc(pets).filter((p) => (!rar || p.rarity === rar) && (!type || p.type === type));
  const types = [{ v: '' as Pet['type'] | '', label: 'All types' }, { v: 'balanced' as const, label: 'Balanced' }, { v: 'damage' as const, label: 'Damage' }, { v: 'health' as const, label: 'Health' }];
  return (
    <>
      <Page scene="early-modern" title="Pets" className="lib" note="Pets don't attack: their Damage and Health are added to yours. You can equip 3." head={(
        <div className="tools">
          <Choice label="Rarity" value={rar} onChange={setRar} items={rarityChoices(pets)}><RarityPills value={rar} onChange={setRar} options={rarities.filter((r) => pets.some((x) => x.rarity === r))} /></Choice>
          <Choice label="Type" value={type} onChange={setType} items={types}>
            <Seg label="Type" value={type} onChange={setType} items={types.map((t) => ({ id: t.v, label: t.label, icon: t.v ? <TypeIcon type={t.v} size={16} /> : undefined }))} />
          </Choice>
          <Stepper value={level} max={MAX_PET_LEVEL} onChange={setLevel} label="Pet level" />
          <AscStars value={asc} onChange={setAsc} />
          <Help title="Pets">
            <p>Pets don't attack: their Damage and Health are added to yours, and you can equip 3.</p>
            <p>Rarity beats level. Damage pets get ×1.5 Damage and ×0.5 Health, Health pets the reverse.</p>
            <p>Each pet level adds ×1.01. The crown counts the #1 players of each server who have the pet equipped.</p>
            <SubsByRarity list={pets} />
          </Help>
        </div>
      )}>
        <PagedGrid label="Pets" id={`${rar}:${type}`} items={list} min={[150, 156]} row={[64, 156]} gap={10} empty={<p className="empty">No pets match.</p>}
          render={(p) => (
            <CompanionCard key={p.id} kind="pets" id={p.id} name={p.name} r={p.rarity} topUse={p.topUse} stats={petStats(p, level, asc)} onClick={() => setOpen(p)}
              tag={<span className={`type t-${p.type}`}><TypeIcon type={p.type} size={14} /><span>{TYPE_NAMES[p.type]}</span></span>} />
          )} />
      </Page>
      {open && (
        <CompanionPop name={open.name} r={open.rarity} kind="pets" id={open.id} onClose={() => setOpen(null)} max={MAX_PET_LEVEL} level={level} asc={asc}
          stats={(lv) => petStats(open, lv, asc)} subs={petSubs(open.rarity)} topUse={open.topUse}
          extra={<span className={`type t-${open.type}`}><TypeIcon type={open.type} size={14} />{TYPE_NAMES[open.type]}</span>}
          cand={{ kind: 'pet', slot: 0, piece: { pet: open.id, level, subs: [] } }} />
      )}
    </>
  );
}

const TypeIcon = ({ type, size }: { type: Pet['type']; size: number }) => <span className="ti">{type !== 'health' && <Sword size={size} />}{type !== 'damage' && <Heart size={size} />}</span>;
const rarityChoices = (list: { rarity: Rarity }[]) => [{ v: '' as Rarity | '', label: 'All rarities' }, ...rarities.filter((r) => list.some((x) => x.rarity === r)).map((r) => ({ v: r as Rarity | '', label: RARITY_NAMES[r] }))];

/** How many substats a pet or mount of each rarity can roll. */
function SubsByRarity({ list }: { list: { rarity: Rarity }[] }) {
  return (
    <>
      <h4>Substats by rarity</h4>
      <ul className="agelist">{rarities.filter((r) => list.some((x) => x.rarity === r)).map((r) => <li key={r}><RarityPill r={r} /><small>{petSubs(r)} substat{petSubs(r) === 1 ? '' : 's'}</small></li>)}</ul>
    </>
  );
}

/** A pet or mount: a tall card on a desktop, a short row on a phone. */
function CompanionCard({ kind, id, name, r, stats, topUse, tag, onClick }: {
  kind: 'pets' | 'mounts'; id: string; name: string; r: Rarity; stats: { damage: number; health: number }; topUse: number; tag?: React.ReactNode; onClick: () => void;
}) {
  return (
    <button type="button" className="card" onClick={onClick} style={{ '--rc': rarityColor(r) } as CSSProperties}>
      <span className="card-top"><i className="pedestal" /><GameIcon kind={kind} id={id} alt="" size={76} /></span>
      <b className="card-name">{name}</b>
      <span className="card-tags"><RarityPill r={r} />{tag}</span>
      <Vals damage={stats.damage} health={stats.health} />
      {topUse > 0 && <span className="crown" title={`Used by ${topUse} of ${data.meta.topPlayers} top players`}><GameIcon kind="ui" id="coin" size={16} />{topUse}/{data.meta.topPlayers}</span>}
    </button>
  );
}

function CompanionPop({ name, r, kind, id, onClose, max, level, asc, stats, subs, topUse, extra, cand }: {
  name: string; r: Rarity; kind: 'pets' | 'mounts'; id: string; onClose: () => void; max: number; level: number; asc: number;
  stats: (lv: number) => { damage: number; health: number }; subs: number; topUse: number; extra?: React.ReactNode; cand: unknown;
}) {
  const tryIt = useTryIt();
  const s = stats(level);
  return (
    <Popup title={name} onClose={onClose} tone="purple" h={450}
      foot={<button type="button" className="btn b-green" onClick={() => tryIt(cand)}><GameIcon kind="ui" id="power" size={22} /><span>Try it in Build Compare</span></button>}>
      <PagedFlow label={name} id={`${kind}:${id}`} col={300}>
        <div className="pop-hero keep" style={{ '--tc': rarityColor(r) } as CSSProperties}>
          <i className="rays" aria-hidden="true" />
          <Tile kind={kind} id={id} name={name} color={rarityColor(r)} size={104} level={level} stars={asc} label="" />
          <div>
            <div className="pills"><RarityPill r={r} />{extra}</div>
            <Vals damage={s.damage} health={s.health} big />
            <p className="small muted">Level {level}{asc ? `, ${ASCENSION_NAMES[asc]}` : ''}</p>
          </div>
        </div>
        <dl className="kv keep">
          <dt>Level 1</dt><dd><Vals {...stats(1)} /></dd>
          <dt>Level {max}</dt><dd><Vals {...stats(max)} /></dd>
          <dt>Substats</dt><dd>{subs}</dd>
          {topUse > 0 && <><dt>Top players</dt><dd>{topUse} of {data.meta.topPlayers} have it equipped</dd></>}
        </dl>
      </PagedFlow>
    </Popup>
  );
}

/* =====================================================================================
   Mounts
   ===================================================================================== */

function MountsView() {
  const [level, setLevel] = useState(1);
  const [asc, setAsc] = useState(0);
  const [open, setOpen] = useState<Mount | null>(null);
  const [rar, setRar] = useState<Rarity | ''>('');
  const list = byRarityDesc(mounts).filter((m) => !rar || m.rarity === rar);
  const same = (a: Mount, b: Mount) => a.damage === b.damage && a.health === b.health && a.damage100 === b.damage100 && a.health100 === b.health100;
  const allSame = mounts.every((m) => same(m, mounts.find((x) => x.rarity === m.rarity)!));
  return (
    <>
      <Page scene="primitive" title="Mounts" className="lib" note="One mount is equipped at a time. Its Damage and Health are added to yours." head={(
        <div className="tools">
          <Choice label="Rarity" value={rar} onChange={setRar} items={rarityChoices(mounts)}><RarityPills value={rar} onChange={setRar} options={rarities.filter((r) => mounts.some((x) => x.rarity === r))} /></Choice>
          <Stepper value={level} max={MAX_MOUNT_LEVEL} onChange={setLevel} label="Mount level" />
          <AscStars value={asc} onChange={setAsc} />
          <Help title="Mounts">
            <p>Mounts don't attack either: one is equipped at a time and its Damage and Health are added to yours. In the Arena a mount is worth as much Health as 4 pets.</p>
            <p>Each mount level adds about ×1.006.{allSame && ' Mounts of the same rarity have the same stats; only their looks differ.'}</p>
            <p>The crown counts the #1 players of each server who have the mount equipped.</p>
            <SubsByRarity list={mounts} />
          </Help>
        </div>
      )}>
        <PagedGrid label="Mounts" id={rar} items={list} min={[150, 168]} row={[64, 156]} gap={10}
          render={(m) => <CompanionCard key={m.id} kind="mounts" id={m.id} name={m.name} r={m.rarity} topUse={m.topUse} stats={mountStats(m, level, asc)} onClick={() => setOpen(m)} />} />
      </Page>
      {open && (
        <CompanionPop name={open.name} r={open.rarity} kind="mounts" id={open.id} onClose={() => setOpen(null)} max={MAX_MOUNT_LEVEL} level={level} asc={asc}
          stats={(lv) => mountStats(open, lv, asc)} subs={petSubs(open.rarity)} topUse={open.topUse}
          cand={{ kind: 'mount', piece: { mount: open.id, level, subs: [] } }} />
      )}
    </>
  );
}

/* =====================================================================================
   Skills
   ===================================================================================== */

/** The skill text with its numbers set to the chosen level. */
function describe(s: Skill, level: number, asc: number) {
  const l = skillAt(s, level, asc), l1 = s.levels[0];
  let t = s.description;
  if (l1.damage) t = t.split(l1.damage.toLocaleString('en-US')).join(fmt(l.damage));
  if (l1.health) t = t.split(l1.health.toLocaleString('en-US')).join(fmt(l.health));
  return t;
}

function SkillsView() {
  const [level, setLevel] = useState(1);
  const [asc, setAsc] = useState(0);
  const [kind, setKind] = useState<Skill['kind'] | ''>('');
  const [rar, setRar] = useState<Rarity | ''>('');
  const [open, setOpen] = useState<Skill | null>(null);
  const list = byRarityDesc(skills).filter((s) => (!kind || s.kind === kind) && (!rar || s.rarity === rar));
  const kinds = [{ v: '' as Skill['kind'] | '', label: 'All kinds' }, { v: 'damage' as const, label: 'Damage' }, { v: 'buff' as const, label: 'Buff' }, { v: 'summon' as const, label: 'Summon' }];
  return (
    <>
      <Page scene="space" title="Skills" className="lib" note="Up to 3 skills fire on their own in a fight, the first about 4 seconds in." head={(
        <div className="tools">
          <Choice label="Rarity" value={rar} onChange={setRar} items={rarityChoices(skills)}><RarityPills value={rar} onChange={setRar} options={rarities.filter((r) => skills.some((x) => x.rarity === r))} /></Choice>
          <Choice label="Kind" value={kind} onChange={setKind} items={kinds}><Seg label="Kind" value={kind} onChange={setKind} items={kinds.map((k) => ({ id: k.v, label: k.label }))} /></Choice>
          <Stepper value={level} max={MAX_SKILL_LEVEL} onChange={setLevel} label="Skill level" />
          <AscStars value={asc} onChange={setAsc} />
          <Help title="Skills" h={360}>
            <p>Up to 3 skills fire on their own in a fight, the first about 4 seconds in. Every skill you own also gives passive Damage and Health, equipped or not.</p>
            <p>Skills never crit or hit twice; Skill Damage and Damage % boost them.</p>
          </Help>
        </div>
      )}>
        <PagedGrid label="Skills" id={`${rar}:${kind}`} items={list} min={[262, 310]} row={[97, 158]} gap={10} empty={<p className="empty">No skills match.</p>}
          render={(s) => {
            const l = skillAt(s, level, asc);
            return (
              <button key={s.id} type="button" className="skill" onClick={() => setOpen(s)} style={{ '--rc': rarityColor(s.rarity) } as CSSProperties}>
                <span className="skill-top">
                  <span className="skill-ic"><GameIcon kind="skills" id={s.id} size={56} /></span>
                  <span className="skill-t"><b>{s.name}</b><span className="pills"><RarityPill r={s.rarity} /><span className="pill">{KIND_NAMES[s.kind]}</span></span></span>
                  <span className="cd" title="Cooldown"><GameIcon kind="ui" id="clock" size={22} /><b>{s.cooldown}s</b></span>
                </span>
                <span className="skill-desc">{describe(s, level, asc)}</span>
                <span className="skill-stats">
                  {l.damage > 0 && <span className="v-d"><Sword size={15} />{fmt(l.damage)}<small>{s.kind === 'buff' ? 'bonus' : s.kind === 'summon' ? 'a shot' : 'hit'}</small></span>}
                  {l.health > 0 && <span className="v-h"><Heart size={15} />{fmt(l.health)}<small>bonus</small></span>}
                  <span className="passive">Passive <Vals damage={l.passiveDamage} health={l.passiveHealth} /></span>
                </span>
              </button>
            );
          }} />
      </Page>
      {open && <SkillPop s={open} level={level} asc={asc} onClose={() => setOpen(null)} />}
    </>
  );
}

function SkillPop({ s, level, asc, onClose }: { s: Skill; level: number; asc: number; onClose: () => void }) {
  const tryIt = useTryIt();
  const l = skillAt(s, level, asc);
  const key: 'damage' | 'health' | 'passiveDamage' = s.levels[0].damage ? 'damage' : s.levels[0].health ? 'health' : 'passiveDamage';
  const vals = s.levels.map((_, i) => skillAt(s, i + 1, asc)[key]);
  const max = Math.max(...vals);
  const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * 300},${100 - (v / max) * 92}`).join(' ');
  const cur = Math.min(vals.length, level) - 1;
  return (
    <Popup title={s.name} onClose={onClose} tone="purple" h={600}
      foot={<button type="button" className="btn b-green" onClick={() => tryIt({ kind: 'skill', slot: 0, piece: { skill: s.id, level } })}><GameIcon kind="ui" id="power" size={22} /><span>Try it in Build Compare</span></button>}>
      <PagedFlow label={s.name} id={`skill:${s.id}`} col={300}>
        <div className="pop-hero keep" style={{ '--tc': rarityColor(s.rarity) } as CSSProperties}>
          <i className="rays" aria-hidden="true" />
          <Tile kind="skills" id={s.id} name={s.name} color={rarityColor(s.rarity)} size={104} level={level} stars={asc} label="" />
          <div>
            <div className="pills"><RarityPill r={s.rarity} /><span className="pill">{KIND_NAMES[s.kind]}</span><span className="pill"><GameIcon kind="ui" id="clock" size={16} />{s.cooldown} s{s.duration ? ` · lasts ${s.duration} s` : ''}</span></div>
            <p className="skill-desc">{describe(s, level, asc)}</p>
          </div>
        </div>
        <dl className="kv keep">
          {l.damage > 0 && <><dt>{s.kind === 'buff' ? 'Damage bonus' : s.kind === 'summon' ? 'Damage a shot' : 'Damage'}</dt><dd className="v-d"><Sword size={15} />{fmt(l.damage)}</dd></>}
          {l.health > 0 && <><dt>Health bonus</dt><dd className="v-h"><Heart size={15} />{fmt(l.health)}</dd></>}
          <dt>Passive</dt><dd><Vals damage={l.passiveDamage} health={l.passiveHealth} /></dd>
        </dl>
        <figure className="curve keep">
          <figcaption className="small muted">{key === 'damage' ? 'Damage' : key === 'health' ? 'Health bonus' : 'Passive Damage'} from level 1 to {vals.length}</figcaption>
          <div className="curve-box">
            <svg viewBox="0 0 300 104" preserveAspectRatio="none" aria-hidden="true">
              <polyline points={`0,100 ${pts} 300,100`} className="curve-fill" />
              <polyline points={pts} className="curve-line" />
            </svg>
            <i className="curve-dot" style={{ left: `${(cur / (vals.length - 1)) * 100}%`, top: `${((100 - (vals[cur] / max) * 92) / 104) * 100}%` }} />
          </div>
          <span className="curve-ends small"><span>Lv 1 · {fmt(vals[0])}</span><span>Lv {vals.length} · {fmt(vals[vals.length - 1])}</span></span>
        </figure>
      </PagedFlow>
    </Popup>
  );
}

function NotFoundView() {
  return (
    <Page scene="underworld" title="Lost on the road" className="lost" note="There is nothing at this address.">
      <Link className="btn b-yellow big" to="/forgemaster"><span>Back to the forge</span></Link>
    </Page>
  );
}

export function Hub() { return <FmPage><HubView /></FmPage>; }
export function Items() { return <FmPage title="Items"><ItemsView /></FmPage>; }
export function Pets() { return <FmPage title="Pets"><PetsView /></FmPage>; }
export function Mounts() { return <FmPage title="Mounts"><MountsView /></FmPage>; }
export function Skills() { return <FmPage title="Skills"><SkillsView /></FmPage>; }
export function NotFound() { return <FmPage title="Not found"><NotFoundView /></FmPage>; }
