/* Forge Master pages: overview, items, pets, mounts and skills. Styled after the game's own menus (src/themes/forgemaster.css). */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ages, ASCENSION_NAMES, data, gearSubs, items, itemStats, MAX_MOUNT_LEVEL, MAX_PET_LEVEL, MAX_SKILL_LEVEL, mounts, mountStats,
  petStats, petSubs, pets, rarities, rarityIndex, RARITY_NAMES, rules, skillAt, skills, SLOT_NAMES, slots,
  type Item, type Mount, type Pet, type Rarity, type Skill, type Slot,
} from './data';
import {
  ageColor, AgePill, FmPage, AscStars, CountUp, fmt, GameIcon, Out, PageHead, Popup, RarityPill, RarityPills, rarityColor, Ribbon, Scene,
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
  const a = ages[age];
  const sparks = useSparks();
  const weapons = items.filter((i) => i.slot === 'weapon');
  const top = data.meta.topPlayers;
  const last = ages[ages.length - 1];
  const melee = weapons.find((w) => w.kind === 'melee'), ranged = weapons.find((w) => w.kind === 'ranged');
  return (
    <>
      <section className="hero" style={{ '--accent': SCENES[a.id]?.accent } as CSSProperties}>
        <Scene age={a.id} />
        <canvas ref={sparks.ref} className="sparks" aria-hidden="true" />
        <div className="hero-in">
          <div className="hero-copy">
            <p className="eyebrow">Game database · version {data.version}</p>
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
                <span key={label} className="count" style={{ '--i': i } as CSSProperties}>
                  <GameIcon kind={kind} id={id} size={34} eager /><b><CountUp to={n} /></b><small>{label}</small>
                </span>
              ))}
            </div>
            <div className="actions">
              <Link className="btn b-green big" to="/forgemaster/compare"><GameIcon kind="ui" id="power" size={26} eager /><span>Build Compare</span></Link>
              <Link className="btn b-white big" to="/forgemaster/items"><span>Browse items</span></Link>
            </div>
          </div>
          <Forge age={age} burst={sparks.burst} canvas={sparks.ref} />
        </div>
        <AgeRoad value={age} onChange={setAge} />
      </section>

      <div className="wrap">
        <Ribbon>How the numbers work</Ribbon>
        <div className="facts">
          {([
            ['ui', 'forge', '×4', 'Item stats per new age. One age up beats 98 item levels: each level is only ×1.01.'],
            ['items', melee?.id ?? 'katana', `×${rules.meleeMultiplier}`, `Damage of a melee weapon. Ranged weapons hit from about ${ranged?.range} away instead of ${melee?.range}.`],
            ['ui', 'clock', `${rules.attackInterval} s`, 'Between hits with no Attack Speed. Speed works in 0.1 s steps: +66.67% gets you to 1 s.'],
            ['ui', 'up', `+${rules.baseCritDamage * 100}%`, 'Critical Damage everyone starts with. It only matters with Critical Chance.'],
            ['ui', 'power', `${rules.powerDamage}·D + ${rules.powerHealth}·H`, 'Power: Damage counts 8× Health. Substats are not in Power but do change fights.'],
            ['ui', 'arena-5', `×${1 + 3 * rules.hpPerPet + 3 * rules.hpPerSkill + rules.hpForMount}`, `Arena Health with 3 pets, 3 skills and a mount. ${rules.arenaSeconds} s timer, then the higher Health % wins.`],
            ['ages', last.id, fmt(last.damage), `Damage of a level 1 ${last.name} item, the newest age (${fmt(last.health)} Health for armour pieces).`],
            ['ui', 'ascension', `×${fmt(rules.ascension[3])}`, `Stats at Ascension 3 (×${rules.ascension[1]} per step) for gear, pets, mounts and skills.`],
          ] as const).map(([kind, id, big, text], i) => (
            <div key={i} className="fact" data-rv style={{ '--i': i % 4 } as CSSProperties}>
              <GameIcon kind={kind} id={id} size={52} />
              <b><Out>{big}</Out></b>
              <p>{text}</p>
            </div>
          ))}
        </div>

        {top > 0 && (
          <>
            <Ribbon tone="blue">What the top players use</Ribbon>
            <p className="center muted">Equipped by the #1 player of each of {top} servers.</p>
            <div className="tops">
              <TopList title="Pets" tone="purple" list={pets} kind="pets" top={top} />
              <TopList title="Mounts" tone="green" list={mounts} kind="mounts" top={top} />
              {data.meta.meleeShare && (
                <Win title="Weapons" tone="red" className="melee-win">
                  <div className="donut" style={{ '--p': data.meta.meleeShare.melee / data.meta.meleeShare.of } as CSSProperties}>
                    <span><Sword size={30} /><b>{data.meta.meleeShare.melee}</b><small>of {data.meta.meleeShare.of}</small></span>
                  </div>
                  <p className="center">fight with a melee weapon: it hits ×{rules.meleeMultiplier} harder but has to walk up first.</p>
                </Win>
              )}
            </div>
          </>
        )}

        <Ribbon tone="green">Tools</Ribbon>
        <div className="tools">
          <Link to="/forgemaster/compare" className="tool t-green" data-rv>
            <GameIcon kind="ui" id="arena-7" size={88} />
            <span><b><Out>Build Compare</Out></b><small>Add what you just forged, hatched or summoned. See what changes and who wins {400} simulated Arena fights.</small></span>
            <i className="tool-go" aria-hidden="true">›</i>
          </Link>
          <Link to="/forgemaster/build" className="tool t-blue" data-rv>
            <GameIcon kind="ui" id="forge" size={88} />
            <span><b><Out>My Build</Out></b><small>Your gear, skins, mount, pets, skills and tech bonuses in one place, saved to your account.</small></span>
            <i className="tool-go" aria-hidden="true">›</i>
          </Link>
        </div>
        <p className="center muted small">Game version {data.version} · data updated {new Date(data.scraped).toLocaleDateString()}.</p>
      </div>
    </>
  );
}

