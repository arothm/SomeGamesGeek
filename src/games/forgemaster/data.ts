// Forge Master game data (scraped into data/game.json) and the stat formulas every page shares.
import raw from './data/game.json';
import imageSources from './data/image-sources.json';
import { registerImageSources } from '../../components/Img';

export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'ultimate' | 'mythic' | 'heroic' | 'infinite' | 'eternal';
export type Slot = 'weapon' | 'helmet' | 'armour' | 'gloves' | 'necklace' | 'ring' | 'shoes' | 'belt';

export interface Age { id: string; name: string; damage: number; health: number }
export interface Item {
  id: string; name: string; slot: Slot; age: number; damage: number; health: number;
  kind?: 'melee' | 'ranged'; range?: number; windup?: number; flight?: number;
}
export interface Pet { id: string; name: string; rarity: Rarity; type: 'balanced' | 'damage' | 'health'; damage: number; health: number; damage100: number; health100: number; topUse: number }
export interface Mount { id: string; name: string; rarity: Rarity; damage: number; health: number; damage100: number; health100: number; topUse: number }
export interface SkillLevel { damage: number; health: number; passiveDamage: number; passiveHealth: number }
export interface Skill {
  id: string; name: string; rarity: Rarity; cooldown: number; duration: number;
  kind: 'damage' | 'buff' | 'summon'; description: string; healsOnCast: boolean;
  oneTarget: number; firstCast: number; levels: SkillLevel[];
}
export type SkinSlot = 'helmet' | 'armour' | 'weapon';
/** A cosmetic skin: rolls one of `stats` (Damage % or Health %) between min and max; each level adds `skinStep`. */
export interface Skin { id: string; name: string; slot: SkinSlot; set: string | null; stats: ('damage' | 'health')[]; min: number; max: number; maxLevel: number }
/** Wearing every piece of a set adds its Damage % and Health %. */
export interface SkinSet { id: string; name: string; pieces: string[]; damage: number; health: number }
/** A season's fairy: `stat` goes up for every `per` of `by` you have equipped, by `at1` at level 1 up to `at20` at level 20. */
export interface Fairy { id: string; name: string; stat?: string; by?: string; per?: number; at1?: number; at20?: number }
export interface Substat { id: string; name: string; min: number; max: number; layer: 'add' | 'compound'; affects: string }

interface GameData {
  version: string; scraped: string; ages: Age[]; rarities: Rarity[]; slots: Slot[];
  gearSubCount: number[]; petSubCount: number[]; substats: Substat[];
  items: Item[]; pets: Pet[]; mounts: Mount[]; skills: Skill[]; skins: Skin[]; skinSets: SkinSet[]; skinStep: number; fairies: Fairy[]; fairyEnds: string | null;
  rules: {
    baseDamage: number; baseHealth: number; baseCritDamage: number; meleeMultiplier: number; attackInterval: number;
    tick: number; regenPeriod: number; powerDamage: number; powerHealth: number; arenaSeconds: number;
    hpPerPet: number; hpPerSkill: number; hpForMount: number; itemLevelGrowth: number; itemMaxLevel: number;
    itemMaxLevelResearch: number; ascension: number[]; speedSteps: { interval: number; needs: string }[];
  };
  meta: { topPlayers: number; meleeShare: { melee: number; of: number } | null };
}

export const data = raw as unknown as GameData;
registerImageSources(imageSources);
export const { ages, items, pets, mounts, skills, substats, rules, slots, rarities, skins, skinSets, skinStep, fairies, fairyEnds } = data;

export const itemById = new Map(items.map((i) => [i.id, i]));
export const petById = new Map(pets.map((p) => [p.id, p]));
export const mountById = new Map(mounts.map((m) => [m.id, m]));
export const skillById = new Map(skills.map((s) => [s.id, s]));
export const skinById = new Map(skins.map((s) => [s.id, s]));
export const skinSetById = new Map(skinSets.map((s) => [s.id, s]));
export const SKIN_SLOTS: SkinSlot[] = ['helmet', 'armour', 'weapon'];

