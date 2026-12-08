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
    <section className="hero compact">
      <p className="eyebrow">Forge Master</p>
      <h1>{title}</h1>
      <p className="lead">{lead}</p>
    </section>
  );
}
