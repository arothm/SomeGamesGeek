// Builds an item path, runes and summoner spells for a champion against a specific opponent.
// Starts from WR-META's current build for the lane, else the wiki's recommended loadout (its date is
// shown), else an archetype template, then adapts boots, defensive items, anti-heal and spells.
// (Boot enchantments left the game in patch 7.2: tier-3 boots and full items such as Zhonya's Hourglass replace them.)
import type { Champion, Item, Position, Rune, Spell } from '../types';
import { itemByName, runeByName, spellByName, runes, metaInfo, canonRune, POSITIONS } from '../data';
import { itemWhy } from './itemReasons';
import { kitOf, isSquishy, isTanky, type AbilityTraits, type Archetype, type Kit } from './kit';
import { runeFit } from './runeWhy';

export interface Pick<T> { value: T; why?: string; changed?: boolean }

export interface BuildPlan {
  source: string;
  boots: Pick<Item> | undefined;
  /** Where the boots go in the buy order: after this many items (the current builds buy them second). */
  bootsAfter: number;
  items: Pick<Item>[];
  keystone: Pick<Rune> | undefined;
  primary: Pick<Rune>[];
  secondary: Pick<Rune> | undefined;
  spells: Pick<Spell>[];
}

interface Template { boots: string; items: string[]; runes: string[]; spells: [string, string] }

/** Archetype starting points (names must exist in the item / rune data; missing ones are skipped). */
const TEMPLATES: Record<Archetype, Template> = {
  marksman: {
    boots: "Berserker's Greaves",
    items: ['Infinity Edge', 'Navori Quickblades', 'Bloodthirster', 'Phantom Dancer', 'Guardian Angel', 'Mortal Reminder'],
    runes: ['Lethal Tempo', 'Brutal', 'Coup de Grace', 'Legend: Alacrity', 'Bone Plating'], spells: ['Flash', 'Heal'],
  },
  burst: {
    boots: 'Boots of Mana',
    items: ["Luden's Echo", 'Infinity Orb', "Rabadon's Deathcap", 'Horizon Focus', 'Cosmic Drive', "Zhonya's Hourglass"],
    runes: ['Electrocute', 'Sudden Impact', 'Chain Assault', 'Eyeball Collection', 'Transcendence'], spells: ['Flash', 'Ignite'],
  },
  artillery: {
    boots: 'Boots of Mana',
    items: ["Luden's Echo", 'Horizon Focus', "Rabadon's Deathcap", 'Infinity Orb', 'Cosmic Drive', "Archangel's Staff"],
    runes: ['Arcane Comet', 'Scorch', 'Chain Assault', 'Eyeball Collection', 'Manaflow Band'], spells: ['Flash', 'Ignite'],
  },
  battlemage: {
    boots: 'Ionian Boots of Lucidity',
    items: ["Liandry's Torment", "Rylai's Crystal Scepter", 'Riftmaker', "Rabadon's Deathcap", 'Morellonomicon', 'Infinity Orb'],
    runes: ['Arcane Comet', 'Scorch', 'Chain Assault', 'Eyeball Collection', 'Transcendence'], spells: ['Flash', 'Ignite'],
  },
  'assassin-ad': {
    boots: 'Boots of Dynamism',
    items: ["Youmuu's Ghostblade", 'Duskblade of Draktharr', 'Edge of Night', "Serylda's Grudge", 'Hubris', 'The Collector'],
    runes: ['Electrocute', 'Sudden Impact', 'Cheap Shot', 'Eyeball Collection', 'Coup de Grace'], spells: ['Flash', 'Ignite'],
  },
  'assassin-ap': {
    boots: 'Boots of Mana',
    items: ['Lich Bane', 'Infinity Orb', "Rabadon's Deathcap", 'Awakened Soulstealer', 'Cosmic Drive', 'Riftmaker'],
    runes: ['Electrocute', 'Sudden Impact', 'Cheap Shot', 'Eyeball Collection', 'Coup de Grace'], spells: ['Flash', 'Ignite'],
  },
  juggernaut: {
    boots: 'Plated Steelcaps',
    items: ['Black Cleaver', "Sterak's Gage", "Death's Dance", 'Sundered Sky', 'Kaenic Rookern', "Dead Man's Plate"],
    runes: ['Conqueror', 'Triumph', 'Last Stand', 'Legend: Bloodline', 'Bone Plating'], spells: ['Flash', 'Ignite'],
  },
  diver: {
    boots: 'Plated Steelcaps',
    items: ['Trinity Force', 'Black Cleaver', "Sterak's Gage", "Death's Dance", 'Guardian Angel', 'Maw of Malmortius'],
    runes: ['Conqueror', 'Triumph', 'Last Stand', 'Legend: Haste', 'Bone Plating'], spells: ['Flash', 'Ignite'],
  },
  skirmisher: {
    boots: "Berserker's Greaves",
    items: ['Blade of the Ruined King', 'Trinity Force', "Sterak's Gage", "Death's Dance", 'Guardian Angel', 'Maw of Malmortius'],
    runes: ['Conqueror', 'Triumph', 'Coup de Grace', 'Legend: Alacrity', 'Bone Plating'], spells: ['Flash', 'Ignite'],
  },
  'fighter-ap': {
    boots: 'Mercury\'s Treads',
    items: ['Riftmaker', "Liandry's Torment", "Rabadon's Deathcap", "Zhonya's Hourglass", 'Infinity Orb', 'Mantle of the Twelfth Hour'],
    runes: ['Conqueror', 'Triumph', 'Last Stand', 'Legend: Haste', 'Bone Plating'], spells: ['Flash', 'Ignite'],
  },
  tank: {
    boots: 'Plated Steelcaps',
    items: ['Sunfire Aegis', 'Heartsteel', "Dead Man's Plate", 'Force of Nature', "Randuin's Omen", "Amaranth's Twinguard"],
    runes: ['Grasp of the Undying', 'Font of Life', 'Bone Plating', 'Revitalize', 'Legend: Haste'], spells: ['Flash', 'Ignite'],
  },
  catcher: {
    boots: 'Ionian Boots of Lucidity',
    items: ["Zeke's Convergence", 'Locket of the Iron Solari', 'Dawnshroud', 'Thornmail', 'Force of Nature', "Randuin's Omen"],
    runes: ['Aftershock', 'Courage of the Colossus', 'Bone Plating', 'Revitalize', 'Cheap Shot'], spells: ['Flash', 'Exhaust'],
  },
  enchanter: {
    boots: 'Ionian Boots of Lucidity',
    items: ['Ardent Censer', 'Harmonic Echo', 'Staff of Flowing Waters', 'Redemption', 'Imperial Mandate', 'Mantle of the Twelfth Hour'],
    runes: ['Aery', 'Font of Life', 'Second Wind', 'Revitalize', 'Manaflow Band'], spells: ['Flash', 'Exhaust'],
  },
  specialist: {
    boots: 'Boots of Mana',
    items: ["Liandry's Torment", "Rylai's Crystal Scepter", "Rabadon's Deathcap", 'Infinity Orb', 'Morellonomicon', 'Riftmaker'],
    runes: ['Arcane Comet', 'Scorch', 'Chain Assault', 'Eyeball Collection', 'Transcendence'], spells: ['Flash', 'Ignite'],
  },
};

