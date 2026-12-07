import civsJson from './data/civs.json';
import unitsJson from './data/units.json';
import buildingsJson from './data/buildings.json';
import techsJson from './data/techs.json';
import meta from './data/meta.json';
import imageSources from './data/image-sources.json';
import { registerImageSources } from '../../components/Img';
import type { Building, Civ, Cost, Tech, Tiered, Unit } from './types';

export const civs = civsJson as unknown as Civ[];
export const units = unitsJson as unknown as Unit[];
export const buildings = buildingsJson as unknown as Building[];
export const techs = techsJson as unknown as Tech[];
export { meta };
registerImageSources(imageSources);

export const civById = new Map(civs.map((c) => [c.id, c]));
export const unitById = new Map(units.map((u) => [u.id, u]));
export const buildingById = new Map(buildings.map((b) => [b.id, b]));
export const techById = new Map(techs.map((t) => [t.id, t]));

export const AGES = ['Dark Age', 'Feudal Age', 'Castle Age', 'Imperial Age'] as const;
export const AGE_ROMAN = ['I', 'II', 'III', 'IV'] as const;
export const ageName = (a?: number) => (a ? AGES[a - 1] : undefined);

/** Base-game civs first, then each expansion in release order. */
export const EXPANSIONS = ['Age of Empires IV', 'Anniversary Edition', 'The Sultans Ascend', 'Knights of Cross and Rose', 'Dynasties of the East', "Yue Fei's Legacy", 'Raiders of the North'];
export const expansionRank = (e: string) => {
  const i = EXPANSIONS.findIndex((x) => e.includes(x) || x.includes(e));
  return i === -1 ? 99 : i;
};
export const civGroups = () => {
  const groups = new Map<string, Civ[]>();
  for (const c of [...civs].sort((a, b) => expansionRank(a.expansion) - expansionRank(b.expansion) || a.name.localeCompare(b.name))) {
    const g = c.expansion === 'Age of Empires IV' ? 'Original civilizations' : c.expansion.replace(/^Age of Empires IV:\s*/, '');
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(c);
  }
  return [...groups];
};

/** Unit categories, from the wiki's unit types. */
export type Category = 'infantry' | 'ranged' | 'cavalry' | 'siege' | 'religious' | 'naval' | 'economic' | 'hero';
export const CATEGORY_NAMES: Record<Category, string> = {
  infantry: 'Melee infantry',
  ranged: 'Ranged infantry',
  cavalry: 'Cavalry',
  siege: 'Siege',
  religious: 'Religious',
  naval: 'Naval',
  economic: 'Economic',
  hero: 'Heroes & special',
};
export function categoryOf(u: Unit): Category {
  const c = new Set(u.classes);
  if (c.has('ship')) return 'naval';
  if (c.has('worker') || c.has('civilian') || c.has('trader') || c.has('trade')) return 'economic';
  if ((u.limit === 1 || !u.cost || !Object.keys(u.cost).length) && (c.has('cavalry') || c.has('infantry'))) return 'hero';
  if (c.has('religious') || c.has('monk')) return 'religious';
  if (c.has('siege')) return 'siege';
  if (c.has('cavalry') || c.has('elephant') || c.has('camel')) return 'cavalry';
  if (c.has('ranged')) return 'ranged';
  if (c.has('infantry') || c.has('melee')) return 'infantry';
  return 'hero';
}
/** Land units that fight in a field army: the pool the 1v1 advisor picks from. */
/** The age a civ gets a unit in. */
export const ageFor = (u: Unit, civId?: string) => (civId && u.ageByCiv?.[civId]) || u.age;

const civUnits = new Map<string, Unit>();
/** The unit as one civ trains it: that civ's price, batch and train time where the wiki lists them apart. */
export function forCiv(u: Unit, civId: string): Unit {
  if (!u.costByCiv?.[civId] && !u.batchByCiv?.[civId] && !u.trainTimeByCiv?.[civId]) return u;
  const key = u.id + '@' + civId;
  if (!civUnits.has(key)) {
    civUnits.set(key, {
      ...u,
      cost: u.costByCiv?.[civId] ?? u.cost,
      batch: u.batchByCiv?.[civId] ?? u.batch,
      trainTime: u.trainTimeByCiv?.[civId] ?? u.trainTime,
    });
  }
  return civUnits.get(key)!;
}

/** Units that appear on their own (militia spawned at a landmark, summons) instead of being trained. */
export const isSpawned = (u: Unit) => !!u.trainedAt?.some((b) => /spawn|summon|levy|event/i.test(b));
/** Scouts and specialists (spies, assassins) that never make up an army. */
const SPECIALIST = /^shinobi(-|$)/;
export const isFieldArmy = (u: Unit) =>
  ['infantry', 'ranged', 'cavalry', 'siege'].includes(categoryOf(u)) && !!(u.attacks.melee || u.attacks.ranged || u.attacks.siege) &&
  !isSpawned(u) && !u.classes.includes('scout') && !SPECIALIST.test(u.id);

/** A tier-dependent stat at tier index i (clamped). */
export const at = (v: Tiered | undefined, i: number): number | undefined => (Array.isArray(v) ? v[Math.min(i, v.length - 1)] : v);
/** Stat range for display: "70–95" or "70". */
export const range = (v: Tiered | undefined, suffix = '') => {
  if (v == null) return '—';
  if (!Array.isArray(v)) return `${v}${suffix}`;
  const lo = Math.min(...v), hi = Math.max(...v);
  return lo === hi ? `${lo}${suffix}` : `${lo}–${hi}${suffix}`;
};

/** The tier a unit is fielded at in an age: tier 0 in its earliest age, one more per age after, or the age-named tier. */
export function tierAt(u: Unit, age: number): number {
  if (!u.tiers.length) return 0;
  if (u.tiers.every((t) => / Age$/.test(t))) {
    let idx = 0;
    u.tiers.forEach((t, i) => { if (AGES.indexOf(t as (typeof AGES)[number]) + 1 <= age) idx = i; });
    return idx;
  }
  // An "Early"/"Vanguard" first tier is the version some civ gets an age before everyone else.
  let base = u.minAge ?? u.age ?? age;
  if (/^(Early|Vanguard)$/.test(u.tiers[0]) && base === (u.age ?? base)) base -= 1;
  return Math.max(0, Math.min(u.tiers.length - 1, age - base));
}

export const totalCost = (c: Cost) => (c.food ?? 0) + (c.wood ?? 0) + (c.gold ?? 0) + (c.stone ?? 0) + (c.oliveoil ?? 0);

export const wikiUrl = (title: string) => 'https://ageofempires.fandom.com/wiki/' + encodeURIComponent(title.replace(/ /g, '_'));
