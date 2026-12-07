// Reads a champion's kit from the scraped ability text and stats: crowd control, mobility,
// sustain, ranges, damage type and archetype. Everything the matchup advisor reasons about.
import type { Ability, Champion } from '../types';

export type Archetype =
  | 'marksman' | 'burst' | 'artillery' | 'battlemage' | 'assassin-ad' | 'assassin-ap'
  | 'juggernaut' | 'diver' | 'skirmisher' | 'tank' | 'catcher' | 'enchanter' | 'specialist' | 'fighter-ap';

export interface AbilityTraits {
  ability: Ability;
  hardCC: string[];
  softCC: boolean;
  dash: boolean;
  heal: boolean;
  shield: boolean;
  stealth: boolean;
  unstoppable: boolean;
  execute: boolean;
  trueDamage: boolean;
  blockable: boolean; // stopped by the first minion in the way
  range: number | undefined;
  cooldown: number | undefined;
  skillshot: boolean;
}

export interface Kit {
  champ: Champion;
  archetype: Archetype;
  ranged: boolean;
  damageType: 'physical' | 'magic' | 'mixed';
  abilities: AbilityTraits[];
  hardCC: AbilityTraits[];
  dashes: AbilityTraits[];
  sustain: AbilityTraits[];
  shields: AbilityTraits[];
  stealth: boolean;
  unstoppable: AbilityTraits[];
  execute: boolean;
  trueDamage: boolean;
  percentHealth: boolean;
  longestPoke: number; // longest damaging skillshot range
  curve: { early: number; mid: number; late: number };
  incomplete: boolean; // the wiki has fewer than 4 abilities for this champion
}

const HARD_CC: [string, RegExp][] = [
  ['stun', /\bstun(s|ned|ning)?\b/],
  ['knock-up', /\b(knock(s|ing|ed)? (them |enemies |targets )?(up|airborne)|airborne)\b/],
  ['knockback', /\b(knock(s|ing|ed)? (them |enemies |targets )?(back|away|aside)|knockback)\b/],
  ['knockdown', /\b(knock(s|ing|ed)? (them |enemies |targets )?down|knockdown)\b/],
  ['charm', /\bcharm(s|ed|ing)?\b/],
  ['taunt', /\btaunt(s|ed|ing)?\b/],
  ['fear', /\b(fear(s|ed)?|terrif(y|ies|ied)|flee)\b/],
  ['suppress', /\bsuppress(es|ed|ion)?\b/],
  ['root', /\b(root(s|ed|ing)?|snare(s|d)?)\b/], // not "immobilize": the wiki uses it for any CC ("against immobilized enemies")
  ['sleep', /\b(sleep|drowsy|asleep)\b/],
  ['polymorph', /\bpolymorph/],
  ['pull', /\b(pull(s|ed|ing)? (the |them|enemies|target)|drag(s|ged)? .{0,20}toward)/],
];
const SOFT_CC = /\b(slow(s|ed|ing)?|blind(s|ed)?|silence(s|d)?|ground(s|ed)?|nearsight(ed)?|cripple(s|d)?)\b/;
const DASH = /\b(dash(es|ing)?|blink(s|ing)?|leap(s|ing)?|lunge(s|ing)?|jump(s|ing)? (to|toward|forward|over|at)|teleport(s|ing)? (to|behind)|charges? (forward|toward|in the target)|vault(s|ing)?)\b/;
const HEAL = /\b(heal(s|ing)?|restore(s)? .{0,30}health|life ?steal|physical vamp|omnivamp|regenerat(es|ing))\b/;
const SHIELD = /\b(?<!spell )shield(s|ed|ing)?\b/;
const STEALTH = /\b(invisib|camouflag|stealth)/;
const UNSTOPPABLE = /\b(unstoppable|immune to (all )?(crowd control|disables|slows)|untargetable|spell ?shield|cleans(e|es|ing)|removes? all (disables|crowd control)|cannot be (disabled|stopped))\b/;
const EXECUTE = /\b(missing health|execute(s|d)?|below \d+% (of their )?(maximum )?health)\b/;
const PERCENT_HP = /\b(target'?s?|enemy'?s?|their) (\w+ )?(maximum|max|current) health\b/;
const BLOCKABLE = /\bfirst (enemy|unit|target) hit\b/;

