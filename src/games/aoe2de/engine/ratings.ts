/* What a civ is good at, worked out from its units (never typed in by hand).
   general()  how a unit trades, for the same resources, into the units every civ can field at that age;
   leaning()  general() plus how far the civ's version is ahead of the plain one (bonuses, unique techs, faster training)
              and the focus the game itself prints on the civ's card. It ranks what a civ tends to build around.
   strengths() places the 56 civs against each other: 0 = last, 1 = first. */
import { bestOfLine, categoryOf, civs, statsFor, techById, totalCost, unitById, type Civ, type Unit } from '../data';
import { efficiency, fieldAt, fighter, trainFactor, type Fighter } from './combat';

export type Phase = 2 | 3 | 4;
export const PHASES: Phase[] = [2, 3, 4];

const land = (f: Fighter) => categoryOf(f.u) !== 'naval';
const pools = new Map<string, Fighter[]>();
/** The land units a civ can fight with at an age, each at the furthest step it reaches. */
export function pool(civ: string, age: Phase): Fighter[] {
  const key = civ + age;
  if (!pools.has(key)) pools.set(key, fieldAt(age, civ).filter(land));
  return pools.get(key)!;
}
const yard = new Map<Phase, Fighter[]>();
/** The plain units most civs share: the yardstick. */
export function yardstick(age: Phase): Fighter[] {
  if (!yard.has(age)) yard.set(age, fieldAt(age).filter(land));
  return yard.get(age)!;
}

/** log of the efficiency, without letting one hard counter drown the rest. */
export const edgeOf = (a: Fighter, b: Fighter) => Math.max(-1.1, Math.min(1.1, Math.log(efficiency(a, b))));
const memo = new Map<string, number>();
export function general(f: Fighter, age: Phase): number {
  const key = `${f.key}|${age}`;
  if (!memo.has(key)) { const y = yardstick(age); memo.set(key, y.reduce((s, o) => s + edgeOf(f, o), 0) / y.length); }
  return memo.get(key)!;
}

/** How far a civ's version of a unit is ahead of the plain one everybody could have. */
export function ahead(f: Fighter, age: Phase): number {
  const own = general(f, age) - general(fighter(f.u, undefined, age), age);
  return own - 0.3 * Math.log(f.civ ? trainFactor(f.u, f.civ, age) : 1);
}

/** Does the focus on the civ's card ("Camel and Gunpowder civilization") name this unit? */
export function inFocus(u: Unit, focus: string): boolean {
  const cat = categoryOf(u);
  return focus.replace(/ civilization$/, '').split(' and ').some((w) => {
    switch (w) {
      case 'Foot Archer': return cat === 'archer' && !u.tags.includes('skirmisher') && !u.tags.includes('gunpowder');
      case 'Archer': return (cat === 'archer' || cat === 'cavalry-archer') && !u.tags.includes('skirmisher') && !u.tags.includes('gunpowder');
      case 'Cavalry Archer': return cat === 'cavalry-archer';
      case 'Cavalry': return cat === 'cavalry' && !u.tags.includes('camel') && !u.tags.includes('elephant');
      case 'Camel': return u.tags.includes('camel');
      case 'Elephant': return u.tags.includes('elephant');
      case 'Gunpowder': return u.tags.includes('gunpowder');
      case 'Infantry': return cat === 'infantry' && !u.tags.includes('spearman');
      case 'Siege': return cat === 'siege';
      default: return false;
    }
  });
}

/** Units that only exist to answer another one: never what an army is built around. */
export const isAnswer = (u: Unit) => u.tags.includes('spearman') || (u.tags.includes('skirmisher') && u.kind !== 'unique');

/** What a unit is worth to a civ in practice: how it trades, how far the civ's version is ahead, and how it moves. */
function worth(f: Fighter, age: Phase): number {
  // Fast armies choose their fights; slow ones that the game calls weak against Monks get converted, which the numbers leave out.
  const speed = f.s.speed ?? 1;
  const move = 0.3 * Math.log(speed) - (speed < 1.2 && /monk/i.test(f.u.weakVs ?? '') ? 0.2 : 0);
  return general(f, age) + 1.2 * ahead(f, age) + move;
}
export function leaning(f: Fighter, civ: Civ, age: Phase): number {
  const castleOnly = f.u.building === 'castle' && !f.u.trainedAt.some((t) => t.building !== 'castle' && (!t.civs || t.civs.includes(civ.id)));
  return worth(f, age) + (inFocus(f.u, civ.focus) ? 0.8 : 0) + (civ.uniqueUnits.includes(f.u.line) ? 0.12 : 0)
    - (castleOnly ? (age === 3 ? 0.25 : 0.1) : 0) - (isAnswer(f.u) ? 0.6 : 0);
}

