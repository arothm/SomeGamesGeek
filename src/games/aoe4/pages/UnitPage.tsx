import { useState } from 'react';
import { useParams } from 'react-router-dom';
import Img from '../../../components/Img';
import RichText from '../../../components/RichText';
import NotFound from '../../../pages/NotFound';
import { AGES, at, categoryOf, CATEGORY_NAMES, civById, isFieldArmy, tierAt, unitById, units, wikiUrl } from '../data';
import type { Attack, Tiered, Unit } from '../types';
import { efficiency, explain } from '../engine/combat';
import { AgeBadge, CivLink, Cost, UnitChip } from '../components/Bits';

/** One row per stat, one column per tier. */
function TierRow({ label, v, tiers, suffix = '' }: { label: string; v?: Tiered; tiers: string[]; suffix?: string }) {
  if (v == null) return null;
  return (
    <tr>
      <th>{label}</th>
      {Array.isArray(v) || tiers.length > 1
        ? (tiers.length ? tiers : [null]).map((_, i) => <td key={i}>{at(v, i)}{suffix}</td>)
        : <td>{v}{suffix}</td>}
    </tr>
  );
}

function AttackRows({ label, a, tiers }: { label: string; a?: Attack; tiers: string[] }) {
  if (!a) return null;
  return (
    <>
      <TierRow label={`${label} damage`} v={a.damage} tiers={tiers} />
      {a.bonus.map((b, i) => <TierRow key={i} label={`  + vs ${b.vs.join(' / ')}`} v={b.v} tiers={tiers} />)}
    </>
  );
}

