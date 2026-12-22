import civsJson from './data/civs.json';
import unitsJson from './data/units.json';
import buildingsJson from './data/buildings.json';
import techsJson from './data/techs.json';
import meta from './data/meta.json';
import imageSources from './data/image-sources.json';
import { registerImageSources } from '../../components/Img';

// --- Types -----------------------------------------------------------------------------------------

export type Resource = 'food' | 'wood' | 'gold' | 'stone';
export type Cost = Partial<Record<Resource, number>>;
/** 1 Dark, 2 Feudal, 3 Castle, 4 Imperial. */
export type Age = 1 | 2 | 3 | 4;

/** One part of an attack. `melee` and `pierce` are the base damage; every other class is a bonus against units of that class. */
export interface Attack { cls: string; v: number }

/** What a unit or building fights with. */
export interface Combat {
  hp: number;
  /** The base attack shown in the game; absent for things that do not attack. */
  attack?: number;
  attackType?: 'melee' | 'pierce';
  /** Every part of the attack, the base first. A negative bonus is a real one: it does less to that class. */
  attacks: Attack[];
  armor: number;
  pierceArmor: number;
  /** Armour per special class. Only units that carry a class take bonus damage against it. */
  armors: Record<string, number>;
  /** Absent = melee. */
  range?: number;
  minRange?: number;
  /** Seconds between attacks. */
  reload?: number;
  /** Seconds from the start of the attack to the hit or the shot. */
  attackDelay?: number;
  /** % of shots that go where they are aimed. */
  accuracy?: number;
  projectileSpeed?: number;
  /** Shots per attack, when more than one. */
  projectiles?: number;
  /** Shots with a full garrison. */
  maxProjectiles?: number;
  /** What each shot after the first does, when it differs from the first. */
  extraAttacks?: Attack[];
  blastRadius?: number;
  /** Share of the damage the units around the target take. */
  blastDamage?: number;
  /** Charge attack size and how much of it returns each second. What it does is in the description. */
  charge?: number;
  chargeRate?: number;
  ignoresArmor?: boolean;
  /** Each hit takes armour off the target. */
  stripsArmor?: boolean;
  speed?: number;
  los: number;
  garrison?: number;
}

export type EffectStat =
  | 'hp' | 'los' | 'garrison' | 'speed' | 'armor' | 'attack' | 'reload' | 'accuracy' | 'range' | 'minRange' | 'workRate' | 'carry' | 'storage'
  | 'ballistics' | 'blastRadius' | 'bonusResist' | 'charge' | 'chargeRate' | 'ignoresArmor' | 'projectiles' | 'maxProjectiles'
  | 'garrisonHeal' | 'regen' | 'reflect' | 'pop' | 'cost' | 'trainTime' | 'time' | 'techCost';

/** One change a tech or a civ bonus makes. `reload`, `cost` and times below 1 with `mul` are improvements. */
export interface Effect {
  op: 'set' | 'add' | 'mul';
  stat: EffectStat;
  v: number;
  /** For `attack` and `armor`: the class it changes. */
  cls?: string;
  /** For `cost`: the resource it changes; absent = all of them. */
  res?: Resource;
  /** Only while in these ages (a building can be changed in the shape it has in one age). */
  ages?: Age[];
  // `trainTime` is the build time for a building; `techCost` multiplies the price of every tech the civ has.
  /** What it changes: whole unit groups (Unit.group), single units, buildings, or techs (price and research time). */
  groups?: number[];
  units?: string[];
  buildings?: string[];
  techs?: string[];
}

export type Kind = 'common' | 'regional' | 'unique';

export interface Unit extends Combat {
  id: string;
  name: string;
  icon: string;
  kind: Kind | 'hero';
  /** The id of the first unit of its upgrade line (its own id when it has none). */
  line: string;
  tags: string[];
  /** The game's unit group, which effects aim at. */
  group: number;
  /** Where most civs train it. */
  building: string;
  /** Every place it is trained; `civs` when only some train it there. */
  trainedAt: { building: string; age: Age; time: number; civs?: string[] }[];
  age: Age;
  ageByCiv?: Record<string, Age>;
  civs: string[];
  /** Civs that lack it. For regional and unique units: only those whose tech tree crosses it out. */
  missingCivs: string[];
  cost: Cost;
  pop: number;
  trainTime: number;
  /** Techs it cannot be trained without. */
  needs?: string[];
  upgradeFrom?: { unit: string; tech: string; cost: Cost; time: number };
  upgradesTo: string[];
  /** Stats that change on their own in later ages, before any tech. Values replace the unit's. */
  byAge?: Partial<Record<Age, Partial<Combat>>>;
  /** Its other body: a packed trebuchet, a dismounted Konnik… */
  form?: Combat & { name: string };
  description: string;
  strongVs?: string;
  weakVs?: string;
  /** Which techs help it, in the game's words. */
  upgradeNotes?: string;
  gameIds: number[];
}

