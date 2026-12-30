/* Forge Master: PvP. Type in an opponent from their profile and see whether your build would beat them: many simulated
   Arena fights, one of them played back, and how far off a loss is. Open to everyone; the build is the one from My Build. */
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAccount } from '../../account/AccountContext';
import { PagedFlow } from '../../components/paged';
import { Avatar, BuildScreen, FairyPicker, groupsFor, PickGrid, PieceEditor, Replay, SyncNote, WIDE, YourBuild } from './build';
import { exampleBuild, NumText } from './buildParts';
import { useMyBuild } from './buildStore';
import { itemById, pct, rules, skillById } from './data';
import { avgHit, computeStats, type SkillPiece, type Stats } from './engine/build';
import { emptyOpponent, fairyNeedsHealth, fromStats, gapToEven, hasBuff, normalizeOpponent, opponentStats, OPP_STATS, type Opponent } from './engine/opponent';
import { simulate, type SimSummary } from './engine/sim';
import { ageColor, AscStars, FmPage, fmt, GameIcon, Heart, Help, Out, Page, Popup, rarityColor, Seg, Sword, Tabs, Tile, useMedia, Vals, Win } from './ui';

const OPP_KEY = 'fm:opponent';
const FIGHTS = 400;

const TABS = [
  { v: 'opp', label: 'Opponent', short: 'Enemy', icon: <GameIcon kind="ui" id="arena-5" size={26} /> },
  { v: 'result', label: 'Result', icon: <GameIcon kind="ui" id="arena-7" size={26} /> },
  { v: 'sides', label: 'Side by side', short: 'Stats', icon: <GameIcon kind="ui" id="up" size={26} /> },
  { v: 'fight', label: 'Watch a fight', short: 'Fight', icon: <GameIcon kind="ui" id="arena-3" size={26} /> },
  { v: 'you', label: 'Your build', short: 'You', icon: <GameIcon kind="ui" id="power" size={26} /> },
] as const;
type Tab = (typeof TABS)[number]['v'];

/** "28.8" or "28.8+35.1+14.2" → a fraction. The profile shows each piece's own %, so this adds them up. */
function parseSum(text: string): number | null {
  const parts = text.replace(/%/g, '').replace(/,/g, '.').split('+').map((x) => x.trim()).filter(Boolean);
  if (!parts.length) return 0;
  const xs = parts.map(Number);
  return xs.every((x) => Number.isFinite(x) && x >= 0) ? xs.reduce((a, b) => a + b, 0) / 100 : null;
}
const asPct = (v: number | undefined) => (v ? String(+(v * 100).toFixed(2)) : '');

function SumPct({ value, onChange, label }: { value: number | undefined; onChange: (v: number) => void; label: string }) {
  const [text, setText] = useState(() => asPct(value));
  // Filled in from outside (my stats, clear): show that instead.
  useEffect(() => { setText((t) => (Math.abs((parseSum(t) ?? -1) - (value ?? 0)) < 1e-6 ? t : asPct(value))); }, [value]);
  const sum = text.includes('+') && parseSum(text);
  const bad = parseSum(text) === null;
  return (
    <span className={`pct-in sum-in ${bad ? 'bad' : ''}`}>
      {!!sum && <small className="muted">= {pct(sum)}</small>}
      <input type="text" inputMode="text" autoComplete="off" aria-label={`${label} in percent`} aria-invalid={bad} placeholder="0" value={text}
        onChange={(e) => { setText(e.target.value); const v = parseSum(e.target.value); if (v !== null) onChange(v); }} />
      <span aria-hidden="true">%</span>
    </span>
  );
}

