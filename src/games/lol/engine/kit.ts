// Reads a champion's kit from the ability texts, numbers and stats: crowd control, mobility, healing, ranges, damage type,
// damage at a level and a power curve. The build, rune and matchup engines reason about nothing but this.
import {
  HARD_CC, atRank, attackSpeedAt, champions, formsOf, statAt,
  type Ability, type AbilityForm, type Champion, type CrowdControl, type DamageKind,
} from '../data';

export type Archetype =
  | 'marksman' | 'burst' | 'artillery' | 'battlemage' | 'assassin' | 'juggernaut' | 'diver' | 'skirmisher' | 'tank' | 'catcher' | 'enchanter' | 'specialist';

export interface AbilityTraits {
  ability: Ability;
  name: string;
  hardCC: CrowdControl[];
  softCC: CrowdControl[];
  dash: boolean;
  /** Heals the champion. */
  heal: boolean;
  /** Heals or shields an ally. */
  helpsAlly: boolean;
  allyHeal: boolean;
  allyShield: boolean;
  shield: boolean;
  stealth: boolean;
  /** Untargetable, immune to crowd control, a spell shield or a cleanse. */
  evade: boolean;
  /** More damage the lower the target's health is. */
  execute: boolean;
  trueDamage: boolean;
  percentHealth: boolean;
  /** Empowers or adds to basic attacks. */
  onHit: boolean;
  attackSpeed: boolean;
  /** Stops at the first enemy in the way. */
  blockable: boolean;
  skillshot: boolean;
  damaging: boolean;
  /** The longest cast range in units (25000 = global). */
  reach: number;
  cooldown: number | undefined;
}

export interface Kit {
  champ: Champion;
  archetype: Archetype;
  ranged: boolean;
  /** The range the champion fights from: attack range, or the higher one of a shapeshifter or a champion who becomes ranged. */
  range: number;
  damageType: 'physical' | 'magic' | 'mixed';
  mana: boolean;
  abilities: AbilityTraits[];
  hardCC: AbilityTraits[];
  dashes: AbilityTraits[];
  heals: AbilityTraits[];
  shields: AbilityTraits[];
  helps: AbilityTraits[];
  evades: AbilityTraits[];
  onHits: AbilityTraits[];
  stealth: AbilityTraits | undefined;
  execute: AbilityTraits | undefined;
  trueDamage: AbilityTraits | undefined;
  percentHealth: AbilityTraits | undefined;
  /** The longest damaging basic ability that has to be aimed or cast at range. */
  poke: AbilityTraits | undefined;
  /** Deals damage over time in an area. */
  dot: AbilityTraits | undefined;
  /** How the numbers in the kit scale: 0 to 1 of each stat, among damage and healing ratios. */
  apShare: number;
  healthScaling: AbilityTraits | undefined;
  resistScaling: AbilityTraits | undefined;
  manaScaling: AbilityTraits | undefined;
  /** Grows without a limit or over the whole game. */
  stacks: AbilityTraits | undefined;
  /** Share of the damage that comes from basic attacks, 0 to 1. */
  autos: number;
  curve: { early: number; mid: number; late: number };
}

const DASH = /\b(dashes|blinks|leaps|lunges|vaults|hops|jumps|(can|to|then|may|and) (dash|leap|blink|jump)|(?<!it )flies|recoils|reappears|teleports? (to|behind|himself|herself)|charges? (in|forward|toward))\b/;
const HEAL = /\b(heal(s|ed|ing)?|life ?steal|omnivamp|restor(es|ing) .{0,40}health)\b/;
const SHIELD = /\b(?<!spell )shield(s|ed|ing)?\b(?! bash)/;
const EVADE = /\b(untargetable|invulnerab|spell shield|displacement immun|crowd control immun|immune to (all )?crowd control|unstoppable|cleans(es|ing)|removes? all crowd control|parr(y|ies))/;
const STEALTH = /\b(invisib|camouflage)/;
const PERCENT = /\btarget'?s? (maximum|current|max) health|of (the |primary )?target'?s? .{0,12}(maximum|current) health/;
const AS_UP = /\b(bonus|total) attack speed\b/;
const ONHIT = /\b(on-hit|basic attacks? (deal|deals|are|within|is|on-attack)|empowers? (his|her|its|their) next (basic )?(attack|\w+ basic attacks)|next basic attack)/;
const DOT = /\bevery 0?\.?\d+ ?(\.\d+)? seconds?\b|over \d+(\.\d+)? seconds/;
const STACKS = /permanent(ly)? (gains? \d|stacks?|\w+ \w+ stack)|health permanently/;

