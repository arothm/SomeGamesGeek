// The sections of the build editor: My Build shows each in its own panel, Build Compare stacks them in one.
import type { ReactNode } from 'react';
import {
  ASCENSION_NAMES, gearSubs, itemById, itemStats, MAX_MOUNT_LEVEL, MAX_PET_LEVEL, MAX_SKILL_LEVEL, mountById, mounts, mountStats, pct,
  petById, pets, petStats, petSubs, rules, skillById, skills, SKIN_SLOTS, skinSets, SLOT_NAMES, slots, TECH_BONUSES,
} from '../data';
import type { Build, Stats } from '../engine/build';
import { RarityTag } from './Bits';
import {
  ItemSelect, LevelInput, newSkin, NumText, partLine, PieceSelect, skillLine, SkinFields, skinLine, SkinSelect, StatsSummary, SubsEditor,
} from './BuildParts';

export interface SectionProps { build: Build; upd: (f: (b: Build) => void) => void; stats: Stats }
type Pillar = keyof Build['asc'];

function Head({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="fm-section-head">
      <h3>{title}</h3>
      {note && <span className="fm-note">{note}</span>}
      {children}
    </div>
  );
}

/** Ascension of one pillar, in its section's heading. */
function Asc({ build, upd, k }: { build: Build; upd: SectionProps['upd']; k: Pillar }) {
  return (
    <label className="fm-asc">Ascension
      <select value={build.asc[k]} onChange={(e) => upd((b) => { b.asc[k] = +e.target.value; })}>
        {ASCENSION_NAMES.map((n, i) => <option key={i} value={i}>{n}</option>)}
      </select>
    </label>
  );
}

export function GearSection({ build, upd }: SectionProps) {
  return (
    <>
      <Head title="Gear" note="Item · level"><Asc build={build} upd={upd} k="forge" /></Head>
      {slots.map((slot) => {
        const g = build.gear[slot];
        const it = g && itemById.get(g.item);
        return (
          <div key={slot} className="fm-row">
            <span className="fm-row-label">{SLOT_NAMES[slot]}</span>
            <ItemSelect slot={slot} value={g?.item ?? ''} onChange={(id) => upd((b) => {
              if (!id) delete b.gear[slot];
              else b.gear[slot] = { item: id, level: g?.level ?? 1, subs: (g?.subs ?? []).slice(0, gearSubs(itemById.get(id)!)) };
            })} />
            {g ? <LevelInput value={g.level} max={rules.itemMaxLevelResearch} label={`${SLOT_NAMES[slot]} level`} onChange={(v) => upd((b) => { b.gear[slot]!.level = v; })} /> : <span />}
            {it && <SubsEditor subs={g!.subs} count={gearSubs(it)} label={SLOT_NAMES[slot]} onChange={(s) => upd((b) => { b.gear[slot]!.subs = s; })} />}
            {it && <span className="fm-row-stat">{partLine(...Object.values(itemStats(it, g!.level, build.asc.forge)) as [number, number])}</span>}
          </div>
        );
      })}
    </>
  );
}

export function MountRows({ build, upd }: SectionProps) {
  const m = build.mount;
  const mount = m && mountById.get(m.mount);
  return (
    <div className="fm-row">
      <span className="fm-row-label">Mount</span>
      <PieceSelect list={mounts} kind="mounts" value={m?.mount ?? ''} label="Mount" empty="None" onChange={(id) => upd((b) => {
        b.mount = id ? { mount: id, level: m?.level ?? 1, subs: (m?.subs ?? []).slice(0, petSubs(mountById.get(id)!.rarity)) } : null;
      })} />
      {m ? <LevelInput value={m.level} max={MAX_MOUNT_LEVEL} label="Mount level" onChange={(v) => upd((b) => { b.mount!.level = v; })} /> : <span />}
      {mount && <SubsEditor subs={m!.subs} count={petSubs(mount.rarity)} label="Mount" onChange={(s) => upd((b) => { b.mount!.subs = s; })} />}
      {mount && <span className="fm-row-stat"><RarityTag r={mount.rarity} /> {partLine(...Object.values(mountStats(mount, m!.level, build.asc.mounts)) as [number, number])}</span>}
    </div>
  );
}

export function SkinRows({ build, upd, stats }: SectionProps) {
  return (
    <>
      {SKIN_SLOTS.map((slot) => {
        const p = build.skins?.[slot];
        return (
          <div key={slot} className="fm-row">
            <span className="fm-row-label">{SLOT_NAMES[slot]} skin</span>
            <SkinSelect slot={slot} value={p?.skin ?? ''} empty="None" onChange={(id) => upd((b) => {
              b.skins ??= {};
              if (!id) delete b.skins[slot]; else b.skins[slot] = newSkin(id);
            })} />
            <span />
            {p && <div className="fm-row-sub"><SkinFields piece={p} label={`${SLOT_NAMES[slot]} skin`} onChange={(n) => upd((b) => { b.skins![slot] = n; })} /></div>}
            {p && <span className="fm-row-stat">{skinLine(p)}</span>}
          </div>
        );
      })}
      <p className="fm-note">
        {stats.skinBonus.set
          ? <>Full {stats.skinBonus.set.name}: +{pct(stats.skinBonus.set.damage, 0)} Damage and +{pct(stats.skinBonus.set.health, 0)} Health on top.</>
          : <>Wear all 3 pieces of one set for +{pct(skinSets[0]?.damage ?? 0.1, 0)} Damage and +{pct(skinSets[0]?.health ?? 0.1, 0)} Health on top.</>}
      </p>
    </>
  );
}

export function SkinsMountSection(p: SectionProps) {
  return (
    <>
      <Head title="Skins & Mount" note="Skin stat · roll % · level"><Asc build={p.build} upd={p.upd} k="mounts" /></Head>
      <MountRows {...p} />
      <SkinRows {...p} />
    </>
  );
}

