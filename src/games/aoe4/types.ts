/** A stat that can differ per unit tier (aligned with Unit.tiers), or a single value. */
export type Tiered = number | number[];

export interface Bonus { vs: string[]; v: Tiered }
export interface Attack { damage: Tiered; rof?: number; range?: number; bonus: Bonus[]; area?: boolean }

export type Resource = 'food' | 'wood' | 'gold' | 'stone' | 'oliveoil';
export type Cost = Partial<Record<Resource, number>>;

export interface Unit {
  id: string;
  name: string;
  wikiTitle: string;
  icon: string | null;
  /** Wiki unit types, e.g. "Light ranged infantry". */
  type: string[];
  /** Class words used for bonus damage: light, ranged, infantry… */
  classes: string[];
  /** Age most civs get it in (1 Dark … 4 Imperial). */
  age?: number;
  /** Earliest age any civ gets it in: tier 0 is fielded then. */
  minAge?: number;
  /** Civs that get the unit in a different age than most. */
  ageByCiv?: Record<string, number>;
  ageNote?: string;
  civs: string[];
  cost: Cost;
  /** Civs whose price differs from `cost` (the wiki lists one line per civ). */
  costByCiv?: Record<string, Cost>;
  pop?: number;
  trainTime?: number;
  trainTimeByCiv?: Record<string, number>;
  trainedAt?: string[];
  /** Tier names (Early, Regular, Veteran, Elite… or ages). */
  tiers: string[];
  hp?: Tiered;
  armor: Tiered;
  pierceArmor: Tiered;
  /** % of ranged (arrow and bullet) damage ignored: siege engines. */
  rangedResist?: number;
  speed?: number;
  los?: number;
  attacks: { melee?: Attack; ranged?: Attack; siege?: Attack };
  charge?: Tiered;
  abilities?: string[];
  limit?: number;
  batch?: number;
  batchByCiv?: Record<string, number>;
  description?: string;
  overview?: string;
  tactics?: string;
  expansion: string;
}

export interface Building {
  id: string;
  name: string;
  wikiTitle: string;
  icon: string | null;
  type: string[];
  landmark: boolean;
  age?: number;
  civs: string[];
  cost: Cost;
  costByCiv?: Record<string, Cost>;
  hp?: number;
  buildTime?: number;
  use: string[];
  description?: string;
  overview?: string;
}

export interface Tech {
  id: string;
  name: string;
  wikiTitle: string;
  icon: string | null;
  age?: number;
  building: string[];
  civs: string[];
  cost: Cost;
  time?: number;
  effect: string;
}

export interface LandmarkOption { name: string; id?: string; icon: string | null; text: string }

export interface Civ {
  id: string;
  name: string;
  wikiTitle: string;
  flag: string | null;
  /** Variant civs name the civ they are based on. */
  parent?: string;
  expansion: string;
  continent: string;
  focus: string;
  difficulty?: number;
  period: string;
  overview: string;
  civOverview: string;
  strengths: string[];
  bonuses: { title: string; items: string[] }[];
  startingResources?: Cost;
  /** Grouped by the age they are built in ("Dark Age" options advance you to the Feudal Age). */
  landmarks: { age: string | null; items: LandmarkOption[] }[];
  uniqueUnits: string[];
  uniqueBuildings: string[];
  uniqueTechs: { id?: string; name: string; /** Building, as the civ page names it. */ at: string; /** The civ page's one-line description. */ note?: string }[];
  units: string[];
}
