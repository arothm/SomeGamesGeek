// Champion-page sections built from WR-META (wr-meta.com): this patch's rates per lane and rank,
// the current build per lane, counters/synergies, and the items to buy against the champion.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Bracket, Champion, MetaBuild, Position, ThreatLevel, SynergyLevel } from '../types';
import { championById, itemByName, runeByName, spellByName, canonRune, metaInfo } from '../data';
import { ChampIcon, ItemIcon, PositionBadge, RuneIcon, SpellIcon, TierBadge, WinRate } from './Icons';
import { duelHref } from '../engine/team';

const BRACKETS: Bracket[] = ['Diamond+', 'Master+', 'Challenger', 'Legendary'];
const pct = (v: number | null | undefined, d = 2) => (v == null ? '—' : `${v.toFixed(d)}%`);

function Source({ c }: { c: Champion }) {
  return (
    <span className="muted small">
      <a href={c.meta!.url} target="_blank" rel="noreferrer">WR-META</a>
      {metaInfo.patch && ` · patch ${metaInfo.patch}`}{c.meta!.updated && ` · guide updated ${c.meta!.updated.toLowerCase()}`}
    </span>
  );
}

function LaneTabs({ lanes, lane, onChange }: { lanes: (Position | null)[]; lane: number; onChange: (k: number) => void }) {
  if (lanes.length < 2) return null;
  return (
    <div className="seg">
      {lanes.map((l, k) => <button key={k} className={k === lane ? 'active' : ''} onClick={() => onChange(k)}>{l?.replace(' lane', '') ?? `Build ${k + 1}`}</button>)}
    </div>
  );
}