const pick = <T,>(value: T | undefined, why?: string, changed?: boolean): Pick<T> | undefined =>
  value ? { value, why, changed } : undefined;

const isBoots = (i: Item) => i.category === 'boots';
const hasStat = (i: Item, ...keys: string[]) => i.stats.some((s) => keys.includes(s.key));
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const names = (ks: Kit[]) => list(ks.map((k) => k.champ.name));

/** What each rune does, in one line (from its wiki description). */
const RUNE_GIST: Record<string, string> = {
  Electrocute: 'Hit a champion three times within 3 seconds for a burst of bonus damage — rewards short, sharp combos.',
  Aery: 'Aery adds damage to your hits on enemies and a shield to your heals and shields on allies.',
  'Phase Rush': 'Three hits within 3 seconds give a burst of move speed and ability haste — hit, then walk away.',
  Conqueror: 'Stacks damage with every hit in a long fight; at full stacks you heal from the damage you deal.',
  'Fleet Footwork': 'An energized attack heals you and gives a burst of speed — sustain and kiting in lane.',
  Empowerment: 'Every third basic attack deals bonus damage and makes the target take more damage.',
  'Grasp of the Undying': 'In combat, your next attack deals damage from your max health, heals you and permanently adds health.',
  Aftershock: 'Locking down a champion makes you much tankier for 2.5 s, then releases a damaging shockwave.',
  'Lethal Tempo': 'Attack speed that stacks with each basic attack, plus extra range at full stacks — wins long auto-attack fights.',
  'First Strike': 'Hitting first gives bonus true damage and turns it into gold.',
  'Glacial Augment': 'Your attacks slow, and locking down a champion leaves icy zones that slow enemies and cut their damage.',
  'Ice Overlord': 'Locking down a champion leaves icy zones that slow enemies around them.',
  'Dark Harvest': 'Bonus damage on champions below 50% health, growing with every stack — a snowballing finisher.',
  Guardian: 'When you or a nearby ally would take a big hit, you both get a shield.',
  'Arcane Comet': 'Hitting a champion with an ability drops a comet on them — poke on every spell.',
  Scorch: 'Your abilities burn champions for bonus magic damage — stronger early poke.',
  'Sudden Impact': 'Armor and magic penetration right after a dash, blink or leaving stealth.',
  'Empowered Attack': 'Your next basic attack against a champion deals bonus damage.',
  'Cheap Shot': 'Bonus true damage against crowd-controlled champions.',
  'Chain Assault': 'Hitting a champion with an ability makes your next two hits on them deal bonus damage.',
  Tyrant: 'Bonus damage against champions below 50% health.',
  Hubris: 'Takedowns give a burst of attack damage or ability power that grows with every kill.',
  'Eyeball Collection': 'Takedowns permanently add damage (adaptive force).',
  'Relentless Hunter': 'Move speed out of combat, more with each takedown — roam faster.',
  'Zombie Ward': 'Destroyed enemy wards become your wards and give damage.',
  Brutal: 'Bonus damage on every basic attack against champions.',
  Triumph: 'Takedowns heal you and restore mana — survive the fight you just won.',
  'Battle Zeal': 'Your basic abilities deal more damage the longer a fight lasts.',
  'Gathering Storm': 'Attack damage or ability power that grows the longer the game goes.',
  'Absolute Focus': 'Bonus attack damage or ability power while above 70% health.',
  'Last Stand': 'More damage against champions when you are low on health.',
  'Cut Down': 'More damage against champions above 60% health — strong opening hits.',
  'Coup de Grace': 'More damage against champions below 40% health — finishes kills.',
  'Legend: Alacrity': 'Attack speed that grows with takedowns and farm.',
  'Legend: Haste': 'Ability haste that grows with takedowns and farm.',
  'Legend: Bloodline': 'Omnivamp that grows with takedowns and objectives.',
  'Font of Life': 'Marks enemies you hit; allies heal when they damage them.',
  'Courage of the Colossus': 'A shield whenever you lock down a champion.',
  Unshakeable: 'Armor and magic resist that grow over the game, plus slow resist at full stacks.',
  'Nullifying Orb': 'A shield when burst would drop you below 35% health.',
  'Second Wind': 'Regenerate health after taking champion damage — sustain through poke.',
  'Bone Plating': 'Cuts the damage of the next three hits of an enemy combo.',
  Overgrowth: 'Permanent health from nearby minion and monster deaths.',
  Revitalize: 'Stronger heals and shields, more so on low-health targets.',
  Perseverance: 'Tenacity, plus armor and magic resist while you are crowd-controlled.',
  'Sweet Tooth': 'Honeyfruit heals more and gives gold.',
  Botanist: 'Destroying plants gives gold and stronger plant effects.',
  Hexflash: 'A chargeable short blink while Flash is on cooldown.',
  'Hextech Flashtraption': 'A chargeable short blink while Flash is on cooldown.',
  'Item Crafting': 'Buy upgraded items away from the fountain.',
  Transcendence: 'Ability haste at levels 1 and 6, and cooldown refunds from level 11.',
  "Future's Market": 'Buy items on credit to hit spikes sooner.',
  Celerity: 'Every move speed bonus is stronger, plus a little extra move speed.',
  'Axiom Arcanist': 'A stronger ultimate, and takedowns refund part of its cooldown.',
  'Ixtali Seedjar': 'Hitting plants gives seeds you can plant again where you need them.',
  'Nimbus Cloak': 'A burst of speed after casting a summoner spell.',
  Demolish: 'A charged attack that deals heavy damage to turrets.',
  'Manaflow Band': 'Hitting champions with abilities permanently adds max mana.',
};
export const runeGist = (r: Rune) => RUNE_GIST[r.name] ?? r.description.replace(/^Passive:\s*/, '').split(/(?<=\.)\s/)[0];

