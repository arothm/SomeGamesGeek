// Champion against champion in a lane: who is favoured and why, how to play it, and a build that answers the opponent. Worked out
// from kits, stats and ranges only. Symmetric by construction: favourOf(a, b, lane) === -favourOf(b, a, lane).
import { CC_LABEL, championsIn, statAt, type Champion, type Lane } from '../data';
import { ARCHETYPE_LABEL, ab, isBurster, isSquishy, isTanky, kitOf, list, toughness, tradeDamage, type AbilityTraits, type Archetype, type Kit } from './kit';
import { buildFor, type BuildPlan } from './build';
import { bigHealer, ult } from './items';

export interface Point { text: string; weight: number }
export interface Threat { a: AbilityTraits; tags: string[]; advice: string }
export interface PhaseRow { label: string; levels: string; you: number; opp: number; note: string }
export interface StatRow { label: string; you: number; opp: number; digits?: number }
export interface Matchup {
  you: Champion; opp: Champion; me: Kit; op: Kit; lane: Lane;
  /** -1 to 1, positive favours you. */
  score: number;
  verdict: { label: string; tone: 'up' | 'down' | 'even' };
  headline: string;
  yourEdges: Point[]; theirEdges: Point[];
  weaknesses: { text: string; exploit: string }[];
  threats: Threat[];
  plan: { phase: string; text: string }[];
  phases: PhaseRow[];
  /** Share of the other's health one full trade takes, without items, by level (index 0 = level 1). */
  trade: { you: number[]; opp: number[] };
  build: BuildPlan;
}

/** Ways of playing that tend to beat others: who can reach, outlast or outrange whom. */
const BEATS: Partial<Record<Archetype, Archetype[]>> = {
  assassin: ['marksman', 'artillery', 'burst', 'enchanter', 'specialist'], diver: ['marksman', 'artillery', 'enchanter'], artillery: ['juggernaut', 'battlemage', 'tank'],
  marksman: ['juggernaut', 'tank'], battlemage: ['juggernaut', 'tank'], burst: ['artillery', 'marksman', 'enchanter'], skirmisher: ['tank', 'juggernaut'], juggernaut: ['tank', 'diver'],
  tank: ['assassin'], catcher: ['enchanter', 'marksman'], enchanter: ['catcher'],
};
const counter = (a: Archetype, b: Archetype) => (BEATS[a]?.includes(b) ? 1 : 0) - (BEATS[b]?.includes(a) ? 1 : 0);
const clamp = (x: number, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, x));

/** One trade as a share of the other's health at a level, from base stats and base ability damage. */
export const tradeShare = (a: Kit, b: Kit, level: number) => tradeDamage(a, level) / toughness(b, level, a.damageType);
const duel = (a: Kit, b: Kit, level: number) => clamp(Math.log(tradeShare(a, b, level) / tradeShare(b, a, level)), -1.2, 1.2);
/** How well a melee champion gets to a ranged one: dashes and crowd control that isn't the ultimate. */
const reachable = (k: Kit) => Math.min(1, k.dashes.filter((a) => a.ability.key !== 'R').length * 0.4 + (k.hardCC.some((a) => a.ability.key !== 'R') ? 0.2 : 0));
function rangeEdge(a: Kit, b: Kit) {
  const raw = clamp((a.range - b.range) / 400);
  const behind = raw > 0 ? b : a;
  return raw * (1 - reachable(behind) * 0.55);
}
const pokeOf = (k: Kit) => Math.min(k.poke?.reach ?? 0, 1300) / 1300;
const ccOf = (k: Kit) => Math.min(3, k.hardCC.filter((a) => a.ability.key !== 'R').length + (k.hardCC.length ? 0.6 : 0)) / 3;
const moveOf = (k: Kit) => Math.min(3, k.dashes.length + k.evades.length * 0.4) / 3;
const lastOf = (k: Kit) => Math.min(3, k.heals.filter((a) => a.ability.key !== 'P').length + k.shields.length * 0.6) / 3;

