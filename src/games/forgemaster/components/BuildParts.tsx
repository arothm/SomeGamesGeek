// Pieces of the build editor, shared by My Build and Build Compare.
import { useEffect, useMemo, useState } from 'react';
import {
  ages, fmt, itemsBySlot, pct, petById, pets, RARITY_NAMES, rarities, skillAt,
  skillById, skills, skinById, skins, skinSetById, skinSets, skinValue, SLOT_NAMES, slots, substats, substatById, mountById, mounts,
  type Item, type Rarity, type SkinSlot, type Slot,
} from '../data';
import { emptyBuild, type Build, type SkinPiece, type Stats, type SubRoll } from '../engine/build';
import IconPicker from './IconPicker';

/** "1.5m", "2,000", "3b" → number. */
export function parseNum(s: string): number | null {
  const m = s.trim().replace(/,/g, '').match(/^(-?[\d.]+)\s*([kmbtqQ])?$/);
  if (!m) return null;
  const mult = { k: 1e3, m: 1e6, b: 1e9, t: 1e12, q: 1e15, Q: 1e18 }[m[2] as 'k'] ?? 1;
  const v = +m[1] * mult;
  return Number.isFinite(v) ? v : null;
}

export function NumText({ value, onChange, placeholder, label }: { value: number | null; onChange: (v: number | null) => void; placeholder?: string; label: string }) {
  const [text, setText] = useState(value == null ? '' : fmt(value, 4));
  useEffect(() => { if (value == null) setText(''); }, [value]);
  return (
    <input
      aria-label={label} placeholder={placeholder} value={text}
      onChange={(e) => {
        setText(e.target.value);
        if (!e.target.value.trim()) onChange(null);
        else { const v = parseNum(e.target.value); if (v != null) onChange(v); }
      }}
    />
  );
}

export const clampLevel = (v: number, max: number) => Math.max(1, Math.min(max, Math.round(v) || 1));

export function LevelInput({ value, max, onChange, label }: { value: number; max: number; onChange: (v: number) => void; label: string }) {
  return <input type="number" min={1} max={max} value={value} aria-label={label} title={`Level (1–${max})`} onChange={(e) => onChange(clampLevel(+e.target.value, max))} />;
}