export interface Building extends Combat {
  id: string;
  name: string;
  icon: string;
  kind: Kind;
  age: Age;
  ageByCiv?: Record<string, Age>;
  civs: string[];
  missingCivs: string[];
  cost: Cost;
  buildTime: number;
  upgradeFrom?: { building: string; tech: string };
  byAge?: Partial<Record<Age, Partial<Combat>>>;
  trains: string[];
  /** Techs and unit upgrades researched here. */
  researches: string[];
  description: string;
  gameId: number;
}

export interface Tech {
  id: string;
  name: string;
  icon: string;
  /** `upgrade` = turns one unit into the next; `age` = advances to the next age. */
  kind: Kind | 'age' | 'upgrade';
  building: string[];
  /** The age it can be researched in. */
  age: Age;
  ageByCiv?: Record<string, Age>;
  civs: string[];
  missingCivs: string[];
  cost: Cost;
  time: number;
  requires?: string[];
  effect: string;
  unitUpgrades?: { from: string; to: string }[];
  effects: Effect[];
  /** `effects` leaves something out (conversion, trade, resources, special abilities); `effect` says what. */
  partial?: boolean;
  gameId: number;
}

export interface Civ {
  id: string;
  name: string;
  /** The civ's shield. */
  emblem: string;
  /** A faint line drawing for backgrounds (tan ink on transparent). */
  ornament: string;
  /** "Foot Archer civilization" */
  focus: string;
  bonuses: string[];
  teamBonus: string;
  uniqueUnits: string[];
  regionalUnits: string[];
  uniqueTechs: { id: string; name: string; icon: string; effect: string; age: Age; cost: Cost; time: number }[];
  /** Unique and regional buildings. */
  uniqueBuildings: string[];
  units: string[];
  missingUnits: string[];
  techs: string[];
  missingTechs: string[];
  buildings: string[];
  missingBuildings: string[];
  /** The civ bonuses as numbers, by the age they start in; `techs` = only once those are researched, `relic` = only with that many garrisoned relics. */
  bonusEffects: { age: Age; techs?: string[]; relic?: number; effects: Effect[] }[];
  teamBonusEffects: Effect[];
}

// --- Tables ----------------------------------------------------------------------------------------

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

const IMG = '/img/aoe2de/ui/';
export const ageIcon = (a: Age) => `${IMG}age-${a}.webp`;
export const resourceIcon = (r: Resource | 'pop') => `${IMG}resource-${r}.webp`;
export type StatIcon = 'hp' | 'attack' | 'pierce-attack' | 'armor' | 'pierce-armor' | 'range' | 'reload' | 'speed' | 'garrison' | 'convert' | 'work-rate' | 'regen' | 'blast';
export const statIcon = (s: StatIcon) => `${IMG}stat-${s}.webp`;

/** The game's names for attack and armour classes. */
export const CLASS_NAMES: Record<string, string> = {
  melee: 'Melee', pierce: 'Pierce', infantry: 'Infantry', 'capital-ship': 'Capital Ships', elephant: 'Elephant Units', cavalry: 'Cavalry',
  building: 'All Buildings', 'stone-defense': 'Stone Defense', predator: 'Predator Animals', archer: 'Archers', ship: 'Ships', ram: 'Rams',
  tree: 'Trees', unique: 'Unique Units', siege: 'Siege Weapons', 'standard-building': 'Standard Buildings', wall: 'Walls and Gates',
  gunpowder: 'Gunpowder Units', boar: 'Boars', monk: 'Monks', castle: 'Castles', spearman: 'Spearmen', 'cavalry-archer': 'Cavalry Archers',
  'shock-infantry': 'Shock Infantry', camel: 'Camel Units', condottiero: 'Condottieri', 'fishing-ship': 'Fishing Ships', mameluke: 'Mamelukes',
  hero: 'Heroes & Kings', 'heavy-siege': 'Heavy Siege', skirmisher: 'Skirmishers', 'royal-heir': 'Royal Heirs', 'fire-ship': 'Fire Ships',
  'long-range-warship': 'Long-Range Warships',
};
export const className = (cls: string) => CLASS_NAMES[cls] ?? cls;

