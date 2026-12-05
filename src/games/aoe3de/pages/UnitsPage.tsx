import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Img from '../../../components/Img';
import { civById, civs, isLandMilitary, totalCost, units } from '../data';
import { roleOf, ROLE_NAMES, type Role } from '../engine/counters';
import Cost from '../components/Cost';
import type { Unit } from '../types';

type SortKey = 'name' | 'cost' | 'hp' | 'dmg' | 'range' | 'speed';

const mainAttack = (u: Unit) => u.attacks.ranged ?? u.attacks.hand;

export default function UnitsPage() {
  const [params, setParams] = useSearchParams();
  const civ = params.get('civ') ?? '';
  const role = (params.get('role') ?? '') as Role | '';
  const [q, setQ] = useState('');
  const [military, setMilitary] = useState(true);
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
        case 'cost': return totalCost(u);
        case 'hp': return u.hp ?? 0;
        case 'dmg': return mainAttack(u)?.damage ?? 0;
        case 'range': return u.attacks.ranged?.range ?? 0;
        case 'speed': return u.speed ?? 0;
      }
    };
    return units
      .filter((u) => (!civ || u.civs.includes(civ)) && (!military || isLandMilitary(u)) && (!role || (isLandMilitary(u) && roleOf(u) === role)))
      .filter((u) => !q || u.name.toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => {
        const x = val(a), y = val(b);
        return (typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)) * sort.dir;
      });
  }, [civ, role, q, military, sort]);

  const th = (key: SortKey, label: string) => (
    <th className="sortable" onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === 'name' ? 1 : -1 }))}>
      {label}{sort.key === key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
    </th>
  );

  return (
    <div className="page">
      <h1>Units</h1>
      <div className="toolbar">
        <input placeholder="Search units…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={civ} onChange={(e) => set('civ', e.target.value)}>
          <option value="">All civilizations</option>
          {civs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={role} onChange={(e) => set('role', e.target.value)}>
          <option value="">All roles</option>
          {(Object.keys(ROLE_NAMES) as Role[]).map((r) => <option key={r} value={r}>{ROLE_NAMES[r]}</option>)}
        </select>
        <label className="check"><input type="checkbox" checked={military} onChange={(e) => setMilitary(e.target.checked)} /> Land military only</label>
        <span className="muted small">{list.length} units</span>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>{th('name', 'Unit')}<th>Role</th><th>Age</th>{th('cost', 'Cost')}{th('hp', 'HP')}{th('dmg', 'Attack')}{th('range', 'Range')}{th('speed', 'Speed')}<th>Civilizations</th></tr>
          </thead>
          <tbody>
            {list.map((u) => (
              <tr key={u.id}>
                <td><Link to={`/aoe3de/units/${u.id}`} className="row-link"><Img src={u.icon} alt={u.name} size={32} rounded /> {u.name}</Link></td>
                <td className="small">{isLandMilitary(u) ? ROLE_NAMES[roleOf(u)] : <span className="muted">—</span>}</td>
                <td className="small muted">{u.age?.replace(' Age', '') ?? '—'}</td>
                <td><Cost cost={u.cost} /></td>
                <td>{u.hp ?? '—'}</td>
                <td>{mainAttack(u)?.damage ?? '—'}</td>
                <td>{u.attacks.ranged?.range ?? '—'}</td>
                <td>{u.speed ?? '—'}</td>
                <td className="small muted">{u.civs.length > 4 ? `${u.civs.length} civs` : u.civs.map((c) => civById.get(c)?.name).join(', ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
