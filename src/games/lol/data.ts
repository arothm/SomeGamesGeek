// League of Legends (PC) data. The JSON files are written by scripts/fetch-lol.mjs (npm run data:lol).
import championsJson from './data/champions.json';
import itemsJson from './data/items.json';
import runesJson from './data/runes.json';
import spellsJson from './data/spells.json';
import metaJson from './data/meta.json';
import imageSources from './data/image-sources.json';
import { registerImageSources } from '../../components/Img';

registerImageSources(imageSources);

// --- Types ---------------------------------------------------------------------------------------------------
export type Lane = 'Top' | 'Jungle' | 'Mid' | 'Bot' | 'Support';
export type AbilityKey = 'P' | 'Q' | 'W' | 'E' | 'R';
export type DamageKind = 'physical' | 'magic' | 'true';
export type CrowdControl =
  | 'slow' | 'stun' | 'root' | 'knockup' | 'charm' | 'fear' | 'taunt' | 'silence' | 'suppression' | 'grounded' | 'blind' | 'disarm'
  | 'polymorph' | 'sleep' | 'drowsy' | 'nearsight' | 'cripple' | 'berserk' | 'knockdown';

/** One line of an ability's numbers, e.g. "Magic Damage: 40 / 65 / 90 / 115 / 140 (+ 50% AP)". */
export interface Amount {
  label: string;
  /** Everything after the label, ready to show. */
  text: string;
  /** One value per rank (or a single value for all ranks); null when it isn't a plain number. */
  base: number[] | null;
  /** The base is a percentage; `of` says of what. */
  percent?: boolean;
  of?: string;
  /** `base` holds the values at level 1 and level 18 instead of one per rank. */
  byLevel?: boolean;
  /** `stat` is as written: "AP", "bonus AD", "of target's maximum health"… */
  ratios: { stat: string; values: number[] | null; percent?: boolean }[];
}
export interface AbilityForm {
  name: string;
  /** Full text, one paragraph per line. */
  description: string;
  /** A sentence or two, without numbers. */
  summary?: string;
  scaling: Amount[];
  cooldown?: string;
  /** Seconds per rank (a single value if the same at all ranks). Missing when it depends on something else. */
  cooldowns?: number[];
  /** The cooldown is the time to regain a charge. */
  recharge?: boolean;
  cost?: string;
  costs?: number[];
  range?: string;
  /** The longest distance in `range`, in units (25000 = global). */
  reach?: number;
  effectRadius?: string;
  castTime?: string;
  targeting?: string;
  affects?: string;
  damageTypes: DamageKind[];
  cc: CrowdControl[];
}
export interface Ability extends AbilityForm {
  key: AbilityKey;
  icon: string;
  summary: string;
  /** Other versions of the same key: shapeshifts, recasts, evolutions. The ability itself is then the one called `formName`. */
  formName?: string;
  forms?: AbilityForm[];
}
export interface ChampionStats {
  hp: number; hpLvl: number; hp5: number; hp5Lvl: number;
  /** Mana or energy; null for champions that use neither. */
  mp: number | null; mpLvl: number | null; mp5: number | null; mp5Lvl: number | null;
  armor: number; armorLvl: number; mr: number; mrLvl: number; ad: number; adLvl: number;
  /** Attack speed at level 1, growth in % per level, and the ratio that bonus attack speed multiplies. */
  as: number; asLvl: number; asRatio: number;
  range: number; ms: number;
}
export interface Champion {
  id: string;
  /** The official file name of the champion ("MonkeyKing" for Wukong); splashUrl needs it. */
  key: string;
  riotId: number;
  name: string;
  title: string;
  classes: ChampionClass[];
  /** Subclasses: Juggernaut, Burst, Enchanter… */
  roles: string[];
  /** Playstyle tags: "Hypercarry", "Long Range", "Duelist"… */
  tags: string[];
  /** Every lane the champion is commonly played in, main ones first. */
  lanes: Lane[];
  mainLanes: Lane[];
  rangeType: 'Melee' | 'Ranged';
  /** '' for champions without a resource. */
  resource: string;
  adaptive: 'Physical' | 'Magic';
  damageType: 'Physical' | 'Magic' | 'Mixed';
  /** 0 to 3 each. */
  ratings: { damage: number; toughness: number; control: number; mobility: number; utility: number; difficulty: number };
  /** 0 = relies on basic attacks only, 100 = on abilities only. */
  abilityReliance: number | null;
  stats: ChampionStats;
  /** All crowd control in the kit. */
  cc: CrowdControl[];
  /** Empty for many newer champions. */
  allyTips: string[];
  enemyTips: string[];
  released?: string;
  /** The last patch that changed the champion. */
  changed?: string;
  icon: string;
  abilities: Ability[];
}
export type ChampionClass = 'Fighter' | 'Tank' | 'Mage' | 'Assassin' | 'Marksman' | 'Support';