export function SkillsSection({ build, upd }: SectionProps) {
  return (
    <>
      <Head title="Skills" note="Up to 3"><Asc build={build} upd={upd} k="skills" /></Head>
      {build.skills.map((p, i) => {
        const sk = p && skillById.get(p.skill);
        return (
          <div key={i} className="fm-row">
            <span className="fm-row-label">Skill {i + 1}</span>
            <PieceSelect list={skills} kind="skills" value={p?.skill ?? ''} label={`Skill ${i + 1}`} empty="Empty" onChange={(id) => upd((b) => { b.skills[i] = id ? { skill: id, level: p?.level ?? 1 } : null; })} />
            {p ? <LevelInput value={p.level} max={MAX_SKILL_LEVEL} label={`Skill ${i + 1} level`} onChange={(v) => upd((b) => { b.skills[i]!.level = v; })} /> : <span />}
            {sk && <span className="fm-row-stat"><RarityTag r={sk.rarity} /> {skillLine(sk.id, p!.level, build.asc.skills)}</span>}
          </div>
        );
      })}
    </>
  );
}

export function PetsSection({ build, upd }: SectionProps) {
  return (
    <>
      <Head title="Pets" note="Up to 3"><Asc build={build} upd={upd} k="pets" /></Head>
      {build.pets.map((p, i) => {
        const pet = p && petById.get(p.pet);
        return (
          <div key={i} className="fm-row">
            <span className="fm-row-label">Pet {i + 1}</span>
            <PieceSelect list={pets} kind="pets" value={p?.pet ?? ''} label={`Pet ${i + 1}`} empty="Empty" onChange={(id) => upd((b) => {
              b.pets[i] = id ? { pet: id, level: p?.level ?? 1, subs: (p?.subs ?? []).slice(0, petSubs(petById.get(id)!.rarity)) } : null;
            })} />
            {p ? <LevelInput value={p.level} max={MAX_PET_LEVEL} label={`Pet ${i + 1} level`} onChange={(v) => upd((b) => { b.pets[i]!.level = v; })} /> : <span />}
            {pet && <SubsEditor subs={p!.subs} count={petSubs(pet.rarity)} label={`Pet ${i + 1}`} onChange={(s) => upd((b) => { b.pets[i]!.subs = s; })} />}
            {pet && <span className="fm-row-stat"><RarityTag r={pet.rarity} /> {partLine(...Object.values(petStats(pet, p!.level, build.asc.pets)) as [number, number])}</span>}
          </div>
        );
      })}
    </>
  );
}

export function TechSection({ build, upd }: SectionProps) {
  return (
    <>
      <Head title="Tech Bonuses" note="Bonus %" />
      <p className="fm-note">Type the total of each bonus from your own tech trees and your clan's, e.g. Weapon Bonus Damage 10 for +10%. Leave the rest empty.</p>
      {(['Gear', 'Pets & mount', 'Skills'] as const).map((g) => (
        <div key={g} className="fm-tech">
          <span className="fm-tech-group">{g}</span>
          {TECH_BONUSES.filter((t) => t.group === g).map((t) => (
            <label key={t.id} className="fm-tech-row">
              <span>{t.name}</span>
              <span className="fm-tech-input">
                <span aria-hidden="true">+</span>
                <input
                  type="number" min={0} step="1" inputMode="decimal" placeholder="0"
                  value={build.tech?.[t.id] ? +((build.tech[t.id] ?? 0) * 100).toFixed(2) : ''}
                  onChange={(e) => upd((b) => { b.tech ??= {}; const v = Math.max(0, +e.target.value || 0) / 100; if (v) b.tech[t.id] = v; else delete b.tech[t.id]; })}
                />
                <span aria-hidden="true">%</span>
              </span>
            </label>
          ))}
        </div>
      ))}
    </>
  );
}

/** Total stats, plus the stats-screen match and the other % bonuses that feed them. */
export function TotalStatsSection({ build, upd, stats }: SectionProps) {
  return (
    <>
      <Head title="Total Stats" />
      <StatsSummary s={stats} />
      <details className="member-more" style={{ marginTop: '.8rem' }}>
        <summary>Match your stats screen (recommended)</summary>
        <p className="fm-note">
          The passives of skills you own but don't equip, and other bonuses, are not in the build. Type the Damage and Health
          your stats screen shows and the difference is added as "other sources", the same for both builds in Compare.
        </p>
        <div className="fm-fields">
          <label className="fm-field">Damage on your stats screen<NumText label="Stats screen Damage" placeholder="e.g. 1.25b" value={build.screen.damage} onChange={(v) => upd((b) => { b.screen.damage = v; })} /></label>
          <label className="fm-field">Health on your stats screen<NumText label="Stats screen Health" placeholder="e.g. 9.8b" value={build.screen.health} onChange={(v) => upd((b) => { b.screen.health = v; })} /></label>
        </div>
      </details>
      <details className="member-more" style={{ marginTop: '.6rem' }}>
        <summary>Other % bonuses</summary>
        <div className="fm-fields" style={{ marginTop: '.5rem' }}>
          {([['damagePct', 'Damage %'], ['healthPct', 'Health %'], ['attackSpeed', 'Attack Speed %'], ['critChance', 'Critical Chance %'], ['critDamage', 'Critical Damage %']] as const).map(([k, l]) => (
            <label key={k} className="fm-field">{l}
              <input type="number" step="0.1" value={+(build.extra[k] * 100).toFixed(2)} onChange={(e) => upd((b) => { b.extra[k] = (+e.target.value || 0) / 100; })} />
            </label>
          ))}
        </div>
      </details>
    </>
  );
}
