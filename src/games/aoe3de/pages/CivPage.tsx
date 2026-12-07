import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Img from '../../../components/Img';
import { civById, civs, isLandMilitary, unitAge, unitById, wikiUrl } from '../data';
import { cardLabel, cardsByCiv, cardTags } from '../cards';
import { profileById, OPENINGS } from '../profiles';
import type { Unit } from '../types';
import UnitChip from '../components/UnitChip';
import RichText from '../../../components/RichText';
import Bars from '../components/Bars';
import NotFound from '../../../pages/NotFound';

const TABS = ['Overview', 'Units', 'Home City Cards', 'Tech Tree', 'Strategy'] as const;
type Tab = (typeof TABS)[number];

export default function CivPage() {
  const { id = '' } = useParams();
  const civ = civById.get(id);
  const [tab, setTab] = useState<Tab>('Overview');
  const navigate = useNavigate();
  if (!civ) return <NotFound />;
  const p = profileById[civ.id];

  return (
    <div className="page">
      <section className="civ-header">
        <Img src={civ.flag} alt={civ.name} className="civ-header-flag" />
        <div className="civ-header-text">
          <p className="eyebrow">{civ.group} civilization</p>
          <h1>{civ.name}</h1>
          <p className="lead">{p?.identity ?? civ.features}</p>
          <div className="meta-row">
            {civ.homeCity && <span>🏛 {civ.homeCity}</span>}
            {civ.architecture && <span>🏗 {civ.architecture}</span>}
            <a href={wikiUrl(civ.wikiTitle)} target="_blank" rel="noreferrer">Wiki ↗</a>
          </div>
        </div>
        <div className="civ-header-cta">
          <label className="small muted" htmlFor="vs">Plan a 1v1 against…</label>
          <select id="vs" defaultValue="" onChange={(e) => e.target.value && navigate(`/aoe3de/1v1?you=${civ.id}&vs=${e.target.value}`)}>
            <option value="" disabled>Choose opponent</option>
            {civs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </section>

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>

      {tab === 'Overview' && <Overview civId={civ.id} />}
      {tab === 'Units' && <Units unitIds={civ.units} civId={civ.id} />}
      {tab === 'Home City Cards' && <Cards civId={civ.id} />}
      {tab === 'Tech Tree' && <Tree civId={civ.id} />}
      {tab === 'Strategy' && (
        <div className="stack">
          {p && (
            <div className="panel">
              <h3>Competitive profile</h3>
              <div className="ratings">
                <div><span>Commerce Age</span><Bars value={p.power[0]} /></div>
                <div><span>Fortress Age</span><Bars value={p.power[1]} /></div>
                <div><span>Late game</span><Bars value={p.power[2]} /></div>
                <div><span>Economy</span><Bars value={p.eco} /></div>
                <div><span>Mobility</span><Bars value={p.mobility} /></div>
              </div>
              <p><strong>Usual game plan:</strong> {p.gameplan}</p>
              <p><strong>Preferred openings:</strong> {p.openings.map((o) => OPENINGS[o].name).join(' · ')}</p>
            </div>
          )}
          {civ.strategyIntro && <div className="panel"><RichText text={civ.strategyIntro} /></div>}
          {civ.strategy.length === 0 && <p className="muted">The wiki has no strategy page for this civilization yet.</p>}
          {civ.strategy.map((s, i) => (
            <div key={i} className="panel">
              {s.level <= 2 ? <h3>{s.title}</h3> : <h4>{s.title}</h4>}
              <RichText text={s.text} />
            </div>
          ))}
          <p className="muted small">Strategy text: Age of Empires Series Wiki, <a href={wikiUrl(civ.wikiTitle + '/Strategy')} target="_blank" rel="noreferrer">{civ.name}/Strategy</a> (CC BY-SA).</p>
        </div>
      )}
    </div>
  );
}

function Overview({ civId }: { civId: string }) {
  const civ = civById.get(civId)!;
  const p = profileById[civId];
  return (
    <div className="grid-2">
      <div className="stack">
        <div className="panel">
          <h3>Civilization bonuses</h3>
          <ul>{civ.bonuses.map((b, i) => <li key={i}>{b}</li>)}</ul>
        </div>
        {civ.uniqueUnitsText.length > 0 && (
          <div className="panel">
            <h3>Unique units</h3>
            <ul>{civ.uniqueUnitsText.map((b, i) => <li key={i}>{b}</li>)}</ul>
          </div>
        )}
        {civ.uniqueBuildingsText.length > 0 && (
          <div className="panel">
            <h3>Unique buildings</h3>
            <ul>{civ.uniqueBuildingsText.map((b, i) => <li key={i}>{b}</li>)}</ul>
          </div>
        )}
        {civ.overview && <div className="panel"><h3>Overview</h3><RichText text={civ.overview} /></div>}
      </div>
      {p && (
        <div className="stack">
          <div className="panel good"><h3>Strengths</h3><ul>{p.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
          <div className="panel bad"><h3>Weaknesses</h3><ul>{p.weaknesses.map((s, i) => <li key={i}>{s}</li>)}</ul></div>
          <div className="panel">
            <h3>Core army</h3>
            <ArmyRow label="Commerce Age" ids={p.army.age2} />
            <ArmyRow label="Fortress Age" ids={p.army.age3} />
            <ArmyRow label="Late game" ids={p.army.late} />
          </div>
          {civ.revolutions.length > 0 && (
            <div className="panel"><h3>Revolutions</h3><p>{civ.revolutions.join(' · ')}</p></div>
          )}
        </div>
      )}
    </div>
  );
}

function ArmyRow({ label, ids }: { label: string; ids: string[] }) {
  const list = ids.map((id) => unitById.get(id)).filter((u): u is Unit => !!u);
  return (
    <div className="army-row">
      <div className="army-row-label">{label}</div>
      <div className="chip-row">{list.map((u) => <UnitChip key={u.id} unit={u} />)}</div>
    </div>
  );
}

function Units({ unitIds, civId }: { unitIds: string[]; civId: string }) {
  const list = unitIds.map((id) => unitById.get(id)).filter((u): u is Unit => !!u);
  const military = list.filter(isLandMilitary);
  const other = list.filter((u) => !isLandMilitary(u));
  return (
    <div className="stack">
      <div className="panel"><h3>Land military</h3><div className="chip-grid">{military.map((u) => <UnitChip key={u.id} unit={u} sub={unitAge(u, civId)} />)}</div></div>
      <div className="panel"><h3>Economic, naval & support</h3><div className="chip-grid">{other.map((u) => <UnitChip key={u.id} unit={u} sub={unitAge(u, civId)} />)}</div></div>
    </div>
  );
}

function Cards({ civId }: { civId: string }) {
  const all = cardsByCiv[civId] ?? [];
  const [age, setAge] = useState<number | 0>(0);
  const [q, setQ] = useState('');
  const list = useMemo(
    () => all.filter((c) => (!age || c.age === age) && (!q || (c.name + ' ' + c.description).toLowerCase().includes(q.toLowerCase()))),
    [all, age, q],
  );
  return (
    <div className="stack">
      <div className="toolbar">
        <input placeholder="Search cards…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="seg">
          {[0, 1, 2, 3, 4, 5].map((a) => (
            <button key={a} className={age === a ? 'active' : ''} onClick={() => setAge(a)}>{a ? ['I', 'II', 'III', 'IV', 'V'][a - 1] : 'All'}</button>
          ))}
        </div>
        <span className="muted small">{list.length} cards</span>
      </div>
      <div className="card-grid">
        {list.map((c) => (
          <div key={c.id} className="hc-card">
            <Img src={c.icon} alt={c.name} size={48} />
            <div>
              <div className="hc-card-name">
                {cardLabel(c.name)}
                {cardTags(c).map((t) => <span key={t.label} className="tag" title={t.title}>{t.label}</span>)}
              </div>
              <div className="small muted">{c.ageName ? `${c.ageName} Age` : ''}{c.tab ? ` · ${c.tab}` : ''}</div>
              <div className="small">{c.description}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Tree({ civId }: { civId: string }) {
  const civ = civById.get(civId)!;
  const groups = civ.tree ?? [];
  const cats = [...new Set(groups.map((g) => g.category))];
  return (
    <div className="stack">
      {cats.map((cat) => (
        <div key={cat}>
          <h2 className="section-title">{cat}</h2>
          <div className="tree-grid">
            {groups.filter((g) => g.category === cat).map((g, i) => (
              <div key={i} className="panel tree-group">
                <div className="tree-head">
                  <Img src={g.icon} alt={g.label} size={40} />
                  <strong>{g.label}</strong>
                </div>
                <div className="tree-items">
                  {g.items.map((it, j) =>
                    it.id && unitById.has(it.id) ? (
                      <Link key={j} to={`/aoe3de/units/${it.id}`} className="tree-item unit" title={it.label}>
                        <Img src={it.icon} alt={it.label} size={36} /><span>{it.label}</span>
                      </Link>
                    ) : (
                      <span key={j} className={`tree-item ${it.kind}`} title={it.label}>
                        <Img src={it.icon} alt={it.label} size={it.kind === 'tech' ? 28 : 36} /><span>{it.label}</span>
                      </span>
                    ),
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
