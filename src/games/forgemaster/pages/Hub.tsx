import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import Img from '../../../components/Img';
import { CountUp } from '../../../components/motion';
import { ages, data, fmt, items, itemStats, mounts, pets, rules, skills } from '../data';
import { Icon, RarityTag, Vals } from '../components/Bits';

const topBy = <T extends { topUse: number }>(xs: T[]) => [...xs].filter((x) => x.topUse > 0).sort((a, b) => b.topUse - a.topUse);

export default function Hub() {
  const weapons = items.filter((i) => i.slot === 'weapon');
  const top = data.meta.topPlayers;
  const last = ages[ages.length - 1];
  return (
    <div className="page">
      <section className="fm-panel fm-hero2">
        <p className="eyebrow">Game database · version {data.version}</p>
        <h1 className="fm-ribbon">Forge <span style={{ color: 'var(--fm-yellow)' }}>Master</span></h1>
        <p className="lead">
          Every item, pet, mount and skill with its stats at any level, the rules behind the fights, and a Build Compare tool: enter your build, add
          a piece you just forged or hatched, and see how a 1v1 Arena fight goes with it equipped.
        </p>
        <div className="fm-pills">
          {[
            [items.length, `Items in ${ages.length} ages`, '/img/forgemaster/slots/weapon.webp'],
            [pets.length, 'Pets', pets[0] && `/img/forgemaster/pets/${pets[0].id}.webp`],
            [mounts.length, 'Mounts', mounts[0] && `/img/forgemaster/mounts/${mounts[0].id}.webp`],
            [skills.length, 'Skills', skills[0] && `/img/forgemaster/skills/${skills[0].id}.webp`],
          ].map(([n, label, icon], i) => (
            <span key={label as string} className="fm-pill" style={{ '--n': i } as CSSProperties}>
              <Img src={icon as string} alt="" eager />
              <b><CountUp value={n as number} /></b> {label}
            </span>
          ))}
        </div>
        <div className="fm-actions">
          <Link className="btn fm-btn-red" to="/forgemaster/compare">Open Build Compare</Link>
          <Link className="btn fm-btn-blue" to="/forgemaster/items">Browse items</Link>
        </div>
      </section>

      <Ages />

      <section>
        <h2 className="section-title">How the numbers work</h2>
        <div className="fm-facts">
          <div className="fm-fact"><strong>×4</strong><span>Item stats per new age. One age up beats 98 item levels (each level is only ×1.01).</span></div>
          <div className="fm-fact"><strong>×{rules.meleeMultiplier}</strong><span>Damage of a melee weapon; ranged weapons hit from about {weapons.find((w) => w.kind === 'ranged')?.range} away instead of {weapons.find((w) => w.kind === 'melee')?.range}.</span></div>
          <div className="fm-fact"><strong>{rules.attackInterval} s</strong><span>Between hits with no Attack Speed. Speed works in 0.1 s steps: +66.67% gets you to 1 s.</span></div>
          <div className="fm-fact"><strong>+{rules.baseCritDamage * 100}%</strong><span>Critical Damage everyone starts with. Critical Damage only matters with Critical Chance.</span></div>
          <div className="fm-fact"><strong>{rules.powerDamage}·D + {rules.powerHealth}·H</strong><span>Power: Damage counts 8× Health. Substats are not in Power but do change fights.</span></div>
          <div className="fm-fact"><strong>×{1 + 3 * rules.hpPerPet + 3 * rules.hpPerSkill + rules.hpForMount}</strong><span>Arena Health with 3 pets, 3 skills and a mount. {rules.arenaSeconds} s timer, then the higher Health % wins.</span></div>
          <div className="fm-fact"><strong>{fmt(last.damage)}</strong><span>Damage of a level 1 {last.name} item (the newest age), {fmt(last.health)} Health for armour pieces.</span></div>
          <div className="fm-fact"><strong>×{fmt(rules.ascension[3])}</strong><span>Stats at Ascension 3 (×{rules.ascension[1]} per step) for gear, pets, mounts and skills.</span></div>
        </div>
      </section>

      {top > 0 && (
        <section className="grid-2">
          <div className="panel">
            <h3>Pets the top players use</h3>
            <p className="muted small">Equipped by the #1 player of each of {top} servers.</p>
            <ul className="fm-icon-list">{topBy(pets).map((p) => <li key={p.id}><Icon kind="pets" id={p.id} alt="" size={28} r={p.rarity} />{p.name} <RarityTag r={p.rarity} /> <span className="muted">· {p.topUse} of {top}</span></li>)}</ul>
          </div>
          <div className="panel">
            <h3>Mounts the top players use</h3>
            <p className="muted small">
              Equipped by the #1 player of each of {top} servers.
              {data.meta.meleeShare && <> {data.meta.meleeShare.melee} of {data.meta.meleeShare.of} of them fight with a melee weapon.</>}
            </p>
            <ul className="fm-icon-list">{topBy(mounts).map((p) => <li key={p.id}><Icon kind="mounts" id={p.id} alt="" size={28} r={p.rarity} />{p.name} <RarityTag r={p.rarity} /> <span className="muted">· {p.topUse} of {top}</span></li>)}</ul>
          </div>
        </section>
      )}
      <p className="muted small">Game version {data.version} · data updated {new Date(data.scraped).toLocaleDateString()}.</p>
    </div>
  );
}

/** The ages as a track of discs, like the game's age path. Picking one shows its first weapon. */
function Ages() {
  const [at, setAt] = useState(ages.length - 1);
  const a = ages[at];
  const weapon = items.find((i) => i.slot === 'weapon' && i.age === at);
  return (
    <section>
      <h2 className="section-title">The ages</h2>
      <div className="fm-track" role="group" aria-label="Ages">
        {ages.map((g, i) => (
          <button type="button" key={g.id} className={`fm-node ${i === at ? 'on' : ''}`} aria-pressed={i === at} onClick={() => setAt(i)}>
            <span className="fm-disc"><Img src={`/img/forgemaster/ages/${g.id}.webp`} alt="" /></span>
            <small>{g.name}</small>
          </button>
        ))}
      </div>
      <div className="fm-panel fm-agecard" key={at}>
        {weapon ? <Icon kind="items" id={weapon.id} alt="" size={96} r="legendary" /> : <Icon kind="ages" id={a.id} alt="" size={96} />}
        <div>
          <h3>{weapon ? weapon.name : a.name}</h3>
          <p>{weapon ? `First weapon of the ${a.name} age, at level 1` : `${a.name} age, level 1 item stats`}</p>
          {weapon ? <Vals {...itemStats(weapon, 1)} /> : <Vals damage={a.damage} health={a.health} />}
        </div>
      </div>
    </section>
  );
}
