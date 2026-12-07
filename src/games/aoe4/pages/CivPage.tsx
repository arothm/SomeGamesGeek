import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Img from '../../../components/Img';
import RichText from '../../../components/RichText';
import { AGES, ageFor, buildingById, categoryOf, CATEGORY_NAMES, civById, civs, techById, unitById, wikiUrl, type Category } from '../data';
import type { Civ, Unit } from '../types';
import { AgeBadge, Cost, UnitChip } from '../components/Bits';
import NotFound from '../../../pages/NotFound';

const TABS = ['Overview', 'Landmarks', 'Units', 'Technologies'] as const;
type Tab = (typeof TABS)[number];
const NEXT: Record<string, string> = { 'Dark Age': 'Feudal Age', 'Feudal Age': 'Castle Age', 'Castle Age': 'Imperial Age' };

export default function CivPage() {
  const { id } = useParams();
  const civ = civById.get(id ?? '');
  const [tab, setTab] = useState<Tab>('Overview');
  if (!civ) return <NotFound />;
  const parent = civ.parent ? civById.get(civ.parent) : undefined;
  const variants = civs.filter((c) => c.parent === civ.id);
  return (
    <div className="page">
      <section className="civ-header a4-civ-header">
        <Img src={civ.flag} alt={civ.name} className="a4-crest-lg" />
        <div className="civ-header-text">
          <p className="eyebrow">{civ.expansion === 'Age of Empires IV' ? 'Age of Empires IV' : civ.expansion}</p>
          <h1>{civ.name}</h1>
          <p className="lead">{civ.focus}</p>
          <div className="meta-row">
            {civ.continent && <span>{civ.continent}</span>}
            {civ.period && <span>{civ.period}</span>}
            {civ.difficulty && <span>Difficulty {civ.difficulty}/3</span>}
            {parent && <span>Variant of <Link to={`/aoe4/civs/${parent.id}`}>{parent.name}</Link></span>}
            {variants.length > 0 && <span>Variants: {variants.map((v, i) => <span key={v.id}>{i > 0 && ', '}<Link to={`/aoe4/civs/${v.id}`}>{v.name}</Link></span>)}</span>}
          </div>
        </div>
        <div className="civ-header-cta">
          <Link className="btn btn-primary" to={`/aoe4/1v1?you=${civ.id}`}>Plan a 1v1 as {civ.name} →</Link>
          <a className="btn" href={wikiUrl(civ.wikiTitle)} target="_blank" rel="noreferrer">Wiki page ↗</a>
        </div>
      </section>

      <div className="tabs" role="tablist">
        {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>)}
      </div>

      {tab === 'Overview' && <Overview civ={civ} />}
      {tab === 'Landmarks' && <Landmarks civ={civ} />}
      {tab === 'Units' && <Units civ={civ} />}
      {tab === 'Technologies' && <Techs civ={civ} />}
    </div>
  );
}

function Overview({ civ }: { civ: Civ }) {
  const uniques = civ.uniqueUnits.map((id) => unitById.get(id)).filter((u): u is Unit => !!u);
  return (
    <div className="grid-2">
      <div className="stack">
        <section className="panel">
          <h3>About</h3>
          <RichText text={[civ.overview, civ.civOverview].filter(Boolean).join('\n')} />
        </section>
        {civ.strengths.length > 0 && (
          <section className="panel">
            <h3>Strengths</h3>
            <RichText text={civ.strengths.join('\n')} />
          </section>
        )}
      </div>
      <div className="stack">
        <section className="panel">
          <h3>Civilization bonuses</h3>
          {civ.bonuses.map((g, i) => (
            <div key={i}>
              {g.title && <h4>{g.title}</h4>}
              <ul className="a4-bonus-list">{g.items.map((b, k) => <BonusItem key={k} text={b} />)}</ul>
            </div>
          ))}
          {civ.startingResources && (
            <p className="small muted a4-start">Starting resources: <Cost cost={civ.startingResources} /></p>
          )}
        </section>
        {uniques.length > 0 && (
          <section className="panel">
            <h3>Unique units</h3>
            <div className="chip-row">{uniques.map((u) => <UnitChip key={u.id} unit={u} />)}</div>
          </section>
        )}
      </div>
    </div>
  );
}

