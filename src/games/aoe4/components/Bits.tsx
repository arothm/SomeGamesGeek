import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Img from '../../../components/Img';
import { AGE_ROMAN, ageName, categoryOf, CATEGORY_NAMES, civGroups } from '../data';
import type { Civ, Cost as CostT, Unit } from '../types';

const RES: Record<string, { icon: string; label: string }> = {
  food: { icon: '🍖', label: 'Food' },
  wood: { icon: '🪵', label: 'Wood' },
  gold: { icon: '🪙', label: 'Gold' },
  stone: { icon: '🪨', label: 'Stone' },
  oliveoil: { icon: '🫒', label: 'Olive oil' },
};

export function Cost({ cost }: { cost: CostT }) {
  const entries = Object.entries(cost).filter(([k, v]) => v && RES[k]);
  if (!entries.length) return <span className="muted">—</span>;
  return (
    <span className="cost">
      {entries.map(([k, v]) => <span key={k} title={RES[k].label}>{RES[k].icon} {v}</span>)}
    </span>
  );
}

/** Roman-numeral age badge, like the game's age icons. */
export function AgeBadge({ age }: { age?: number }) {
  if (!age) return <span className="muted">—</span>;
  return <span className={`a4-age a4-age-${age}`} title={ageName(age)}><span>{AGE_ROMAN[age - 1]}</span></span>;
}

export function UnitChip({ unit, sub }: { unit: Unit; sub?: ReactNode }) {
  return (
    <Link to={`/aoe4/units/${unit.id}`} className="unit-chip">
      <Img src={unit.icon} alt={unit.name} size={44} className="a4-icon" />
      <span className="unit-chip-text">
        <strong>{unit.name}</strong>
        <small>{sub ?? unit.type[0] ?? CATEGORY_NAMES[categoryOf(unit)]}</small>
      </span>
    </Link>
  );
}

export function CivLink({ civ, small }: { civ: Civ; small?: boolean }) {
  return (
    <Link to={`/aoe4/civs/${civ.id}`} className="flag-link">
      <Img src={civ.flag} alt={civ.name} className={small ? 'a4-crest-xs' : 'a4-crest-sm'} />
      {civ.name}
    </Link>
  );
}

/** Civ grid for the 1v1 advisor, grouped like the civ list. */
export function CivPicker({ value, onChange, label }: { value?: string; onChange: (id: string) => void; label: string }) {
  return (
    <div className="civ-picker">
      <div className="civ-picker-label">{label}</div>
      {civGroups().map(([g, list]) => (
        <div key={g} className="civ-picker-group">
          <div className="civ-picker-group-name">{g}</div>
          <div className="civ-picker-grid">
            {list.map((c) => (
              <button key={c.id} type="button" className={`civ-chip ${value === c.id ? 'selected' : ''}`} onClick={() => onChange(c.id)} title={c.name}>
                <Img src={c.flag} alt={c.name} className="a4-crest-xs" />
                <span>{c.name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
