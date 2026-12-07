import { ageNumber, civById, unitAge, isLandMilitary, unitById } from '../data';
import { OPENINGS, profileById, type CivProfile, type Opening } from '../profiles';
import type { Civ, Unit } from '../types';
import { efficiency, explain, roleOf, ROLE_NAMES } from './counters';
import { buildDeck, pluralUnit, type Deck } from './deck';

export interface ArmyPick { unit: Unit; share: number; role: string; reason: string }
export interface PlanStep { phase: string; text: string }
export interface MatrixGrid { mine: Unit[]; theirs: Unit[]; values: number[][] }
/** The recommended armies, and `all`: every regular military unit up to the Fortress Age, recommended ones first. */
export interface MatrixData extends MatrixGrid { all: MatrixGrid }

const grid = (mine: Unit[], theirs: Unit[]): MatrixGrid => ({ mine, theirs, values: mine.map((m) => theirs.map((t) => efficiency(m, t).value)) });
const byId = (us: Unit[]) => [...new Map(us.map((u) => [u.id, u])).values()];
/** Matrix of the picked units, plus the same with every unit each side can build (picked first, so the table only grows). */
export function makeMatrix(mine: Unit[], theirs: Unit[], allMine: Unit[], allTheirs: Unit[]): MatrixData {
  return { ...grid(byId(mine), byId(theirs)), all: grid(byId([...mine, ...allMine]), byId([...theirs, ...allTheirs])) };
}

export interface MatchupResult {
  you: Civ;
  opp: Civ;
  youP: CivProfile;
  oppP: CivProfile;
  favor: number; // -1 … 1
  favorLabel: string;
  opening: Opening;
  openingName: string;
  openingWhy: string;
  plan: PlanStep[];
  army: { age2: ArmyPick[]; age3: ArmyPick[] };
  threats: { unit: Unit; vs: Unit; reason: string }[];
  yourAdvantages: string[];
  oppAdvantages: string[];
  oppWeaknesses: string[];
  watchOut: string;
  deck: Deck;
  matrix: MatrixData;
}

const ids = (list: string[]) => list.map((id) => unitById.get(id)).filter((u): u is Unit => !!u);

/** Units a civ can field by a given age: curated core + tech-tree land military. */
export function pool(civ: Civ, p: CivProfile, phase: 2 | 3): Unit[] {
  const curated = ids(phase === 2 ? p.army.age2 : [...p.army.age2, ...p.army.age3]);
  const tree = civ.units
    .map((id) => unitById.get(id))
    .filter((u): u is Unit => !!u && isLandMilitary(u) && isMainline(u) && (ageNumber(unitAge(u, civ.id)) ?? 9) <= phase);
  const out = new Map<string, Unit>();
  for (const u of [...curated, ...tree]) out.set(u.id, u);
  return [...out.values()];
}

/** Excludes situational units (outlaws, mercenaries, levies, allies) from automatic picks. */
const isMainline = (u: Unit) =>
  !u.types.some((t) => ['Outlaw', 'Mercenary', 'MercType2', 'Native warrior'].includes(t)) && !/^(levied|desert)-/.test(u.id);

export const core = (p: CivProfile, phase: 2 | 3) => ids(phase === 2 ? p.army.age2 : p.army.age3);

/** Average log-efficiency of unit c against a weighted composition. */
export function scoreVs(c: Unit, comp: Unit[]) {
  if (!comp.length) return 0;
  let s = 0, w = 0;
  comp.forEach((o, i) => {
    const wt = i === 0 ? 1.5 : 1;
    s += wt * Math.log(efficiency(c, o).value);
    w += wt;
  });
  return s / w;
}

export function bestTarget(c: Unit, comp: Unit[]) {
  return [...comp].sort((a, b) => efficiency(c, b).value - efficiency(c, a).value)[0];
}

function pickArmy(you: Civ, youP: CivProfile, opp: Civ, oppP: CivProfile, phase: 2 | 3): ArmyPick[] {
  return pickArmyVs(you, youP, core(oppP, phase), pool(opp, oppP, phase), phase);
}

export interface ArmyOptions {
  /** How a reason names an enemy unit (team games add whose it is). */
  label?: (u: Unit) => string;
  /** Unit roles your allies already mass: a little less weight on doubling them. */
  alliedRoles?: Set<string>;
}

