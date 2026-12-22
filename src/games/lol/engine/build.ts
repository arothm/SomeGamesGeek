// Suggests a build for a champion in a lane: a legal item order with boots, runes and summoner spells, each with a reason
// from the champion's own kit. Everything is worked out from the kit (kit.ts) and the item list: there are no match statistics here.
import { itemByName, type Champion, type Item, type Lane, type Spell } from '../data';
import { kitOf, list, isTanky, type Kit } from './kit';
import { POOL, against, bonus, critOf, has, nameOr, needsMana, noAttackSpeed, plain, type Style } from './items';
import { pickRunes, pickSpells, type Pick, type RunePage } from './runes';

export type { Pick, RunePage, Style };

export interface BuildPlan {
  style: Style; label: string;
  /** One sentence on what the build goes for. */
  idea: string;
  start: Pick<Item>[];
  /** Five items in buying order. In the support lane the first is the free quest upgrade. */
  items: Pick<Item>[];
  boots: Pick<Item>;
  /** The boots come after this many items. */
  bootsAfter: number;
  runes: RunePage;
  spells: Pick<Spell>[];
  /** What to swap in when the game asks for it. */
  options: Pick<Item>[];
}

export const STYLE_LABEL: Record<Style, string> = {
  crit: 'Critical strikes', onhit: 'On-hit attacks', 'caster-ad': 'Attack damage caster', 'crit-fighter': 'Melee critical strikes', skirmisher: 'On-hit fighter',
  bruiser: 'Bruiser', lethality: 'Lethality', tank: 'Tank', 'tank-support': 'Engage support', enchanter: 'Heals and shields', 'ap-burst': 'Burst mage',
  'ap-assassin': 'Magic assassin', 'ap-dot': 'Sustained magic damage', 'ap-poke': 'Long-range magic', 'ap-onhit': 'Magic on-hit', 'ap-fighter': 'Magic bruiser',
};

/** Champions whose class alone points the wrong way: how the kit actually deals its damage. */
const STYLE_OF: Record<string, Style | Partial<Record<Lane, Style>>> = {
  akali: 'ap-assassin', annie: 'ap-burst', ashe: { Bot: 'crit', Support: 'lethality' }, 'aurelion-sol': 'ap-dot', aurora: 'ap-burst', azir: 'ap-onhit', bard: 'enchanter', belveth: 'skirmisher', brand: 'ap-dot', camille: 'bruiser',
  chogath: 'tank', corki: 'caster-ad', diana: 'ap-assassin', 'dr-mundo': 'tank', ekko: 'ap-assassin', elise: 'ap-assassin', evelynn: 'ap-assassin', ezreal: 'caster-ad', fiddlesticks: 'ap-dot', fiora: 'bruiser', fizz: 'ap-assassin',
  galio: { Mid: 'ap-fighter', Support: 'tank-support' }, gangplank: 'crit-fighter', gnar: 'bruiser', gragas: { Jungle: 'tank', Top: 'tank', Mid: 'ap-burst' }, graves: 'crit', gwen: 'ap-onhit', heimerdinger: 'ap-dot', irelia: 'skirmisher',
  ivern: 'enchanter', jax: 'skirmisher', jayce: 'lethality', kaisa: 'onhit', kalista: 'onhit', karma: { Support: 'enchanter', Mid: 'ap-burst', Top: 'ap-burst' }, kassadin: 'ap-burst', katarina: 'ap-assassin', kayle: 'ap-onhit', kayn: 'bruiser',
  kennen: 'ap-burst', kindred: 'onhit', kled: 'bruiser', kogmaw: 'onhit', lillia: 'ap-fighter', locke: 'ap-assassin', lux: 'ap-poke', malphite: { Mid: 'ap-burst' }, 'master-yi': 'skirmisher', mel: 'ap-poke', mordekaiser: 'ap-fighter',
  morgana: 'ap-dot', nasus: 'bruiser', neeko: 'ap-burst', nidalee: 'ap-burst', nilah: 'crit-fighter', nocturne: 'bruiser', orianna: 'ap-burst', pantheon: 'lethality', poppy: 'tank', pyke: 'lethality', quinn: 'crit', rakan: 'enchanter',
  rengar: 'lethality', riven: 'bruiser', rumble: 'ap-fighter', samira: 'crit', senna: 'lethality', seraphine: { Support: 'enchanter', Bot: 'ap-poke' }, shaco: { Support: 'ap-dot', Jungle: 'lethality' }, shyvana: 'ap-fighter',
  singed: 'ap-fighter', smolder: 'caster-ad', swain: 'ap-fighter', sylas: 'ap-fighter', 'tahm-kench': { Top: 'tank', Support: 'tank-support' }, taliyah: 'ap-burst', taric: { Support: 'tank-support', Mid: 'tank' }, teemo: 'ap-onhit', thresh: 'tank-support', trundle: 'skirmisher',
  tryndamere: 'crit-fighter', 'twisted-fate': 'ap-burst', twitch: 'onhit', udyr: 'tank', varus: 'onhit', vayne: 'onhit', veigar: 'ap-burst', viego: 'skirmisher', viktor: 'ap-burst', vladimir: 'ap-fighter', volibear: 'tank', warwick: 'skirmisher',
  yasuo: 'crit-fighter', yone: 'crit-fighter', yunara: 'crit', zaahen: 'bruiser', ziggs: 'ap-poke', zilean: 'enchanter', zoe: 'ap-poke', zyra: 'ap-dot',
};

