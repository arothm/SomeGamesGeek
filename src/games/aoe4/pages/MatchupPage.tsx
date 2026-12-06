import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Img from '../../../components/Img';
import { civById, civGroups } from '../data';
import { AGE_LABEL, analyzeMatchup, OPENINGS, PHASES, type ArmyPick, type MatchupResult } from '../engine/matchup';
import { CivPicker, UnitChip } from '../components/Bits';

export default function MatchupPage() {
  const [params, setParams] = useSearchParams();
  const you = params.get('you') ?? '';
  const vs = params.get('vs') ?? '';
  const set = (k: 'you' | 'vs', v: string) => {
    const next = new URLSearchParams(params);
    next.set(k, v);
    setParams(next, { replace: true });
  };
  const result = useMemo(() => (you && vs ? analyzeMatchup(you, vs) : null), [you, vs]);
  const [showGrid, setShowGrid] = useState(false);
  const compact = !!result && !showGrid;

  return (
    <div className="page">
      <section className="hero compact">
        <p className="eyebrow">Age of Empires IV</p>
        <h1>1v1 Matchup Advisor</h1>
        <p className="lead">Pick your civilization and your opponent’s. You get an opening, landmark picks, an army for each age and the counters to watch for, worked out from both rosters.</p>
      </section>

      {compact ? (
        <div className="picker-compact">
          <CivSelect label="You play" value={you} onChange={(id) => set('you', id)} />
          <div className="vs-badge small-vs">VS</div>
          <CivSelect label="Opponent plays" value={vs} onChange={(id) => set('vs', id)} />
          <button className="btn small-btn" onClick={() => setShowGrid(true)}>Show all civs</button>
        </div>
      ) : (
        <>
          <div className="picker-pair">
            <CivPicker label="You play" value={you} onChange={(id) => set('you', id)} />
            <div className="vs-badge">VS</div>
            <CivPicker label="Opponent plays" value={vs} onChange={(id) => set('vs', id)} />
          </div>
          {result && <div className="center pad-sm"><button className="btn" onClick={() => setShowGrid(false)}>Hide civ grid</button></div>}
        </>
      )}

      {!result && <p className="center muted pad">Select both civilizations to see the matchup.</p>}
      {result && <Result r={result} onSwap={() => setParams({ you: vs, vs: you }, { replace: true })} />}
    </div>
  );
}

const pct = (v: number) => `${v >= 0 ? '+' : '−'}${Math.round((Math.exp(Math.abs(v)) - 1) * 100)}%`;

