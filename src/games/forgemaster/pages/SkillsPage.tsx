import { useState } from 'react';
import { ASCENSION_NAMES, fmt, MAX_SKILL_LEVEL, rarityIndex, skillAt, skills, type Skill } from '../data';
import { Hero, Icon, RarityTag } from '../components/Bits';

const KIND = { damage: 'Damage', buff: 'Buff', summon: 'Summon' } as const;

/** The skill text with its numbers set to the chosen level. */
function describe(s: Skill, level: number, asc: number) {
  const l = skillAt(s, level, asc), l1 = s.levels[0];
  let t = s.description;
  if (l1.damage) t = t.split(l1.damage.toLocaleString('en-US')).join(fmt(l.damage));
  if (l1.health) t = t.split(l1.health.toLocaleString('en-US')).join(fmt(l.health));
  return t;
}

export default function SkillsPage() {
  const [level, setLevel] = useState(1);
  const [asc, setAsc] = useState(0);
  const list = [...skills].sort((a, b) => rarityIndex(b.rarity) - rarityIndex(a.rarity) || a.name.localeCompare(b.name));
  return (
    <div className="page">
      <Hero
        title="Skills"
        lead="Up to 3 skills fire on their own in a fight, the first about 4 seconds in. Every skill you own also gives passive Damage and Health, equipped or not. Skills never crit or hit twice; Skill Damage and Damage % boost them."
      />
      <div className="toolbar">
        <label className="check">Skill level <input type="number" min={1} max={MAX_SKILL_LEVEL} value={level} onChange={(e) => setLevel(Math.max(1, Math.min(MAX_SKILL_LEVEL, +e.target.value || 1)))} style={{ width: 80, minWidth: 0 }} /></label>
        <label className="check">Ascension
          <select value={asc} onChange={(e) => setAsc(+e.target.value)}>{ASCENSION_NAMES.map((n, i) => <option key={i} value={i}>{n}</option>)}</select>
        </label>
      </div>
      <div className="fm-skill-grid">
        {list.map((s) => {
          const l = skillAt(s, level, asc);
          return (
            <div key={s.id} className="panel fm-skill">
              <div className="panel-head"><h3 className="fm-named"><Icon kind="skills" id={s.id} alt="" size={40} r={s.rarity} />{s.name}</h3><RarityTag r={s.rarity} /></div>
              <p className="small" style={{ margin: 0 }}>{describe(s, level, asc)}</p>
              <dl className="fm-kv">
                <dt>Type</dt><dd>{KIND[s.kind]}</dd>
                <dt>Cooldown</dt><dd>{s.cooldown} s{s.duration ? `, after ${s.duration} s active` : ''}</dd>
                {l.damage > 0 && <><dt>{s.kind === 'buff' ? 'Damage bonus' : s.kind === 'summon' ? 'Damage per shot' : 'Damage'}</dt><dd className="fm-dmg fm-num">{fmt(l.damage)}</dd></>}
                {l.health > 0 && <><dt>Health bonus</dt><dd className="fm-hp fm-num">{fmt(l.health)}</dd></>}
                <dt>Passive</dt><dd><span className="fm-dmg fm-num">{fmt(l.passiveDamage)}</span> Damage · <span className="fm-hp fm-num">{fmt(l.passiveHealth)}</span> Health</dd>
              </dl>
            </div>
          );
        })}
      </div>
    </div>
  );
}
