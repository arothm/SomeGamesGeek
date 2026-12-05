import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Img from '../../../components/Img';
import { items, itemById, itemByName, itemWikiUrl } from '../data';
import type { Item } from '../types';
import { ItemIcon } from '../components/Icons';

const CATS: { id: Item['category'] | ''; label: string }[] = [
  { id: '', label: 'All' },
  { id: 'legendary', label: 'Legendary' },
  { id: 'epic', label: 'Epic' },
  { id: 'basic', label: 'Basic' },
  { id: 'boots', label: 'Boots' },
  { id: 'enchant', label: 'Enchants' },
];
const STAT_FILTERS = [
  ['', 'Any stat'], ['ad', 'Attack Damage'], ['ap', 'Ability Power'], ['as', 'Attack Speed'], ['crit', 'Critical Rate'],
  ['hp', 'Health'], ['armor', 'Armor'], ['mr', 'Magic Resist'], ['ah', 'Ability Haste'], ['mana', 'Mana'],
] as const;

export default function ItemsPage() {
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Item['category'] | ''>('legendary');
  const [stat, setStat] = useState('');
  const selected = itemById.get(params.get('item') ?? '');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items
      .filter((i) => i.category !== 'trinket')
      .filter((i) => (!cat || i.category === cat) && (!stat || i.stats.some((x) => x.key === stat || (stat === 'ms' && x.key === 'msflat'))))
      .filter((i) => !s || i.name.toLowerCase().includes(s) || i.effects.some((e) => e.text.toLowerCase().includes(s)))
      .sort((a, b) => (a.cost ?? 0) - (b.cost ?? 0) || a.name.localeCompare(b.name));
  }, [q, cat, stat]);
  const select = (i: Item) => setParams({ item: i.id }, { replace: true });

  return (
    <div className="page">
      <section className="hero compact">
        <div className="eyebrow">Wild Rift</div>
        <h1>Item shop</h1>
        <p className="lead">Every item with its stats, passives and build path. Search also matches effect text (try “grievous” or “shield”).</p>
      </section>
      <div className="toolbar">
        <input placeholder="Search items or effects…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search items" />
        <div className="seg">
          {CATS.map((c) => <button key={c.id} className={cat === c.id ? 'active' : ''} onClick={() => setCat(c.id)}>{c.label}</button>)}
        </div>
        <select value={stat} onChange={(e) => setStat(e.target.value)} aria-label="Stat">
          {STAT_FILTERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <span className="muted small">{list.length} items</span>
      </div>
      <div className="wr-shop">
        <div className="wr-shop-grid">
          {list.map((i) => (
            <button key={i.id} className={`wr-shop-item ${selected?.id === i.id ? 'selected' : ''}`} onClick={() => select(i)}>
              <Img src={i.icon} alt={i.name} size={48} />
              <span className="wr-shop-name">{i.name}</span>
              <span className="wr-gold">{i.cost ?? '—'}</span>
            </button>
          ))}
        </div>
        <aside className="panel wr-panel wr-item-detail">
          {selected ? <ItemDetail i={selected} /> : <p className="muted">Select an item to see its details.</p>}
        </aside>
      </div>
    </div>
  );
}

function ItemDetail({ i }: { i: Item }) {
  const from = i.recipe.map((n) => itemByName.get(n)).filter((x): x is Item => !!x);
  const into = i.buildsInto.map((n) => itemByName.get(n)).filter((x): x is Item => !!x);
  return (
    <div className="stack-sm">
      <div className="wr-item-head">
        <Img src={i.icon} alt={i.name} size={64} />
        <div>
          <h3>{i.name}</h3>
          <span className="wr-gold">{i.cost ?? '—'} gold</span> <span className="tag">{i.category}</span>
        </div>
      </div>
      {i.stats.length > 0 && (
        <ul className="wr-stat-list">
          {i.stats.map((s) => <li key={s.key}>+{s.value}{s.percent ? '%' : ''} <span>{s.label}</span></li>)}
        </ul>
      )}
      {i.effects.map((e, k) => (
        <div key={k} className="wr-effect">
          <b>{e.unique ? 'Unique ' : ''}{e.kind}{e.name ? ` — ${e.name}` : ''}</b>{e.cooldown && <span className="muted small"> ({e.cooldown}s)</span>}
          <p>{e.text}</p>
        </div>
      ))}
      {i.limit && <p className="muted small">{i.limit}</p>}
      {from.length > 0 && <div><div className="eyebrow">Builds from</div><div className="wr-build-row">{from.map((x) => <ItemIcon key={x.id} i={x} size={36} />)}</div></div>}
      {into.length > 0 && <div><div className="eyebrow">Builds into</div><div className="wr-build-row">{into.map((x) => <ItemIcon key={x.id} i={x} size={36} />)}</div></div>}
      {i.source === 'wr-meta'
        ? <p className="muted small">Newer than the wiki's item list — stats and effects from WR-META's tooltips.</p>
        : <a href={itemWikiUrl(i)} target="_blank" rel="noreferrer" className="small">Open on the wiki ↗</a>}
    </div>
  );
}
