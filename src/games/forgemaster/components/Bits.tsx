import { ages, fmt, RARITY_NAMES, type Rarity } from '../data';

export function RarityTag({ r }: { r: Rarity }) {
  return <span className={`fm-r fm-r-${r}`}>{RARITY_NAMES[r]}</span>;
}

export function AgeTag({ age }: { age: number }) {
  return <span className="fm-age">{ages[age]?.name ?? '—'}</span>;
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