/** The opponent's profile, as a form. */
function OpponentForm({ opp, set, mine }: { opp: Opponent; set: (f: (o: Opponent) => void) => void; mine: Stats | null }) {
  const [edit, setEdit] = useState<'weapon' | number | null>(null);
  const [rev, setRev] = useState(0); // remounts the text fields when they are filled in for you
  const two = useMedia('(min-width: 700px)');
  const weapon = opp.weapon ? itemById.get(opp.weapon) : undefined;
  const skill = typeof edit === 'number' ? opp.skills[edit] : null;
  const buff = hasBuff(opp), needsHealth = fairyNeedsHealth(opp);
  const { asc, tech } = useMyBuild().build;
  const fill = (o: Opponent) => { set((x) => Object.assign(x, o)); setRev((r) => r + 1); };
  const any = !!(opp.damage || opp.health || opp.weapon || opp.skills.some(Boolean) || Object.keys(opp.pct).length);
  return (
    <>
      <PagedFlow key={rev} label="Opponent" id="opponent" col={250} maxCols={2} className="opp">
        <section className="tech-group keep">
          <h4>Their totals</h4>
          <label className="fld"><span><Sword size={15} /> Total Damage</span><NumText label="Opponent's total Damage" placeholder="e.g. 12.2m" value={opp.damage} onChange={(v) => set((o) => { o.damage = v; })} /></label>
          <label className="fld"><span><Heart size={15} /> Total Health</span><NumText label="Opponent's total Health" placeholder="e.g. 88.2m" value={opp.health} onChange={(v) => set((o) => { o.health = v; })} /></label>
          <p className="opp-fill">
            {mine && <button type="button" className="btn b-white sm" onClick={() => { if (!any || confirm('Replace this opponent with your own stats?')) fill(fromStats(mine, asc.skills, tech?.skillDamage)); }}><span>Start from my stats</span></button>}
            {any && <button type="button" className="btn b-white sm" onClick={() => fill(emptyOpponent())}><span>Clear</span></button>}
          </p>
        </section>
        <section className="tech-group keep">
          <h4>Weapon and skills</h4>
          <div className="opp-tiles">
            <Tile kind="items" id={weapon?.id} name={weapon?.name} empty={!weapon} emptyIcon={['slots', 'weapon']} color={weapon ? ageColor(weapon.age) : undefined} size={58}
              label={weapon?.name ?? 'Weapon'} onClick={() => setEdit('weapon')} />
            {opp.skills.map((k, i) => {
              const s = k && skillById.get(k.skill);
              return <Tile key={i} kind="skills" id={s?.id} name={s?.name} empty={!s} color={s ? rarityColor(s.rarity) : undefined} level={k?.level} stars={s ? opp.skillAsc : 0} size={58}
                label={s?.name ?? `Skill ${i + 1}`} onClick={() => setEdit(i)} />;
            })}
          </div>
          {opp.skills.some(Boolean) && <AscStars value={opp.skillAsc} onChange={(v) => set((o) => { o.skillAsc = v; })} label="Skill ascension" />}
        </section>
        <FairyPicker fairy={opp.fairy} onChange={(f) => set((o) => { o.fairy = f ?? null; })} />
        <h4>Their % stats</h4>
        <p className="small muted keep">The grey lines on their items, pets and mount. Same stat on several? Type them with a plus: 28.8+35.1</p>
        {OPP_STATS.filter((t) => !('buff' in t) || buff || (t.id === 'health' && needsHealth)).map((t) => (
          <div key={t.id} className="tech-row two keep">
            <span>{t.name}{t.id === 'damage' && <small className="muted"> (for their skills)</small>}{t.id === 'skillTech' && <small className="muted"> (tech tree, if you know it)</small>}{'buff' in t && <small className="muted"> ({buff ? 'for their buff skill' : 'for their fairy'})</small>}</span>
            <SumPct label={t.name} value={opp.pct[t.id]} onChange={(v) => set((o) => { if (v) o.pct[t.id] = v; else delete o.pct[t.id]; })} />
          </div>
        ))}
        <p className="small muted keep">{buff ? 'Their totals already include Health, Melee and Ranged Damage, so those only make their buff stronger.' : 'Skip the other lines: Melee and Ranged Damage, and Health unless it is asked for here, are already in the totals.'}</p>
      </PagedFlow>
      {edit === 'weapon' && (
        <Popup title="Their weapon" onClose={() => setEdit(null)} wide h={560} foot={weapon && <button type="button" className="btn b-red" onClick={() => { set((o) => { o.weapon = null; }); setEdit(null); }}><span>Remove</span></button>}>
          <PickGrid groups={groupsFor('gear', 'weapon')} value={opp.weapon ?? ''} onPick={(id) => { set((o) => { o.weapon = id; }); setEdit(null); }} />
        </Popup>
      )}
      {typeof edit === 'number' && (
        <Popup title={`Their skill ${edit + 1}`} tone="purple" onClose={() => setEdit(null)} wide h={620} foot={(
          <>
            {skill && <button type="button" className="btn b-red" onClick={() => { set((o) => { o.skills[edit] = null; }); setEdit(null); }}><span>Remove</span></button>}
            <button type="button" className="btn b-green" onClick={() => setEdit(null)}><span>Done</span></button>
          </>
        )}>
          <PieceEditor kind="skill" slot={null} piece={skill} onChange={(p) => set((o) => { o.skills[edit] = p as SkillPiece | null; })} two={two} />
        </Popup>
      )}
    </>
  );
}