export function styleOf(c: Champion, lane: Lane): Style {
  const own = STYLE_OF[c.id];
  const set = typeof own === 'string' ? own : own?.[lane];
  if (set) return set;
  const k = kitOf(c), support = lane === 'Support';
  if (k.archetype === 'enchanter') return 'enchanter';
  if (k.archetype === 'tank' || (k.archetype === 'catcher' && !k.ranged)) return support ? 'tank-support' : 'tank';
  if (k.damageType === 'magic') {
    return k.archetype === 'assassin' ? 'ap-assassin' : k.archetype === 'artillery' ? 'ap-poke' : k.archetype === 'battlemage' || k.archetype === 'catcher' ? 'ap-dot'
      : k.archetype === 'burst' || k.archetype === 'specialist' ? 'ap-burst' : 'ap-fighter';
  }
  return k.archetype === 'marksman' ? 'crit' : k.archetype === 'assassin' ? 'lethality' : 'bruiser';
}

const IDEA: Record<Style, (k: Kit) => string> = {
  crit: (k) => `${k.champ.name} deals most damage with basic attacks from ${k.range} range, so attack damage, attack speed and critical strikes come first.`,
  onhit: (k) => `${nameOr(k.onHits, 'The kit')} makes every basic attack count, so attack speed and on-hit effects come first.`,
  'caster-ad': (k) => `${k.champ.name} mixes abilities${k.poke ? ` like ${k.poke.name}` : ''} with basic attacks, so attack damage, haste and effects after a cast come first.`,
  'crit-fighter': (k) => `${k.champ.name}'s hits scale with attack damage and can strike critically, so critical chance comes first and survival right after.`,
  skirmisher: (k) => `${k.champ.name} wins long fights with basic attacks, so on-hit damage and attack speed come first, then durability.`,
  bruiser: (k) => `${k.champ.name} has to stay close to deal damage, so each item adds both damage and staying power.`,
  lethality: (k) => `${k.champ.name}'s abilities deal physical damage in a short burst, so armor penetration and attack damage come first.`,
  tank: (k) => `${k.champ.name} ${k.hardCC.length ? `starts fights with ${k.hardCC[0].name}` : 'stands in front'}, so health and resistances come first.`,
  'tank-support': (k) => `${k.champ.name} ${k.hardCC.length ? `starts fights with ${k.hardCC[0].name}` : 'protects the team'} on a support's gold, so cheap items that protect allies come first.`,
  enchanter: (k) => (k.helps.length ? `${list(k.helps.slice(0, 2).map((a) => a.name))} ${k.helps.length > 1 ? 'keep' : 'keeps'} allies alive, so items that add to heals and shields come first.` : `${k.champ.name} supports the team, so utility and haste come first.`),
  'ap-burst': (k) => `${k.champ.name} lands abilities together for one big burst, so ability power and magic penetration come first.`,
  'ap-assassin': (k) => `${k.dashes.length ? `${k.dashes[0].name} gets ${k.champ.name} in range` : `${k.champ.name} gets close`} for a fast combo, so burst, ability power and magic penetration come first.`,
  'ap-dot': (k) => `${k.champ.name} keeps dealing magic damage through a fight, so burns, haste and ability power come first.`,
  'ap-poke': (k) => `${k.poke ? `${k.poke.name} reaches ${k.poke.reach} units` : `${k.champ.name} fights from far away`}, so items that reward long-range hits come first.`,
  'ap-onhit': (k) => `${nameOr(k.onHits, 'The kit')} adds to basic attacks, so attack speed and ability power come together.`,
  'ap-fighter': (k) => `${k.champ.name} deals magic damage up close, so ability power comes with health and damage that grows in long fights.`,
};

