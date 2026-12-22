// Picks a legal rune page and summoner spells from the kit: one keystone, three runes from its tree, two from another, three shards,
// each with a reason that names the champion's kit.
import { keystones, runeByName, runePathByName, runePaths, shardRows, spellByName, type Lane, type PlacedRune, type Spell } from '../data';
import { isBurster, isTanky, list, type Kit } from './kit';
import { bigHealer, noAttackSpeed, ult, type Style } from './items';

/** `changed`: picked because of the opponent. */
export interface Pick<T> { value: T; why: string; changed?: boolean }
export interface RunePage {
  primary: string; secondary: string;
  keystone: Pick<PlacedRune>; first: Pick<PlacedRune>[]; second: Pick<PlacedRune>[];
  shards: { id: string; name: string; text: string; icon: string }[];
}

const isAp = (s: Style) => s.startsWith('ap-');
type Scored = [score: number, why: string];

function keystoneScores(k: Kit, lane: Lane, style: Style, o?: Kit): Record<string, Scored> {
  const n = k.champ.name, sup = lane === 'Support', cc = k.hardCC[0], basicCC = k.hardCC.find((a) => a.ability.key !== 'R');
  const is = (...s: Style[]) => s.includes(style);
  const combo = k.abilities.filter((a) => a.damaging && a.ability.key !== 'P' && a.ability.key !== 'R').slice(0, 2).map((a) => a.name);
  const farPoke = o && o.ranged && (o.poke?.reach ?? 0) >= 1000;
  const longPoke = k.poke && k.poke.reach >= 850;
  return {
    'Press the Attack': [(is('crit', 'onhit', 'skirmisher') ? 4.4 : 0) + (k.percentHealth && k.autos >= 0.8 ? 2 : 0) + (k.champ.tags.includes('Burst') && k.autos > 0.6 ? 1.6 : 0), `${n} lands three attacks in a row easily, and everything after them hits harder.`],
    'Lethal Tempo': [(is('crit', 'onhit', 'skirmisher', 'crit-fighter') ? 4.6 : 0) + k.autos * 1.8 + (k.onHits.some((a) => a.attackSpeed) ? 0.6 : 0) - (noAttackSpeed(k) ? 9 : 0), `${n} keeps attacking the same target, so attack speed stacks up quickly.`],
    'Fleet Footwork': [(is('crit') ? 3.4 : is('crit-fighter') ? 2.4 : 0) + (noAttackSpeed(k) ? 3.6 : 0) + (farPoke && is('crit') ? 3.2 : 0), farPoke ? `${o.champ.name} pokes from range with ${o.poke!.name}, and the heal keeps ${n} in lane.` : `${n} heals and speeds up while attacking and moving.`],
    Conqueror: [(is('bruiser', 'skirmisher', 'ap-fighter') ? 6.6 : is('crit-fighter', 'ap-dot', 'ap-onhit') ? 3.4 : 0) + (k.heals.length ? 0.4 : 0), `${n} stays in long fights, where every hit adds damage and full stacks heal.`],
    Electrocute: [(is('ap-assassin', 'lethality') ? 6.4 : is('ap-burst') ? 5 : 0) + (k.archetype === 'assassin' ? 1 : 0), `${combo.length > 1 ? `${n}'s ${list(combo)} land close together` : `${n} hits several times in a combo`}, so three hits come quickly.`],
    'Dark Harvest': [k.execute && lane === 'Jungle' && is('lethality', 'ap-assassin', 'ap-burst') ? 7.6 : 0, `${k.execute?.name ?? 'The combo'} finishes low targets, and each one makes this stronger.`],
    'Hail of Blades': [is('lethality') && k.autos >= 0.65 && k.ranged ? 7 : 0, `${n} opens with a few fast attacks before the enemy can answer.`],
    'Summon Aery': [is('enchanter') ? 7 : sup && isAp(style) && k.helps.length ? 4.4 : 0, k.helps.length ? `${k.helps[0].name} sends Aery to an ally, and damage sends her to an enemy.` : 'Every ability adds a little damage.'],
    'Arcane Comet': [(is('ap-poke') ? 7 : is('ap-burst', 'ap-dot') && longPoke ? 5.4 : is('caster-ad') && k.poke ? 3 : 0), k.poke ? `${k.poke.name} hits from ${k.poke.reach} units, and a comet follows each hit.` : `A comet follows ${n}'s abilities.`],
    'Deathfire Touch': [(is('ap-dot') ? 4.6 : is('ap-fighter') ? 2 : 0) + (k.dot && isAp(style) ? 1.4 : 0), `${k.dot?.name ?? 'Repeated damage'} keeps the burn going on its targets.`],
    "Stormraider's Surge": [(is('ap-burst', 'ap-dot') && !k.dashes.length ? 2 : 0) + (o && !o.ranged && o.dashes.length && isAp(style) && k.ranged && !k.dashes.length ? 5 : 0), o ? `${n} hits ${o.champ.name} and gets away before the answer comes.` : `${n} has no dash, so a burst of speed after a combo helps.`],
    'Grasp of the Undying': [is('tank') ? (lane === 'Jungle' ? 2 : 7) + (k.healthScaling ? 1 : 0) - (o?.ranged ? 2.6 : 0) : is('bruiser') && isTanky(k) && lane === 'Top' && !k.heals.some((a) => a.ability.key !== 'P' && a.ability.key !== 'W') ? 7.2 : 0, `${n} trades in melee range, and every charged hit heals and adds health.`],
    Aftershock: [(is('tank', 'tank-support') ? 5.4 : 0) + (basicCC && is('tank', 'tank-support') ? 1.2 : 0) + (lane === 'Jungle' && is('tank') ? 1 : 0) - (cc ? 0 : 9), cc ? `${n} starts fights with ${cc.name}, which gives resistances right when the enemy hits back.` : `${n} goes in first.`],
    Guardian: [(is('tank-support', 'enchanter') ? 4 : 0) + (sup && k.helps.some((a) => a.allyShield) ? 1.8 : 0), `${n} stays next to an ally, and both get a shield when one is hit hard.`],
    'Glacial Augment': [is('enchanter') && !k.helps.length && basicCC ? 7 : is('tank-support') && basicCC ? 3.4 : 0, `${cc?.name ?? 'Crowd control'} leaves slowing rays that keep the target in place.`],
    'First Strike': [is('caster-ad') ? 4.6 : is('ap-poke') ? 5 : is('crit-fighter') && k.poke && k.poke.reach >= 1000 ? 7.4 : 0, `${n} hits first from range, which adds damage and gold.`],
  };
}

function minorScores(k: Kit, lane: Lane, style: Style, o?: Kit): Record<string, Scored> {
  const n = k.champ.name, e = o?.champ.name ?? '', ap = isAp(style), r = ult(k);
  const cc = k.hardCC[0], help = k.helps[0], slow = k.abilities.find((a) => a.softCC.includes('slow')), main = k.poke ?? k.abilities.find((a) => a.ability.key === 'Q')!;
  const attack = ['crit', 'onhit', 'skirmisher', 'crit-fighter'].includes(style) || (style === 'ap-onhit' && k.autos >= 0.45), fighter = ['bruiser', 'skirmisher', 'ap-fighter', 'crit-fighter'].includes(style);
  const tank = style === 'tank' || style === 'tank-support', sup = lane === 'Support', jungle = lane === 'Jungle';
  const poked = o && o.ranged && (o.poke?.reach ?? o.range) >= 800, jumped = o && (isBurster(o) || !o.ranged);
  const energy = k.champ.resource === 'Energy', slips = k.dashes.find((a) => a.ability.key !== 'R') ?? k.stealth;
  return {
    'Absorb Life': [attack && !k.heals.length && !jungle ? 2.8 : 1, `${n} heals a little with every minion.`],
    Triumph: [attack || fighter ? 4 : 1.6, `${n} is in the middle of fights, and a heal on each takedown helps win the next one.`],
    'Presence of Mind': [k.mana || energy ? (style === 'caster-ad' ? 4.4 : ap ? (k.archetype === 'battlemage' || energy ? 4.4 : 3.4) : (k.champ.abilityReliance ?? 0) >= 50 && !tank ? 3 : 1.4) : -9, `${n} spends a lot of ${energy ? 'energy' : 'mana'}, and hitting champions gives some back.`],
    'Legend: Alacrity': [attack ? 5 - (noAttackSpeed(k) ? 9 : 0) : k.autos * 3, `${n} relies on basic attacks, and attack speed grows with takedowns.`],
    'Legend: Haste': [ap && style !== 'ap-fighter' ? 3.6 : ['caster-ad', 'bruiser', 'lethality', 'ap-fighter'].includes(style) ? 4.8 - k.autos : 2.4, `More haste means ${n} uses ${main.name} more often.`],
    'Legend: Bloodline': [(attack || fighter ? 3.4 : 0.6) + (noAttackSpeed(k) ? 2 : 0), `${n}'s attacks heal later in the game.`],
    'Coup de Grace': [3.4 + (k.execute ? 0.8 : 0), k.execute ? `${k.execute.name} hits low targets harder, and this adds more.` : `${n} finishes low targets faster.`],
    'Cut Down': [(k.ranged ? 2.8 : 1.6) + (o && isTanky(o) ? 3 : 0) + (k.percentHealth ? 0.6 : 0), o && isTanky(o) ? `${e} has a lot of health, and this adds damage while it is high.` : `${n} opens fights against healthy targets.`],
    'Last Stand': [fighter ? 4 : 1, `${n} often fights at low health, where this adds damage.`],
    'Cheap Shot': [cc || slow ? 3 + (ap ? 0.4 : 0) : 0, `${(cc ?? slow)?.name ?? 'Crowd control'} sets up the true damage.`],
    'Taste of Blood': [2.6, `Small trades heal ${n}.`],
    'Sudden Impact': [slips ? 4 : -9, `${slips?.name ?? 'Moving in'} sets off bonus true damage.`],
    'Sixth Sense': [sup ? 3 : 2, 'Senses a hidden ward for the team now and then.'],
    'Grisly Mementos': [sup ? 2.6 : 2.4, `Takedowns bring the trinket back sooner, so ${n} sees more of the map.`],
    'Deep Ward': [jungle ? 3 : 2, 'Wards in the enemy jungle last longer.'],
    'Treasure Hunter': [3, `Early takedowns bring ${n} to the first items sooner.`],
    'Relentless Hunter': [jungle || (style === 'lethality' && k.dashes.length < 2) ? 3.4 : 2.4, `${n} moves between lanes faster.`],
    'Ultimate Hunter': [r.damaging || r.hardCC.length ? 3.2 : 2.4, `${r.name} comes back sooner.`],
    'Axiom Arcanist': [r.damaging || r.helpsAlly ? 3.2 + (ap && (r.cooldown ?? 0) >= 100 ? 0.4 : 0) : 1, `${r.name} gets stronger, and takedowns bring it back sooner.`],
    'Manaflow Band': [!k.mana ? -20 : ap || style === 'enchanter' || style === 'caster-ad' ? 4 : 2.4, `${n} uses mana, and hitting champions raises the maximum.`],
    'Nimbus Cloak': [2, `Speed after a summoner spell helps ${n} start a fight or get away.`],
    Transcendence: [tank ? 2.4 : k.autos <= 0.5 ? 3.8 : 2, `Haste for ${n}'s abilities, and takedowns shorten cooldowns.`],
    Celerity: [k.champ.ratings.mobility <= 1 && !ap ? 2 : 1.6, `${n} has to walk into position.`],
    'Absolute Focus': [k.ranged && !sup ? 3 : 1, `${n} fights from range at high health, where this adds damage.`],
    Scorch: [style === 'ap-poke' || (ap && sup) || style === 'enchanter' ? 4 : k.poke ? 3 : 1, `${main.name} burns for extra damage in the first trades.`],
    Waterwalking: [jungle ? 3.6 : 1, `${n} fights over the river early.`],
    'Gathering Storm': [k.curve.late >= 0.75 || k.champ.tags.includes('Hypercarry') ? 3.8 : 2.8, `${n} gets stronger with time, and so does this.`],
    Demolish: [lane === 'Top' && !k.ranged ? 3.6 : 1.4, `${n} can take turrets in a side lane.`],
    'Font of Life': [sup && cc ? 4 : tank ? 2.6 : 0.6, `${(cc ?? slow)?.name ?? 'Crowd control'} heals allies nearby.`],
    'Shield Bash': [k.shields.some((a) => a.ability.key !== 'R' && a.ability.key !== 'P') ? 3.4 : k.shields.length ? 1.6 : -9, `${k.shields[0]?.name ?? 'A shield'} makes the next attack hit harder.`],
    Conditioning: [tank ? 3.8 + (jungle ? 0.6 : 0) : 2, tank ? `${n} is in front, and the resistances pay off from 12 minutes on.` : 'Resistances from 12 minutes on.'],
    'Second Wind': [2.4 + (poked ? 3 : 0), poked ? `${e} hits from range, and this heals some of it back.` : `${n} recovers from small hits in lane.`],
    'Bone Plating': [jungle ? 2.6 : 3.2 + (o && !o.ranged ? 1.4 : 0) + (o && isBurster(o) ? 1.6 : 0), jumped ? `${e} trades in quick combos, and this softens the first hits.` : 'Softens the first hits of a combo.'],
    Overgrowth: [tank || fighter ? 3.6 : 2, `${n}'s health keeps growing all game.`],
    Revitalize: [help ? 4.6 : k.shields.length || k.heals.length ? 3 : -4, `${(help ?? k.shields[0] ?? k.heals[0])?.name ?? 'Healing'} gets stronger.`],
    Unflinching: [tank || fighter ? 2.8 + (o && o.hardCC.length >= 2 ? 1.8 : 0) : 1, o && o.hardCC.length >= 2 ? `${e} has a lot of crowd control, and this gives resistances while it lasts.` : `${n} is often the first target of crowd control.`],
    'Hextech Flashtraption': [tank && !k.dashes.length ? 2.8 : 1.8, 'A short blink while Flash is down.'],
    'Magical Footwear': [attack ? 2.4 : 3, `Free boots, so the gold goes into ${n}'s first items.`],
    'Cash Back': [2.2, 'Legendary items give some gold back.'],
    'Triple Tonic': [2.2, 'Elixirs at levels 3, 6 and 9 speed up the early game.'],
    'Time Warp Tonic': [1.8, 'Potions work faster in trades.'],
    'Biscuit Delivery': [(k.ranged ? 3 : 2.6) - (jungle ? 2 : 0), `Extra healing in lane for ${n}.`],
    'Cosmic Insight': [3.4, 'Flash and items come back sooner.'],
    'Approach Velocity': [(cc && !k.ranged) || slow ? 2.8 : 1, `${n} runs faster at anyone hit by ${(slow ?? cc)?.name ?? 'an ability'}.`],
    'Jack Of All Trades': [2, `Different stats from ${n}'s items add haste.`],
  };
}

/** Second trees that suit each way of playing, best first. */
const SECOND: Record<Style, string[]> = {
  crit: ['Inspiration', 'Domination', 'Sorcery', 'Resolve'], onhit: ['Resolve', 'Inspiration', 'Domination'], 'caster-ad': ['Precision', 'Sorcery', 'Inspiration', 'Domination'], 'crit-fighter': ['Resolve', 'Domination', 'Precision'],
  skirmisher: ['Resolve', 'Inspiration', 'Domination'], bruiser: ['Resolve', 'Precision', 'Inspiration'], lethality: ['Precision', 'Sorcery'], tank: ['Precision', 'Resolve', 'Inspiration'], 'tank-support': ['Inspiration', 'Resolve', 'Domination'],
  enchanter: ['Resolve', 'Sorcery', 'Inspiration'], 'ap-burst': ['Sorcery', 'Inspiration', 'Precision', 'Domination'], 'ap-assassin': ['Precision', 'Sorcery', 'Domination'], 'ap-dot': ['Inspiration', 'Sorcery', 'Precision'],
  'ap-poke': ['Inspiration', 'Sorcery', 'Domination'], 'ap-onhit': ['Sorcery', 'Resolve', 'Precision'], 'ap-fighter': ['Resolve', 'Sorcery', 'Precision'],
};

export function pickRunes(k: Kit, lane: Lane, style: Style, opp?: Kit): RunePage {
  const top = (o?: Kit) => {
    const s = keystoneScores(k, lane, style, o);
    return keystones.map((x) => ({ x, s: s[x.name]?.[0] ?? 0, w: s[x.name]?.[1] ?? x.summary })).sort((a, b) => b.s - a.s)[0];
  };
  const { x: ks, w: ksWhy } = top(opp);
  const minor = minorScores(k, lane, style, opp), base = opp ? minorScores(k, lane, style) : minor;
  const best = (path: string, row: number, m = minor) => runePathByName.get(path)!.slots.find((s) => s.row === row)!.runes
    .map((r) => ({ r: runeByName.get(r.name)!, s: m[r.name]?.[0] ?? 0, w: m[r.name]?.[1] ?? r.summary })).sort((a, b) => b.s - a.s)[0];
  const made = (x: ReturnType<typeof best>): Pick<PlacedRune> => ({ value: x.r, why: x.w, changed: !!opp && best(x.r.path, x.r.row, base).r.name !== x.r.name });
  // The second tree: the one whose two best runes, from different rows, fit most.
  const trees = runePaths.map((p) => p.name).filter((p) => p !== ks.path).map((p) => {
    const rows = [1, 2, 3].map((row) => best(p, row)).sort((a, b) => b.s - a.s).slice(0, 2);
    const pref = SECOND[style].indexOf(p);
    return { p, rows, s: rows[0].s + rows[1].s + (pref < 0 ? 0 : 1.5 - pref * 0.4) };
  }).sort((a, b) => b.s - a.s);
  const attack = ['crit', 'onhit', 'skirmisher', 'crit-fighter', 'ap-onhit'].includes(style) && !noAttackSpeed(k), sturdy = style === 'tank' || style === 'tank-support';
  const shard = (row: number, id: string) => shardRows[row].options.find((o) => o.id === id)!;
  return {
    primary: ks.path, secondary: trees[0].p,
    keystone: { value: ks, why: ksWhy, changed: !!opp && top().x.id !== ks.id },
    first: [1, 2, 3].map((row) => made(best(ks.path, row))),
    second: trees[0].rows.sort((a, b) => a.r.row - b.r.row).map(made),
    shards: [
      shard(0, attack ? 'attack-speed' : sturdy || style === 'enchanter' ? 'cooldown-reduction' : 'adaptive-force'),
      shard(1, sturdy ? 'health-scaling' : 'adaptive-force'),
      shard(2, opp && opp.hardCC.length >= 3 ? 'tenacity-and-slow-resist' : lane === 'Jungle' || k.curve.late >= 0.8 ? 'health-scaling' : 'health'),
    ],
  };
}

export function pickSpells(k: Kit, lane: Lane, style: Style, opp?: Kit): Pick<Spell>[] {
  const n = k.champ.name, e = opp?.champ.name;
  const s = (name: string, why: string, changed = false): Pick<Spell> => ({ value: spellByName.get(name)!, why, changed });
  const flash = s('Flash', k.dashes.length ? `A second quick way in or out next to ${k.dashes[0].name}.` : `${n} has no dash, so this is the only quick way in or out.`);
  if (lane === 'Jungle') return [flash, s('Smite', 'Needed to buy a jungle item and to secure dragons and Baron.')];
  if (lane === 'Support') {
    if (style === 'enchanter' || k.champ.roles.includes('Enchanter')) {
      return [flash, opp && (isBurster(opp) || opp.autos >= 0.7) ? s('Exhaust', `${e} deals damage quickly, and this cuts it by 35%.`) : s('Exhaust', `Protects ${n}'s carry from whoever jumps in.`)];
    }
    return [flash, s('Ignite', k.hardCC.length ? `${k.hardCC[0].name} holds a target long enough for the burn to finish it.` : `Adds damage to ${n}'s trades in lane.`)];
  }
  if (lane === 'Bot') {
    if (opp && !isBurster(opp) && opp.hardCC.some((a) => a.ability.key !== 'R') && opp.hardCC.length >= 2) return [flash, s('Cleanse', `${e} has ${list(opp.hardCC.slice(0, 2).map((a) => a.name))}, and this removes most crowd control.`, true)];
    return [flash, s('Barrier', opp && isBurster(opp) ? `Absorbs part of ${e}'s combo.` : `A shield for ${n} when the enemy goes all in.`)];
  }
  const killer = style === 'ap-assassin' || style === 'lethality' || (style === 'ap-burst' && k.champ.ratings.mobility >= 2);
  if (lane === 'Mid' && killer) return [flash, s('Ignite', `${n}'s combo leaves targets low, and the burn finishes them.`)];
  if (opp && bigHealer(opp) && !k.ranged && k.curve.early >= 0.6) return [flash, s('Ignite', `${e} heals a lot, and this cuts it while burning.`, true)];
  return [flash, s('Teleport', lane === 'Top' ? `The top lane is long: ${n} gets back quickly and can join fights at the dragon.` : `${n} gets back to lane without losing waves and can join fights elsewhere.`)];
}
