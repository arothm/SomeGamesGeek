import championsJson from './data/champions.json';
import itemsJson from './data/items.json';
import runesJson from './data/runes.json';
import spellsJson from './data/spells.json';
import meta from './data/meta.json';
import wrmetaJson from './data/wrmeta.json';
import imageSources from './data/image-sources.json';
import { registerImageSources } from '../../components/Img';
import type { Ability, Champion, ChampionMeta, Item, MetaRates, Position, Rune, Spell } from './types';

registerImageSources(imageSources);

/**
 * Lanes and subclasses for champions whose wiki data leaves them blank (community consensus, flagged as
 * estimated in the UI). Subclasses follow Riot's class taxonomy. Update as the meta moves.
 */
const FALLBACK: Record<string, [Position[], string]> = {
  akshan: [['Mid', 'Baron lane'], 'Marksman'], alistar: [['Support'], 'Vanguard'], amumu: [['Jungle', 'Support'], 'Vanguard'],
  annie: [['Mid', 'Support'], 'Burst'], brand: [['Support', 'Mid'], 'Burst'], braum: [['Support'], 'Warden'],
  caitlyn: [['Dragon lane'], 'Marksman'], corki: [['Mid', 'Dragon lane'], 'Marksman'], darius: [['Baron lane'], 'Juggernaut'],
  diana: [['Jungle', 'Mid'], 'Diver'], 'dr-mundo': [['Baron lane', 'Jungle'], 'Juggernaut'], draven: [['Dragon lane'], 'Marksman'],
  ekko: [['Mid', 'Jungle'], 'Assassin'], evelynn: [['Jungle'], 'Assassin'], ezreal: [['Dragon lane'], 'Marksman'],
  fizz: [['Mid'], 'Assassin'], galio: [['Mid', 'Support'], 'Warden'], gragas: [['Jungle', 'Baron lane'], 'Vanguard'],
  gwen: [['Baron lane'], 'Skirmisher'], 'jarvan-iv': [['Jungle'], 'Diver'], jhin: [['Dragon lane'], 'Marksman'],
  jinx: [['Dragon lane'], 'Marksman'], katarina: [['Mid'], 'Assassin'], kayn: [['Jungle'], 'Skirmisher'],
  kennen: [['Baron lane'], 'Specialist'], khazix: [['Jungle'], 'Assassin'], leona: [['Support'], 'Vanguard'],
  lillia: [['Jungle'], 'Skirmisher'], lulu: [['Support'], 'Enchanter'], lux: [['Mid', 'Support'], 'Burst'],
  'master-yi': [['Jungle'], 'Skirmisher'], nasus: [['Baron lane'], 'Juggernaut'], nautilus: [['Support', 'Jungle'], 'Vanguard'],
  'nunu-willump': [['Jungle'], 'Vanguard'], olaf: [['Jungle', 'Baron lane'], 'Diver'], orianna: [['Mid'], 'Burst'],
  ornn: [['Baron lane'], 'Vanguard'], pantheon: [['Baron lane', 'Jungle', 'Support'], 'Diver'], pyke: [['Support'], 'Assassin'],
  rakan: [['Support'], 'Catcher'], rammus: [['Jungle'], 'Vanguard'], rengar: [['Jungle', 'Baron lane'], 'Assassin'],
  seraphine: [['Support', 'Mid'], 'Enchanter'], sett: [['Baron lane'], 'Juggernaut'], shen: [['Baron lane'], 'Warden'],
  singed: [['Baron lane'], 'Specialist'], sion: [['Baron lane'], 'Vanguard'], sivir: [['Dragon lane'], 'Marksman'],
  soraka: [['Support'], 'Enchanter'], swain: [['Mid', 'Support'], 'Battlemage'], teemo: [['Baron lane'], 'Specialist'],
  thresh: [['Support'], 'Catcher'], tristana: [['Dragon lane', 'Mid'], 'Marksman'], tryndamere: [['Baron lane'], 'Skirmisher'],
  'twisted-fate': [['Mid'], 'Burst'], twitch: [['Dragon lane'], 'Marksman'], urgot: [['Baron lane'], 'Juggernaut'],
  varus: [['Dragon lane'], 'Marksman'], vayne: [['Dragon lane', 'Baron lane'], 'Marksman'], veigar: [['Mid'], 'Burst'],
  vex: [['Mid'], 'Burst'], vladimir: [['Mid', 'Baron lane'], 'Battlemage'], volibear: [['Baron lane', 'Jungle'], 'Juggernaut'],
  warwick: [['Jungle', 'Baron lane'], 'Diver'], xayah: [['Dragon lane'], 'Marksman'], 'xin-zhao': [['Jungle'], 'Diver'],
  yasuo: [['Mid', 'Baron lane'], 'Skirmisher'], yone: [['Mid', 'Baron lane'], 'Skirmisher'], zed: [['Mid', 'Jungle'], 'Assassin'],
  zoe: [['Mid'], 'Burst'],
};

