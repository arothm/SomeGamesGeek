import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import Img from '../../../components/Img';
import { CountUp } from '../../../components/motion';
import { CIV_GROUPS, civs, meta, unitById, units } from '../data';

/** Portraits for the hero, a mix of every age and arm. */
const ROSTER = ['musketeer', 'hussar', 'longbowman', 'pikeman', 'skirmisher', 'dragoon', 'grenadier', 'cuirassier', 'falconet', 'crossbowman', 'halberdier', 'uhlan'];

export default function Hub() {
  const roster = ROSTER.map((id) => unitById.get(id)).filter((u) => u?.icon);
  return (
    <div className="page">
      <section className="a3-frame a3-hero">
        <div>
          <p className="eyebrow">Game database</p>
          <h1>Age of Empires&nbsp;III<small>Definitive Edition</small></h1>
          <p className="lead">
            All {civs.length} civilizations with their units and Home City cards, plus a matchup advisor that tells you how to play any 1v1, 2v2, 3v3 or 4v4 game.
          </p>
          <div className="a3-stats">
            <div className="a3-stat"><b><CountUp value={civs.length} /></b><span>Civilizations</span></div>
            <div className="a3-stat"><b><CountUp value={units.length} /></b><span>Units</span></div>
            <div className="a3-stat"><b><CountUp value={meta.counts.cards} /></b><span>Home City cards</span></div>
          </div>
          <div className="a3-actions">
            <Link className="btn btn-primary" to="/aoe3de/1v1">Open the Matchup Advisor</Link>
            <Link className="btn" to="/aoe3de/units">Browse units</Link>
          </div>
        </div>
        <div className="a3-roster" aria-hidden="true">
          {roster.map((u, i) => (
            <Link key={u!.id} to={`/aoe3de/units/${u!.id}`} tabIndex={-1} className="a3-port" style={{ '--n': i } as CSSProperties}>
              <Img src={u!.icon} alt="" eager />
            </Link>
          ))}
        </div>
      </section>

      {CIV_GROUPS.map((g) => (
        <section key={g}>
          <h2 className="section-title">{g}</h2>
          <div className="a3-civs">
            {civs.filter((c) => c.group === g).map((c) => (
              <Link key={c.id} to={`/aoe3de/civs/${c.id}`} className="civ-card">
                <span className="a3-flag"><Img src={c.flag} alt="" /></span>
                <div>
                  <h3>{c.name}</h3>
                  <p>{c.features || c.homeCity}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <p className="muted small">Data last updated {new Date(meta.scrapedAt).toLocaleDateString()}.</p>
    </div>
  );
}
