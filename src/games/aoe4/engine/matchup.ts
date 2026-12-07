// The AoE IV 1v1 advisor. Everything comes from the scraped wiki data: each civ's real roster,
// unit stats per age, landmarks and bonuses. Nothing is hand-tuned per civ.
import { ageFor, ageName, forCiv, categoryOf, CATEGORY_NAMES, civById, isFieldArmy, unitById, units } from '../data';
import type { Civ, LandmarkOption, Unit } from '../types';
import { antiUnit, efficiency, explain, unitCost } from './combat';

export type Phase = 2 | 3 | 4;
export const PHASES: Phase[] = [2, 3, 4];

export type Opening = 'aggression' | 'fast-castle' | 'standard' | 'boom';
export const OPENINGS: Record<Opening, { name: string; summary: string }> = {
  aggression: { name: 'Feudal aggression', summary: 'Reach the Feudal Age quickly and fight early: your Feudal army trades better than theirs, so make them defend while you take the map.' },
  'fast-castle': { name: 'Fast Castle', summary: 'Spend the Feudal Age on economy and defence, then race to the Castle Age where your army pulls ahead.' },
  standard: { name: 'Feudal defence into Castle', summary: 'Neither side has a clear early edge. Hold the map in the Feudal Age with a balanced army, then take a Castle Age timing.' },
  boom: { name: 'Defend and out-scale', summary: 'They are stronger early; you are stronger late. Defend with towers, keeps and the Town Center, boom, and win in the Imperial Age.' },
};

export interface ArmyPick { unit: Unit; share: number; role: string; reason: string }
export interface LandmarkPick { age: string | null; pick: LandmarkOption; other: LandmarkOption[]; why: string }
export interface PlanStep { phase: string; text: string }

export interface MatchupResult {
  you: Civ;
  opp: Civ;
  favor: number; // -1 … 1
  favorLabel: string;
  edges: Record<Phase, number>;
  opening: Opening;
  openingWhy: string;
  plan: PlanStep[];
  landmarks: LandmarkPick[];
  army: Record<Phase, ArmyPick[]>;
  expected: Record<Phase, Unit[]>;
  threats: { unit: Unit; vs: Unit; reason: string }[];
  yourAdvantages: string[];
  oppAdvantages: string[];
  oppWeaknesses: string[];
  matrix: { mine: Unit[]; theirs: Unit[]; values: number[][]; age: Phase };
}

const AGE_LABEL: Record<Phase, string> = { 2: 'Feudal Age', 3: 'Castle Age', 4: 'Imperial Age' };
const roleOf = (u: Unit) => u.type[0] ?? CATEGORY_NAMES[categoryOf(u)];

/** Field siege only when it shoots units (springalds, mangonels, culverins), not walls. */
const fieldable = (u: Unit) =>
  categoryOf(u) !== 'siege' || (!!u.attacks.ranged && !u.attacks.siege) || (!!u.attacks.siege && antiUnit(u.attacks.siege));

const poolCache = new Map<string, Unit[]>();
/** Units a civ can field in a fight by an age. */
function pool(civ: Civ, age: Phase): Unit[] {
  const key = civ.id + age;
  if (!poolCache.has(key)) {
    poolCache.set(key, civ.units
      .map((id) => unitById.get(id))
      .filter((u): u is Unit => !!u && isFieldArmy(u) && fieldable(u) && (ageFor(u, civ.id) ?? 4) <= age)
      .map((u) => forCiv(u, civ.id)));
  }
  return poolCache.get(key)!;
}

/** Common units most civs share: the yardstick for a unit's general strength. */
const fieldCache = new Map<Phase, Unit[]>();
function field(age: Phase) {
  if (!fieldCache.has(age)) fieldCache.set(age, units.filter((u) => u.civs.length >= 10 && isFieldArmy(u) && fieldable(u) && (u.age ?? 4) <= age));
  return fieldCache.get(age)!;
}

/** Average log-efficiency of u against a composition (first unit weighted most). */
function scoreVs(u: Unit, comp: Unit[], age: Phase) {
  if (!comp.length) return 0;
  let s = 0, w = 0;
  comp.forEach((o, i) => {
    const wt = i === 0 ? 1.5 : 1;
    s += wt * Math.log(efficiency(u, o, age).value);
    w += wt;
  });
  return s / w;
}