// --- Categories ------------------------------------------------------------------------------------

export type Category = 'infantry' | 'archer' | 'cavalry' | 'cavalry-archer' | 'siege' | 'monk' | 'naval' | 'economic' | 'hero';
export const CATEGORY_NAMES: Record<Category, string> = {
  infantry: 'Infantry', archer: 'Archers', cavalry: 'Cavalry', 'cavalry-archer': 'Mounted archers', siege: 'Siege', monk: 'Monks',
  naval: 'Naval', economic: 'Economic', hero: 'Heroes',
};
export function categoryOf(u: Unit): Category {
  const t = new Set(u.tags);
  if (t.has('hero')) return 'hero';
  if (t.has('economic')) return 'economic';
  if (t.has('naval')) return 'naval';
  if (t.has('monk')) return 'monk';
  if (t.has('siege')) return 'siege';
  if (t.has('cavalry-archer')) return 'cavalry-archer';
  if (t.has('cavalry') || t.has('camel') || t.has('elephant')) return 'cavalry';
  if (t.has('archer')) return 'archer';
  if (t.has('infantry')) return 'infantry';
  return 'siege'; // petards
}
/** Land units that fight in an army: the pool an advisor picks from. */
export const isFieldArmy = (u: Unit) => !['naval', 'economic', 'monk', 'hero'].includes(categoryOf(u)) && !!u.attack;

/** A unit's whole upgrade line, first to last. Branches (Paladin and Savar) follow each other. */
export function unitLine(id: string): Unit[] {
  const line = unitById.get(id)?.line;
  const out: Unit[] = [];
  const walk = (u?: Unit) => { if (u && !out.includes(u)) { out.push(u); u.upgradesTo.forEach((n) => walk(unitById.get(n))); } };
  if (line) walk(unitById.get(line));
  return out;
}

// --- By civ ------------------------------------------------------------------------------------------

export const hasCiv = (x: { civs: string[] }, civId?: string) => !civId || x.civs.includes(civId);
/** The age a civ gets a unit, building or tech in. */
export const ageFor = (x: { age: Age; ageByCiv?: Record<string, Age> }, civId?: string): Age => (civId && x.ageByCiv?.[civId]) || x.age;
/** Where a civ trains a unit. */
export const trainedAtFor = (u: Unit, civId?: string) => u.trainedAt.filter((t) => !civId || !t.civs || t.civs.includes(civId));
export const civUnits = (civId: string) => (civById.get(civId)?.units ?? []).map((id) => unitById.get(id)!);
/** The last unit of a line a civ reaches by an age, e.g. Cavalier for a civ without Paladin. */
export function bestOfLine(lineId: string, civId: string, age: Age = 4): Unit | undefined {
  return unitLine(lineId).filter((u) => hasCiv(u, civId) && ageFor(u, civId) <= age).at(-1);
}

export const totalCost = (c: Cost) => (c.food ?? 0) + (c.wood ?? 0) + (c.gold ?? 0) + (c.stone ?? 0);

/** Does an effect change this unit or building? */
export const aims = (e: Effect, x: Unit | Building) => ('group' in x ? !!(e.units?.includes(x.id) || e.groups?.includes(x.group)) : !!e.buildings?.includes(x.id));

/** The techs (not unit upgrades) that change a unit or building, for a civ and up to an age. */
export function techsFor(x: Unit | Building, civId?: string, age: Age = 4): Tech[] {
  return aimedAt(x).filter((t) => hasCiv(t, civId) && ageFor(t, civId) <= age)
    .sort((a, b) => ageFor(a, civId) - ageFor(b, civId) || (a.requires?.length ?? 0) - (b.requires?.length ?? 0));
}
/** Techs that touch a unit or building at all: looked up thousands of times when civs are compared, so kept. */
const aimed = new Map<Unit | Building, Tech[]>();
function aimedAt(x: Unit | Building): Tech[] {
  let list = aimed.get(x);
  if (!list) aimed.set(x, list = techs.filter((t) => t.kind !== 'upgrade' && t.kind !== 'age' && t.effects.some((e) => aims(e, x))));
  return list;
}

