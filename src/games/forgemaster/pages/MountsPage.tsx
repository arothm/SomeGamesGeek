import { useState } from 'react';
import { ASCENSION_NAMES, data, MAX_MOUNT_LEVEL, mounts, mountStats, petSubs, rarityIndex } from '../data';
import { Dmg, Hero, Hp, Named, RarityTag } from '../components/Bits';

export default function MountsPage() {
  const [level, setLevel] = useState(1);
  const [asc, setAsc] = useState(0);
  const list = [...mounts].sort((a, b) => rarityIndex(b.rarity) - rarityIndex(a.rarity) || a.name.localeCompare(b.name));
  return (
    <div className="page">
      <Hero
        title="Mounts"
        lead="Mounts don't attack either: one is equipped at a time and its Damage and Health are added to yours. Mounts of the same rarity have the same stats — only their looks differ. In the Arena a mount is worth as much Health as 4 pets."
      />
      <div className="toolbar">
        <label className="check">Mount level <input type="number" min={1} max={MAX_MOUNT_LEVEL} value={level} onChange={(e) => setLevel(Math.max(1, Math.min(MAX_MOUNT_LEVEL, +e.target.value || 1)))} style={{ width: 80, minWidth: 0 }} /></label>
        <label className="check">Ascension
          <select value={asc} onChange={(e) => setAsc(+e.target.value)}>{ASCENSION_NAMES.map((n, i) => <option key={i} value={i}>{n}</option>)}</select>
        </label>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>Mount</th><th>Rarity</th><th>Damage</th><th>Health</th><th>Substats</th><th>Top players</th></tr></thead>
          <tbody>
            {list.map((m) => {
              const s = mountStats(m, level, asc);
              return (
                <tr key={m.id}>
                  <td><Named kind="mounts" id={m.id} name={m.name} r={m.rarity} /></td>
                  <td><RarityTag r={m.rarity} /></td>
                  <td><Dmg v={s.damage} /></td>
                  <td><Hp v={s.health} /></td>
                  <td className="muted">{petSubs(m.rarity)}</td>
                  <td className="muted">{m.topUse ? `${m.topUse} of ${data.meta.topPlayers}` : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">Each mount level adds about ×1.006.</p>
    </div>
  );
}
