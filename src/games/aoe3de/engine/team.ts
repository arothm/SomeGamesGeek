// Team games (2v2 to 4v4): one plan, army and deck for you, built against the whole enemy team and
// next to your allies' armies, plus each player's role and who on your team answers each enemy unit.
import { civById } from '../data';
import { OPENINGS, profileById, type CivProfile, type Opening } from '../profiles';
import type { Civ, Unit } from '../types';
import { isTeamCard } from '../cards';
import { efficiency, explain, roleOf } from './counters';
import { buildDeck, pluralUnit, type Deck } from './deck';
import {
  analyzeMatchup, chooseOpening, core, makePlan, pickArmyVs, pool,
  type ArmyPick, type MatrixData, type PlanStep,
} from './matchup';

export type TeamRole = 'pressure' | 'raider' | 'frontline' | 'boomer';

export const TEAM_ROLES: Record<TeamRole, { name: string; advice: string }> = {
  pressure: { name: 'Early pressure', advice: 'Hit early with your Commerce Age army so the enemy can not boom freely while your allies set up.' },
  raider: { name: 'Raids and map control', advice: 'Raid villagers and hold the map with your fast units; pull enemy armies away from the main fight.' },
  frontline: { name: 'Frontline army', advice: 'Hold the front in the Fortress Age: your army takes the big trades while your allies add damage around it.' },
  boomer: { name: 'Boom and late game', advice: 'Boom behind your allies and take over the late game with the biggest economy on your team.' },
};

export interface TeamMember {
  civ: Civ;
  p: CivProfile;
  army: { age2: ArmyPick[]; age3: ArmyPick[] };
  role: TeamRole;
  roleWhy: string;
  /** The player in the same slot on the other team. */
  facing: Civ;
}

export interface Coverage {
  /** An enemy army unit and the enemies who field it. */
  unit: Unit;
  owners: Civ[];
  /** The best answers on your team, best first (empty: nobody trades well into it). */
  answers: { who: Civ; unit: Unit; value: number; why: string }[];
}

export interface TeamResult {
  size: number;
  /** You first, then your allies. */
  team: TeamMember[];
  enemies: TeamMember[];
  favor: number;
  favorLabel: string;
  opening: Opening;
  openingName: string;
  openingWhy: string;
  plan: PlanStep[];
  threats: { unit: Unit; owners: Civ[]; vs: Unit; reason: string }[];
  coverage: Coverage[];
  teamAdvantages: string[];
  enemyAdvantages: string[];
  deck: Deck;
  teamCards: number;
  matrix: MatrixData;
}

const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const uniq = (us: Unit[]) => [...new Map(us.map((u) => [u.id, u])).values()];

/** Which players field a unit (for "their Cuirassier (French)"). */
function ownersOf(members: { civ: Civ; units: Unit[] }[]) {
  const m = new Map<string, Civ[]>();
  for (const { civ, units } of members) for (const u of units) {
    const l = m.get(u.id) ?? [];
    if (!l.includes(civ)) l.push(civ);
    m.set(u.id, l);
  }
  return m;
}

