/* The AoE II 1v1 advisor. Everything is worked out from the two civs' real rosters, bonuses and techs: nothing is typed in per civ.
   What it cannot see is said in the text: resource and economy bonuses only exist as words in the data. */
import { ageFor, aims, buildingById, categoryOf, civById, hasCiv, techById, techsFor, trainedAtFor, unitById, type Civ, type Tech, type Unit } from '../data';
import { efficiency, explain, type Fighter } from './combat';
import { ahead, edgeOf, general, isAnswer, leaning, PHASES, pool, type Phase } from './ratings';

export { PHASES, type Phase };
export const PHASE_NAMES: Record<Phase, string> = { 2: 'Feudal Age', 3: 'Castle Age', 4: 'Imperial Age' };

export type Opening = 'feudal' | 'castle' | 'solid' | 'imperial';
export const OPENINGS: Record<Opening, { name: string; summary: string }> = {
  feudal: { name: 'Feudal pressure', summary: 'Reach the Feudal Age, fight early and keep fighting: your Feudal units trade better than theirs.' },
  castle: { name: 'Castle Age timing', summary: 'Hold the Feudal Age with few units and walls, then hit in the Castle Age, where your army pulls ahead.' },
  solid: { name: 'Hold, then fight on even terms', summary: 'No age gives you a clear edge. Match their units, keep your upgrades level and take only the fights that suit you.' },
  imperial: { name: 'Defend and go late', summary: 'Your edge comes at the end. Wall up, defend cheaply and get to the Imperial Age in one piece.' },
};

export interface ArmyPick { f: Fighter; share: number; role: string; reason: string }
export interface Threat { f: Fighter; vs: Fighter; reason: string; value: number }
export interface PhasePlan {
  army: ArmyPick[];
  /** What the opponent most likely builds around. */
  expected: Fighter[];
  /** Their best answers to your picks. */
  threats: Threat[];
  /** Other units that trade well into what they field. */
  also: Fighter[];
  /** What to research for the picks, new in this age. */
  upgrades: Tech[];
  /** log of how much better your picks trade into theirs. */
  edge: number;
}
export interface MatchupResult {
  you: Civ; opp: Civ;
  /** -1 … 1, and exactly the opposite when the civs swap sides. */
  favor: number; favorLabel: string;
  phases: Record<Phase, PhasePlan>;
  opening: Opening; openingWhy: string;
  plan: { phase: string; text: string }[];
  watch: string;
  /** Imperial Age units that cost no gold. */
  noGold: Fighter[];
  /** What takes their buildings down. */
  breakers: { u: Unit; age: Phase }[];
  yourAdvantages: string[]; oppAdvantages: string[]; yourWeaknesses: string[]; oppWeaknesses: string[];
}

const best = <T,>(list: T[], f: (x: T) => number): T | undefined => {
  let out: T | undefined, top = -Infinity;
  for (const x of list) { const v = f(x); if (v > top) { top = v; out = x; } }
  return out;
};
const isSiege = (f: Fighter) => categoryOf(f.u) === 'siege';
/** Two units of one kind cover each other badly. */
const sameKind = (a: Unit, b: Unit) => categoryOf(a) === categoryOf(b);

const WEIGHTS = [0.6, 0.4];
const against = (f: Fighter, foes: Fighter[]) => {
  let s = 0, w = 0;
  foes.forEach((o, i) => { const k = WEIGHTS[i] ?? 0.3; s += k * edgeOf(f, o); w += k; });
  return w ? s / w : 0;
};

const expectedMemo = new Map<string, Fighter[]>();
/** What a civ is most likely to build around at an age, whoever it faces: its best leaning, and a second unit of another kind. */
export function expected(civ: Civ, age: Phase): Fighter[] {
  const key = civ.id + age;
  if (!expectedMemo.has(key)) {
    const list = pool(civ.id, age).filter((f) => !isSiege(f)).sort((a, b) => leaning(b, civ, age) - leaning(a, civ, age));
    const second = list.find((f) => !sameKind(f.u, list[0].u));
    expectedMemo.set(key, second ? [list[0], second] : [list[0]]);
  }
  return expectedMemo.get(key)!;
}

