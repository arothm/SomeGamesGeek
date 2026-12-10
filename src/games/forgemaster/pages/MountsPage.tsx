import { useState, type CSSProperties } from 'react';
import { ASCENSION_NAMES, data, MAX_MOUNT_LEVEL, mounts, mountStats, petSubs, rarityIndex, rarities, RARITY_NAMES, type Rarity } from '../data';
import { Hero, RarityFilter, Vals } from '../components/Bits';
import Img from '../../../components/Img';

export default function MountsPage() {
  const [level, setLevel] = useState(1);
  const [asc, setAsc] = useState(0);
  const [rar, setRar] = useState<Rarity | ''>('');
  const list = [...mounts].sort((a, b) => rarityIndex(b.rarity) - rarityIndex(a.rarity) || a.name.localeCompare(b.name));
  return (
    <div className="page">
      <Hero
        title="Mounts"
        lead="Mounts don't attack either: one is equipped at a time and its Damage and Health are added to yours. Mounts of the same rarity have the same stats — only their looks differ. In the Arena a mount is worth as much Health as 4 pets."
      />
      <RarityFilter value={rar} onChange={setRar} options={rarities.filter((r) => list.some((x) => x.rarity === r))} />
      <div className="toolbar">
        <label className="check">Mount level <input type="number" min={1} max={MAX_MOUNT_LEVEL} value={level} onChange={(e) => setLevel(Math.max(1, Math.min(MAX_MOUNT_LEVEL, +e.target.value || 1)))} style={{ width: 80, minWidth: 0 }} /></label>
        <label className="check">Ascension
          <select value={asc} onChange={(e) => setAsc(+e.target.value)}>{ASCENSION_NAMES.map((n, i) => <option key={i} value={i}>{n}</option>)}</select>
        </label>
      </div>
      <div className="fm-cards">
        {list.filter((x) => !rar || x.rarity === rar).map((m) => {
          const s = mountStats(m, level, asc);
          return (
            <div key={m.id} className="fm-panel fm-card rv-item">
              <span className="fm-tile" style={{ '--rc': `var(--fm-${m.rarity})` } as CSSProperties}>
                <Img src={`/img/forgemaster/mounts/${m.id}.webp`} alt="" />
                <span className="fm-tag">{RARITY_NAMES[m.rarity]}</span>
              </span>
              <h3>{m.name}</h3>
              <Vals damage={s.damage} health={s.health} />
              <small>{petSubs(m.rarity)} substats{m.topUse ? ` · used by ${m.topUse} of ${data.meta.topPlayers} top players` : ''}</small>
            </div>
          );
        })}
      </div>
      <p className="muted small">Each mount level adds about ×1.006.</p>
    </div>
  );
}
