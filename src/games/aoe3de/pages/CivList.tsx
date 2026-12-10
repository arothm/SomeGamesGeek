import { Link } from 'react-router-dom';
import Img from '../../../components/Img';
import { CIV_GROUPS, civs } from '../data';
import { profileById } from '../profiles';
import Bars from '../components/Bars';

export default function CivList() {
  return (
    <div className="page">
      <div className="a3-pagehead">
        <div>
          <p className="eyebrow">Every civilization</p>
          <h1>Civilizations</h1>
        </div>
      </div>
      <p className="muted">Power ratings are our editorial estimate for 1v1 supremacy (Commerce / Fortress / late game).</p>
      {CIV_GROUPS.map((g) => (
        <section key={g}>
          <h2 className="section-title">{g}</h2>
          <div className="a3-civs">
            {civs.filter((c) => c.group === g).map((c) => {
              const p = profileById[c.id];
              return (
                <Link key={c.id} to={`/aoe3de/civs/${c.id}`} className="civ-card">
                  <span className="a3-flag"><Img src={c.flag} alt="" /></span>
                  <div>
                    <h3>{c.name}</h3>
                    {p && <p>{p.identity}</p>}
                    {p && (
                      <span className="a3-civ-power">
                        <span>Early</span><Bars value={p.power[0]} />
                        <span>Mid</span><Bars value={p.power[1]} />
                        <span>Late</span><Bars value={p.power[2]} />
                        <span>Economy</span><Bars value={p.eco} />
                        <span>Mobility</span><Bars value={p.mobility} />
                      </span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
