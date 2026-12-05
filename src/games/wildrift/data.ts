import championsJson from './data/champions.json';
import itemsJson from './data/items.json';
import runesJson from './data/runes.json';
import spellsJson from './data/spells.json';
import meta from './data/meta.json';
import imageSources from './data/image-sources.json';
import { registerImageSources } from '../../components/Img';
import type { Champion, Item, Position, Rune, Spell } from './types';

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

export const champions = (championsJson as unknown as Champion[]).map((c) => {
  const fb = FALLBACK[c.id];
  if (!fb) return c;
  const estimatedPositions = !c.positions.length;
  const estimatedRole = !c.roles.length;
  return {
    ...c,
    positions: estimatedPositions ? fb[0] : c.positions,
    roles: estimatedRole ? [fb[1]] : c.roles,
    classes: c.classes.length ? c.classes : fb[1] === 'Marksman' ? ['Marksman'] : c.classes,
    estimated: estimatedPositions || estimatedRole,
  };
});
export const items = itemsJson as unknown as Item[];
export const runes = runesJson as unknown as Rune[];
export const spells = (spellsJson as unknown as Spell[]).filter((s) => !/Recall/.test(s.name));
export { meta };

export const championById = new Map(champions.map((c) => [c.id, c]));
export const itemByName = new Map(items.map((i) => [i.name, i]));
export const itemById = new Map(items.map((i) => [i.id, i]));
export const runeByName = new Map(runes.map((r) => [r.name, r]));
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
export const wikiUrl = (c: Champion) => `https://leagueoflegends.fandom.com/wiki/${encodeURIComponent(c.name.replace(/ /g, '_'))}/WR`;
export const itemWikiUrl = (i: Item) => `https://leagueoflegends.fandom.com/wiki/${encodeURIComponent((i.name + ' (Wild Rift)').replace(/ /g, '_'))}`;