// --- WR-META (wr-meta.com): live tiers, rates, current base stats, builds, counters ----------
interface WrMetaChampion {
  id: string; name: string; url: string; classes: string[]; updated: string | null;
  portrait: string | null; splash: string | null; resource: string | null;
  ratings: Partial<Record<'damage' | 'toughness' | 'utility' | 'difficulty', number>>;
  stats: ChampionMeta['rates'];
  base: Partial<Record<'ad' | 'hp' | 'hpRegen' | 'as' | 'mana' | 'manaRegen' | 'ms' | 'armor' | 'mr', [number, number]>>;
  builds: ChampionMeta['builds']; counters: ChampionMeta['counters']; counterItems: string[];
  abilities: { key: Ability['key']; name: string; icon: string | null; cooldown: string | null; cost: string | null; effects: string[]; description: string }[];
  pc: { title: string; classes: string[]; roles: string[]; rangeType: string; adaptive: string; range: number | null; ms: number | null } | null;
  /** WR-META has a page but no data: the champion isn't in Wild Rift (yet). */
  placeholder?: boolean;
}
interface CatalogItem { name: string; icon: string | null; tone: string; stats: Item['stats']; effects: Item['effects']; cost: number | null; summary: string | null; description: string; boots?: boolean }
interface CatalogRune { name: string; icon: string | null; tone: string; keystone: boolean; path?: string; summary: string | null; description: string }
interface CatalogSpell { name: string; icon: string | null; description: string; cooldown: string | null }
const wrmeta = wrmetaJson as unknown as {
  source: string; patch: string | null; scraped: string; champions: Record<string, WrMetaChampion>;
  catalog?: { items: Record<string, CatalogItem>; runes: Record<string, CatalogRune>; spells: Record<string, CatalogSpell> };
};
export const metaInfo = { source: wrmeta.source, patch: wrmeta.patch, scraped: wrmeta.scraped };

/** Lanes WR-META lists for the champion, most picked first (Diamond+), then lanes it only has a build or counters for. */
function metaPositions(m: WrMetaChampion): Position[] {
  const rated = (Object.entries(m.stats) as [Position, Partial<Record<string, MetaRates>>][])
    .sort((a, b) => (b[1]['Diamond+']?.pick ?? 0) - (a[1]['Diamond+']?.pick ?? 0))
    .map(([p]) => p);
  const other = [...m.builds, ...m.counters].map((b) => b.role).filter((p): p is Position => !!p);
  return [...new Set([...rated, ...other])];
}

const toMeta = (m: WrMetaChampion): ChampionMeta => ({
  url: m.url, updated: m.updated, rates: m.stats, builds: m.builds, counters: m.counters, counterItems: m.counterItems,
});

/** WR-META's base stats are for the current patch, so they replace the wiki's (which are often placeholders). */
function metaStats(m: WrMetaChampion, wiki: Champion['stats'] | null): Champion['stats'] | null {
  const b = m.base;
  if (!b.hp || !b.ad || !b.armor || !b.mr) return null;
  return {
    hp: b.hp[0], hpLvl: b.hp[1], ad: b.ad[0], adLvl: b.ad[1], armor: b.armor[0], armorLvl: b.armor[1], mr: b.mr[0], mrLvl: b.mr[1],
    hp5: b.hpRegen?.[0] ?? wiki?.hp5 ?? null, hp5Lvl: b.hpRegen?.[1] ?? wiki?.hp5Lvl ?? null,
    mp: b.mana?.[0] ?? null, mpLvl: b.mana?.[1] ?? null,
    as: b.as?.[0] ?? wiki?.as ?? null, asLvl: b.as?.[1] ?? null,
    range: wiki?.range ?? m.pc?.range ?? 175,
    ms: b.ms?.[0] ?? wiki?.ms ?? m.pc?.ms ?? 340,
  };
}

