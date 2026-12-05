// Builds an item path, runes and summoner spells for a champion against a specific opponent.
// Starts from WR-META's current build for the lane, else the wiki's recommended loadout (its date is
// shown), else an archetype template, then adapts boots, enchant, defensive items, anti-heal and spells.
import type { Champion, Item, Position, Rune, Spell } from '../types';
import { itemByName, runeByName, spellByName, runes, metaInfo, canonRune } from '../data';
import { kitOf, isSquishy, isTanky, type Archetype, type Kit } from './kit';

export interface Pick<T> { value: T; why?: string; changed?: boolean }

export interface BuildPlan {
  source: string;
  boots: Pick<Item> | undefined;
  enchant: Pick<Item> | undefined;
  items: Pick<Item>[];
  keystone: Pick<Rune> | undefined;
  primary: Pick<Rune>[];
  secondary: Pick<Rune> | undefined;
  spells: Pick<Spell>[];
}

interface Template { boots: string; enchant: string; items: string[]; runes: string[]; spells: [string, string] }

/** Archetype starting points (names must exist in items.json / runes.json; missing ones are skipped). */
const TEMPLATES: Record<Archetype, Template> = {
  marksman: {
    boots: "Berserker's Greaves", enchant: 'Quicksilver Enchant',
    items: ['Infinity Edge', 'Navori Quickblades', 'Bloodthirster', 'Phantom Dancer', 'Guardian Angel', 'Mortal Reminder'],
    runes: ['Lethal Tempo', 'Brutal', 'Coup de Grace', 'Legend: Alacrity', 'Bone Plating'], spells: ['Flash', 'Heal'],
  },
  burst: {
    boots: 'Boots of Mana', enchant: 'Stasis Enchant',
    items: ["Luden's Echo", 'Infinity Orb', "Rabadon's Deathcap", 'Horizon Focus', 'Cosmic Drive', 'Crown of the Shattered Queen'],
    runes: ['Electrocute', 'Sudden Impact', 'Mark of the Weak', 'Eyeball Collector', 'Transcendence'], spells: ['Flash', 'Ignite'],
  },
  artillery: {
    boots: 'Boots of Mana', enchant: 'Stasis Enchant',
    items: ["Luden's Echo", 'Horizon Focus', "Rabadon's Deathcap", 'Infinity Orb', 'Cosmic Drive', "Archangel's Staff"],
    runes: ['Arcane Comet', 'Scorch', 'Mark of the Weak', 'Eyeball Collector', 'Manaflow Band'], spells: ['Flash', 'Ignite'],
  },
  battlemage: {
    boots: 'Ionian Boots of Lucidity', enchant: 'Stasis Enchant',
    items: ["Liandry's Torment", "Rylai's Crystal Scepter", 'Riftmaker', "Rabadon's Deathcap", 'Morellonomicon', 'Infinity Orb'],
    runes: ['Arcane Comet', 'Scorch', 'Mark of the Weak', 'Eyeball Collector', 'Transcendence'], spells: ['Flash', 'Ignite'],
  },
  'assassin-ad': {
    boots: 'Boots of Dynamism', enchant: 'Stasis Enchant',
    items: ["Youmuu's Ghostblade", 'Duskblade of Draktharr', 'Edge of Night', "Serylda's Grudge", 'Hubris', 'The Collector'],
    runes: ['Electrocute', 'Sudden Impact', 'Cheap Shot', 'Eyeball Collector', 'Coup de Grace'], spells: ['Flash', 'Ignite'],
  },
  'assassin-ap': {
    boots: 'Boots of Mana', enchant: 'Stasis Enchant',
    items: ['Lich Bane', 'Infinity Orb', "Rabadon's Deathcap", 'Awakened Soulstealer', 'Cosmic Drive', 'Riftmaker'],
    runes: ['Electrocute', 'Sudden Impact', 'Cheap Shot', 'Eyeball Collector', 'Coup de Grace'], spells: ['Flash', 'Ignite'],
  },
  juggernaut: {
    boots: 'Plated Steelcaps', enchant: 'Glorious Enchant',
    items: ['Black Cleaver', "Sterak's Gage", "Death's Dance", 'Sundered Sky', 'Spirit Visage', "Dead Man's Plate"],
    runes: ['Conqueror', 'Triumph', 'Last Stand', 'Legend: Bloodline', 'Bone Plating'], spells: ['Flash', 'Ignite'],
  },
  diver: {
    boots: 'Plated Steelcaps', enchant: 'Glorious Enchant',
    items: ['Trinity Force', 'Black Cleaver', "Sterak's Gage", "Death's Dance", 'Guardian Angel', 'Maw of Malmortius'],
    runes: ['Conqueror', 'Triumph', 'Last Stand', 'Legend: Tenacity', 'Bone Plating'], spells: ['Flash', 'Ignite'],
  },
  skirmisher: {
    boots: "Berserker's Greaves", enchant: 'Quicksilver Enchant',
    items: ['Blade of the Ruined King', 'Trinity Force', "Sterak's Gage", "Death's Dance", 'Guardian Angel', 'Maw of Malmortius'],
    runes: ['Conqueror', 'Triumph', 'Coup de Grace', 'Legend: Alacrity', 'Bone Plating'], spells: ['Flash', 'Ignite'],
  },
  'fighter-ap': {
    boots: 'Mercury\'s Treads', enchant: 'Stasis Enchant',
    items: ['Riftmaker', "Liandry's Torment", "Rabadon's Deathcap", 'Crystalline Reflector', 'Infinity Orb', 'Mantle of the Twelfth Hour'],
    runes: ['Conqueror', 'Triumph', 'Last Stand', 'Legend: Tenacity', 'Bone Plating'], spells: ['Flash', 'Ignite'],
  },
  tank: {
    boots: 'Plated Steelcaps', enchant: 'Gargoyle Enchant',
    items: ['Sunfire Aegis', 'Heartsteel', "Dead Man's Plate", 'Force of Nature', "Randuin's Omen", "Amaranth's Twinguard"],
    runes: ['Grasp of the Undying', 'Font of Life', 'Bone Plating', 'Revitalize', 'Legend: Tenacity'], spells: ['Flash', 'Ignite'],
  },
  catcher: {
    boots: 'Ionian Boots of Lucidity', enchant: 'Locket Enchant',
    items: ["Zeke's Convergence", "Protector's Vow", 'Dawnshroud', 'Thornmail', 'Force of Nature', "Randuin's Omen"],
    runes: ['Aftershock', 'Courage of the Colossus', 'Bone Plating', 'Revitalize', 'Cheap Shot'], spells: ['Flash', 'Exhaust'],
  },
  enchanter: {
    boots: 'Ionian Boots of Lucidity', enchant: 'Locket Enchant',
    items: ['Ardent Censer', 'Harmonic Echo', 'Staff of Flowing Waters', 'Redemption', 'Imperial Mandate', 'Mantle of the Twelfth Hour'],
    runes: ['Aery', 'Font of Life', 'Loyalty', 'Revitalize', 'Manaflow Band'], spells: ['Flash', 'Exhaust'],
  },
  specialist: {
    boots: 'Boots of Mana', enchant: 'Stasis Enchant',
    items: ["Liandry's Torment", "Rylai's Crystal Scepter", "Rabadon's Deathcap", 'Infinity Orb', 'Morellonomicon', 'Riftmaker'],
    runes: ['Arcane Comet', 'Scorch', 'Mark of the Weak', 'Eyeball Collector', 'Transcendence'], spells: ['Flash', 'Ignite'],
  },
};

