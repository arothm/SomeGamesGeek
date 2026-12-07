// Lane modes beyond the 1v1: who counters a champion, a Dragon lane 2v2 and a full 5v5. All of it
// reuses the 1v1 engine (analyzeMatchup) and the build engine, with the enemy team as the opposition.
import type { Champion, Position, SynergyLevel } from '../types';
import { champions, championById } from '../data';
import { analyzeMatchup, type Matchup } from './matchup';
import { buildAgainst, opposeTeam, physicalShare, type BuildPlan } from './build';
import { kitOf, isTanky, type Kit } from './kit';

export type Mode = 'baron' | 'mid' | 'dragon' | 'team' | 'duel';
export interface ModeInfo { id: Mode; label: string; slots: Position[]; blurb: string }
export const MODES: ModeInfo[] = [
  { id: 'baron', label: 'Baron lane 1v1', slots: ['Baron lane'], blurb: 'Top lane: you against your lane opponent.' },
  { id: 'mid', label: 'Mid lane 1v1', slots: ['Mid'], blurb: 'Mid lane: you against your lane opponent.' },
  { id: 'dragon', label: 'Dragon lane 2v2', slots: ['Dragon lane', 'Support'], blurb: 'Bottom lane: marksman and support against theirs.' },
  { id: 'team', label: 'Full 5v5', slots: ['Baron lane', 'Jungle', 'Mid', 'Dragon lane', 'Support'], blurb: 'Both full teams: every lane, the team fight and a build for each of your picks.' },
];
/** A 1v1 in any lane (opened from a lane in the 5v5 or from a champion's counters). Not one of the four tabs. */
export const DUEL: ModeInfo = { id: 'duel', label: 'Lane 1v1', slots: [], blurb: '' };
export const modeInfo = (m: Mode) => MODES.find((x) => x.id === m) ?? DUEL;

const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const names = (ks: Kit[]) => list(ks.map((k) => k.champ.name));
const avg = (ks: Kit[], f: (k: Kit) => number) => (ks.length ? ks.reduce((s, k) => s + f(k), 0) / ks.length : 0);
const lockdown = (k: Kit) => k.hardCC.length >= 2 || k.hardCC.some((a) => a.ability.key === 'R' && !a.skillshot);
/** Champions that jump onto the backline: assassins and divers. */
const isDiver = (k: Kit) => k.archetype.startsWith('assassin') || k.archetype === 'diver';

// --- Counter finder ---------------------------------------------------------------------------

export interface CounterPick {
  c: Champion;
  m: Matchup;
  /** One or two lines on why this pick works (or doesn't) against the target. */
  reasons: string[];
}

/**
 * Champions of a lane ranked by how well they do against `targetId`, best first. The score is the
 * 1v1 engine's (kits, WR-META's free threat lists from both champions' pages, and this patch's win rates).
 */
export function findCounters(targetId: string, lane: Position): CounterPick[] {
  const target = championById.get(targetId);
  if (!target) return [];
  let pool = champions.filter((c) => c.id !== targetId && c.positions.includes(lane));
  if (pool.length < 5) pool = champions.filter((c) => c.id !== targetId);
  return pool
    .map((c) => {
      const m = analyzeMatchup(c.id, targetId, lane)!;
      // WR-META points are shown as a badge; the reasons explain the kit side.
      const reasons = m.yourEdges.filter((p) => !p.text.startsWith('WR-META')).slice(0, 2).map((p) => p.text);
      return { c, m, reasons: reasons.length ? reasons : [m.headline] };
    })
    .sort((a, b) => b.m.score - a.m.score);
}

// --- Team modes ---------------------------------------------------------------------------------

export interface LaneDuel { pos: Position; blue?: Champion; red?: Champion; m: Matchup | null }
export interface AllyAdvice { c: Champion; pos: Position; build: BuildPlan; lead?: Champion; duel: Matchup | null; me: boolean }
export interface CompRow { label: string; blue: string; red: string; note?: string; tone: 'up' | 'down' | 'even' }
export interface Synergy { a: Champion; b: Champion; level: Extract<SynergyLevel, 'ok' | 'low'>; side: 'blue' | 'red' }
export interface TeamReport {
  lanes: LaneDuel[];
  allies: AllyAdvice[];
  comp: CompRow[];
  /** Average of the lane scores where both lanes are picked (-1..1, positive favours you). */
  laneScore: number | null;
  synergies: Synergy[];
}

