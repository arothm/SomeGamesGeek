// Cost-efficiency of one AoE IV unit against another, from wiki stats at a given age:
// damage per hit (base + class bonuses − the right armor), rate of fire, hit points, cost and range.
import { at, tierAt, totalCost } from '../data';
import type { Attack, Unit } from '../types';

type Kind = 'melee' | 'ranged' | 'siege';

interface Strike { kind: Kind; dps: number; hit: number; bonus: { label: string; v: number }[] }

const words = (phrase: string) => phrase.split(' ').filter((w) => w && w !== 'and');
const NON_UNIT = new Set(['building', 'wall', 'ship', 'huntable', 'animal', 'gate', 'landmark', 'tower', 'trade']);

/** Does a bonus target ("light melee infantry", "heavy", "cavalry", "spearman") apply to this unit? */
export function bonusApplies(phrase: string, target: Unit) {
  const ws = words(phrase);
  if (!ws.length) return false;
  const name = target.name.toLowerCase();
  if (ws.join(' ') === name || name.startsWith(ws.join(' '))) return true;
  if (ws.some((w) => NON_UNIT.has(w)) && !ws.every((w) => target.classes.includes(w))) return false;
  return ws.every((w) => target.classes.includes(w));
}

/** Where a unit stands in an age: its tier there, and the stats that go with it. */
export function statsAt(u: Unit, age: number) {
  const t = tierAt(u, age);
  return {
    tier: t,
    tierName: u.tiers[t],
    hp: at(u.hp, t) ?? 100,
    armor: at(u.armor, t) ?? 0,
    pierce: at(u.pierceArmor, t) ?? 0,
    charge: at(u.charge, t) ?? 0,
  };
}

function strike(a: Unit, atk: Attack, kind: Kind, b: Unit, age: number): Strike {
  const t = tierAt(a, age);
  const sb = statsAt(b, age);
  const bonus = atk.bonus
    .map((bn) => ({ label: bn.vs.find((p) => bonusApplies(p, b)), v: at(bn.v, t) ?? 0 }))
    .filter((x): x is { label: string; v: number } => !!x.label && x.v > 0);
  const raw = (at(atk.damage, t) ?? 0) + bonus.reduce((s, x) => s + x.v, 0);
  // Siege projectiles ignore armor; arrows and bullets also lose to siege engines' ranged resistance.
  const armor = kind === 'melee' ? sb.armor : kind === 'ranged' ? sb.pierce : 0;
  let hit = Math.max(1, raw - armor);
  if (kind === 'ranged' && b.rangedResist) hit = Math.max(0.5, hit * (1 - b.rangedResist / 100));
  // Area attacks (mangonels, nests of bees, grenades) hit several clumped targets.
  if (atk.area) hit *= b.classes.includes('infantry') ? 5 : 2;
  const rof = atk.rof || (kind === 'melee' ? 1.5 : 2);
  return { kind, hit, dps: hit / rof, bonus };
}

/** Siege weapons built for walls (rams, bombards, trebuchets) don't count as anti-unit fire. */
export const antiUnit = (atk: Attack) =>
  !!atk.area || !atk.bonus.length || atk.bonus.some((x) => x.vs.some((p) => !words(p).some((w) => NON_UNIT.has(w))));

/** The attack a would actually use on b: ranged when it has one; melee when it has no other or b closes in. */
function bestStrike(a: Unit, b: Unit, age: number): Strike {
  const opts: Strike[] = [];
  const { ranged, melee, siege } = a.attacks;
  if (ranged) opts.push(strike(a, ranged, 'ranged', b, age));
  if (siege && antiUnit(siege)) opts.push(strike(a, siege, 'siege', b, age));
  if (melee && (!ranged || !b.attacks.ranged)) opts.push(strike(a, melee, 'melee', b, age));
  return opts.sort((x, y) => y.dps - x.dps)[0] ?? { kind: 'melee', hit: 0, dps: 0, bonus: [] };
}

