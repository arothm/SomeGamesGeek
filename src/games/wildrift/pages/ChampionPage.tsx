import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Img from '../../../components/Img';
import NotFound from '../../../pages/NotFound';
import { champions, championById, itemByName, runeByName, spellByName, statAt, MAX_LEVEL, wikiUrl, ratesOf, metaInfo } from '../data';
import { kitOf, ARCHETYPE_LABEL } from '../engine/kit';
import type { Champion, Position } from '../types';
import { analyzeMatchup } from '../engine/matchup';
import { duelHref } from '../engine/team';
import { ChampIcon, ItemIcon, Pips, PositionBadge, RuneIcon, SpellIcon, TierBadge, WinRate } from '../components/Icons';
import { MetaBuilds, MetaCounters, MetaRates } from '../components/MetaSections';

function MatchChip({ you, o, label, lane }: { you: string; o: Champion; label: string; lane?: Position }) {
  return (
    <Link to={lane ? duelHref(you, o.id, lane) : `/wildrift/1v1?you=${you}&vs=${o.id}`} className="wr-chip">
      <ChampIcon c={o} size={34} />
      <span className="wr-chip-text"><strong>{o.name}</strong><small>{label}</small></span>
    </Link>
  );
}

const KEY_LABEL = { P: 'Passive', Q: 'Q', W: 'W', E: 'E', R: 'Ultimate' } as const;