/** Army for one player against an enemy core composition and the units the enemy can field. */
export function pickArmyVs(you: Civ, youP: CivProfile, enemy: Unit[], enemyPool: Unit[], phase: 2 | 3, opts: ArmyOptions = {}): ArmyPick[] {
  const label = opts.label ?? ((u: Unit) => `their ${u.name}`);
  const candidates = pool(you, youP, phase);
  const curated = new Set((phase === 2 ? youP.army.age2 : [...youP.army.age2, ...youP.army.age3]));
  const scored = candidates
    .map((u) => ({ u, s: scoreVs(u, enemy) + (curated.has(u.id) ? 0.25 : 0) - (opts.alliedRoles?.has(roleOf(u)) ? 0.15 : 0) }))
    .sort((a, b) => b.s - a.s);
  if (!scored.length) return [];
  const main = scored[0].u;

  // The enemy unit that best answers our main unit; support should beat it.
  const answer = [...enemyPool].sort((a, b) => efficiency(b, main).value - efficiency(a, main).value)[0];
  const support = scored
    .filter((x) => x.u.id !== main.id)
    .map((x) => ({
      u: x.u,
      s: 0.55 * x.s + 0.45 * Math.log(answer ? efficiency(x.u, answer).value : 1) - (roleOf(x.u) === roleOf(main) ? 0.35 : 0),
    }))
    .sort((a, b) => b.s - a.s)[0]?.u;

  const picks: ArmyPick[] = [];
  const reasonFor = (u: Unit, fallback: string) => {
    const t = bestTarget(u, enemy);
    return t && efficiency(u, t).value > 1.1 ? `Counters ${label(t)} (${explain(u, t)})` : fallback;
  };
  picks.push({ unit: main, share: 0, role: ROLE_NAMES[roleOf(main)], reason: reasonFor(main, 'Best all-round trade into their core army') });
  if (support) {
    picks.push({
      unit: support, share: 0, role: ROLE_NAMES[roleOf(support)],
      reason: answer && efficiency(support, answer).value > 1.1
        ? `Covers your ${pluralUnit(main.name)} against ${label(answer)} (${explain(support, answer)})`
        : reasonFor(support, 'Adds a second damage type so they can not hard-counter you'),
    });
  }
  if (phase === 3) {
    const used = new Set(picks.map((p) => p.unit.id));
    const roles = new Set(picks.map((p) => roleOf(p.unit)));
    const third = scored.find((x) => !used.has(x.u.id) && !roles.has(roleOf(x.u)) && x.s > -0.15);
    if (third) picks.push({ unit: third.u, share: 0, role: ROLE_NAMES[roleOf(third.u)], reason: reasonFor(third.u, 'Fills the remaining gap in your composition') });
  }
  const shares = picks.length === 3 ? [50, 30, 20] : picks.length === 2 ? [60, 40] : [100];
  picks.forEach((p, i) => (p.share = shares[i]));
  return picks;
}

export function chooseOpening(y: CivProfile, o: CivProfile): { opening: Opening; why: string } {
  const early = y.power[0] - o.power[0];
  const mid = y.power[1] - o.power[1];
  const late = y.power[2] - o.power[2];
  const score: Record<Opening, number> = {
    rush: 1.6 * early + (o.eco >= 5 ? 1 : 0) + (o.power[0] <= 2 ? 1.2 : 0) - (late >= 1 ? 0.6 : 0),
    raid: (y.mobility - 3) + (o.mobility <= 2 ? 0.8 : 0) + 0.5 * early,
    'semi-ff': 1 + (o.power[0] >= 4 ? 0.8 : 0) + 0.5 * mid,
    ff: late + 0.5 * mid + (o.power[0] <= 3 ? 1 : -1.5),
    boom: (y.eco - 3) + (o.power[0] <= 3 ? 0.8 : -2),
  };
  const bias = [1.2, 0.7, 0.3];
  let best: Opening = y.openings[0];
  let bestScore = -Infinity;
  y.openings.forEach((op, i) => {
    const s = score[op] + bias[i];
    if (s > bestScore) { bestScore = s; best = op; }
  });
  const oppName = civById.get(o.id)?.name ?? o.id;
  const reasons: string[] = [];
  if (best === 'rush' || best === 'raid') {
    if (early > 0) reasons.push(`you are stronger than the ${oppName} in the Commerce Age`);
    if (o.eco >= 5) reasons.push(`the ${oppName} want a long game with a big economy, so hit them before it pays off`);
    if (o.power[0] <= 2) reasons.push(`the ${oppName} have a weak early army`);
  } else {
    if (o.power[0] >= 4) reasons.push(`the ${oppName} are dangerous early, so a defensive start keeps you safe`);
    if (late > 0) reasons.push('your civ out-scales them later');
    if (mid > 0) reasons.push('your Fortress Age army is stronger');
  }
  if (!reasons.length) reasons.push('it is your civ’s most reliable opening in this matchup');
  return { opening: best, why: reasons.join('; ') + '.' };
}

