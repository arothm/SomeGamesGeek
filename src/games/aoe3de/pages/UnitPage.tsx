import { Link, useParams } from 'react-router-dom';
import Img from '../../../components/Img';
import { civById, isLandMilitary, unitById, units, wikiUrl } from '../data';
import { efficiency, explain, roleOf, ROLE_NAMES } from '../engine/counters';
import Cost from '../components/Cost';
import UnitChip from '../components/UnitChip';
import RichText from '../../../components/RichText';
import NotFound from '../../../pages/NotFound';
import type { Attack } from '../types';

function AttackRow({ label, a }: { label: string; a?: Attack }) {
  if (!a) return null;
  return (
    <tr>
      <th>{label}</th>
      <td>
        <strong>{a.damage}</strong>
        {a.range ? ` · range ${a.range}` : ''}
        {a.rof ? ` · ${a.rof}s` : ''}
        {a.multipliers.length > 0 && (
          <div className="mults">
            {a.multipliers.map((m, i) => (
              <span key={i} className={`tag ${m.x >= 1 ? 'up' : 'down'}`}>{m.x}× vs {m.vs.replace(/\*$/, '')}</span>
            ))}
          </div>
        )}
      </td>
    </tr>
  );
}

export default function UnitPage() {
  const { id = '' } = useParams();
  const u = unitById.get(id);
  if (!u) return <NotFound />;
  const military = isLandMilitary(u);
  const others = military ? units.filter((o) => o.id !== u.id && isLandMilitary(o) && o.hp) : [];
  const ranked = others.map((o) => ({ o, v: efficiency(u, o).value, r: efficiency(o, u).value }));
  const goodVs = [...ranked].sort((a, b) => b.v - a.v).slice(0, 6);
  const weakVs = [...ranked].sort((a, b) => b.r - a.r).slice(0, 6);

  return (
    <div className="page">
      <section className="unit-header">
        <Img src={u.icon} alt={u.name} size={96} rounded />
        <div>
          <p className="eyebrow">{military ? ROLE_NAMES[roleOf(u)] : 'Unit'}{u.age ? ` · ${u.age}` : ''}
            {u.ageByCiv && ` (${Object.entries(u.ageByCiv).map(([c, a]) => `${civById.get(c)?.name ?? c}: ${a}`).join(', ')})`}</p>
          <h1>{u.name}</h1>
          {u.description && <p className="lead">“{u.description}”</p>}
          <div className="meta-row">
            {u.types.map((t) => <span key={t} className="tag">{t}</span>)}
            <a href={wikiUrl(u.wikiTitle)} target="_blank" rel="noreferrer">Wiki ↗</a>
          </div>
        </div>
      </section>

      <div className="grid-2">
        <div className="stack">
          <div className="panel">
            <h3>Stats</h3>
            <table className="kv">
              <tbody>
                <tr><th>Cost</th><td><Cost cost={u.cost} /></td></tr>
                {u.hp !== undefined && <tr><th>Hit points</th><td>{u.hp}</td></tr>}
                {u.resist.hand !== undefined && <tr><th>Melee resist</th><td>{u.resist.hand}%</td></tr>}
                {u.resist.ranged !== undefined && <tr><th>Ranged resist</th><td>{u.resist.ranged}%</td></tr>}
                {u.speed !== undefined && <tr><th>Speed</th><td>{u.speed}</td></tr>}
                {u.los !== undefined && <tr><th>Line of sight</th><td>{u.los}</td></tr>}
                {u.pop !== undefined && <tr><th>Population</th><td>{u.pop}</td></tr>}
                {u.trainTime !== undefined && <tr><th>Train time</th><td>{u.trainTime}s</td></tr>}
                <AttackRow label="Ranged attack" a={u.attacks.ranged} />
                <AttackRow label="Melee attack" a={u.attacks.hand} />
                <AttackRow label="Siege attack" a={u.attacks.siege} />
                {u.trainedAt.length > 0 && <tr><th>Trained at</th><td>{u.trainedAt.join(', ')}</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="panel">
            <h3>Available to</h3>
            <div className="flag-row">
              {u.civs.map((c) => {
                const civ = civById.get(c);
                return civ ? (
                  <Link key={c} to={`/aoe3de/civs/${c}`} className="flag-link" title={civ.name}>
                    <Img src={civ.flag} alt={civ.name} className="flag-sm" /> {civ.name}
                  </Link>
                ) : null;
              })}
            </div>
          </div>
          {u.overview && <div className="panel"><h3>Overview</h3><RichText text={u.overview} /></div>}
        </div>
        {military && (
          <div className="stack">
            <div className="panel good">
              <h3>Strong against</h3>
              <div className="chip-grid">{goodVs.map(({ o }) => <UnitChip key={o.id} unit={o} sub={explain(u, o)} />)}</div>
            </div>
            <div className="panel bad">
              <h3>Weak against</h3>
              <div className="chip-grid">{weakVs.map(({ o }) => <UnitChip key={o.id} unit={o} sub={explain(o, u)} />)}</div>
            </div>
            <p className="muted small">Counters are estimated from base stats (damage, bonus multipliers, resists, HP and cost) — upgrades and micro change real fights.</p>
          </div>
        )}
      </div>
    </div>
  );
}