const armyMemo = new Map<string, Fighter[]>();
function chooseArmy(you: Civ, opp: Civ, age: Phase): Fighter[] {
  const key = `${you.id}>${opp.id}@${age}`;
  if (armyMemo.has(key)) return armyMemo.get(key)!;
  const foes = expected(opp, age);
  const mine = pool(you.id, age);
  // The main unit is what the civ does well, bent towards what beats the opponent's likely army.
  const main = best(mine.filter((f) => !isSiege(f)), (f) => leaning(f, you, age) + 0.5 * against(f, foes))!;
  // The second one covers the main unit's worst counter.
  const answer = answerTo(main, opp, age);
  const rest = mine.filter((f) => f !== main && f.u.line !== main.u.line);
  const second = best(rest.filter((f) => !isSiege(f)), (f) =>
    0.6 * edgeOf(f, answer) + 0.5 * against(f, foes) + 0.35 * leaning(f, you, age) + (isAnswer(f.u) ? 0.2 : 0) - (sameKind(f.u, main.u) ? 0.35 : 0));
  const out = second ? [main, second] : [main];
  if (age > 2) {
    const third = best(rest.filter((f) => !out.includes(f) && !out.some((o) => sameKind(o.u, f.u))), (f) =>
      0.5 * against(f, [...foes, answer]) + 0.4 * leaning(f, you, age));
    if (third && against(third, [...foes, answer]) > -0.35) out.push(third);
  }
  armyMemo.set(key, out);
  return out;
}
/** The unit an opponent would most likely make to stop this one. */
function answerTo(f: Fighter, opp: Civ, age: Phase, skip: Fighter[] = []): Fighter {
  return best(pool(opp.id, age).filter((o) => !isSiege(o) && !skip.includes(o)), (o) => edgeOf(o, f) + 0.25 * leaning(o, opp, age))!;
}

const SHARES: Record<number, number[]> = { 1: [100], 2: [65, 35], 3: [55, 30, 15] };
/** Average trade of one army into another, by share: positive = the first comes out ahead. Swapping the armies flips the sign. */
function tradeOf(a: Fighter[], b: Fighter[]) {
  const wa = SHARES[a.length], wb = SHARES[b.length];
  let s = 0;
  a.forEach((x, i) => b.forEach((y, j) => { s += (wa[i] / 100) * (wb[j] / 100) * edgeOf(x, y); }));
  return s;
}

const SAME = /(Cavalry|Samurai|Mangudai|Arambai|Kamayuk|Infantry|Militia|Leitis|Monaspa|Liao Dao|Savar|Shotel|Keshik|Obuch|Kona|Jomsviking|Gbeto)$/;
export const plural = (u: Unit) => {
  const n = u.name;
  if (/man$/.test(n)) return n.replace(/man$/, 'men');
  if (/^Man-at-Arms/i.test(n)) return n.replace(/^Man/, 'Men');
  if (SAME.test(n)) return n;
  return /(s|x|ch)$/.test(n) ? `${n}es` : /[^aeiou]y$/.test(n) ? n.replace(/y$/, 'ies') : `${n}s`;
};
const join = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
/** An edge as "about 18%". */
export const pct = (v: number) => `${Math.round((Math.exp(Math.abs(v)) - 1) * 100)}%`;

const IN_A_FIGHT = new Set(['hp', 'speed', 'armor', 'reload', 'accuracy', 'range', 'ballistics', 'charge', 'projectiles', 'blastRadius', 'ignoresArmor', 'bonusResist', 'regen']);
/** Does a tech make this unit fight better, rather than only see further, train faster or hit buildings harder? */
const helpsFight = (t: Tech, u: Unit) => t.effects.some((e) => aims(e, u) && (IN_A_FIGHT.has(e.stat) || (e.stat === 'attack' && (e.cls === 'melee' || e.cls === 'pierce'))));
/** The common techs that would help a unit and its civ cannot research. */
export const lacks = (u: Unit, civ: string, age: Phase): Tech[] => techsFor(u, undefined, age).filter((t) => t.kind === 'common' && !hasCiv(t, civ) && helpsFight(t, u));

