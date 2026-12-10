import { useState, type CSSProperties } from 'react';
import { ASCENSION_NAMES, data, MAX_PET_LEVEL, petStats, petSubs, pets, rarityIndex, rarities, RARITY_NAMES, type Rarity } from '../data';
import { Hero, RarityFilter, Vals } from '../components/Bits';
import Img from '../../../components/Img';

const TYPE_NAMES = { balanced: 'Balanced', damage: 'Damage', health: 'Health' } as const;

export default function PetsPage() {
  const [level, setLevel] = useState(1);
  const [asc, setAsc] = useState(0);
  const [rar, setRar] = useState<Rarity | ''>('');
  const list = [...pets].sort((a, b) => rarityIndex(b.rarity) - rarityIndex(a.rarity) || a.name.localeCompare(b.name));
  return (
    <div className="page">
      <Hero
        title="Pets"
        lead="Pets don't attack: their Damage and Health are added to yours, and you can equip 3. Rarity beats level — a level 1 pet of the next rarity is stronger than a maxed one. Damage pets get ×1.5 Damage and ×0.5 Health, Health pets the reverse."
      />
      <RarityFilter value={rar} onChange={setRar} options={rarities.filter((r) => list.some((x) => x.rarity === r))} />
      <div className="toolbar">
        <label className="check">Pet level <input type="number" min={1} max={MAX_PET_LEVEL} value={level} onChange={(e) => setLevel(Math.max(1, Math.min(MAX_PET_LEVEL, +e.target.value || 1)))} style={{ width: 80, minWidth: 0 }} /></label>
        <label className="check">Ascension
          <select value={asc} onChange={(e) => setAsc(+e.target.value)}>{ASCENSION_NAMES.map((n, i) => <option key={i} value={i}>{n}</option>)}</select>
        </label>
      </div>
      <div className="fm-cards">
        {list.filter((x) => !rar || x.rarity === rar).map((p) => {
          const s = petStats(p, level, asc);
          return (
            <div key={p.id} className="fm-panel fm-card rv-item">
              <span className="fm-tile" style={{ '--rc': `var(--fm-${p.rarity})` } as CSSProperties}>
                <Img src={`/img/forgemaster/pets/${p.id}.webp`} alt="" />
                <span className="fm-tag">{RARITY_NAMES[p.rarity]} · {TYPE_NAMES[p.type]}</span>
              </span>
              <h3>{p.name}</h3>
              <Vals damage={s.damage} health={s.health} />
              <small>{petSubs(p.rarity)} substats{p.topUse ? ` · used by ${p.topUse} of ${data.meta.topPlayers} top players` : ''}</small>
            </div>
          );
        })}
      </div>
      <p className="muted small">Each pet level adds ×1.01. "Top players" counts the #1 player of each server who has the pet equipped.</p>
    </div>
  );
}