export default function ChampionPage() {
  const { id = '' } = useParams();
  const c = championById.get(id);
  const [level, setLevel] = useState(1);
  const kit = c && kitOf(c);

  // How this champion fares against others in its main position (same engine as the 1v1 page).
  const matchups = useMemo(() => {
    if (!c) return { best: [], worst: [] };
    const lane = c.positions[0];
    const rivals = champions.filter((o) => o.id !== c.id && (!lane || o.positions.includes(lane)));
    const scored = rivals.map((o) => ({ o, m: analyzeMatchup(c.id, o.id, lane)! })).sort((a, b) => b.m.score - a.m.score);
    return { best: scored.slice(0, 5), worst: scored.slice(-5).reverse(), lane };
  }, [c]);

  if (!c || !kit) return <NotFound />;
  const s = c.stats;
  const r = ratesOf(c);
  const stat = (label: string, base: number | null, growth: number | null, digits = 0) => (
    <tr key={label}>
      <th>{label}</th>
      <td>{base == null ? '—' : statAt(base, growth, level)!.toFixed(digits)}</td>
      <td className="muted small">{base == null ? 'not listed yet' : `${base}${growth ? ` + ${growth}/lvl` : ''}`}</td>
    </tr>
  );

  return (
    <div className="page">
      <section className="wr-champ-header">
        <Img src={c.splash} alt={c.name} className="wr-champ-splash" />
        <div className="wr-champ-header-body">
          <div className="eyebrow">{c.classes.join(' · ')} · {ARCHETYPE_LABEL[kit.archetype]}</div>
          <h1>{c.name} {r && <TierBadge tier={r.tier} size="lg" />}</h1>
          <p className="wr-champ-title">{c.title}</p>
          {r && <p className="wr-champ-rates"><WinRate v={r.win} /> win rate · {r.pick?.toFixed(2)}% pick · {r.ban?.toFixed(2)}% ban <span className="muted small">({c.positions[0]}, Diamond+)</span></p>}
          <div className="wr-pos-row">
            {c.positions.map((p) => <PositionBadge key={p} p={p} />)}
            {c.estimated && <span className="muted small" title="The wiki leaves this champion's position or subclass blank; the site fills it in from community consensus.">estimated</span>}
          </div>
          <div className="wr-ratings">
            {(['damage', 'toughness', 'utility', 'difficulty'] as const).map((k) => (
              <div key={k}><span>{k}</span><Pips value={c.ratings[k]} /></div>
            ))}
          </div>
          <div className="meta-row">
            <span>{c.rangeType || (kit.ranged ? 'Ranged' : 'Melee')}</span>
            {c.adaptive && <span>{c.adaptive} damage</span>}
            <span>{c.resource || 'No resource'}</span>
            {c.released && <span>Released {c.released}</span>}
          </div>
          <div className="hero-actions">
            <Link to={`/wildrift/1v1?you=${c.id}`} className="btn btn-primary">Play {c.name} in a matchup</Link>
            <Link to={`/wildrift/counters?c=${c.id}`} className="btn">Who counters {c.name}?</Link>
            {c.source === 'wiki' && <a className="btn" href={wikiUrl(c)} target="_blank" rel="noreferrer">Wiki ↗</a>}
            {c.meta && <a className="btn" href={c.meta.url} target="_blank" rel="noreferrer">WR-META ↗</a>}
          </div>
        </div>
      </section>

      <div className="grid-2">
        <section className="panel wr-panel">
          <div className="panel-head">
            <h3>Base stats {c.statsFromMeta && <span className="muted small">· WR-META{metaInfo.patch ? `, patch ${metaInfo.patch}` : ''}</span>}</h3>
            <label className="wr-level">
              Level <strong>{level}</strong>
              <input type="range" min={1} max={MAX_LEVEL} value={level} onChange={(e) => setLevel(+e.target.value)} />
            </label>
          </div>
          <table className="kv">
            <tbody>
              {stat('Health', s.hp, s.hpLvl)}
              {s.mp ? stat(c.resource || 'Mana', s.mp, s.mpLvl) : null}
              {stat('Attack damage', s.ad, s.adLvl)}
              {stat('Attack speed', s.as, 0, 3)}
              {stat('Armor', s.armor, s.armorLvl, 1)}
              {stat('Magic resist', s.mr, s.mrLvl, 1)}
              {stat('Health regen', s.hp5, s.hp5Lvl, 1)}
              <tr><th>Attack range</th><td>{s.range}</td><td className="muted small">{c.estimatedStats.includes('range') ? 'estimated from LoL PC' : ''}</td></tr>
              <tr><th>Move speed</th><td>{s.ms}</td><td className="muted small">{c.estimatedStats.includes('ms') ? 'estimated from LoL PC' : ''}</td></tr>
            </tbody>
          </table>
        </section>
        <section className="panel wr-panel">
          <h3>Kit at a glance</h3>
          <ul className="wr-kit">
            <li><b>Crowd control</b>{kit.hardCC.length ? kit.hardCC.map((t) => `${t.ability.name} (${t.hardCC.join('/')})`).join(', ') : 'None (hard)'}</li>
            <li><b>Mobility</b>{kit.dashes.length ? kit.dashes.map((t) => t.ability.name).join(', ') : 'No dashes'}</li>
            <li><b>Sustain</b>{[...kit.sustain, ...kit.shields].map((t) => t.ability.name).filter((v, i, a) => a.indexOf(v) === i).join(', ') || '—'}</li>
            <li><b>Longest skill shot</b>{kit.longestPoke ? `${kit.longestPoke} range` : '—'}</li>
            <li><b>Power curve</b>
              <span className="wr-curve">
                {(['early', 'mid', 'late'] as const).map((k) => <span key={k}><i style={{ height: `${kit.curve[k] * 100}%` }} />{k}</span>)}
              </span>
            </li>
          </ul>
          {kit.incomplete && <p className="muted small">Only {c.abilities.length} of this champion's abilities are listed.</p>}
        </section>
      </div>

      {c.meta && (
        <>
          <div className="grid-2">
            <MetaRates c={c} />
            <MetaCounters c={c} />
          </div>
          <MetaBuilds c={c} />
        </>
      )}

      <section>
        <h2 className="section-title">Abilities</h2>
        <div className="wr-abilities">
          {c.abilities.map((a, k) => (
            <article key={k} className="wr-ability">
              <div className="wr-ability-icon">
                <Img src={a.icon} alt={a.name} size={56} />
                <span className="wr-key">{a.key === 'P' ? 'P' : a.key}</span>
              </div>
              <div>
                <h4>{a.name} <span className="tag">{KEY_LABEL[a.key]}</span></h4>
                <p className="wr-ability-desc">{a.description}</p>
                {a.leveling && <p className="wr-leveling">{a.leveling}</p>}
                <div className="meta-row small">
                  {a.cooldown && <span>⏱ {a.cooldown}s</span>}
                  {a.cost && <span>◆ {a.cost}</span>}
                  {a.range && <span>↔ {a.range}</span>}
                  {a.damageType && <span>{a.damageType}</span>}
                </div>
              </div>
            </article>
          ))}
          {!c.abilities.length && <p className="muted">No ability data for this champion yet.</p>}
          {c.source === 'wr-meta' && c.abilities.length > 0 && <p className="muted small">Abilities from WR-META — the wiki has no Wild Rift page for {c.name} yet.</p>}
        </div>
      </section>

      {c.builds.length > 0 && (
        <section>
          <h2 className="section-title">Wiki builds {c.buildDate && <span className="muted small">· {c.buildDate}</span>}</h2>
          <div className="grid-2">
            {c.builds.map((b) => (
              <div key={b.title} className="panel wr-panel">
                <h3>{b.title}</h3>
                <div className="wr-build-row">
                  {b.items.map((n) => itemByName.get(n)).map((i, k) => (i ? <ItemIcon key={k} i={i} size={44} /> : <span key={k} className="tag" title="Not in the current item list">{b.items[k]}</span>))}
                </div>
                <div className="wr-build-row">
                  {b.runes.map((n) => runeByName.get(n)).map((r, k) => (r ? <RuneIcon key={k} r={r} size={34} /> : <span key={k} className="tag">{b.runes[k]}</span>))}
                  <span className="wr-sep" />
                  {b.spells.map((n) => spellByName.get(n)).map((sp, k) => sp && <SpellIcon key={k} s={sp} size={34} />)}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="grid-2">
        <div className="panel wr-panel good">
          <h3>Advisor: strong against {matchups.lane && <span className="muted small">in {matchups.lane}</span>}</h3>
          <div className="chip-row">
            {matchups.best.map(({ o, m }) => <MatchChip key={o.id} you={c.id} o={o} label={m.verdict.label} lane={matchups.lane} />)}
          </div>
        </div>
        <div className="panel wr-panel bad">
          <h3>Advisor: struggles against <Link to={`/wildrift/counters?c=${c.id}`} className="small">all counters →</Link></h3>
          <div className="chip-row">
            {matchups.worst.map(({ o, m }) => <MatchChip key={o.id} you={c.id} o={o} label={m.verdict.label} lane={matchups.lane} />)}
          </div>
        </div>
      </section>
    </div>
  );
}
