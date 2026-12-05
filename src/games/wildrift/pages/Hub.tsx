import { Link } from 'react-router-dom';
import Img from '../../../components/Img';
import { champions, items, runes, spells, meta, POSITIONS } from '../data';
import { ChampIcon } from '../components/Icons';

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
            Every champion's abilities, stats and builds, the full item shop and rune pages — plus a 1v1 matchup advisor that tells you how to
            beat the champion in front of you.
          </p>
          <div className="hero-stats">
            <div><strong>{champions.length}</strong><span>champions</span></div>
            <div><strong>{items.filter((i) => i.category === 'legendary').length}</strong><span>legendary items</span></div>
            <div><strong>{runes.length}</strong><span>runes</span></div>
            <div><strong>{spells.length}</strong><span>summoner spells</span></div>
          </div>
          <div className="hero-actions">
            <Link to="/wildrift/1v1" className="btn btn-primary">Open the 1v1 Matchup advisor</Link>
            <Link to="/wildrift/champions" className="btn">Browse champions</Link>
          </div>
        </div>
      </section>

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
            It reads each champion's kit from the wiki — crowd control, dashes, healing, range, power curve — compares the two champions
            phase by phase, and adapts the recommended build, runes and summoner spells to your opponent.
          </p>
          <p className="muted small">
            Data from the League of Legends Wiki, scraped {meta.scraped}. {meta.withoutData.length > 0 && <>Not yet on the wiki's data pages: {meta.withoutData.join(', ')}.</>}
          </p>
        </div>
      </section>
    </div>
  );
}
