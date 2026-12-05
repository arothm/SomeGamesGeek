import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Img from '../components/Img';
import aoeMeta from '../games/aoe3de/data/meta.json';
import wrMeta from '../games/wildrift/data/meta.json';

const WR_FACES = ['ahri', 'yasuo', 'jinx', 'lee-sin', 'thresh', 'darius', 'kaisa', 'lux', 'ezreal', 'garen', 'akali', 'vayne'];
type Cover = { id: string; src: string | null; alt: string };

/** Cover art needs each game's full dataset, so it loads after the page instead of blocking it. */
function useCovers() {
  const [covers, setCovers] = useState<{ aoe: Cover[]; wr: Cover[] } | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all([import('../games/aoe3de/data'), import('../games/wildrift/data')]).then(([a, w]) => {
      if (!live) return;
      setCovers({
        aoe: a.civs.slice(0, 12).map((c) => ({ id: c.id, src: c.flag, alt: c.name })),
        wr: WR_FACES.map((id) => w.championById.get(id)).filter((c) => !!c).map((c) => ({ id: c.id, src: c.icon, alt: c.name })),
      });
    });
    return () => {
      live = false;
    };
  }, []);
  return covers;
}

const placeholders = (n: number) => Array.from({ length: n }, (_, k) => <span key={k} className="cover-ph" />);

export default function Home() {
  const covers = useCovers();
  return (
    <div className="page home">
      <section className="home-hero">
        <div className="home-prompt">&gt; select --game <span className="caret" /></div>
        <h1>
          Game data, strategy and matchups — <span className="grad">for geeks.</span>
        </h1>
        <p className="lead">
          Every unit, champion, card and item, pulled from the community wikis, plus a 1v1 advisor per game that tells you how to beat the
          opponent in front of you. Each game gets its own look.
        </p>
      </section>

      <section>
        <h2 className="section-title">Games</h2>
        <div className="game-grid">
          <Link to="/aoe3de" className="game-card game-aoe3" data-theme="aoe3de">
            <div className="game-card-flags">
              {covers ? covers.aoe.map((c) => <Img key={c.id} src={c.src} alt={c.alt} />) : placeholders(12)}
            </div>
            <div className="game-card-body">
              <div className="eyebrow">Real-time strategy</div>
              <h3>Age of Empires III: Definitive Edition</h3>
              <p className="muted">{aoeMeta.counts.civs} civilizations · {aoeMeta.counts.units} units · Home City cards · 1v1 matchup advisor with decks</p>
              <span className="btn btn-primary">Enter</span>
            </div>
          </Link>

          <Link to="/wildrift" className="game-card game-wr" data-theme="wildrift">
            <div className="game-card-faces">
              {covers ? covers.wr.map((c) => <Img key={c.id} src={c.src} alt={c.alt} />) : placeholders(12)}
            </div>
            <div className="game-card-body">
              <div className="eyebrow">Mobile MOBA</div>
              <h3>League of Legends: Wild Rift</h3>
              <p className="muted">{wrMeta.counts.champions} champions · {wrMeta.counts.items} items · runes · 1v1 matchup advisor with builds</p>
              <span className="btn btn-primary">Enter</span>
            </div>
          </Link>

          <div className="game-card soon">
            <div className="game-card-body">
              <div className="eyebrow">Next</div>
              <h3>More games</h3>
              <p className="muted">Coming soon.</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