/**
 * Tech tree bonuses that count in Arena fights (personal Power and Skills, Pets & Tech trees, and the clan tree).
 * Each multiplies one source in the tech-tree layer: an item's stats, pets, the mount, or skills.
 * Mode-only nodes (clan war, dungeons, missions) are left out.
 */
export const TECH_BONUSES = [
  { id: 'weapon', name: 'Weapon Bonus Damage', group: 'Gear' },
  { id: 'helmet', name: 'Helmet Bonus Health', group: 'Gear' },
  { id: 'armour', name: 'Body Bonus Health', group: 'Gear' },
  { id: 'gloves', name: 'Glove Bonus Damage', group: 'Gear' },
  { id: 'necklace', name: 'Necklace Bonus Damage', group: 'Gear' },
  { id: 'ring', name: 'Ring Bonus Damage', group: 'Gear' },
  { id: 'shoes', name: 'Shoe Bonus Health', group: 'Gear' },
  { id: 'belt', name: 'Belt Bonus Health', group: 'Gear' },
  { id: 'petDamage', name: 'Pet Bonus Damage', group: 'Pets & mount' },
  { id: 'petHealth', name: 'Pet Bonus Health', group: 'Pets & mount' },
  { id: 'mountDamage', name: 'Mount Damage', group: 'Pets & mount' },
  { id: 'mountHealth', name: 'Mount Health', group: 'Pets & mount' },
  { id: 'skillDamage', name: 'Skill Damage (active)', group: 'Skills' },
  { id: 'passiveDamage', name: 'Skill Passive Damage', group: 'Skills' },
  { id: 'passiveHealth', name: 'Skill Passive Health', group: 'Skills' },
] as const;
export type TechId = (typeof TECH_BONUSES)[number]['id'];
/** A skin's bonus: its roll plus one step per level. */
export const skinValue = (roll: number, level: number) => roll + skinStep * level;
export const MAX_FAIRY_LEVEL = 20;
export const fairyById = new Map(fairies.map((f) => [f.id, f]));
/** What one full step of a fairy's stat gives at a level (it grows evenly). */
export const fairyStep = (f: Fairy, level: number) => (f.at1 ?? 0) + ((f.at20 ?? 0) - (f.at1 ?? 0)) * (Math.min(MAX_FAIRY_LEVEL, Math.max(1, level)) - 1) / (MAX_FAIRY_LEVEL - 1);
/** A fairy's bonus: only full steps count. `have` gives the total of a substat. null: no such fairy this season, or no bonus. */
export function fairyBonus(id: string | undefined, level: number, have: (stat: string) => number): { stat: string; value: number } | null {
  const f = id ? fairyById.get(id) : undefined;
  if (!f?.stat || !f.by || !f.per) return null;
  const value = Math.floor(have(f.by) / f.per + 1e-9) * fairyStep(f, level);
  return value > 0 ? { stat: f.stat, value } : null;
}
export const substatById = new Map(substats.map((s) => [s.id, s]));

export const SLOT_NAMES: Record<Slot, string> = {
  weapon: 'Weapon', helmet: 'Helmet', armour: 'Armour', gloves: 'Gloves', necklace: 'Necklace', ring: 'Ring', shoes: 'Shoes', belt: 'Belt',
};
export const RARITY_NAMES: Record<Rarity, string> = {
  common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary', ultimate: 'Ultimate',
  mythic: 'Mythic', heroic: 'Heroic', infinite: 'Infinite', eternal: 'Eternal',
};
export const ASCENSION_NAMES = ['None', 'Mega (1)', 'Ultra (2)', 'Apex (3)'];
export const MAX_PET_LEVEL = 100;
export const MAX_MOUNT_LEVEL = 100;
export const MAX_SKILL_LEVEL = 100;

