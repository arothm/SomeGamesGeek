import { useState } from 'react';
import { ASCENSION_NAMES, data, MAX_PET_LEVEL, petStats, petSubs, pets, rarityIndex } from '../data';
import { Dmg, Hero, Hp, Named, RarityTag } from '../components/Bits';

const TYPE_NAMES = { balanced: 'Balanced', damage: 'Damage', health: 'Health' } as const;

export default function PetsPage() {
  const [level, setLevel] = useState(1);
  const [asc, setAsc] = useState(0);
  const list = [...pets].sort((a, b) => rarityIndex(b.rarity) - rarityIndex(a.rarity) || a.name.localeCompare(b.name));
  return (
    <div className="page">
      <Hero
        title="Pets"
        lead="Pets don't attack: their Damage and Health are added to yours, and you can equip 3. Rarity beats level — a level 1 pet of the next rarity is stronger than a maxed one. Damage pets get ×1.5 Damage and ×0.5 Health, Health pets the reverse."
      />
      <div className="toolbar">
        <label className="check">Pet level <input type="number" min={1} max={MAX_PET_LEVEL} value={level} onChange={(e) => setLevel(Math.max(1, Math.min(MAX_PET_LEVEL, +e.target.value || 1)))} style={{ width: 80, minWidth: 0 }} /></label>
        <label className="check">Ascension
          <select value={asc} onChange={(e) => setAsc(+e.target.value)}>{ASCENSION_NAMES.map((n, i) => <option key={i} value={i}>{n}</option>)}</select>
        </label>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>Pet</th><th>Rarity</th><th>Type</th><th>Damage</th><th>Health</th><th>Substats</th><th>Top players</th></tr></thead>
          <tbody>
            {list.map((p) => {
              const s = petStats(p, level, asc);
              return (
                <tr key={p.id}>
                  <td><Named kind="pets" id={p.id} name={p.name} r={p.rarity} /></td>
                  <td><RarityTag r={p.rarity} /></td>
                  <td>{TYPE_NAMES[p.type]}</td>
                  <td><Dmg v={s.damage} /></td>
                  <td><Hp v={s.health} /></td>
                  <td className="muted">{petSubs(p.rarity)}</td>
                  <td className="muted">{p.topUse ? `${p.topUse} of ${data.meta.topPlayers}` : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">Each pet level adds ×1.01. "Top players" counts the #1 player of each server who has the pet equipped.</p>
    </div>
  );
}
