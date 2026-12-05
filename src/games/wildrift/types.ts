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
}

export interface Rune {
  id: string;
  name: string;
  path: 'Keystone' | 'Domination' | 'Precision' | 'Resolve' | 'Inspiration';
  slot: string;
  row: number;
  description: string;
  icon: string | null;
}

export interface Spell {
  id: string;
  name: string;
  cooldown?: number | string;
  effect: string;
  icon: string | null;
}