/**
 * What the build adapts to: one lane opponent, or a whole enemy team. For one opponent every field
 * describes that champion, so 1v1 builds are the same as before team modes existed.
 */
export interface Opposition {
  /** Who the reasons name: the opponent, or "their team". */
  name: string;
  team: boolean;
  /** The lane opponent: lane-phase choices (keystone, rune for poke, Ignite) answer them. */
  lead: Kit;
  kits: Kit[];
  /** Set when their damage is mostly physical: the physical damage dealers. */
  physical: Kit[];
  magic: Kit[];
  autoAttackers: Kit[];
  cc: { kit: Kit; a: AbilityTraits }[];
  heavyCC: boolean;
  healers: Kit[];
  /** Assassins, burst mages and divers: they jump on squishy targets. */
  divers: Kit[];
  /** Assassins and burst mages: one big combo. */
  bursters: Kit[];
  tanks: Kit[];
}

const isAssassin = (k: Kit) => k.archetype.startsWith('assassin');
const isBurster = (k: Kit) => isAssassin(k) || k.archetype === 'burst';
const isDiver = (k: Kit) => isBurster(k) || k.archetype === 'diver';
const isAutoAttacker = (k: Kit) => k.archetype === 'marksman' || k.archetype === 'skirmisher';
const lockdown = (k: Kit) => k.hardCC.length >= 2 || k.hardCC.some((a) => a.ability.key === 'R' && !a.skillshot);

