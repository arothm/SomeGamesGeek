import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Img from '../../../components/Img';
import { champions, championById, POSITIONS } from '../data';
import type { Champion, MetaRates, Position } from '../types';
import { analyzeMatchup, type Matchup } from '../engine/matchup';
import { ARCHETYPE_LABEL } from '../engine/kit';
import ChampionPicker from '../components/ChampionPicker';
import { ChampIcon, ItemIcon, RuneIcon, SpellIcon, TierBadge, WinRate } from '../components/Icons';

function ChampSelect({ value, onChange, label }: { value: string; onChange: (id: string) => void; label: string }) {
  const c = championById.get(value);
  return (
    <label className="wr-select">
      <span className="muted small">{label}</span>
      <span className="wr-select-row">
        {c && <ChampIcon c={c} size={40} />}
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          {champions.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </span>
    </label>
  );
}

export default function MatchupPage() {
  const [params, setParams] = useSearchParams();
  const you = params.get('you') ?? '';
  const vs = params.get('vs') ?? '';
  const laneParam = (params.get('lane') ?? '') as Position | '';
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) if (v) next.set(k, v); else next.delete(k);
    setParams(next, { replace: true });
  };
  const m = useMemo(() => (you && vs ? analyzeMatchup(you, vs, laneParam || undefined) : null), [you, vs, laneParam]);

  return (
    <div className="page">
      <section className="hero compact">
        <div className="eyebrow">Wild Rift · 1v1 Matchup</div>
        <h1>Who are you facing?</h1>
        {!m && <p className="lead">Pick your champion and your opponent's. You'll get a lane plan, the abilities to respect, both sides' advantages, their weaknesses and an adapted build with runes and spells.</p>}
      </section>

      {m ? (
        <div className="wr-compact-picker">
          <ChampSelect label="You" value={you} onChange={(id) => set({ you: id })} />
          <button className="wr-swap" onClick={() => set({ you: vs, vs: you })} title="Swap sides">⇄</button>
          <ChampSelect label="Opponent" value={vs} onChange={(id) => set({ vs: id })} />
          <label className="wr-select">
            <span className="muted small">Lane</span>
            <select value={m.lane ?? ''} onChange={(e) => set({ lane: e.target.value })}>
              {POSITIONS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </select>
          </label>
          <button className="btn small-btn" onClick={() => setParams({}, { replace: true })}>New matchup</button>
        </div>
      ) : (
        <div className="wr-picker-pair">
          <ChampionPicker label="You play" value={you} onChange={(id) => set({ you: id })} accent="blue" />
          <div className="wr-vs">VS</div>
          <ChampionPicker label="Opponent" value={vs} onChange={(id) => set({ vs: id })} accent="red" />
        </div>
      )}

      {m && <Result m={m} />}
    </div>
  );
}

function Side({ c, side, r }: { c: Champion; side: 'blue' | 'red'; r?: MetaRates }) {
  return (
    <Link to={`/wildrift/champions/${c.id}`} className={`wr-banner-side ${side}`}>
      <Img src={c.splash} alt={c.name} className="wr-banner-art" />
      <span className="wr-banner-name">
        <strong>{c.name}</strong>
        <small>{c.title}</small>
        {r && <small className="wr-banner-meta"><TierBadge tier={r.tier} size="sm" /> <WinRate v={r.win} /> win</small>}
      </span>
    </Link>
  );
}

const THREAT_TXT = { minor: 'a minor threat', even: 'an even matchup', major: 'a major threat', extreme: 'an extreme threat' } as const;

function Result({ m }: { m: Matchup }) {
  const [lvl, setLvl] = useState(0);
  const b = m.build;
  const pct = Math.round(50 + m.score * 50);
  return (
    <div className="result">
      <section className="wr-banner">
        <Side c={m.you} side="blue" r={m.meta.yourRates} />
        <div className="wr-banner-mid">
          <span className={`favor favor-${m.verdict.tone}`}>{m.verdict.label}</span>
          <div className="wr-favor-bar" title={`${pct}% / ${100 - pct}%`}><i style={{ width: `${pct}%` }} /></div>
          <p className="small">{m.headline}</p>
          <span className="muted small">{ARCHETYPE_LABEL[m.me.archetype]} vs {ARCHETYPE_LABEL[m.op.archetype]}{m.lane ? ` · ${m.lane}` : ''}</span>
          {(m.meta.theyThreatenYou || m.meta.youThreatenThem) && (
            <span className="small wr-banner-wrmeta">
              <span className="wr-meta-badge">WR-META</span>{' '}
              {m.meta.theyThreatenYou && <>{m.opp.name} is {THREAT_TXT[m.meta.theyThreatenYou]} for {m.you.name}. </>}
              {m.meta.youThreatenThem && <>{m.you.name} is {THREAT_TXT[m.meta.youThreatenThem]} for {m.opp.name}.</>}
            </span>
          )}
        </div>
        <Side c={m.opp} side="red" r={m.meta.oppRates} />
      </section>

      {m.warnings.map((w) => <p key={w} className="watch small">{w}</p>)}

      <section className="panel wr-panel wr-strategy">
        <h2>Game plan</h2>
        <ol className="plan">
          {m.plan.map((p) => <li key={p.phase}><span className="plan-phase">{p.phase}</span><span>{p.text}</span></li>)}
        </ol>
        <div className="wr-phases">
          {m.phases.map((p) => (
            <div key={p.label} className="wr-phase">
              <div className="wr-phase-head"><strong>{p.label}</strong><span className="muted small">{p.levels}</span></div>
              <div className="wr-duel-bar">
                <i className="blue" style={{ width: `${(p.you / (p.you + p.opp)) * 100}%` }} />
                <i className="red" />
              </div>
              <span className="small">{p.note}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="panel wr-panel">
        <div className="panel-head">
          <h2>Your build</h2>
          <span className="muted small">{b.source}</span>
        </div>
        <div className="wr-build">
          <div className="wr-build-items">
            {[b.boots, b.enchant].map((p, k) => p && (
              <div key={k} className={`wr-build-pick ${p.changed ? 'changed' : ''}`}>
                <ItemIcon i={p.value} size={48} />
                <div><strong>{p.value.name}</strong><small>{k === 0 ? 'Boots' : 'Enchant (boots upgrade)'} · {p.why}</small></div>
              </div>
            ))}
            {b.items.map((p, k) => (
              <div key={p.value.id} className={`wr-build-pick ${p.changed ? 'changed' : ''}`}>
                <span className="wr-build-n">{k + 1}</span>
                <ItemIcon i={p.value} size={48} />
                <div><strong>{p.value.name}</strong><small>{p.value.cost} gold · {p.why}</small></div>
              </div>
            ))}
          </div>
          <div className="wr-build-side">
            <h4>Runes</h4>
            <div className="wr-rune-page">
              {b.keystone && <RuneIcon r={b.keystone.value} size={56} label />}
              <div className="wr-rune-list">
                {b.primary.map((p) => <RuneIcon key={p.value.id} r={p.value} size={36} label />)}
                {b.secondary && <RuneIcon r={b.secondary.value} size={36} label />}
              </div>
            </div>
            {[b.keystone, b.secondary].filter((p) => p?.changed).map((p) => <p key={p!.value.id} className="small wr-why">↳ {p!.value.name}: {p!.why}</p>)}
            <h4>Summoner spells</h4>
            <div className="wr-build-row">
              {b.spells.map((s) => <SpellIcon key={s.value.id} s={s.value} size={44} label />)}
            </div>
            {b.spells.filter((s) => s.why).map((s) => <p key={s.value.id} className="small wr-why">↳ {s.value.name}: {s.why}</p>)}
            <p className="muted small">Highlighted picks were changed for this opponent. Hover an icon for its full description.</p>
          </div>
        </div>
      </section>

      <section className="grid-3">
        <div className="panel wr-panel good">
          <h3>Your advantages</h3>
          {m.yourEdges.length ? <ul>{m.yourEdges.map((p) => <li key={p.text}>{p.text}</li>)}</ul> : <p className="muted">No clear edge on paper — outplay them.</p>}
        </div>
        <div className="panel wr-panel bad">
          <h3>{m.opp.name}'s advantages</h3>
          {m.theirEdges.length ? <ul>{m.theirEdges.map((p) => <li key={p.text}>{p.text}</li>)}</ul> : <p className="muted">Nothing stands out.</p>}
        </div>
        <div className="panel wr-panel warn">
          <h3>{m.opp.name}'s weaknesses</h3>
          <ul>{m.weaknesses.map((w) => <li key={w.text}><b>{w.text}</b> {w.exploit}</li>)}</ul>
        </div>
      </section>

      {m.threats.length > 0 && (
        <section className="panel wr-panel">
          <h2>Respect these abilities</h2>
          <div className="wr-threats">
            {m.threats.map((t) => (
              <div key={t.a.ability.name} className="wr-threat">
                <div className="wr-ability-icon">
                  <Img src={t.a.ability.icon} alt={t.a.ability.name} size={48} />
                  <span className="wr-key">{t.a.ability.key}</span>
                </div>
                <div>
                  <strong>{t.a.ability.name}</strong>
                  <span className="meta-row small">
                    {t.tags.map((x) => <span key={x} className="tag down">{x}</span>)}
                    {t.a.cooldown && <span>⏱ {t.a.ability.cooldown}s</span>}
                    {t.a.range && <span>↔ {t.a.range}</span>}
                  </span>
                  <p className="small">{t.advice}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="panel wr-panel">
        <div className="panel-head">
          <h2>Stats</h2>
          <div className="seg">
            {m.stats.map((s, k) => <button key={s.level} className={lvl === k ? 'active' : ''} onClick={() => setLvl(k)}>Level {s.level}</button>)}
          </div>
        </div>
        <table className="wr-compare">
          <thead><tr><th>{m.you.name}</th><th /><th>{m.opp.name}</th></tr></thead>
          <tbody>
            {m.stats[lvl].rows.map((r) => {
              const both = r.you != null && r.opp != null;
              const max = Math.max(r.you ?? 0, r.opp ?? 0) || 1;
              const cell = (v: number | null, side: 'blue' | 'red', win: boolean) => (
                <td className={both && win ? 'win' : ''}>
                  {side === 'red' && (v == null ? '—' : Math.round(v))}
                  {v != null && <span className={`wr-bar ${side}`} style={{ width: `${(v / max) * 70}%` }} />}
                  {side === 'blue' && (v == null ? '—' : Math.round(v))}
                </td>
              );
              return (
                <tr key={r.label}>
                  {cell(r.you, 'blue', (r.you ?? 0) > (r.opp ?? 0))}
                  <th>{r.label}{r.estimated && <sup title="From League of Legends PC data: no Wild Rift value is listed yet"> est.</sup>}</th>
                  {cell(r.opp, 'red', (r.opp ?? 0) > (r.you ?? 0))}
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="muted small">Base stats from WR-META (current patch) where it lists them, else the wiki. — = not listed yet; est. = attack range/move speed from League of Legends PC data.</p>
      </section>
    </div>
  );
}
