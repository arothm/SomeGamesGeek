// Champion vs champion analysis: verdict, lane plan, both sides' advantages, the opponent's weaknesses
// and how to exploit them, abilities to respect, and an adapted build. Symmetric by construction:
// analyze(a, b).score === -analyze(b, a).score.
import type { Champion, MetaRates, Position, ThreatLevel } from '../types';
import { championById, ratesOf, statAt } from '../data';
import { kitOf, ARCHETYPE_LABEL, isSquishy, isTanky, type AbilityTraits, type Archetype, type Kit } from './kit';
import { buildFor, type BuildPlan } from './build';

/** `meta`: a point from match results rather than the kits. */
export interface Point { text: string; weight: number; meta?: boolean }
export interface Weakness { text: string; exploit: string }
export interface Threat { a: AbilityTraits; tags: string[]; advice: string }
export interface PhaseRow { label: string; levels: string; you: number; opp: number; note: string }
export interface StatRow { label: string; you: number | null; opp: number | null; estimated?: boolean }

export interface Matchup {
  you: Champion;
  opp: Champion;
  me: Kit;
  op: Kit;
  lane: Position | undefined;
  score: number; // -1..1, positive favours you
  verdict: { label: string; tone: 'up' | 'down' | 'even' };
  headline: string;
  phases: PhaseRow[];
  plan: { phase: string; text: string }[];
  yourEdges: Point[];
  theirEdges: Point[];
  weaknesses: Weakness[];
  threats: Threat[];
  build: BuildPlan;
  stats: { level: number; rows: StatRow[] }[];
  warnings: string[];
  /** WR-META's view of the matchup, when it lists either side. */
  meta: MetaView;
}

export interface MetaView {
  /** How big a threat the opponent is to you, from your champion's WR-META counters page. */
  theyThreatenYou?: ThreatLevel;
  /** How big a threat you are to the opponent, from their page. */
  youThreatenThem?: ThreatLevel;
  /** -2..2, positive favours you (average of both pages). */
  edge: number | null;
  yourRates?: MetaRates;
  oppRates?: MetaRates;
}

const THREAT_VALUE: Record<ThreatLevel, number> = { minor: 1, even: 0, major: -1, extreme: -2 };
const countersIn = (c: Champion, lane?: Position) => c.meta?.counters.find((x) => x.role === lane) ?? c.meta?.counters[0];
function threatLevel(c: Champion, otherId: string, lane?: Position): ThreatLevel | undefined {
  const t = countersIn(c, lane)?.threats;
  return t ? (Object.keys(t) as ThreatLevel[]).find((lv) => t[lv].includes(otherId)) : undefined;
}

/** WR-META's matchup data for this pair. Antisymmetric: metaView(a, b).edge === -metaView(b, a).edge. */
export function metaView(you: Champion, opp: Champion, lane?: Position): MetaView {
  const theyThreatenYou = threatLevel(you, opp.id, lane);
  const youThreatenThem = threatLevel(opp, you.id, lane);
  const vals = [theyThreatenYou && THREAT_VALUE[theyThreatenYou], youThreatenThem && -THREAT_VALUE[youThreatenThem]].filter((v): v is number => v != null);
  return {
    theyThreatenYou, youThreatenThem,
    edge: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null,
    yourRates: ratesOf(you, lane), oppRates: ratesOf(opp, lane),
  };
}

/** Classic class counters: archetype → archetypes it tends to beat. */
const BEATS: Partial<Record<Archetype, Archetype[]>> = {
  'assassin-ad': ['marksman', 'artillery', 'enchanter', 'burst'],
  'assassin-ap': ['marksman', 'artillery', 'enchanter', 'burst'],
  diver: ['marksman', 'artillery', 'enchanter'],
  marksman: ['juggernaut', 'tank'],
  artillery: ['juggernaut', 'battlemage'],
  battlemage: ['juggernaut', 'tank', 'fighter-ap'],
  burst: ['artillery', 'marksman', 'enchanter'],
  skirmisher: ['juggernaut', 'tank'],
  juggernaut: ['tank'],
  tank: ['assassin-ad', 'assassin-ap'],
  catcher: ['enchanter', 'marksman'],
  'fighter-ap': ['tank', 'juggernaut'],
};
const counter = (a: Archetype, b: Archetype) => (BEATS[a]?.includes(b) ? 1 : 0) - (BEATS[b]?.includes(a) ? 1 : 0);

