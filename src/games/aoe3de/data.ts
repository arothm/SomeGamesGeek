import civsJson from './data/civs.json';
import unitsJson from './data/units.json';
import buildingsJson from './data/buildings.json';
import meta from './data/meta.json';
import imageSources from './data/image-sources.json';
import { registerImageSources } from '../../components/Img';
import type { Building, Civ, Unit } from './types';

export const civs = civsJson as unknown as Civ[];
export const units = unitsJson as unknown as Unit[];
export const buildings = buildingsJson as unknown as Building[];
export { meta };
registerImageSources(imageSources);

export const civById = new Map(civs.map((c) => [c.id, c]));
export const unitById = new Map(units.map((u) => [u.id, u]));
export const buildingById = new Map(buildings.map((b) => [b.id, b]));

export const CIV_GROUPS = ['European', 'Native American', 'Asian', 'African', 'Federal American'] as const;

export const AGES = ['Exploration', 'Commerce', 'Fortress', 'Industrial', 'Imperial'] as const;
/** The age a civ gets a unit in (some civs get it earlier or later than the default). */
export const unitAge = (u: Pick<Unit, 'age' | 'ageByCiv'>, civId?: string) =>
  (civId && u.ageByCiv?.[civId]) || u.age;

export const ageNumber = (age?: string) => {
  const i = AGES.findIndex((a) => age?.startsWith(a));
  return i === -1 ? undefined : i + 1;
};

const NON_COMBAT = ['Villager', 'Ship', 'Warship', 'Fishing ship', 'Healing unit', 'Construction wagon', 'Herded animal', 'Economic', 'Hero', 'Cattle', 'Transport'];
export const isLandMilitary = (u: Unit) =>
  !u.types.some((t) => NON_COMBAT.includes(t)) &&
  !!(u.attacks.hand || u.attacks.ranged) &&
  !/spy|petard|priest|imam|missionary|ram$|mantlet|explorer|scout|war-chief|surgeon|wagon/i.test(u.id);

export const totalCost = (u: Pick<Unit, 'cost'>) =>
  (u.cost.food ?? 0) + (u.cost.wood ?? 0) + (u.cost.coin ?? 0) + (u.cost.influence ?? 0);

export const wikiUrl = (title: string) =>
  'https://ageofempires.fandom.com/wiki/' + encodeURIComponent(title.replace(/ /g, '_'));
