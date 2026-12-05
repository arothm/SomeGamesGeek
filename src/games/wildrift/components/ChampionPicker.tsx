import { useMemo, useState } from 'react';
import { champions, POSITIONS } from '../data';
import type { Position } from '../types';
import { ChampIcon } from './Icons';

interface Props {
  label: string;
  value: string | undefined;
  onChange: (id: string) => void;
  exclude?: string;
  accent?: 'blue' | 'red';
}

export default function ChampionPicker({ label, value, onChange, accent = 'blue' }: Props) {
  const [q, setQ] = useState('');
  const [pos, setPos] = useState<Position | ''>('');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return champions.filter((c) => (!s || c.name.toLowerCase().includes(s)) && (!pos || c.positions.includes(pos)));
  }, [q, pos]);
  return (
    <div className={`wr-picker side-${accent}`}>
      <div className="wr-picker-head">
        <span className="wr-picker-label">{label}</span>
        <input placeholder="Search champion…" value={q} onChange={(e) => setQ(e.target.value)} aria-label={`${label}: search`} />
      </div>
      <div className="wr-pos-filter">
        <button className={!pos ? 'active' : ''} onClick={() => setPos('')}>All</button>
        {POSITIONS.map((p) => (
          <button key={p.id} className={pos === p.id ? 'active' : ''} onClick={() => setPos(p.id)}>{p.short}</button>
        ))}
      </div>
      <div className="wr-picker-grid">
        {list.map((c) => (
          <button key={c.id} className={`wr-pick ${value === c.id ? 'selected' : ''}`} onClick={() => onChange(c.id)} title={c.name}>
            <ChampIcon c={c} size={52} />
            <span>{c.name}</span>
          </button>
        ))}
        {!list.length && <p className="muted small">No champion matches.</p>}
      </div>
    </div>
  );
}