const ascMult = (asc: number) => rules.ascension[Math.max(0, Math.min(3, asc))] ?? 1;

/** An item's Damage and Health at a level: ×1.01 per level. Melee weapons hit ×1.6 harder. */
export function itemStats(it: Item, level: number, asc = 0) {
  const m = rules.itemLevelGrowth ** (Math.max(1, level) - 1) * ascMult(asc);
  const melee = it.slot === 'weapon' && it.kind === 'melee' ? rules.meleeMultiplier : 1;
  return { damage: it.damage * m * melee, health: it.health * m };
}

/** Growth per level, from the Lv 1 and Lv 100 values (pets ×1.01, mounts ×1.006). */
const growth = (v1: number, v100: number) => (v100 / v1) ** (1 / 99);

export function petStats(p: Pet, level: number, asc = 0) {
  const l = Math.max(1, level) - 1;
  return { damage: p.damage * growth(p.damage, p.damage100) ** l * ascMult(asc), health: p.health * growth(p.health, p.health100) ** l * ascMult(asc) };
}
export function mountStats(m: Mount, level: number, asc = 0) {
  const l = Math.max(1, level) - 1;
  return { damage: m.damage * growth(m.damage, m.damage100) ** l * ascMult(asc), health: m.health * growth(m.health, m.health100) ** l * ascMult(asc) };
}
export function skillAt(s: Skill, level: number, asc = 0): SkillLevel {
  const l = s.levels[Math.max(1, Math.min(s.levels.length, level)) - 1];
  const m = ascMult(asc);
  return { damage: l.damage * m, health: l.health * m, passiveDamage: l.passiveDamage * m, passiveHealth: l.passiveHealth * m };
}

/** How many substats a piece can roll: gear by age, pets and mounts by rarity. */
export const gearSubs = (it: Item) => data.gearSubCount[it.age] ?? 0;
export const rarityIndex = (r: Rarity) => rarities.indexOf(r);
export const petSubs = (r: Rarity) => data.petSubCount[rarityIndex(r)] ?? 0;

/** Time between weapon swings for a total Attack Speed bonus (0.5 = +50%): steps of 0.1 s. */
export function attackInterval(attackSpeed: number) {
  // Matches the published steps: 1.7 s with no bonus, 1.6 s with any, 1.5 s at +7.15% … 0.4 s over +400%.
  const ticks = Math.floor(15 / (1 + Math.max(0, attackSpeed)) + 1e-9) + 2;
  return Math.max(0.4, Math.round(ticks) / 10);
}

/** The first `digits` digits of v (1 to 999), without rounding up. */
const cut = (v: number, digits: number) => {
  const f = 10 ** Math.max(0, digits - (v >= 100 ? 3 : v >= 10 ? 2 : 1));
  return Math.floor(v * f + 1e-6) / f;
};
const SUFFIX = ['', 'k', 'm', 'b', 't', 'q', 'Q', 's', 'S'];
/** 1239567 → "1.23m", the way the game writes big numbers: extra digits are cut off, not rounded. */
export function fmt(n: number, digits = 3): string {
  if (!Number.isFinite(n)) return '—';
  const neg = n < 0;
  let v = Math.abs(n), i = 0;
  while (v >= 1000 && i < SUFFIX.length - 1) { v /= 1000; i++; }
  const s = i === 0 ? (Number.isInteger(v) ? String(v) : v.toFixed(v < 10 ? 2 : 1).replace(/\.?0+$/, '')) : String(cut(v, digits));
  return `${neg ? '−' : ''}${s}${SUFFIX[i]}`;
}
export const pct = (v: number, digits = 1) => `${(v * 100).toFixed(digits).replace(/\.0+$/, '')}%`;

/** Items grouped by age, newest first, for pickers. */
export function itemsBySlot(slot: Slot) {
  return items.filter((i) => i.slot === slot).sort((a, b) => b.age - a.age || a.name.localeCompare(b.name));
}