const ROLE_TO_ARCHETYPE: Record<string, Archetype> = {
  Marksman: 'marksman', Burst: 'burst', Artillery: 'artillery', Battlemage: 'battlemage', Assassin: 'assassin', Juggernaut: 'juggernaut', Diver: 'diver',
  Skirmisher: 'skirmisher', Vanguard: 'tank', Warden: 'tank', Catcher: 'catcher', Enchanter: 'enchanter', Specialist: 'specialist',
};
function archetypeOf(c: Champion): Archetype {
  const roles = c.roles.map((r) => ROLE_TO_ARCHETYPE[r]).filter(Boolean);
  // A specialist is described better by the class it plays closest to.
  if (roles[0] === 'specialist' || !roles.length) {
    const cls = c.classes[0];
    return cls === 'Marksman' ? 'marksman' : cls === 'Tank' ? 'tank' : cls === 'Assassin' ? 'assassin' : cls === 'Support' ? 'enchanter'
      : cls === 'Fighter' ? (c.ratings.toughness >= 2 ? 'juggernaut' : 'skirmisher') : 'specialist';
  }
  return roles[0];
}

function traitsOf(a: Ability, names: string[], champ: string): AbilityTraits {
  const forms = formsOf(a);
  let text = forms.map((f) => `${f.description} ${f.scaling.map((s) => `${s.label} ${s.text}`).join(' ')}`).join(' ').toLowerCase().replace(/’/g, "'");
  const own = new Set(forms.map((f) => f.name.toLowerCase()).concat(a.name.toLowerCase()));
  // Other abilities named in the text are not part of this one.
  for (const n of names) {
    const low = n.toLowerCase();
    if (low.length > 3 && !own.has(low)) text = text.split(low).join(' ');
  }
  // "Dash" as a verb of the champion: not allies' or enemies' dashes, nor "during the dash".
  let moves = text;
  for (const n of own) moves = moves.replace(new RegExp(`\\b${n.replace(/[^a-z' ]/g, '.')}\\b(?!')`, 'g'), ' ');
  moves = moves.split(champ).join('he').replace(/\bhe (dash|leap|blink|jump)\b/g, 'he $1es');
  const affects = forms.map((f) => f.affects ?? '').join(' ');
  const cc = [...new Set(forms.flatMap((f) => f.cc))];
  const damageTypes = forms.flatMap((f) => f.damageTypes);
  const ally = /Allies/.test(affects) || /\b(allied champion|allies|an ally)\b/.test(text);
  const sentences = text.split(/(?<=[.:])\s/);
  // "Reduced healing", "the enemy heals" and allies dashing are about someone else.
  const says = (re: RegExp, not = /^$/) => sentences.some((s) => re.test(s) && !not.test(s));
  const reach = Math.max(0, ...forms.map((f) => f.reach ?? 0));
  const healing = forms.some((f) => f.scaling.some((s) => /\bheal/i.test(s.label))) || (HEAL.test(text) && !/reduc\w+ (their )?heal|grievous/.test(text));
  const shielding = forms.some((f) => f.scaling.some((s) => /\bshield/i.test(s.label))) || says(SHIELD, /enem\w+ .{0,30}shield|destroy|break/);
  const allyOnly = /^\s*(Allies)\s*$/.test(affects);
  return {
    ability: a,
    name: a.name,
    hardCC: cc.filter((x) => HARD_CC.has(x)),
    softCC: cc.filter((x) => !HARD_CC.has(x)),
    dash: moves.split(/(?<=[.:])\s/).some((x) => DASH.test(x) && !/\b(all(y|ies|ied champions?)|enem(y|ies)|targets?|champions?|units?|minions?|bolts?|orb|it) (who )?(can )?(dash|blink|leap|jump|hop)|an ally can|cannot dash/.test(x)),
    heal: healing && !allyOnly,
    shield: shielding && !allyOnly,
    allyHeal: healing && ally,
    allyShield: shielding && ally,
    helpsAlly: (healing || shielding) && ally,
    stealth: says(STEALTH, /(reveal|detect|sight|enem\w+ (in|while))/),
    evade: a.key !== 'P' && says(EVADE, /\benem(y|ies) .{0,30}(untargetable|invulnerable)|the target (is|becomes)|while (an? )?enem|trap|clone lasts|slow/),
    execute: /missing health|execut/.test(text) && damageTypes.length > 0,
    trueDamage: damageTypes.includes('true'),
    percentHealth: PERCENT.test(text) && damageTypes.length > 0,
    onHit: ONHIT.test(text),
    attackSpeed: AS_UP.test(text) && !/cripple/.test(cc.join()),
    blockable: /\bfirst (enemy|unit|target)( \w+)? hit\b|\bfirst enemy\b|collid\w+ with an enemy/.test(text) && !/pass(es|ing)? through/.test(text),
    skillshot: forms.some((f) => /direction|location|vector/i.test(f.targeting ?? '')),
    damaging: damageTypes.length > 0,
    reach: a.key !== 'R' && /^\d+ \/ \d+$/.test(a.range ?? '') && !forms.slice(1).some((f) => f.reach) ? parseInt(a.range!, 10) : reach >= 5000 && a.key !== 'R' ? 0 : reach,
    cooldown: forms.find((f) => f.cooldowns?.length)?.cooldowns?.[0],
  };
}