export function makePlan(oppP: CivProfile, opening: Opening, army: MatchupResult['army'], deck: Deck, opp: Civ): PlanStep[] {
  const names = (picks: ArmyPick[]) => picks.map((p) => p.unit.name).join(' + ');
  const firstMil = (age: 2 | 3) => deck.byAge[age].find((d) => /Ships/.test(d.why))?.card.name;
  const firstEco = deck.byAge[1].find((d) => d.key)?.card.name ?? deck.byAge[1][0]?.card.name;
  const steps: PlanStep[] = [];
  const a2 = names(army.age2), a3 = names(army.age3);
  const ship2 = firstMil(2), ship3 = firstMil(3);
  switch (opening) {
    case 'rush':
      steps.push({ phase: 'Exploration', text: `Put villagers on food/hunts, ship ${firstEco ?? 'an economy card'} and click up to Commerce around 3:30–4:00.` });
      steps.push({ phase: 'Commerce', text: `Ship ${ship2 ?? 'your first military card'} and mass ${a2}. Move out around 5:00 and hit their villagers.` });
      steps.push({ phase: 'Pressure', text: `Keep shipping units every time a card is ready. Pull back if the fight turns bad, but don't stop producing.` });
      steps.push({ phase: 'Fortress', text: `Once the attack stalls or they turtle, age up and switch to ${a3}${ship3 ? ` (ship ${ship3})` : ''}.` });
      break;
    case 'raid':
      steps.push({ phase: 'Exploration', text: `Fast Commerce Age with ${firstEco ?? 'an economy card'} as your first shipment.` });
      steps.push({ phase: 'Commerce', text: `Ship ${ship2 ?? 'cavalry'} and raid villagers on the edges of the map (mines and wood lines) with your fastest units.` });
      steps.push({ phase: 'Commerce', text: `Back up your raiders with ${a2}. Retreat when the Town Center or their army arrives.` });
      steps.push({ phase: 'Fortress', text: `With the lead from raids, age up and play ${a3}.` });
      break;
    case 'semi-ff':
      steps.push({ phase: 'Exploration', text: `Standard boom: ship ${firstEco ?? 'an economy card'} and reach Commerce at ~4:00.` });
      steps.push({ phase: 'Commerce', text: `Ship ${ship2 ?? 'one military card'} and keep a small ${a2} army at home to block early pressure and hold map control.` });
      steps.push({ phase: 'Fortress', text: `Click up to Fortress around 8–9 min. Ship ${ship3 ?? 'your strongest unit card'} and build ${a3}.` });
      steps.push({ phase: 'Mid game', text: `Trade efficiently, keep teching upgrades, and push when your shipments line up.` });
      break;
    case 'ff':
      steps.push({ phase: 'Exploration', text: `Boom hard: ship ${firstEco ?? 'villagers'} and age up quickly.` });
      steps.push({ phase: 'Commerce', text: `Ship economy cards and only a few units; defend with the Town Center and wait for the Fortress Age (aim for ~7 min).` });
      steps.push({ phase: 'Fortress', text: `Ship ${ship3 ?? 'a big unit card'} right away and build ${a3}. Your power spike comes now.` });
      steps.push({ phase: 'Mid game', text: `Use the stronger army to take map control and trade efficiently.` });
      break;
    case 'boom':
      steps.push({ phase: 'Exploration', text: `Keep villager production nonstop and ship ${firstEco ?? 'economy cards'}.` });
      steps.push({ phase: 'Commerce', text: `Ship more eco cards and keep a few ${army.age2[0]?.unit.name ?? 'units'} plus the Town Center for defense.` });
      steps.push({ phase: 'Fortress', text: `Turn the bigger economy into ${a3} and out-produce them.` });
      break;
  }
  if (oppP.power[0] >= 4 && opening !== 'rush') {
    steps.splice(2, 0, { phase: 'Defend', text: `${opp.name} pressure usually lands around 5–6 min. Keep villagers close and use the Town Center plus ${army.age2[0]?.unit.name ?? 'your army'} to hold.` });
  }
  return steps;
}