export type ItemTier = 'starter' | 'component' | 'legendary' | 'boots' | 'consumable' | 'trinket';
export type ItemTrait =
  | 'antiheal' | 'stasis' | 'spellshield' | 'cleanse' | 'shield' | 'antishield' | 'armor-shred' | 'mr-shred' | 'slow' | 'execute' | 'on-hit' | 'revive';
export interface ItemStat { key: string; label: string; value: number; percent: boolean }
export interface ItemEffect { kind: 'Passive' | 'Active' | 'Consume'; name: string; text: string; cooldown?: string; range?: string; charges?: string }
export interface Item {
  id: number;
  slug: string;
  name: string;
  category: 'starter' | 'basic' | 'epic' | 'legendary' | 'boots' | 'consumable' | 'trinket';
  tier: ItemTier;
  tags: string[];
  /** Shop filters: fighter, marksman, assassin, mage, tank, support, movement, 'onhit effects'… */
  menu: string[];
  summary?: string;
  stats: ItemStat[];
  effects: ItemEffect[];
  /** What it does beyond its stats, for matchup advice. */
  traits: ItemTrait[];
  /** Total price, the price of combining it, and what it sells for. */
  cost: number;
  recipeCost: number;
  sell: number;
  /** Item ids. */
  from: number[];
  into: number[];
  /** A free quest reward that replaces this item. */
  upgradeOf?: number;
  requirement?: string;
  limit?: string;
  /** Only one item of each of these groups can be owned. */
  group?: string[];
  /** Champion id, for items only one champion has. */
  champion?: string;
  /** What the item turns into by itself once stacked (Manamune → Muramana). Not sold. */
  evolvesInto?: { name: string; icon: string; stats: ItemStat[]; effects: ItemEffect[] };
  icon: string;
}

export interface Rune {
  id: string;
  riotId: number;
  name: string;
  summary: string;
  description: string;
  /** A longer text with exact timings and exceptions. */
  details?: string;
  cooldown?: string;
  icon: string;
}
export interface RunePath {
  id: string;
  riotId: number;
  name: string;
  about: string;
  icon: string;
  /** Row 0 is the keystones. */
  slots: { name: string; row: number; keystone: boolean; runes: Rune[] }[];
}
export interface ShardRow { name: string; row: number; options: { id: string; name: string; text: string; icon: string }[] }
export interface Spell {
  id: string;
  key: string;
  name: string;
  /** Seconds. Smite: between uses; `recharge` is the time to regain a charge. */
  cooldown: number;
  recharge?: number;
  charges?: number;
  /** The account level that unlocks it. */
  level: number;
  range?: string;
  summary: string;
  effect: string;
  icon: string;
}
export interface Meta {
  /** As players know it, e.g. "26.24". */
  patch: string;
  version: string;
  updated: string;
  counts: { champions: number; items: number; runes: number; shards: number; spells: number; images: number };
}

// --- Data and lookups ------------------------------------------------------------------------------------------
export const champions = championsJson as unknown as Champion[];
export const items = itemsJson as unknown as Item[];
export const runePaths = runesJson.paths as unknown as RunePath[];
export const shardRows = runesJson.shards as unknown as ShardRow[];
export const spells = spellsJson as unknown as Spell[];
export const meta: Meta = metaJson;

export interface PlacedRune extends Rune { path: string; row: number; keystone: boolean }
export const runes: PlacedRune[] = runePaths.flatMap((p) => p.slots.flatMap((s) => s.runes.map((r) => ({ ...r, path: p.name, row: s.row, keystone: s.keystone }))));
export const keystones = runes.filter((r) => r.keystone);

export const championById = new Map(champions.map((c) => [c.id, c]));
export const championByName = new Map(champions.map((c) => [c.name, c]));
export const itemById = new Map(items.map((i) => [i.id, i]));
export const itemBySlug = new Map(items.map((i) => [i.slug, i]));
export const itemByName = new Map(items.map((i) => [i.name, i]));
export const runeById = new Map(runes.map((r) => [r.id, r]));
export const runeByName = new Map(runes.map((r) => [r.name, r]));
export const runePathByName = new Map(runePaths.map((p) => [p.name, p]));
export const spellById = new Map(spells.map((s) => [s.id, s]));
export const spellByName = new Map(spells.map((s) => [s.name, s]));