export function opposeOne(op: Kit): Opposition {
  return {
    name: op.champ.name, team: false, lead: op, kits: [op],
    physical: op.damageType === 'physical' ? [op] : [],
    magic: op.damageType === 'magic' ? [op] : [],
    autoAttackers: isAutoAttacker(op) ? [op] : [],
    cc: op.hardCC.map((a) => ({ kit: op, a })),
    heavyCC: lockdown(op),
    healers: op.sustain.length ? [op] : [],
    divers: isDiver(op) ? [op] : [],
    bursters: isBurster(op) ? [op] : [],
    tanks: isTanky(op) ? [op] : [],
  };
}

/** Share of a team's damage that is physical (0..1), weighted by each champion's in-game damage rating. */
export function physicalShare(ks: Kit[]) {
  const w = (k: Kit) => k.champ.ratings.damage;
  const total = ks.reduce((s, k) => s + w(k), 0) || 1;
  return ks.reduce((s, k) => s + w(k) * (k.damageType === 'physical' ? 1 : k.damageType === 'mixed' ? 0.5 : 0), 0) / total;
}

/** A team profile. `lead` is the enemy in your lane (or the first enemy picked). */
export function opposeTeam(enemies: Kit[], lead: Kit, name = 'their team'): Opposition {
  if (enemies.length === 1) return opposeOne(enemies[0]);
  const share = physicalShare(enemies);
  const physical = share >= 0.62 ? enemies.filter((k) => k.damageType !== 'magic') : [];
  const magic = share <= 0.38 ? enemies.filter((k) => k.damageType !== 'physical') : [];
  return {
    name, team: true, lead, kits: enemies,
    physical, magic,
    autoAttackers: enemies.filter((k) => isAutoAttacker(k) && k.damageType !== 'magic'),
    cc: enemies.flatMap((k) => k.hardCC.map((a) => ({ kit: k, a }))),
    // Most champions have some crowd control: "heavy" means several champions that can lock you down.
    heavyCC: enemies.filter(lockdown).length >= Math.max(2, Math.ceil(enemies.length * 0.6)),
    // Small self-heals are everywhere: anti-heal pays off against champions built around healing.
    healers: enemies.filter((k) => k.sustain.length >= 2),
    divers: enemies.filter(isDiver),
    bursters: enemies.filter(isBurster),
    tanks: enemies.filter(isTanky),
  };
}

/** How well a loadout fits against the opposition (more matching defenses = better). */
function loadoutFit(items: Item[], x: Opposition): number {
  let s = 0;
  for (const i of items) {
    if (x.physical.length && hasStat(i, 'armor')) s += 1;
    if (x.magic.length && hasStat(i, 'mr')) s += 1;
    if (x.healers.length && /grievous|reduce.*heal/i.test(i.effects.map((e) => e.text).join(' '))) s += 1;
  }
  return s;
}