/** What counts in each lane. */
const WEIGHTS: Record<Lane, { duel: number; range: number; poke: number; cc: number; move: number; last: number; early: number; mid: number; late: number; cls: number }> = {
  Top: { duel: 0.3, range: 0.16, poke: 0.05, cc: 0.08, move: 0.08, last: 0.12, early: 0.5, mid: 0.3, late: 0.25, cls: 0.07 },
  Mid: { duel: 0.22, range: 0.14, poke: 0.12, cc: 0.1, move: 0.12, last: 0.08, early: 0.45, mid: 0.35, late: 0.3, cls: 0.08 },
  Jungle: { duel: 0.3, range: 0.04, poke: 0, cc: 0.12, move: 0.14, last: 0.1, early: 0.5, mid: 0.4, late: 0.25, cls: 0.06 },
  Bot: { duel: 0.2, range: 0.2, poke: 0.1, cc: 0.06, move: 0.08, last: 0.06, early: 0.45, mid: 0.3, late: 0.4, cls: 0.05 },
  Support: { duel: 0.08, range: 0.12, poke: 0.12, cc: 0.18, move: 0.08, last: 0.14, early: 0.35, mid: 0.3, late: 0.25, cls: 0.1 },
};

export function favourOf(you: Champion, opp: Champion, lane: Lane): number {
  const a = kitOf(you), b = kitOf(opp), w = WEIGHTS[lane];
  const s = (duel(a, b, 3) * 0.6 + duel(a, b, 9) * 0.4) * w.duel + rangeEdge(a, b) * w.range + (pokeOf(a) - pokeOf(b)) * w.poke + (ccOf(a) - ccOf(b)) * w.cc
    + (moveOf(a) - moveOf(b)) * w.move + (lastOf(a) - lastOf(b)) * w.last + (a.curve.early - b.curve.early) * w.early + (a.curve.mid - b.curve.mid) * w.mid
    + (a.curve.late - b.curve.late) * w.late + counter(a.archetype, b.archetype) * w.cls;
  return clamp(s * 1.25);
}

export function verdictOf(score: number): Matchup['verdict'] {
  return score > 0.16 ? { label: 'Favoured', tone: 'up' } : score > 0.05 ? { label: 'Slightly favoured', tone: 'up' }
    : score < -0.16 ? { label: 'Unfavoured', tone: 'down' } : score < -0.05 ? { label: 'Slightly unfavoured', tone: 'down' } : { label: 'Even', tone: 'even' };
}

const ccName = (t: AbilityTraits) => list(t.hardCC.map((c) => CC_LABEL[c].toLowerCase().replace(' or displacement', '')));
const secs = (t: AbilityTraits) => (t.cooldown ? `${t.cooldown} seconds` : 'a while');