const rating = (v: number | undefined) => (v == null ? 2 : Math.max(1, Math.min(3, Math.round(v / 33.4))));

/** A champion the wiki has no Wild Rift page for yet, built from WR-META (abilities, stats) and the PC data (range, subclass). */
function fromMeta(raw: WrMetaChampion): Champion {
  // The PC data is a fallback; drop it when it contradicts WR-META's classes (the wiki's PC entry for
  // Ambessa, for one, is a copy of Mel's: a ranged mage).
  const rangedClass = raw.classes.some((c) => c === 'Marksman' || c === 'Mage');
  const m = raw.pc && raw.pc.rangeType === 'Ranged' && !rangedClass && raw.classes.length ? { ...raw, pc: null } : raw;
  // No PC data (Wild Rift-only champions): guess range from the class.
  const ranged = m.pc ? m.pc.rangeType === 'Ranged' : rangedClass;
  const range = m.pc?.range ?? (ranged ? 525 : 175);
  const stats = metaStats(m, null) ?? {
    hp: null, hpLvl: null, ad: null, adLvl: null, armor: null, armorLvl: null, mr: null, mrLvl: null,
    hp5: null, hp5Lvl: null, mp: null, mpLvl: null, as: null, asLvl: null, range, ms: m.pc?.ms ?? 340,
  };
  stats.range = range;
  return {
    id: m.id, name: m.name, title: m.pc?.title ?? '',
    classes: m.classes.length ? m.classes : m.pc?.classes ?? [],
    roles: m.pc?.roles ?? [],
    positions: metaPositions(m),
    rangeType: m.pc?.rangeType ?? (ranged ? 'Ranged' : 'Melee'), adaptive: m.pc?.adaptive ?? (m.classes[0] === 'Mage' ? 'Magic' : 'Physical'), resource: m.resource ?? '',
    ratings: { damage: rating(m.ratings.damage), toughness: rating(m.ratings.toughness), utility: rating(m.ratings.utility), difficulty: rating(m.ratings.difficulty) },
    stats, estimatedStats: ['range'], price: {},
    icon: m.portrait, splash: m.splash,
    abilities: metaAbilities(m),
    builds: [], source: 'wr-meta', statsFromMeta: true, meta: toMeta(m),
  };
}

function metaAbilities(m: WrMetaChampion): Champion['abilities'] {
  return (m.abilities ?? []).map((a) => ({
    key: a.key, name: a.name, icon: a.icon, description: a.description,
    cooldown: a.cooldown ?? undefined, cost: a.cost ?? undefined,
    damageType: a.effects.filter((e) => /magic|physical|true/i.test(e)).join(', ') || undefined,
  }));
}