/** Each player's role, chosen from our 1–5 profile ratings so that teammates take different jobs. */
function assignRoles(ps: CivProfile[]): { role: TeamRole; why: string }[] {
  const score: Record<TeamRole, (p: CivProfile) => number> = {
    pressure: (p) => 2 * p.power[0] + 0.5 * p.mobility,
    raider: (p) => 2 * p.mobility + 0.5 * p.power[0],
    frontline: (p) => 2 * p.power[1] + 0.5 * p.power[2],
    boomer: (p) => p.eco + 1.5 * p.power[2],
  };
  const why: Record<TeamRole, (p: CivProfile) => string> = {
    pressure: (p) => `Commerce Age army ${p.power[0]} of 5 on our power scale`,
    raider: (p) => `mobility ${p.mobility} of 5 on our scale`,
    frontline: (p) => `Fortress Age army ${p.power[1]} of 5 on our power scale`,
    boomer: (p) => `economy ${p.eco} of 5 and late game ${p.power[2]} of 5 on our scale`,
  };
  const roles = Object.keys(score) as TeamRole[];
  // Best fit relative to the team: a role goes to whoever is strongest at it compared with their own other options.
  const options = ps.flatMap((p, i) => roles.map((r) => ({ i, r, s: score[r](p) - Math.max(...roles.map((x) => score[x](p))) * 0.5 })));
  options.sort((a, b) => b.s - a.s);
  const out: ({ role: TeamRole; why: string } | undefined)[] = ps.map(() => undefined);
  const used = new Set<TeamRole>();
  for (const o of options) {
    if (out[o.i] || (used.has(o.r) && used.size < roles.length)) continue;
    out[o.i] = { role: o.r, why: why[o.r](ps[o.i]) };
    used.add(o.r);
  }
  return out.map((x) => x!);
}

/**
 * Builds the team analysis. `teamIds[0]` is you; players face the enemy in the same slot.
 * Returns null unless both teams have 2–4 known civs and the same number of players.
 */