/** Substat lines of one piece: no stat twice, and Melee and Ranged Damage never together. */
export function SubsEditor({ subs, count, onChange, label }: { subs: SubRoll[]; count: number; onChange: (s: SubRoll[]) => void; label: string }) {
  if (!count) return null;
  const rows = Array.from({ length: count }, (_, i) => subs[i] ?? { stat: '', value: 0 });
  const set = (i: number, r: SubRoll) => {
    const next = [...rows];
    next[i] = r;
    onChange(next.filter((x) => x.stat));
  };
  return (
    <div className="fm-row-sub">
      {rows.map((r, i) => {
        const others = rows.filter((_, j) => j !== i).map((x) => x.stat);
        const sub = substatById.get(r.stat);
        return (
          <div key={i} className="fm-subs">
            <select value={r.stat} aria-label={`${label} substat ${i + 1}`} onChange={(e) => {
              const s = substatById.get(e.target.value);
              set(i, { stat: e.target.value, value: s ? Math.min(r.value || s.max, s.max) : 0 });
            }}>
              <option value="">No substat</option>
              {substats
                .filter((s) => !others.includes(s.id) && !(s.id === 'melee-damage' && others.includes('ranged-damage')) && !(s.id === 'ranged-damage' && others.includes('melee-damage')))
                .map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <input
              type="number" step="0.01" disabled={!sub} aria-label={`${label} substat ${i + 1} value in percent`}
              title={sub ? `${sub.name}: ${sub.min * 100}–${sub.max * 100}%` : ''}
              value={sub ? +(r.value * 100).toFixed(2) : ''}
              placeholder="%"
              onChange={(e) => sub && set(i, { ...r, value: Math.max(0, Math.min(sub.max, (+e.target.value || 0) / 100)) })}
            />
          </div>
        );
      })}
    </div>
  );
}

export const byRarity = <T extends { rarity: Rarity; name: string }>(xs: T[]) =>
  rarities.slice().reverse().map((r) => [r, xs.filter((x) => x.rarity === r).sort((a, b) => a.name.localeCompare(b.name))] as const).filter(([, l]) => l.length);

export function ItemSelect({ slot, value, onChange }: { slot: Slot | null; value: string; onChange: (id: string) => void }) {
  const groups = useMemo(() => {
    const opt = (it: Item) => ({ id: it.id, name: it.name, kind: 'items' as const, detail: [slot ? '' : ages[it.age].name, it.kind ?? ''].filter(Boolean).join(' · ') });
    return slot
      ? ages.map((a, i) => ({ label: a.name, options: itemsBySlot(slot).filter((x) => x.age === i).map(opt) })).reverse().filter((g) => g.options.length)
      : slots.map((s) => ({ label: SLOT_NAMES[s], options: itemsBySlot(s).map(opt) }));
  }, [slot]);
  return (
    <IconPicker
      value={value} onChange={onChange} groups={groups} label={slot ? `${SLOT_NAMES[slot]} item` : 'Item'}
      empty={slot ? 'Empty' : 'Choose an item…'} emptyIcon={slot ? { kind: 'slots', id: slot } : undefined} required={!slot}
    />
  );
}

export function PieceSelect<T extends { id: string; name: string; rarity: Rarity }>({ list, kind, value, onChange, label, empty, required }: { list: T[]; kind: 'pets' | 'mounts' | 'skills'; value: string; onChange: (id: string) => void; label: string; empty: string; required?: boolean }) {
  const groups = useMemo(
    () => byRarity(list).map(([r, l]) => ({ label: RARITY_NAMES[r], options: l.map((x) => ({ id: x.id, name: x.name, kind, rarity: x.rarity })) })),
    [list, kind],
  );
  return <IconPicker value={value} onChange={onChange} groups={groups} label={label} empty={empty} required={required} />;
}

/** A build from storage or the server, with any fields added since it was saved. */
export function normalizeBuild(b: Partial<Build> | null | undefined): Build {
  const e = emptyBuild();
  if (!b || typeof b !== 'object') return e;
  const three = <T,>(xs: unknown): (T | null)[] => [0, 1, 2].map((i) => (Array.isArray(xs) ? (xs[i] as T) ?? null : null));
  return {
    ...e, ...b,
    gear: b.gear ?? {}, pets: three(b.pets), skills: three(b.skills), mount: b.mount ?? null, skins: b.skins ?? {}, tech: b.tech ?? {},
    asc: { ...e.asc, ...b.asc }, extra: { ...e.extra, ...b.extra }, screen: { ...e.screen, ...b.screen },
  };
}

export const STAT_NAMES = { damage: 'Damage', health: 'Health' } as const;

export function SkinSelect({ slot, value, onChange, empty, required }: { slot: SkinSlot | null; value: string; onChange: (id: string) => void; empty: string; required?: boolean }) {
  const groups = useMemo(() => {
    const list = skins.filter((s) => !slot || s.slot === slot);
    const opt = (s: (typeof skins)[number]) => ({ id: s.id, name: s.name, detail: slot ? undefined : SLOT_NAMES[s.slot] });
    return [
      ...skinSets.map((set) => ({ label: set.name, options: list.filter((s) => s.set === set.id).map(opt) })),
      { label: 'No set', options: list.filter((s) => !s.set).sort((a, b) => a.name.localeCompare(b.name)).map(opt) },
    ].filter((g) => g.options.length);
  }, [slot]);
  return <IconPicker value={value} onChange={onChange} groups={groups} label={slot ? `${SLOT_NAMES[slot]} skin` : 'Skin'} empty={empty} required={required} />;
}

/** A new skin piece with its best roll, so the roll field starts filled. */
export const newSkin = (id: string): SkinPiece => {
  const s = skinById.get(id)!;
  return { skin: id, stat: s.stats[0], roll: s.max, level: 0 };
};

/** Stat, roll and level of a worn skin. */
export function SkinFields({ piece, onChange, label }: { piece: SkinPiece; onChange: (p: SkinPiece) => void; label: string }) {
  const s = skinById.get(piece.skin);
  if (!s) return null;
  const fixed = s.min === s.max;
  return (
    <div className="fm-subs fm-skin-fields">
      <select value={piece.stat} aria-label={`${label} stat`} disabled={s.stats.length < 2} onChange={(e) => onChange({ ...piece, stat: e.target.value as SkinPiece['stat'] })}>
        {s.stats.map((k) => <option key={k} value={k}>{STAT_NAMES[k]} %</option>)}
      </select>
      <input
        type="number" step="0.1" min={s.min * 100} max={s.max * 100} disabled={fixed} aria-label={`${label} roll in percent`}
        title={fixed ? 'Fixed' : `Roll: ${s.min * 100}–${s.max * 100}%`} value={+(piece.roll * 100).toFixed(2)}
        onChange={(e) => onChange({ ...piece, roll: Math.max(s.min, Math.min(s.max, (+e.target.value || 0) / 100)) })}
      />
      {s.maxLevel > 0 && (
        <select value={piece.level} aria-label={`${label} level`} onChange={(e) => onChange({ ...piece, level: +e.target.value })}>
          {Array.from({ length: s.maxLevel + 1 }, (_, i) => <option key={i} value={i}>Level {i}</option>)}
        </select>
      )}
    </div>
  );
}

export const skinLine = (p: SkinPiece) => <span className={p.stat === 'damage' ? 'fm-dmg' : 'fm-hp'}>+{pct(skinValue(p.roll, p.level))} {STAT_NAMES[p.stat]}</span>;

export const partLine = (d: number, h: number) => (
  <>{d > 0 && <span className="fm-dmg fm-num">{fmt(d)} Damage</span>}{d > 0 && h > 0 && ' · '}{h > 0 && <span className="fm-hp fm-num">{fmt(h)} Health</span>}</>
);

export function skillLine(id: string, level: number, asc: number) {
  const s = skillById.get(id)!;
  const l = skillAt(s, level, asc);
  const what = s.kind === 'damage' ? <><span className="fm-dmg fm-num">{fmt(l.damage)}</span> every {s.cooldown} s</>
    : s.kind === 'summon' ? <><span className="fm-dmg fm-num">{fmt(l.damage)}</span> a shot for {s.duration} s</>
    : <>+{l.damage > 0 && <span className="fm-dmg fm-num">{fmt(l.damage)} Damage</span>}{l.damage > 0 && l.health > 0 && ' & '}{l.health > 0 && <span className="fm-hp fm-num">{fmt(l.health)} Health</span>} for {s.duration} s</>;
  return <>{what} · passive {partLine(l.passiveDamage, l.passiveHealth)}</>;
}

export const partPct = (d: number, h: number) => (
  <>{d > 0 && <span className="fm-dmg">+{pct(d)} Damage</span>}{d > 0 && h > 0 && ' · '}{h > 0 && <span className="fm-hp">+{pct(h)} Health</span>}</>
);

export function StatsSummary({ s }: { s: Stats }) {
  return (
    <dl className="fm-kv">
      <dt>Damage</dt><dd className="fm-dmg fm-num">{fmt(s.damage)}</dd>
      <dt>Health</dt><dd className="fm-hp fm-num">{fmt(s.health)}</dd>
      <dt>Power</dt><dd className="fm-num">{fmt(s.power)}</dd>
      <dt>Weapon</dt><dd>{s.weapon ? `${s.weapon.name} (${s.melee ? 'melee' : 'ranged'})` : <span className="muted">none</span>}</dd>
      <dt>Hits every</dt><dd>{s.interval.toFixed(1)} s <span className="muted">(+{pct(s.attackSpeed)} Attack Speed)</span></dd>
      <dt>Crits</dt><dd>{pct(s.critChance)} for +{pct(s.critDamage, 0)}</dd>
      {s.doubleChance > 0 && <><dt>Double hit</dt><dd>{pct(s.doubleChance)}</dd></>}
      {s.blockChance > 0 && <><dt>Block</dt><dd>{pct(s.blockChance)}</dd></>}
      {s.lifesteal > 0 && <><dt>Lifesteal</dt><dd>{pct(s.lifesteal)}</dd></>}
      {s.regen > 0 && <><dt>Health Regen</dt><dd>{pct(s.regen)} a second</dd></>}
      {(s.skinBonus.damage > 0 || s.skinBonus.health > 0) && (
        <><dt>Skins</dt><dd>{partPct(s.skinBonus.damage, s.skinBonus.health)}{s.skinBonus.set && <span className="muted"> · full {s.skinBonus.set.name}</span>}</dd></>
      )}
      {s.calibrated && <><dt>Other sources</dt><dd className="muted">{partLine(s.calibrated.damage, s.calibrated.health)}</dd></>}
    </dl>
  );
}

/** A mid-game example so the tool can be tried without typing a whole build. */
export function exampleBuild(): Build {
  const b = emptyBuild();
  const pick = (slot: Slot, age: number, kind?: 'melee') => itemsBySlot(slot).find((i) => i.age === age && (!kind || i.kind === kind) && !(i.damage && i.health));
  const subsFor: Partial<Record<Slot, SubRoll[]>> = {
    weapon: [{ stat: 'critical-damage', value: 0.45 }, { stat: 'melee-damage', value: 0.22 }],
    helmet: [{ stat: 'lifesteal', value: 0.12 }, { stat: 'health', value: 0.08 }],
    armour: [{ stat: 'attack-speed', value: 0.18 }, { stat: 'critical-chance', value: 0.07 }],
    gloves: [{ stat: 'critical-chance', value: 0.09 }, { stat: 'damage', value: 0.06 }],
    necklace: [{ stat: 'critical-damage', value: 0.3 }, { stat: 'double-chance', value: 0.08 }],
    ring: [{ stat: 'attack-speed', value: 0.21 }, { stat: 'lifesteal', value: 0.09 }],
    shoes: [{ stat: 'health-regen', value: 0.02 }, { stat: 'block-chance', value: 0.03 }],
    belt: [{ stat: 'skill-damage', value: 0.12 }, { stat: 'damage', value: 0.05 }],
  };
  for (const slot of slots) {
    const it = pick(slot, 8, slot === 'weapon' ? 'melee' : undefined);
    if (it) b.gear[slot] = { item: it.id, level: 30 + slots.indexOf(slot) * 3, subs: subsFor[slot] ?? [] };
  }
  const has = (id: string) => (petById.has(id) ? id : pets[pets.length - 1].id);
  b.pets = [
    { pet: has('genie'), level: 12, subs: [{ stat: 'critical-chance', value: 0.06 }, { stat: 'lifesteal', value: 0.1 }] },
    { pet: has('spectral-tiger'), level: 8, subs: [{ stat: 'attack-speed', value: 0.15 }, { stat: 'damage', value: 0.07 }] },
    { pet: has('kitsune'), level: 20, subs: [{ stat: 'critical-damage', value: 0.25 }, { stat: 'health', value: 0.06 }] },
  ];
  b.mount = { mount: mountById.has('hover-disk') ? 'hover-disk' : mounts[0].id, level: 15, subs: [{ stat: 'attack-speed', value: 0.12 }, { stat: 'critical-chance', value: 0.05 }] };
  b.skills = [
    { skill: skillById.has('drone') ? 'drone' : skills[0].id, level: 6 },
    { skill: skillById.has('strafe-run') ? 'strafe-run' : skills[1].id, level: 5 },
    { skill: skillById.has('higher-morale') ? 'higher-morale' : skills[2].id, level: 4 },
  ];
  const set = skinSetById.get('knight-set') ?? skinSets[0];
  if (set) {
    b.skins = {};
    set.pieces.forEach((id, i) => {
      const s = skinById.get(id);
      if (s) b.skins![s.slot] = { skin: id, stat: i === 1 ? 'health' : 'damage', roll: s.max - 0.01 * (i + 2), level: Math.min(s.maxLevel, i + 1) };
    });
  }
  return b;
}