export default function UnitPage() {
  const { id = '' } = useParams();
  const u = unitById.get(id);
  const [age, setAge] = useState<number | null>(null);
  if (!u) return <NotFound />;
  const field = isFieldArmy(u);
  const evalAge = age ?? Math.max(3, u.age ?? 3);
  const others = field ? units.filter((o) => o.id !== u.id && isFieldArmy(o) && (o.age ?? 4) <= evalAge && o.civs.length) : [];
  const ranked = others.map((o) => ({ o, v: efficiency(u, o, evalAge).value, r: efficiency(o, u, evalAge).value }));
  // Every army beats unescorted siege in melee: list real fights unless this is an anti-siege unit.
  const vsSiege = u.attacks.melee?.bonus.some((b) => b.vs.includes('siege')) || u.attacks.ranged?.bonus.some((b) => b.vs.includes('siege'));
  const goodVs = ranked.filter((x) => vsSiege || categoryOf(x.o) !== 'siege').sort((a, b) => b.v - a.v).slice(0, 6);
  const weakVs = [...ranked].sort((a, b) => b.r - a.r).slice(0, 6);
  const civs = u.civs.map((c) => civById.get(c)).filter((c) => !!c);
  const tiers = u.tiers;
  const cols = tiers.length || 1;
  const attacks = u.attacks;
  const fact = (label: string, v: unknown) => (v == null || v === '' ? null : <tr><th>{label}</th><td colSpan={cols}>{v as string}</td></tr>);

  return (
    <div className="page">
      <section className="unit-header">
        <Img src={u.icon} alt={u.name} size={110} className="a4-icon a4-icon-lg" />
        <div>
          <p className="eyebrow">{CATEGORY_NAMES[categoryOf(u)]} · {u.expansion.replace(/^Age of Empires IV:?\s*/, '') || 'Age of Empires IV'}</p>
          <h1>{u.name}</h1>
          {u.description && <p className="lead">{u.description}</p>}
          <div className="meta-row">
            <AgeBadge age={u.age} /> <span>{u.age ? AGES[u.age - 1] : 'Special'}</span>
            <Cost cost={u.cost} />
            {u.pop != null && <span>{u.pop} pop</span>}
            {u.trainTime != null && <span>{u.trainTime}s</span>}
            <a href={wikiUrl(u.wikiTitle)} target="_blank" rel="noreferrer">Wiki page ↗</a>
          </div>
        </div>
      </section>

      <div className="grid-2">
        <div className="stack">
          <section className="panel">
            <h3>Stats</h3>
            <div className="table-wrap">
              <table className="kv a4-stats">
                {tiers.length > 1 && (
                  <thead><tr><th />{tiers.map((t) => <th key={t} className="a4-tier">{t}</th>)}</tr></thead>
                )}
                <tbody>
                  {fact('Type', u.type.join(', '))}
                  <TierRow label="Hit points" v={u.hp} tiers={tiers} />
                  <AttackRows label="Melee" a={attacks.melee} tiers={tiers} />
                  <AttackRows label="Ranged" a={attacks.ranged} tiers={tiers} />
                  <AttackRows label="Siege" a={attacks.siege} tiers={tiers} />
                  <TierRow label="Charge bonus" v={u.charge} tiers={tiers} />
                  <TierRow label="Melee armor" v={u.armor} tiers={tiers} />
                  <TierRow label="Ranged armor" v={u.pierceArmor} tiers={tiers} />
                  {fact('Attack speed', [attacks.melee?.rof && `${attacks.melee.rof}s melee`, attacks.ranged?.rof && `${attacks.ranged.rof}s ranged`, attacks.siege?.rof && `${attacks.siege.rof}s siege`].filter(Boolean).join(' · '))}
                  {fact('Range', [attacks.ranged?.range, attacks.siege?.range].filter((x) => x != null).map((r) => `${r} tiles`).join(' · '))}
                  {fact('Speed', u.speed != null ? `${u.speed} tiles/s` : null)}
                  {fact('Line of sight', u.los != null ? `${u.los} tiles` : null)}
                  {fact('Trained at', u.trainedAt?.join(', '))}
                  {fact('Abilities', u.abilities?.join(', '))}
                  {fact('Available', u.ageNote)}
                  {fact('Limit', u.limit)}
                  {fact('Batch', u.batch && u.batch > 1 ? `${u.batch} units per batch (price and time are for the batch)` : null)}
                  {/* Civs the wiki gives their own price, batch or train time. */}
                  {[...new Set([...Object.keys(u.costByCiv ?? {}), ...Object.keys(u.batchByCiv ?? {}), ...Object.keys(u.trainTimeByCiv ?? {})])].map((c) => {
                    const cost = u.costByCiv?.[c];
                    const extra = [u.batchByCiv?.[c] && `${u.batchByCiv[c]} per batch`, u.trainTimeByCiv?.[c] != null && `${u.trainTimeByCiv[c]}s`].filter(Boolean).join(' · ');
                    return (
                      <tr key={c}>
                        <th>{civById.get(c)?.name ?? c}</th>
                        <td colSpan={cols}>
                          {cost && <Cost cost={cost} />}
                          {cost && extra ? ' · ' : ''}
                          {extra}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          <section className="panel">
            <h3>Civilizations <span className="muted small">{civs.length}</span></h3>
            <div className="flag-row">{civs.map((c) => <CivLink key={c!.id} civ={c!} small />)}</div>
          </section>
        </div>

        <div className="stack">
          {field && (
            <section className="panel">
              <div className="panel-head">
                <h3>Matchups</h3>
                <div className="seg" role="group" aria-label="Age">
                  {[2, 3, 4].filter((a) => a >= (u.age ?? 2)).map((a) => (
                    <button key={a} className={evalAge === a ? 'active' : ''} onClick={() => setAge(a)}>{AGES[a - 1].replace(' Age', '')}</button>
                  ))}
                </div>
              </div>
              <p className="muted small">
                Equal-resource fights at the {AGES[evalAge - 1]}{tiers.length > 1 ? ` (${u.name}: ${tiers[tierAt(u, evalAge)]})` : ''}, from wiki stats. Above 1.0 means {u.name} wins.
              </p>
              <h4>Strong against</h4>
              <div className="stack-sm">
                {goodVs.map(({ o, v }) => <MatchLine key={o.id} unit={o} v={v} why={explain(u, o, evalAge)} />)}
              </div>
              <h4>Weak against</h4>
              <div className="stack-sm">
                {weakVs.map(({ o, r }) => <MatchLine key={o.id} unit={o} v={r} why={explain(o, u, evalAge)} />)}
              </div>
            </section>
          )}
          {(u.tactics || u.overview) && (
            <section className="panel">
              <h3>{u.tactics ? 'Tactics' : 'Overview'}</h3>
              <RichText text={u.tactics || u.overview || ''} />
              <p className="muted small">From the <a href={wikiUrl(u.wikiTitle)} target="_blank" rel="noreferrer">wiki</a> (CC BY-SA).</p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function MatchLine({ unit, v, why }: { unit: Unit; v: number; why: string }) {
  return (
    <div className="a4-match">
      <UnitChip unit={unit} sub={why} />
      <span className={`a4-eff ${v >= 1 ? 'good' : 'bad'}`}>{v.toFixed(2)}×</span>
    </div>
  );
}