/** What one side has over the other. Written to the reader ("you" is a), about the opponent ("you" is b), or about two champions. */
function edgesOf(a: Kit, b: Kit, lane: Lane, voice: 'you' | 'them' | 'names'): Point[] {
  const you = voice === 'you', out: Point[] = [], A = you ? 'You' : a.champ.name, B = voice === 'them' ? 'you' : b.champ.name, s = you ? '' : 's', say = (text: string, weight: number) => out.push({ text, weight });
  const sup = lane === 'Support', jungle = lane === 'Jungle';
  const re = rangeEdge(a, b), d3 = duel(a, b, 3), d9 = duel(a, b, 9);
  if (!jungle && a.range - b.range >= 100) say(re > 0.35 ? `${A} outrange${s} ${B}: ${a.range} against ${b.range}. Every last hit costs health.` : b.ranged ? `${A} attack${s} from ${a.range} range against ${b.range}: safer last hits and the first hit in a trade.` : `${A} attack${s} from ${a.range} range against ${b.range}, though ${b.dashes[0]?.name ?? b.hardCC[0]?.name ?? 'Flash'} can close the gap.`, 0.45 + re);
  if (a.poke && a.poke.reach - Math.max(b.poke?.reach ?? 0, b.range) >= 200 && !jungle) say(`${ab(a.poke)} hits from ${a.poke.reach} units, further than anything ${B} can answer with.`, 0.62);
  if (d3 > 0.12 && !sup) say(`${A} trade${s} better early. At level 3 a full round takes ${pct(tradeShare(a, b, 3))} of a health bar for ${pct(tradeShare(b, a, 3))} back.`, 0.5 + d3);
  else if (d9 > 0.15 && !sup) say(`${A} win${s} trades by level 9: ${pct(tradeShare(a, b, 9))} of a health bar for ${pct(tradeShare(b, a, 9))}.`, 0.45 + d9 * 0.6);
  if (a.curve.late - b.curve.late > 0.08) say(`${A} scale${s} better: ${a.champ.name} is ${a.champ.tags.includes('Hypercarry') ? 'a late-game carry' : 'stronger with a full build'}.`, 0.4 + (a.curve.late - b.curve.late));
  if (a.curve.mid - b.curve.mid > 0.08) say(`${A} hit${s} harder once ultimates and the first items are in.`, 0.38 + (a.curve.mid - b.curve.mid));
  if (a.dashes.length > b.dashes.length) say(`More ways to move: ${list(a.dashes.map(ab))}.`, 0.42 + (a.dashes.length - b.dashes.length) * 0.08);
  if (a.hardCC.length > b.hardCC.length) say(`More crowd control: ${list(a.hardCC.map(ab))}.`, (sup || jungle ? 0.6 : 0.44) + (a.hardCC.length - b.hardCC.length) * 0.06);
  if (lastOf(a) - lastOf(b) > 0.25) say(`${list([...new Set([...a.heals, ...a.shields])].filter((x) => x.ability.key !== 'P').slice(0, 3).map(ab))} ${sup ? 'win back lost trades for the lane' : 'win back health after a trade'}.`, 0.5);
  if (sup && a.helps.length && !b.helps.length) say(`Keeps the carry healthy with ${list(a.helps.slice(0, 2).map(ab))}.`, 0.48);
  if (a.evades.length && b.hardCC.length) say(`${list(a.evades.slice(0, 2).map(ab))} can dodge or shrug off ${b.hardCC[0].name}.`, 0.52);
  if (a.percentHealth && isTanky(b)) say(`${ab(a.percentHealth)} deals damage from the target's health, which hurts a tank most.`, 0.55);
  if (a.trueDamage && isTanky(b) && a.trueDamage !== a.percentHealth) say(`${ab(a.trueDamage)} deals true damage, which ignores armor and magic resist.`, 0.45);
  if (counter(a.archetype, b.archetype) > 0) say(`${ARCHETYPE_LABEL[a.archetype]} against ${ARCHETYPE_LABEL[b.archetype].toLowerCase()} is a good pairing: ${pairing(a, b)}`, 0.46);
  if (isTanky(a) && !isTanky(b) && !sup) say(`${A} can take far more damage in a long fight.`, 0.36);
  if (a.stealth && !b.stealth) say(`${ab(a.stealth)} hides ${you ? 'you' : a.champ.name}, so an attack can come from anywhere.`, 0.36);
  if (a.execute && isSquishy(b)) say(`${ab(a.execute)} hits harder the lower the target is.`, 0.34);
  if (!out.length) say(a.poke ? `${ab(a.poke)} is the best tool here: ${a.poke.reach} units of reach.` : `Steady trades with ${ab(a.abilities.find((x) => x.ability.key === 'Q')!)}.`, 0.2);
  return out.sort((x, y) => y.weight - x.weight).slice(0, 6);
}
const pct = (x: number) => `${Math.round(Math.min(1, x) * 100)}%`;
function pairing(a: Kit, b: Kit) {
  if (a.archetype === 'assassin' || a.archetype === 'diver') return 'one jump puts a fragile target in danger.';
  if (a.archetype === 'tank') return 'burst runs out before the health does.';
  if (a.archetype === 'artillery' || a.archetype === 'marksman') return 'damage lands long before contact.';
  if (a.archetype === 'catcher') return 'one hit on a fragile target can win the fight.';
  if (a.archetype === 'enchanter') return 'a heal or shield undoes a single pick.';
  return isTanky(b) ? 'long fights are where it wins.' : 'the combo beats a slower answer.';
}

/** The strongest reason one side is ahead, for lists of opponents. */
export const topReason = (a: Champion, b: Champion, lane: Lane) => edgesOf(kitOf(a), kitOf(b), lane, 'names')[0].text;

export interface Ranked { c: Champion; score: number; reason: string }
const rankCache = new Map<string, Ranked[]>();
/** Everyone who plays the lane, best opponents for this champion first. */
export function opponentsOf(c: Champion, lane: Lane): Ranked[] {
  const key = `${c.id}|${lane}`;
  let r = rankCache.get(key);
  if (!r) {
    r = championsIn(lane).filter((o) => o.id !== c.id).map((o) => ({ c: o, score: favourOf(c, o, lane) })).sort((x, y) => y.score - x.score)
      .map((x) => ({ ...x, reason: x.score >= 0 ? topReason(c, x.c, lane) : topReason(x.c, c, lane) }));
    rankCache.set(key, r);
  }
  return r;
}

