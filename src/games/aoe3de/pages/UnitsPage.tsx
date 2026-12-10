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

  const civName = civById.get(civ)?.name;

  return (
    <div className="page">
      <div className="a3-pagehead">
        <div>
          <p className="eyebrow">{civName ? `${civName} units` : 'Every unit'}</p>
          <h1>Units</h1>
        </div>
        <span className="muted small">{list.length} units</span>
      </div>
      <div className="seg" role="tablist" aria-label="Role">
        <button className={!role ? 'active' : ''} onClick={() => set('role', '')}>All</button>
        {(Object.keys(ROLE_NAMES) as Role[]).map((r) => <button key={r} className={role === r ? 'active' : ''} onClick={() => set('role', r)}>{ROLE_NAMES[r]}</button>)}
      </div>
      <div className="a3-controls" style={{ marginTop: 14 }}>
        <input type="search" placeholder="Search units" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search units" />
        <select value={civ} onChange={(e) => set('civ', e.target.value)} aria-label="Civilization">
          <option value="">All civilizations</option>
          {civs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={`${sort.key}:${sort.dir}`} onChange={(e) => { const [key, dir] = e.target.value.split(':'); setSort({ key: key as SortKey, dir: Number(dir) as 1 | -1 }); }} aria-label="Sort by">
          <option value="name:1">Sort: Name</option>
          <option value="cost:-1">Sort: Cost</option>
          <option value="hp:-1">Sort: Hit points</option>
          <option value="dmg:-1">Sort: Attack</option>
          <option value="range:-1">Sort: Range</option>
          <option value="speed:-1">Sort: Speed</option>
        </select>
        <label className="check"><input type="checkbox" checked={military} onChange={(e) => setMilitary(e.target.checked)} /> Land military only</label>
      </div>
      <div className="a3-units">
        {list.map((u) => {
          const a = mainAttack(u);
          return (
            <Link key={u.id} to={`/aoe3de/units/${u.id}`} className="a3-unit rv-item">
              <span className="a3-port"><Img src={u.icon} alt="" /></span>
              <div>
                <h3>{u.name}</h3>
                <span className="a3-age">{u.age ?? 'Any age'}{u.civs.length <= 2 ? ` · ${u.civs.map((c) => civById.get(c)?.name).join(', ')}` : ` · ${u.civs.length} civs`}</span>
                <span className="a3-chips">
                  {isLandMilitary(u) && <span className="a3-chip">{ROLE_NAMES[roleOf(u)]}</span>}
                  {u.types.filter((t) => !isLandMilitary(u) || t.toLowerCase() !== ROLE_NAMES[roleOf(u)].toLowerCase()).slice(0, 2).map((t) => <span key={t} className="a3-chip">{t}</span>)}
                </span>
                <span className="a3-meta">
                  <Cost cost={u.cost} />
                  {u.hp != null && <span><b>{u.hp}</b> HP</span>}
                  {a && <span><b>{a.damage}</b> {u.attacks.ranged ? 'ranged' : 'melee'}</span>}
                </span>
              </div>
            </Link>
          );
        })}
        {list.length === 0 && <p className="muted">No units match.</p>}
      </div>
    </div>
  );
}