const generalCache = new Map<string, number>();
const general = (u: Unit, age: Phase) => {
  const k = `${u.id}:${unitCost(u)}@${age}`;
  if (!generalCache.has(k)) generalCache.set(k, scoreVs(u, field(age), age));
  return generalCache.get(k)!;
};

/** What a civ most likely fields in an age: its strongest units overall, one per category, signature units first. */
function expectedArmy(civ: Civ, age: Phase): Unit[] {
  const scored = pool(civ, age)
    .map((u) => ({ u, s: general(u, age) + (civ.uniqueUnits.includes(u.id) ? 0.12 : 0) }))
    .sort((a, b) => b.s - a.s);
  const out: Unit[] = [];
  for (const { u, s } of scored) {
    if (out.length >= (age === 2 ? 2 : 3)) break;
    if (out.some((o) => categoryOf(o) === categoryOf(u))) continue;
    if (out.length && s < -0.35) continue;
    out.push(u);
  }
  return out;
}

const best = <T,>(arr: T[], f: (x: T) => number) => arr.reduce<T | undefined>((b, x) => (b === undefined || f(x) > f(b) ? x : b), undefined);

function pickArmy(you: Civ, opp: Civ, age: Phase): ArmyPick[] {
  const enemy = expectedArmy(opp, age);
  const scored = pool(you, age)
    .map((u) => ({ u, s: scoreVs(u, enemy, age) + 0.25 * general(u, age) + (you.uniqueUnits.includes(u.id) ? 0.05 : 0) }))
    .sort((a, b) => b.s - a.s);
  if (!scored.length) return [];
  const main = scored[0].u;
  // Their best answer to our main unit: the support unit should beat it.
  const answer = best(pool(opp, age), (e) => efficiency(e, main, age).value);
  const support = best(
    scored.filter((x) => x.u.id !== main.id),
    (x) => 0.55 * x.s + 0.45 * Math.log(answer ? efficiency(x.u, answer, age).value : 1) - (categoryOf(x.u) === categoryOf(main) ? 0.3 : 0),
  )?.u;
  const reasonFor = (u: Unit, fallback: string) => {
    const t = best(enemy, (e) => efficiency(u, e, age).value);
    return t && efficiency(u, t, age).value > 1.1 ? `Counters their ${t.name} (${explain(u, t, age)})` : fallback;
  };
  const picks: ArmyPick[] = [{ unit: main, share: 0, role: roleOf(main), reason: reasonFor(main, 'Best all-round trade into their likely army') }];
  if (support) {
    picks.push({
      unit: support, share: 0, role: roleOf(support),
      reason: answer && efficiency(support, answer, age).value > 1.1
        ? `Covers your ${main.name} against their ${answer.name} (${explain(support, answer, age)})`
        : reasonFor(support, 'Adds a second damage type so one unit can’t counter your whole army'),
    });
  }
  if (age >= 3) {
    const used = new Set(picks.map((p) => p.unit.id));
    const cats = new Set(picks.map((p) => categoryOf(p.unit)));
    const third = scored.find((x) => !used.has(x.u.id) && !cats.has(categoryOf(x.u)) && x.s > -0.2);
    if (third) picks.push({ unit: third.u, share: 0, role: roleOf(third.u), reason: reasonFor(third.u, 'Fills the gap in your composition') });
  }
  const shares = picks.length === 3 ? [50, 30, 20] : picks.length === 2 ? [60, 40] : [100];
  picks.forEach((p, i) => (p.share = shares[i]));
  return picks;
}

/** How much better my picks trade into theirs than theirs into mine (log-efficiency units). */
function edge(mine: Unit[], theirs: Unit[], age: Phase) {
  if (!mine.length || !theirs.length) return 0;
  const a = mine.reduce((s, u) => s + scoreVs(u, theirs, age), 0) / mine.length;
  const b = theirs.reduce((s, u) => s + scoreVs(u, mine, age), 0) / theirs.length;
  return a - b;
}

const AGGRESSIVE = /aggress|raid|cavalry|early|rush|horse/i;
const ECO = /econom|boom|trade|technolog|farming|gold|defen/i;

