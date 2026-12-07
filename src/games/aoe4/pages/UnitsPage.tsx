import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Img from '../../../components/Img';
import { at, categoryOf, CATEGORY_NAMES, civGroups, civById, range, totalCost, units, type Category } from '../data';
import type { Unit } from '../types';
import { AgeBadge, Cost } from '../components/Bits';

type SortKey = 'name' | 'age' | 'cost' | 'hp' | 'dmg' | 'armor' | 'range' | 'speed';
const CATS: Category[] = ['infantry', 'ranged', 'cavalry', 'siege', 'religious', 'hero', 'economic', 'naval'];

const mainAttack = (u: Unit) => u.attacks.ranged ?? u.attacks.melee ?? u.attacks.siege;
const last = (v: Unit['hp']) => (Array.isArray(v) ? v[v.length - 1] : v) ?? 0;

export default function UnitsPage() {
  const [params, setParams] = useSearchParams();
  const civ = params.get('civ') ?? '';
  const cat = (params.get('type') ?? '') as Category | '';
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
      .filter((u) => (!civ || u.civs.includes(civ)) && (!cat || categoryOf(u) === cat) && (!s || u.name.toLowerCase().includes(s)))
      .sort((a, b) => {
        const x = val(a), y = val(b);
        return (typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)) * sort.dir;
      });
  }, [civ, cat, q, sort]);

  const th = (key: SortKey, label: string, title?: string) => (
    <th className="sortable" title={title} onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === 'name' || key === 'age' ? 1 : -1 }))}>
      {label}{sort.key === key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
    </th>
  );
  const civName = civById.get(civ)?.name;

  return (
    <div className="page">
      <section className="hero compact">
        <p className="eyebrow">Age of Empires IV</p>
        <h1>Units{civName ? ` · ${civName}` : ''}</h1>
        <p className="lead">Stats come from the wiki. Ranges like 70–95 go from the first tier to the last.</p>
      </section>
      <div className="toolbar">
        <input placeholder="Search units…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search units" />
        <select value={civ} onChange={(e) => set('civ', e.target.value)} aria-label="Civilization">
          <option value="">All civilizations</option>
          {civGroups().map(([g, cs]) => (
            <optgroup key={g} label={g}>{cs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
          ))}
        </select>
        <div className="seg">
          <button className={!cat ? 'active' : ''} onClick={() => set('type', '')}>All</button>
          {CATS.map((c) => <button key={c} className={cat === c ? 'active' : ''} onClick={() => set('type', c)}>{CATEGORY_NAMES[c].replace(' & special', '')}</button>)}
        </div>
        <span className="muted small">{list.length} shown</span>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              {th('name', 'Unit')}
              {th('age', 'Age')}
              {th('cost', 'Cost')}
              {th('hp', 'HP')}
              {th('dmg', 'Attack')}
              {th('armor', 'Armor', 'Melee / ranged armor')}
              {th('range', 'Range')}
              {th('speed', 'Speed')}
              <th>Civs</th>
            </tr>
          </thead>
          <tbody>
            {list.map((u) => {
              const a = mainAttack(u);
              return (
                <tr key={u.id}>
                  <td>
                    <Link to={`/aoe4/units/${u.id}`} className="row-link">
                      <Img src={u.icon} alt={u.name} size={36} className="a4-icon" />
                      <span>{u.name}<div className="muted small">{u.type.join(' · ')}</div></span>
                    </Link>
                  </td>
                  <td><AgeBadge age={u.age} /></td>
                  <td><Cost cost={u.cost} /></td>
                  <td>{range(u.hp)}</td>
                  <td>{a ? <>{range(a.damage)}{a.bonus.length > 0 && <span className="muted small" title={a.bonus.map((b) => `+${at(b.v, 99)} vs ${b.vs.join(', ')}`).join('\n')}> +bonus</span>}</> : '—'}</td>
                  <td>{range(u.armor)} / {range(u.pierceArmor)}</td>
                  <td>{u.attacks.ranged?.range ?? u.attacks.siege?.range ?? '—'}</td>
                  <td>{u.speed ?? '—'}</td>
                  <td className="muted small">{u.civs.length === 1 ? civById.get(u.civs[0])?.name : u.civs.length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
