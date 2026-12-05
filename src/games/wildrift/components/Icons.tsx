import { Link } from 'react-router-dom';
import Img from '../../../components/Img';
import type { Champion, Item, Rune, Spell } from '../types';

export function ChampIcon({ c, size = 48, className = '' }: { c: Champion; size?: number; className?: string }) {
  return <Img src={c.icon} alt={c.name} size={size} className={`wr-champ-icon ${className}`} />;
}

export function ChampChip({ c, sub }: { c: Champion; sub?: string }) {
  return (
    <Link to={`/wildrift/champions/${c.id}`} className="wr-chip">
      <ChampIcon c={c} size={34} />
      <span className="wr-chip-text">
        <strong>{c.name}</strong>
        {sub && <small>{sub}</small>}
      </span>
    </Link>
  );
}

const itemTip = (i: Item) =>
  [i.name + (i.cost ? ` — ${i.cost} gold` : ''), ...i.stats.map((s) => `+${s.value}${s.percent ? '%' : ''} ${s.label}`), ...i.effects.map((e) => `${e.kind}${e.name ? ` – ${e.name}` : ''}: ${e.text}`)].join('\n');

export function ItemIcon({ i, size = 40, label = false }: { i: Item; size?: number; label?: boolean }) {
  return (
    <Link to={`/wildrift/items?item=${i.id}`} className={`wr-item ${label ? 'with-label' : ''}`} title={itemTip(i)}>
      <Img src={i.icon} alt={i.name} size={size} className="wr-item-img" />
      {label && <span>{i.name}</span>}
    </Link>
  );
}

export function RuneIcon({ r, size = 36, label = false }: { r: Rune; size?: number; label?: boolean }) {
  return (
    <span className={`wr-rune ${r.path === 'Keystone' ? 'keystone' : ''} ${label ? 'with-label' : ''}`} title={`${r.name} (${r.path})\n${r.description}`}>
      <Img src={r.icon} alt={r.name} size={size} />
      {label && <span>{r.name}</span>}
    </span>
  );
}

export function SpellIcon({ s, size = 36, label = false }: { s: Spell; size?: number; label?: boolean }) {
  return (
    <span className={`wr-spell ${label ? 'with-label' : ''}`} title={`${s.name}${s.cooldown ? ` (${s.cooldown}s)` : ''}\n${s.effect}`}>
      <Img src={s.icon} alt={s.name} size={size} />
      {label && <span>{s.name}</span>}
    </span>
  );
}

/** Three-pip rating like the in-game champion ratings. */
export function Pips({ value, max = 3 }: { value: number; max?: number }) {
  return (
    <span className="wr-pips" aria-label={`${value} of ${max}`}>
      {Array.from({ length: max }, (_, k) => <i key={k} className={k < value ? 'on' : ''} />)}
    </span>
  );
}

export function PositionBadge({ p }: { p: string }) {
  const short = p.replace(' lane', '');
  return <span className={`wr-pos pos-${short.toLowerCase()}`}>{short}</span>;
}

/** WR-META tier letter (S+ … D), coloured by rank. */
export function TierBadge({ tier, size = 'md' }: { tier: string | null | undefined; size?: 'sm' | 'md' | 'lg' }) {
  if (!tier) return null;
  return <span className={`wr-tier wr-tier-${size} wr-tier-${tier.replace('+', 'p').toLowerCase()}`} title={`WR-META tier ${tier}`}>{tier}</span>;
}

/** Win rate with a colour cue around 50%. */
export function WinRate({ v }: { v: number | null | undefined }) {
  if (v == null) return null;
  return <span className={`wr-winrate ${v >= 51 ? 'hi' : v <= 49 ? 'lo' : ''}`}>{v.toFixed(2)}%</span>;
}