/* ---------- 56 civs side by side ---------- */

export const TYPES = ['infantry', 'archers', 'cavalry', 'siege'] as const;
export type TypeKey = (typeof TYPES)[number];
export const TYPE_NAMES: Record<TypeKey, string> = { infantry: 'Infantry', archers: 'Archers', cavalry: 'Cavalry', siege: 'Siege' };
const typeOf = (u: Unit): TypeKey => {
  const c = categoryOf(u);
  return c === 'infantry' ? 'infantry' : c === 'archer' || c === 'cavalry-archer' ? 'archers' : c === 'siege' ? 'siege' : 'cavalry';
};
/** Siege is about walls as much as units: hit points, damage and price of each line in the Imperial Age, against a plain fully upgraded one. */
const SIEGE_LINES: [string, string][] = [['battering-ram', 'siege-ram'], ['mangonel', 'siege-onager'], ['scorpion', 'heavy-scorpion'], ['bombard-cannon', 'bombard-cannon'], ['trebuchet', 'trebuchet']];
function siegePower(civ: string): number {
  const power = (u: Unit, c?: string) => {
    const s = c ? statsFor(u, c, { age: 4, techs: 'all' }) : fighter(u, undefined, 4).s;
    return Math.sqrt(s.hp * ((s.attack ?? 1) / (s.reload || 1)) * (1 + (s.range ?? 0) / 10)) / totalCost(s.cost);
  };
  return SIEGE_LINES.reduce((sum, [line, top]) => {
    const u = bestOfLine(line, civ, 4);
    return sum + (u ? Math.min(1.5, power(u, civ) / power(unitById.get(top)!)) : 0);
  }, 0) / SIEGE_LINES.length + (techById.get('siege-engineers')!.civs.includes(civ) ? 0.08 : 0);
}

export interface Strengths { type: Record<TypeKey, number>; age: Record<Phase, number> }
let table: Map<string, Strengths> | undefined;
export function strengths(): Map<string, Strengths> {
  if (table) return table;
  const raw = civs.map((c) => {
    const type = {} as Record<TypeKey, number>, age = {} as Record<Phase, number>;
    for (const t of TYPES) {
      // The best unit of the kind counts most, the second a little: depth helps.
      const s = pool(c.id, 4).filter((f) => typeOf(f.u) === t && !isAnswer(f.u)).map((f) => worth(f, 4)).sort((a, b) => b - a);
      type[t] = t === 'siege' ? siegePower(c.id) : s.length ? 0.75 * s[0] + 0.25 * (s[1] ?? s[0] - 0.4) : -9;
    }
    for (const a of PHASES) {
      const s = pool(c.id, a).filter((f) => typeOf(f.u) !== 'siege').map((f) => worth(f, a)).sort((x, y) => y - x).slice(0, a === 2 ? 3 : 5);
      age[a] = s.reduce((x, y) => x + y, 0) / s.length;
    }
    return { id: c.id, type, age };
  });
  const place = (vals: number[]) => {
    const sorted = [...vals].sort((a, b) => a - b);
    return vals.map((v) => (v <= -9 ? 0 : (sorted.indexOf(v) + sorted.lastIndexOf(v)) / 2 / (vals.length - 1)));
  };
  const out = new Map<string, Strengths>(civs.map((c) => [c.id, { type: {} as Strengths['type'], age: {} as Strengths['age'] }]));
  for (const t of TYPES) place(raw.map((r) => r.type[t])).forEach((v, i) => { out.get(raw[i].id)!.type[t] = v; });
  for (const a of PHASES) place(raw.map((r) => r.age[a])).forEach((v, i) => { out.get(raw[i].id)!.age[a] = v; });
  table = out;
  return out;
}