function chooseOpening(you: Civ, opp: Civ, e: Record<Phase, number>): { opening: Opening; why: string } {
  const reasons: string[] = [];
  const pct = (v: number) => `${v > 0 ? '+' : ''}${Math.round((Math.exp(v) - 1) * 100)}%`;
  let opening: Opening;
  if (e[2] > 0.12 || (AGGRESSIVE.test(you.focus) && e[2] > 0)) {
    opening = 'aggression';
    reasons.push(e[2] > 0 ? `your Feudal army trades about ${pct(e[2])} better than theirs` : `the ${you.name} are built for early pressure (${you.focus.toLowerCase()})`);
    if (ECO.test(opp.focus)) reasons.push(`the ${opp.name} want a long game (${opp.focus.toLowerCase()}), so hit them before it pays off`);
  } else if (e[3] > e[2] + 0.06 && e[3] > 0.03) {
    opening = 'fast-castle';
    reasons.push(`your Castle Age army trades about ${pct(e[3])} better, while the Feudal Age is ${e[2] >= 0 ? 'only even' : 'theirs'}`);
  } else if (e[4] > Math.max(e[2], e[3]) && e[4] > 0) {
    opening = 'boom';
    reasons.push(`they win the early fights (${pct(e[2])} in Feudal), but your Imperial army trades ${pct(e[4])} better`);
  } else {
    opening = 'standard';
    reasons.push('neither side has a clear edge in one age, so play solid and look for a good fight');
  }
  if (opening !== 'aggression' && e[2] < -0.08) reasons.push(`expect pressure: their Feudal army is stronger (${pct(-e[2])} in their favour)`);
  return { opening, why: reasons.join('; ') + '.' };
}

const MILITARY = /\b(units?|army|attack|damage|produc|train|military|barracks|archery|stable|keep|tower|siege|arrows?|armor|heal|cavalry|infantry|knights?|weapons?|garrison|defen)/gi;
const ECONOMY = /\b(gather|villagers?|resources?|food|wood|gold|stone|trade|traders?|farms?|cheaper|costs?|econom|research|technolog|influence|market|income|mill|boats?)/gi;
const count = (re: RegExp, s: string) => (s.match(re) ?? []).length;

function chooseLandmarks(you: Civ, opening: Opening): LandmarkPick[] {
  const militaryFirst: Record<string, boolean> = {
    'Dark Age': opening === 'aggression',
    'Feudal Age': opening !== 'boom',
    'Castle Age': opening !== 'boom',
  };
  return you.landmarks.map((g) => {
    if (g.items.length === 1 || !g.age) return { age: g.age, pick: g.items[0], other: g.items.slice(1), why: g.items.length === 1 ? 'Your only option here.' : 'Pick by what the game needs.' };
    const mil = militaryFirst[g.age] ?? true;
    const score = (o: LandmarkOption) => (mil ? 1 : -1) * (count(MILITARY, o.text) - count(ECONOMY, o.text));
    const pick = best(g.items, score)!;
    const flat = g.items.every((o) => score(o) === score(pick));
    return {
      age: g.age,
      pick,
      other: g.items.filter((o) => o !== pick),
      why: flat ? 'Either fits this plan.' : mil ? 'Military payoff for your plan.' : 'Economy first, to power the late game.',
    };
  });
}

