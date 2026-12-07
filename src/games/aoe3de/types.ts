export interface Multiplier { x: number; vs: string }
export interface Attack { damage: number; rof?: number; range?: number; multipliers: Multiplier[] }

export interface Unit {
  id: string;
  name: string;
  wikiTitle: string;
  icon: string | null;
  civs: string[];
  description: string;
  age?: string;
  /** Civs that get the unit in a different age than `age` (e.g. Dutch Skirmishers in Commerce). */
  ageByCiv?: Record<string, string>;
  cost: Partial<Record<'food' | 'wood' | 'coin' | 'influence' | 'export' | 'shipment', number>>;
  trainedAt: string[];
  hp?: number;
  los?: number;
  types: string[];
  pop?: number;
  trainTime?: number;
  speed?: number;
  resist: { hand?: number; ranged?: number; siege?: number };
  attacks: { hand?: Attack; ranged?: Attack; siege?: Attack };
  overview: string;
}

export interface Building {
  id: string;
  name: string;
  wikiTitle: string;
  icon: string | null;
  civs: string[];
  description: string;
  age?: string;
  ageByCiv?: Record<string, string>;
  cost: Unit['cost'];
  hp?: number;
  buildTime?: number;
}

export interface TreeItem { target: string; label: string; kind: 'entity' | 'tech'; icon: string | null; id?: string }
export interface TreeGroup { category: string; building: string; label: string; icon: string | null; id?: string; items: TreeItem[] }

export interface StrategySection { title: string; level: number; text: string }

export interface Civ {
  id: string;
  name: string;
  wikiTitle: string;
  group: string;
  flag: string | null;
  homeCity: string;
  continent: string;
  features: string;
  architecture: string;
  personality: string;
  revolutions: string[];
  bonuses: string[];
  uniqueUnitsText: string[];
  uniqueBuildingsText: string[];
  overview: string;
  strategyIntro: string;
  strategy: StrategySection[];
  units: string[];
  buildings: string[];
  tree?: TreeGroup[];
}

export type CardFlag = 'infinite' | 'twice' | 'team' | 'fast' | 'imperial-resend';

export interface Card {
  id: string;
  name: string;
  description: string;
  age?: number;
  ageName?: string;
  /** From the wiki row colour and "V" column: infinite, twice, team, fast, imperial-resend. */
  flags: CardFlag[];
  color?: string;
  tab: string;
  icon: string | null;
}
