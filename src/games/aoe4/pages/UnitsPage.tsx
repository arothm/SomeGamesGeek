import { useMemo, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Img from '../../../components/Img';
import { AGE_ROMAN, ageName, categoryOf, CATEGORY_NAMES, civGroups, civById, range, totalCost, units, type Category } from '../data';
import type { Unit } from '../types';
import { AgeBadge, Cost } from '../components/Bits';

type SortKey = 'name' | 'age' | 'cost' | 'hp' | 'dmg' | 'armor' | 'range' | 'speed';
/** Class chips use the game's own button category colours. */
const CAT_COLOR: Record<Category, string> = {
  infantry: 'var(--a4-mil)', ranged: 'var(--a4-mil)', cavalry: 'var(--a4-mil)', siege: 'var(--a4-gen)',
  religious: 'var(--a4-uniq)', hero: 'var(--a4-uniq)', economic: 'var(--a4-eco)', naval: 'var(--a4-res)',
};
const CATS: Category[] = ['infantry', 'ranged', 'cavalry', 'siege', 'religious', 'hero', 'economic', 'naval'];

const mainAttack = (u: Unit) => u.attacks.ranged ?? u.attacks.melee ?? u.attacks.siege;
const last = (v: Unit['hp']) => (Array.isArray(v) ? v[v.length - 1] : v) ?? 0;

export default function UnitsPage() {
  const [params, setParams] = useSearchParams();
  const civ = params.get('civ') ?? '';
  const cat = (params.get('type') ?? '') as Category | '';
  const age = Number(params.get('age') ?? 0);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'name', dir: 1 });
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  };

  const list = useMemo(() => {
    const val = (u: Unit): number | string => {
      switch (sort.key) {
        case 'name': return u.name;
        case 'age': return u.age ?? 9;
        case 'cost': return totalCost(u.cost);
        case 'hp': return last(u.hp);
        case 'dmg': return last(mainAttack(u)?.damage);
        case 'armor': return last(u.armor) + last(u.pierceArmor);
        case 'range': return u.attacks.ranged?.range ?? u.attacks.siege?.range ?? 0;
        case 'speed': return u.speed ?? 0;
      }
    };
    const s = q.trim().toLowerCase();
    return units
      .filter((u) => (!civ || u.civs.includes(civ)) && (!cat || categoryOf(u) === cat) && (!age || u.age === age) && (!s || u.name.toLowerCase().includes(s)))
      .sort((a, b) => {
        const x = val(a), y = val(b);
        return (typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)) * sort.dir;
      });
  }, [civ, cat, age, q, sort]);

  const civName = civById.get(civ)?.name;

  return (
    <div className="page">
      <div className="a4-pagehead">
        <div>
          <p className="eyebrow">Age of Empires IV</p>
          <h1>Units{civName ? ` · ${civName}` : ''}</h1>
        </div>
        <div className="a4-agefilter" role="group" aria-label="Age">
          <button type="button" className={`a4-all ${!age ? 'on' : ''}`} onClick={() => set('age', '')}>All ages</button>
          {AGE_ROMAN.map((r, i) => (
            <button type="button" key={r} className={age === i + 1 ? 'on' : ''} onClick={() => set('age', String(i + 1))} title={ageName(i + 1)} aria-label={ageName(i + 1)}>
              <span className="a4-diamond"><span>{r}</span></span>
            </button>
          ))}
        </div>
      </div>
      <div className="seg">
        <button className={!cat ? 'active' : ''} onClick={() => set('type', '')}>All</button>
        {CATS.map((c) => <button key={c} className={cat === c ? 'active' : ''} onClick={() => set('type', c)}>{CATEGORY_NAMES[c].replace(' & special', '')}</button>)}
      </div>
      <div className="a4-controls">
        <input type="search" placeholder="Search units" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search units" />
        <select value={civ} onChange={(e) => set('civ', e.target.value)} aria-label="Civilization">
          <option value="">All civilizations</option>
          {civGroups().map(([g, cs]) => (
            <optgroup key={g} label={g}>{cs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
          ))}
        </select>
        <select value={`${sort.key}:${sort.dir}`} onChange={(e) => { const [key, dir] = e.target.value.split(':'); setSort({ key: key as SortKey, dir: Number(dir) as 1 | -1 }); }} aria-label="Sort by">
          <option value="name:1">Sort: Name</option>
          <option value="age:1">Sort: Age</option>
          <option value="cost:-1">Sort: Cost</option>
          <option value="hp:-1">Sort: Hit points</option>
          <option value="dmg:-1">Sort: Attack</option>
          <option value="armor:-1">Sort: Armor</option>
          <option value="range:-1">Sort: Range</option>
          <option value="speed:-1">Sort: Speed</option>
        </select>
        <span className="muted small">{list.length} shown · ranges like 70–95 go from the first tier to the last</span>
      </div>
      <div className="a4-list">
        {list.map((u) => {
          const a = mainAttack(u);
          return (
            <Link key={u.id} to={`/aoe4/units/${u.id}`} className="a4-row rv-item">
              <Img src={u.icon} alt="" size={56} />
              <span>
                <h3>{u.name}</h3>
                <span className="sub">{u.civs.length === 1 ? civById.get(u.civs[0])?.name : `${u.civs.length} civilizations`}</span>
              </span>
              <span className="a4-cls-row">
                <span className="a4-cls" style={{ '--c': CAT_COLOR[categoryOf(u)] } as CSSProperties}>{CATEGORY_NAMES[categoryOf(u)].replace(' & special', '')}</span>
                {u.type.slice(0, 2).map((t) => <span key={t} className="a4-cls">{t}</span>)}
              </span>
              <AgeBadge age={u.age} />
              <span className="a4-num">{range(u.hp)}<small>HP{a ? ` · ${range(a.damage)} dmg` : ''}</small></span>
              <Cost cost={u.cost} />
              <span className="a4-chev" aria-hidden="true">›</span>
            </Link>
          );
        })}
        {list.length === 0 && <p className="muted">No units match.</p>}
      </div>
    </div>
  );
}