export function MetaRates({ c }: { c: Champion }) {
  const [bracket, setBracket] = useState<Bracket>('Diamond+');
  const rates = c.meta?.rates;
  if (!rates || !Object.keys(rates).length) return null;
  return (
    <section className="panel wr-panel">
      <div className="panel-head">
        <h3>This patch</h3>
        <select value={bracket} onChange={(e) => setBracket(e.target.value as Bracket)} aria-label="Rank bracket">
          {BRACKETS.map((b) => <option key={b}>{b}</option>)}
        </select>
      </div>
      <table className="wr-rates">
        <thead><tr><th>Lane</th><th>Tier</th><th>Win</th><th>Pick</th><th>Ban</th><th>Trend</th></tr></thead>
        <tbody>
          {(Object.entries(rates) as [Position, NonNullable<(typeof rates)[Position]>][]).map(([lane, byBracket]) => {
            const r = byBracket[bracket];
            return (
              <tr key={lane}>
                <td><PositionBadge p={lane} /></td>
                <td><TierBadge tier={r?.tier} size="sm" /></td>
                <td><WinRate v={r?.win} /></td>
                <td>{pct(r?.pick)}</td>
                <td>{pct(r?.ban)}</td>
                <td className={r?.trend == null ? '' : r.trend > 0 ? 'up' : r.trend < 0 ? 'down' : ''}>{r?.trend == null ? '—' : `${r.trend > 0 ? '+' : ''}${r.trend}`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Source c={c} />
    </section>
  );
}

function ItemRow({ names, label }: { names: string[]; label: string }) {
  const known = names.map((n) => ({ n, i: itemByName.get(n.replace(/[’‘]/g, "'")) }));
  if (!known.length) return null;
  return (
    <div className="wr-meta-stage">
      <h4>{label}</h4>
      <div className="wr-build-row">
        {known.map(({ n, i }, k) => (i ? <ItemIcon key={k} i={i} size={44} /> : <span key={k} className="tag">{n}</span>))}
      </div>
    </div>
  );
}

function BuildBody({ b }: { b: MetaBuild }) {
  const rs = b.runes ? [b.runes.keystone, ...b.runes.primary, b.runes.secondary].map((n) => ({ n, r: runeByName.get(canonRune(n)) })) : [];
  return (
    <div className="wr-meta-build">
      <div className="wr-meta-stages">
        <ItemRow names={b.start} label="Start" />
        <ItemRow names={b.core} label="Core" />
        <ItemRow names={b.boots} label="Boots" />
        <ItemRow names={b.example} label="Full build" />
      </div>
      <div className="wr-meta-stages">
        {rs.length > 0 && (
          <div className="wr-meta-stage">
            <h4>Runes</h4>
            <div className="wr-build-row">{rs.map(({ n, r }, k) => (r ? <RuneIcon key={k} r={r} size={k === 0 ? 48 : 36} /> : <span key={k} className="tag">{n}</span>))}</div>
          </div>
        )}
        <div className="wr-meta-stage">
          <h4>Summoner spells</h4>
          <div className="wr-build-row">{b.spells.map((n) => spellByName.get(n)).map((s, k) => (s ? <SpellIcon key={k} s={s} size={40} /> : <span key={k} className="tag">{b.spells[k]}</span>))}</div>
        </div>
        {b.skillMax.length > 0 && (
          <div className="wr-meta-stage">
            <h4>Skill order</h4>
            <span className="wr-skill-max">Max {b.skillMax.map((k, n) => <span key={k}>{n > 0 && <i>›</i>}<b>{k}</b></span>)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function MetaBuilds({ c }: { c: Champion }) {
  const [lane, setLane] = useState(0);
  const builds = c.meta?.builds ?? [];
  if (!builds.length) return null;
  const b = builds[Math.min(lane, builds.length - 1)];
  return (
    <section className="panel wr-panel">
      <div className="panel-head">
        <h3>Current build {b.role && <span className="muted small">· {b.role}</span>}</h3>
        <LaneTabs lanes={builds.map((x) => x.role)} lane={lane} onChange={setLane} />
      </div>
      <BuildBody b={b} />
      <Source c={c} />
    </section>
  );
}

// WR-META's major/extreme threats and strong/ideal synergies are PRO content: only the free lists are read.
const THREATS: { lv: ThreatLevel; label: string; tone: string }[] = [
  { lv: 'extreme', label: 'Extreme threats', tone: 'bad' },
  { lv: 'major', label: 'Major threats', tone: 'bad' },
  { lv: 'minor', label: 'Good matchups (minor threats)', tone: 'good' },
  { lv: 'even', label: 'Even matchups', tone: '' },
];
const SYNERGIES: { lv: SynergyLevel; label: string }[] = [{ lv: 'ideal', label: 'Ideal duo partners' }, { lv: 'strong', label: 'Strong duo partners' }, { lv: 'ok', label: 'Good duo partners' }];

function Chips({ ids, you, vs, lane }: { ids: string[]; you: string; vs?: boolean; lane?: Position | null }) {
  const list = ids.map((id) => championById.get(id)).filter((x): x is Champion => !!x);
  return (
    <div className="chip-row">
      {list.map((o) => (
        <Link key={o.id} to={vs ? (lane ? duelHref(you, o.id, lane) : `/wildrift/1v1?you=${you}&vs=${o.id}`) : `/wildrift/champions/${o.id}`} className="wr-chip" title={vs ? `Open ${o.name} matchup` : o.name}>
          <ChampIcon c={o} size={30} />
          <span className="wr-chip-text"><strong>{o.name}</strong></span>
        </Link>
      ))}
    </div>
  );
}

export function MetaCounters({ c }: { c: Champion }) {
  const [lane, setLane] = useState(0);
  const counters = c.meta?.counters ?? [];
  const items = (c.meta?.counterItems ?? []).map((n) => itemByName.get(n.replace(/[’‘]/g, "'"))).filter((i) => !!i);
  if (!counters.length && !items.length) return null;
  const k = counters[Math.min(lane, counters.length - 1)];
  const synergy = k && SYNERGIES.find((s) => k.synergies[s.lv].length);
  return (
    <section className="panel wr-panel">
      <div className="panel-head">
        <h3>Counters {k?.role && <span className="muted small">· {k.role}</span>}</h3>
        <LaneTabs lanes={counters.map((x) => x.role)} lane={lane} onChange={setLane} />
      </div>
      {k && (
        <div className="wr-counter-grid">
          {THREATS.filter((t) => k.threats[t.lv].length).map((t) => (
            <div key={t.lv} className={`wr-counter-group ${t.tone}`}>
              <h4>{t.label} <span className="muted small">{k.threats[t.lv].length}</span></h4>
              <Chips ids={k.threats[t.lv]} you={c.id} vs lane={k.role} />
            </div>
          ))}
          {!k.threats.major.length && !k.threats.extreme.length && (
            <p className="muted small">Major and extreme threats are WR-META PRO content and aren't shown here — the 1v1 advisor covers them from the kits.</p>
          )}
          {synergy && (
            <div className="wr-counter-group">
              <h4>{synergy.label}</h4>
              <Chips ids={k.synergies[synergy.lv]} you={c.id} />
            </div>
          )}
        </div>
      )}
      {items.length > 0 && (
        <div className="wr-counter-group">
          <h4>Buy against {c.name}</h4>
          <div className="wr-build-row">{items.map((i) => <ItemIcon key={i!.id} i={i!} size={40} />)}</div>
        </div>
      )}
      <Source c={c} />
    </section>
  );
}