const ab = (t: AbilityTraits) => `${t.ability.name} (${t.ability.key})`;
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const cd = (t: AbilityTraits) => (t.cooldown ? `${t.cooldown}s` : 'a long');
const clamp = (x: number, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, x));

/** One side's laning/dueling features. Differences of these make the score antisymmetric. */
function features(k: Kit) {
  const c = k.champ;
  return {
    early: k.curve.early,
    mid: k.curve.mid,
    late: k.curve.late,
    range: k.ranged ? 1 : 0,
    rangeNum: c.stats.range,
    poke: Math.min(k.longestPoke, 1300) / 1300,
    mobility: Math.min(k.dashes.length, 3) / 3,
    cc: Math.min(k.hardCC.length, 3) / 3,
    sustain: Math.min(k.sustain.length + k.shields.length * 0.5, 3) / 3,
    tough: (c.ratings.toughness - 1) / 2,
    damage: (c.ratings.damage - 1) / 2,
  };
}

export function analyzeMatchup(youId: string, oppId: string, laneIn?: Position): Matchup | null {
  const you = championById.get(youId);
  const opp = championById.get(oppId);
  if (!you || !opp) return null;
  const me = kitOf(you);
  const op = kitOf(opp);
  const lane = laneIn ?? you.positions.find((p) => opp.positions.includes(p)) ?? you.positions[0];
  const fm = features(me);
  const fo = features(op);

  // --- Score ------------------------------------------------------------------------
  const melee = (k: Kit) => !k.ranged;
  // Range only matters if the melee side can't easily close the gap.
  const gapClose = (k: Kit) => Math.min(1, k.dashes.length * 0.35 + (k.hardCC.some((a) => a.ability.key !== 'R') ? 0.2 : 0));
  const rangeEdge = (fm.range - fo.range) * (melee(op) ? 1 - gapClose(op) * 0.6 : melee(me) ? 1 - gapClose(me) * 0.6 : 1);
  const laneScore =
    (fm.early - fo.early) * 1.1 + rangeEdge * 0.22 + (fm.poke - fo.poke) * 0.12 + (fm.mobility - fo.mobility) * 0.12 +
    (fm.cc - fo.cc) * 0.1 + (fm.sustain - fo.sustain) * 0.12 + (fm.tough - fo.tough) * 0.08 + (fm.damage - fo.damage) * 0.1 +
    counter(me.archetype, op.archetype) * 0.12;
  const gameScore = (fm.mid - fo.mid) * 0.6 + (fm.late - fo.late) * 0.8 + counter(me.archetype, op.archetype) * 0.1;
  // WR-META's real matchup data (threat lists from both champions' pages) and this patch's win rates
  // weigh in alongside the kit analysis.
  const mv = metaView(you, opp, lane);
  const kitScore = laneScore * 0.65 + gameScore * 0.35;
  const winGap = mv.yourRates?.win != null && mv.oppRates?.win != null ? mv.yourRates.win - mv.oppRates.win : 0;
  const score = clamp(kitScore * (mv.edge == null ? 1 : 0.6) + (mv.edge ?? 0) * 0.12 + clamp(winGap * 0.012, -0.06, 0.06), -1, 1);
  const verdict: Matchup['verdict'] =
    score > 0.12 ? { label: 'Favoured', tone: 'up' } : score > 0.04 ? { label: 'Slightly favoured', tone: 'up' }
    : score < -0.12 ? { label: 'Unfavoured', tone: 'down' } : score < -0.04 ? { label: 'Slightly unfavoured', tone: 'down' }
    : { label: 'Even', tone: 'even' };

  // --- Phases --------------------------------------------------------------------------
  const phaseNote = (a: number, b: number, early: boolean) =>
    a - b > 0.08 ? (early ? 'You win trades — be the aggressor.' : 'Your window — force fights.')
    : b - a > 0.08 ? (early ? 'They win trades — farm safely.' : 'Their window — avoid even fights.')
    : 'Even — decided by skill shots and cooldowns.';
  const phases: PhaseRow[] = [
    { label: 'Early', levels: 'Levels 1–4', you: me.curve.early, opp: op.curve.early, note: phaseNote(me.curve.early, op.curve.early, true) },
    { label: 'Mid', levels: 'Levels 5–10 · ultimates, first items', you: me.curve.mid, opp: op.curve.mid, note: phaseNote(me.curve.mid, op.curve.mid, false) },
    { label: 'Late', levels: 'Levels 11–15 · full build', you: me.curve.late, opp: op.curve.late, note: phaseNote(me.curve.late, op.curve.late, false) },
  ];

  // --- Threats: the opponent abilities that decide the matchup ---------------------------
  const threats: Threat[] = [];
  for (const t of op.abilities) {
    if (t.ability.key === 'P') continue;
    const tags = [...t.hardCC, ...(t.dash ? ['dash'] : []), ...(t.unstoppable ? ['unstoppable'] : []), ...(t.stealth ? ['stealth'] : []), ...(t.execute ? ['execute'] : [])];
    if (!tags.length && t.ability.key !== 'R') continue;
    let advice: string;
    if (t.hardCC.length && t.blockable) advice = `Stand behind your minions — it stops at the first enemy hit. Once it's down you have ${cd(t)} to trade.`;
    else if (t.hardCC.length && t.skillshot) advice = `A skill shot: keep moving sideways and don't walk into its ${t.range ?? ''} range in a straight line. After it misses you have ${cd(t)} to punish.`.replace('  ', ' ');
    else if (t.hardCC.length) advice = `Can't be dodged once you're in range${t.range ? ` (${t.range})` : ''} — respect it, or hold a cleanse${me.archetype === 'marksman' ? ' (Mercurial Scimitar)' : ''} for it.`;
    else if (t.dash && (t.cooldown ?? 99) < 3) advice = 'A near-spammable dash — they chain it through minions. Fight away from the wave so they have nothing to dash through.';
    else if (t.dash) advice = `Their ${t.ability.key === 'R' ? 'all-in' : 'engage/escape'} tool. Trade right after they use it (${cd(t)} cooldown).`;
    else if (t.stealth) advice = 'Ward the bushes near lane and keep Sweeping Lens or a Control Ward ready.';
    else advice = `Ultimate (unlocks at level 5) — track its cooldown${t.cooldown ? ` (${t.cooldown}s at rank 1)` : ''}; it's their biggest power spike.`;
    threats.push({ a: t, tags, advice });
  }
  threats.sort((x, y) => y.tags.length - x.tags.length + (y.a.ability.key === 'R' ? 0.5 : 0) - (x.a.ability.key === 'R' ? 0.5 : 0));

  // --- Edges ------------------------------------------------------------------------------
  function edges(a: Kit, b: Kit, fa: ReturnType<typeof features>, fb: ReturnType<typeof features>, who: 'you' | 'them'): Point[] {
    const out: Point[] = [];
    const name = who === 'you' ? 'You' : a.champ.name;
    if (fa.rangeNum - fb.rangeNum >= 150) out.push({ text: `${name} outrange${who === 'you' ? '' : 's'} ${b.champ.name}: ${fa.rangeNum} vs ${fb.rangeNum} attack range — free auto-attacks whenever they walk up to farm.`, weight: 0.9 });
    if (a.longestPoke - Math.max(b.longestPoke, b.champ.stats.range) >= 250) {
      const p = a.abilities.find((t) => t.range === a.longestPoke);
      out.push({ text: `Long-range poke with ${p ? ab(p) : 'skill shots'} (${a.longestPoke} range).`, weight: 0.6 });
    }
    if (fa.early - fb.early > 0.08) out.push({ text: `Stronger early: ${who === 'you' ? 'you win' : `${a.champ.name} wins`} trades at levels 1–4.`, weight: 0.85 });
    if (fa.late - fb.late > 0.08) out.push({ text: 'Scales better into the late game (full build, levels 11–15).', weight: 0.8 });
    if (fa.mid - fb.mid > 0.08) out.push({ text: 'Bigger mid-game spike once ultimates and first items come online.', weight: 0.6 });
    if (a.dashes.length > b.dashes.length) out.push({ text: `More mobility: ${list(a.dashes.map(ab))}.`, weight: 0.55 });
    if (a.hardCC.length > b.hardCC.length) out.push({ text: `More crowd control: ${list(a.hardCC.map((t) => `${ab(t)} — ${t.hardCC.join('/')}`))}.`, weight: 0.6 });
    if (a.sustain.length && a.sustain.length >= b.sustain.length) out.push({ text: `Sustain in lane from ${list(a.sustain.map(ab))}.`, weight: 0.45 });
    if (a.shields.length && !b.shields.length) out.push({ text: `Shields (${list(a.shields.map(ab))}) blunt their trades.`, weight: 0.35 });
    if (a.unstoppable.length) out.push({ text: `Can ignore or cleanse crowd control with ${list(a.unstoppable.map(ab))}.`, weight: 0.45 });
    if (a.trueDamage && !b.trueDamage) out.push({ text: 'Deals true damage — armor and magic resist don’t stop all of it.', weight: 0.3 });
    if (a.execute) out.push({ text: 'Has an execute: low-health targets die faster than they think.', weight: 0.3 });
    if (a.stealth) out.push({ text: 'Stealth makes their engage hard to see coming.', weight: 0.4 });
    if (counter(a.archetype, b.archetype) > 0) out.push({ text: `Class matchup: ${ARCHETYPE_LABEL[a.archetype]}s naturally pressure ${ARCHETYPE_LABEL[b.archetype]}s.`, weight: 0.5 });
    if (fa.tough - fb.tough >= 0.5) out.push({ text: 'Much tankier (in-game toughness rating) — favoured in extended fights.', weight: 0.5 });
    if (fa.damage - fb.damage >= 0.5) out.push({ text: 'Higher damage output — trades hurt more.', weight: 0.5 });
    return out.sort((x, y) => y.weight - x.weight).slice(0, 6);
  }
  const yourEdges = edges(me, op, fm, fo, 'you');
  const theirEdges = edges(op, me, fo, fm, 'them');
  // WR-META points go first: they come from real match data, not from reading ability text.
  const laneTxt = lane ? ` in ${lane}` : '';
  const threatTxt = { minor: 'a minor threat', even: 'an even matchup', major: 'a major threat', extreme: 'an extreme threat' };
  if (mv.theyThreatenYou === 'major' || mv.theyThreatenYou === 'extreme') theirEdges.unshift({ text: `Match results rate ${opp.name} ${threatTxt[mv.theyThreatenYou]} for ${you.name}${laneTxt}.`, weight: 1, meta: true });
  if (mv.theyThreatenYou === 'minor') yourEdges.unshift({ text: `Match results rate ${opp.name} only ${threatTxt.minor} for ${you.name}${laneTxt}.`, weight: 1, meta: true });
  if (mv.youThreatenThem === 'major' || mv.youThreatenThem === 'extreme') yourEdges.unshift({ text: `Match results rate ${you.name} ${threatTxt[mv.youThreatenThem]} for ${opp.name}${laneTxt}.`, weight: 1, meta: true });
  if (mv.youThreatenThem === 'minor') theirEdges.unshift({ text: `Match results rate ${you.name} only ${threatTxt.minor} for ${opp.name}${laneTxt}.`, weight: 1, meta: true });
  const rateTxt = (r: MetaRates) => `${r.win?.toFixed(2)}% win rate${r.tier ? `, ${r.tier} tier` : ''}`;
  if (winGap >= 1.5) yourEdges.push({ text: `Stronger this patch: ${rateTxt(mv.yourRates!)} vs ${rateTxt(mv.oppRates!)} (Diamond+).`, weight: 0.7 });
  if (winGap <= -1.5) theirEdges.push({ text: `Stronger this patch: ${rateTxt(mv.oppRates!)} vs ${rateTxt(mv.yourRates!)} (Diamond+).`, weight: 0.7 });
  yourEdges.splice(7);
  theirEdges.splice(7);

  // --- Weaknesses of the opponent ----------------------------------------------------------
  const weaknesses: Weakness[] = [];
  if (!op.ranged && me.ranged) weaknesses.push({ text: `${opp.name} is melee.`, exploit: 'Auto-attack them every time they walk up for a last hit; make them pay HP for every minion.' });
  if (op.dashes.length === 0) weaknesses.push({ text: 'No dashes or blinks.', exploit: `Once Flash is down they can't escape a gank or your all-in — call your jungler.` });
  else if (op.dashes.length === 1) weaknesses.push({ text: `Only one mobility spell (${ab(op.dashes[0])}).`, exploit: `Bait it out, then commit while it's on cooldown (${cd(op.dashes[0])}).` });
  if (op.hardCC.length === 0) weaknesses.push({ text: 'No hard crowd control.', exploit: 'You can commit to fights without fear of being locked down — play aggressively around your cooldowns.' });
  if (isSquishy(op)) weaknesses.push({ text: 'Squishy.', exploit: me.archetype.startsWith('assassin') || me.archetype === 'burst' ? 'One full combo after level 5 can kill them — look for it when they step up.' : 'Short burst trades add up fast; Ignite turns them into kills.' });
  if (op.curve.early < 0.52) weaknesses.push({ text: 'Weak early.', exploit: 'Push your advantage at levels 1–4: zone them off the wave, take plates and invade their jungle side.' });
  if (op.curve.late < op.curve.mid - 0.08) weaknesses.push({ text: 'Falls off late.', exploit: 'Drag the game out if behind: farm, defend towers, and fight once you have three items.' });
  if (op.archetype === 'marksman' || op.archetype === 'artillery' || op.archetype === 'enchanter') weaknesses.push({ text: 'Immobile damage dealer once caught.', exploit: 'Flank in fights; they need their team to peel for them.' });
  if (op.champ.resource === 'Mana' && op.archetype !== 'enchanter') weaknesses.push({ text: 'Uses mana.', exploit: 'Bait spells early in the lane — a mana-starved opponent cannot trade back.' });
  if (op.curve.late > op.curve.mid + 0.08 && !(me.curve.late > me.curve.mid)) weaknesses.push({ text: 'Needs items to come online.', exploit: 'Deny farm, take their towers early, and end before their three-item spike.' });
  if (isTanky(op) && !op.trueDamage && !op.percentHealth) weaknesses.push({ text: 'Low damage while they lack items.', exploit: 'You can take longer trades; their threat is crowd control, not damage.' });

  // --- Plan ---------------------------------------------------------------------------------
  const plan: { phase: string; text: string }[] = [];
  const keyCC = op.hardCC.filter((t) => t.ability.key !== 'R')[0];
  const myDash = me.dashes.filter((t) => t.ability.key !== 'R')[0];
  const myPoke = me.abilities.find((t) => t.range === me.longestPoke && me.longestPoke >= 800);
  const myCC = me.hardCC[0];

  // Levels 1–4
  if (fm.early - fo.early > 0.06) {
    plan.push({ phase: 'Levels 1–4', text: `You're stronger early. Contest level 2 (first wave + 3 melee minions), trade every time ${opp.name} goes for a last hit${myPoke ? `, and land ${ab(myPoke)} from max range` : ''}. Push for plates and zone them from XP.` });
  } else if (fo.early - fm.early > 0.06) {
    plan.push({ phase: 'Levels 1–4', text: `${opp.name} wins early trades. Last-hit under tower if needed, don't contest bushes, and only trade back when ${keyCC ? ab(keyCC) : 'their main spell'} is on cooldown. Your goal is to reach level 5 even.` });
  } else {
    plan.push({ phase: 'Levels 1–4', text: `An even start: play around cooldowns. Trade when ${keyCC ? ab(keyCC) + ' is down' : 'they use a spell on the wave'}, and back off when your own spells are down.` });
  }
  if (rangeEdge > 0.1) plan.push({ phase: 'Trading', text: `Use your range: auto-attack and ${myPoke ? ab(myPoke) : 'skill shots'} from outside their reach, then step back. Never let them reach you for free — keep a wall of minions between you.` });
  else if (rangeEdge < -0.1) plan.push({ phase: 'Trading', text: `They outrange you. Stand behind your minions, trade only when you can reach them${myDash ? ` (${ab(myDash)} to close the gap)` : ''}, and use bushes to deny their free poke.` });
  if (myCC && (op.dashes.length === 0 || fm.cc >= fo.cc)) plan.push({ phase: 'All-in', text: `Start fights with ${ab(myCC)} — ${myCC.hardCC.join('/')} — then follow with your full combo.${myCC.blockable ? ' It stops at the first enemy hit, so wait for a clear line.' : ''}` });

  // Level 5 and mid game
  const myR = me.abilities.find((t) => t.ability.key === 'R');
  const opR = op.abilities.find((t) => t.ability.key === 'R');
  plan.push({
    phase: 'Level 5',
    text: `Ultimates unlock at level 5. ${myR ? `${myR.ability.name} ${me.curve.mid >= op.curve.mid ? 'gives you the kill threat — look for an all-in when they are below ~60% HP' : 'helps you survive — use it to answer their engage'}.` : ''} ${opR ? `Respect ${opR.ability.name}${opR.cooldown ? ` (${opR.cooldown}s cooldown)` : ''}: ${opR.hardCC.length ? 'it locks you down' : opR.dash ? 'they can jump on you with it' : 'it swings fights'}.` : ''}`.trim(),
  });
  if (fm.late - fo.late > 0.08) plan.push({ phase: 'Mid game', text: `You scale better. Don't force risky plays — farm side waves, keep up in CS, and join objectives (Dragon, Herald) only with your team. Your build comes online at two to three items.` });
  else if (fo.late - fm.late > 0.08) plan.push({ phase: 'Mid game', text: `${opp.name} outscales you. Turn your lead into towers and objectives now: group for Dragon and Rift Herald, invade with your jungler, and end before they finish their build.` });
  else plan.push({ phase: 'Mid game', text: `Scaling is even. Win through tempo: push your wave before every objective so you arrive first, and track ${opp.name}'s ultimate before you fight.` });
  if (lane === 'Jungle') plan.push({ phase: 'Jungle', text: fm.early > fo.early ? `Invade ${opp.name}'s jungle early and fight over buffs and scuttle crabs.` : `Path away from ${opp.name}: farm the opposite side, gank where they are not, and trade objectives rather than fight.` });
  if (lane === 'Support') plan.push({ phase: 'Dragon Lane', text: `${me.hardCC.length ? `Your crowd control sets up kills for your marksman — ` : ''}${op.hardCC.length ? `keep your carry out of ${opp.name}'s ${list(op.hardCC.map((t) => t.ability.name))} range.` : `they have little crowd control, so you can play forward.`}` });
  plan.push({
    phase: 'Teamfights',
    text: me.archetype === 'marksman' || me.archetype === 'artillery' ? 'Stay at max range behind your frontline and hit whatever is closest; positioning beats damage.'
      : me.archetype.startsWith('assassin') ? `Wait for crowd control to be used, then flank onto their backline${isSquishy(op) ? ` — ${opp.name} is a priority target` : ''}.`
      : me.archetype === 'enchanter' ? 'Stay with your carry: shield and heal the teammate who is being focused.'
      : me.archetype === 'tank' || me.archetype === 'catcher' ? 'Start the fight with your crowd control and absorb damage for your carries.'
      : 'Fight in the middle of the group: threaten their carries and peel for yours.',
  });

  // --- Stats -------------------------------------------------------------------------------
  const est = (k: string) => you.estimatedStats.includes(k) || opp.estimatedStats.includes(k);
  const statRows = (lvl: number): StatRow[] => [
    { label: 'Health', you: statAt(you.stats.hp, you.stats.hpLvl, lvl), opp: statAt(opp.stats.hp, opp.stats.hpLvl, lvl) },
    { label: 'Attack damage', you: statAt(you.stats.ad, you.stats.adLvl, lvl), opp: statAt(opp.stats.ad, opp.stats.adLvl, lvl) },
    { label: 'Armor', you: statAt(you.stats.armor, you.stats.armorLvl, lvl), opp: statAt(opp.stats.armor, opp.stats.armorLvl, lvl) },
    { label: 'Magic resist', you: statAt(you.stats.mr, you.stats.mrLvl, lvl), opp: statAt(opp.stats.mr, opp.stats.mrLvl, lvl) },
    { label: 'Attack range', you: you.stats.range, opp: opp.stats.range, estimated: est('range') },
    { label: 'Move speed', you: you.stats.ms, opp: opp.stats.ms, estimated: est('ms') },
  ];

  const warnings: string[] = [];
  for (const k of [me, op]) {
    if (k.incomplete) warnings.push(`Only ${k.champ.abilities.length} of ${k.champ.name}'s abilities are listed, so some of this analysis is based on class and stats.`);
    else if (k.champ.source === 'wr-meta') warnings.push(`${k.champ.name}'s ability ranges aren't listed yet, so poke range isn't compared.`);
  }

  const headline = verdict.tone === 'up'
    ? `${you.name} has the edge${fm.early > fo.early ? ' in lane' : fm.late > fo.late ? ' if the game goes long' : ''}.`
    : verdict.tone === 'down'
      ? `${opp.name} has the edge${fo.early > fm.early ? ' in lane' : fo.late > fm.late ? ' if the game goes long' : ''} — play for your windows.`
      : 'A skill matchup — cooldown tracking decides it.';

  return {
    you, opp, me, op, lane, score, verdict, headline, phases, plan, yourEdges, theirEdges,
    weaknesses: weaknesses.slice(0, 6), threats: threats.slice(0, 5), build: buildFor(you, opp, lane),
    stats: [1, 5, 15].map((level) => ({ level, rows: statRows(level) })), warnings, meta: mv,
  };
}