export function analyze(you: Champion, opp: Champion, lane: Lane): Matchup {
  const me = kitOf(you), op = kitOf(opp), score = favourOf(you, opp, lane), verdict = verdictOf(score);
  const n = opp.name, jungle = lane === 'Jungle', sup = lane === 'Support';
  const early = me.curve.early - op.curve.early + duel(me, op, 3) * 0.25 + (jungle ? 0 : rangeEdge(me, op) * 0.15), mid = me.curve.mid - op.curve.mid, late = me.curve.late - op.curve.late;
  const reach = rangeEdge(me, op), myR = ult(me), opR = ult(op);
  const basicCC = op.hardCC.find((t) => t.ability.key !== 'R'), myCC = me.hardCC.find((t) => t.ability.key !== 'R'), myDash = me.dashes.find((t) => t.ability.key !== 'R');

  // The opponent's abilities that decide the matchup.
  const threats: Threat[] = op.abilities.filter((t) => t.ability.key !== 'P').map((t) => {
    const tags = [...t.hardCC.map((c) => CC_LABEL[c].replace(' or displacement', '')), ...(t.dash ? ['Dash'] : []), ...(t.evade ? ['Dodges'] : []), ...(t.stealth ? ['Stealth'] : []), ...(t.execute ? ['Finisher'] : [])];
    const R = t.ability.key === 'R';
    const wait = t.cooldown && t.cooldown >= 3 && !R ? ` Then you have ${secs(t)} at rank 1.` : '';
    const advice = t.hardCC.length && t.blockable ? `It stops at the first enemy hit: keep a minion between you.${wait}`
      : t.hardCC.length && t.reach && /^Location/.test(t.ability.targeting ?? '') ? `It lands on the ground (${t.reach} range): step out as soon as you see it.${wait}`
      : t.hardCC.length && t.skillshot && t.reach ? `It has to be aimed (${t.reach >= 20000 ? 'across the map' : `${t.reach} range`}): move sideways, never straight back.${wait}`
        : t.hardCC.length ? `There is no dodging it up close${t.reach ? ` (${t.reach} range)` : ''}: stay out of reach until it is used.${wait}`
          : t.dash && !R ? `How ${n} gets in or out. Trade right after it.${wait}`
            : t.stealth ? 'Keep a Control Ward near you and back off when they vanish.'
              : t.evade ? 'Wait for it before using your best ability.'
                : t.execute ? 'Leave the fight before your health gets low.'
                  : R ? opR.helpsAlly && !t.damaging ? `It can turn a lost fight around${t.cooldown ? `, once every ${t.cooldown} seconds at rank 1` : ''}. Fight again right after it.` : `The big one from level 6${t.cooldown && t.cooldown >= 20 ? `: ${t.cooldown} seconds of cooldown at rank 1` : ''}. Note when it was used.`
                    : !t.damaging ? (t.helpsAlly || t.heal ? `Undoes a trade. Hit again right after it is used.${wait}` : t.shield ? `Softens a trade. Wait until the shield is gone.${wait}` : `Makes ${n} stronger for a moment: step back until it ends.${wait}`)
                    : t.onHit && !t.reach ? `Adds to ${n}'s basic attacks: keep trades short.${wait}`
                    : t === op.poke ? `The main poke at ${t.reach} units: stand to the side of your wave.${wait}` : `Most of ${n}'s trades start here.${wait}`;
    return { a: t, tags, advice };
  }).sort((x, y) => y.tags.length + (y.a.hardCC.length ? 2 : 0) - x.tags.length - (x.a.hardCC.length ? 2 : 0)).slice(0, 4);

  const weaknesses: Matchup['weaknesses'] = [];
  const weak = (text: string, exploit: string) => weaknesses.push({ text, exploit });
  if (!op.dashes.length) weak('No dash or blink', `Once Flash is down there is no way out.${myCC ? ` ${myCC.name} sets up a gank.` : ' Ask for a gank.'}`);
  else if (op.dashes.filter((a) => a.ability.key !== 'R').length === 1) { const t = op.dashes.find((a) => a.ability.key !== 'R')!; if ((t.cooldown ?? 0) >= 5) weak(`Only one basic dash: ${ab(t)}`, `Bait it, then commit while it recovers (${secs(t)} at rank 1).`); }
  if (!op.hardCC.length) weak('No hard crowd control', 'Nothing stops you from walking away or finishing a fight.');
  else if (!basicCC) weak(`Only ${op.hardCC[0].name} can lock you down`, 'Before level 6, or while it is down, you can commit safely.');
  if (isSquishy(op)) weak('Fragile', isBurster(me) ? 'One full combo from level 6 can be enough.' : 'Short trades add up quickly.');
  if (op.range <= 250 && me.range >= 400 && !jungle) weak('Melee', 'Hit it every time it walks up for a minion.');
  if (op.curve.early < 0.5) weak('Slow start', jungle ? 'Take its camps and fight over the river early.' : 'Push the first levels: deny minions and take plates.');
  if (op.curve.late < op.curve.mid - 0.08) weak('Falls off late', 'Farm safely and drag the game out if you are behind.');
  if (bigHealer(op)) weak('Relies on healing', 'Buy the item that cuts healing early.');
  if (op.mana && op.champ.stats.mp! < 330 && !jungle) weak('Small mana pool', `Only ${op.champ.stats.mp} at level 1: spells thrown at the wave are spells not thrown at you.`);

  const plan: Matchup['plan'] = [];
  const poke = me.poke && me.poke.reach >= 700 ? me.poke : undefined;
  if (jungle) {
    plan.push({ phase: 'First clear', text: early > 0.06 ? `You win early fights. After the first camps, look for ${n} in the river and contest the scuttle crabs.` : early < -0.06 ? `${n} wins early fights. Start on the far side, ward your own jungle and trade camps instead of blows.` : `Early fights are close. Clear at full speed and fight only with a lane nearby.` });
    plan.push({ phase: 'Ganks', text: myCC ? `Lead with ${ab(myCC)}: ${ccName(myCC)}${myCC.blockable ? ', so come from an angle without minions' : ''}.` : myDash ? `Wait for a lane to overextend, then close in with ${ab(myDash)}.` : 'Gank lanes that have crowd control of their own.' });
  } else {
    plan.push({ phase: 'Levels 1 to 3', text: early > 0.06 ? `You are stronger. ${poke ? `Use ${ab(poke)} each time ${n} goes for a minion` : `Trade each time ${n} goes for a minion`} and push for level 2 first.`
      : early < -0.06 ? `${n} is stronger. Give up a minion rather than health, and trade only after ${basicCC ? ab(basicCC) : ab(op.abilities.find((t) => t.damaging && t.ability.key !== 'P') ?? op.abilities[1])} is used.`
        : `An even start. Trade when ${basicCC ? `${ab(basicCC)} is down` : `${n} uses an ability on the wave`}, and step back when your own abilities are.` });
    if (reach > 0.2) plan.push({ phase: 'Trading', text: `Fight at the edge of your ${me.range} range${poke ? ` and with ${ab(poke)}` : ''}. ${op.dashes.length ? `Save ${myCC ? myCC.name : myDash ? myDash.name : 'your slow or Flash'} for ${op.dashes[0].name}.` : `${n} has no dash to reach you with.`}` });
    else if (reach < -0.2) plan.push({ phase: 'Trading', text: `${n} has the longer reach. Stay behind the wave, use the brush, and ${myDash ? `go in with ${ab(myDash)} when ${basicCC ? basicCC.name : 'the main ability'} is down` : `let the wave come to your side of the lane`}.` });
    else plan.push({ phase: 'Trading', text: me.autos > op.autos + 0.2 ? `Long trades favour your basic attacks. ${myDash ? `Stay close with ${ab(myDash)}` : 'Stay close'} and keep hitting.` : op.autos > me.autos + 0.2 ? `Keep trades short: use your abilities, then leave before ${n}'s attacks add up.` : `Similar reach on both sides, so cooldowns decide. ${myCC ? `Open with ${ab(myCC)}.` : 'Go first when an important ability is down.'}` });
  }
  plan.push({ phase: 'Level 6', text: `${myR.hardCC.length ? `${myR.name} starts a fight on your terms (${ccName(myR)})` : myR.damaging ? `${myR.name} adds kill pressure` : `${myR.name} makes your fights stronger`}. ${opR.hardCC.length ? `${opR.name} can lock you down (${ccName(opR)}), so keep ${me.evades.length ? me.evades[0].name : 'Flash'} ready.` : opR.dash ? `${opR.name} lets ${n} reach you, so stay near your tower when it is up.` : opR.helpsAlly || (opR.heal && !opR.damaging) ? `${opR.name} can undo a fight that looks won, so count it in.` : opR.damaging ? `${opR.name} adds a lot of damage, so do not take a fight at half health.` : `${opR.name} makes ${n} stronger for a while, so back off until it ends.`}` });
  plan.push({ phase: 'Mid game', text: late > 0.08 ? 'Time is on your side. Keep farming, give up what you cannot hold, and fight for dragons with your team.' : late < -0.08 ? `${n} gets better with time. Turn every good moment into a turret or a dragon and end sooner.` : mid > 0.06 ? 'Your best moment is after the first two items: group and force a fight.' : 'Nobody outscales the other by much. Push your wave first, then arrive first at objectives.' });
  plan.push({ phase: 'Team fights', text: sup && me.helps.length ? `Stay behind your carry and keep ${me.helps[0].name} for whoever ${n} goes for.` : isTanky(me) ? `${me.hardCC.length ? `Start with ${me.hardCC[me.hardCC.length - 1].name}` : 'Go first'} and stand between ${n} and your carries.`
    : isBurster(me) ? `Come from the side after the first big abilities are used${isSquishy(op) ? `. ${n} is a good first target` : `, and leave ${n} for last`}.` : me.ranged ? `Hit whatever is closest from maximum range${op.dashes.length && !isTanky(op) ? `, and expect ${n} to come for you` : ''}.` : `Fight next to your frontline and look for a way to their carries${isTanky(op) ? `, around ${n}` : ''}.` });

  const note = (d: number, first: boolean) => (d > 0.1 ? (first ? 'Your trades: start them.' : 'Your window: force fights.') : d < -0.1 ? (first ? 'Their trades: play safe.' : 'Their window: avoid even fights.') : 'Close: cooldowns decide.');
  const phases: PhaseRow[] = [
    { label: 'Early', levels: 'Levels 1 to 5', you: me.curve.early, opp: op.curve.early, note: note(early, true) },
    { label: 'Mid', levels: 'Levels 6 to 12, first items', you: me.curve.mid, opp: op.curve.mid, note: note(mid, false) },
    { label: 'Late', levels: 'Levels 13 to 18, full build', you: me.curve.late, opp: op.curve.late, note: note(late, false) },
  ];
  const when = verdict.tone === 'even' ? '' : (verdict.tone === 'up' ? [early, mid, late] : [-early, -mid, -late]).map((v, i) => [v, [jungle ? 'early on' : 'in lane', 'in the mid game', 'in the late game'][i]] as const).sort((x, y) => y[0] - x[0])[0];
  const headline = verdict.tone === 'even' ? 'Neither side has a clear edge: cooldowns and positioning decide it.'
    : `${verdict.tone === 'up' ? you.name : n} has the better tools here${when && when[0] > 0.05 ? `, most of all ${when[1]}` : ''}.`;
  const levels = Array.from({ length: 18 }, (_, i) => i + 1);
  return {
    you, opp, me, op, lane, score, verdict, headline, phases, plan, threats, weaknesses: weaknesses.slice(0, 5),
    yourEdges: edgesOf(me, op, lane, 'you'), theirEdges: edgesOf(op, me, lane, 'them'),
    trade: { you: levels.map((l) => tradeShare(me, op, l)), opp: levels.map((l) => tradeShare(op, me, l)) },
    build: buildFor(you, lane, opp),
  };
}

export function statRows(a: Champion, b: Champion, level: number): StatRow[] {
  const v = (c: Champion, base: 'hp' | 'ad' | 'armor' | 'mr', grow: 'hpLvl' | 'adLvl' | 'armorLvl' | 'mrLvl') => statAt(c.stats[base], c.stats[grow], level)!;
  return [
    { label: 'Health', you: v(a, 'hp', 'hpLvl'), opp: v(b, 'hp', 'hpLvl') }, { label: 'Attack damage', you: v(a, 'ad', 'adLvl'), opp: v(b, 'ad', 'adLvl') },
    { label: 'Armor', you: v(a, 'armor', 'armorLvl'), opp: v(b, 'armor', 'armorLvl') }, { label: 'Magic resist', you: v(a, 'mr', 'mrLvl'), opp: v(b, 'mr', 'mrLvl') },
    { label: 'Attack range', you: a.stats.range, opp: b.stats.range }, { label: 'Move speed', you: a.stats.ms, opp: b.stats.ms },
  ];
}
