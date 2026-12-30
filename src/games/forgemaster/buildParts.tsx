// Build helpers shared by My Build, PvP and the build store.
import { useEffect, useState } from 'react';
import { fairyById, fmt, itemsBySlot, mountById, mounts, petById, pets, skillById, skills, skinById, skinSetById, skinSets, slots, type Slot } from './data';
import { emptyBuild, type Build, type SkinPiece, type SubRoll } from './engine/build';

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

/** A build from storage or the server, with any fields added since it was saved. */
export function normalizeBuild(b: Partial<Build> | null | undefined): Build {
  const e = emptyBuild();
  if (!b || typeof b !== 'object') return e;
  const three = <T,>(xs: unknown): (T | null)[] => [0, 1, 2].map((i) => (Array.isArray(xs) ? (xs[i] as T) ?? null : null));
  return {
    ...e, ...b,
    gear: b.gear ?? {}, pets: three(b.pets), skills: three(b.skills), mount: b.mount ?? null, skins: b.skins ?? {}, tech: b.tech ?? {}, fairy: b.fairy && fairyById.has(b.fairy.id) ? b.fairy : null,
    asc: { ...e.asc, ...b.asc }, extra: { ...e.extra, ...b.extra }, screen: { ...e.screen, ...b.screen },
  };
}

/** A new skin piece with its best roll, so the roll field starts filled. */
export const newSkin = (id: string): SkinPiece => {
  const s = skinById.get(id)!;
  return { skin: id, stat: s.stats[0], roll: s.max, level: 0 };
};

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