export const unitCost = (u: Unit) => {
  const c = u.cost;
  // Gold and stone are scarcer than food and wood.
  const v = (c.food ?? 0) + (c.wood ?? 0) + 1.1 * ((c.gold ?? 0) + (c.stone ?? 0) + (c.oliveoil ?? 0));
  // Batch-trained units list the price of the whole batch.
  return (v || totalCost(c) || (u.pop ?? 1) * 120) / Math.max(1, u.batch ?? 1);
};

const rangeOf = (u: Unit) => (u.attacks.ranged?.range ?? u.attacks.siege?.range ?? 0);

export interface Efficiency {
  /** > 1: a wins a resource-equal fight against b. */
  value: number;
  /** Bonus damage a gets against b. */
  bonus: { label: string; v: number }[];
  kind: Kind;
  hit: number;
}

const cache = new Map<string, Efficiency>();

/**
 * Lanchester square-law estimate: strength = dps × HP / cost², and the fight goes to the side with
 * more of it per resource spent. Range adds free volleys against slow melee units and in ranged duels.
 */
export function efficiency(a: Unit, b: Unit, age: number): Efficiency {
  // Keyed by price too: a civ may pay a different price for the same unit (see forCiv).
  const key = `${a.id}:${unitCost(a)}>${b.id}:${unitCost(b)}@${age}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const ab = bestStrike(a, b, age), ba = bestStrike(b, a, age);
  const sa = statsAt(a, age), sb = statsAt(b, age);
  // A charge lands about once per engagement: spread it over ~12 s of fighting.
  // In a mass fight only the front of a melee army reaches ranged units, which all keep firing.
  const contact = (x: Strike, y: Strike) => (x.kind === 'melee' && y.kind !== 'melee' ? 0.75 : 1);
  const dpsA = (ab.dps + (ab.kind === 'melee' ? sa.charge / 12 : 0)) * contact(ab, ba);
  const dpsB = (ba.dps + (ba.kind === 'melee' ? sb.charge / 12 : 0)) * contact(ba, ab);
  let v: number;
  if (dpsA > 0 && dpsB > 0) {
    v = Math.sqrt((dpsA * sa.hp) / unitCost(a) ** 2 / ((dpsB * sb.hp) / unitCost(b) ** 2));
    const ra = rangeOf(a), rb = rangeOf(b);
    const speedA = a.speed ?? 1.2, speedB = b.speed ?? 1.2;
    // Free volleys while slow melee units walk in; fast cavalry closes the gap quickly.
    if (ab.kind !== 'melee' && ba.kind === 'melee') v *= 1 + Math.min(0.5, 0.07 * ra) * (speedB >= 1.5 ? 0.35 : 1);
    if (ba.kind !== 'melee' && ab.kind === 'melee') v /= 1 + Math.min(0.5, 0.07 * rb) * (speedA >= 1.5 ? 0.35 : 1);
    if (ab.kind !== 'melee' && ba.kind !== 'melee' && ra && rb) v *= Math.min(1.3, Math.max(1 / 1.3, Math.sqrt(ra / rb)));
  } else v = dpsA > 0 ? 3 : dpsB > 0 ? 1 / 3 : 1;
  const res = { value: Math.min(5, Math.max(0.2, v)), bonus: ab.bonus, kind: ab.kind, hit: ab.hit };
  cache.set(key, res);
  return res;
}

/** Short reason why a beats b. */
export function explain(a: Unit, b: Unit, age: number): string {
  const e = efficiency(a, b, age);
  if (e.bonus.length) return `+${e.bonus[0].v} damage vs ${e.bonus[0].label}`;
  const sb = statsAt(b, age), sa = statsAt(a, age);
  const ba = efficiency(b, a, age);
  if (e.kind !== 'melee' && ba.kind === 'melee') return `outranges it (${rangeOf(a)} tiles)`;
  if (ba.kind === 'melee' && sa.armor >= sb.armor + 2) return `${sa.armor} melee armor blunts its hits`;
  if (ba.kind !== 'melee' && sa.pierce >= 3) return `${sa.pierce} ranged armor blunts its arrows`;
  return 'more fighting power per resource';
}