/** Ratios that count as damage or healing done, as shares of ability power and attack damage. */
function scalingOf(c: Champion) {
  let ap = 0, ad = 0;
  for (const a of c.abilities) for (const f of formsOf(a)) for (const s of f.scaling) for (const r of s.ratios) {
    const w = 1 / Math.max(1, f.scaling.length);
    if (/\bAP\b/.test(r.stat)) ap += w; else if (/\bAD\b/.test(r.stat)) ad += w;
  }
  return ap + ad ? ap / (ap + ad) : c.adaptive === 'Magic' ? 1 : 0;
}

function damageTypeOf(c: Champion, autos: number): Kit['damageType'] {
  const n: Record<DamageKind, number> = { physical: 0, magic: 0, true: 0 };
  for (const a of c.abilities) for (const k of new Set(formsOf(a).flatMap((f) => f.damageTypes))) n[k] += 1;
  // Basic attacks are physical.
  const physical = n.physical + autos * 3, magic = n.magic;
  const share = physical / (physical + magic || 1);
  return share >= 0.62 ? 'physical' : share <= 0.4 ? 'magic' : 'mixed';
}

/** An ability's damage at a rank from its base numbers: the biggest damage line, without monster-only values. `foe`: a typical target's health. */
function baseDamage(f: AbilityForm, rank: number, key: Ability['key'], ad: number, foe: number): number {
  if (key === 'P') return 0;
  let best = 0;
  for (const s of f.scaling) {
    if (!/damage/i.test(s.label) || /monster|minion|tick|reduc|amp|attack damage|secondary|increase|threshold|cap|critical|\bIE\b|transmission/i.test(s.label)) continue;
    // Damage that keeps coming counts for a few seconds of it.
    const times = /per second/i.test(s.label) ? 3 : /per spin/i.test(s.label) ? 6 : /\bper\b/i.test(s.label) ? 0 : 1;
    let v = 0;
    if (s.percent) v = /maximum health/.test(s.of ?? '') ? ((atRank(s.base, rank) ?? 0) * foe) / 100 : 0;
    else if (s.base?.length && !s.byLevel) v = atRank(s.base, rank) ?? 0;
    // "0 to 63 by level (+ 80 / 115 / 150 …)": the part that grows with ranks is stored as a ratio.
    else v = atRank(s.ratios.find((r) => r.stat.startsWith('/'))?.values, rank) ?? 0;
    for (const r of s.ratios) {
      if (!r.percent) continue;
      const x = (atRank(r.values, rank) ?? 0) / 100;
      if (r.stat === 'AD') v += ad * x; else if (/^of (the )?target's maximum health/.test(r.stat)) v += foe * x;
    }
    best = Math.max(best, v * times);
  }
  return Math.min(best, key === 'R' ? 600 : 420);
}

/** Damage of one round of abilities and a few basic attacks at a level, without items. */
export function tradeDamage(k: Kit, level: number, attacks = 3) {
  const c = k.champ;
  const ad = statAt(c.stats.ad, c.stats.adLvl, level)!;
  // Skill points: one ability first, the other two follow.
  const pts = level - (level >= 16 ? 3 : level >= 11 ? 2 : level >= 6 ? 1 : 0);
  const dmg = (key: Ability['key'], rank: number) => {
    const a = c.abilities.find((x) => x.key === key);
    if (!a || rank < 1) return 0;
    return Math.max(...formsOf(a).map((f) => baseDamage(f, rank, key, ad, 620 + 100 * (level - 1))));
  };
  const basics = (['Q', 'W', 'E'] as const).map((key) => ({ key, v: dmg(key, 3) })).sort((a, b) => b.v - a.v);
  const ranks = [Math.min(5, Math.ceil(pts * 0.55)), Math.min(5, Math.round(pts * 0.27)), Math.min(5, Math.round(pts * 0.18))];
  const spells = basics.reduce((s, b, i) => s + dmg(b.key, Math.max(level >= i + 1 ? 1 : 0, ranks[i])), 0) + (level >= 6 ? dmg('R', level >= 16 ? 3 : level >= 11 ? 2 : 1) : 0);
  // Spells that miss or can't all be used count for a little less.
  return spells * 0.72 + ad * attacks * (0.6 + k.autos * 0.8) * (attackSpeedAt(c, level) / 0.68);
}

/** Health with the resistances against the other side's damage type. */
export function toughness(k: Kit, level: number, against: Kit['damageType']) {
  const s = k.champ.stats;
  const hp = statAt(s.hp, s.hpLvl, level)!, ar = statAt(s.armor, s.armorLvl, level)!, mr = statAt(s.mr, s.mrLvl, level)!;
  const r = against === 'physical' ? ar : against === 'magic' ? mr : (ar + mr) / 2;
  return hp * (1 + r / 100);
}

/** Power by phase (0 to 1) for each way of playing: lane, two or three items, full build. */
const CURVES: Record<Archetype, [number, number, number]> = {
  marksman: [0.48, 0.62, 0.86], burst: [0.55, 0.74, 0.68], artillery: [0.56, 0.66, 0.72], battlemage: [0.5, 0.68, 0.76], assassin: [0.55, 0.78, 0.6],
  juggernaut: [0.62, 0.72, 0.62], diver: [0.6, 0.74, 0.62], skirmisher: [0.54, 0.7, 0.76], tank: [0.54, 0.66, 0.66], catcher: [0.6, 0.66, 0.6],
  enchanter: [0.52, 0.62, 0.7], specialist: [0.54, 0.68, 0.72],
};
const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

const cache = new Map<string, Kit>();
let means: { early: number; mid: number } | undefined;

function build(c: Champion): Kit {
  const hit = cache.get(c.id);
  if (hit) return hit;
  const names = c.abilities.flatMap((a) => formsOf(a).map((f) => f.name));
  const abilities = c.abilities.map((a) => traitsOf(a, names, c.name.toLowerCase()));
  const autos = 1 - (c.abilityReliance ?? 50) / 100;
  const active = abilities.filter((a) => a.ability.key !== 'P');
  const text = (a: AbilityTraits) => formsOf(a.ability).map((f) => f.description).join(' ');
  const ratios = (re: RegExp, on = /damage|heal|shield/i) => abilities.find((a) => formsOf(a.ability).some((f) => f.scaling.some((s) => on.test(s.label) && s.ratios.some((r) => re.test(r.stat) && !/target|missing/.test(r.stat)))));
  // Champions who gain range as they level fight from there (Kayle), and a shapeshifter from the longer form (Jayce, Elise).
  const gains = Math.max(0, ...c.abilities.flatMap((a) => [...a.description.matchAll(/gains? (\d{3}) bonus attack range for a total of (\d{3})/g)].map((m) => Number(m[2]))));
  const range = Math.max(c.stats.range, gains);
  const k: Kit = {
    champ: c, archetype: archetypeOf(c), ranged: c.rangeType === 'Ranged' || range >= 350, range,
    damageType: damageTypeOf(c, autos), mana: c.resource === 'Mana', abilities,
    hardCC: active.filter((a) => a.hardCC.length), dashes: active.filter((a) => a.dash),
    heals: abilities.filter((a) => a.heal), shields: abilities.filter((a) => a.shield), helps: active.filter((a) => a.helpsAlly),
    evades: active.filter((a) => a.evade), onHits: abilities.filter((a) => a.onHit || a.attackSpeed),
    stealth: abilities.find((a) => a.stealth), execute: abilities.find((a) => a.execute), trueDamage: abilities.find((a) => a.trueDamage),
    percentHealth: abilities.find((a) => a.percentHealth),
    poke: active.filter((a) => a.ability.key !== 'R' && a.damaging && !a.dash && a.reach >= 500 && a.reach < 5000).sort((x, y) => y.reach - x.reach)[0],
    dot: active.find((a) => a.damaging && DOT.test(text(a).toLowerCase())),
    apShare: scalingOf(c),
    healthScaling: ratios(/health/i), resistScaling: ratios(/armor|magic resist/i, /damage|heal|shield|armor|resist/i), manaScaling: ratios(/\bmana\b/i),
    stacks: abilities.find((a) => STACKS.test(text(a).toLowerCase())),
    autos, curve: { early: 0.5, mid: 0.6, late: 0.6 },
  };
  cache.set(c.id, k);
  return k;
}

/** How hard a champion trades at a level against an average target: damage dealt times its own toughness. */
const strength = (k: Kit, level: number) => Math.log(tradeDamage(k, level) * toughness(k, level, 'mixed'));

export function kitOf(c: Champion): Kit {
  const k = build(c);
  if (!means) {
    // The curves are measured against the average of all champions.
    const all = champions.map(build);
    const mean = (lv: number) => all.reduce((s, x) => s + strength(x, lv), 0) / all.length;
    means = { early: mean(3), mid: mean(9) };
    for (const x of all) {
      const [e, m, l] = CURVES[x.archetype];
      const grow = (x.champ.tags.includes('Hypercarry') ? 0.12 : 0) + (x.stacks ? 0.04 : 0);
      x.curve = {
        early: clamp(e + clamp((strength(x, 3) - means.early) * 0.22, -0.16, 0.16) - (x.champ.tags.includes('Hypercarry') ? 0.05 : 0)),
        mid: clamp(m + clamp((strength(x, 9) - means.mid) * 0.18, -0.12, 0.12)),
        late: clamp(l + grow + (x.champ.ratings.damage - 2) * 0.03),
      };
    }
  }
  return k;
}

export const ARCHETYPE_LABEL: Record<Archetype, string> = {
  marksman: 'Marksman', burst: 'Burst mage', artillery: 'Artillery mage', battlemage: 'Battlemage', assassin: 'Assassin', juggernaut: 'Juggernaut', diver: 'Diver',
  skirmisher: 'Skirmisher', tank: 'Tank', catcher: 'Catcher', enchanter: 'Enchanter', specialist: 'Mage specialist',
};
export const isTanky = (k: Kit) => k.archetype === 'tank' || k.champ.ratings.toughness >= 3;
export const isSquishy = (k: Kit) => !isTanky(k) && (k.champ.ratings.toughness <= 1);
export const isBurster = (k: Kit) => k.archetype === 'assassin' || k.archetype === 'burst';
export const ab = (t: AbilityTraits) => `${t.name} (${t.ability.key === 'P' ? 'passive' : t.ability.key})`;
export const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
