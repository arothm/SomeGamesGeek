export type Position = 'Baron lane' | 'Jungle' | 'Mid' | 'Dragon lane' | 'Support';

export interface Ability {
  key: 'P' | 'Q' | 'W' | 'E' | 'R';
  name: string;
  icon: string | null;
  description: string;
  leveling?: string;
  cooldown?: string;
  cost?: string;
  range?: string;
  targeting?: string;
  damageType?: string;
}

export interface Build {
  title: string;
  items: string[];
  runes: string[];
  spells: string[];
}

export interface Champion {
  id: string;
  name: string;
  title: string;
  classes: string[];
  roles: string[];
  positions: Position[];
  rangeType: string;
  adaptive: string;
  resource: string;
  ratings: { damage: number; toughness: number; utility: number; difficulty: number };
  /** null = not on the wiki yet (its Wild Rift data still has placeholders for many champions). */
  stats: {
    hp: number | null; hpLvl: number | null; mp: number | null; mpLvl: number | null;
    armor: number | null; armorLvl: number | null; mr: number | null; mrLvl: number | null;
    hp5: number | null; hp5Lvl: number | null; ad: number | null; adLvl: number | null;
    as: number | null; asLvl: number | null; range: number; ms: number;
  };
  /** Stats filled from the League of Legends PC data because the Wild Rift data has none. */
  estimatedStats: string[];
  released?: string;
  patch?: string;
  price: { bm?: number; wc?: number };
  icon: string | null;
  splash: string | null;
  abilities: Ability[];
  buildDate?: string;
  builds: Build[];
  /** Position or subclass filled in by the site because the wiki leaves it blank. */
  estimated?: boolean;
  /** 'wiki' = abilities etc. from the League of Legends Wiki; 'wr-meta' = the wiki has no page yet, everything from WR-META. */
  source: 'wiki' | 'wr-meta';
  /** Base stats come from WR-META (current patch) rather than the wiki. */
  statsFromMeta?: boolean;
  /** Live meta from WR-META, when it lists the champion. */
  meta?: ChampionMeta;
}

export type Bracket = 'Diamond+' | 'Master+' | 'Challenger' | 'Legendary';
export interface MetaRates { tier: string | null; win: number | null; pick: number | null; ban: number | null; trend: number | null; score: number | null }
export interface MetaBuild {
  role: Position | null;
  spells: string[];
  start: string[];
  core: string[];
  boots: string[];
  example: string[];
  runes: { keystone: string; primary: string[]; secondary: string } | null;
  skillMax: string[];
}
export type ThreatLevel = 'minor' | 'even' | 'major' | 'extreme';
export type SynergyLevel = 'low' | 'ok' | 'strong' | 'ideal';
export interface MetaCounters { role: Position | null; threats: Record<ThreatLevel, string[]>; synergies: Record<SynergyLevel, string[]> }
export interface ChampionMeta {
  url: string;
  updated: string | null;
  rates: Partial<Record<Position, Partial<Record<Bracket, MetaRates>>>>;
  builds: MetaBuild[];
  counters: MetaCounters[];
  counterItems: string[];
}

export interface ItemStat { key: string; label: string; value: number; percent: boolean }
export interface ItemEffect { kind: 'Active' | 'Passive'; name: string; unique: boolean; text: string; cooldown?: string }

export interface Item {
  id: string;
  name: string;
  category: 'basic' | 'epic' | 'legendary' | 'boots' | 'enchant' | 'trinket';
  tier: number | null;
  menu: string[];
  stats: ItemStat[];
  effects: ItemEffect[];
  recipe: string[];
  buildsInto: string[];
  cost: number | null;
  limit?: string;
  icon: string | null;
  /** Newer than the wiki's item list: taken from WR-META's tooltips. */
  source?: 'wr-meta';
}

export interface Rune {
  id: string;
  name: string;
  path: 'Keystone' | 'Domination' | 'Precision' | 'Resolve' | 'Inspiration';
  slot: string;
  row: number;
  description: string;
  icon: string | null;
  source?: 'wr-meta';
}

export interface Spell {
  id: string;
  name: string;
  cooldown?: number | string;
  effect: string;
  icon: string | null;
  source?: 'wr-meta';
}
