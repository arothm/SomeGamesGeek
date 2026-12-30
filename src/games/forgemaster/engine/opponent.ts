// An opponent in PvP, typed in from what their profile shows, and the Stats the fight simulator needs.
import { attackInterval, fairyBonus, fairyById, itemById, MAX_FAIRY_LEVEL, rules, skillAt, skillById } from '../data';
import type { SkillPiece, Stats } from './build';
import { simulate } from './sim';

/** The % lines that matter in a fight. Health %, Melee and Ranged Damage % are already in the profile's totals, but a buff
    skill's own Damage and Health still get them: `buff` lines are only asked for when the opponent has one. */
export const OPP_STATS = [
  { id: 'attackSpeed', name: 'Attack Speed' },
  { id: 'doubleChance', name: 'Double Chance' },
  { id: 'lifesteal', name: 'Lifesteal' },
  { id: 'critChance', name: 'Critical Chance' },
  { id: 'critDamage', name: 'Critical Damage' },
  { id: 'blockChance', name: 'Block Chance' },
  { id: 'regen', name: 'Health Regen' },
  { id: 'skillDamage', name: 'Skill Damage' },
  { id: 'skillCooldown', name: 'Skill Cooldown' },
  { id: 'skillTech', name: 'Skill research' },
  { id: 'damage', name: 'Damage' },
  { id: 'health', name: 'Health', buff: true },
  { id: 'weapon', name: 'Melee or Ranged Damage', buff: true },
] as const;
export type OppStat = (typeof OPP_STATS)[number]['id'];

export interface Opponent {
  /** Total Damage and Total Health on their profile. */
  damage: number | null;
  health: number | null;
  weapon: string | null;
  skills: (SkillPiece | null)[];
  skillAsc: number;
  /** This season's fairy. */
  fairy: { id: string; level: number } | null;
  /** Fractions: 0.35 = 35%. */
  pct: Partial<Record<OppStat, number>>;
}
export const emptyOpponent = (): Opponent => ({ damage: null, health: null, weapon: null, skills: [null, null, null], skillAsc: 0, fairy: null, pct: {} });

export const hasBuff = (o: Opponent) => o.skills.some((k) => k && skillById.get(k.skill)?.kind === 'buff');

/** An opponent from storage, with anything unknown dropped. */
export function normalizeOpponent(o: Partial<Opponent> | null | undefined): Opponent {
  const e = emptyOpponent();
  if (!o || typeof o !== 'object') return e;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
  const pct: Opponent['pct'] = {};
  for (const { id } of OPP_STATS) { const v = num(o.pct?.[id]); if (v) pct[id] = v; }
  return {
    damage: num(o.damage), health: num(o.health), weapon: o.weapon && itemById.get(o.weapon)?.slot === 'weapon' ? o.weapon : null,
    skills: [0, 1, 2].map((i) => { const s = Array.isArray(o.skills) ? o.skills[i] : null; return s && skillById.has(s.skill) ? { skill: s.skill, level: num(s.level) ?? 1 } : null; }),
    fairy: o.fairy && fairyById.has(o.fairy.id) ? { id: o.fairy.id, level: Math.min(MAX_FAIRY_LEVEL, Math.floor(num(o.fairy.level) ?? 1)) } : null,
    skillAsc: Math.min(3, Math.max(0, Math.floor(num(o.skillAsc) ?? 0))), pct,
  };
}

/** Which of the form's lines a substat is. */
const LINE: Record<string, OppStat> = {
  'attack-speed': 'attackSpeed', 'double-chance': 'doubleChance', lifesteal: 'lifesteal', 'critical-chance': 'critChance', 'critical-damage': 'critDamage',
  'block-chance': 'blockChance', 'health-regen': 'regen', 'skill-damage': 'skillDamage', 'skill-cooldown': 'skillCooldown', damage: 'damage', health: 'health',
};
/** Whether the opponent's fairy needs their Health %, which the form otherwise skips. */
export const fairyNeedsHealth = (o: Opponent) => fairyById.get(o.fairy?.id ?? '')?.by === 'health';