/** Beating someone without any % stats says nothing: everyone has some. (Losing to them does.) */
const isBare = ({ them: t, chance }: Fought) => chance > 0.5 && !(t.attackSpeed || t.doubleChance || t.lifesteal || t.critChance);

interface Fought { me: Stats; them: Stats; sim: SimSummary; chance: number; gap: ReturnType<typeof gapToEven> }
/**
 * The verdict goes by the margin, not by the share of fights won: Arena fights are long, so a build only 5% stronger already
 * wins nearly all of them, and that is less than what this estimate can't see (walking, their research).
 */
function verdictOf(r: Fought): { call: 'up' | 'down' | 'even'; text: string } {
  const { chance, gap } = r;
  if (isBare(r)) return { call: 'even', text: 'Add their % stats' };
  const margin = Math.min(gap.damage ?? 9, gap.health ?? 9), won = chance > 0.5;
  if (margin < 0.05 || Math.abs(chance - 0.5) < 0.05) return { call: 'even', text: 'Too close to call' };
  if (margin < 0.15) return won ? { call: 'up', text: 'You will probably win' } : { call: 'down', text: 'You will probably lose' };
  return won ? { call: 'up', text: 'You win!' } : { call: 'down', text: 'You lose' };
}
/** Never a flat 0% or 100%: the fight is an estimate. */
const share = (n: number, of: number) => { const v = (n / of) * 100; return v > 0 && v < 1 ? '<1%' : v < 100 && v > 99 ? '>99%' : `${v.toFixed(0)}%`; };

function Face({ weapon }: { weapon: Stats['weapon'] }) {
  return <span className="avatar av-a">{weapon ? <GameIcon kind="items" id={weapon.id} size={60} /> : <GameIcon kind="ui" id="arena-5" size={56} />}</span>;
}

