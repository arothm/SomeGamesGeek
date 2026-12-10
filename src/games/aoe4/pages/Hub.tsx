import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import Img from '../../../components/Img';
import { CountUp } from '../../../components/motion';
import { AGE_ROMAN, AGES, buildings, civGroups, civs, meta, techs, unitById, units } from '../data';
import CivCard from '../components/CivCard';

/** One familiar unit for each age diamond in the hero. */
const AGE_UNITS = ['scout', 'archer', 'mangonel', 'handcannoneer'];

export default function Hub() {
  const groups = civGroups();
  const [group, setGroup] = useState('');
  const shown = group ? groups.filter(([g]) => g === group) : groups;
  return (
    <div className="page">
      <section className="a4-panel a4-hero">
        <div className="a4-sweep" aria-hidden="true" />
        <div>
          <p className="eyebrow">Game database</p>
          <h1>Age of Empires&nbsp;IV</h1>
          <p className="lead">
            All {civs.length} civilizations and their variants, with every unit’s stats by tier, their landmarks and unique technologies, plus a 1v1 advisor
            that works out a game plan for any matchup.
          </p>
          <div className="a4-stats">
            <div className="a4-stat"><b><CountUp value={civs.length} /></b><span>Civilizations</span></div>
            <div className="a4-stat"><b><CountUp value={units.length} /></b><span>Units</span></div>
            <div className="a4-stat"><b><CountUp value={buildings.filter((b) => b.landmark).length} /></b><span>Landmarks</span></div>
            <div className="a4-stat"><b><CountUp value={techs.length} /></b><span>Technologies</span></div>
          </div>
          <div className="a4-actions">
            <Link className="btn btn-primary" to="/aoe4/1v1">Open the 1v1 Advisor</Link>
            <Link className="btn" to="/aoe4/units">Browse units</Link>
          </div>
        </div>
        <div className="a4-ages">
          {AGE_UNITS.map((id, i) => {
            const u = unitById.get(id);
            return (
              <Link key={id} to={`/aoe4/units?age=${i + 1}`} className="a4-agecol" style={{ '--n': i } as CSSProperties}>
                <span className="a4-diamond"><span>{AGE_ROMAN[i]}</span></span>
                {u && <Img src={u.icon} alt="" eager />}
                <small>{AGES[i]}</small>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="section-title">Civilizations</div>
      <div className="a4-chips" role="group" aria-label="Released in">
        <button type="button" className={`a4-chip ${!group ? 'on' : ''}`} onClick={() => setGroup('')}>All</button>
        {groups.map(([g]) => <button type="button" key={g} className={`a4-chip ${group === g ? 'on' : ''}`} onClick={() => setGroup(g)}>{g}</button>)}
      </div>
      {shown.map(([g, list]) => (
        <section key={g}>
          <h2 className="section-title">{g}</h2>
          <div className="a4-civs">{list.map((c) => <CivCard key={c.id} civ={c} />)}</div>
        </section>
      ))}
      <p className="muted small">Data last updated {new Date(meta.scraped).toLocaleDateString()}.</p>
    </div>
  );
}