function makePlan(r: Omit<MatchupResult, 'plan' | 'favor' | 'favorLabel' | 'yourAdvantages' | 'oppAdvantages' | 'oppWeaknesses' | 'matrix' | 'threats'>): PlanStep[] {
  const names = (picks: ArmyPick[]) => picks.map((p) => p.unit.name).join(' + ') || 'your army';
  const lm = (age: string) => r.landmarks.find((l) => l.age === age)?.pick;
  const up = (age: string, next: string) => {
    const pick = lm(age);
    if (!pick) return `advance to the ${next}`;
    const name = /^the /i.test(pick.name) ? pick.name : `the ${pick.name}`;
    // Knights Templar age up by choosing a commandery, not by building a landmark.
    return pick.id ? `build ${name} to reach the ${next}` : `choose ${name} to reach the ${next}`;
  };
  const steps: PlanStep[] = [];
  const a2 = names(r.army[2]), a3 = names(r.army[3]), a4 = names(r.army[4]);
  switch (r.opening) {
    case 'aggression':
      steps.push({ phase: 'Dark Age', text: `Fast Feudal: villagers on food and wood, then ${up('Dark Age', 'Feudal Age')}.` });
      steps.push({ phase: 'Feudal Age', text: `Mass ${a2} and attack their gold and wood lines. Kill villagers, take their sheep and deer, and keep producing.` });
      steps.push({ phase: 'Castle Age', text: `When the pressure stalls, ${up('Feudal Age', 'Castle Age')} and switch to ${a3}.` });
      break;
    case 'fast-castle':
      steps.push({ phase: 'Dark Age', text: `Boom on food and gold, then ${up('Dark Age', 'Feudal Age')}.` });
      steps.push({ phase: 'Feudal Age', text: `Keep a few ${a2} and an outpost or tower near your resources, and go straight for the Castle Age: ${up('Feudal Age', 'Castle Age')}.` });
      steps.push({ phase: 'Castle Age', text: `Your power spike: mass ${a3}, get blacksmith upgrades and move out before they catch up.` });
      break;
    case 'boom':
      steps.push({ phase: 'Dark Age', text: `Villagers nonstop, then ${up('Dark Age', 'Feudal Age')}.` });
      steps.push({ phase: 'Feudal Age', text: `Defend with towers, the Town Center and a small ${a2} force. Take a second Town Center if it is safe.` });
      steps.push({ phase: 'Castle Age', text: `${up('Feudal Age', 'Castle Age').replace(/^./, (c) => c.toUpperCase())}. Build ${a3}, a Keep near your gold and keep booming.` });
      break;
    default:
      steps.push({ phase: 'Dark Age', text: `Standard start, then ${up('Dark Age', 'Feudal Age')}.` });
      steps.push({ phase: 'Feudal Age', text: `Hold the map with ${a2} and contest their gold and hunts. Fight only when you have more units.` });
      steps.push({ phase: 'Castle Age', text: `${up('Feudal Age', 'Castle Age').replace(/^./, (c) => c.toUpperCase())} and take a timing with ${a3} plus upgrades.` });
  }
  steps.push({ phase: 'Imperial Age', text: `${up('Castle Age', 'Imperial Age').replace(/^./, (c) => c.toUpperCase())}. Late-game army: ${a4}.` });
  return steps;
}

/** Gaps in a civ's roster that the opponent can exploit. */
function rosterGaps(civ: Civ): string[] {
  const all = civ.units.map((id) => unitById.get(id)).filter((u): u is Unit => !!u && isFieldArmy(u));
  const has = (f: (u: Unit) => boolean) => all.some(f);
  const gaps: string[] = [];
  const cls = (u: Unit, ...c: string[]) => c.every((x) => u.classes.includes(x));
  if (!has((u) => cls(u, 'heavy', 'cavalry'))) gaps.push('No heavy cavalry: a weaker way to punish archers and siege.');
  if (!has((u) => !!u.attacks.ranged?.bonus.some((b) => b.vs.includes('heavy')) || cls(u, 'gunpowder'))) gaps.push('No anti-armour ranged unit (crossbows or handcannons): heavy infantry and knights are hard for them to stop.');
  if (!has((u) => !!u.attacks.melee?.bonus.some((b) => b.vs.includes('cavalry')))) gaps.push('No anti-cavalry infantry: cavalry raids are hard for them to answer.');
  if (!has((u) => cls(u, 'light', 'cavalry'))) gaps.push('No light cavalry: they can’t easily raid or chase down siege.');
  return gaps;
}

