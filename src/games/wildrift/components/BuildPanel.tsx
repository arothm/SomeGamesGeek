import type { ReactNode } from 'react';
import type { Item } from '../types';
import type { BuildPlan, Pick } from '../engine/build';
import type { Rune } from '../types';
import { ItemIcon, RuneIcon, SpellIcon } from './Icons';

/** The item's main stats in a few words ("60 attack damage, 25% critical rate"). */
const gist = (i: Item) => i.stats.slice(0, 3).map((s) => `${s.value}${s.percent ? '%' : ''} ${s.label.toLowerCase()}`).join(', ');

function RuneWhy({ p, size }: { p: Pick<Rune>; size: number }) {
  return (
    <div className={`wr-rune-why ${p.changed ? 'changed' : ''}`}>
      <RuneIcon r={p.value} size={size} />
      <div><strong>{p.value.name}</strong>{p.why && <small>{p.why}</small>}</div>
    </div>
  );
}

/** An adapted build: items, runes and summoner spells, each with a one- or two-line reason. */
export default function BuildPanel({ b, title = 'Your build', note }: { b: BuildPlan; title?: string; note?: ReactNode }) {
  return (
    <section className="panel wr-panel">
      <div className="panel-head">
        <h2>{title}</h2>
        <span className="muted small">{b.source}</span>
      </div>
      {note}
      <div className="wr-build">
        <div className="wr-build-items">
          {[b.boots, b.enchant].map((p, k) => p && (
            <div key={k} className={`wr-build-pick ${p.changed ? 'changed' : ''}`}>
              <ItemIcon i={p.value} size={48} />
              <div><strong>{p.value.name}</strong><small>{k === 0 ? 'Boots' : 'Enchant (boots upgrade)'} · {p.why}</small></div>
            </div>
          ))}
          {b.items.map((p, k) => (
            <div key={p.value.id} className={`wr-build-pick ${p.changed ? 'changed' : ''}`}>
              <span className="wr-build-n">{k + 1}</span>
              <ItemIcon i={p.value} size={48} />
              <div>
                <strong>{p.value.name}</strong>
                <small>{p.why}</small>
                {p.value.stats.length > 0 && <small className="wr-gist">{p.value.cost ? `${p.value.cost} gold · ` : ''}{gist(p.value)}</small>}
              </div>
            </div>
          ))}
        </div>
        <div className="wr-build-side">
          <h4>Runes</h4>
          <div className="wr-rune-whys">
            {b.keystone && <RuneWhy p={b.keystone} size={44} />}
            {b.primary.map((p) => <RuneWhy key={p.value.id} p={p} size={32} />)}
            {b.secondary && <RuneWhy p={b.secondary} size={32} />}
          </div>
          <h4>Summoner spells</h4>
          <div className="wr-rune-whys">
            {b.spells.map((s) => (
              <div key={s.value.id} className={`wr-rune-why ${s.changed ? 'changed' : ''}`}>
                <SpellIcon s={s.value} size={36} />
                <div><strong>{s.value.name}</strong>{s.why && <small>{s.why}</small>}</div>
              </div>
            ))}
          </div>
          <p className="muted small">Highlighted picks were changed for this matchup. Hover an icon for its full description.</p>
        </div>
      </div>
    </section>
  );
}