function phaseOf(you: Civ, opp: Civ, age: Phase): PhasePlan {
  const mine = chooseArmy(you, opp, age), theirs = chooseArmy(opp, you, age), foes = expected(opp, age);
  const reason = (f: Fighter, i: number): string => {
    if (i === 1) {
      const answer = answerTo(mine[0], opp, age);
      if (efficiency(f, answer) > 1.1) return `Covers your ${plural(mine[0].u)} against their ${plural(answer.u)}: ${explain(f, answer)}.`;
    }
    const target = best([...foes, ...theirs], (o) => efficiency(f, o))!;
    const beats = efficiency(f, target) > 1.1 ? `Beats their ${plural(target.u)}: ${explain(f, target)}.` : '';
    const lead = ahead(f, age);
    const own = f.u.kind === 'unique' ? 'Your unique unit.' : lead > 0.06 ? `Your ${plural(f.u)} are about ${pct(lead)} better value than the plain ones.` : '';
    return [own, beats].filter(Boolean).join(' ') || 'The best all-round trade you have into their likely army.';
  };
  const army = mine.map((f, i) => ({ f, share: SHARES[mine.length][i], role: ['Main army', 'Cover', 'Support'][i], reason: reason(f, i) }));
  const threats: Threat[] = [];
  for (const m of mine) {
    const t = answerTo(m, opp, age, threats.map((x) => x.f));
    if (t && efficiency(t, m) > 1.12) threats.push({ f: t, vs: m, reason: explain(t, m), value: efficiency(t, m) });
  }
  const also = pool(you.id, age).filter((f) => !mine.includes(f) && against(f, foes) > 0.1).sort((a, b) => against(b, foes) - against(a, foes)).slice(0, 4);
  const helps = new Map<Tech, number>();
  mine.forEach((f, i) => techsFor(f.u, you.id, age).filter((t) => ageFor(t, you.id) === age && helpsFight(t, f.u)).forEach((t) => helps.set(t, (helps.get(t) ?? 0) + SHARES[mine.length][i])));
  const upgrades = [...helps].sort((a, b) => b[1] - a[1]).map(([t]) => t).slice(0, 7);
  return { army, expected: foes, threats, also, upgrades, edge: tradeOf(mine, theirs) };
}

const names = (p: PhasePlan, n = 2) => join(p.army.slice(0, n).map((a) => plural(a.f.u)));
const techNames = (ts: Tech[], n = 3) => join(ts.slice(0, n).map((t) => t.name));
const placeOf = (f: Fighter) => buildingById.get(trainedAtFor(f.u, f.civ)[0]?.building ?? f.u.building)?.name ?? 'Castle';

function chooseOpening(opp: Civ, e: Record<Phase, number>): { opening: Opening; why: string } {
  const say = (a: Phase) => (e[a] > 0.04 ? `your ${PHASE_NAMES[a]} army trades about ${pct(e[a])} better` : e[a] < -0.04 ? `their ${PHASE_NAMES[a]} army trades about ${pct(e[a])} better` : `the ${PHASE_NAMES[a]} is close to even`);
  let opening: Opening = 'solid';
  if (e[2] > 0.08 && e[2] >= e[3] - 0.1) opening = 'feudal';
  else if (e[3] > 0.06) opening = 'castle';
  else if (e[4] > 0.05) opening = 'imperial';
  else if (e[2] > 0.08) opening = 'feudal';
  const order: Phase[] = opening === 'feudal' ? [2, 3] : opening === 'castle' ? [3, 2] : opening === 'imperial' ? [4, 2] : [2, 3, 4];
  const extra = opening === 'solid' && Math.min(e[2], e[3], e[4]) < -0.08 ? `, so fight near your own Town Center and towers until your upgrades are done: the ${opp.name} win an even trade` : '';
  return { opening, why: `${join(order.map(say))}${extra}.`.replace(/^./, (c) => c.toUpperCase()) };
}

