import { Link } from 'react-router-dom';
import Img from '../../../components/Img';
import { champions, items, runes, spells, meta, POSITIONS, TIER_ORDER, metaInfo } from '../data';
import { ChampIcon, TierBadge, WinRate } from '../components/Icons';

const FEATURED = ['ahri', 'yasuo', 'jinx', 'lee-sin', 'thresh', 'darius', 'kaisa', 'lux'];

export default function Hub() {
  const featured = FEATURED.map((id) => champions.find((c) => c.id === id)).filter((c) => !!c);
  const newest = [...champions].filter((c) => c.released).sort((a, b) => (b.released ?? '').localeCompare(a.released ?? '')).slice(0, 8);
  return (
    <div className="page">
      <section className="wr-hero">
        <div className="wr-hero-art" aria-hidden>
          {featured.slice(0, 5).map((c) => <Img key={c.id} src={c.splash} alt="" className="wr-hero-splash" />)}
        </div>
        <div className="wr-hero-body">
          <div className="eyebrow">League of Legends</div>
          <h1>Wild Rift</h1>
          <p className="lead">
            Every champion's abilities, stats and builds, the full item shop and rune pages — plus a matchup advisor for Baron and Mid 1v1s,
            the Dragon lane 2v2 and full 5v5 drafts, and a counter finder for any champion.
          </p>
          <div className="hero-stats">
            <div><strong>{champions.length}</strong><span>champions</span></div>
            <div><strong>{items.filter((i) => i.category === 'legendary').length}</strong><span>legendary items</span></div>
            <div><strong>{runes.length}</strong><span>runes</span></div>
            <div><strong>{spells.length}</strong><span>summoner spells</span></div>
          </div>
          <div className="hero-actions">
            <Link to="/wildrift/1v1" className="btn btn-primary">Open the matchup advisor</Link>
            <Link to="/wildrift/counters" className="btn">Find a counter</Link>
            <Link to="/wildrift/champions" className="btn">Browse champions</Link>
          </div>
        </div>
      </section>

      {metaInfo.patch && (
        <section>
          <h2 className="section-title">Top picks · patch {metaInfo.patch}</h2>
          <div className="wr-meta-lanes">
            {POSITIONS.map((p) => {
              const top = champions
                .map((c) => ({ c, r: c.meta?.rates[p.id]?.['Diamond+'] }))
                .filter((x) => x.r?.tier)
                .sort((a, b) => TIER_ORDER.indexOf(a.r!.tier!) - TIER_ORDER.indexOf(b.r!.tier!) || (b.r!.score ?? 0) - (a.r!.score ?? 0))
                .slice(0, 5);
              return (
                <div key={p.id} className="panel wr-panel wr-meta-lane">
                  <h3>{p.label}</h3>
                  {top.map(({ c, r }) => (
                    <Link key={c.id} to={`/wildrift/champions/${c.id}`} className="wr-meta-lane-row">
                      <ChampIcon c={c} size={34} />
                      <span>{c.name}</span>
                      <WinRate v={r!.win} />
                      <TierBadge tier={r!.tier} size="sm" />
                    </Link>
                  ))}
                  <Link to={`/wildrift/champions?pos=${encodeURIComponent(p.id)}`} className="small">All {p.short.toLowerCase()} champions →</Link>
                </div>
              );
            })}
          </div>
          <p className="muted small">Diamond+ tiers and win rates from <a href="https://wr-meta.com/" target="_blank" rel="noreferrer">WR-META</a>, fetched {metaInfo.scraped}.</p>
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
                <span className="wr-lane-icons">{list.slice(0, 6).map((c) => <ChampIcon key={c.id} c={c} size={30} />)}</span>
                <span className="muted small">{list.length} champions</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="grid-2">
        <div className="panel wr-panel">
          <h3>Latest champions</h3>
          <div className="wr-icon-row">
            {newest.map((c) => (
              <Link key={c.id} to={`/wildrift/champions/${c.id}`} className="wr-icon-link" title={`${c.name} — ${c.released}`}>
                <ChampIcon c={c} size={56} />
                <span>{c.name}</span>
              </Link>
            ))}
          </div>
        </div>
        <div className="panel wr-panel">
          <h3>How the advisor works</h3>
          <p className="muted">
            It reads each champion's kit — crowd control, dashes, healing, range, power curve — and compares the two champions phase by
            phase, weighed together with WR-META's real matchup data and this patch's win rates. It then adapts WR-META's current build,
            runes and summoner spells to your opponent.
          </p>
          <p className="muted small">
            Abilities, items and runes from the League of Legends Wiki (scraped {meta.scraped}); tiers, rates, current base stats, builds
            and counters from WR-META{metaInfo.patch ? ` (patch ${metaInfo.patch}, fetched ${metaInfo.scraped})` : ''}. Champions the wiki
            doesn't cover yet use WR-META's ability descriptions.
          </p>
        </div>
      </section>
    </div>
  );
}