export function analyzeMatchup(youId: string, oppId: string): MatchupResult | null {
  const you = civById.get(youId), opp = civById.get(oppId);
  if (!you || !opp) return null;

  const army = {} as Record<Phase, ArmyPick[]>;
  const expected = {} as Record<Phase, Unit[]>;
  const edges = {} as Record<Phase, number>;
  for (const age of PHASES) {
    army[age] = pickArmy(you, opp, age);
    expected[age] = expectedArmy(opp, age);
    const theirs = pickArmy(opp, you, age).map((p) => p.unit);
    edges[age] = edge(army[age].map((p) => p.unit), theirs, age);
  }
  const { opening, why } = chooseOpening(you, opp, edges);
  const landmarks = chooseLandmarks(you, opening);
  const plan = makePlan({ you, opp, edges, opening, openingWhy: why, landmarks, army, expected });

  const raw = 0.3 * edges[2] + 0.4 * edges[3] + 0.3 * edges[4];
  const favor = Math.max(-1, Math.min(1, Math.tanh(raw * 1.6)));
  const favorLabel = favor > 0.25 ? 'Favoured' : favor > 0.08 ? 'Slightly favoured' : favor < -0.25 ? 'Unfavoured' : favor < -0.08 ? 'Slightly unfavoured' : 'Even';

  // Their best answers to your Castle and Imperial armies.
  const threats: MatchupResult['threats'] = [];
  for (const age of [3, 4] as Phase[]) {
    for (const p of army[age]) {
      const t = best(pool(opp, age), (e) => efficiency(e, p.unit, age).value);
      if (t && efficiency(t, p.unit, age).value > 1.15 && !threats.some((x) => x.unit.id === t.id && x.vs.id === p.unit.id))
        threats.push({ unit: t, vs: p.unit, reason: explain(t, p.unit, age) });
    }
  }

  const pct = (v: number) => `${Math.round((Math.exp(Math.abs(v)) - 1) * 100)}%`;
  const yourAdvantages: string[] = [], oppAdvantages: string[] = [];
  for (const age of PHASES) {
    if (edges[age] > 0.05) yourAdvantages.push(`Stronger ${AGE_LABEL[age]} army: it trades about ${pct(edges[age])} better.`);
    if (edges[age] < -0.05) oppAdvantages.push(`Stronger ${AGE_LABEL[age]} army: it trades about ${pct(edges[age])} better.`);
  }
  for (const age of [3, 4] as Phase[]) {
    const main = army[age][0];
    const t = main && best(expected[age], (e) => efficiency(main.unit, e, age).value);
    if (main && t && efficiency(main.unit, t, age).value > 1.2) {
      yourAdvantages.push(`Your ${main.unit.name} counters their ${t.name} (${explain(main.unit, t, age)}).`);
      break;
    }
  }
  for (const th of threats.slice(0, 2)) oppAdvantages.push(`Their ${th.unit.name} counters your ${th.vs.name} (${th.reason}).`);
  const uniques = (c: Civ) => c.uniqueUnits.map((id) => unitById.get(id)).filter((u): u is Unit => !!u && isFieldArmy(u)).map((u) => u.name);
  if (uniques(you).length) yourAdvantages.push(`Unique units: ${uniques(you).slice(0, 4).join(', ')}.`);
  if (uniques(opp).length) oppAdvantages.push(`Unique units: ${uniques(opp).slice(0, 4).join(', ')}.`);
  if (you.focus) yourAdvantages.push(`Civ focus: ${you.focus}.`);
  if (opp.focus) oppAdvantages.push(`Civ focus: ${opp.focus}.`);

  const oppWeaknesses = rosterGaps(opp);
  for (const p of army[4]) {
    const bestAnswer = Math.max(0, ...pool(opp, 4).map((e) => efficiency(e, p.unit, 4).value));
    if (bestAnswer < 1.05) oppWeaknesses.push(`No cost-efficient answer to your ${p.unit.name} (${p.role.toLowerCase()}).`);
  }
  if (!oppWeaknesses.length) oppWeaknesses.push('No obvious gaps in their roster: win with better timing and upgrades.');

  const mine = [...new Map(PHASES.flatMap((a) => army[a]).map((p) => [p.unit.id, p.unit])).values()];
  const theirs = [...new Map(PHASES.flatMap((a) => expected[a]).map((u) => [u.id, u])).values()];
  const matrixAge: Phase = 3;
  const matrix = { mine, theirs, age: matrixAge, values: mine.map((m) => theirs.map((t) => efficiency(m, t, Math.max(matrixAge, ageFor(m, you.id) ?? 2, ageFor(t, opp.id) ?? 2) as Phase).value)) };

  return { you, opp, favor, favorLabel, edges, opening, openingWhy: why, plan, landmarks, army, expected, threats, yourAdvantages, oppAdvantages, oppWeaknesses, matrix };
}

export { AGE_LABEL, ageName };
