import { totalCost } from '../data';
import type { Attack, Unit } from '../types';

/** Broad battlefield roles used by AoE3's counter system. */
export type Role = 'HI' | 'LI' | 'HC' | 'LC' | 'ART' | 'SHOCK';

export const ROLE_NAMES: Record<Role, string> = {
  HI: 'Heavy infantry',
  LI: 'Light infantry',
  HC: 'Heavy cavalry',
  LC: 'Ranged cavalry',
  ART: 'Artillery',
  SHOCK: 'Shock infantry',
};

export function roleOf(u: Unit): Role {
  const t = new Set(u.types);
  if (t.has('Artillery')) return 'ART';
  if (t.has('Light ranged cavalry') || t.has('Ranged cavalry')) return 'LC';
  if (t.has('Heavy cavalry') || t.has('Hand cavalry') || t.has('Cavalry') || t.has('Light cavalry')) return 'HC';
  if (t.has('Shock troops') || t.has('Hand shock trooper') || t.has('Ranged shock trooper')) return 'SHOCK';
  if (t.has('Light infantry') || t.has('Archer')) return 'LI';
  return 'HI';
}

/** Classic AoE3 counter triangle: PRIOR[a][b] > 1 means role a beats role b. */
const PRIOR: Record<Role, Partial<Record<Role, number>>> = {
  HI: { HC: 2, LC: 1.4 },
  LI: { HI: 2.2, LC: 1.6 },
  HC: { LI: 2.5, ART: 2.5 },
  LC: { HC: 2, ART: 1.6 },
  ART: { HI: 2, LI: 1.6 },
  // Wiki: hand shock troops (Coyote/Chimu Runners) are good against skirmishers and artillery.
  SHOCK: { LI: 1.8, ART: 1.8 },
};

function prior(a: Role, b: Role) {
  if (a === b) return 1;
  const ab = PRIOR[a][b];
  if (ab) return ab;
  const ba = PRIOR[b][a];
  return ba ? 1 / ba : 1;
}

const clean = (s: string) => s.replace(/\*$/, '').trim().toLowerCase();

function multiplier(atk: Attack, target: Unit) {
  const tags = new Set([...target.types.map(clean), target.name.toLowerCase()]);
  let m = 1;
  const hits: Attack['multipliers'] = [];
  for (const mu of atk.multipliers) {
    if (tags.has(clean(mu.vs))) { m *= mu.x; hits.push(mu); }
  }
  return { m, hits };
}

const isMelee = (u: Unit) => !u.attacks.ranged;

function bestAttack(a: Unit, b: Unit) {
  const options: { atk: Attack; kind: 'hand' | 'ranged' }[] = [];
  if (a.attacks.ranged) options.push({ atk: a.attacks.ranged, kind: 'ranged' });
  // Melee happens when the attacker has no ranged attack, or the target charges into melee.
  if (a.attacks.hand && (!a.attacks.ranged || isMelee(b)) && roleOf(a) !== 'ART') options.push({ atk: a.attacks.hand, kind: 'hand' });
  let best: { dps: number; kind: 'hand' | 'ranged'; hits: Attack['multipliers'] } = { dps: 0, kind: 'hand', hits: [] };
  for (const { atk, kind } of options) {
    const { m, hits } = multiplier(atk, b);
    const resist = kind === 'hand' ? b.resist.hand : roleOf(a) === 'ART' ? b.resist.siege : b.resist.ranged;
    const rof = atk.rof || (kind === 'hand' ? 1.5 : 3);
    const dps = (atk.damage * m * (1 - (resist ?? 0) / 100)) / rof;
    if (dps > best.dps) best = { dps, kind, hits };
  }
  return best;
}

const unitCost = (u: Unit) => totalCost(u) || (u.pop ?? 1) * 100;

export interface Efficiency {
  /** > 1 means `a` wins a resource-equal fight against `b`. */
  value: number;
  /** Bonus-damage multipliers that applied. */
  hits: Attack['multipliers'];
}

const cache = new Map<string, Efficiency>();

/**
 * Cost-efficiency of unit a against unit b: a Lanchester square-law estimate from real stats
 * (damage, multipliers, resistances, HP, cost, range), blended with the role triangle.
 */
export function efficiency(a: Unit, b: Unit): Efficiency {
  const key = a.id + '>' + b.id;
  const cached = cache.get(key);
  if (cached) return cached;
  const ab = bestAttack(a, b);
  const ba = bestAttack(b, a);
  let computed = 1;
  if (ab.dps > 0 && ba.dps > 0 && a.hp && b.hp) {
    const strengthA = (ab.dps * a.hp) / unitCost(a) ** 2;
    const strengthB = (ba.dps * b.hp) / unitCost(b) ** 2;
    computed = Math.sqrt(strengthA / strengthB);
    const ra = a.attacks.ranged?.range, rb = b.attacks.ranged?.range;
    if (ab.kind === 'ranged' && ba.kind === 'ranged' && ra && rb) computed *= Math.min(1.4, Math.sqrt(ra / rb));
  } else if (ab.dps > 0 && ba.dps === 0) computed = 3;
  else if (ab.dps === 0 && ba.dps > 0) computed = 1 / 3;
  computed = Math.min(5, Math.max(0.2, computed));
  const value = Math.sqrt(computed * prior(roleOf(a), roleOf(b)));
  const res = { value, hits: ab.hits };
  cache.set(key, res);
  return res;
}

/** Short human explanation of why a beats b. */
export function explain(a: Unit, b: Unit): string {
  const e = efficiency(a, b);
  const bonus = e.hits.filter((h) => h.x > 1).map((h) => `${h.x}× vs ${h.vs.replace(/\*$/, '')}`);
  if (bonus.length) return `${bonus[0]} damage`;
  const ra = roleOf(a), rb = roleOf(b);
  if (prior(ra, rb) > 1) return `${ROLE_NAMES[ra]} beats ${ROLE_NAMES[rb].toLowerCase()}`;
  return 'cost-efficient trade';
}