function TopList<T extends { id: string; name: string; rarity: Rarity; topUse: number }>({ title, tone, list, kind, top }: { title: string; tone: 'purple' | 'green'; list: T[]; kind: 'pets' | 'mounts'; top: number }) {
  const rows = [...list].filter((x) => x.topUse > 0).sort((a, b) => b.topUse - a.topUse);
  return (
    <Win title={title} tone={tone}>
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
    </Win>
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
      <div className="forged">
        <b><Out>{it.name}</Out></b>
        <span className="forged-tags"><AgePill age={age} /><span className="pill">{SLOT_NAMES[it.slot]}</span>{it.kind && <span className="pill">{it.kind === 'melee' ? 'Melee' : 'Ranged'}</span>}</span>
        <Vals damage={s.damage} health={s.health} big />
      </div>
      <button type="button" className="btn b-yellow big forge-btn" onClick={press} disabled={swing}>
        <GameIcon kind="ui" id="hammer" size={30} eager /><span>Forge</span>
      </button>
      <p className="forge-note">A random item of the {ages[age].name} age, at level 1.</p>
    </div>
  );
}

/** The ages along the road, like the game's age path. */
function AgeRoad({ value, onChange }: { value: number; onChange: (i: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const b = box.current, el = b?.querySelector<HTMLElement>('.age.on');
    if (b && el) b.scrollTo({ left: el.offsetLeft - b.clientWidth / 2 + el.offsetWidth / 2, behavior: 'smooth' });
  }, [value]);
  return (
    <div className="road-wrap">
      <div className="road" ref={box} role="group" aria-label="Ages">
        {ages.map((g, i) => (
          <button key={g.id} type="button" className={`age ${i === value ? 'on' : ''} ${i < value ? 'past' : ''}`} aria-pressed={i === value}
            onClick={() => onChange(i)} style={{ '--ac': SCENES[g.id]?.accent } as CSSProperties}>
            <span className="age-disc"><GameIcon kind="ages" id={g.id} size={40} eager /></span>
            <small>{g.name}</small>
          </button>
        ))}
      </div>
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
  const groups = useMemo(() => {
    const g = new Map<number, Item[]>();
    for (const it of list) g.set(it.age, [...(g.get(it.age) ?? []), it]);
    return [...g];
  }, [list]);
  const sel = open ? items.find((i) => i.id === open) : null;
  const sceneAge = ageP !== '' ? ages[+ageP]?.id : 'medieval';
  return (
    <>
      <PageHead eyebrow="Forge Master · items" title="Item Library" age={sceneAge}
        lead={`All ${items.length} items you can forge, in ${ages.length} ages. Each age is ×4 the one before; each level adds ×1.01 (max level ${rules.itemMaxLevel}, ${rules.itemMaxLevelResearch} with research).`} />
      <div className="wrap">
        <div className="toolbar win" data-rv>
          <div className="tb-row">
            <label className="search"><SearchIcon /><input placeholder="Search items…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search items" /></label>
            <Seg label="Slot" className="slot-seg" value={slot} onChange={(v) => set('slot', v)}
              items={[{ id: '' as Slot | '', label: 'All' }, ...slots.map((s) => ({ id: s as Slot | '', label: SLOT_NAMES[s], icon: <GameIcon kind="slots" id={s} size={22} eager /> }))]} />
          </div>
          <div className="age-chips" role="group" aria-label="Age">
            <button type="button" className={ageP === '' ? 'on' : ''} onClick={() => set('age', '')}>All ages</button>
            {ages.map((a, i) => (
              <button type="button" key={a.id} className={ageP === String(i) ? 'on' : ''} onClick={() => set('age', String(i))} style={{ '--ac': SCENES[a.id]?.accent } as CSSProperties}>
                <GameIcon kind="ages" id={a.id} size={22} eager />{a.name}
              </button>
            ))}
          </div>
          <div className="tb-row">
            <Stepper value={level} max={rules.itemMaxLevelResearch} onChange={setLevel} label="Item level" />
            <AscStars value={asc} onChange={setAsc} />
            <Seg label="View" className="view-seg" value={view} onChange={setView} items={[{ id: 'grid', label: 'Grid' }, { id: 'table', label: 'Table' }]} />
            <span className="muted small tb-count">{list.length} items</span>
          </div>
        </div>

        {view === 'grid' ? groups.map(([age, xs]) => (
          <section key={age} className="group" data-rv>
            <h2 className="group-head" style={{ '--ac': ageColor(age) } as CSSProperties}>
              <GameIcon kind="ages" id={ages[age].id} size={40} /><Out>{ages[age].name}</Out>
              <span className="gh-note">Level 1: <Vals damage={ages[age].damage} health={ages[age].health} /> · {gearSubs(xs[0]) || 'no'} substat{gearSubs(xs[0]) === 1 ? '' : 's'}</span>
            </h2>
            <div className="tiles">
              {xs.map((it) => {
                const s = itemStats(it, level, asc);
                return (
                  <Tile key={it.id} kind="items" id={it.id} name={it.name} color={ageColor(it.age)} level={level} stars={asc} size={88} onClick={() => set('item', it.id)}
                    sub={s.damage ? <span className="v-d"><Sword size={13} />{fmt(s.damage)}</span> : <span className="v-h"><Heart size={13} />{fmt(s.health)}</span>} />
                );
              })}
            </div>
          </section>
        )) : (
          <div className="table-wrap win" data-rv>
            <table className="tbl">
              <thead><tr><th>Item</th><th>Slot</th><th>Age</th><th>Damage</th><th>Health</th><th>Substats</th><th>Weapon</th></tr></thead>
              <tbody>
                {list.map((it) => {
                  const s = itemStats(it, level, asc);
                  return (
                    <tr key={it.id} onClick={() => set('item', it.id)}>
                      <td><span className="named"><span className="mini-tile" style={{ '--tc': ageColor(it.age) } as CSSProperties}><GameIcon kind="items" id={it.id} size={30} /></span><b>{it.name}</b></span></td>
                      <td>{SLOT_NAMES[it.slot]}</td>
                      <td><AgePill age={it.age} /></td>
                      <td className="num">{s.damage ? <span className="v-d"><Sword size={14} />{fmt(s.damage)}</span> : '—'}</td>
                      <td className="num">{s.health ? <span className="v-h"><Heart size={14} />{fmt(s.health)}</span> : '—'}</td>
                      <td className="muted">{gearSubs(it) || '—'}</td>
                      <td className="small">{it.slot === 'weapon' ? `${it.kind === 'ranged' ? 'Ranged' : 'Melee'} · windup ${it.windup?.toFixed(2)} s${it.flight ? ` · flight ${it.flight.toFixed(2)} s` : ''}` : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!list.length && <p className="empty-note">No items match.</p>}
        <p className="muted small">Melee weapon Damage includes the ×{rules.meleeMultiplier} melee multiplier. Windup is the time from swing to hit; flight is how long a projectile takes at full range.</p>
      </div>
      {sel && <ItemPop it={sel} level={level} asc={asc} onClose={() => set('item', '')} onPick={(id) => set('item', id)} />}
    </>
  );
}

function ItemPop({ it, level, asc, onClose, onPick }: { it: Item; level: number; asc: number; onClose: () => void; onPick: (id: string) => void }) {
  const tryIt = useTryIt();
  const s = itemStats(it, level, asc);
  const next = items.filter((x) => x.slot === it.slot && x.age === it.age + 1);
  const row = (lv: number) => { const v = itemStats(it, lv, asc); return <Vals damage={v.damage} health={v.health} />; };
  return (
    <Popup title={it.name} onClose={onClose} tone="blue">
      <div className="pop-hero" style={{ '--tc': ageColor(it.age) } as CSSProperties}>
        <i className="rays" aria-hidden="true" />
        <Tile kind="items" id={it.id} name={it.name} color={ageColor(it.age)} size={124} level={level} stars={asc} label="" />
        <div>
          <div className="pills"><AgePill age={it.age} /><span className="pill">{SLOT_NAMES[it.slot]}</span>{it.kind && <span className="pill">{it.kind === 'melee' ? 'Melee' : 'Ranged'}</span>}</div>
          <Vals damage={s.damage} health={s.health} big />
          <p className="small muted">Level {level}{asc ? `, ${ASCENSION_NAMES[asc]}` : ''}</p>
        </div>
      </div>
      <dl className="kv">
        <dt>Level 1</dt><dd>{row(1)}</dd>
        <dt>Level {rules.itemMaxLevel}</dt><dd>{row(rules.itemMaxLevel)}</dd>
        <dt>Level {rules.itemMaxLevelResearch}</dt><dd>{row(rules.itemMaxLevelResearch)} <span className="muted small">with research</span></dd>
        <dt>Substats</dt><dd>{gearSubs(it) || 'None'}</dd>
        {it.slot === 'weapon' && <><dt>Attack</dt><dd>{it.kind === 'ranged' ? 'Ranged' : 'Melee'} · range {it.range} · windup {it.windup?.toFixed(2)} s{it.flight ? ` · flight ${it.flight.toFixed(2)} s` : ''}</dd></>}
      </dl>
      {next.length > 0 && (
        <>
          <h4 className="pop-h4">Same slot, next age (×4)</h4>
          <div className="tiles small">
            {next.map((x) => <Tile key={x.id} kind="items" id={x.id} name={x.name} color={ageColor(x.age)} size={64} onClick={() => onPick(x.id)} />)}
          </div>
        </>
      )}
      <div className="pop-actions">
        <button type="button" className="btn b-green" onClick={() => tryIt({ kind: 'gear', piece: { item: it.id, level, subs: [] } })}><GameIcon kind="ui" id="power" size={22} /><span>Try it in Build Compare</span></button>
      </div>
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
  const groups = rarities.slice().reverse().map((r) => [r, list.filter((p) => p.rarity === r)] as const).filter(([, l]) => l.length);
  return (
    <>
      <PageHead eyebrow="Forge Master · pets" title="Pets" age="early-modern"
        lead="Pets don't attack: their Damage and Health are added to yours, and you can equip 3. Rarity beats level. Damage pets get ×1.5 Damage and ×0.5 Health, Health pets the reverse." />
      <div className="wrap">
        <div className="toolbar win" data-rv>
          <RarityPills value={rar} onChange={setRar} options={rarities.filter((r) => pets.some((x) => x.rarity === r))} />
          <div className="tb-row">
            <Seg label="Type" value={type} onChange={setType} items={[
              { id: '' as Pet['type'] | '', label: 'All types' },
              { id: 'balanced', label: 'Balanced', icon: <span className="ti"><Sword size={14} /><Heart size={14} /></span> },
              { id: 'damage', label: 'Damage', icon: <Sword size={16} /> },
              { id: 'health', label: 'Health', icon: <Heart size={16} /> },
            ]} />
            <Stepper value={level} max={MAX_PET_LEVEL} onChange={setLevel} label="Pet level" />
            <AscStars value={asc} onChange={setAsc} />
          </div>
        </div>
        {groups.map(([r, xs]) => (
          <section key={r} className="group" data-rv>
            <h2 className="group-head" style={{ '--ac': rarityColor(r) } as CSSProperties}><GameIcon kind="ui" id="egg" size={36} /><Out>{RARITY_NAMES[r]}</Out><span className="gh-note">{petSubs(r)} substat{petSubs(r) === 1 ? '' : 's'}</span></h2>
            <div className="cards">
              {xs.map((p, i) => {
                const s = petStats(p, level, asc);
                return (
                  <button key={p.id} type="button" className="card" onClick={() => setOpen(p)} style={{ '--rc': rarityColor(p.rarity), '--i': i % 6 } as CSSProperties}>
                    <span className="card-top"><i className="pedestal" /><GameIcon kind="pets" id={p.id} alt="" size={96} /></span>
                    <b className="card-name"><Out>{p.name}</Out></b>
                    <span className={`type t-${p.type}`}>{p.type !== 'health' && <Sword size={14} />}{p.type !== 'damage' && <Heart size={14} />}{TYPE_NAMES[p.type]}</span>
                    <Vals damage={s.damage} health={s.health} />
                    {p.topUse > 0 && <span className="crown" title={`Used by ${p.topUse} of ${data.meta.topPlayers} top players`}><GameIcon kind="ui" id="coin" size={16} />{p.topUse}/{data.meta.topPlayers}</span>}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        <p className="muted small">Each pet level adds ×1.01. The crown counts the #1 players of each server who have the pet equipped.</p>
      </div>
      {open && (
        <CompanionPop name={open.name} r={open.rarity} kind="pets" id={open.id} onClose={() => setOpen(null)} max={MAX_PET_LEVEL} level={level} asc={asc}
          stats={(lv) => petStats(open, lv, asc)} subs={petSubs(open.rarity)} topUse={open.topUse}
          extra={<span className={`type t-${open.type}`}>{open.type !== 'health' && <Sword size={14} />}{open.type !== 'damage' && <Heart size={14} />}{TYPE_NAMES[open.type]}</span>}
          cand={{ kind: 'pet', slot: 0, piece: { pet: open.id, level, subs: [] } }} />
      )}
    </>
  );
}

function CompanionPop({ name, r, kind, id, onClose, max, level, asc, stats, subs, topUse, extra, cand, note }: {
  name: string; r: Rarity; kind: 'pets' | 'mounts'; id: string; onClose: () => void; max: number; level: number; asc: number;
  stats: (lv: number) => { damage: number; health: number }; subs: number; topUse: number; extra?: React.ReactNode; cand: unknown; note?: string;
}) {
  const tryIt = useTryIt();
  const s = stats(level);
  return (
    <Popup title={name} onClose={onClose} tone="purple">
      <div className="pop-hero" style={{ '--tc': rarityColor(r) } as CSSProperties}>
        <i className="rays" aria-hidden="true" />
        <Tile kind={kind} id={id} name={name} color={rarityColor(r)} size={124} level={level} stars={asc} label="" />
        <div>
          <div className="pills"><RarityPill r={r} />{extra}</div>
          <Vals damage={s.damage} health={s.health} big />
          <p className="small muted">Level {level}{asc ? `, ${ASCENSION_NAMES[asc]}` : ''}</p>
        </div>
      </div>
      <dl className="kv">
        <dt>Level 1</dt><dd><Vals {...stats(1)} /></dd>
        <dt>Level {max}</dt><dd><Vals {...stats(max)} /></dd>
        <dt>Substats</dt><dd>{subs}</dd>
        {topUse > 0 && <><dt>Top players</dt><dd>{topUse} of {data.meta.topPlayers} have it equipped</dd></>}
      </dl>
      {note && <p className="small muted">{note}</p>}
      <div className="pop-actions">
        <button type="button" className="btn b-green" onClick={() => tryIt(cand)}><GameIcon kind="ui" id="power" size={22} /><span>Try it in Build Compare</span></button>
      </div>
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
  const groups = rarities.slice().reverse().map((r) => [r, mounts.filter((m) => m.rarity === r).sort((a, b) => a.name.localeCompare(b.name))] as const).filter(([, l]) => l.length);
  const allSame = groups.every(([, xs]) => xs.every((m) => m.damage === xs[0].damage && m.health === xs[0].health && m.damage100 === xs[0].damage100 && m.health100 === xs[0].health100));
  return (
    <>
      <PageHead eyebrow="Forge Master · mounts" title="Mounts" age="primitive"
        lead="Mounts don't attack either: one is equipped at a time and its Damage and Health are added to yours. In the Arena a mount is worth as much Health as 4 pets." />
      <div className="wrap">
        <div className="toolbar win" data-rv>
          <div className="tb-row">
            <Stepper value={level} max={MAX_MOUNT_LEVEL} onChange={setLevel} label="Mount level" />
            <AscStars value={asc} onChange={setAsc} />
          </div>
        </div>
        <div className="stable">
          {groups.map(([r, xs]) => {
            const same = xs.every((m) => m.damage === xs[0].damage && m.health === xs[0].health && m.damage100 === xs[0].damage100 && m.health100 === xs[0].health100);
            const s = mountStats(xs[0], level, asc);
            return (
              <section key={r} className="stall win" data-rv style={{ '--rc': rarityColor(r) } as CSSProperties}>
                <header className="stall-head">
                  <Out>{RARITY_NAMES[r]}</Out>
                  {same ? <span className="stall-stats"><Vals damage={s.damage} health={s.health} /><small>{xs.length > 1 ? 'every mount here' : ''}</small></span> : null}
                  <span className="muted small">{petSubs(r)} substat{petSubs(r) === 1 ? '' : 's'}</span>
                </header>
                <div className="tiles">
                  {xs.map((m) => {
                    const ms = mountStats(m, level, asc);
                    return <Tile key={m.id} kind="mounts" id={m.id} name={m.name} color={rarityColor(r)} size={96} level={level} stars={asc} onClick={() => setOpen(m)}
                      sub={same ? (m.topUse ? <span className="crown"><GameIcon kind="ui" id="coin" size={14} />{m.topUse}/{data.meta.topPlayers}</span> : undefined) : <Vals damage={ms.damage} health={ms.health} />} />;
                  })}
                </div>
              </section>
            );
          })}
        </div>
        <p className="muted small">Each mount level adds about ×1.006.{allSame && ' Mounts of the same rarity have the same stats; only their looks differ.'}</p>
      </div>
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
  return (
    <>
      <PageHead eyebrow="Forge Master · skills" title="Skills" age="space"
        lead="Up to 3 skills fire on their own in a fight, the first about 4 seconds in. Every skill you own also gives passive Damage and Health, equipped or not." />
      <div className="wrap">
        <div className="toolbar win" data-rv>
          <RarityPills value={rar} onChange={setRar} options={rarities.filter((r) => skills.some((x) => x.rarity === r))} />
          <div className="tb-row">
            <Seg label="Kind" value={kind} onChange={setKind} items={[{ id: '' as Skill['kind'] | '', label: 'All kinds' }, { id: 'damage', label: 'Damage' }, { id: 'buff', label: 'Buff' }, { id: 'summon', label: 'Summon' }]} />
            <Stepper value={level} max={MAX_SKILL_LEVEL} onChange={setLevel} label="Skill level" />
            <AscStars value={asc} onChange={setAsc} />
          </div>
        </div>
        <div className="skills">
          {list.map((s, i) => {
            const l = skillAt(s, level, asc);
            return (
              <button key={s.id} type="button" className="skill" onClick={() => setOpen(s)} data-rv style={{ '--rc': rarityColor(s.rarity), '--i': i % 3 } as CSSProperties}>
                <span className="skill-top">
                  <span className="skill-ic"><GameIcon kind="skills" id={s.id} size={64} /></span>
                  <span className="skill-t"><b><Out>{s.name}</Out></b><span className="pills"><RarityPill r={s.rarity} /><span className="pill">{KIND_NAMES[s.kind]}</span></span></span>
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
          })}
        </div>
        <p className="muted small">Skills never crit or hit twice; Skill Damage and Damage % boost them.</p>
      </div>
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
    <Popup title={s.name} onClose={onClose} tone="purple">
      <div className="pop-hero" style={{ '--tc': rarityColor(s.rarity) } as CSSProperties}>
        <i className="rays" aria-hidden="true" />
        <Tile kind="skills" id={s.id} name={s.name} color={rarityColor(s.rarity)} size={124} level={level} stars={asc} label="" />
        <div>
          <div className="pills"><RarityPill r={s.rarity} /><span className="pill">{KIND_NAMES[s.kind]}</span><span className="pill"><GameIcon kind="ui" id="clock" size={16} />{s.cooldown} s{s.duration ? ` · lasts ${s.duration} s` : ''}</span></div>
          <p className="skill-desc">{describe(s, level, asc)}</p>
        </div>
      </div>
      <dl className="kv">
        {l.damage > 0 && <><dt>{s.kind === 'buff' ? 'Damage bonus' : s.kind === 'summon' ? 'Damage a shot' : 'Damage'}</dt><dd className="v-d"><Sword size={15} />{fmt(l.damage)}</dd></>}
        {l.health > 0 && <><dt>Health bonus</dt><dd className="v-h"><Heart size={15} />{fmt(l.health)}</dd></>}
        <dt>Passive</dt><dd><Vals damage={l.passiveDamage} health={l.passiveHealth} /></dd>
      </dl>
      <figure className="curve">
        <figcaption className="small muted">{key === 'damage' ? 'Damage' : key === 'health' ? 'Health bonus' : 'Passive Damage'} from level 1 to {vals.length}</figcaption>
        <svg viewBox="0 0 300 104" preserveAspectRatio="none" aria-hidden="true">
          <polyline points={`0,100 ${pts} 300,100`} className="curve-fill" />
          <polyline points={pts} className="curve-line" />
        </svg>
        <i className="curve-dot" style={{ left: `${(cur / (vals.length - 1)) * 100}%`, top: `${100 - (vals[cur] / max) * 92}%` }} />
        <span className="curve-ends small"><span>Lv 1 · {fmt(vals[0])}</span><span>Lv {vals.length} · {fmt(vals[vals.length - 1])}</span></span>
      </figure>
      <div className="pop-actions">
        <button type="button" className="btn b-green" onClick={() => tryIt({ kind: 'skill', slot: 0, piece: { skill: s.id, level } })}><GameIcon kind="ui" id="power" size={22} /><span>Try it in Build Compare</span></button>
      </div>
    </Popup>
  );
}

function NotFoundView() {
  return (
    <>
      <PageHead eyebrow="Forge Master" title="Lost on the road" age="underworld" lead="There is nothing at this address." />
      <div className="wrap center"><Link className="btn b-yellow big" to="/forgemaster"><span>Back to the forge</span></Link></div>
    </>
  );
}

export function Hub() { return <FmPage><HubView /></FmPage>; }
export function Items() { return <FmPage title="Items"><ItemsView /></FmPage>; }
export function Pets() { return <FmPage title="Pets"><PetsView /></FmPage>; }
export function Mounts() { return <FmPage title="Mounts"><MountsView /></FmPage>; }
export function Skills() { return <FmPage title="Skills"><SkillsView /></FmPage>; }
export function NotFound() { return <FmPage title="Not found"><NotFoundView /></FmPage>; }
