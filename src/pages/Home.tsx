import { Link } from 'react-router-dom';
import Img from '../components/Img';
import { civs } from '../games/aoe3de/data';

export default function Home() {
  const flags = civs.slice(0, 12);
  return (
    <div className="page">
      <section className="hero">
        <h1>Game data, strategy and matchups — for geeks.</h1>
        <p className="lead">
          Pick a game, browse every civilization, unit and card, then ask the 1v1 advisor how to beat your opponent.
        </p>
      </section>
      <section>
        <h2 className="section-title">Games</h2>
        <div className="game-grid">
          <Link to="/aoe3de" className="game-card">
            <div className="game-card-flags">
              {flags.map((c) => <Img key={c.id} src={c.flag} alt={c.name} />)}
            </div>
            <div className="game-card-body">
              <h3>Age of Empires III: Definitive Edition</h3>
              <p className="muted">{civs.length} civilizations · units · Home City cards · 1v1 matchup advisor</p>
              <span className="btn">Open</span>
            </div>
          </Link>
          <div className="game-card soon">
            <div className="game-card-body">
              <h3>More games</h3>
              <p className="muted">Coming soon.</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