const change = (e: Effect, old: number) => (e.op === 'set' ? e.v : e.op === 'add' ? old + e.v : old * e.v);
const tidy = (v: number) => Math.round(v * 1000) / 1000;

function costWith(cost: Cost, effects: Effect[]): Cost {
  const c: Cost = { ...cost };
  for (const e of effects) {
    if (e.stat !== 'cost') continue;
    for (const r of e.res ? [e.res] : (Object.keys(c) as Resource[])) c[r] = Math.max(0, change(e, c[r] ?? 0));
  }
  return Object.fromEntries(Object.entries(c).map(([r, v]) => [r, Math.round(v)]).filter(([, v]) => v)) as Cost;
}

export interface Resolved extends Combat {
  cost: Cost;
  /** Train or build time in seconds. */
  time: number;
  pop: number;
  /** HP regained per minute. */
  regen: number;
  /** Share of bonus damage it shrugs off (0–1). */
  bonusResist: number;
}
export interface ResolveOptions {
  age?: Age;
  /** 'all' = every tech the civ has by that age, 'none' = bonuses only, or a list of tech ids. Default 'none'. */
  techs?: 'all' | 'none' | string[];
  /** Allies whose team bonuses count, besides the civ's own. */
  allies?: string[];
  /** Garrisoned relics, for bonuses that grow with them. */
  relics?: number;
}

/** A unit or building as a civ fields it: age, civ bonuses, its own team bonus and the chosen techs applied. */
export function statsFor(x: Unit | Building, civId?: string, { age = 4, techs: pick = 'none', allies = [], relics = 0 }: ResolveOptions = {}): Resolved {
  const { byAge, ...plain } = x;
  const base = { ...plain, ...byAge?.[age] } as Unit | Building;
  const civ = civId ? civById.get(civId) : undefined;
  const chosen = pick === 'none' ? [] : techsFor(x, civId, age).filter((t) => pick === 'all' || pick.includes(t.id));
  const done = new Set(chosen.map((t) => t.id));
  const bonuses = (civ?.bonusEffects ?? []).filter((b) => b.age <= age && (b.relic ?? 0) <= relics);
  const effects = [
    ...bonuses.filter((b) => !b.techs).flatMap((b) => b.effects),
    ...[...(civ ? [civ] : []), ...allies.map((a) => civById.get(a)!)].flatMap((c) => c?.teamBonusEffects ?? []),
    ...chosen.flatMap((t) => t.effects),
    ...bonuses.filter((b) => b.techs?.every((t) => pick === 'all' ? civ!.techs.includes(t) && ageFor(techById.get(t)!, civ!.id) <= age : done.has(t) || pick.includes(t))).flatMap((b) => b.effects),
  ].filter((e) => aims(e, x) && (!e.ages || e.ages.includes(age)));

  const attacks = new Map(base.attacks.map((a) => [a.cls, a.v]));
  const armors = new Map<string, number>([['melee', base.armor], ['pierce', base.pierceArmor], ...Object.entries(base.armors)]);
  const n: Record<string, number> = {
    hp: base.hp, los: base.los, speed: base.speed ?? 0, reload: base.reload ?? 0, accuracy: base.accuracy ?? 0, range: base.range ?? 0, minRange: base.minRange ?? 0,
    projectiles: base.projectiles ?? 1, maxProjectiles: base.maxProjectiles ?? base.projectiles ?? 1, garrison: base.garrison ?? 0, blastRadius: base.blastRadius ?? 0,
    charge: base.charge ?? 0, chargeRate: base.chargeRate ?? 0, regen: 0, bonusResist: 0, ignoresArmor: base.ignoresArmor ? 1 : 0,
    pop: 'pop' in x ? x.pop : 0, trainTime: 'trainTime' in x ? x.trainTime : x.buildTime,
  };
  for (const e of effects) {
    if (e.stat === 'attack' && e.cls) {
      // A bonus may give an attack a new class; a percentage only grows what is there.
      if (e.op !== 'mul' || attacks.has(e.cls)) attacks.set(e.cls, change(e, attacks.get(e.cls) ?? 0));
    } else if (e.stat === 'armor' && e.cls) {
      if (armors.has(e.cls)) armors.set(e.cls, change(e, armors.get(e.cls)!));
    } else if (e.stat in n) n[e.stat] = change(e, n[e.stat]);
  }
  const { melee = 0, pierce = 0, ...special } = Object.fromEntries([...armors].map(([k, v]) => [k, tidy(v)]));
  const parts = [...attacks].filter(([, v]) => v).map(([cls, v]) => ({ cls, v: tidy(v) }));
  const main = base.attackType ? parts.find((p) => p.cls === base.attackType) : undefined;
  return {
    hp: Math.round(n.hp), attack: main?.v, attackType: base.attackType, attacks: parts, armor: melee, pierceArmor: pierce, armors: special,
    range: n.range ? tidy(n.range) : undefined, minRange: n.minRange || undefined, reload: n.reload ? tidy(n.reload) : undefined, attackDelay: base.attackDelay,
    accuracy: base.accuracy == null ? undefined : Math.min(100, n.accuracy), projectileSpeed: base.projectileSpeed,
    projectiles: n.projectiles > 1 ? n.projectiles : undefined, maxProjectiles: n.maxProjectiles > n.projectiles ? n.maxProjectiles : undefined, extraAttacks: base.extraAttacks,
    blastRadius: n.blastRadius ? tidy(n.blastRadius) : undefined, blastDamage: base.blastDamage, charge: n.charge ? tidy(n.charge) : undefined, chargeRate: n.chargeRate ? tidy(n.chargeRate) : undefined,
    ignoresArmor: n.ignoresArmor > 0 || undefined, stripsArmor: base.stripsArmor, speed: n.speed ? tidy(n.speed) : undefined, los: tidy(n.los), garrison: n.garrison || undefined,
    cost: costWith(x.cost, effects), time: tidy(n.trainTime), pop: tidy(n.pop), regen: n.regen, bonusResist: n.bonusResist,
  };
}