/** A few descriptions carry a growth formula, "10 + 5*x for 20" or "1 + (2-1)/17*(x-1) for 20" (x is the level): shown as its range over levels 1 to 15. */
const n1 = (v: number) => String(Math.round(v * 10) / 10);
const levelRanges = (s: string) => s
  .replace(/([\d.]+) \+ \(([\d.]+)-([\d.]+)\)\/(\d+)\*\(x-1\) for \d+/g, (_, a, b, c, d) => `${a} to ${n1(+a + ((+b - +c) / +d) * 14)} by level`)
  .replace(/([\d.]+) \+ ([\d.]+)\*x for \d+/g, (_, a, b) => `${n1(+a + +b)} to ${n1(+a + +b * 15)} by level`)
  .replace(/by level of target's/g, "(by level) of the target's");

const wikiChampions = (championsJson as unknown as Champion[]).map((c): Champion => {
  const m = wrmeta.champions[c.id]?.placeholder ? undefined : wrmeta.champions[c.id];
  const fb = FALLBACK[c.id];
  const ms = m && metaStats(m, c.stats);
  // Lanes: WR-META's current ones, else the wiki's, else the curated fallback.
  const mPos = m ? metaPositions(m) : [];
  // The wiki writes 'Baron Lane' / 'Dragon Lane'; the site's ids are 'Baron lane' / 'Dragon lane'.
  const wikiPos = c.positions.map((p) => p.replace(/ Lane$/, ' lane') as Position);
  const positions = mPos.length ? mPos : wikiPos.length ? wikiPos : fb?.[0] ?? [];
  const estimatedRole = !c.roles.length && !!fb;
  return {
    ...c,
    // A few new champions have no ability write-ups on the wiki yet.
    abilities: c.abilities.length || !m ? c.abilities.map((a) => (/\*\(?x/.test(a.description) ? { ...a, description: levelRanges(a.description) } : a)) : metaAbilities(m),
    positions,
    roles: estimatedRole ? [fb[1]] : c.roles,
    classes: c.classes.length ? c.classes : m?.classes.length ? m.classes : fb?.[1] === 'Marksman' ? ['Marksman'] : c.classes,
    estimated: (!mPos.length && !c.positions.length && !!fb) || estimatedRole,
    source: 'wiki',
    ...(ms ? { stats: ms, statsFromMeta: true, estimatedStats: c.estimatedStats.filter((k) => k === 'range' || !m.base.ms) } : {}),
    meta: m ? toMeta(m) : undefined,
  };
});
const wikiIds = new Set(wikiChampions.map((c) => c.id));

export const champions: Champion[] = [
  ...wikiChampions,
  ...Object.values(wrmeta.champions).filter((m) => !wikiIds.has(m.id) && !m.placeholder && m.abilities?.length).map(fromMeta),
].sort((a, b) => a.name.localeCompare(b.name));

// --- Items, runes and spells: the wiki's, plus newer ones WR-META builds use ----------------------
const norm = (n: string) => n.replace(/[’‘]/g, "'").trim();
const RUNE_ALIAS: Record<string, string> = { 'Eyeball Collector': 'Eyeball Collection', 'Grasp of Undying': 'Grasp of the Undying' };
/** WR-META's spelling of a rune → the name used here. */
export const canonRune = (n: string) => RUNE_ALIAS[norm(n)] ?? norm(n);
/** WR-META's spelling (or older name) of an item → the name used here. */
const ITEM_ALIAS: Record<string, string> = {
  'Hextech Roketbelt': 'Hextech Rocketbelt', 'Immortal Treds': 'Immortal Treads',
  "Dominik's Regards": "Lord Dominik's Regards", Soulstealer: 'Awakened Soulstealer',
};
export const canonItem = (n: string) => ITEM_ALIAS[norm(n)] ?? norm(n);
const slugify = (n: string) => norm(n).toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const catalog = wrmeta.catalog ?? { items: {}, runes: {}, spells: {} };

const wikiItems = itemsJson as unknown as Item[];
const wikiItemNames = new Set(wikiItems.map((i) => i.name));
export const items: Item[] = [
  ...wikiItems,
  ...Object.values(catalog.items).filter((c) => !wikiItemNames.has(canonItem(c.name)) && c.cost).map((c): Item => ({
    id: slugify(c.name), name: norm(c.name),
    category: c.boots || /(boots|shoes|greaves|treads|steelcaps|crushers)/i.test(c.name) ? 'boots' : (c.cost ?? 0) >= 2000 ? 'legendary' : (c.cost ?? 0) >= 1000 ? 'epic' : 'basic',
    tier: null, menu: [], stats: c.stats, effects: c.effects, recipe: [], buildsInto: [], cost: c.cost, icon: c.icon, source: 'wr-meta',
  })),
];

const wikiRunes = runesJson as unknown as Rune[];
const wikiRuneNames = new Set(wikiRunes.map((r) => r.name));
// New runes without a path in the data take the path most runes of the same colour have.
const toneVotes = new Map<string, Map<string, number>>();
for (const c of Object.values(catalog.runes)) {
  const w = wikiRunes.find((r) => r.name === canonRune(c.name));
  const path = w?.path ?? c.path;
  if (!path || path === 'Keystone') continue;
  const m = toneVotes.get(c.tone) ?? new Map<string, number>();
  m.set(path, (m.get(path) ?? 0) + 1);
  toneVotes.set(c.tone, m);
}
const pathForTone = (tone: string) => [...(toneVotes.get(tone) ?? new Map()).entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
export const runes: Rune[] = [
  ...wikiRunes,
  ...Object.values(catalog.runes).filter((c) => !wikiRuneNames.has(canonRune(c.name))).map((c): Rune => ({
    id: slugify(c.name), name: canonRune(c.name),
    path: (c.keystone ? 'Keystone' : c.path ?? pathForTone(c.tone) ?? 'Domination') as Rune['path'],
    slot: 'New', row: c.keystone ? 1 : 4, description: c.summary ? `${c.summary}. ${c.description}` : c.description, icon: c.icon, source: 'wr-meta',
  })),
];

const wikiSpells = (spellsJson as unknown as Spell[]).filter((s) => !/Recall/.test(s.name));
const wikiSpellNames = new Set(wikiSpells.map((s) => s.name));
export const spells: Spell[] = [
  ...wikiSpells,
  ...Object.values(catalog.spells).filter((c) => !wikiSpellNames.has(c.name)).map((c): Spell => ({
    id: slugify(c.name), name: c.name, cooldown: c.cooldown ?? undefined, effect: c.description.replace(/\n*Cooldown:.*$/s, ''), icon: c.icon, source: 'wr-meta',
  })),
];
export { meta };

export const championById = new Map(champions.map((c) => [c.id, c]));
export const itemByName = new Map(items.map((i) => [i.name, i]));
export const itemById = new Map(items.map((i) => [i.id, i]));
export const runeByName = new Map(runes.map((r) => [r.name, r]));
// Also find items and runes by WR-META's spelling (curly apostrophes, older names, typos).
for (const c of Object.values(catalog.items)) {
  const i = itemByName.get(canonItem(c.name));
  if (i && !itemByName.has(c.name)) itemByName.set(c.name, i);
}
for (const [from, to] of Object.entries(ITEM_ALIAS)) {
  const i = itemByName.get(to);
  if (i) for (const k of [from, from.replace(/'/g, '’')]) if (!itemByName.has(k)) itemByName.set(k, i);
}
for (const i of items) if (i.name.includes("'")) itemByName.set(i.name.replace(/'/g, '’'), i);
for (const [from, to] of Object.entries(RUNE_ALIAS)) { const r = runeByName.get(to); if (r && !runeByName.has(from)) runeByName.set(from, r); }
export const spellByName = new Map(spells.map((s) => [s.name, s]));

export const POSITIONS: { id: Position; label: string; short: string }[] = [
  { id: 'Baron lane', label: 'Baron Lane', short: 'Baron' },
  { id: 'Jungle', label: 'Jungle', short: 'Jungle' },
  { id: 'Mid', label: 'Mid Lane', short: 'Mid' },
  { id: 'Dragon lane', label: 'Dragon Lane', short: 'Dragon' },
  { id: 'Support', label: 'Support', short: 'Support' },
];
export const CLASSES = ['Fighter', 'Tank', 'Mage', 'Assassin', 'Marksman', 'Support'] as const;
export const RUNE_PATHS = ['Keystone', 'Domination', 'Precision', 'Resolve', 'Inspiration'] as const;
export const MAX_LEVEL = 15;

export const statAt = (base: number | null, growth: number | null, level: number) =>
  base == null || (growth == null && level > 1) ? null : base + (growth ?? 0) * (level - 1);
/** Rates for a lane and bracket (default: the champion's main lane, Diamond+). */
export function ratesOf(c: Champion, lane?: Position, bracket: keyof NonNullable<ChampionMeta['rates'][Position]> = 'Diamond+'): MetaRates | undefined {
  const r = c.meta?.rates;
  if (!r) return undefined;
  return (lane && r[lane]?.[bracket]) || r[c.positions[0]]?.[bracket] || Object.values(r)[0]?.[bracket];
}
export const TIER_ORDER = ['S+', 'S', 'A', 'B', 'C', 'D'];


/** The in-game shop tabs an item sits under, so players know where to look for it mid-game. */
export type ShopTab = 'Physical' | 'Magic' | 'Defense' | 'Support' | 'Boots';
const MENU_TAB: Record<string, ShopTab> = { physical: 'Physical', magical: 'Magic', magic: 'Magic', defense: 'Defense', support: 'Support' };
export function shopTabs(i: Item): ShopTab[] {
  if (i.category === 'boots') return ['Boots'];
  const tabs = [...new Set(i.menu.map((m) => MENU_TAB[m]).filter((t): t is ShopTab => !!t))];
  if (tabs.length) return tabs;
  // Items with no listed tab: read it from their stats.
  const has = (...k: string[]) => i.stats.some((s) => k.includes(s.key));
  if (has('ad', 'as', 'crit', 'armpen', 'armpenflat', 'lifesteal')) return ['Physical'];
  if (has('ap', 'mpen', 'mpenflat')) return ['Magic'];
  if (has('armor', 'mr', 'hp')) return ['Defense'];
  return [];
}
