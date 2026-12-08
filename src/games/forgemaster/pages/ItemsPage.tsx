import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ages, ASCENSION_NAMES, gearSubs, items, itemStats, rules, SLOT_NAMES, slots, type Slot } from '../data';
import { AgeTag, Dmg, Hero, Hp, Named } from '../components/Bits';

export default function ItemsPage() {
  const [params, setParams] = useSearchParams();
  const slot = (params.get('slot') ?? '') as Slot | '';
  const age = params.get('age') ?? '';
  const [q, setQ] = useState('');
  const [level, setLevel] = useState(1);
  const [asc, setAsc] = useState(0);
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  };
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items
      .filter((i) => (!slot || i.slot === slot) && (age === '' || i.age === +age) && (!s || i.name.toLowerCase().includes(s)))
      .sort((a, b) => b.age - a.age || slots.indexOf(a.slot) - slots.indexOf(b.slot) || a.name.localeCompare(b.name));
  }, [slot, age, q]);

  return (
    <div className="page">
      <Hero title="Items" lead={`All ${items.length} items you can forge, by age. Each age is ×4 the one before; each item level adds ×1.01 (max level ${rules.itemMaxLevel}, ${rules.itemMaxLevelResearch} with research).`} />
      <div className="toolbar">
        <input placeholder="Search items…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search items" />
        <select value={age} onChange={(e) => set('age', e.target.value)} aria-label="Age">
          <option value="">All ages</option>
          {ages.map((a, i) => <option key={a.id} value={i}>{a.name}</option>)}
        </select>
        <div className="seg">
          <button className={!slot ? 'active' : ''} onClick={() => set('slot', '')}>All</button>
          {slots.map((s) => <button key={s} className={slot === s ? 'active' : ''} onClick={() => set('slot', s)}>{SLOT_NAMES[s]}</button>)}
        </div>
      </div>
      <div className="toolbar">
        <label className="check">Item level <input type="number" min={1} max={rules.itemMaxLevelResearch} value={level} onChange={(e) => setLevel(Math.max(1, Math.min(rules.itemMaxLevelResearch, +e.target.value || 1)))} style={{ width: 80, minWidth: 0 }} /></label>
        <label className="check">Ascension
          <select value={asc} onChange={(e) => setAsc(+e.target.value)}>{ASCENSION_NAMES.map((n, i) => <option key={i} value={i}>{n}</option>)}</select>
        </label>
        <span className="muted small">{list.length} shown</span>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr><th>Item</th><th>Slot</th><th>Age</th><th>Damage</th><th>Health</th><th>Substats</th><th>Weapon</th></tr>
          </thead>
          <tbody>
            {list.map((it) => {
              const s = itemStats(it, level, asc);
              return (
                <tr key={it.id}>
                  <td><Named kind="items" id={it.id} name={it.name} /></td>
                  <td>{SLOT_NAMES[it.slot]}</td>
                  <td><AgeTag age={it.age} /></td>
                  <td><Dmg v={s.damage} /></td>
                  <td><Hp v={s.health} /></td>
                  <td className="muted">{gearSubs(it) || '—'}</td>
                  <td className="small">
                    {it.slot === 'weapon'
                      ? <>{it.kind === 'ranged' ? 'Ranged' : 'Melee'} · windup {it.windup?.toFixed(2)} s{it.flight ? ` · flight ${it.flight.toFixed(2)} s` : ''}</>
                      : <span className="muted">—</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">Melee weapon Damage includes the ×{rules.meleeMultiplier} melee multiplier. Windup is the time from swing to hit; flight is how long a projectile takes at full range.</p>
    </div>
  );
}
