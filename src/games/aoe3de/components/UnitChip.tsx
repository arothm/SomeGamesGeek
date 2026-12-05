import { Link } from 'react-router-dom';
import Img from '../../../components/Img';
import type { Unit } from '../types';
import { roleOf, ROLE_NAMES } from '../engine/counters';

export default function UnitChip({ unit, sub }: { unit: Unit; sub?: string }) {
  return (
    <Link to={`/aoe3de/units/${unit.id}`} className="unit-chip">
      <Img src={unit.icon} alt={unit.name} size={44} rounded />
      <span className="unit-chip-text">
        <strong>{unit.name}</strong>
        <small>{sub ?? ROLE_NAMES[roleOf(unit)]}</small>
      </span>
    </Link>
  );
}