/** "Name: text" bonus lines get a bold name. */
function BonusItem({ text }: { text: string }) {
  const m = text.match(/^([^:]{2,48}):\s*(.*)$/);
  return m ? <li><strong>{m[1]}:</strong> {m[2]}</li> : <li>{text}</li>;
}

function Landmarks({ civ }: { civ: Civ }) {
  if (!civ.landmarks.length) return <p className="muted">The wiki lists no landmarks for this civilization.</p>;
  return (
    <div className="stack">
      {civ.landmarks.map((g, i) => (
        <section key={i} className="panel">
          <div className="panel-head">
            <h3>{g.age ? <>{g.age} → {NEXT[g.age] ?? 'next age'}</> : 'Landmark'}</h3>
            {g.items.length > 1 && <span className="muted small">Pick one of {g.items.length}</span>}
          </div>
          <div className={`a4-landmarks n${g.items.length}`}>
            {g.items.map((it) => {
              const b = it.id ? buildingById.get(it.id) : undefined;
              return (
                <div key={it.name} className="a4-landmark">
                  <Img src={it.icon ?? b?.icon} alt={it.name} size={64} className="a4-icon" />
                  <div>
                    <strong>{b ? <a href={wikiUrl(b.wikiTitle)} target="_blank" rel="noreferrer">{it.name}</a> : it.name}</strong>
                    <p className="small">{it.text}</p>
                    {b && <p className="small muted">{b.hp ? `${b.hp.toLocaleString()} HP · ` : ''}<Cost cost={b.cost} /></p>}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

const ORDER: Category[] = ['infantry', 'ranged', 'cavalry', 'siege', 'religious', 'hero', 'economic', 'naval'];

function Units({ civ }: { civ: Civ }) {
  const list = civ.units.map((id) => unitById.get(id)).filter((u): u is Unit => !!u);
  const unique = new Set(civ.uniqueUnits);
  return (
    <div className="stack">
      {ORDER.map((cat) => {
        const us = list.filter((u) => categoryOf(u) === cat).sort((a, b) => (ageFor(a, civ.id) ?? 9) - (ageFor(b, civ.id) ?? 9) || a.name.localeCompare(b.name));
        if (!us.length) return null;
        return (
          <section key={cat} className="panel">
            <h3>{CATEGORY_NAMES[cat]}</h3>
            <div className="chip-row">
              {us.map((u) => (
                <UnitChip key={u.id} unit={u} sub={<>{ageFor(u, civ.id) ? AGES[ageFor(u, civ.id)! - 1] : 'Special'}{unique.has(u.id) && <span className="tag key">Unique</span>}</>} />
              ))}
            </div>
          </section>
        );
      })}
      <p className="muted small">Rosters come from each unit’s availability table on the wiki; units another civ trains through a landmark or event may be missing.</p>
    </div>
  );
}

function Techs({ civ }: { civ: Civ }) {
  if (!civ.uniqueTechs.length) return <p className="muted">No unique technologies listed.</p>;
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead><tr><th>Technology</th><th>Age</th><th>Researched at</th><th>Cost</th><th>Effect</th></tr></thead>
        <tbody>
          {civ.uniqueTechs.map((t, i) => {
            const tech = t.id ? techById.get(t.id) : undefined;
            return (
              <tr key={i}>
                <td>
                  <span className="row-link">
                    <Img src={tech?.icon} alt={t.name} size={36} className="a4-icon" />
                    {tech ? <a href={wikiUrl(tech.wikiTitle)} target="_blank" rel="noreferrer">{t.name}</a> : t.name}
                  </span>
                </td>
                <td><AgeBadge age={tech?.age} /></td>
                <td className="small">{t.at || tech?.building.join(', ')}</td>
                <td>{tech ? <Cost cost={tech.cost} /> : '—'}</td>
                <td className="small">{tech?.effect || t.note}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

