import { useState } from 'react';
import { civGroups } from '../data';
import CivCard from '../components/CivCard';

export default function CivList() {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('');
  const s = q.trim().toLowerCase();
  const groups = civGroups();
  const shown = groups
    .filter(([g]) => !group || g === group)
    .map(([g, list]) => [g, list.filter((c) => !s || c.name.toLowerCase().includes(s) || c.focus.toLowerCase().includes(s))] as const)
    .filter(([, list]) => list.length);
  return (
    <div className="page">
      <div className="a4-pagehead">
        <div>
          <p className="eyebrow">Age of Empires IV</p>
          <h1>Civilizations</h1>
        </div>
        <input type="search" placeholder="Search civilizations" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search civilizations" />
      </div>
      <p className="lead">Focus, difficulty and signature units of every civilization. Variant civs are marked with the civ they are based on.</p>
      <div className="a4-chips" role="group" aria-label="Released in">
        <button type="button" className={`a4-chip ${!group ? 'on' : ''}`} onClick={() => setGroup('')}>All</button>
        {groups.map(([g]) => <button type="button" key={g} className={`a4-chip ${group === g ? 'on' : ''}`} onClick={() => setGroup(g)}>{g}</button>)}
      </div>
      {shown.map(([g, list]) => (
        <section key={g}>
          <h2 className="section-title">{g}</h2>
          <div className="a4-civs">{list.map((c) => <CivCard key={c.id} civ={c} units />)}</div>
        </section>
      ))}
      {shown.length === 0 && <p className="muted">No civilization matches.</p>}
    </div>
  );
}