type Base = Pick<MatchupResult, 'you' | 'opp' | 'phases' | 'opening' | 'breakers' | 'noGold'>;
function makePlan({ you, opp, phases: P, opening, breakers, noGold }: Base): MatchupResult['plan'] {
  const main2 = P[2].army[0].f, foe2 = P[2].expected[0], foe3 = P[3].expected[0];
  const home = placeOf(main2);
  const early = opening === 'feudal';
  const steps = [{
    phase: 'Dark Age',
    text: early
      ? `Go up fast. ${home === 'Barracks' ? 'Your Barracks is the building you need, so place it on the way up' : `Build a Barracks on the way up, then the ${home} as soon as you arrive`}.`
      : `Keep the Town Center working and wall the open sides. Scout for their ${placeOf(foe2)}: it tells you that ${plural(foe2.u)} are coming.`,
  }, {
    phase: 'Feudal Age',
    text: early
      ? `Make ${names(P[2])} and go for their wood and gold lines. Research ${techNames(P[2].upgrades, 2)} early and keep producing.`
      : `Make only as many ${names(P[2])} as you need to be safe${P[2].upgrades[0] ? `, with ${P[2].upgrades[0].name}` : ''}, and save for the Castle Age.`,
  }];
  const from = P[3].army.map((a) => a.f.u.upgradeFrom).find((u) => u && P[2].army.some((a) => a.f.u.id === u.unit));
  const old = from && unitById.get(from.unit);
  const unique = you.uniqueTechs.map((u) => techById.get(u.id)).filter((t): t is Tech => !!t);
  const helped = (age: Phase) => unique.find((t) => ageFor(t, you.id) === age && P[age].army.some((a) => techsFor(a.f.u, you.id, age).includes(t)));
  const s3 = helped(3), s4 = helped(4);
  const top3 = P[3].upgrades.filter((t) => t !== s3), top4 = P[4].upgrades.filter((t) => t !== s4);
  steps.push({
    phase: 'Castle Age',
    text: [
      `${opening === 'castle' ? 'This is your moment. Mass' : opening === 'imperial' ? 'Hold with' : 'Build'} ${names(P[3])}${old ? `, and upgrade your ${plural(old)} on arrival` : ''}.`,
      top3.length ? `Research ${techNames(top3)}.` : '',
      s3 ? `${s3.name}, from the Castle, helps this army.` : '',
      `Expect ${plural(foe3.u)} from the ${opp.name}.`,
    ].filter(Boolean).join(' '),
  });
  const walls = breakers.filter((b) => b.age === 4).slice(0, 2).map((b) => plural(b.u));
  steps.push({
    phase: 'Imperial Age',
    text: [
      `Build around ${names(P[4], 3)}.`,
      top4.length ? `Research ${techNames(top4)}.` : '',
      s4 ? `Add ${s4.name} from the Castle.` : '',
      walls.length ? `Bring ${join(walls)} for their buildings.` : '',
      noGold.length ? `When gold runs out, switch to ${join(noGold.slice(0, 2).map((f) => plural(f.u)))}.` : '',
    ].filter(Boolean).join(' '),
  });
  return steps;
}

/** Holes in a roster, read from what the tech tree crosses out. */
function gaps(civ: Civ, them: boolean, core: Fighter[]): string[] {
  const has = (id: string) => civ.units.includes(id);
  const P = pool(civ.id, 4).map((f) => f.u);
  const who = them ? 'They' : 'You', out: string[] = [];
  // What they lack for the units they build around comes first: it matters in every fight.
  for (const f of core) {
    const no = lacks(f.u, civ.id, 4);
    if (no.length) out.push(`${them ? 'Their' : 'Your'} ${plural(f.u)} go without ${join(no.slice(0, 3).map((t) => t.name))}.`);
  }
  const cav = P.filter((u) => categoryOf(u) === 'cavalry');
  if (!cav.length) out.push(`${who} have no cavalry: archers, siege and villagers away from home are safer against ${them ? 'them' : 'you'}.`);
  else if (!cav.some((u) => (u.cost.gold ?? 0) > 0)) out.push(`${who} have no heavy cavalry.`);
  if (!has('halberdier')) out.push(`${who} have no Halberdiers${has('pikeman') ? ', only Pikemen' : ''}: ${them ? 'your' : 'their'} cavalry lasts longer in the Imperial Age.`);
  if (!has('arbalester') && !P.some((u) => u.kind === 'unique' && categoryOf(u) === 'archer')) out.push(`${who} have no Arbalesters: ${them ? 'their' : 'your'} foot archers fade in the Imperial Age.`);
  if (cav.length && !P.some((u) => u.line === 'scout-cavalry' && u.age === 4)) out.push(`${who} have no Hussars: fewer cheap raids once gold is gone.`);
  if (!has('bombard-cannon') && !has('houfnice')) out.push(`${who} have no Bombard Cannons.`);
  return out.slice(0, 6);
}

function edges(me: Civ, foe: Civ, P: Record<Phase, PhasePlan>, yours: boolean): string[] {
  const own = yours ? 'Your' : 'Their', other = yours ? 'their' : 'your', out: string[] = [];
  for (const a of PHASES) if ((yours ? 1 : -1) * P[a].edge > 0.05) out.push(`${own} ${PHASE_NAMES[a]} army trades about ${pct(P[a].edge)} better for the same resources.`);
  const foes = expected(foe, 4);
  const hit = best(pool(me.id, 4), (f) => against(f, foes) + 0.2 * leaning(f, me, 4));
  const target = hit && best(foes, (o) => efficiency(hit, o));
  if (hit && target && efficiency(hit, target) > 1.15) out.push(`${own} ${plural(hit.u)} beat ${other} ${plural(target.u)}: ${explain(hit, target)}.`);
  const tops = pool(me.id, 4).filter((f) => !isSiege(f) && f.u.kind !== 'unique').map((f) => ({ f, v: ahead(f, 4) })).filter((x) => x.v > 0.06).sort((a, b) => b.v - a.v).slice(0, 2);
  for (const { f, v } of tops) out.push(`${own} ${plural(f.u)} are about ${pct(v)} better value than the plain ones, thanks to bonuses.`);
  const uniques = me.uniqueUnits.map((id) => unitById.get(id)!).filter((u) => !['hero', 'naval'].includes(categoryOf(u)));
  for (const u of uniques.slice(0, 2)) out.push(`${own} unique ${u.name}${u.strongVs ? ` is strong against ${u.strongVs}` : ` comes from the ${buildingById.get(u.building)?.name ?? 'Castle'}`}.`);
  return out;
}