const firstNumber = (s?: string) => {
  const m = s?.replace(/,/g, '').match(/\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : undefined;
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** `siblings`: the champion's other ability names, removed from the text so "hit by Charm" in Fox-Fire isn't read as a charm. */
export function abilityTraits(a: Ability, siblings: string[] = []): AbilityTraits {
  let t = `${a.description} ${a.leveling ?? ''}`.toLowerCase().replace(/[’']/g, "'");
  for (const n of siblings) if (n.length > 2 && n.toLowerCase() !== a.name.toLowerCase()) t = t.replace(new RegExp(`\\b${escapeRe(n.toLowerCase())}\\b`, 'g'), '');
  const negated = (re: RegExp) => {
    const m = t.match(re);
    if (!m || m.index === undefined) return false;
    const before = t.slice(Math.max(0, m.index - 40), m.index);
    return !/(immune to|immunity to|cannot be|reduces? the duration of|ignore)\s*([a-z-]+\s){0,3}$/.test(before);
  };
  const hardCC = HARD_CC.filter(([, re]) => negated(re)).map(([k]) => k);
  const targeting = (a.targeting ?? '').toLowerCase();
  const range = firstNumber(a.range);
  return {
    ability: a,
    hardCC,
    softCC: SOFT_CC.test(t),
    dash: DASH.test(t),
    heal: HEAL.test(t) && !/\breduc(e|es|ed|ing) (their )?heal/.test(t),
    shield: SHIELD.test(t),
    stealth: STEALTH.test(t.replace(/\b(reveal\w*|detect\w*|true sight)[^.]*?(invisib|camouflag|stealth)\w*/g, '')),
    unstoppable: UNSTOPPABLE.test(t),
    execute: EXECUTE.test(t),
    trueDamage: /\btrue damage\b/.test(t),
    blockable: BLOCKABLE.test(t.replace(/on-hit effects on the first (unit|enemy|target) hit/g, '')),
    range,
    cooldown: firstNumber(a.cooldown),
    skillshot: /direction|location|vector/.test(targeting),
  };
}

const ROLE_TO_ARCHETYPE: Record<string, Archetype> = {
  Marksman: 'marksman', Burst: 'burst', Artillery: 'artillery', Battlemage: 'battlemage',
  Juggernaut: 'juggernaut', Diver: 'diver', Skirmisher: 'skirmisher', Vanguard: 'tank', Warden: 'tank',
  Catcher: 'catcher', Enchanter: 'enchanter', Specialist: 'specialist',
};

function archetypeOf(c: Champion): Archetype {
  const role = c.roles.find((r) => ROLE_TO_ARCHETYPE[r] || r === 'Assassin');
  const magic = c.adaptive === 'Magic';
  if (role === 'Assassin') return magic ? 'assassin-ap' : 'assassin-ad';
  if (role) {
    const a = ROLE_TO_ARCHETYPE[role];
    if ((a === 'juggernaut' || a === 'diver' || a === 'skirmisher') && magic) return 'fighter-ap';
    return a;
  }
  const cls = c.classes[0];
  if (cls === 'Marksman') return 'marksman';
  if (cls === 'Assassin') return magic ? 'assassin-ap' : 'assassin-ad';
  if (cls === 'Mage') return 'burst';
  if (cls === 'Tank') return 'tank';
  if (cls === 'Support') return 'enchanter';
  return magic ? 'fighter-ap' : 'juggernaut';
}

/** Power by phase (0..1): levels 1–4, 5–10 (ultimate, first items), 11–15 (full build). */
const CURVES: Record<Archetype, [number, number, number]> = {
  marksman: [0.45, 0.62, 0.92],
  burst: [0.58, 0.8, 0.62],
  artillery: [0.6, 0.66, 0.72],
  battlemage: [0.5, 0.7, 0.78],
  'assassin-ad': [0.56, 0.86, 0.58],
  'assassin-ap': [0.52, 0.84, 0.64],
  juggernaut: [0.62, 0.76, 0.62],
  diver: [0.6, 0.76, 0.6],
  skirmisher: [0.52, 0.7, 0.84],
  tank: [0.55, 0.68, 0.66],
  catcher: [0.62, 0.66, 0.56],
  enchanter: [0.5, 0.6, 0.66],
  specialist: [0.5, 0.66, 0.74],
  'fighter-ap': [0.55, 0.74, 0.72],
};

/**
 * Well-known lane bullies and late-game scalers (community consensus, not from the wiki).
 * Positive "early" = stronger levels 1–4; positive "late" = scales harder. Update as the meta moves.
 */
const CURVE_TWEAKS: Record<string, Partial<Record<'early' | 'mid' | 'late', number>>> = {
  darius: { early: 0.18, late: -0.08 }, renekton: { early: 0.2, late: -0.15 }, pantheon: { early: 0.22, late: -0.2 },
  draven: { early: 0.2 }, lucian: { early: 0.15, late: -0.1 }, olaf: { early: 0.15, late: -0.1 },
  'xin-zhao': { early: 0.14, late: -0.12 }, 'lee-sin': { early: 0.18, late: -0.15 }, sett: { early: 0.12 },
  caitlyn: { early: 0.18 }, jayce: { early: 0.15, late: -0.1 }, graves: { early: 0.1 }, blitzcrank: { early: 0.1 },
  leona: { early: 0.1 }, nautilus: { early: 0.08 }, 'miss-fortune': { early: 0.1 }, samira: { mid: 0.06 },
  nasus: { early: -0.18, late: 0.22 }, kayle: { early: -0.25, late: 0.25 }, vayne: { early: -0.1, late: 0.12 },
  kassadin: { early: -0.2, late: 0.2 }, veigar: { early: -0.08, late: 0.2 }, jax: { early: -0.05, late: 0.15 },
  'master-yi': { early: -0.05, late: 0.15 }, jinx: { early: -0.05, late: 0.1 }, kaisa: { late: 0.08 },
  tristana: { late: 0.08 }, twitch: { early: -0.05, late: 0.1 }, zeri: { early: -0.08, late: 0.12 },
  'aurelion-sol': { early: -0.1, late: 0.18 }, ornn: { late: 0.12 }, senna: { late: 0.15 }, sion: { late: 0.1 },
  tryndamere: { late: 0.1 }, fiora: { late: 0.08 }, gwen: { late: 0.1 }, yasuo: { late: 0.06 }, yone: { late: 0.08 },
  vladimir: { early: -0.1, late: 0.15 }, 'dr-mundo': { early: -0.05, late: 0.1 }, irelia: { mid: 0.06 },
};

const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

const cache = new Map<string, Kit>();
export function kitOf(c: Champion): Kit {
  const hit = cache.get(c.id);
  if (hit) return hit;
  const archetype = archetypeOf(c);
  const names = c.abilities.map((a) => a.name);
  const abilities = c.abilities.map((a) => abilityTraits(a, names));
  const ranged = c.rangeType.startsWith('Ranged') || c.stats.range >= 300;
  // The adaptive-force type, except for champions whose damage comes from their abilities (tanks, supports,
  // mages): their abilities' damage types decide. Leona's adaptive force is physical, but all she deals is magic.
  const adaptive: Kit['damageType'] = /^magic/i.test(c.adaptive) ? 'magic' : /^physical/i.test(c.adaptive) ? 'physical' : 'mixed';
  const magicAbilities = c.abilities.filter((a) => /magic/i.test(a.damageType ?? '')).length;
  const physicalAbilities = c.abilities.filter((a) => /physical/i.test(a.damageType ?? '')).length;
  const abilityDriven = ['tank', 'catcher', 'enchanter', 'fighter-ap', 'burst', 'artillery', 'battlemage', 'assassin-ap', 'specialist'].includes(archetype);
  const damageType: Kit['damageType'] = !abilityDriven || magicAbilities === physicalAbilities ? adaptive
    : magicAbilities > physicalAbilities ? 'magic' : 'physical';
  const [e, m, l] = CURVES[archetype];
  const tw = CURVE_TWEAKS[c.id] ?? {};
  // A small nudge from the in-game damage rating (base stats are missing for many champions, so they're not used here).
  const dmgNudge = (c.ratings.damage - 2) * 0.03;
  const kit: Kit = {
    champ: c,
    archetype,
    ranged,
    damageType,
    abilities,
    hardCC: abilities.filter((a) => a.hardCC.length),
    dashes: abilities.filter((a) => a.dash),
    sustain: abilities.filter((a) => a.heal),
    shields: abilities.filter((a) => a.shield),
    stealth: abilities.some((a) => a.stealth),
    unstoppable: abilities.filter((a) => a.unstoppable),
    execute: abilities.some((a) => a.execute),
    trueDamage: abilities.some((a) => a.trueDamage),
    percentHealth: abilities.some((a) => PERCENT_HP.test(`${a.ability.description} ${a.ability.leveling ?? ''}`.toLowerCase())),
    longestPoke: Math.max(0, ...abilities.filter((a) => a.skillshot && a.range && a.range < 3000).map((a) => a.range!)),
    curve: {
      early: clamp(e + (tw.early ?? 0) + dmgNudge),
      mid: clamp(m + (tw.mid ?? 0) + dmgNudge),
      late: clamp(l + (tw.late ?? 0)),
    },
    incomplete: c.abilities.length < 4,
  };
  cache.set(c.id, kit);
  return kit;
}

export const ARCHETYPE_LABEL: Record<Archetype, string> = {
  marksman: 'Marksman', burst: 'Burst mage', artillery: 'Artillery mage', battlemage: 'Battlemage',
  'assassin-ad': 'Assassin', 'assassin-ap': 'Assassin (AP)', juggernaut: 'Juggernaut', diver: 'Diver',
  skirmisher: 'Skirmisher', tank: 'Tank', catcher: 'Catcher', enchanter: 'Enchanter', specialist: 'Specialist',
  'fighter-ap': 'AP fighter',
};

export const isSquishy = (k: Kit) =>
  ['marksman', 'burst', 'artillery', 'assassin-ad', 'assassin-ap', 'enchanter', 'specialist'].includes(k.archetype) ||
  k.champ.ratings.toughness <= 1;
export const isTanky = (k: Kit) => k.archetype === 'tank' || k.archetype === 'catcher' || k.champ.ratings.toughness >= 3;
