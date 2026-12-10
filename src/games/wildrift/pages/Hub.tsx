import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import Img from '../../../components/Img';
import { CountUp } from '../../../components/motion';
import { champions, items, runes, spells, meta, POSITIONS, TIER_ORDER, metaInfo, ratesOf } from '../data';
import type { Position } from '../types';
import { TierBadge } from '../components/Icons';

const FEATURED = ['ahri', 'yasuo', 'jinx', 'lee-sin', 'thresh'];

export default function Hub() {
  const featured = FEATURED.map((id) => champions.find((c) => c.id === id)).filter((c) => !!c);
  const [lane, setLane] = useState<Position>(POSITIONS[0].id);
  const top = champions
    .map((c) => ({ c, r: c.meta?.rates[lane]?.['Diamond+'] }))
    .filter((x) => x.r?.tier)
    .sort((a, b) => TIER_ORDER.indexOf(a.r!.tier!) - TIER_ORDER.indexOf(b.r!.tier!) || (b.r!.score ?? 0) - (a.r!.score ?? 0))
    .slice(0, 8);
  return (
    <div className="page">
      <section className="wr-hero2">
        <div>
          <div className="eyebrow">League of Legends{metaInfo.patch && ` · Patch ${metaInfo.patch}`}</div>
          <h1>Wild <em>Rift</em></h1>
          <p className="lead">
            Every champion's abilities, stats and builds, the full item shop and rune pages, plus a matchup advisor for Baron and Mid 1v1s,
            the Dragon lane 2v2 and full 5v5 drafts, and a counter finder for any champion.
          </p>
          <div className="wr-stats">
            <div className="wr-hex wr-stat"><b><CountUp value={champions.length} /></b><span>Champions</span></div>
            <div className="wr-hex wr-stat"><b><CountUp value={items.filter((i) => i.category === 'legendary').length} /></b><span>Legendary items</span></div>
            <div className="wr-hex wr-stat"><b><CountUp value={runes.length} /></b><span>Runes</span></div>
            <div className="wr-hex wr-stat"><b><CountUp value={spells.length} /></b><span>Spells</span></div>
          </div>
          <div className="wr-actions">
            <Link to="/wildrift/1v1" className="btn btn-primary">Open the matchup advisor</Link>
            <Link to="/wildrift/counters" className="btn">Find a counter</Link>
          </div>
        </div>
        <div className="wr-loading">
          {featured.map((c, i) => {
            const r = ratesOf(c!);
            return (
              <Link key={c!.id} to={`/wildrift/champions/${c!.id}`} className="wr-lc" style={{ '--n': i } as CSSProperties}>
                <span className="wr-lc-art"><Img src={c!.splash} alt="" eager /></span>
                <span className="wr-lc-glow" aria-hidden="true" />
                {r?.tier && <TierBadge tier={r.tier} size="sm" />}
                <span className="wr-lc-name">{c!.name}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {metaInfo.patch && (
        <section>
          <h2 className="section-title">Tier list · patch {metaInfo.patch}</h2>
          <div className="tabs" role="tablist" aria-label="Lane">
            {POSITIONS.map((p) => (
              <button key={p.id} role="tab" aria-selected={lane === p.id} className={lane === p.id ? 'active' : ''} onClick={() => setLane(p.id)}>{p.label}</button>
            ))}
          </div>
          <div className="wr-tl" key={lane}>
            {top.map(({ c, r }, i) => (
              <Link key={c.id} to={`/wildrift/champions/${c.id}`} className="wr-tr" style={{ '--n': i } as CSSProperties}>
                <span className="wr-rk">{i + 1}</span>
                <Img src={c.icon} alt="" />
                <b>{c.name}</b>
                <TierBadge tier={r!.tier} size="sm" />
                <span className="wr-barcell" aria-hidden="true">
                  <span className="wr-bar2"><i style={{ '--w': `${Math.max(4, Math.min(100, ((r!.win ?? 50) - 44) * 9))}%`, '--n': i } as CSSProperties} /></span>
                </span>
                <span className="wr-pct">{r!.win != null ? `${r!.win.toFixed(1)}%` : '—'}<small>Win rate</small></span>
              </Link>
            ))}
          </div>
          <p className="muted small">
            Diamond+ tiers and win rates, updated {metaInfo.scraped}. <Link to={`/wildrift/champions?pos=${encodeURIComponent(lane)}`}>All {POSITIONS.find((p) => p.id === lane)?.short.toLowerCase()} champions →</Link>
          </p>
        </section>
      )}

      <section>
        <h2 className="section-title">By position</h2>
        <div className="wr-lanes">
          {POSITIONS.map((p) => {
            const list = champions.filter((c) => c.positions.includes(p.id));
            return (
              <Link key={p.id} to={`/wildrift/champions?pos=${encodeURIComponent(p.id)}`} className="wr-lane-card">
                <span className="wr-lane-name">{p.label}</span>
                <span className="wr-lane-icons">{list.slice(0, 6).map((c) => <Img key={c.id} src={c.icon} alt={c.name} size={30} className="wr-champ-icon" />)}</span>
                <span className="muted small">{list.length} champions</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section>
        <div className="panel wr-panel">
          <h3>How the advisor works</h3>
          <p className="muted">
            It reads each champion's kit — crowd control, dashes, healing, range, power curve — and compares the two champions phase by
            phase, weighed together with real matchup results and this patch's win rates. It then adapts the current build,
            runes and summoner spells to your opponent.
          </p>
          <p className="muted small">
            Data updated {metaInfo.scraped || meta.scraped}{metaInfo.patch ? ` (patch ${metaInfo.patch})` : ''}.
          </p>
        </div>
      </section>
    </div>
  );
}
