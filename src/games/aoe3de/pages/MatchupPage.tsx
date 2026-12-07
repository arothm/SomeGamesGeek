import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Img from '../../../components/Img';
import { civById, civs } from '../data';
import { cardLabel, isTeamCard } from '../cards';
import { analyzeMatchup, type ArmyPick, type MatchupResult, type MatrixData } from '../engine/matchup';
import { analyzeTeam, TEAM_ROLES, type TeamMember, type TeamResult } from '../engine/team';
import type { Deck } from '../engine/deck';
import { OPENINGS } from '../profiles';
import type { Unit } from '../types';
import CivPicker from '../components/CivPicker';
import UnitChip from '../components/UnitChip';

const AGE_LABEL = { 1: 'Age I · Exploration', 2: 'Age II · Commerce', 3: 'Age III · Fortress', 4: 'Age IV+ · Industrial / Imperial' } as const;
const SIZES = [1, 2, 3, 4] as const;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** `n` civ ids from a comma list; unknown or missing entries are empty slots. */
const idList = (s: string | null, n: number) => {
  const a = (s ?? '').split(',');
  return Array.from({ length: n }, (_, i) => (civById.has(a[i]) ? a[i] : ''));
};

type Slot = { side: 'team' | 'enemy'; i: number };

export default function MatchupPage() {
  const [params, setParams] = useSearchParams();
  const size = Math.min(4, Math.max(1, Number((params.get('mode') ?? '1')[0]) || 1));
  const you = idList(params.get('you'), 1)[0];
  const allies = idList(params.get('allies'), size - 1);
  const vs = idList(params.get('vs'), size);
  const teamIds = [you, ...allies];

  const write = (n: number, team: string[], enemy: string[]) => {
    const next = new URLSearchParams();
    if (n > 1) next.set('mode', `${n}v${n}`);
    next.set('you', team[0] ?? '');
    if (n > 1) next.set('allies', team.slice(1, n).join(','));
    next.set('vs', enemy.slice(0, n).join(','));
    setParams(next, { replace: true });
  };

  const [showGrid, setShowGrid] = useState(false);
  const [active, setActive] = useState<Slot | null>(null);

  const opp = vs[0];
  const result = useMemo(() => (size === 1 && you && opp ? analyzeMatchup(you, opp) : null), [size, you, opp]);
  // Keyed on the ids as text so the analysis only reruns when a pick changes.
  const teamKey = size > 1 ? `${teamIds.join(',')}|${vs.join(',')}` : '';
  const teamResult = useMemo(() => {
    const [t, e] = teamKey.split('|').map((x) => x.split(','));
    return teamKey && t.every(Boolean) && e.every(Boolean) ? analyzeTeam(t, e) : null;
  }, [teamKey]);

  const setMode = (n: number) => {
    setActive(null);
    setShowGrid(false);
    write(n, teamIds, vs);
  };

  // Team mode: the slot being picked is the one the user clicked, else the first empty one.
  const firstEmpty = (team: string[], enemy: string[]): Slot | null => {
    const t = team.findIndex((x) => !x);
    if (t >= 0) return { side: 'team', i: t };
    const e = enemy.findIndex((x) => !x);
    return e >= 0 ? { side: 'enemy', i: e } : null;
  };
  const slot = active ?? (teamResult ? null : firstEmpty(teamIds, vs));
  const slotLabel = (s: Slot) => (s.side === 'team' ? (s.i === 0 ? 'You' : `Ally ${s.i}`) : `Enemy ${s.i + 1}`);
  const pick = (id: string) => {
    if (!slot) return;
    const team = [...teamIds], enemy = [...vs];
    (slot.side === 'team' ? team : enemy)[slot.i] = id;
    write(size, team, enemy);
    setActive(firstEmpty(team, enemy));
  };

  return (
    <div className="page">
      <section className="hero compact">
        <p className="eyebrow">Age of Empires III: DE</p>
        <h1>Matchup Advisor</h1>
        <p className="lead">
          {size === 1
            ? 'Pick your civilization and your opponent’s. You get a game plan, army composition, deck and the key strengths and weaknesses on both sides.'
            : 'Pick your civilization, your allies’ and the enemy team’s. You get your role on the team, a game plan, an army that works next to your allies’, a deck with the right TEAM cards and who on your team answers each enemy unit.'}
        </p>
      </section>

      <div className="tabs mode-tabs" role="tablist" aria-label="Game size">
        {SIZES.map((n) => (
          <button key={n} role="tab" aria-selected={size === n} className={size === n ? 'active' : ''} onClick={() => setMode(n)}>
            {n}v{n}
          </button>
        ))}
      </div>

      {size === 1 ? (
        <>
          {result && !showGrid ? (
            <div className="picker-compact">
              <CivSelect label="You play" value={you} onChange={(id) => write(1, [id], vs)} />
              <div className="vs-badge small-vs">VS</div>
              <CivSelect label="Opponent plays" value={vs[0]} onChange={(id) => write(1, [you], [id])} />
              <button className="btn small-btn" onClick={() => setShowGrid(true)}>Show all civs</button>
            </div>
          ) : (
            <>
              <div className="picker-pair">
                <CivPicker label="You play" value={you} onChange={(id) => write(1, [id], vs)} />
                <div className="vs-badge">VS</div>
                <CivPicker label="Opponent plays" value={vs[0]} onChange={(id) => write(1, [you], [id])} />
              </div>
              {result && <div className="center pad-sm"><button className="btn" onClick={() => setShowGrid(false)}>Hide civ grid</button></div>}
            </>
          )}
          {!result && <p className="center muted pad">Select both civilizations to see the matchup.</p>}
          {result && <Result r={result} onSwap={() => write(1, vs, [you])} />}
        </>
      ) : (
        <>
          <div className="team-slots">
            <SlotColumn title="Your team" ids={teamIds} side="team" slot={slot} label={slotLabel} onSelect={setActive} />
            <div className="vs-badge small-vs">VS</div>
            <SlotColumn title="Enemy team" ids={vs} side="enemy" slot={slot} label={slotLabel} onSelect={setActive} />
          </div>
          <p className="center muted small">Each player faces the enemy in the same row. Click a slot to change its civilization.</p>
          {slot && (
            <>
              <CivPicker
                label={`Pick a civilization for: ${slotLabel(slot)}`}
                value={(slot.side === 'team' ? teamIds : vs)[slot.i]}
                onChange={pick}
              />
              {teamResult && <div className="center pad-sm"><button className="btn" onClick={() => setActive(null)}>Done</button></div>}
            </>
          )}
          {!teamResult && !slot && <p className="center muted pad">Pick a civilization for every slot to see the matchup.</p>}
          {teamResult && (
            <TeamResultView
              r={teamResult}
              onSwap={() => {
                setActive(null);
                write(size, vs, teamIds);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

function SlotColumn({ title, ids, side, slot, label, onSelect }: {
  title: string; ids: string[]; side: Slot['side']; slot: Slot | null; label: (s: Slot) => string; onSelect: (s: Slot) => void;
}) {
  return (
    <div className={`team-col ${side}`}>
      <div className="civ-picker-label">{title}</div>
      {ids.map((id, i) => {
        const civ = civById.get(id);
        const s = { side, i };
        const on = slot?.side === side && slot.i === i;
        return (
          <button key={i} type="button" className={`team-slot ${on ? 'active' : ''} ${civ ? '' : 'empty'}`} onClick={() => onSelect(s)} aria-pressed={on}>
            <span className="team-slot-who">{label(s)}</span>
            {civ ? <Img src={civ.flag} alt={civ.name} className="civ-chip-flag" /> : <span className="team-slot-blank" />}
            <span className="team-slot-name">{civ ? civ.name : 'Choose…'}</span>
          </button>
        );
      })}
    </div>
  );
}

function Banner({ left, right, favor, favorLabel, onSwap }: {
  left: { id: string; name: string; flag?: string | null; note?: string }[];
  right: { id: string; name: string; flag?: string | null; note?: string }[];
  favor: number; favorLabel: string; onSwap: () => void;
}) {
  const pct = Math.round(50 + favor * 40);
  const side = (xs: typeof left, cls: string) =>
    xs.length === 1 ? (
      <Link to={`/aoe3de/civs/${xs[0].id}`} className={`banner-side ${cls}`}>
        <Img src={xs[0].flag} alt={xs[0].name} className="banner-flag" />
        <strong>{xs[0].name}</strong>
      </Link>
    ) : (
      <div className={`banner-team ${cls}`}>
        {xs.map((c, i) => (
          <Link key={i} to={`/aoe3de/civs/${c.id}`} className="banner-member">
            <Img src={c.flag} alt={c.name} className="banner-flag-sm" />
            <span>{c.name}{c.note && <span className="tag key">{c.note}</span>}</span>
          </Link>
        ))}
      </div>
    );
  return (
    <section className="matchup-banner">
      {side(left, '')}
      <div className="banner-mid">
        <div className={`favor favor-${favor > 0.08 ? 'up' : favor < -0.08 ? 'down' : 'even'}`}>{favorLabel}</div>
        <div className="favor-bar" title={`Estimated edge: ${pct}%`}><i style={{ width: `${pct}%` }} /></div>
        <button className="btn small-btn" onClick={onSwap}>⇄ Swap sides</button>
      </div>
      {side(right, 'right')}
    </section>
  );
}

function Result({ r, onSwap }: { r: MatchupResult; onSwap: () => void }) {
  return (
    <div className="result" id="result">
      <Banner left={[r.you]} right={[r.opp]} favor={r.favor} favorLabel={r.favorLabel} onSwap={onSwap} />

      <section className="panel strategy-panel">
        <p className="eyebrow">Recommended strategy</p>
        <h2>{r.openingName}</h2>
        <p className="muted">{OPENINGS[r.opening].summary}</p>
        <p><strong>Why:</strong> {cap(r.openingWhy)}</p>
        <Plan steps={r.plan} />
        <div className="watch">
          <strong>⚠ What the {r.opp.name} usually do:</strong> {r.watchOut}
        </div>
      </section>

      <section className="grid-2">
        <ArmyPanel title="Army combo · Commerce Age" picks={r.army.age2} />
        <ArmyPanel title="Army combo · Fortress Age" picks={r.army.age3} />
      </section>

      {r.threats.length > 0 && (
        <section className="panel">
          <h3>Their counters to watch for</h3>
          <div className="threats">
            {r.threats.map((t) => (
              <div key={t.unit.id + t.vs.id} className="threat">
                <UnitChip unit={t.unit} sub={t.reason} />
                <span className="muted">beats your</span>
                <UnitChip unit={t.vs} />
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="grid-3">
        <div className="panel good"><h3>Your advantages</h3><ul>{r.yourAdvantages.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
        <div className="panel bad"><h3>Opponent’s advantages</h3><ul>{r.oppAdvantages.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
        <div className="panel warn">
          <h3>Opponent’s weaknesses</h3>
          <ul>{r.oppWeaknesses.map((s, i) => <li key={i}>{s}</li>)}</ul>
          <h4>How to exploit them</h4>
          <ul>{r.oppP.exploit.map((s, i) => <li key={i}>{s}</li>)}</ul>
        </div>
      </section>

      <DeckPanel deck={r.deck} note={<><span className="tag key">★ key</span> = core card for {r.you.name}; the rest are picked for this army and opening.</>} />
      <MatrixPanel m={r.matrix} />
      <Disclaimer />
    </div>
  );
}

function TeamResultView({ r, onSwap }: { r: TeamResult; onSwap: () => void }) {
  const you = r.team[0];
  const facing = r.enemies[0];
  const flags = (ms: TeamMember[], mine: boolean) => ms.map((m, i) => ({ ...m.civ, note: mine && i === 0 ? 'You' : undefined }));
  return (
    <div className="result" id="result">
      <Banner left={flags(r.team, true)} right={flags(r.enemies, false)} favor={r.favor} favorLabel={r.favorLabel} onSwap={onSwap} />

      <section className="panel strategy-panel">
        <p className="eyebrow">Your role · {TEAM_ROLES[you.role].name}</p>
        <h2>{r.openingName}</h2>
        <p className="muted">{OPENINGS[r.opening].summary}</p>
        <p><strong>Why:</strong> {cap(r.openingWhy)}</p>
        <Plan steps={r.plan} />
        <div className="watch">
          <strong>⚠ What the {facing.civ.name} across from you usually do:</strong> {facing.p.gameplan}
        </div>
      </section>

      <section className="grid-2">
        <ArmyPanel title="Your army · Commerce Age" picks={you.army.age2} />
        <ArmyPanel title="Your army · Fortress Age" picks={you.army.age3} />
      </section>

      <section className="grid-2">
        <div className="panel good">
          <h3>Your team</h3>
          <div className="stack-sm">{r.team.map((m, i) => <Member key={i} m={m} you={i === 0} />)}</div>
        </div>
        <div className="panel bad">
          <h3>Enemy team</h3>
          <div className="stack-sm">{r.enemies.map((m, i) => <Member key={i} m={m} enemy />)}</div>
        </div>
      </section>

      <section className="panel">
        <h3>Who answers each enemy unit</h3>
        <p className="muted small">Each unit in the enemy Fortress Age armies, and the units on your team that win an equal-resource fight against it.</p>
        <div className="table-wrap">
          <table className="coverage">
            <thead><tr><th>Their unit</th><th>Your team’s best answers</th></tr></thead>
            <tbody>
              {r.coverage.map((c) => (
                <tr key={c.unit.id}>
                  <td><UnitChip unit={c.unit} sub={c.owners.map((o) => o.name).join(', ')} /></td>
                  <td>
                    {c.answers.length ? (
                      <div className="answers">
                        {c.answers.map((a) => (
                          <div key={a.who.id + a.unit.id} className="answer" title={a.why}>
                            <MiniUnit u={a.unit} />
                            <span className="small muted">{a.who.name} · {a.value.toFixed(2)}× · {a.why}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <span className="bad-text">Nobody on your team trades cost-efficiently into it — avoid taking even fights against it.</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {r.threats.length > 0 && (
        <section className="panel">
          <h3>Their counters to your army</h3>
          <div className="threats">
            {r.threats.map((t) => (
              <div key={t.unit.id + t.vs.id} className="threat">
                <UnitChip unit={t.unit} sub={`${t.owners.map((o) => o.name).join(', ')} · ${t.reason}`} />
                <span className="muted">beats your</span>
                <UnitChip unit={t.vs} />
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="grid-2">
        <div className="panel good"><h3>Your team’s advantages</h3><Advantages xs={r.teamAdvantages} /></div>
        <div className="panel bad"><h3>Enemy team’s advantages</h3><Advantages xs={r.enemyAdvantages} /></div>
      </section>

      <DeckPanel
        deck={r.deck}
        note={<><span className="tag key">★ key</span> = core card for {you.civ.name}. <span className="tag">Team</span> = TEAM card: its bonus also goes to your allies.</>}
      />
      <MatrixPanel m={r.matrix} />
      <Disclaimer />
    </div>
  );
}

function Member({ m, you, enemy }: { m: TeamMember; you?: boolean; enemy?: boolean }) {
  return (
    <div className="member">
      <div className="member-head">
        <Img src={m.civ.flag} alt={m.civ.name} className="civ-chip-flag" />
        <Link to={`/aoe3de/civs/${m.civ.id}`}><strong>{m.civ.name}</strong></Link>
        {you && <span className="tag key">You</span>}
        <span className="tag">{TEAM_ROLES[m.role].name}</span>
      </div>
      <div className="small muted">{cap(m.roleWhy)} · faces the {m.facing.name}</div>
      <div className="member-army"><span className="member-age">Commerce</span>{m.army.age2.map((p) => <MiniUnit key={p.unit.id} u={p.unit} />)}</div>
      <div className="member-army"><span className="member-age">Fortress</span>{m.army.age3.map((p) => <MiniUnit key={p.unit.id} u={p.unit} />)}</div>
      {enemy && (
        <details className="member-more">
          <summary>What they do and how to beat them</summary>
          <p className="small">{m.p.gameplan}</p>
          <ul className="small">{[...m.p.weaknesses, ...m.p.exploit].map((s, i) => <li key={i}>{s}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

function MiniUnit({ u }: { u: Unit }) {
  return (
    <Link to={`/aoe3de/units/${u.id}`} className="mini-unit" title={u.name}>
      <Img src={u.icon} alt={u.name} size={26} rounded />
      <span>{u.name}</span>
    </Link>
  );
}

function Advantages({ xs }: { xs: string[] }) {
  return xs.length ? <ul>{xs.map((s, i) => <li key={i}>{s}</li>)}</ul> : <p className="muted small">No clear edge on our ratings.</p>;
}

function Plan({ steps }: { steps: { phase: string; text: string }[] }) {
  return (
    <ol className="plan">
      {steps.map((s, i) => (
        <li key={i}><span className="plan-phase">{s.phase}</span><span>{s.text}</span></li>
      ))}
    </ol>
  );
}

function DeckPanel({ deck, note }: { deck: Deck; note: ReactNode }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h3>Your best deck · {deck.size} cards</h3>
        <span className="muted small">{note}</span>
      </div>
      <div className="deck">
        {([1, 2, 3, 4] as const).map((age) => (
          <div key={age} className="deck-col">
            <div className="deck-age">{AGE_LABEL[age]} <span className="muted">({deck.byAge[age].length})</span></div>
            {deck.byAge[age].map(({ card, key, why }) => (
              <div key={card.id} className={`deck-card ${key ? 'key' : ''}`} title={card.description}>
                <Img src={card.icon} alt={card.name} size={40} />
                <div>
                  <div className="deck-card-name">{key && '★ '}{cardLabel(card.name)}{isTeamCard(card) && <span className="tag">Team</span>}</div>
                  <div className="small muted">{why}</div>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function MatrixPanel({ m }: { m: MatrixData }) {
  const [all, setAll] = useState(false);
  const g = all ? m.all : m;
  const extra = m.all.mine.length + m.all.theirs.length - m.mine.length - m.theirs.length;
  const picked = new Set([...m.mine, ...m.theirs].map((u) => u.id));
  const rec = (u: Unit) => (all && picked.has(u.id) ? 'rec' : undefined);
  return (
    <section className="panel">
      <div className="panel-head">
        <h3>Unit matchup matrix</h3>
        {extra > 0 && (
          <label className="toggle">
            <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
            Show all units
          </label>
        )}
      </div>
      <p className="muted small">
        Estimated cost-efficiency of your units (rows) against theirs (columns). Above 1.0 means your unit wins an equal-resource fight.{' '}
        {all
          ? <>Showing every regular military unit up to the Fortress Age; the recommended armies are <span className="rec-key">highlighted</span>. Mercenaries, outlaws, native warriors and heroes are left out.</>
          : 'Showing the recommended armies on both sides.'}
      </p>
      <div className="table-wrap">
        <table className="matrix">
          <thead>
            <tr>
              <th />
              {g.theirs.map((t) => (
                <th key={t.id} title={t.name} className={rec(t)}><Img src={t.icon} alt={t.name} size={36} rounded /><div className="small">{t.name}</div></th>
              ))}
            </tr>
          </thead>
          <tbody>
            {g.mine.map((u, i) => (
              <tr key={u.id}>
                <th className={`row-head ${rec(u) ?? ''}`}><Img src={u.icon} alt={u.name} size={32} rounded /> {u.name}</th>
                {g.values[i].map((v, j) => (
                  <td key={j} className="cell" style={{ background: heat(v) }}>{v.toFixed(2)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Disclaimer() {
  return (
    <p className="muted small center">
      Advice is generated from unit stats and civ profiles. Balance patches change things — treat it as a starting point, not gospel.
    </p>
  );
}

function CivSelect({ label, value, onChange }: { label: string; value: string; onChange: (id: string) => void }) {
  const civ = civById.get(value);
  return (
    <label className="civ-select">
      <span className="small muted">{label}</span>
      <span className="civ-select-row">
        <Img src={civ?.flag} alt={civ?.name ?? ''} className="flag-sm" />
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          {civs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </span>
    </label>
  );
}

function ArmyPanel({ title, picks }: { title: string; picks: ArmyPick[] }) {
  return (
    <div className="panel">
      <h3>{title}</h3>
      <div className="comp-bar">
        {picks.map((p, i) => <i key={p.unit.id} className={`seg-${i}`} style={{ width: `${p.share}%` }}>{p.share}%</i>)}
      </div>
      <div className="stack-sm">
        {picks.map((p, i) => (
          <div key={p.unit.id} className="pick">
            <span className={`dot seg-${i}`} />
            <UnitChip unit={p.unit} sub={`${p.share}% · ${p.role}`} />
            <span className="pick-reason">{p.reason}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function heat(v: number) {
  const t = Math.max(-1, Math.min(1, Math.log(v) / Math.log(2.5)));
  return t >= 0 ? `rgba(76, 175, 110, ${0.15 + t * 0.55})` : `rgba(214, 84, 84, ${0.15 - t * 0.55})`;
}