function Verdict({ r, me }: { r: Fought; me: ReactNode }) {
  const { sim, chance, gap } = r, { call, text } = verdictOf(r), ahead = chance > 0.5, bare = isBare(r);
  const w = (n: number) => share(n, sim.fights);
  const more = (v: number | null) => (v == null ? null : v < 0.01 ? 'under 1%' : pct(v, 0));
  const d = more(gap.damage), h = more(gap.health);
  const need = [d && `${d} more Damage`, h && `${h} more Health`].filter(Boolean).join(' or ');
  return (
    <div className="res-box">
      <div className="res pvp-res">
        <div className="res-fight">
          <div className="vs">
            <div className="side">{me}<b>You</b><Vals damage={r.me.totalDamage} health={r.me.health} /></div>
            <span className="vs-badge"><Out>VS</Out></span>
            <div className="side"><Face weapon={r.them.weapon} /><b>Opponent</b><Vals damage={r.them.totalDamage} health={r.them.health} /></div>
          </div>
          <div className="winbar" aria-label={`You win ${w(sim.wins[0])}, draws ${w(sim.draws)}, they win ${w(sim.wins[1])}`}>
            {sim.wins[0] > 0 && <i className="wb" style={{ flexGrow: sim.wins[0] }}><span>{w(sim.wins[0])}</span></i>}
            {sim.draws > 0 && <i className="wd" style={{ flexGrow: sim.draws }}><span>{w(sim.draws)}</span></i>}
            {sim.wins[1] > 0 && <i className="wa" style={{ flexGrow: sim.wins[1] }}><span>{w(sim.wins[1])}</span></i>}
          </div>
        </div>
        <div className={`verdict v-${call}`} key={text} role="status">
          <b><Out>{text}</Out></b>
          {bare ? <p>So far they fight without Attack Speed, Double Chance or Lifesteal. Real opponents have those, and they decide the fight.</p>
            : <p>You win <b>{w(sim.wins[0])}</b> of {sim.fights} simulated fights, in {sim.avgTime.toFixed(0)} s on average{call === 'even' && Math.abs(chance - 0.5) > 0.1 ? ', but only by a small margin' : ''}.</p>}
        </div>
        {!bare && <p className="note pvp-gap">{need
          ? ahead ? <>About <b>{need}</b> would bring them level with you.</> : <>About <b>{need}</b> would bring you level with them.</>
          : ahead ? 'Even three times their Damage or Health would not turn this one.' : 'Even three times your Damage or Health would not turn this one.'}</p>}
        {r.me.melee !== r.them.melee && r.them.weapon && (
          <p className="small muted center res-note">{r.me.melee ? 'They are ranged and you are melee, so they hit first while you walk up. That is not counted: expect a little less.' : 'You are ranged and they are melee, so you hit first while they walk up. That is not counted: expect a little more.'}</p>
        )}
      </div>
    </div>
  );
}

function Sides({ r }: { r: Fought }) {
  const { me: a, them: b, sim } = r;
  const dps = (i: 0 | 1) => sim.dps[i].weapon + sim.dps[i].skills;
  const rows: [string, number, number, (v: number) => string, boolean?][] = [
    ['Damage', a.totalDamage, b.totalDamage, (v) => fmt(v)],
    ['Health', a.health, b.health, (v) => fmt(v)],
    ['Damage a second', dps(0), dps(1), (v) => fmt(v)],
    ['Average weapon hit', avgHit(a), avgHit(b), (v) => fmt(v)],
    ['Time between hits', a.interval, b.interval, (v) => `${v.toFixed(1)} s`, true],
    ['Double Chance', a.doubleChance, b.doubleChance, (v) => pct(v)],
    ['Critical Chance', a.critChance, b.critChance, (v) => pct(v)],
    ['Critical Damage', a.critDamage, b.critDamage, (v) => `+${pct(v, 0)}`],
    ['Lifesteal', a.lifesteal, b.lifesteal, (v) => pct(v)],
    ['Block Chance', a.blockChance, b.blockChance, (v) => pct(v)],
    ['Health Regen', a.regen, b.regen, (v) => pct(v)],
    ['Skill Damage', a.skillDamagePct, b.skillDamagePct, (v) => `+${pct(v)}`],
    ['Skill Cooldown', a.skillCooldown, b.skillCooldown, (v) => (v ? `−${pct(v)}` : '0%')],
  ];
  return (
    <PagedFlow label="Side by side" id="sides" col={290} maxCols={2} className="duel-stats">
      <div className="sides-row head keep"><b>You</b><span /><b>Opponent</b></div>
      {rows.filter(([, x, y]) => x || y).map(([label, x, y, f, lower]) => {
        const same = Math.abs(x - y) < 1e-6 * Math.max(1, Math.abs(x)), mine = lower ? x < y : x > y;
        return <div key={label} className="sides-row keep"><b className={same ? '' : mine ? 'good' : 'bad'}>{f(x)}</b><span>{label}</span><b className={same ? '' : mine ? 'bad' : 'good'}>{f(y)}</b></div>;
      })}
    </PagedFlow>
  );
}