export function buildFor(you: Champion, opp: Champion, lane: Position | undefined): BuildPlan {
  return buildAgainst(you, opposeOne(kitOf(opp)), lane);
}

export function buildAgainst(you: Champion, x: Opposition, lane: Position | undefined): BuildPlan {
  const me = kitOf(you);
  const op = x.lead;
  const opp = op.champ;
  const tpl = TEMPLATES[me.archetype];
  const ccText = (n: number) => list(x.cc.slice(0, n).map(({ kit, a }) => (x.team ? `${kit.champ.name}'s ${a.ability.name}` : a.ability.name)));

  // 1. Starting point: WR-META's build for this lane, else the best-fitting wiki loadout, else the template.
  const mb = you.meta?.builds.find((b) => b.role === lane) ?? you.meta?.builds[0];
  const metaItems = mb ? [...new Set([...mb.core, ...mb.example])].map((n) => itemByName.get(n)).filter((i): i is Item => !!i) : [];
  const useMeta = !!mb && metaItems.filter((i) => !isBoots(i)).length >= 3;
  const wikiLoadouts = you.builds
    .map((b) => ({ b, items: b.items.map((n) => itemByName.get(n)).filter((i): i is Item => !!i) }))
    .filter((w) => w.items.length >= 4);
  wikiLoadouts.sort((a, b) => loadoutFit(b.items, x) - loadoutFit(a.items, x));
  const chosen = useMeta ? undefined : wikiLoadouts[0];
  const baseItems = useMeta ? metaItems : chosen ? chosen.items : tpl.items.map((n) => itemByName.get(n)).filter((i): i is Item => !!i);
  const source = useMeta
    ? `Current ${POSITIONS.find((p) => p.id === mb!.role)?.label ?? ''} build${metaInfo.patch ? ` (patch ${metaInfo.patch})` : ''}, adapted to ${x.name}`.replace('  ', ' ')
    : chosen
      ? `Recommended loadout “${chosen.b.title}”${you.buildDate ? ` (${you.buildDate})` : ''}, adapted to ${x.name}`
      : `${you.name}'s ${me.archetype.replace('-', ' ')} template, adapted to ${x.name}`;

  // The current build lists boots options, first choice first, with their tier-3 upgrades: take the first choice
  // (the pair the build itself buys, when it names one), upgraded when its upgrade is listed.
  const metaBoots = useMeta ? mb!.boots.map((n) => itemByName.get(n)).filter((i): i is Item => !!i && isBoots(i)) : [];
  const inBuild = useMeta ? metaItems.find(isBoots) : undefined;
  const firstBoots = inBuild ?? metaBoots.find((b) => b.tier !== 3) ?? metaBoots[0];
  const upgrade = firstBoots && metaBoots.find((b) => firstBoots.buildsInto.includes(b.name));
  const why = (i: Item | undefined) => i && itemWhy(i);
  const bootsItem = upgrade ?? firstBoots ?? baseItems.find(isBoots) ?? itemByName.get(tpl.boots);
  let boots = pick(bootsItem, why(bootsItem));
  const core: Pick<Item>[] = baseItems.filter((i) => !isBoots(i) && i.category === 'legendary')
    .map((i) => ({ value: i, why: itemWhy(i) }));
  // Older loadouts sometimes name removed items: top up from the template.
  for (const n of tpl.items) {
    if (core.length >= 5) break;
    const i = itemByName.get(n);
    if (i && !core.some((c) => c.value.name === n)) core.push({ value: i, why: itemWhy(i) });
  }

  // 2. Adapt to the opposition.
  const swapIn = (name: string, why: string, at: number, avoid: (i: Item) => boolean = () => false) => {
    const it = itemByName.get(name);
    if (!it || core.some((c) => c.value.name === name)) return;
    // Never replace an item an earlier adaptation put in.
    const idx = core.findIndex((c, k) => k >= at && !c.changed && !avoid(c.value));
    const entry = { value: it, why, changed: true };
    if (idx === -1) core.push(entry);
    else core.splice(idx, 1, entry);
  };
  const squishy = isSquishy(me);
  const physicalThreat = x.physical.length > 0;
  const magicThreat = x.magic.length > 0;
  const autoAttacker = x.autoAttackers.length > 0;
  const heavyCC = x.heavyCC;

  // Boots
  if (!['marksman', 'burst', 'artillery', 'assassin-ad', 'assassin-ap', 'enchanter'].includes(me.archetype)) {
    if (physicalThreat && autoAttacker && boots?.value.name !== 'Plated Steelcaps') {
      boots = pick(itemByName.get('Plated Steelcaps'), x.team
        ? `Their damage is mostly physical, and ${names(x.autoAttackers)} deal${x.autoAttackers.length > 1 ? '' : 's'} it with basic attacks — armor boots blunt every hit.`
        : `${opp.name} deals mostly physical damage with basic attacks — armor boots blunt every hit.`, true);
    } else if (magicThreat && heavyCC && boots?.value.name !== "Mercury's Treads") {
      boots = pick(itemByName.get("Mercury's Treads"), x.team
        ? `Their damage is mostly magic (${names(x.magic)}) and they bring a lot of crowd control — magic resist boots reduce both.`
        : `${opp.name} has magic damage and ${op.hardCC.length} crowd-control abilities — magic resist boots reduce both.`, true);
    }
  }

  // Survival item against their engage (what boot enchants used to do before patch 7.2).
  if (heavyCC && me.archetype === 'marksman') {
    swapIn('Mercurial Scimitar', `Cleanse ${ccText(x.team ? 3 : 9)}${x.team ? ' and the rest of their lockdown' : ''} and survive the follow-up.`.replace(/ ,/g, ','), 3);
  } else if (squishy && me.archetype !== 'marksman' && x.divers.length) {
    if (me.damageType === 'magic') {
      swapIn("Zhonya's Hourglass", x.team
        ? `Stasis dodges the burst of ${names(x.divers)} — use it the moment they dive you.`
        : `Stasis dodges ${opp.name}'s burst — use it the moment they commit their ultimate.`, 3);
    } else {
      swapIn('Edge of Night', x.team
        ? `A spell shield that blocks the first ability ${names(x.divers)} open with.`
        : `A spell shield that blocks the first ability ${opp.name} opens with.`, 3);
    }
  } else if (isTanky(me) && x.bursters.length && core.some((c) => hasStat(c.value, 'hp') && hasStat(c.value, 'armor', 'mr'))) {
    // Only for a tank build (an AP Malphite in mid keeps his damage items).
    swapIn('Gargoyle Stoneplate', x.team
      ? `A burst shield as ${names(x.bursters)} dive${x.bursters.length > 1 ? '' : 's'} in lets you absorb the combo and turn the fight.`
      : `A burst shield as ${opp.name} dives in lets you absorb the combo and turn the fight.`, 3);
  }

  // Anti-heal
  if (x.healers.length) {
    const why = x.team
      ? `${list(x.healers.map((k) => `${k.champ.name} (${k.sustain.map((a) => a.ability.name).slice(0, 2).join(', ')})`))} heal${x.healers.length > 1 ? '' : 's'} a lot — grievous wounds cuts it.`
      : `${opp.name} heals (${op.sustain.map((a) => a.ability.name).join(', ')}) — grievous wounds cuts it.`;
    if (me.archetype === 'marksman') swapIn('Mortal Reminder', why, 3);
    else if (isTanky(me)) swapIn('Thornmail', why, 2);
    else if (me.damageType === 'magic') swapIn('Morellonomicon', why, 2);
    else swapIn('Chempunk Chainsword', why, 2);
  }

  // Defensive slot (third item onwards), only when not already covered.
  const defWhy = (name: string) => { const it = itemByName.get(name); return it ? itemWhy(it) : ''; };
  const hasArmor = core.some((c) => hasStat(c.value, 'armor'));
  const hasMR = core.some((c) => hasStat(c.value, 'mr'));
  if (physicalThreat && !hasArmor) {
    const choice = me.archetype === 'marksman' ? 'Guardian Angel'
      : me.damageType === 'magic' ? "Zhonya's Hourglass"
      : isTanky(me) ? (autoAttacker ? "Randuin's Omen" : 'Thornmail') : "Death's Dance";
    swapIn(choice, `${x.team ? `Most of their damage is physical (${names(x.physical)}).` : `${opp.name} deals physical damage.`} ${defWhy(choice)}`, 3);
  } else if (magicThreat && !hasMR) {
    const choice = me.archetype === 'marksman' ? 'Wit\'s End'
      : me.damageType === 'magic' ? 'Mantle of the Twelfth Hour'
      : isTanky(me) ? 'Force of Nature' : squishy ? 'Maw of Malmortius' : 'Kaenic Rookern';
    swapIn(choice, `${x.team ? `Most of their damage is magic (${names(x.magic)}).` : `${opp.name} deals magic damage.`} ${defWhy(choice)}`, 3);
  }

  // Penetration against tanky opponents (a team needs two or more tanks for it to pay off).
  if (x.tanks.length >= (x.team ? 2 : 1) && !isTanky(me) && me.archetype !== 'enchanter' && me.archetype !== 'catcher') {
    const who = x.team ? names(x.tanks) : opp.name;
    if (me.damageType === 'magic') swapIn('Infinity Orb', `${who} stack${x.tanks.length > 1 ? '' : 's'} health and resists — magic penetration keeps your damage relevant.`, 2);
    else if (me.archetype === 'marksman') swapIn('Blade of the Ruined King', `Current-health damage shreds ${x.team ? `tanks like ${who}` : `a tank like ${who}`}.`, 1);
    else swapIn("Serylda's Grudge", `Armor penetration against ${who}'s armor.`, 2);
  }

  const items = core.slice(0, 5);

  // 3. Runes: the chosen loadout's runes (or the template's), with the secondary adapted.
  const metaRunes = useMeta && mb!.runes ? [mb!.runes.keystone, ...mb!.runes.primary, mb!.runes.secondary].map(canonRune) : [];
  const metaRunesValid = metaRunes.length === 5 && metaRunes.every((n) => runeByName.has(n));
  const wikiRunesValid = metaRunesValid || (chosen?.b.runes.length === 5 && chosen.b.runes.every((n) => runeByName.has(n)));
  const runeNames = metaRunesValid ? metaRunes : wikiRunesValid ? chosen!.b.runes : tpl.runes;
  const rs = runeNames.map((n) => runeByName.get(n));
  const ks0 = rs[0] ?? runeByName.get(tpl.runes[0]);
  let keystone = pick(ks0, ks0 && runeFit(ks0, me));
  const primary = rs.slice(1, 4).filter((r): r is Rune => !!r).map((r) => ({ value: r, why: runeFit(r, me) }));
  let secondary = pick(rs[4], rs[4] && runeFit(rs[4], me));

  if (!wikiRunesValid) {
    if ((me.archetype === 'battlemage' || me.archetype === 'artillery') && !op.ranged && op.dashes.length) {
      keystone = pick(runeByName.get('Phase Rush'), `Kite ${opp.name}: three hits give you a burst of speed to escape their engage.`, true);
    } else if (me.archetype === 'marksman' && op.ranged && op.longestPoke >= 900) {
      keystone = pick(runeByName.get('Fleet Footwork'), `Heal and speed to survive ${opp.name}'s long-range poke.`, true);
    } else if (me.archetype === 'tank' && op.ranged) {
      keystone = pick(runeByName.get('Aftershock'), `Engage-and-tank keystone: you rarely get free Grasp procs against a ranged opponent.`, true);
    }
  }
  const usedPaths = new Set(primary.map((p) => p.value.path));
  const secondaryOptions = (name: string) => {
    const r = runeByName.get(name);
    return r && !usedPaths.has(r.path) ? r : undefined;
  };
  const burstWho = x.team ? names(x.bursters) : opp.name;
  // Nullifying Orb only answers magic damage.
  const magicBursters = x.bursters.filter((k) => k.damageType !== 'physical');
  const secPref = x.bursters.length ? ['Bone Plating', ...(magicBursters.length ? ['Nullifying Orb'] : [])]
    : op.damageType === 'magic' && op.ranged ? ['Nullifying Orb', 'Second Wind']
    : op.ranged && op.longestPoke >= 800 ? ['Second Wind', 'Revitalize']
    : heavyCC ? ['Perseverance', 'Bone Plating'] : [];
  const secWhy = (n: string, r: Rune) => n === 'Bone Plating' ? `Reduces ${burstWho}'s burst combo.`
    : n === 'Nullifying Orb' ? `A shield against ${x.bursters.length ? names(magicBursters) : opp.name}'s magic burst.`
    : n === 'Second Wind' ? `Regenerate after ${opp.name}'s poke.`
    : n === 'Perseverance' ? `Shorter crowd control from ${x.team ? 'their lockdown' : opp.name}.` : runeFit(r, me);
  for (const n of secPref) {
    // Already the build's pick: keep it, with the reason it fits.
    if (secondary?.value.name === n) { secondary = { ...secondary, why: secWhy(n, secondary.value) }; break; }
    const r = secondaryOptions(n);
    if (r) { secondary = pick(r, secWhy(n, r), true); break; }
  }

  // 4. Summoner spells.
  const spellNames = useMeta && mb!.spells.length === 2 ? [...mb!.spells] : chosen?.b.spells.length === 2 ? [...chosen.b.spells] : [...tpl.spells];
  const sp: Pick<Spell>[] = spellNames.map((n) => ({ value: spellByName.get(n)! })).filter((s) => s.value);
  const setSecond = (name: string, why: string) => {
    const s = spellByName.get(name);
    if (!s || sp.some((y) => y.value.name === name)) return;
    const idx = sp.findIndex((y) => y.value.name !== 'Flash');
    const entry = { value: s, why, changed: true };
    if (idx === -1) sp.push(entry); else sp.splice(idx, 1, entry);
  };
  if (lane === 'Jungle') setSecond('Smite', 'Required to clear the jungle and secure objectives.');
  else if (sp.some((y) => y.value.name === 'Smite')) setSecond(tpl.spells[1] === 'Smite' ? 'Ignite' : tpl.spells[1], 'Not jungling, so swap Smite out.');
  const jumpers = x.kits.filter((k) => isAssassin(k) || k.archetype === 'diver');
  const exhaustable = x.kits.filter((k) => isAssassin(k) || k.archetype === 'skirmisher' || (!x.team && k.archetype === 'marksman'));
  if (lane !== 'Jungle') {
    if (op.sustain.length >= 2 && !sp.some((y) => y.value.name === 'Ignite') && !squishy) {
      setSecond('Ignite', `Ignite's healing reduction shuts down ${opp.name}'s sustain in all-ins.`);
    } else if (me.archetype === 'marksman' && jumpers.length) {
      setSecond('Barrier', `Barrier absorbs ${x.team ? names(jumpers) : opp.name}'s burst when they jump on you.`);
    } else if ((lane === 'Support' || me.archetype === 'enchanter') && exhaustable.length) {
      setSecond('Exhaust', `Exhaust cuts ${x.team ? names(exhaustable) : opp.name}'s damage for the whole fight.`);
    }
  }
  if (!sp.some((y) => y.value.name === 'Flash') && spellByName.get('Flash')) sp.unshift({ value: spellByName.get('Flash')! });
  for (const s of sp) s.why ??= SPELL_GIST[s.value.name] ?? s.value.effect.split(/(?<=\.)\s/)[0];

  // Boots usually come second; the current build's full order says exactly where.
  const order = useMeta ? mb!.example.map((n) => itemByName.get(n)) : [];
  const bootsAt = order.findIndex((i) => i && isBoots(i));
  const bootsAfter = Math.min(items.length, bootsAt > 0 ? order.slice(0, bootsAt).filter((i) => i && !isBoots(i)).length : 1);
  return { source, boots, bootsAfter, items, keystone, primary, secondary, spells: sp.slice(0, 2) };
}

/** Why a summoner spell is taken when nothing about the opposition changed it. */
const SPELL_GIST: Record<string, string> = {
  Flash: 'A short blink: the escape or engage that wins fights.',
  Ignite: 'True damage over 5 seconds plus grievous wounds — kill pressure in lane.',
  Heal: 'Heals you and the most wounded nearby ally, with a burst of speed.',
  Barrier: 'A short shield that absorbs a burst combo.',
  Exhaust: "Cuts an enemy champion's damage by 40% and slows them.",
  Smite: 'Required to clear the jungle and secure objectives.',
  'Chilling Smite': 'Required to clear the jungle and secure objectives.',
  'Execute Smite': 'Required to clear the jungle and secure objectives.',
  Ghost: 'A burst of move speed to chase or escape.',
  Teleport: 'Channel to teleport to an allied champion, structure or ward — get back to lane or join a fight fast.',
};

/** All runes of a path, grouped by row (for the runes page). */
export function runeRows(path: Rune['path']) {
  const list = runes.filter((r) => r.path === path);
  const rows = new Map<number, Rune[]>();
  for (const r of list) rows.set(r.row, [...(rows.get(r.row) ?? []), r]);
  return [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, rs]) => rs);
}