const pick = <T,>(value: T | undefined, why?: string, changed?: boolean): Pick<T> | undefined =>
  value ? { value, why, changed } : undefined;

const isBoots = (i: Item) => i.category === 'boots';
const isEnchant = (i: Item) => i.category === 'enchant';
const hasStat = (i: Item, ...keys: string[]) => i.stats.some((s) => keys.includes(s.key));

/** How well a loadout fits against an opponent (more matching defenses = better). */
function loadoutFit(items: Item[], opp: Kit): number {
  let s = 0;
  for (const i of items) {
    if (opp.damageType === 'physical' && hasStat(i, 'armor')) s += 1;
    if (opp.damageType === 'magic' && hasStat(i, 'mr')) s += 1;
    if (opp.sustain.length && /grievous|reduce.*heal/i.test(i.effects.map((e) => e.text).join(' '))) s += 1;
  }
  return s;
}

export function buildFor(you: Champion, opp: Champion, lane: Position | undefined): BuildPlan {
  const me = kitOf(you);
  const op = kitOf(opp);
  const tpl = TEMPLATES[me.archetype];

  // 1. Starting point: WR-META's build for this lane, else the best-fitting wiki loadout, else the template.
  const mb = you.meta?.builds.find((b) => b.role === lane) ?? you.meta?.builds[0];
  const metaItems = mb ? [...new Set([...mb.core, ...mb.example])].map((n) => itemByName.get(n)).filter((i): i is Item => !!i) : [];
  const useMeta = !!mb && metaItems.filter((i) => !isBoots(i)).length >= 3;
  const wikiLoadouts = you.builds
    .map((b) => ({ b, items: b.items.map((n) => itemByName.get(n)).filter((i): i is Item => !!i) }))
    .filter((x) => x.items.length >= 4);
  wikiLoadouts.sort((a, b) => loadoutFit(b.items, op) - loadoutFit(a.items, op));
  const chosen = useMeta ? undefined : wikiLoadouts[0];
  const baseItems = useMeta ? metaItems : chosen ? chosen.items : tpl.items.map((n) => itemByName.get(n)).filter((i): i is Item => !!i);
  const fromBase = useMeta ? 'From the WR-META build.' : chosen ? 'From the recommended loadout.' : 'Standard pick for this champion type.';
  const source = useMeta
    ? `WR-META ${mb!.role ?? ''} build${metaInfo.patch ? ` (patch ${metaInfo.patch})` : ''}, adapted to ${opp.name}`.replace('  ', ' ')
    : chosen
      ? `Wiki loadout “${chosen.b.title}”${you.buildDate ? ` (${you.buildDate})` : ''}, adapted to ${opp.name}`
      : `${you.name}'s ${me.archetype.replace('-', ' ')} template, adapted to ${opp.name}`;

  // WR-META lists the boots and their upgrade (tier-3 boots replace enchants): take the final pair.
  const metaBoots = useMeta ? mb!.boots.map((n) => itemByName.get(n)).filter((i): i is Item => !!i) : [];
  let boots = pick(metaBoots.at(-1) ?? baseItems.find(isBoots) ?? itemByName.get(tpl.boots),
    metaBoots.length ? (metaBoots.length > 1 ? `Upgrade from ${metaBoots[0].name} — the WR-META pick.` : fromBase) : chosen ? fromBase : 'Standard for this champion type.');
  let enchant = useMeta
    ? pick(baseItems.find(isEnchant), fromBase)
    : pick(baseItems.find(isEnchant) ?? itemByName.get(tpl.enchant), chosen ? fromBase : 'Standard for this champion type.');
  const core: Pick<Item>[] = baseItems.filter((i) => !isBoots(i) && !isEnchant(i) && i.category === 'legendary')
    .map((i, n) => ({ value: i, why: n < 2 ? 'Core item — your main power spike.' : fromBase }));
  // Older loadouts sometimes name removed items: top up from the template.
  for (const n of tpl.items) {
    if (core.length >= 5) break;
    const i = itemByName.get(n);
    if (i && !core.some((c) => c.value.name === n)) core.push({ value: i, why: useMeta ? 'Fills the build (standard pick for this champion type).' : 'Fills the build (an older recommendation listed an item that no longer exists).' });
  }

  // 2. Adapt to the opponent.
  const swapIn = (name: string, why: string, at: number, avoid: (i: Item) => boolean = () => false) => {
    const it = itemByName.get(name);
    if (!it || core.some((c) => c.value.name === name)) return;
    const idx = core.findIndex((c, k) => k >= at && !avoid(c.value));
    const entry = { value: it, why, changed: true };
    if (idx === -1) core.push(entry);
    else core.splice(idx, 1, entry);
  };
  const squishy = isSquishy(me);
  const physicalThreat = op.damageType === 'physical';
  const magicThreat = op.damageType === 'magic';
  const autoAttacker = op.archetype === 'marksman' || op.archetype === 'skirmisher';
  const heavyCC = op.hardCC.length >= 2 || op.hardCC.some((a) => a.ability.key === 'R' && !a.skillshot);

  // Boots
  if (!['marksman', 'burst', 'artillery', 'assassin-ad', 'assassin-ap', 'enchanter'].includes(me.archetype)) {
    if (physicalThreat && autoAttacker && boots?.value.name !== 'Plated Steelcaps') {
      boots = pick(itemByName.get('Plated Steelcaps'), `${opp.name} deals mostly physical damage with basic attacks — armor boots blunt every hit.`, true);
    } else if (magicThreat && heavyCC && boots?.value.name !== "Mercury's Treads") {
      boots = pick(itemByName.get("Mercury's Treads"), `${opp.name} has magic damage and ${op.hardCC.length} crowd-control abilities — magic resist boots reduce both.`, true);
    }
  }

  // Enchant (boots upgrade)
  if (heavyCC && me.archetype === 'marksman' && enchant?.value.name !== 'Quicksilver Enchant') {
    enchant = pick(itemByName.get('Quicksilver Enchant'), `Cleanse ${op.hardCC.map((a) => a.ability.name).join(' / ')} and survive the follow-up.`, true);
  } else if (squishy && me.archetype !== 'marksman' && (op.archetype.startsWith('assassin') || op.archetype === 'diver' || op.archetype === 'burst') && enchant?.value.name !== 'Stasis Enchant') {
    enchant = pick(itemByName.get('Stasis Enchant'), `Stasis dodges ${opp.name}'s burst — use it the moment they commit their ultimate.`, true);
  } else if (isTanky(me) && (op.archetype.startsWith('assassin') || op.archetype === 'burst') && enchant?.value.name !== 'Gargoyle Enchant') {
    enchant = pick(itemByName.get('Gargoyle Enchant'), `A burst shield as ${opp.name} dives in lets you absorb the combo and turn the fight.`, true);
  }

  // Anti-heal
  if (op.sustain.length) {
    const why = `${opp.name} heals (${op.sustain.map((a) => a.ability.name).join(', ')}) — grievous wounds cuts it.`;
    if (me.archetype === 'marksman') swapIn('Mortal Reminder', why, 3);
    else if (isTanky(me)) swapIn('Thornmail', why, 2);
    else if (me.damageType === 'magic') swapIn('Morellonomicon', why, 2);
    else swapIn('Chempunk Chainsword', why, 2);
  }

  // Defensive slot (third item onwards), only when not already covered.
  const hasArmor = core.some((c) => hasStat(c.value, 'armor'));
  const hasMR = core.some((c) => hasStat(c.value, 'mr'));
  if (physicalThreat && !hasArmor) {
    const choice = me.archetype === 'marksman' ? 'Guardian Angel'
      : me.damageType === 'magic' ? (squishy ? 'Crystalline Reflector' : 'Crystalline Reflector')
      : isTanky(me) ? (autoAttacker ? "Randuin's Omen" : 'Thornmail') : "Death's Dance";
    swapIn(choice, `Armor against ${opp.name}'s physical damage.`, 3);
  } else if (magicThreat && !hasMR) {
    const choice = me.archetype === 'marksman' ? 'Wit\'s End'
      : me.damageType === 'magic' ? 'Mantle of the Twelfth Hour'
      : isTanky(me) ? 'Force of Nature' : squishy ? 'Maw of Malmortius' : 'Spirit Visage';
    swapIn(choice, `Magic resist against ${opp.name}'s magic damage.`, 3);
  }

  // Penetration against tanky opponents.
  if (isTanky(op) && !isTanky(me) && me.archetype !== 'enchanter' && me.archetype !== 'catcher') {
    if (me.damageType === 'magic') swapIn('Infinity Orb', `${opp.name} stacks health and resists — magic penetration keeps your damage relevant.`, 2);
    else if (me.archetype === 'marksman') swapIn('Blade of the Ruined King', `Current-health damage shreds a tank like ${opp.name}.`, 1);
    else swapIn("Serylda's Grudge", `Armor penetration against ${opp.name}'s armor.`, 2);
  }

  const items = core.slice(0, 5);

  // 3. Runes: the chosen loadout's runes (or the template's), with the secondary adapted.
  const metaRunes = useMeta && mb!.runes ? [mb!.runes.keystone, ...mb!.runes.primary, mb!.runes.secondary].map(canonRune) : [];
  const metaRunesValid = metaRunes.length === 5 && metaRunes.every((n) => runeByName.has(n));
  const wikiRunesValid = metaRunesValid || (chosen?.b.runes.length === 5 && chosen.b.runes.every((n) => runeByName.has(n)));
  const runeNames = metaRunesValid ? metaRunes : wikiRunesValid ? chosen!.b.runes : tpl.runes;
  const rs = runeNames.map((n) => runeByName.get(n));
  let keystone = pick(rs[0] ?? runeByName.get(tpl.runes[0]), 'Keystone from the ' + (metaRunesValid ? 'WR-META build.' : wikiRunesValid ? 'recommended loadout.' : 'archetype template.'));
  const primary = rs.slice(1, 4).filter((r): r is Rune => !!r).map((r) => ({ value: r }));
  let secondary = pick(rs[4]);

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
  const secPref = op.archetype.startsWith('assassin') || op.archetype === 'burst' ? ['Bone Plating', 'Nullifying Orb']
    : magicThreat && op.ranged ? ['Nullifying Orb', 'Second Wind']
    : op.ranged && op.longestPoke >= 800 ? ['Second Wind', 'Revitalize']
    : heavyCC ? ['Legend: Tenacity', 'Bone Plating'] : [];
  for (const n of secPref) {
    const r = secondaryOptions(n);
    if (r && r.name !== secondary?.value.name) {
      secondary = pick(r, n === 'Bone Plating' ? `Reduces ${opp.name}'s burst combo.` : n === 'Nullifying Orb' ? `A magic shield against ${opp.name}'s magic burst.`
        : n === 'Second Wind' ? `Regenerate after ${opp.name}'s poke.` : n === 'Legend: Tenacity' ? `Shorter crowd control from ${opp.name}.` : undefined, true);
      break;
    }
  }

  // 4. Summoner spells.
  const spellNames = useMeta && mb!.spells.length === 2 ? [...mb!.spells] : chosen?.b.spells.length === 2 ? [...chosen.b.spells] : [...tpl.spells];
  const sp: Pick<Spell>[] = spellNames.map((n) => ({ value: spellByName.get(n)! })).filter((s) => s.value);
  const setSecond = (name: string, why: string) => {
    const s = spellByName.get(name);
    if (!s || sp.some((x) => x.value.name === name)) return;
    const idx = sp.findIndex((x) => x.value.name !== 'Flash');
    const entry = { value: s, why, changed: true };
    if (idx === -1) sp.push(entry); else sp.splice(idx, 1, entry);
  };
  if (lane === 'Jungle') setSecond('Smite', 'Required to clear the jungle and secure objectives.');
  else if (sp.some((x) => x.value.name === 'Smite')) setSecond(tpl.spells[1] === 'Smite' ? 'Ignite' : tpl.spells[1], 'Not jungling, so swap Smite out.');
  if (lane !== 'Jungle') {
    if (op.sustain.length >= 2 && !sp.some((x) => x.value.name === 'Ignite') && !squishy) {
      setSecond('Ignite', `Ignite's healing reduction shuts down ${opp.name}'s sustain in all-ins.`);
    } else if (me.archetype === 'marksman' && (op.archetype.startsWith('assassin') || op.archetype === 'diver')) {
      setSecond('Barrier', `Barrier absorbs ${opp.name}'s burst when they jump on you.`);
    } else if ((lane === 'Support' || me.archetype === 'enchanter') && (op.archetype.startsWith('assassin') || op.archetype === 'skirmisher' || op.archetype === 'marksman')) {
      setSecond('Exhaust', `Exhaust cuts ${opp.name}'s damage for the whole fight.`);
    }
  }
  if (!sp.some((x) => x.value.name === 'Flash') && spellByName.get('Flash')) sp.unshift({ value: spellByName.get('Flash')! });

  return { source, boots, enchant, items, keystone, primary, secondary, spells: sp.slice(0, 2) };
}

/** All runes of a path, grouped by row (for the runes page). */
export function runeRows(path: Rune['path']) {
  const list = runes.filter((r) => r.path === path);
  const rows = new Map<number, Rune[]>();
  for (const r of list) rows.set(r.row, [...(rows.get(r.row) ?? []), r]);
  return [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, rs]) => rs);
}
