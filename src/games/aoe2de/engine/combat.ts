/* How one AoE II unit trades into another for the same resources, estimated from the game's own numbers.
   Every fighter is a unit as a civ really fields it (statsFor: age, civ bonuses, researched techs). Not modelled, because
   the data only has it as text: conversion, dodged or blocked hits, slows, poison, healing and special charges. */
import { ageFor, categoryOf, civById, CLASS_NAMES, duel, hasCiv, statsFor, techById, techs, totalCost, units, type Age, type Cost, type Resolved, type Unit } from '../data';

export interface Fighter { u: Unit; s: Resolved; civ?: string; age: Age; key: string; price: number }

/** Techs every civ could have: the yardstick a civ's own version is measured against. */
/** Set once against the counters the game itself names for every unit ("Strong vs. …, weak vs. …") and the usual known ones. */
const K = {
  /** What a population slot is worth, in resources, so very cheap units do not look endless. */
  pop: 32,
  /** Gold runs out on most maps and food and wood do not, so gold weighs a little more. */
  gold: 0.2,
  /** Lanchester exponents: everybody shoots at once, only the front line swings. */
  ranged: 2, melee: 1.6,
  /** A missed arrow still finds someone else in a crowd now and then. */
  miss: 0.4,
  /** How much of its speed a shooter uses to back away, how many seconds each tile of range can buy, and the most a charge can lose on the way. */
  kite: 0.85, chase: 1.7, lost: 0.75,
};
const COMMON = techs.filter((t) => t.kind === 'common').map((t) => t.id);

/** The price of a fighter in one number. */
export const priceOf = (c: Cost) => totalCost(c) + K.gold * (c.gold ?? 0);

const fighters = new Map<string, Fighter>();
/** A unit with every tech its civ has by that age. Without a civ: the plain unit with every common tech. */
export function fighter(u: Unit, civ: string | undefined, age: Age): Fighter {
  const key = `${civ ?? '-'}:${u.id}@${age}`;
  let f = fighters.get(key);
  if (!f) {
    const s = statsFor(u, civ, { age, techs: civ ? 'all' : COMMON });
    f = { u, s, civ, age, key, price: priceOf(s.cost) + K.pop * Math.max(0.5, s.pop) };
    fighters.set(key, f);
  }
  return f;
}

export const isRanged = (u: Unit) => u.tags.includes('ranged');
/** Rams, trebuchets, petards and siege towers are for buildings, not for fights. */
const FOR_BUILDINGS = new Set(['petard', 'siege-tower', 'flaming-camel', 'bombard-cannon', 'houfnice', 'mounted-trebuchet']);
export const forBuildings = (u: Unit) => u.tags.includes('ram') || FOR_BUILDINGS.has(u.id);
export const fights = (u: Unit) => !!u.attack && !!u.reload && !forBuildings(u) && !['economic', 'monk', 'hero'].includes(categoryOf(u));

interface Strike { dps: number; damage: number; hits: number; targets: number }
/** Damage per second one fighter really gets into another: whole hits, misses and splash counted. */
function strike(a: Fighter, b: Fighter): Strike {
  // A unit that tears armour off strikes, on average over a fight, at a target a couple of points lighter.
  const to = a.s.stripsArmor ? { ...b.s, armor: b.s.armor - 2 } : b.s;
  const d = duel(a.s, to);
  const ranged = isRanged(a.u);
  let targets = 1;
  const small = categoryOf(b.u) === 'archer' || categoryOf(b.u) === 'infantry';
  if (a.s.blastRadius) targets += Math.min(5, Math.PI * a.s.blastRadius ** 2 * (small ? 2 : 0.8)) * (a.s.blastDamage ?? 1);
  if (/pass through/i.test(a.u.description)) targets += small ? 3.2 : 1.2;
  // Several shots per attack without their own numbers: the later ones scatter, so half of each counts.
  else if (a.s.projectiles && !a.s.extraAttacks && !a.s.blastRadius) targets += (a.s.projectiles - 1) * 0.5;
  if (ranged && (a.s.projectileSpeed ?? 9) < 5) targets *= (b.s.speed ?? 1) > 1.2 ? 0.45 : 0.8; // slow shots are walked away from
  // 0% accuracy belongs to weapons that scatter on purpose.
  const acc = ranged && a.s.accuracy != null ? (a.s.accuracy || 60) / 100 : 1;
  const land = acc + (1 - acc) * K.miss;
  // Whole hits: 25 damage into 24 hit points is no better than 24.
  // With more range, more of a group can shoot at the same target.
  const reach = ranged ? Math.min(1.25, Math.max(0.8, ((a.s.range ?? 5) / 5.8) ** 0.35)) : 1;
  let dps = (b.s.hp / d.hits / (a.s.reload || 2)) * targets * land * reach;
  // A charged first blow lands about once per fight.
  if ((a.s.charge ?? 0) > 1 && a.s.chargeRate) dps += (a.s.charge ?? 0) / 14;
  // Siege with a dead zone is helpless once someone stands next to it.
  if ((a.s.minRange ?? 0) >= 2 && !isRanged(b.u)) dps *= (b.s.speed ?? 1) > 1.2 ? 0.3 : 0.7;
  return { dps, damage: d.damage, hits: d.hits, targets };
}

