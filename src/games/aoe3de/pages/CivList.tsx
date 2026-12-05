import { Link } from 'react-router-dom';
import Img from '../../../components/Img';
import { CIV_GROUPS, civs } from '../data';
import { profileById } from '../profiles';
import Bars from '../components/Bars';

export default function CivList() {
  return (
    <div className="page">
      <h1>Civilizations</h1>
      <p className="muted">Power ratings are our editorial estimate for 1v1 supremacy (Commerce / Fortress / late game).</p>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr><th>Civilization</th><th>Group</th><th>Early</th><th>Mid</th><th>Late</th><th>Economy</th><th>Mobility</th><th>Identity</th></tr>
          </thead>
          <tbody>
            {CIV_GROUPS.flatMap((g) => civs.filter((c) => c.group === g)).map((c) => {
              const p = profileById[c.id];
              return (
                <tr key={c.id}>
                  <td>
                    <Link to={`/aoe3de/civs/${c.id}`} className="row-link">
                      <Img src={c.flag} alt={c.name} className="flag-sm" /> {c.name}
                    </Link>
                  </td>
                  <td className="muted">{c.group}</td>
                  <td><Bars value={p.power[0]} /></td>
                  <td><Bars value={p.power[1]} /></td>
                  <td><Bars value={p.power[2]} /></td>
                  <td><Bars value={p.eco} /></td>
                  <td><Bars value={p.mobility} /></td>
                  <td className="small">{p.identity}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

