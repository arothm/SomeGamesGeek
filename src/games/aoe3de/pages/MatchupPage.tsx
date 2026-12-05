import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Img from '../../../components/Img';
import { civById, civs } from '../data';
import { cardLabel, isTeamCard } from '../cards';
import { analyzeMatchup, type ArmyPick, type MatchupResult } from '../engine/matchup';
import { OPENINGS } from '../profiles';
import CivPicker from '../components/CivPicker';
import UnitChip from '../components/UnitChip';

const AGE_LABEL = { 1: 'Age I · Exploration', 2: 'Age II · Commerce', 3: 'Age III · Fortress', 4: 'Age IV+ · Industrial / Imperial' } as const;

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
        <p className="eyebrow">Age of Empires III: DE</p>
        <h1>1v1 Matchup Advisor</h1>
        <p className="lead">Pick your civilization and your opponent’s. You get a game plan, army composition, deck and the key strengths and weaknesses on both sides.</p>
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

function Result({ r, onSwap }: { r: MatchupResult; onSwap: () => void }) {
  const pct = Math.round(50 + r.favor * 40);
  return (
    <div className="result" id="result">
      <section className="matchup-banner">
        <Link to={`/aoe3de/civs/${r.you.id}`} className="banner-side">
          <Img src={r.you.flag} alt={r.you.name} className="banner-flag" />
          <strong>{r.you.name}</strong>
        </Link>
        <div className="banner-mid">
          <div className={`favor favor-${r.favor > 0.08 ? 'up' : r.favor < -0.08 ? 'down' : 'even'}`}>{r.favorLabel}</div>
          <div className="favor-bar" title={`Estimated edge: ${pct}%`}><i style={{ width: `${pct}%` }} /></div>
          <button className="btn small-btn" onClick={onSwap}>⇄ Swap sides</button>
        </div>
        <Link to={`/aoe3de/civs/${r.opp.id}`} className="banner-side right">
          <Img src={r.opp.flag} alt={r.opp.name} className="banner-flag" />
          <strong>{r.opp.name}</strong>
        </Link>
      </section>

      <section className="panel strategy-panel">
        <p className="eyebrow">Recommended strategy</p>
        <h2>{r.openingName}</h2>
        <p className="muted">{OPENINGS[r.opening].summary}</p>
        <p><strong>Why:</strong> {r.openingWhy.charAt(0).toUpperCase() + r.openingWhy.slice(1)}</p>
        <ol className="plan">
          {r.plan.map((s, i) => (
            <li key={i}><span className="plan-phase">{s.phase}</span><span>{s.text}</span></li>
          ))}
        </ol>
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

      <section className="panel">
        <div className="panel-head">
          <h3>Your best deck · {r.deck.size} cards</h3>
          <span className="muted small"><span className="tag key">★ key</span> = core card for {r.you.name}; the rest are picked for this army and opening.</span>
        </div>
        <div className="deck">
          {([1, 2, 3, 4] as const).map((age) => (
            <div key={age} className="deck-col">
              <div className="deck-age">{AGE_LABEL[age]} <span className="muted">({r.deck.byAge[age].length})</span></div>
              {r.deck.byAge[age].map(({ card, key, why }) => (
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

      <section className="panel">
        <h3>Unit matchup matrix</h3>
        <p className="muted small">Estimated cost-efficiency of your units (rows) against theirs (columns). Above 1.0 means your unit wins an equal-resource fight.</p>
        <div className="table-wrap">
          <table className="matrix">
            <thead>
              <tr>
                <th />
                {r.matrix.theirs.map((t) => (
                  <th key={t.id} title={t.name}><Img src={t.icon} alt={t.name} size={36} rounded /><div className="small">{t.name}</div></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.matrix.mine.map((m, i) => (
                <tr key={m.id}>
                  <th className="row-head"><Img src={m.icon} alt={m.name} size={32} rounded /> {m.name}</th>
                  {r.matrix.values[i].map((v, j) => (
                    <td key={j} className="cell" style={{ background: heat(v) }}>{v.toFixed(2)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <p className="muted small center">
        Advice is generated from unit stats on the wiki plus our civ profiles. Balance patches change things — treat it as a starting point, not gospel.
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
