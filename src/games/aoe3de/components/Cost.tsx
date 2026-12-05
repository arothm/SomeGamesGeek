import type { Unit } from '../types';

const ICON: Record<string, string> = { food: '🍖', wood: '🪵', coin: '🪙', influence: '✨', export: '📦' };

export default function Cost({ cost }: { cost: Unit['cost'] }) {
  const entries = Object.entries(cost).filter(([k, v]) => v && ICON[k]);
  if (!entries.length) return <span className="muted">—</span>;
  return (
    <span className="cost">
      {entries.map(([k, v]) => (
        <span key={k} title={k}>{ICON[k]} {v}</span>
      ))}
    </span>
  );
}