/** Your own stats as an opponent (your fairy's bonus is already in them): a quick start when they are close to yours. */
export const fromStats = (s: Stats, skillAsc: number, skillTech = 0): Opponent => normalizeOpponent({
  damage: s.totalDamage, health: s.health, weapon: s.weapon?.id ?? null, skills: s.skills.map((k) => ({ skill: k.skill.id, level: k.level })), skillAsc,
  pct: {
    attackSpeed: s.attackSpeed, doubleChance: s.doubleChance, lifesteal: s.lifesteal, critChance: s.critChance, critDamage: s.critDamage - rules.baseCritDamage,
    blockChance: s.blockChance, regen: s.regen, skillDamage: s.skillDamagePct, skillCooldown: s.skillCooldown, skillTech, damage: s.damagePct, health: s.healthPct, weapon: s.weaponPct,
  },
});

/** The simulator's view of an opponent, or null until both totals are in. */
export function opponentStats(o: Opponent): Stats | null {
  if (!o.damage || !o.health) return null;
  const typed = (k: OppStat | undefined) => (k ? Math.max(0, o.pct[k] ?? 0) : 0);
  // A fairy that adds Damage, Health, Melee or Ranged Damage is already in their totals; the others change these lines.
  const fairy = fairyBonus(o.fairy?.id, o.fairy?.level ?? 1, (stat) => typed(LINE[stat]));
  const p = (k: OppStat) => typed(k) + (fairy && LINE[fairy.stat] === k ? fairy.value : 0);
  const weapon = (o.weapon && itemById.get(o.weapon)) || null;
  // Their total Damage includes this, so it is taken out here and put back on every weapon hit.
  const weaponPct = p('weapon');
  return {
    damage: o.damage / (1 + weaponPct), totalDamage: o.damage, health: o.health, power: 0, weapon, melee: weapon ? weapon.kind !== 'ranged' : true,
    attackSpeed: p('attackSpeed'), interval: attackInterval(p('attackSpeed')),
    critChance: Math.min(1, p('critChance')), critDamage: rules.baseCritDamage + p('critDamage'),
    doubleChance: Math.min(1, p('doubleChance')), blockChance: Math.min(1, p('blockChance')), lifesteal: p('lifesteal'), regen: p('regen'),
    weaponPct,
    skillDamagePct: p('skillDamage'), skillCooldown: Math.min(0.9, p('skillCooldown')), fairy,
    damagePct: p('damage'), healthPct: p('health'), skinBonus: { damage: 0, health: 0, set: null },
    skills: o.skills.flatMap((k) => { const skill = k && skillById.get(k.skill); if (!skill) return []; const l = skillAt(skill, k!.level, o.skillAsc); return [{ skill, level: k!.level, damage: l.damage * (1 + p('skillTech')), health: l.health * (1 + p('skillTech')) }]; }),
    // Pets and a mount only raise the Arena's Health multiplier, which both sides share, so a full set is assumed.
    pets: 3, hasMount: true, parts: [], calibrated: null,
  };
}

const chance = (a: Stats, b: Stats, n: number) => { const r = simulate(a, b, n); return (r.wins[0] + r.draws / 2) / r.fights; };

/** How much more Damage, or Health, `weak` needs for an even fight with `strong` (0.12 = 12% more). null: not even three times as much does it. */
export function gapToEven(weak: Stats, strong: Stats): { damage: number | null; health: number | null } {
  const need = (scale: (k: number) => Stats) => {
    if (chance(scale(3), strong, 40) < 0.5) return null;
    let lo = 1, hi = 3;
    for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; if (chance(scale(mid), strong, 60) >= 0.5) hi = mid; else lo = mid; }
    return hi - 1;
  };
  return {
    damage: need((k) => ({ ...weak, damage: weak.damage * k, totalDamage: weak.totalDamage * k })),
    health: need((k) => ({ ...weak, health: weak.health * k })),
  };
}