export function analyzeTeam(teamIds: string[], enemyIds: string[]): TeamResult | null {
  if (teamIds.length < 2 || teamIds.length > 4 || teamIds.length !== enemyIds.length) return null;
  const civsOf = (idsIn: string[]) => idsIn.map((id) => ({ civ: civById.get(id), p: profileById[id] }));
  const mine = civsOf(teamIds), theirs = civsOf(enemyIds);
  if ([...mine, ...theirs].some((x) => !x.civ || !x.p)) return null;
  const T = mine as { civ: Civ; p: CivProfile }[];
  const E = theirs as { civ: Civ; p: CivProfile }[];

  // What each side fields: core units (as in the 1v1 advisor) and everything it can build.
  const side = (xs: { civ: Civ; p: CivProfile }[], phase: 2 | 3) => ({
    core: xs.flatMap((x) => core(x.p, phase)),
    pool: uniq(xs.flatMap((x) => pool(x.civ, x.p, phase))),
  });
  const enemyOwners = ownersOf(E.map((x) => ({ civ: x.civ, units: [...pool(x.civ, x.p, 3), ...core(x.p, 3)] })));
  const teamOwners = ownersOf(T.map((x) => ({ civ: x.civ, units: [...pool(x.civ, x.p, 3), ...core(x.p, 3)] })));
  const tag = (owners: Map<string, Civ[]>) => (u: Unit) => {
    const o = owners.get(u.id) ?? [];
    return `their ${u.name}${o.length ? ` (${list(o.map((c) => c.name))})` : ''}`;
  };

  const armyFor = (x: { civ: Civ; p: CivProfile }, vs: { civ: Civ; p: CivProfile }[], label: (u: Unit) => string, alliedRoles?: Set<string>) => ({
    age2: pickArmyVs(x.civ, x.p, side(vs, 2).core, side(vs, 2).pool, 2, { label, alliedRoles }),
    age3: pickArmyVs(x.civ, x.p, side(vs, 3).core, side(vs, 3).pool, 3, { label, alliedRoles }),
  });

  // Allies first; you then lean away from the unit roles your allies already mass.
  const allyArmies = T.slice(1).map((x) => armyFor(x, E, tag(enemyOwners)));
  const alliedRoles = new Set(allyArmies.map((a) => a.age3[0] && roleOf(a.age3[0].unit)).filter((r): r is NonNullable<typeof r> => !!r));
  const yourArmy = armyFor(T[0], E, tag(enemyOwners), alliedRoles);
  const enemyArmies = E.map((x) => armyFor(x, T, tag(teamOwners)));

  const teamRoles = assignRoles(T.map((x) => x.p));
  const enemyRoles = assignRoles(E.map((x) => x.p));
  const team: TeamMember[] = T.map((x, i) => ({
    civ: x.civ, p: x.p, army: i === 0 ? yourArmy : allyArmies[i - 1], role: teamRoles[i].role, roleWhy: teamRoles[i].why, facing: E[i].civ,
  }));
  const enemies: TeamMember[] = E.map((x, i) => ({
    civ: x.civ, p: x.p, army: enemyArmies[i], role: enemyRoles[i].role, roleWhy: enemyRoles[i].why, facing: T[i].civ,
  }));
  const you = team[0];
  const facing = E[0];

  // Overall edge: every player on your team against every enemy, from the 1v1 engine.
  let sum = 0, n = 0;
  for (const a of T) for (const b of E) {
    const r = analyzeMatchup(a.civ.id, b.civ.id);
    if (r) { sum += r.favor; n++; }
  }
  const favor = n ? sum / n : 0;
  const favorLabel = favor > 0.25 ? 'Favoured' : favor > 0.08 ? 'Slightly favoured' : favor < -0.25 ? 'Unfavoured' : favor < -0.08 ? 'Slightly unfavoured' : 'Even';

  // Opening: against the player across from you, adjusted for your role.
  const chosen = chooseOpening(you.p, facing.p);
  const opening = chosen.opening;
  const openingWhy = `against the ${facing.civ.name} across from you: ${chosen.why}`;

  // Deck: your army, plus TEAM cards that also help your allies' armies.
  const unitsOf = (m: TeamMember) => uniq([...m.army.age2, ...m.army.age3].map((p) => p.unit));
  const deck = buildDeck(you.p, opening, unitsOf(you), team.slice(1).map((a) => ({ name: a.civ.name, army: unitsOf(a) })));
  const teamCards = Object.values(deck.byAge).flat().filter((d) => isTeamCard(d.card)).length;

  // Plan: the 1v1 plan against your direct opponent, framed by your team role.
  const plan: PlanStep[] = [
    { phase: 'Your role', text: `${TEAM_ROLES[you.role].name}: ${TEAM_ROLES[you.role].advice}` },
    ...makePlan(facing.p, opening, you.army, deck, facing.civ),
  ];
  const allies = team.slice(1);
  if (allies.length) {
    plan.push({
      phase: 'Team',
      text: `${list(allies.map((a) => `The ${a.civ.name} (${TEAM_ROLES[a.role].name.toLowerCase()}) mass ${a.army.age3.map((p) => p.unit.name).join(' + ')}`)).replace(/, The /g, ', the ').replace(/ and The /g, ' and the ')}. ` +
        `Fight next to them: your ${you.army.age3.map((p) => p.unit.name).join(' + ')} adds what their armies lack.`,
    });
  }
  const earlyThreat = [...E].sort((a, b) => b.p.power[0] - a.p.power[0])[0];
  if (earlyThreat && earlyThreat.p.power[0] >= 4) {
    plan.push({ phase: 'Defend', text: `The ${earlyThreat.civ.name} are their strongest early army (${earlyThreat.p.power[0]} of 5 on our scale). Whoever they attack, the rest of your team moves in to help.` });
  }
  if (teamCards) {
    plan.push({ phase: 'Cards', text: `Your deck has ${teamCards} TEAM card${teamCards > 1 ? 's' : ''}: their bonuses also apply to your allies, so send them early.` });
  }

  // Their best answers to your Fortress Age army.
  const enemyPool3 = side(E, 3).pool;
  const threats = you.army.age3
    .map((p) => {
      const t = [...enemyPool3].sort((a, b) => efficiency(b, p.unit).value - efficiency(a, p.unit).value)[0];
      return t && efficiency(t, p.unit).value > 1.1 ? { unit: t, owners: enemyOwners.get(t.id) ?? [], vs: p.unit, reason: explain(t, p.unit) } : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .filter((x, i, arr) => arr.findIndex((y) => y.unit.id === x.unit.id) === i);

  // Each enemy army unit and who on your team trades well into it.
  const enemyUnits = uniq(enemies.flatMap((e) => e.army.age3.map((p) => p.unit)));
  const coverage: Coverage[] = enemyUnits.map((u) => {
    const answers = team
      .flatMap((m) => m.army.age3.map((p) => ({ who: m.civ, unit: p.unit, value: efficiency(p.unit, u).value })))
      .filter((a) => a.value > 1.1)
      .sort((a, b) => b.value - a.value)
      .filter((a, i, arr) => arr.findIndex((b) => b.who === a.who) === i)
      .slice(0, 2)
      .map((a) => ({ ...a, why: explain(a.unit, u) }));
    return { unit: u, owners: enemies.filter((e) => e.army.age3.some((p) => p.unit.id === u.id)).map((e) => e.civ), answers };
  });

  // Team strengths, from the profiles' ratings added over all players.
  const phases = ['Commerce Age', 'Fortress Age', 'late game'];
  const total = (xs: { p: CivProfile }[], f: (p: CivProfile) => number) => xs.reduce((a, x) => a + f(x.p), 0);
  const teamAdvantages: string[] = [], enemyAdvantages: string[] = [];
  phases.forEach((ph, i) => {
    const a = total(T, (p) => p.power[i]), b = total(E, (p) => p.power[i]);
    if (a - b >= 2) teamAdvantages.push(`Stronger team in the ${ph} (${a} vs ${b}, adding up our 1–5 power scale for every player).`);
    if (b - a >= 2) enemyAdvantages.push(`Stronger team in the ${ph} (${b} vs ${a}, adding up our 1–5 power scale for every player).`);
  });
  const avg = (xs: { p: CivProfile }[], f: (p: CivProfile) => number) => total(xs, f) / xs.length;
  if (avg(T, (p) => p.eco) - avg(E, (p) => p.eco) >= 1) teamAdvantages.push('Better economies on average — a longer game favours your team.');
  if (avg(E, (p) => p.eco) - avg(T, (p) => p.eco) >= 1) enemyAdvantages.push('Better economies on average — do not let them boom for free.');
  if (avg(T, (p) => p.mobility) - avg(E, (p) => p.mobility) >= 1) teamAdvantages.push('More mobile armies — you can pick the fights and raid.');
  if (avg(E, (p) => p.mobility) - avg(T, (p) => p.mobility) >= 1) enemyAdvantages.push('More mobile armies — expect raids; keep villagers close to defenses.');
  for (const c of coverage) {
    const best = c.answers[0];
    if (best && best.value > 1.3) teamAdvantages.push(`${pluralUnit(best.unit.name)} (${best.who.name}) hard-counter their ${pluralUnit(c.unit.name)} (${best.why}).`);
  }
  const uncovered = coverage.filter((c) => !c.answers.length);
  for (const c of uncovered.slice(0, 2)) {
    enemyAdvantages.push(`Nobody on your team trades cost-efficiently into their ${c.unit.name} (${list(c.owners.map((o) => o.name))}).`);
  }
  for (const th of threats.slice(0, 2)) enemyAdvantages.push(`Their ${th.unit.name} (${list(th.owners.map((o) => o.name))}) counters your ${th.vs.name} (${th.reason}).`);

  const mineUnits = unitsOf(you);
  const theirUnits = uniq(enemies.flatMap((e) => [...e.army.age2, ...e.army.age3].map((p) => p.unit)));
  const matrix = { mine: mineUnits, theirs: theirUnits, values: mineUnits.map((m) => theirUnits.map((t) => efficiency(m, t).value)) };

  return {
    size: T.length, team, enemies, favor, favorLabel,
    opening, openingName: OPENINGS[opening].name, openingWhy, plan,
    threats, coverage, teamAdvantages, enemyAdvantages, deck, teamCards, matrix,
  };
}