/** What a tech (or unit upgrade) costs a civ, with the discounts that have started by an age. */
export function techPriceFor(t: Tech, civId?: string, age: Age = 4): { cost: Cost; time: number } {
  const all = (civId ? civById.get(civId)?.bonusEffects ?? [] : []).filter((b) => b.age <= age && !b.techs && !b.relic).flatMap((b) => b.effects);
  const effects = all.filter((e) => e.techs?.includes(t.id));
  const share = all.filter((e) => e.stat === 'techCost').at(-1);
  if (share) effects.push({ op: 'mul', stat: 'cost', v: share.v });
  return { cost: costWith(t.cost, effects), time: tidy(effects.filter((e) => e.stat === 'time').reduce((v, e) => change(e, v), t.time)) };
}

// --- Fighting ----------------------------------------------------------------------------------------

type Target = Pick<Combat, 'armor' | 'pierceArmor' | 'armors'> & { bonusResist?: number };
/** Damage of one hit: each part of the attack less the armour of its class (never below 0), at least 1 in all. */
export function hitDamage(from: Pick<Combat, 'attacks' | 'ignoresArmor'>, to: Target, parts: Attack[] = from.attacks): number {
  let sum = 0;
  for (const { cls, v } of parts) {
    const main = cls === 'melee' || cls === 'pierce';
    const armor = cls === 'melee' ? to.armor : cls === 'pierce' ? to.pierceArmor : to.armors[cls];
    if (armor === undefined) continue;
    // Negative bonuses (Mangonels against Monks, cavalry against Royal Heirs camels) lower the total instead of being floored.
    const hit = v < 0 ? Math.min(0, v - armor) : Math.max(0, v - (from.ignoresArmor && main ? Math.min(0, armor) : armor));
    sum += main ? hit : hit * (1 - (to.bonusResist ?? 0));
  }
  return Math.max(1, sum);
}
/** Hits one attacker needs, and the seconds that takes standing still with every shot landing. */
export function duel(from: Combat, to: Combat & { bonusResist?: number }): { damage: number; hits: number; seconds: number } {
  const first = hitDamage(from, to);
  const extra = from.extraAttacks ? ((from.projectiles ?? 1) - 1) * hitDamage(from, to, from.extraAttacks) : 0;
  const damage = first + extra;
  const hits = Math.ceil(to.hp / damage);
  return { damage, hits, seconds: (hits - 1) * (from.reload ?? 0) + (from.attackDelay ?? 0) };
}
