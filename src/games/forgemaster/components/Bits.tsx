import type { CSSProperties } from 'react';
import Img from '../../../components/Img';
import { ages, fmt, RARITY_NAMES, type Rarity } from '../data';

export type IconKind = 'items' | 'pets' | 'mounts' | 'skills' | 'ages' | 'slots';

/** A game icon (extracted from the game by scripts/extract-forgemaster-icons.mjs), with an initials fallback. */
export function Icon({ kind, id, alt, size = 32, r, eager }: { kind: IconKind; id: string; alt: string; size?: number; r?: Rarity; eager?: boolean }) {
  return (
    <span className={`fm-icon ${r ? `fm-icon-${r}` : ''}`} style={{ width: size, height: size }}>
      <Img src={`/img/forgemaster/${kind}/${id}.webp`} alt={alt} size={size} eager={eager} />
    </span>
  );
}

/** Icon followed by a bold name, for the first table column. */
export function Named({ kind, id, name, r }: { kind: IconKind; id: string; name: string; r?: Rarity }) {
  return <span className="fm-named"><Icon kind={kind} id={id} alt={name} r={r} /><strong>{name}</strong></span>;
}

export function RarityTag({ r }: { r: Rarity }) {
  return <span className={`fm-r fm-r-${r}`}>{RARITY_NAMES[r]}</span>;
}

export function AgeTag({ age }: { age: number }) {
  const a = ages[age];
  if (!a) return <span className="fm-age">—</span>;
  return <span className="fm-age"><Icon kind="ages" id={a.id} alt="" size={16} />{a.name}</span>;
}

/** Damage and Health, colour-coded, for table cells. */
export function Dmg({ v }: { v: number }) {
  return v ? <span className="fm-num fm-dmg">{fmt(v)}</span> : <span className="muted">—</span>;
}
export function Hp({ v }: { v: number }) {
  return v ? <span className="fm-num fm-hp">{fmt(v)}</span> : <span className="muted">—</span>;
}

export function Hero({ title, lead }: { title: string; lead: string }) {
  return (
    <section className="hero compact center">
      <h1 className="fm-ribbon">{title}</h1>
      <p className="lead" style={{ margin: '0 auto' }}>{lead}</p>
    </section>
  );
}

/** Damage and Health with the game's sword and heart icons. */
export function Vals({ damage, health }: { damage: number; health: number }) {
  return (
    <span className="fm-vals">
      {damage > 0 && <span className="fm-dmg-i" title="Damage">{fmt(damage)}</span>}
      {health > 0 && <span className="fm-hp-i" title="Health">{fmt(health)}</span>}
    </span>
  );
}

/** Rarity filter pills (each in its rarity's colour when chosen). */
export function RarityFilter({ value, onChange, options }: { value: Rarity | ''; onChange: (r: Rarity | '') => void; options: Rarity[] }) {
  return (
    <div className="fm-rars" role="group" aria-label="Rarity">
      <button type="button" className={`fm-rar ${!value ? 'on' : ''}`} onClick={() => onChange('')}>All</button>
      {options.map((r) => (
        <button type="button" key={r} className={`fm-rar ${value === r ? 'on' : ''}`} style={{ '--c': `var(--fm-${r})` } as CSSProperties} onClick={() => onChange(r)}>{RARITY_NAMES[r]}</button>
      ))}
    </div>
  );
}