export function analyzeMatchup(youId: string, oppId: string): MatchupResult | null {
  const you = civById.get(youId), opp = civById.get(oppId);
  if (!you || !opp) return null;
  const phases = { 2: phaseOf(you, opp, 2), 3: phaseOf(you, opp, 3), 4: phaseOf(you, opp, 4) };
  const e = { 2: phases[2].edge, 3: phases[3].edge, 4: phases[4].edge };
  const { opening, why } = chooseOpening(opp, e);
  const favor = Math.tanh((0.3 * e[2] + 0.4 * e[3] + 0.3 * e[4]) * 1.6);
  const size = Math.abs(favor);
  const word = favor > 0 ? 'favoured' : 'unfavoured';
  const favorLabel = size < 0.07 ? 'Even' : size < 0.22 ? `Slightly ${word}` : word.replace(/^./, (c) => c.toUpperCase());

  const foes4 = expected(opp, 4);
  const cheap = (f: Fighter) => against(f, foes4) + 0.5 * general(f, 4);
  const noGold = pool(you.id, 4).filter((f) => !f.s.cost.gold).sort((a, b) => cheap(b) - cheap(a)).slice(0, 3);
  const breakers = you.units.map((id) => unitById.get(id)!)
    .filter((u) => (u.tags.includes('ram') && u.id !== 'siege-tower') || ['bombard-cannon', 'houfnice', 'mounted-trebuchet'].includes(u.id))
    .map((u) => ({ u, age: Math.max(3, ageFor(u, you.id)) as Phase }))
    .filter(({ u, age }) => !u.upgradesTo.some((n) => you.units.includes(n) && ageFor(unitById.get(n)!, you.id) <= age))
    .sort((a, b) => a.age - b.age || Number(b.u.id === 'trebuchet') - Number(a.u.id === 'trebuchet'));

  const lead = phases[3].expected[0].u;
  const watch = `The ${opp.name} lean on ${join(phases[3].expected.map((f) => plural(f.u)))} in the Castle Age and ${join(foes4.map((f) => plural(f.u)))} in the Imperial Age.`
    + (/monk/i.test(lead.weakVs ?? '') ? ` Monks also answer ${plural(lead)}; these numbers leave conversion out.` : '');

  const base: Base = { you, opp, phases, opening, breakers, noGold };
  return {
    ...base, favor, favorLabel, openingWhy: why, watch, plan: makePlan(base),
    yourAdvantages: edges(you, opp, phases, true), oppAdvantages: edges(opp, you, phases, false),
    yourWeaknesses: gaps(you, false, expected(you, 4)), oppWeaknesses: gaps(opp, true, foes4),
  };
}

export interface MatrixData { mine: Fighter[]; theirs: Fighter[]; values: number[][]; picked: Set<string> }
/** Unit against unit at an age: the units this matchup turns on, or everything both civs can field. */
export function matrixOf(r: MatchupResult, age: Phase, all: boolean): MatrixData {
  const P = r.phases[age];
  const theirs = [...new Set([...P.expected, ...chooseArmy(r.opp, r.you, age), ...P.threats.map((t) => t.f)])];
  const mine = [...new Set([...P.army.map((a) => a.f), ...P.also])];
  const picked = new Set([...P.army.map((a) => a.f.key), ...theirs.map((f) => f.key)]);
  const sort = (fs: Fighter[]) => [...fs].sort((a, b) => Number(picked.has(b.key)) - Number(picked.has(a.key)) || categoryOf(a.u).localeCompare(categoryOf(b.u)));
  const rows = all ? sort(pool(r.you.id, age)) : mine, cols = all ? sort(pool(r.opp.id, age)) : theirs;
  return { mine: rows, theirs: cols, picked, values: rows.map((a) => cols.map((b) => efficiency(a, b))) };
}