function Result({ r, onSwap }: { r: MatchupResult; onSwap: () => void }) {
  const bar = Math.round(50 + r.favor * 40);
  return (
    <div className="result">
      <section className="matchup-banner">
        <Link to={`/aoe4/civs/${r.you.id}`} className="banner-side">
          <Img src={r.you.flag} alt={r.you.name} className="a4-crest-banner" />
          <strong>{r.you.name}</strong>
        </Link>
        <div className="banner-mid">
          <div className={`favor favor-${r.favor > 0.08 ? 'up' : r.favor < -0.08 ? 'down' : 'even'}`}>{r.favorLabel}</div>
          <div className="favor-bar" title={`Estimated edge: ${bar}%`}><i style={{ width: `${bar}%` }} /></div>
          <div className="a4-edges">
            {PHASES.map((a) => (
              <span key={a} className={r.edges[a] > 0.03 ? 'up' : r.edges[a] < -0.03 ? 'down' : ''} title={`Army trade efficiency in the ${AGE_LABEL[a]}`}>
                {AGE_LABEL[a].replace(' Age', '')} {pct(r.edges[a])}
              </span>
            ))}
          </div>
          <button className="btn small-btn" onClick={onSwap}>⇄ Swap sides</button>
        </div>
        <Link to={`/aoe4/civs/${r.opp.id}`} className="banner-side right">
          <Img src={r.opp.flag} alt={r.opp.name} className="a4-crest-banner" />
          <strong>{r.opp.name}</strong>
        </Link>
      </section>

      <section className="panel strategy-panel">
        <p className="eyebrow">Recommended strategy</p>
        <h2>{OPENINGS[r.opening].name}</h2>
        <p className="muted">{OPENINGS[r.opening].summary}</p>
        <p><strong>Why:</strong> {r.openingWhy.charAt(0).toUpperCase() + r.openingWhy.slice(1)}</p>
        <ol className="plan">
          {r.plan.map((s, i) => <li key={i}><span className="plan-phase">{s.phase}</span><span>{s.text}</span></li>)}
        </ol>
      </section>

      {r.landmarks.length > 0 && (
        <section className="panel">
          <h3>Landmarks to build</h3>
          <div className="a4-lm-picks">
            {r.landmarks.map((l, i) => (
              <div key={i} className="a4-lm-pick">
                <span className="plan-phase">{l.age ? `${l.age.replace(' Age', '')} → ${['Feudal', 'Castle', 'Imperial'][['Dark Age', 'Feudal Age', 'Castle Age'].indexOf(l.age)] ?? ''}` : 'Landmark'}</span>
                <Img src={l.pick.icon} alt={l.pick.name} size={48} className="a4-icon" />
                <div>
                  <strong>{l.pick.name}</strong>
                  <div className="small">{l.pick.text}</div>
                  <div className="small muted">{l.why}{l.other.length > 0 && ` Instead: ${l.other.map((o) => o.name).join(', ')}.`}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="grid-3">
        {PHASES.map((a) => <ArmyPanel key={a} title={`Army · ${AGE_LABEL[a]}`} picks={r.army[a]} />)}
      </section>

      <section className="panel">
        <h3>What the {r.opp.name} will likely field</h3>
        <div className="a4-expected">
          {PHASES.map((a) => (
            <div key={a}>
              <div className="small muted">{AGE_LABEL[a]}</div>
              <div className="chip-row">{r.expected[a].map((u) => <UnitChip key={u.id} unit={u} />)}</div>
            </div>
          ))}
        </div>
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
        <div className="panel warn"><h3>Opponent’s weaknesses</h3><ul>{r.oppWeaknesses.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
      </section>

      <section className="panel">
        <h3>Unit matchup matrix</h3>
        <p className="muted small">Estimated cost-efficiency of your units (rows) against theirs (columns) from the Castle Age on. Above 1.0 means your unit wins an equal-resource fight.</p>
        <div className="table-wrap">
          <table className="matrix">
            <thead>
              <tr>
                <th />
                {r.matrix.theirs.map((t) => <th key={t.id} title={t.name}><Img src={t.icon} alt={t.name} size={36} className="a4-icon" /><div className="small">{t.name}</div></th>)}
              </tr>
            </thead>
            <tbody>
              {r.matrix.mine.map((m, i) => (
                <tr key={m.id}>
                  <th className="row-head"><Img src={m.icon} alt={m.name} size={32} className="a4-icon" /> {m.name}</th>
                  {r.matrix.values[i].map((v, j) => <td key={j} className="cell" style={{ background: heat(v) }}>{v.toFixed(2)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <p className="muted small center">
        Worked out from wiki unit stats (damage, bonus damage, armor, HP, cost, range), each civ’s roster and landmark descriptions. It ignores technologies and micro, so treat it as a starting point.
      </p>
    </div>
  );
}

function CivSelect({ label, value, onChange }: { label: string; value: string; onChange: (id: string) => void }) {
  const civ = civById.get(value);
  return (
    <label className="civ-select">
      <span className="small muted">{label}</span>
      <span className="civ-select-row">
        <Img src={civ?.flag} alt={civ?.name ?? ''} className="a4-crest-xs" />
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          {civGroups().map(([g, cs]) => <optgroup key={g} label={g}>{cs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}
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