function Watch({ r, me }: { r: Fought; me: ReactNode }) {
  const { sim } = r;
  return (
    <PagedFlow label="Watch a fight" id="pvpfight" col={290} maxCols={2}>
      <Replay a={r.me} b={r.them} faces={[me, <Face weapon={r.them.weapon} />]} names={['You', 'Opponent']} wins={['You win', 'They win']} />
      <section className="keep">
        <h4>About the {sim.fights} fights</h4>
        <dl className="kv">
          <dt>Average length</dt><dd>{sim.avgTime.toFixed(1)} s{sim.koShare < 0.995 && <span className="muted"> · {pct(1 - sim.koShare, 0)} went to the {rules.arenaSeconds} s timer</span>}</dd>
          <dt>Arena Health</dt><dd>×{sim.hpMultiplier} for both</dd>
          <dt>Health left at the end</dt><dd>You {pct(sim.avgHpLeft[0], 0)}, they {pct(sim.avgHpLeft[1], 0)}</dd>
        </dl>
      </section>
    </PagedFlow>
  );
}

function PvpView() {
  const { build, sync, setBuild } = useMyBuild();
  const { entitled } = useAccount();
  const [opp, setOpp] = useState<Opponent>(() => { try { return normalizeOpponent(JSON.parse(localStorage.getItem(OPP_KEY) ?? 'null')); } catch { return emptyOpponent(); } });
  const [want, setTab] = useState<Tab>('opp');
  const [editing, setEditing] = useState(false);
  const wide = useMedia(WIDE);
  useEffect(() => { try { localStorage.setItem(OPP_KEY, JSON.stringify(opp)); } catch { /* full or private */ } }, [opp]);
  const set = (f: (o: Opponent) => void) => setOpp((o) => { const n = structuredClone(o); f(n); return n; });

  const mine = useMemo(() => computeStats(build), [build]);
  const dMine = useDeferredValue(mine), dOpp = useDeferredValue(opp);
  const r = useMemo<Fought | null>(() => {
    const them = opponentStats(dOpp);
    if (!them || !dMine.weapon) return null;
    const sim = simulate(dMine, them, FIGHTS);
    const chance = (sim.wins[0] + sim.draws / 2) / sim.fights;
    return { me: dMine, them, sim, chance, gap: chance <= 0.5 ? gapToEven(dMine, them) : gapToEven(them, dMine) };
  }, [dMine, dOpp]);
  const stale = dMine !== mine || dOpp !== opp;

  if (editing && !entitled) {
    return <BuildScreen title="Your build" build={build} setBuild={setBuild} stats={mine} sync={sync}
      action={<button type="button" className="btn b-green" onClick={() => setEditing(false)}><GameIcon kind="ui" id="arena-7" size={22} /><span>Back to PvP</span></button>} />;
  }

  const ready = !!mine.weapon;
  const editBtn = entitled
    ? <Link className="btn b-blue" to="/forgemaster/build"><span>{ready ? 'Edit My Build' : 'Fill in My Build'}</span></Link>
    : <button type="button" className="btn b-blue" onClick={() => setEditing(true)}><span>{ready ? 'Edit your build' : 'Fill in your build'}</span></button>;
  const example = !Object.keys(build.gear).length && <button type="button" className="btn b-white" onClick={() => setBuild(exampleBuild())}><span>Load an example</span></button>;
  const me = <Avatar build={build} side="b" />;
  const view = wide && (want === 'opp' || want === 'you') ? 'result' : want;
  const form = <OpponentForm opp={opp} set={set} mine={ready ? mine : null} />;
  const outcome = r ? (
    <div className={`outcome ${stale ? 'stale' : ''}`}>
      {view === 'result' && <Verdict r={r} me={me} />}
      {view === 'sides' && <Sides r={r} />}
      {view === 'fight' && <Watch r={r} me={me} />}
    </div>
  ) : (
    <div className="waiting">
      <GameIcon kind="ui" id="arena-7" size={96} />
      {!ready ? <><p className="note">First your own build: it needs at least a weapon.</p><span className="bar-actions">{editBtn}{example}</span></>
        : <><p className="note">Type in your opponent's total Damage and Health to see who wins.</p>{!wide && <button type="button" className="btn b-green" onClick={() => setTab('opp')}><span>Enter the opponent</span></button>}</>}
    </div>
  );
  const help = (
    <Help title="PvP" h={480}>
      <p>Open your opponent's profile in the game. Copy their total Damage and total Health, then tap each item, pet and the mount for the grey % lines. The more you fill in, the better the answer. Attack Speed, Double Chance and Lifesteal matter most.</p>
      <p>Your build then fights them {FIGHTS} times with the Arena rules: {rules.arenaSeconds} s, then the higher Health % wins; crits, double hits, blocks, lifesteal and regen; skills from 4 s on.</p>
      <p>It is an estimate. It leaves out walking, and assumes they have three pets and a mount. The verdict goes by the margin: under 5% is too close to call, however many of the fights you win.</p>
    </Help>
  );
  return wide ? (
    <Page scene="underworld" title="PvP" className="cmp-screen pvp" note="Type in an opponent and see if you would beat them." head={(
      <div className="strip">
        <span className="bstrip-stats"><b>You</b><GameIcon kind="ui" id="power" size={22} /><b>{fmt(mine.power)}</b><Vals damage={mine.totalDamage} health={mine.health} /></span>
        <SyncNote sync={sync} />
        <span className="bar-actions">{editBtn}{example}{help}</span>
      </div>
    )}>
      <div className="lab">
        <Win fill title="Opponent" tone="red" icon={<GameIcon kind="ui" id="arena-5" size={30} />}>{form}</Win>
        <Win fill title="Arena" tone="yellow" icon={<GameIcon kind="ui" id="arena-7" size={30} />} className="arena"
          aside={<Seg label="Result" value={view} onChange={setTab} items={[{ id: 'result', label: 'Result' }, { id: 'sides', label: 'Side by side' }, { id: 'fight', label: 'Fight' }]} />}>
          {outcome}
        </Win>
      </div>
    </Page>
  ) : (
    <Page scene="underworld" title="PvP" className="cmp-screen pvp" head={(
      <>
        <div className="tabrow"><Tabs label="PvP" value={view} onChange={setTab} items={TABS} />{help}</div>
        {view === 'opp' && (r
          ? <button type="button" className={`banner v-${verdictOf(r).call}`} onClick={() => setTab('result')}><GameIcon kind="ui" id={{ up: 'up', down: 'down', even: 'power' }[verdictOf(r).call]} size={22} /><span><b>{verdictOf(r).text}</b>{isBare(r) ? ' for a real answer.' : <> Won {share(r.sim.wins[0], r.sim.fights)} of the fights.</>}</span><i aria-hidden="true">›</i></button>
          : !ready && <button type="button" className="banner" onClick={() => setTab('you')}><span>Fill in your own build first.</span><i aria-hidden="true">›</i></button>)}
      </>
    )}>
      <Win fill className={view === 'opp' || view === 'you' ? '' : 'arena'}>
        {view === 'opp' ? form : view === 'you' ? <YourBuild build={build} stats={mine}><SyncNote sync={sync} /><span className="bar-actions">{editBtn}{example}</span></YourBuild> : outcome}
      </Win>
    </Page>
  );
}

export function PvpPage() { return <FmPage title="PvP"><PvpView /></FmPage>; }