const conflict = (a: Item, b: Item) => a.id === b.id || !!a.group?.some((g) => b.group?.includes(g));

/** Can this champion use the item at all? */
export function allowed(i: Item, k: Kit): boolean {
  if (i.champion && i.champion !== k.champ.id) return false;
  if (needsMana(i) && !k.mana) return false;
  return !(i.name === "Runaan's Hurricane" && !k.ranged);
}

/** The free upgrade at the end of the support quest. */
function questItem(k: Kit, style: Style): Pick<Item> {
  const n = k.champ.name, cc = k.hardCC.find((a) => a.ability.key !== 'R') ?? k.hardCC[0];
  const pick = (name: string, why: string): Pick<Item> => ({ value: itemByName.get(name)!, why });
  const sleigh = () => pick('Solstice Sleigh', `${cc.name} sets it off: health and speed for you and an ally.`);
  if (style === 'enchanter') return k.helps.length ? pick('Dream Maker', `${k.helps[0].name} hands its two bubbles to an ally: one lowers damage taken, one adds damage.`) : cc ? sleigh() : pick('Dream Maker', `Protects an ally whenever ${n} helps them.`);
  if (style === 'tank-support') return k.hardCC.some((a) => a.dash && a.ability.key !== 'R') || !cc ? pick('Celestial Opposition', `${n} goes in first, and this cuts the damage of the answer.`) : sleigh();
  if (style.startsWith('ap-')) return pick("Zaz'Zak's Realmspike", `${k.poke?.name ?? `${n}'s damage`} sets off its explosion for extra magic damage.`);
  return pick('Bloodsong', `${n} attacks after abilities, and the target then takes more damage from everyone.`);
}

const SURVIVAL = new Set(['Guardian Angel', "Jak'Sho, The Protean", "Death's Dance", 'Mercurial Scimitar', 'Maw of Malmortius', 'Immortal Shieldbow', "Wit's End", 'Bloodthirster']);
const DEALERS = new Set<Style>(['crit', 'onhit', 'caster-ad', 'crit-fighter', 'lethality']);
const pierces = (i: Item) => i.stats.some((t) => (t.key === 'mpen' || t.key === 'armpen') && t.percent);
/** Yasuo and Yone double their critical chance, so two items reach 100%. */
const critFactor = (k: Kit) => (/critical strike chance is doubled/i.test(k.abilities[0].ability.description) ? 2 : 1);

function pickItems(k: Kit, lane: Lane, style: Style, opp?: Kit): { items: Pick<Item>[]; options: Pick<Item>[] } {
  const quest = lane === 'Support' ? questItem(k, style) : undefined;
  const pool = POOL[style].map(([name, start], order) => {
    const value = itemByName.get(name);
    if (!value) throw new Error(`Unknown item ${name}`);
    const [b, bWhy] = bonus(value, k, lane), [o, oWhy] = against(value, k, opp);
    // A support's gold buys cheap items.
    const own = start + b + (quest ? (2600 - value.cost) / 400 : 0);
    return { value, order, own, score: own + o, why: o >= 1.2 && oWhy ? oWhy : bWhy ?? plain(value, k) };
  }).filter((x) => allowed(x.value, k) && !(quest && conflict(x.value, quest.value)));
  type Entry = (typeof pool)[number];
  const tank = style === 'tank' || style === 'tank-support';
  const choose = (key: 'own' | 'score') => {
    const out: Entry[] = [];
    let left = pool.slice();
    const count = (f: (i: Item) => boolean) => out.filter((x) => f(x.value)).length;
    const rate = (x: Entry) => {
      const i = x.value, armor = has(i, 'armor'), mr = has(i, 'mr');
      let s = x[key];
      // Spread the resistances instead of stacking one kind, and never leave a tank without one of them.
      if (armor && !mr) s -= Math.max(0, count((j) => has(j, 'armor') && !has(j, 'mr')) - (tank ? 1 : 0)) * 2.2;
      if (mr && !armor) s -= Math.max(0, count((j) => has(j, 'mr') && !has(j, 'armor')) - (tank ? 1 : 0)) * 2.4;
      if (style === 'tank' && out.length >= 3 && ((mr && !count((j) => has(j, 'mr'))) || (armor && !count((j) => has(j, 'armor'))))) s += 5;
      // One or two survival items are enough for a damage dealer, and one item against resistances.
      if (DEALERS.has(style) && SURVIVAL.has(i.name)) s -= count((j) => SURVIVAL.has(j.name)) * 1.4;
      if (pierces(i)) s -= count(pierces) * 4;
      return s;
    };
    while (out.length < (quest ? 4 : 5) && left.length) {
      const best = left.reduce((a, b) => (rate(b) > rate(a) ? b : a));
      out.push(best);
      const crit = out.reduce((s, x) => s + critOf(x.value), 0) * critFactor(k);
      left = left.filter((x) => !conflict(x.value, best.value) && !(critOf(x.value) && crit >= 100));
    }
    return out;
  };
  const chosen = choose('score');
  const before = opp ? new Set(choose('own').map((x) => x.value.id)) : null;
  const items: Pick<Item>[] = [...chosen].sort((a, b) => a.order - b.order).map((x) => ({ value: x.value, why: x.why, changed: !!before && !before.has(x.value.id) }));
  if (quest) items.unshift(quest);
  const options = pool.filter((x) => !chosen.includes(x) && x.score > 1).sort((a, b) => b.score - a.score).slice(0, 4).map((x) => ({ value: x.value, why: x.why }));
  return { items, options };
}

function pickBoots(k: Kit, style: Style, opp?: Kit): Pick<Item> {
  const n = k.champ.name, main = k.helps[0] ?? k.poke ?? k.abilities.find((a) => a.ability.key === 'Q')!;
  const b = (name: string, why: string, changed = false): Pick<Item> => ({ value: itemByName.get(name)!, why, changed });
  const greaves = () => b("Berserker's Greaves", `Attack speed for ${n}'s basic attacks.`);
  const steel = () => b('Plated Steelcaps', `${n} fights up close, and these cut the damage of basic attacks.`);
  const base = (): Pick<Item> => {
    switch (style) {
      case 'crit': case 'onhit': case 'crit-fighter':
        return noAttackSpeed(k) || k.autos < 0.5 && !/attack speed/i.test(k.abilities.map((a) => a.ability.description).join()) ? b('Boots of Swiftness', `${n} gains little from attack speed, so movement speed is worth more.`) : greaves();
      case 'skirmisher': return k.autos >= 0.85 ? greaves() : steel();
      case 'ap-onhit': return k.autos >= 0.5 && k.ranged ? greaves() : b("Sorcerer's Shoes", `Magic penetration for ${n}'s attacks and abilities.`);
      case 'ap-burst': case 'ap-assassin': case 'ap-poke': case 'ap-dot': return b("Sorcerer's Shoes", `Magic penetration makes ${main.damaging ? main.name : `${n}'s damage`} hit harder.`);
      case 'enchanter': case 'caster-ad': case 'lethality': return b('Ionian Boots of Lucidity', `Haste brings ${main.name} and summoner spells back sooner.`);
      case 'tank-support': return b('Boots of Swiftness', `${n} has to reach the enemy first, so movement speed matters most.`);
      case 'ap-fighter': return k.ranged || k.champ.ratings.toughness < 2 ? b("Sorcerer's Shoes", `Magic penetration makes ${n}'s damage hit harder.`) : steel();
      default: return steel();
    }
  };
  const first = base();
  if (opp && ['bruiser', 'skirmisher', 'tank', 'tank-support', 'ap-fighter', 'crit-fighter'].includes(style)) {
    const e = opp.champ.name;
    if (opp.damageType === 'magic') return b("Mercury's Treads", `${e} deals magic damage${opp.hardCC.length ? ` and has ${opp.hardCC[0].name}` : ''}: magic resist and shorter crowd control.`, true);
    if (opp.damageType === 'physical' && opp.autos >= 0.5) return b('Plated Steelcaps', `${e} relies on basic attacks, and these cut their damage.`, first.value.name !== 'Plated Steelcaps');
  }
  return first;
}

function pickStart(k: Kit, lane: Lane, style: Style): Pick<Item>[] {
  const n = k.champ.name;
  const one = (name: string, why: string): Pick<Item> => ({ value: itemByName.get(name)!, why });
  if (lane === 'Jungle') {
    const pet = isTanky(k) ? one('Mosstomper Seedling', `${n} stays in fights for a long time, where its shield helps most.`)
      : k.champ.ratings.mobility <= 1 ? one('Gustwalker Hatchling', `${n} has little mobility, so its speed helps to reach a lane.`) : one('Scorchclaw Pup', `Its slowing burn helps ${n} stay on a target during a gank.`);
    return [pet, one('Health Potion', 'For the first clear.')];
  }
  if (lane === 'Support') return [one('World Atlas', 'Starts the support quest, which ends in a free upgrade.'), one('Health Potion', 'For the first trades.')];
  const first = style === 'tank' ? one("Doran's Helm", `Health and resistances for ${n} from the first wave.`)
    : style === 'onhit' ? one("Doran's Bow", `Attack speed for ${n}'s first trades.`)
    : style.startsWith('ap-') ? one("Doran's Ring", `Ability power and health${k.mana ? ', and mana back' : ''} for ${n}'s first trades.`)
    : one("Doran's Blade", `Attack damage, health and a little healing for ${n}'s first trades.`);
  return [first, one('Health Potion', 'With the gold that is left.')];
}

const cache = new Map<string, BuildPlan>();

/** The suggested build, or the same build adapted to a lane opponent. */
export function buildFor(c: Champion, lane: Lane, opp?: Champion): BuildPlan {
  const key = `${c.id}|${lane}|${opp?.id ?? ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const k = kitOf(c), o = opp && kitOf(opp), style = styleOf(c, lane);
  const plan: BuildPlan = {
    style, label: STYLE_LABEL[style], idea: IDEA[style](k), start: pickStart(k, lane, style), ...pickItems(k, lane, style, o),
    boots: pickBoots(k, style, o),
    // Boots after the first item; a melee champion with two basic dashes can wait for them until after the second.
    bootsAfter: lane !== 'Support' && !k.ranged && k.dashes.filter((a) => a.ability.key !== 'R').length >= 2 ? 2 : 1,
    runes: pickRunes(k, lane, style, o), spells: pickSpells(k, lane, style, o),
  };
  if (cache.size > 400) cache.clear();
  cache.set(key, plan);
  return plan;
}

/** Why a build would not be allowed or makes no sense: empty when it is fine. For the checks. */
export function problems(c: Champion, lane: Lane, b: BuildPlan): string[] {
  const k = kitOf(c), out: string[] = [], all = b.items.map((x) => x.value), r = b.runes;
  if (all.length !== 5) out.push(`${all.length} items`);
  if (b.boots.value?.tier !== 'boots' || b.boots.value.upgradeOf != null) out.push('boots');
  const magic = b.style.startsWith('ap-') || b.style === 'enchanter';
  all.forEach((i, n) => {
    const quest = i.upgradeOf != null;
    if (i.tier !== 'legendary') out.push(`${i.name} is ${i.tier}`);
    if (quest ? lane !== 'Support' : !allowed(i, k)) out.push(`${i.name} not allowed`);
    all.slice(n + 1).forEach((j) => { if (conflict(i, j)) out.push(`${i.name} with ${j.name}`); });
    const ad = has(i, 'ad', 'lethality', 'crit'), ap = has(i, 'ap');
    if (magic ? ad && !ap : ap && !ad) out.push(`${i.name} on ${b.style}`);
  });
  if (all.filter((i) => i.upgradeOf === itemByName.get('World Atlas')!.id).length !== (lane === 'Support' ? 1 : 0)) out.push('quest item');
  if (lane === 'Jungle' ? !b.start.some((s) => s.value.tags.includes('Jungle') && s.value.tier === 'starter') || !b.spells.some((s) => s.value.name === 'Smite') : b.spells.some((s) => s.value.name === 'Smite')) out.push('jungle start');
  if (new Set(b.spells.map((s) => s.value.id)).size !== 2) out.push('spells');
  if (all.reduce((s, i) => s + critOf(i), 0) * critFactor(k) > 100) out.push('too much critical chance');
  if (r.primary === r.secondary || !r.keystone.value.keystone || r.shards.filter(Boolean).length !== 3 || r.first.some((x) => x.value.path !== r.primary) || r.second.some((x) => x.value.path !== r.secondary)
    || new Set(r.first.map((x) => x.value.row)).size !== 3 || new Set(r.second.map((x) => x.value.row)).size !== 2) out.push('rune page');
  for (const x of [...b.items, b.boots, ...b.start, ...b.spells, r.keystone, ...r.first, ...r.second, ...b.options]) if (!x.why || /undefined|null|NaN|\u2014/.test(x.why)) out.push(`reason for ${x.value?.name}: ${x.why}`);
  return out;
}