/** Hit points in one body, with the second life of units that fight on after falling and a little healing over a fight. */
const body = (f: Fighter) => f.s.hp + (f.u.form?.name === 'Dismounted' ? f.u.form.hp : 0) + (f.s.regen * 15) / 60;

/** Share of a melee army lost on the way in, for the same resources on both sides. */
function onTheWay(r: Fighter, m: Fighter, rs: Strike) {
  const siege = categoryOf(r.u) === 'siege';
  const chase = Math.max(0.25, (m.s.speed ?? 1) - (siege ? 0 : K.kite * (r.s.speed ?? 1)));
  // More range buys a longer retreat, but no retreat lasts for ever.
  const range = r.s.range ?? 0;
  const seconds = Math.min(6 + K.chase * range, range / chase);
  return Math.min(K.lost, (1.15 * rs.dps * seconds * m.price) / (r.price * body(m)));
}

const cache = new Map<string, number>();
/**
 * How well a trades into b for the same resources; 1 = even, above 1 a comes out ahead.
 * Lanchester's law: strength = damage per second × hit points × numbers^e, where e is 2 when everybody can hit at once
 * (ranged fights) and lower when only the front line does (melee). Ranged units also hit a melee army on its way in.
 */
export function efficiency(a: Fighter, b: Fighter): number {
  const key = `${a.key}>${b.key}`;
  const had = cache.get(key);
  if (had !== undefined) return had;
  const ab = strike(a, b), ba = strike(b, a);
  const ra = isRanged(a.u), rb = isRanged(b.u);
  const e = ra && rb ? K.ranged : K.melee;
  let v = ((ab.dps * body(a)) / (ba.dps * body(b))) ** (1 / e) * (b.price / a.price);
  if (ra && !rb) v /= 1 - onTheWay(a, b, ab);
  if (rb && !ra) v *= 1 - onTheWay(b, a, ba);
  if (ra && rb) v *= Math.min(1.35, Math.max(1 / 1.35, Math.sqrt((a.s.range || 1) / (b.s.range || 1))));
  v = Math.min(5, Math.max(0.2, v));
  cache.set(key, v);
  cache.set(`${b.key}>${a.key}`, 1 / v);
  return v;
}

const fmt = (n: number) => String(Math.round(n * 10) / 10);
/** The biggest single reason a beats b, in numbers from the data. */
export function explain(a: Fighter, b: Fighter): string {
  const bonus = a.s.attacks.filter((x) => x.cls !== 'melee' && x.cls !== 'pierce' && x.cls in b.s.armors)
    .map((x) => ({ cls: x.cls, v: (x.v - b.s.armors[x.cls]) * (1 - b.s.bonusResist) })).sort((x, y) => y.v - x.v)[0];
  if (bonus?.v > 1) return `+${fmt(bonus.v)} damage to ${CLASS_NAMES[bonus.cls] ?? bonus.cls}`;
  const ab = strike(a, b), ba = strike(b, a);
  if (ab.targets > 1.5) return 'hits several of them at once';
  if (isRanged(b.u) && b.s.attackType === 'pierce' && a.s.pierceArmor >= 0.45 * (b.s.attack ?? 0)) return `${fmt(a.s.pierceArmor)} pierce armour against their shots`;
  if (isRanged(a.u) && !isRanged(b.u)) return `${fmt(a.s.range ?? 0)} range against a melee unit`;
  if (isRanged(a.u) && isRanged(b.u) && (a.s.range ?? 0) > (b.s.range ?? 0)) return `${fmt(a.s.range ?? 0)} range against ${fmt(b.s.range ?? 0)}`;
  if (isRanged(b.u) && (a.s.speed ?? 0) >= 1.3) return 'fast enough to run them down';
  if (!isRanged(b.u) && a.s.armor >= b.s.armor + 3) return `${fmt(a.s.armor)} melee armour blunts the hits`;
  if (ab.hits < ba.hits) return `${ab.hits} hits to win, ${ba.hits} to fall`;
  return a.price < b.price ? 'more of them for the same resources' : 'more fighting power for the price';
}

/** Units of a line a civ (or, without one, everybody) fields at an age: the furthest step only. */
export function fieldAt(age: Age, civ?: string, all = false): Fighter[] {
  const list = units.filter((u) => (all || !!civ || u.kind === 'common' || u.civs.length >= 10) && fights(u) && hasCiv(u, civ) && ageFor(u, civ) <= age);
  const ids = new Set(list.map((u) => u.id));
  const last = list.filter((u) => !u.upgradesTo.some((n) => ids.has(n)));
  return last.map((u) => fighter(u, civ, age));
}

/** Time a civ needs to train a unit, against the same unit without bonuses: below 1 is faster. */
export function trainFactor(u: Unit, civ: string, age: Age): number {
  const c = civById.get(civ);
  if (!c) return 1;
  const own = c.techs.map((t) => techById.get(t)!).filter((t) => t.kind === 'unique' && ageFor(t, civ) <= age).flatMap((t) => t.effects);
  const effects = [...c.bonusEffects.filter((b) => b.age <= age && !b.techs && !b.relic).flatMap((b) => b.effects), ...c.teamBonusEffects, ...own];
  let rate = 1;
  for (const e of effects) if (e.stat === 'workRate' && e.op === 'mul' && e.buildings?.includes(u.building)) rate *= e.v;
  return fighter(u, civ, age).s.time / (u.trainTime || 1) / rate;
}