export function analyzeMatchup(youId: string, oppId: string): MatchupResult | null {
  const you = civById.get(youId), opp = civById.get(oppId);
  const youP = profileById[youId], oppP = profileById[oppId];
  if (!you || !opp || !youP || !oppP) return null;

  const { opening, why } = chooseOpening(youP, oppP);
  const army = { age2: pickArmy(you, youP, opp, oppP, 2), age3: pickArmy(you, youP, opp, oppP, 3) };

  // Their best answers to your composition.
  const enemyPool = pool(opp, oppP, 3);
  const threats = army.age3
    .map((p) => {
      const t = [...enemyPool].sort((a, b) => efficiency(b, p.unit).value - efficiency(a, p.unit).value)[0];
      return t && efficiency(t, p.unit).value > 1.1 ? { unit: t, vs: p.unit, reason: explain(t, p.unit) } : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .filter((x, i, arr) => arr.findIndex((y) => y.unit.id === x.unit.id) === i);

  // Overall army edge: my picks vs their core, theirs vs mine.
  const myComp = army.age3.map((p) => p.unit);
  const theirComp = core(oppP, 3);
  const theirPicks = pickArmy(opp, oppP, you, youP, 3).map((p) => p.unit);
  const edge = myComp.length && theirPicks.length
    ? myComp.reduce((a, u) => a + scoreVs(u, theirPicks), 0) / myComp.length -
      theirPicks.reduce((a, u) => a + scoreVs(u, myComp), 0) / theirPicks.length
    : 0;
  const powerDiff = (youP.power.reduce((a, b) => a + b, 0) - oppP.power.reduce((a, b) => a + b, 0)) / 6;
  const favor = Math.max(-1, Math.min(1, 0.6 * Math.tanh(edge * 1.5) + 0.4 * Math.tanh(powerDiff * 2)));
  const favorLabel = favor > 0.25 ? 'Favoured' : favor > 0.08 ? 'Slightly favoured' : favor < -0.25 ? 'Unfavoured' : favor < -0.08 ? 'Slightly unfavoured' : 'Even';

  const phases = ['Commerce Age', 'Fortress Age', 'late game'];
  const yourAdvantages = [...youP.strengths.slice(0, 2)];
  const oppAdvantages = [...oppP.strengths.slice(0, 2)];
  youP.power.forEach((v, i) => {
    const d = v - oppP.power[i];
    if (d >= 1) yourAdvantages.push(`Stronger in the ${phases[i]} (${v} vs ${oppP.power[i]} on our power scale).`);
    if (d <= -1) oppAdvantages.push(`Stronger in the ${phases[i]} (${oppP.power[i]} vs ${v} on our power scale).`);
  });
  if (youP.mobility - oppP.mobility >= 2) yourAdvantages.push('Much more mobile army — you can pick your fights and raid.');
  if (oppP.mobility - youP.mobility >= 2) oppAdvantages.push('More mobile army — expect raids; keep villagers close to defenses.');
  if (youP.eco - oppP.eco >= 1) yourAdvantages.push('Better economy — the longer the game, the more it helps you.');
  if (oppP.eco - youP.eco >= 1) oppAdvantages.push('Better economy — don’t let them boom for free.');
  const main = army.age3[0];
  if (main) {
    const t = bestTarget(main.unit, theirComp);
    if (t && efficiency(main.unit, t).value > 1.2) yourAdvantages.push(`Your ${main.unit.name} hard-counters their ${t.name} (${explain(main.unit, t)}).`);
  }
  for (const th of threats.slice(0, 2)) oppAdvantages.push(`Their ${th.unit.name} counters your ${th.vs.name} (${th.reason}).`);

  const oppWeaknesses = [...oppP.weaknesses];
  // Roles the opponent has no efficient answer to.
  for (const p of army.age3) {
    const best = Math.max(...enemyPool.map((e) => efficiency(e, p.unit).value), 0);
    if (best < 1.05) oppWeaknesses.push(`No cost-efficient answer to your ${p.unit.name} (${ROLE_NAMES[roleOf(p.unit)].toLowerCase()}).`);
  }

  const deckUnits = [...army.age2, ...army.age3].map((p) => p.unit);
  const deck = buildDeck(youP, opening, deckUnits);
  const plan = makePlan(oppP, opening, army, deck, opp);

  const matrix = makeMatrix(
    [...army.age2, ...army.age3].map((p) => p.unit), [...core(oppP, 2), ...core(oppP, 3)],
    pool(you, youP, 3), pool(opp, oppP, 3),
  );

  return {
    you, opp, youP, oppP, favor, favorLabel,
    opening, openingName: OPENINGS[opening].name, openingWhy: why,
    plan, army, threats, yourAdvantages, oppAdvantages, oppWeaknesses,
    watchOut: oppP.gameplan, deck, matrix,
  };
}