const SYN_LEVELS = ['ok', 'low'] as const;
/** WR-META's free duo ratings ("ok" = good partners, "low" = poor ones) from either champion's page. */
function duoSynergy(adc: Champion, sup: Champion, side: 'blue' | 'red'): Synergy | undefined {
  for (const [x, y, role] of [[adc, sup, 'Dragon lane'], [sup, adc, 'Support']] as const) {
    const s = (x.meta?.counters.find((k) => k.role === role) ?? x.meta?.counters[0])?.synergies;
    const level = s && SYN_LEVELS.find((lv) => s[lv].includes(y.id));
    if (level) return { a: adc, b: sup, level, side };
  }
  return undefined;
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const damageLabel = (share: number) => (share >= 0.62 ? `Mostly physical (${pct(share)})` : share <= 0.38 ? `Mostly magic (${pct(1 - share)})` : `Mixed (${pct(share)} physical)`);

function compare(blue: Kit[], red: Kit[]): CompRow[] {
  const rows: CompRow[] = [];
  if (!blue.length || !red.length) return rows;
  const bs = physicalShare(blue);
  const rs = physicalShare(red);
  rows.push({
    label: 'Damage', blue: damageLabel(bs), red: damageLabel(rs), tone: 'even',
    note: rs >= 0.62 ? 'Their damage is mostly physical: armor pays off, and the builds below add it.'
      : rs <= 0.38 ? 'Their damage is mostly magic: magic resist pays off, and the builds below add it.'
      : bs >= 0.62 || bs <= 0.38 ? `Your damage leans ${bs >= 0.62 ? 'physical' : 'magic'}: expect them to stack ${bs >= 0.62 ? 'armor' : 'magic resist'}.` : undefined,
  });

  const bt = blue.filter(isTanky);
  const rt = red.filter(isTanky);
  rows.push({
    label: 'Frontline', blue: bt.length ? names(bt) : 'None', red: rt.length ? names(rt) : 'None',
    tone: bt.length > rt.length ? 'up' : bt.length < rt.length ? 'down' : 'even',
    note: !bt.length && blue.length >= 3 ? 'No frontline: avoid head-on fights and catch enemies out of position instead.'
      : !rt.length && blue.some(isDiver) ? 'They have no frontline: your divers can reach their carries.'
      : rt.length >= 2 ? `They have ${rt.length} tanks: damage that ignores armor or magic resist (penetration, % health) is in the builds below.` : undefined,
  });

  const bl = blue.filter(lockdown);
  const rl = red.filter(lockdown);
  rows.push({
    label: 'Lockdown', blue: bl.length ? names(bl) : 'Little', red: rl.length ? names(rl) : 'Little',
    tone: bl.length > rl.length ? 'up' : bl.length < rl.length ? 'down' : 'even',
    note: bl.length > rl.length ? 'More hard crowd control: you decide when fights start — engage first.'
      : rl.length > bl.length ? 'They have more hard crowd control: group up, don\'t face-check bushes, and fight after their key spells are used.' : undefined,
  });

  const be = avg(blue, (k) => k.curve.early);
  const re = avg(red, (k) => k.curve.early);
  const bL = avg(blue, (k) => k.curve.late);
  const rL = avg(red, (k) => k.curve.late);
  const early = be - re;
  const late = bL - rL;
  const tag = (d: number) => (d > 0.03 ? 'Stronger' : d < -0.03 ? 'Weaker' : 'Even');
  rows.push({
    label: 'Power curve', blue: `Early: ${tag(early)} · Late: ${tag(late)}`, red: `Early: ${tag(-early)} · Late: ${tag(-late)}`,
    tone: late > 0.03 && early > -0.03 ? 'up' : late < -0.03 && early < 0.03 ? 'down' : 'even',
    note: early > 0.03 && late < -0.03 ? 'You are stronger early and they scale: force fights and take Dragons and towers before their item spikes.'
      : early < -0.03 && late > 0.03 ? 'They are stronger early and you scale: give up contested early fights, farm, and fight once your carries have two or three items.'
      : late > 0.03 ? 'You scale better: take safe trades and let the game go long.'
      : late < -0.03 ? 'They scale better: turn early leads into objectives and end before they have full builds.'
      : early > 0.03 ? 'You are stronger early: invade, contest the first Dragon and snowball the lanes.'
      : early < -0.03 ? 'They are stronger early: play safe until level 5 and trade objectives instead of fighting for them.' : undefined,
  });

  const rd = red.filter(isDiver);
  const bd = blue.filter(isDiver);
  if (rd.length || bd.length) {
    rows.push({
      label: 'Divers & assassins', blue: bd.length ? names(bd) : 'None', red: rd.length ? names(rd) : 'None',
      tone: 'even',
      note: rd.length >= 2 ? `${names(rd)} will jump on your carries: keep your peel next to them and don't split up.`
        : rd.length === 1 ? `Track ${rd[0].champ.name} — when they're missing from the map, your carries play safe.` : undefined,
    });
  }

  const rh = red.filter((k) => k.sustain.length >= 2);
  if (rh.length) rows.push({ label: 'Healing', blue: names(blue.filter((k) => k.sustain.length >= 2)) || 'Little', red: names(rh), tone: 'even', note: `${names(rh)} heal a lot: the builds below add grievous wounds.`.replace('heal a lot', rh.length > 1 ? 'heal a lot' : 'heals a lot') });
  return rows;
}

/**
 * `blue`/`red`: champion ids per slot ('' = not picked), `slots`: the slot positions, `me`: which blue slot is you.
 * Returns null until you and at least one enemy are picked.
 */
export function analyzeTeams(blueIds: string[], redIds: string[], slots: Position[], me: number): TeamReport | null {
  const blue = slots.map((_, i) => championById.get(blueIds[i] ?? ''));
  const red = slots.map((_, i) => championById.get(redIds[i] ?? ''));
  const reds = red.filter((c): c is Champion => !!c);
  if (!blue[me] || !reds.length) return null;
  const redKits = reds.map(kitOf);
  const blueKits = blue.filter((c): c is Champion => !!c).map(kitOf);

  const lanes: LaneDuel[] = slots.map((pos, i) => ({
    pos, blue: blue[i], red: red[i],
    m: blue[i] && red[i] ? analyzeMatchup(blue[i]!.id, red[i]!.id, pos) : null,
  }));
  const scored = lanes.filter((l) => l.m);

  const label = slots.length === 2 ? 'their bot lane' : 'their team';
  const allies: AllyAdvice[] = [];
  slots.forEach((pos, i) => {
    const c = blue[i];
    if (!c) return;
    const lead = red[i] ?? reds[0];
    const x = opposeTeam(redKits, kitOf(lead), label);
    allies.push({ c, pos, build: buildAgainst(c, x, pos), lead, duel: lanes[i].m, me: i === me });
  });
  allies.sort((a, b) => Number(b.me) - Number(a.me));

  const synergies: Synergy[] = [];
  const di = slots.indexOf('Dragon lane');
  const si = slots.indexOf('Support');
  if (di >= 0 && si >= 0) {
    if (blue[di] && blue[si]) { const s = duoSynergy(blue[di]!, blue[si]!, 'blue'); if (s) synergies.push(s); }
    if (red[di] && red[si]) { const s = duoSynergy(red[di]!, red[si]!, 'red'); if (s) synergies.push(s); }
  }

  return {
    lanes, allies, comp: compare(blueKits, redKits), synergies,
    laneScore: scored.length ? scored.reduce((s, l) => s + l.m!.score, 0) / scored.length : null,
  };
}

/** Link to the 1v1 analysis of a lane matchup (Baron and Mid have their own tabs; other lanes open as a lane 1v1). */
export function duelHref(you: string, vs: string, lane: Position) {
  const mode: Mode = lane === 'Baron lane' ? 'baron' : lane === 'Mid' ? 'mid' : 'duel';
  return `/wildrift/1v1?mode=${mode}&you=${you}&vs=${vs}${mode === 'duel' ? `&lane=${encodeURIComponent(lane)}` : ''}`;
}
