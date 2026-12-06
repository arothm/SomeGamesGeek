import { useState } from 'react';
import { Link } from 'react-router-dom';
import Img from '../../../components/Img';
import { civById, civGroups, unitById } from '../data';

const Pips = ({ n }: { n?: number }) => (
  <span className="bars" title={n ? `Difficulty ${n} of 3` : 'Unknown'}>
    {[1, 2, 3].map((i) => <i key={i} className={n && i <= n ? 'on' : ''} />)}
  </span>
);

export default function CivList() {
  const [q, setQ] = useState('');
  const s = q.trim().toLowerCase();
  return (
    <div className="page">
      <section className="hero compact">
        <p className="eyebrow">Age of Empires IV</p>
        <h1>Civilizations</h1>
        <p className="lead">Focus, difficulty and signature units of every civilization. Variant civs are marked with the civ they are based on.</p>
      </section>
      <div className="toolbar">
        <input placeholder="Search civilizations…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search civilizations" />
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr><th>Civilization</th><th>Focus</th><th>Difficulty</th><th>Unique units</th><th>Released in</th></tr>
          </thead>
          <tbody>
            {civGroups().flatMap(([g, list]) =>
              list
                .filter((c) => !s || c.name.toLowerCase().includes(s) || c.focus.toLowerCase().includes(s))
                .map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link to={`/aoe4/civs/${c.id}`} className="row-link">
                        <Img src={c.flag} alt={c.name} className="a4-crest-sm" /> {c.name}
                      </Link>
                      {c.parent && <div className="muted small">Variant of {civById.get(c.parent)?.name}</div>}
                    </td>
                    <td className="small">{c.focus}</td>
                    <td><Pips n={c.difficulty} /></td>
                    <td className="small">
                      <span className="a4-icon-row">
                        {c.uniqueUnits.map((id) => unitById.get(id)).filter((u) => !!u).slice(0, 6).map((u) => (
                          <Link key={u!.id} to={`/aoe4/units/${u!.id}`} title={u!.name}><Img src={u!.icon} alt={u!.name} size={30} className="a4-icon" /></Link>
                        ))}
                      </span>
                    </td>
                    <td className="muted small">{g}</td>
                  </tr>
                )),
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