export const LANES: { id: Lane; label: string; short: string }[] = [
  { id: 'Top', label: 'Top Lane', short: 'Top' },
  { id: 'Jungle', label: 'Jungle', short: 'Jungle' },
  { id: 'Mid', label: 'Mid Lane', short: 'Mid' },
  { id: 'Bot', label: 'Bot Lane', short: 'Bot' },
  { id: 'Support', label: 'Support', short: 'Support' },
];
export const CLASSES: ChampionClass[] = ['Fighter', 'Tank', 'Mage', 'Assassin', 'Marksman', 'Support'];
export const ITEM_TIERS: { id: ItemTier; label: string }[] = [
  { id: 'starter', label: 'Starter' },
  { id: 'component', label: 'Components' },
  { id: 'legendary', label: 'Legendary' },
  { id: 'boots', label: 'Boots' },
  { id: 'consumable', label: 'Consumables' },
  { id: 'trinket', label: 'Trinkets' },
];
/** The shop's class filters (Item.menu). */
export const SHOP_CLASSES = ['fighter', 'marksman', 'assassin', 'mage', 'tank', 'support'] as const;
export const CC_LABEL: Record<CrowdControl, string> = {
  slow: 'Slow', stun: 'Stun', root: 'Root', knockup: 'Knock-up or displacement', charm: 'Charm', fear: 'Fear', taunt: 'Taunt', silence: 'Silence', suppression: 'Suppression',
  grounded: 'Grounded', blind: 'Blind', disarm: 'Disarm', polymorph: 'Polymorph', sleep: 'Sleep', drowsy: 'Drowsy', nearsight: 'Nearsight', cripple: 'Attack speed slow',
  berserk: 'Berserk', knockdown: 'Knock-down',
};
/** Crowd control that stops a champion from acting or moving. */
export const HARD_CC: ReadonlySet<CrowdControl> = new Set<CrowdControl>(['stun', 'root', 'knockup', 'charm', 'fear', 'taunt', 'suppression', 'polymorph', 'sleep', 'berserk']);

export const championsIn = (lane: Lane, mainOnly = false) => champions.filter((c) => (mainOnly ? c.mainLanes : c.lanes).includes(lane));
export const itemsWith = (trait: ItemTrait) => items.filter((i) => i.traits.includes(trait));

// --- Stats and numbers ---------------------------------------------------------------------------------------------
export const MAX_LEVEL = 18;
/** Levels don't grow stats evenly: each one adds a little more than the last. */
export const growthAt = (level: number) => (level - 1) * (0.7025 + 0.0175 * (level - 1));
/** A base stat at a champion level. Attack speed grows by a percentage: use attackSpeedAt. */
export const statAt = (base: number | null, growth: number | null, level: number) => (base == null ? null : base + (growth ?? 0) * growthAt(level));
export const attackSpeedAt = (c: Champion, level: number, bonusPercent = 0) => c.stats.as + (c.stats.asRatio * (c.stats.asLvl * growthAt(level) + bonusPercent)) / 100;

/** A per-rank value at a rank (1 = first); lists with one value have the same at every rank. */
export const atRank = (values: number[] | null | undefined, rank: number) =>
  values?.length ? values[Math.min(Math.max(rank, 1), values.length) - 1] : undefined;
/** The ability's numbers as one line per amount: "Magic Damage: 40 / 65 / 90 (+ 50% AP)". */
export const levelingLines = (a: AbilityForm) => a.scaling.map((s) => `${s.label}: ${s.text}`);
export const maxRank = (key: AbilityKey) => (key === 'P' ? 1 : key === 'R' ? 3 : 5);
/** The ability and its other forms, as one list. */
export const formsOf = (a: Ability): AbilityForm[] => [{ ...a, name: a.formName ?? a.name }, ...(a.forms ?? [])];
export const abilityOf = (c: Champion, key: AbilityKey) => c.abilities.find((a) => a.key === key)!;

/** An item's components with their own components, for drawing the build tree. */
export interface RecipeNode { item: Item; from: RecipeNode[] }
export const recipeTree = (item: Item): RecipeNode => ({
  item, from: item.from.map((id) => itemById.get(id)).filter((i): i is Item => !!i).map(recipeTree),
});

// --- Art that isn't self-hosted ----------------------------------------------------------------------------------------
const ART = 'https://ddragon.leagueoflegends.com/cdn/img/champion';
/** Wide splash art (1215 × 717, about 100–250 kB) on Riot's public CDN. Skin 0 is the default look. */
export const splashUrl = (c: Champion, skin = 0) => `${ART}/splash/${c.key}_${skin}.jpg`;
/** Tall loading-screen art (308 × 560) on the same CDN. */
export const loadingUrl = (c: Champion, skin = 0) => `${ART}/loading/${c.key}_${skin}.jpg`;
