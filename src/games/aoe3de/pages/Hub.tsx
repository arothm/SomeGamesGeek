import { Link } from 'react-router-dom';
import Img from '../../../components/Img';
import { CIV_GROUPS, civs, meta, units } from '../data';

export default function Hub() {
  const cardCount = meta.counts.cards;
  return (
    <div className="page">
      <section className="hero hero-aoe3">
        <p className="eyebrow">Game database</p>
        <h1>Age of Empires III: Definitive Edition</h1>
        <p className="lead">
          All 24 civilizations with their units and Home City cards from the wiki, plus a 1v1 advisor that tells you how to play any matchup.
        </p>
        <div className="hero-stats">
          <div><strong>{civs.length}</strong><span>Civilizations</span></div>
          <div><strong>{units.length}</strong><span>Units</span></div>
          <div><strong>{cardCount.toLocaleString()}</strong><span>Home City cards</span></div>
        </div>
        <div className="hero-actions">
          <Link className="btn btn-primary" to="/aoe3de/1v1">Open the 1v1 Advisor →</Link>
          <Link className="btn" to="/aoe3de/units">Browse units</Link>
        </div>
      </section>

      {CIV_GROUPS.map((g) => (
        <section key={g}>
          <h2 className="section-title">{g}</h2>
          <div className="civ-grid">
            {civs.filter((c) => c.group === g).map((c) => (
              <Link key={c.id} to={`/aoe3de/civs/${c.id}`} className="civ-card">
                <Img src={c.flag} alt={c.name} className="civ-card-flag" />
                <div>
                  <h3>{c.name}</h3>
                  <p className="muted small">{c.features || c.homeCity}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <p className="muted small">Data last pulled from the wiki on {new Date(meta.scrapedAt).toLocaleDateString()}.</p>
    </div>
  );
}
