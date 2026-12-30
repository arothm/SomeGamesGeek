/* Forge Master: My Build (the game's equipment screen), with Try a new piece as one of its tabs (an Arena result with a fight
   replay). PvP (pvp.tsx) borrows its screens and replay from here.
   Both run on the site's real build engine, store and simulator. */
import { useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Choice, PagedFlow, PagedGrid } from '../../components/paged';
import {
  ages, fairies, fairyById, fairyEnds, fairyStep, gearSubs, itemById, items, itemStats, MAX_FAIRY_LEVEL, MAX_MOUNT_LEVEL, MAX_PET_LEVEL, MAX_SKILL_LEVEL, mountById, mounts, mountStats, pct, petById,
  pets, petStats, petSubs, rarities, rarityIndex, RARITY_NAMES, rules, skillAt, skillById, skills, skinById, skins, SKIN_SLOTS,
  skinSets, skinValue, SLOT_NAMES, slots, substatById, substats, TECH_BONUSES,
  type Rarity, type SkinSlot, type Slot, type TechId,
} from './data';
import {
  avgHit, computeStats, emptyBuild, withCandidate, type Build, type Candidate, type GearPiece, type MountPiece, type PetPiece,
  type SkillPiece, type SkinPiece, type Stats, type SubRoll,
} from './engine/build';
import { fight, simulate, type TraceFrame } from './engine/sim';
import { exampleBuild, newSkin, NumText } from './buildParts';
import { useMyBuild, type SyncStatus } from './buildStore';
import { useAccount } from '../../account/AccountContext';
import Members from '../../account/Members';
import {
  ageColor, AscStars, FmPage, fmt, GameIcon, Heart, Help, Out, Page, Popup, rarityColor, reducedMotion, Seg, Stepper, Sword, Tabs, Tile,
  useMedia, useSparks, Vals, Win, type IconKind,
} from './ui';

const CAND_KEY = 'fm:candidate';
const FIGHTS = 400;
/** Room for two windows side by side (the build and its stats, the new piece and the result). */
export const WIDE = '(min-width: 1100px) and (min-height: 521px)';
type Pillar = keyof Build['asc'];
type Upd = (f: (b: Build) => void) => void;
type PieceKind = 'gear' | 'pet' | 'mount' | 'skill' | 'skin';
type AnyPiece = GearPiece | PetPiece | MountPiece | SkillPiece | SkinPiece;
const LEFT: Slot[] = ['helmet', 'armour', 'gloves', 'necklace'];
const RIGHT: Slot[] = ['ring', 'weapon', 'shoes', 'belt'];
const KIND_ICON: Record<PieceKind, [IconKind, string]> = {
  gear: ['ui', 'hammer'], pet: ['ui', 'egg'], mount: ['mounts', 'brown-horse'], skill: ['ui', 'ticket'], skin: ['skins', 'helmet-22'],
};

/* ---------- picking a piece ---------- */

interface Opt { kind: IconKind; id: string; name: string; color: string }
interface Group { label: string; options: Opt[] }

export function groupsFor(kind: PieceKind, slot: Slot | SkinSlot | null): Group[] {
  const byR = <T extends { id: string; name: string; rarity: Rarity }>(xs: T[], k: IconKind) =>
    rarities.slice().reverse().map((r) => ({ label: RARITY_NAMES[r], options: xs.filter((x) => x.rarity === r).sort((a, b) => a.name.localeCompare(b.name)).map((x) => ({ kind: k, id: x.id, name: x.name, color: rarityColor(r) })) })).filter((g) => g.options.length);
  if (kind === 'gear') {
    return ages.map((a, i) => ({ label: a.name, options: items.filter((x) => x.age === i && (!slot || x.slot === slot)).sort((a, b) => a.name.localeCompare(b.name)).map((x) => ({ kind: 'items' as IconKind, id: x.id, name: x.name, color: ageColor(i) })) })).reverse().filter((g) => g.options.length);
  }
  if (kind === 'pet') return byR(pets, 'pets');
  if (kind === 'mount') return byR(mounts, 'mounts');
  if (kind === 'skill') return byR(skills, 'skills');
  const list = skins.filter((s) => !slot || s.slot === slot);
  const opt = (s: (typeof skins)[number]) => ({ kind: 'skins' as IconKind, id: s.id, name: s.name, color: s.set ? '#ffcd34' : '#c9ced8' });
  return [
    ...skinSets.map((set) => ({ label: set.name, options: list.filter((s) => s.set === set.id).map(opt) })),
    { label: 'No set', options: list.filter((s) => !s.set).sort((a, b) => a.name.localeCompare(b.name)).map(opt) },
  ].filter((g) => g.options.length);
}

let opened = 0;
/** A searchable grid of tiles, like the game's inventory. It opens with the piece that is in the slot first. */
export function PickGrid({ groups, value, onPick }: { groups: Group[]; value: string; onPick: (id: string) => void }) {
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('');
  const [uid] = useState(() => ++opened); // a fresh first page each time
  const [first] = useState(value);
  const s = q.trim().toLowerCase();
  const all = useMemo(() => {
    const list = groups.flatMap((g) => g.options.map((o) => ({ ...o, group: g.label })));
    return [...list.filter((o) => o.id === first), ...list.filter((o) => o.id !== first)];
  }, [groups, first]);
  const shown = all.filter((o) => (!group || o.group === group) && (!s || o.name.toLowerCase().includes(s)));
  return (
    <div className="pick">
      <div className="pick-tools">
        <label className="search">
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="3" /><path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" /></svg>
          <input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        </label>
        <select className="pick-group" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Show">
          <option value="">Show all</option>
          {groups.map((g) => <option key={g.label} value={g.label}>{g.label}</option>)}
        </select>
      </div>
      <PagedGrid label="Pieces" id={`pick:${uid}:${group}:${s}`} items={shown} min={74} row={90} gap={6} className="inv-grid" empty={<p className="empty">No matches.</p>}
        render={(o) => <Tile key={o.id} kind={o.kind} id={o.id} name={o.name} color={o.color} size={50} active={o.id === value} onClick={() => onPick(o.id)} sub={o.group} />} />
    </div>
  );
}

/** Substat lines of one piece: no stat twice, and Melee and Ranged Damage never together. */
function Subs({ subs, count, onChange }: { subs: SubRoll[]; count: number; onChange: (s: SubRoll[]) => void }) {
  if (!count) return null;
  const rows = Array.from({ length: count }, (_, i) => subs[i] ?? { stat: '', value: 0 });
  const set = (i: number, r: SubRoll) => { const next = [...rows]; next[i] = r; onChange(next.filter((x) => x.stat)); };
  return (
    <div className="subs">
      <span className="st-label">Substats</span>
      {rows.map((r, i) => {
        const others = rows.filter((_, j) => j !== i).map((x) => x.stat);
        const sub = substatById.get(r.stat);
        return (
          <div key={i} className="sub-row">
            <select value={r.stat} aria-label={`Substat ${i + 1}`} onChange={(e) => { const s = substatById.get(e.target.value); set(i, { stat: e.target.value, value: s ? Math.min(r.value || s.max, s.max) : 0 }); }}>
              <option value="">No substat</option>
              {substats.filter((s) => !others.includes(s.id) && !(s.id === 'melee-damage' && others.includes('ranged-damage')) && !(s.id === 'ranged-damage' && others.includes('melee-damage')))
                .map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <span className="pct-in">
              <input type="number" step="0.01" disabled={!sub} aria-label={`Substat ${i + 1} in percent`} title={sub ? `${sub.name}: ${sub.min * 100}–${sub.max * 100}%` : ''}
                value={sub ? +(r.value * 100).toFixed(2) : ''} placeholder="0"
                onChange={(e) => sub && set(i, { ...r, value: Math.max(0, Math.min(sub.max, (+e.target.value || 0) / 100)) })} />
              <span>%</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

const pieceId = (kind: PieceKind, p: AnyPiece | null | undefined) =>
  !p ? '' : kind === 'gear' ? (p as GearPiece).item : kind === 'pet' ? (p as PetPiece).pet : kind === 'mount' ? (p as MountPiece).mount : kind === 'skill' ? (p as SkillPiece).skill : (p as SkinPiece).skin;

function makePiece(kind: PieceKind, id: string, prev: AnyPiece | null | undefined): AnyPiece {
  const lv = prev && 'level' in prev ? prev.level : 1;
  const subs = prev && 'subs' in prev ? prev.subs : [];
  if (kind === 'gear') return { item: id, level: lv || 1, subs: subs.slice(0, gearSubs(itemById.get(id)!)) };
  if (kind === 'pet') return { pet: id, level: lv || 1, subs: subs.slice(0, petSubs(petById.get(id)!.rarity)) };
  if (kind === 'mount') return { mount: id, level: lv || 1, subs: subs.slice(0, petSubs(mountById.get(id)!.rarity)) };
  if (kind === 'skill') return { skill: id, level: lv || 1 };
  return newSkin(id);
}

/** Icon, name and colour of a piece, for its tile. */
function pieceTile(kind: PieceKind, id: string): { kind: IconKind; id: string; name: string; color?: string } | null {
  if (kind === 'gear') { const x = itemById.get(id); return x ? { kind: 'items', id, name: x.name, color: ageColor(x.age) } : null; }
  if (kind === 'skin') { const x = skinById.get(id); return x ? { kind: 'skins', id, name: x.name, color: x.set ? '#ffcd34' : undefined } : null; }
  const x = kind === 'pet' ? petById.get(id) : kind === 'mount' ? mountById.get(id) : skillById.get(id);
  return x ? { kind: `${kind}s` as IconKind, id, name: x.name, color: rarityColor(x.rarity) } : null;
}

/** Choose a piece, then its level, substats (or a skin's stat, roll and level). Side by side where there is room (`two`), else one after the other. */
export function PieceEditor({ kind, slot, piece, onChange, two, more }: {
  kind: PieceKind; slot: Slot | SkinSlot | null; piece: AnyPiece | null | undefined; onChange: (p: AnyPiece | null) => void; two: boolean; more?: ReactNode;
}) {
  const groups = useMemo(() => groupsFor(kind, slot), [kind, slot]);
  const [picking, setPicking] = useState(false);
  const id = pieceId(kind, piece), tile = id ? pieceTile(kind, id) : null;
  return (
    <div className={`editor ${two ? 'two' : ''}`}>
      {(two || picking || !piece) && <PickGrid groups={groups} value={id} onPick={(n) => { onChange(makePiece(kind, n, piece)); setPicking(false); }} />}
      {(two || (piece && !picking)) && (
        <div className="setup">
          {piece && tile ? (
            <PagedFlow label={tile.name} id={`setup:${kind}`} col={225} maxCols={two ? 1 : 2}>
              <div className="setup-head keep">
                <Tile {...tile} size={58} label="" />
                <b>{tile.name}</b>
                {!two && <button type="button" className="btn b-blue sm" onClick={() => setPicking(true)}><span>Change</span></button>}
              </div>
              <PieceFields kind={kind} piece={piece} onChange={onChange} />
              {more}
            </PagedFlow>
          ) : <p className="note">Pick a piece, then set its level{kind === 'skill' ? '' : ' and stats'} here.</p>}
        </div>
      )}
    </div>
  );
}

function PieceFields({ kind, piece, onChange }: { kind: PieceKind; piece: AnyPiece; onChange: (p: AnyPiece) => void }) {
  if (kind === 'skin') {
    const p = piece as SkinPiece, s = skinById.get(p.skin);
    if (!s) return null;
    return (
      <div className="fields">
        {s.stats.length > 1 && <Seg label="Skin stat" value={p.stat} onChange={(v) => onChange({ ...p, stat: v })} items={[{ id: 'damage', label: 'Damage %', icon: <Sword size={15} /> }, { id: 'health', label: 'Health %', icon: <Heart size={15} /> }]} />}
        <label className="fld-inline">Roll
          <span className="pct-in"><input type="number" step="0.1" min={s.min * 100} max={s.max * 100} disabled={s.min === s.max} value={+(p.roll * 100).toFixed(2)}
            onChange={(e) => onChange({ ...p, roll: Math.max(s.min, Math.min(s.max, (+e.target.value || 0) / 100)) })} /><span>%</span></span>
          <small className="muted">{s.min === s.max ? 'fixed' : `${s.min * 100}–${s.max * 100}%`}</small>
        </label>
        {s.maxLevel > 0 && <Stepper value={p.level} min={0} max={s.maxLevel} onChange={(v) => onChange({ ...p, level: v })} label="Skin level" />}
        <p className="small">Gives <b className={p.stat === 'damage' ? 'v-d' : 'v-h'}>+{pct(skinValue(p.roll, p.level))} {p.stat === 'damage' ? 'Damage' : 'Health'}</b>.</p>
      </div>
    );
  }
  const max = kind === 'gear' ? rules.itemMaxLevelResearch : kind === 'pet' ? MAX_PET_LEVEL : kind === 'mount' ? MAX_MOUNT_LEVEL : MAX_SKILL_LEVEL;
  const p = piece as GearPiece | PetPiece | MountPiece | SkillPiece;
  const count = kind === 'gear' ? gearSubs(itemById.get((p as GearPiece).item)!) : kind === 'pet' ? petSubs(petById.get((p as PetPiece).pet)!.rarity) : kind === 'mount' ? petSubs(mountById.get((p as MountPiece).mount)!.rarity) : 0;
  return (
    <div className="fields">
      <Stepper value={p.level} max={max} onChange={(v) => onChange({ ...p, level: v })} />
      {'subs' in p && <Subs subs={p.subs} count={count} onChange={(s) => onChange({ ...p, subs: s })} />}
    </div>
  );
}

/* ---------- the equipment screen ---------- */

/** A piece's own Damage and Health with the build's tech tree bonuses, which is what the game shows on it. */
const withTech = (b: Build, v: { damage: number; health: number }, d: TechId, h: TechId = d) => ({ damage: v.damage * (1 + (b.tech?.[d] ?? 0)), health: v.health * (1 + (b.tech?.[h] ?? 0)) });

type EditKey = { t: 'gear'; slot: Slot } | { t: 'skin'; slot: SkinSlot } | { t: 'pet'; i: number } | { t: 'skill'; i: number } | { t: 'mount' };

const SubDots = ({ n, of }: { n: number; of: number }) => (of ? <span className="dots" aria-label={`${n} of ${of} substats`}>{Array.from({ length: of }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span> : null);

function Equipment({ build, stats, onEdit, onExample }: { build: Build; stats: Stats; onEdit: (k: EditKey) => void; onExample: () => void }) {
  const gear = (slot: Slot) => {
    const g = build.gear[slot], it = g && itemById.get(g.item);
    const v = it && withTech(build, itemStats(it, g!.level, build.asc.forge), slot);
    return (
      <Tile key={slot} kind="items" id={it?.id} name={it?.name} empty={!it} emptyIcon={['slots', slot]} color={it ? ageColor(it.age) : undefined}
        level={g?.level} stars={it ? build.asc.forge : 0} label={it ? it.name : SLOT_NAMES[slot]} onClick={() => onEdit({ t: 'gear', slot })}
        sub={v ? <><Vals damage={v.damage} health={v.health} /><SubDots n={g!.subs.length} of={gearSubs(it)} /></> : undefined} />
    );
  };
  return (
    <div className="equip">
      <div className="eq-col">{LEFT.map(gear)}</div>
      <div className="eq-hero">
        <div className="power"><GameIcon kind="ui" id="power" size={40} /><b><Out>{fmt(stats.power)}</Out></b><small>Power</small></div>
        <Vals damage={stats.totalDamage} health={stats.health} big />
        <p className="eq-weapon small">{stats.weapon ? <>{stats.melee ? 'Melee' : 'Ranged'} · a hit every {`${stats.interval.toFixed(1)}\u00a0s`}</> : <span className="muted">No weapon yet</span>}</p>
        {!Object.keys(build.gear).length && <button type="button" className="btn b-yellow sm" onClick={onExample}><span>Load an example</span></button>}
        <div className="eq-skins">
          {SKIN_SLOTS.map((slot) => {
            const p = build.skins?.[slot], s = p && skinById.get(p.skin);
            return <Tile key={slot} kind="skins" id={s?.id} name={s?.name} empty={!s} color={s?.set ? '#ffcd34' : undefined} label={s ? s.name : `${SLOT_NAMES[slot]} skin`}
              level={s && s.maxLevel ? `+${p!.level}` : undefined} onClick={() => onEdit({ t: 'skin', slot })} />;
          })}
        </div>
        {stats.skinBonus.set && <p className="small set-note"><GameIcon kind="ui" id="ascension" size={16} /> Full {stats.skinBonus.set.name}</p>}
      </div>
      <div className="eq-col">{RIGHT.map(gear)}</div>
    </div>
  );
}

function Companions({ build, upd, onEdit }: { build: Build; upd: Upd; onEdit: (k: EditKey) => void }) {
  const m = build.mount, mount = m && mountById.get(m.mount);
  const head = (title: string, k: Pillar, label: string) => <div className="comp-head"><h4>{title}</h4><AscStars value={build.asc[k]} onChange={(v) => upd((b) => { b.asc[k] = v; })} label={label} /></div>;
  const sub = (v: { damage: number; health: number }, n: number, of: number) => <><Vals damage={v.damage} health={v.health} /><SubDots n={n} of={of} /></>;
  return (
    <div className="comp">
      <div className="comp-row">
        {head('Mount', 'mounts', 'Mount ascension')}
        <div className="comp-tiles">
          <Tile kind="mounts" id={mount?.id} name={mount?.name} empty={!mount} color={mount ? rarityColor(mount.rarity) : undefined} level={m?.level} stars={mount ? build.asc.mounts : 0}
            label={mount?.name ?? 'Mount'} onClick={() => onEdit({ t: 'mount' })} sub={mount ? sub(withTech(build, mountStats(mount, m!.level, build.asc.mounts), 'mountDamage', 'mountHealth'), m!.subs.length, petSubs(mount.rarity)) : undefined} />
        </div>
      </div>
      <div className="comp-row">
        {head('Pets', 'pets', 'Pet ascension')}
        <div className="comp-tiles">
          {build.pets.map((p, i) => {
            const pet = p && petById.get(p.pet);
            return <Tile key={i} kind="pets" id={pet?.id} name={pet?.name} empty={!pet} color={pet ? rarityColor(pet.rarity) : undefined} level={p?.level} stars={pet ? build.asc.pets : 0}
              label={pet?.name ?? `Pet ${i + 1}`} onClick={() => onEdit({ t: 'pet', i })} sub={pet ? sub(withTech(build, petStats(pet, p!.level, build.asc.pets), 'petDamage', 'petHealth'), p!.subs.length, petSubs(pet.rarity)) : undefined} />;
          })}
        </div>
      </div>
      <div className="comp-row">
        {head('Skills', 'skills', 'Skill ascension')}
        <div className="comp-tiles">
          {build.skills.map((p, i) => {
            const s = p && skillById.get(p.skill), l = s && skillAt(s, p!.level, build.asc.skills);
            return <Tile key={i} kind="skills" id={s?.id} name={s?.name} empty={!s} color={s ? rarityColor(s.rarity) : undefined} level={p?.level} stars={s ? build.asc.skills : 0}
              label={s?.name ?? `Skill ${i + 1}`} onClick={() => onEdit({ t: 'skill', i })} sub={l ? <Vals {...withTech(build, { damage: l.passiveDamage, health: l.passiveHealth }, 'passiveDamage', 'passiveHealth')} /> : undefined} />;
          })}
        </div>
      </div>
    </div>
  );
}

function Tech({ build, upd }: { build: Build; upd: Upd }) {
  return (
    <PagedFlow label="Tech bonuses" id="tech" col={260}>
      <p className="small muted">The total of each bonus from your own tech trees and your clan's, e.g. 10 for +10%. Leave the rest empty.</p>
      {(['Gear', 'Pets & mount', 'Skills'] as const).map((g) => (
        <section key={g} className="tech-group">
          <h4>{g}</h4>
          {TECH_BONUSES.filter((t) => t.group === g).map((t) => (
            <label key={t.id} className="tech-row keep">
              <GameIcon kind="tech" id={t.id} size={32} />
              <span>{t.name}</span>
              <span className="pct-in">
                <span aria-hidden="true">+</span>
                <input type="number" min={0} step="1" inputMode="decimal" placeholder="0"
                  value={build.tech?.[t.id] ? +((build.tech[t.id] ?? 0) * 100).toFixed(2) : ''}
                  onChange={(e) => upd((b) => { b.tech ??= {}; const v = Math.max(0, +e.target.value || 0) / 100; if (v) b.tech[t.id] = v; else delete b.tech[t.id]; })} />
                <span aria-hidden="true">%</span>
              </span>
            </label>
          ))}
        </section>
      ))}
    </PagedFlow>
  );
}

/** This season's fairy and its level, with what it gives. */
export function FairyPicker({ fairy, onChange }: { fairy: Build['fairy']; onChange: (f: Build['fairy']) => void }) {
  const f = fairy ? fairyById.get(fairy.id) : undefined;
  const name = (id?: string) => substatById.get(id ?? '')?.name ?? '';
  return (
    <section className="tech-group keep">
      <h4>Fairy{fairyEnds && <small className="muted"> until {fairyEnds}</small>}</h4>
      <Seg label="Fairy" value={f?.id ?? ''} onChange={(id) => onChange(id ? { id, level: fairy?.level ?? 1 } : null)} items={[{ id: '', label: 'None' }, ...fairies.map((x) => ({ id: x.id, label: x.name }))]} />
      {f && <Stepper value={fairy!.level} max={MAX_FAIRY_LEVEL} onChange={(level) => onChange({ id: f.id, level })} />}
      {f?.stat && <p className="small muted">+{pct(fairyStep(f, fairy!.level), 2)} {name(f.stat)} for every {pct(f.per ?? 0, 0)} {name(f.by)} equipped.</p>}
    </section>
  );
}

/** What the build screen can't know: other % bonuses, and the totals the game itself shows. */
function Extras({ build, upd }: { build: Build; upd: Upd }) {
  return (
    <PagedFlow label="Other bonuses" id="extras" col={280}>
      <section className="tech-group keep">
        <h4>Match your stats screen</h4>
        <p className="small muted">Type the Damage and Health your stats screen shows: the difference (passives of skills you own but don't equip, other bonuses) is added as "other sources", the same for your build and the one you try.</p>
        <label className="fld">Damage on your stats screen<NumText label="Stats screen Damage" placeholder="e.g. 1.25b" value={build.screen.damage} onChange={(v) => upd((b) => { b.screen.damage = v; })} /></label>
        <label className="fld">Health on your stats screen<NumText label="Stats screen Health" placeholder="e.g. 9.8b" value={build.screen.health} onChange={(v) => upd((b) => { b.screen.health = v; })} /></label>
      </section>
      <FairyPicker fairy={build.fairy} onChange={(f) => upd((b) => { b.fairy = f; })} />
      <section className="tech-group keep">
        <h4>Other % bonuses</h4>
        {([['damagePct', 'Damage'], ['healthPct', 'Health'], ['attackSpeed', 'Attack Speed'], ['critChance', 'Critical Chance'], ['critDamage', 'Critical Damage']] as const).map(([k, l]) => (
          <label key={k} className="tech-row two"><span>{l}</span><span className="pct-in"><span aria-hidden="true">+</span>
            <input type="number" step="0.1" value={+(build.extra[k] * 100).toFixed(2)} onChange={(e) => upd((b) => { b.extra[k] = (+e.target.value || 0) / 100; })} /><span aria-hidden="true">%</span></span></label>
        ))}
      </section>
    </PagedFlow>
  );
}

function StatRows({ s }: { s: Stats }) {
  const row = (icon: ReactNode, label: string, value: ReactNode, cls = '') => <div className={`ts-row keep ${cls}`}><span className="ts-ic">{icon}</span><span>{label}</span><b>{value}</b></div>;
  return (
    <>
      {row(<GameIcon kind="ui" id="power" size={28} />, 'Power', fmt(s.power), 'big')}
      {row(<Sword size={24} />, 'Damage', <span className="v-d">{fmt(s.totalDamage)}</span>)}
      {row(<Heart size={24} />, 'Health', <span className="v-h">{fmt(s.health)}</span>)}
      {row(<GameIcon kind="ui" id="clock" size={24} />, 'Hits every', <>{s.interval.toFixed(1)} s <small className="muted">+{pct(s.attackSpeed)} speed</small></>)}
      {row(<GameIcon kind="ui" id="up" size={22} />, 'Critical', <>{pct(s.critChance)} <small className="muted">for +{pct(s.critDamage, 0)}</small></>)}
      {s.weaponPct > 0 && row(<Sword size={20} />, `${s.melee ? 'Melee' : 'Ranged'}`, <>+{pct(s.weaponPct)} <small className="muted">included</small></>)}
      {s.doubleChance > 0 && row(<b className="ts-x">×2</b>, 'Double hit', pct(s.doubleChance))}
      {s.blockChance > 0 && row(<b className="ts-x">⛨</b>, 'Block', pct(s.blockChance))}
      {s.lifesteal > 0 && row(<Heart size={20} />, 'Lifesteal', pct(s.lifesteal))}
      {s.fairy && row(<GameIcon kind="ui" id="up" size={22} />, 'Fairy', <>+{pct(s.fairy.value)} <small className="muted">{substatById.get(s.fairy.stat)?.name}</small></>)}
      {s.regen > 0 && row(<Heart size={20} />, 'Health Regen', `${pct(s.regen)} a second`)}
      {(s.skinBonus.damage > 0 || s.skinBonus.health > 0) && row(<GameIcon kind="ui" id="ascension" size={22} />, 'Skins', <>{s.skinBonus.damage > 0 && `+${pct(s.skinBonus.damage)} D`} {s.skinBonus.health > 0 && `+${pct(s.skinBonus.health)} H`}</>)}
      {s.calibrated && row(<span className="ts-x">≈</span>, 'Other sources', <small><Vals damage={s.calibrated.damage} health={s.calibrated.health} /></small>)}
    </>
  );
}

/** The popup that edits one slot of the build. */
function EditPopup({ k, build, upd, onClose }: { k: EditKey; build: Build; upd: Upd; onClose: () => void }) {
  const two = useMedia('(min-width: 700px)');
  let kind: PieceKind, slot: Slot | SkinSlot | null = null, piece: AnyPiece | null | undefined, title: string;
  let set: (p: AnyPiece | null) => void;
  if (k.t === 'gear') { kind = 'gear'; slot = k.slot; piece = build.gear[k.slot]; title = SLOT_NAMES[k.slot]; set = (p) => upd((b) => { if (p) b.gear[k.slot] = p as GearPiece; else delete b.gear[k.slot]; }); }
  else if (k.t === 'skin') { kind = 'skin'; slot = k.slot; piece = build.skins?.[k.slot]; title = `${SLOT_NAMES[k.slot]} skin`; set = (p) => upd((b) => { b.skins ??= {}; if (p) b.skins[k.slot] = p as SkinPiece; else delete b.skins[k.slot]; }); }
  else if (k.t === 'pet') { kind = 'pet'; piece = build.pets[k.i]; title = `Pet ${k.i + 1}`; set = (p) => upd((b) => { b.pets[k.i] = (p as PetPiece) ?? null; }); }
  else if (k.t === 'skill') { kind = 'skill'; piece = build.skills[k.i]; title = `Skill ${k.i + 1}`; set = (p) => upd((b) => { b.skills[k.i] = (p as SkillPiece) ?? null; }); }
  else { kind = 'mount'; piece = build.mount; title = 'Mount'; set = (p) => upd((b) => { b.mount = (p as MountPiece) ?? null; }); }
  return (
    <Popup title={title} onClose={onClose} tone={kind === 'gear' ? 'blue' : kind === 'skin' ? 'yellow' : 'purple'} wide h={620} foot={(
      <>
        {piece && <button type="button" className="btn b-red" onClick={() => { set(null); onClose(); }}><span>Remove</span></button>}
        <button type="button" className="btn b-green" onClick={onClose}><span>Done</span></button>
      </>
    )}>
      <PieceEditor kind={kind} slot={slot} piece={piece} onChange={set} two={two} />
    </Popup>
  );
}

/** Where the build is kept, and whether it is saved. */
export function SyncNote({ sync }: { sync: SyncStatus }) {
  const { user, available, openSignIn } = useAccount();
  if (!available) return <span className="sync">Saved in this browser.</span>;
  if (!user) return <span className="sync">Saved in this browser. <button type="button" className="link" onClick={() => openSignIn('login', 'Sign in to keep your build on every device.')}>Sign in</button> to keep it on every device.</span>;
  const text = sync.state === 'syncing' ? 'Saving…' : sync.state === 'saved' ? `Saved to ${user.username}` : sync.state === 'error' ? `Not saved online: ${sync.error}` : 'Saved in this browser.';
  return <span className={`sync ${sync.state}`} role="status">{text}</span>;
}

type SetBuild = (b: Build | ((b: Build) => Build)) => void;
const loadExample = (build: Build, setBuild: SetBuild) => { if (!Object.keys(build.gear).length || confirm('Replace your build with the example?')) setBuild(exampleBuild()); };

const BUILD_TABS = [
  { v: 'gear', label: 'Equipment', short: 'Gear', icon: <GameIcon kind="ui" id="hammer" size={26} /> },
  { v: 'comp', label: 'Mount, pets & skills', short: 'Pets, skills', icon: <GameIcon kind="ui" id="egg" size={26} /> },
  { v: 'tech', label: 'Tech bonuses', short: 'Tech', icon: <GameIcon kind="tech" id="weapon" size={26} /> },
  { v: 'extra', label: 'Other bonuses', short: 'Other', icon: <GameIcon kind="ui" id="up" size={26} /> },
  { v: 'stats', label: 'Total stats', short: 'Stats', icon: <GameIcon kind="ui" id="power" size={26} /> },
  { v: 'try', label: 'Try a new piece', short: 'Try', icon: <GameIcon kind="ui" id="forge" size={26} /> },
] as const;
type BuildTab = (typeof BUILD_TABS)[number]['v'];

/** The game's character screen: tabs on top, the slots below, and the total stats beside them where there is room. */
/** `nav`: the page keeps the tab itself (My Build, which also has Try a new piece). Without it the screen does, and has no such tab. */
export function BuildScreen({ build, setBuild, stats, sync, title, action, nav }: { build: Build; setBuild: SetBuild; stats: Stats; sync: SyncStatus; title: string; action: ReactNode; nav?: { tab: BuildTab; go: (t: BuildTab) => void } }) {
  const wide = useMedia(WIDE);
  const [own, setOwn] = useState<BuildTab>('gear');
  const want = nav?.tab ?? own, setTab = nav?.go ?? setOwn;
  const [edit, setEdit] = useState<EditKey | null>(null);
  const tab = wide && want === 'stats' ? 'gear' : want;
  const upd: Upd = (f) => setBuild((b) => { const n = structuredClone(b); f(n); return n; });
  const example = () => loadExample(build, setBuild);
  const manage = (
    <>
      <button type="button" className="btn b-white" onClick={example}><span>Load an example</span></button>
      <button type="button" className="btn b-red" onClick={() => { if (confirm('Clear your whole build?')) setBuild(emptyBuild()); }}><span>Clear</span></button>
    </>
  );
  const hint = <div className="pgbar hintbar"><span className="hint">Tap a slot to change it.</span><SyncNote sync={sync} /></div>;
  return (
    <>
      <Page scene="divine" title={title} className="build-screen" head={(
        <>
          <div className="build-bar">
            <span className="pstrip"><GameIcon kind="ui" id="power" size={22} /><b>{fmt(stats.power)}</b><Vals damage={stats.totalDamage} health={stats.health} /></span>
            <SyncNote sync={sync} />
            <span className="bar-actions">{action}<span className="only-wide">{manage}</span>
              <Help title={title} h={480}>
                <p>Everything you have equipped, in one place: gear, skins and mount, skills, pets and tech tree bonuses. {nav && 'Try a new piece tests what you just got against it. '}PvP fights an opponent with it.</p>
                <p>Tap a slot to change it. Values are what your item, pet and mount screens show; substats are in %.</p>
                <section className="keep"><h4>Your build</h4><p><SyncNote sync={sync} /></p><p className="manage">{manage}</p></section>
              </Help>
            </span>
          </div>
          <Tabs label="Build" value={tab} onChange={setTab} items={BUILD_TABS.filter((t) => (!wide || t.v !== 'stats') && (nav || t.v !== 'try'))} />
        </>
      )}>
        <div className="char">
          <Win fill className={`char-main c-${tab}`}>
            {tab === 'gear' && <><AscStars value={build.asc.forge} onChange={(v) => upd((b) => { b.asc.forge = v; })} label="Gear ascension" /><Equipment build={build} stats={stats} onEdit={setEdit} onExample={example} />{hint}</>}
            {tab === 'comp' && <><Companions build={build} upd={upd} onEdit={setEdit} />{hint}</>}
            {tab === 'tech' && <Tech build={build} upd={upd} />}
            {tab === 'extra' && <Extras build={build} upd={upd} />}
            {tab === 'stats' && <PagedFlow label="Total stats" id="stats" col={290}><StatRows s={stats} /></PagedFlow>}
          </Win>
          {wide && <Win fill title="Total stats" tone="yellow" className="char-side"><div className="ts"><StatRows s={stats} /></div></Win>}
        </div>
      </Page>
      {edit && <EditPopup k={edit} build={build} upd={upd} onClose={() => setEdit(null)} />}
    </>
  );
}

/* =====================================================================================
   My Build
   ===================================================================================== */

function MyBuildView() {
  const { loading, entitled } = useAccount();
  const members = (
    <Members feature="My Build" perks={['Your whole build saved to your account, on every device.', 'Try a new piece: see what it changes and whether it wins, then equip it with one click.', 'PvP uses it to tell you who you would beat.']}>
      <MyBuild />
    </Members>
  );
  if (!loading && entitled) return members;
  return <Page scene="divine" title="My Build" className="gate" note="Everything you have equipped, in one place.">{members}</Page>;
}

function MyBuild() {
  const { build, sync, setBuild } = useMyBuild();
  const stats = useMemo(() => computeStats(build), [build]);
  const [params, setParams] = useSearchParams();
  const tab = BUILD_TABS.find((t) => t.v === params.get('tab'))?.v ?? 'gear';
  const nav = { tab, go: (t: BuildTab) => setParams(t === 'gear' ? {} : { tab: t }, { replace: true }) };
  if (tab === 'try') return <TryView build={build} setBuild={setBuild} current={stats} sync={sync} go={nav.go} />;
  return (
    <BuildScreen title="My Build" build={build} setBuild={setBuild} stats={stats} sync={sync} nav={nav}
      action={<Link className="btn b-yellow" to="/forgemaster/pvp"><GameIcon kind="ui" id="arena-7" size={22} /><span>PvP</span></Link>} />
  );
}

/* =====================================================================================
   Try a new piece: a tab of My Build
   ===================================================================================== */

function candidateName(c: Candidate) {
  if (c.kind === 'gear') return itemById.get(c.piece.item)?.name ?? 'the new item';
  if (c.kind === 'pet') return petById.get(c.piece.pet)?.name ?? 'the new pet';
  if (c.kind === 'mount') return mountById.get(c.piece.mount)?.name ?? 'the new mount';
  if (c.kind === 'skin') return skinById.get(c.piece.skin)?.name ?? 'the new skin';
  return skillById.get(c.piece.skill)?.name ?? 'the new skill';
}

function TryView({ build, setBuild, current, sync, go }: { build: Build; setBuild: SetBuild; current: Stats; sync: SyncStatus; go: (t: BuildTab) => void }) {
  const [cand, setCand] = useState<Candidate | null>(() => { try { return JSON.parse(localStorage.getItem(CAND_KEY) ?? 'null'); } catch { return null; } });
  const [kind, setKind] = useState<PieceKind>(cand?.kind ?? 'gear');
  const [undo, setUndo] = useState<{ prev: Build; name: string } | null>(null);
  const [want, setView] = useState<TryTab>('piece');
  const [gearSlot, setGearSlot] = useState<Slot>(cand?.kind === 'gear' ? itemById.get(cand.piece.item)?.slot ?? 'weapon' : 'weapon');
  const [skinSlot, setSkinSlot] = useState<SkinSlot>(cand?.kind === 'skin' ? skinById.get(cand.piece.skin)?.slot ?? 'helmet' : 'helmet');
  const wide = useMedia(WIDE);
  const sparks = useSparks();
  useEffect(() => { try { localStorage.setItem(CAND_KEY, JSON.stringify(cand)); } catch { /* full or private */ } }, [cand]);

  const dBuild = useDeferredValue(build), dCand = useDeferredValue(cand);
  const result = useMemo(() => {
    if (!dCand) return null;
    const before = computeStats(dBuild);
    const after = computeStats(withCandidate(dBuild, dCand), before.calibrated);
    if (!before.weapon && !after.weapon) return { cand: dCand, before, after, sim: null };
    return { cand: dCand, before, after, sim: simulate(before, after, FIGHTS) };
  }, [dBuild, dCand]);
  const hasBuild = Object.keys(build.gear).length > 0;
  const where = 'My Build';
  const change = (c: Candidate | null) => { setCand(c); if (c) setUndo(null); };
  const equip = (e: React.MouseEvent) => {
    if (!cand) return;
    const name = candidateName(cand);
    setUndo({ prev: build, name });
    setBuild(withCandidate(build, cand));
    setCand(null);
    const c = sparks.ref.current?.getBoundingClientRect();
    if (c) sparks.burst(e.clientX - c.left, e.clientY - c.top, ['#5fcf4f', '#ffcd34', '#ffffff', '#2fa8f5'], 60);
  };

  // On a small screen each of these is a tab; on a wide one the new piece and its result are side by side.
  const view = wide && want === 'piece' ? 'result' : want;
  const example = <button type="button" className="btn b-white" onClick={() => setBuild(exampleBuild())}><span>Load an example</span></button>;
  const editBtn = <button type="button" className="btn b-blue" onClick={() => go('gear')}><span>Fill in My Build</span></button>;
  const kinds = (['gear', 'pet', 'mount', 'skill', 'skin'] as const).map((k) => ({ v: k, label: k === 'gear' ? 'Forged item' : k[0].toUpperCase() + k.slice(1) }));
  const pickKind = (k: PieceKind) => { setKind(k); change(null); };
  const pickGear = (s: Slot) => { setGearSlot(s); change(null); };
  const pickSkin = (s: SkinSlot) => { setSkinSlot(s); change(null); };
  const gearSlots = slots.map((s) => ({ v: s, label: SLOT_NAMES[s] })), skinSlots = SKIN_SLOTS.map((s) => ({ v: s, label: SLOT_NAMES[s] }));
  const pickers = (
    <div className="pickers">
      <Choice label="What you got" value={kind} onChange={pickKind} items={kinds}>
        <Seg label="What you got" value={kind} onChange={pickKind} items={kinds.map((k) => ({ id: k.v, label: k.label, icon: <GameIcon kind={KIND_ICON[k.v][0]} id={KIND_ICON[k.v][1]} size={22} /> }))} />
      </Choice>
      {kind === 'gear' && (
        <Choice label="Slot" value={gearSlot} onChange={pickGear} items={gearSlots}>
          <Seg label="Slot" className="slot-seg icons" value={gearSlot} onChange={pickGear} items={gearSlots.map((s) => ({ id: s.v, label: s.label, title: s.label, icon: <GameIcon kind="slots" id={s.v} size={22} /> }))} />
        </Choice>
      )}
      {kind === 'skin' && <Choice label="Skin slot" value={skinSlot} onChange={pickSkin} items={skinSlots}><Seg label="Skin slot" value={skinSlot} onChange={pickSkin} items={skinSlots.map((s) => ({ id: s.v, label: s.label }))} /></Choice>}
    </div>
  );
  const editor = <CandidateEditor key={kind} kind={kind} slot={kind === 'gear' ? gearSlot : kind === 'skin' ? skinSlot : null} cand={cand} build={build} onChange={change} two={wide} />;
  const undone = undo && (
    <div className="undo" role="status">
      <GameIcon kind="ui" id="up" size={26} />
      <span>Equipped <b>{undo.name}</b> in {where}.</span>
      <button type="button" className="btn b-white sm" onClick={() => { setBuild(undo.prev); setUndo(null); }}><span>Undo</span></button>
    </div>
  );
  const stale = dCand !== cand || dBuild !== build;
  const outcome = result && cand ? (
    <div className={`outcome ${stale ? 'stale' : ''}`}>
      {view === 'result' && <Result r={result} build={build} onEquip={equip} where={where} />}
      {view === 'changes' && <Changes r={result} build={build} />}
      {view === 'fight' && <Fight r={result} build={build} />}
    </div>
  ) : (
    <div className="waiting">
      <GameIcon kind="ui" id="arena-7" size={96} />
      {undone}
      {!hasBuild && <><p className="note">Fill in at least your weapon in {where} (or load the example) to run the comparison.</p><span className="bar-actions">{editBtn}{example}</span></>}
      {!cand && !undo && hasBuild && <p className="note">Pick the new piece to see what it changes.</p>}
    </div>
  );
  const help = (
    <Help title="Try a new piece" h={420}>
      <p>Add something you just forged, hatched or summoned. See what it changes, and who wins a simulated 1v1 Arena fight: your build as it is, against your build with the new piece.</p>
      <p>Simulated with the Arena rules: {rules.arenaSeconds} s, then the higher Health % wins; weapon swings in 0.1 s steps with windup and projectile flight; crits, double hits, blocks, lifesteal and regen; skills from 4 s on.</p>
      <p>It leaves out walking (melee starts in reach) and assumes the drone shoots once a second. Treat close results as a coin flip.</p>
    </Help>
  );
  return (
    <>
      <canvas ref={sparks.ref} className="sparks fixed" aria-hidden="true" />
      {wide ? (
        <Page scene="heroic" title="My Build" className="cmp-screen" head={(
          <>
            <div className="strip">
              <BuildStrip build={build} stats={current} />
              <SyncNote sync={sync} />
              <span className="bar-actions">{help}</span>
            </div>
            <Tabs label="Build" value="try" onChange={go} items={BUILD_TABS.filter((t) => t.v !== 'stats')} />
          </>
        )}>
          <div className="lab">
            <Win fill title="New piece" tone="yellow" icon={<GameIcon kind="ui" id="forge" size={30} />}>{pickers}{editor}</Win>
            <Win fill title="Arena" tone="red" icon={<GameIcon kind="ui" id="arena-7" size={30} />} className="arena"
              aside={<Seg label="Result" value={view} onChange={setView} items={[{ id: 'result', label: 'Result' }, { id: 'changes', label: 'Changes' }, { id: 'fight', label: 'Fight' }]} />}>
              {outcome}
            </Win>
          </div>
        </Page>
      ) : (
        <Page scene="heroic" title="Try a new piece" className="cmp-screen" head={(
          <>
            <div className="tabrow"><Tabs label="Try a new piece" value={view} onChange={(v) => (v === 'back' ? go('gear') : setView(v))} items={TRY_TABS} />{help}</div>
            {view === 'piece' && (
              <>
                {pickers}
                {undone || (cand && result
                  ? <Banner r={result} onClick={() => setView('result')} />
                  : !hasBuild ? <button type="button" className="banner" onClick={() => go('gear')}><span>Your build is empty. Fill it in first.</span><i aria-hidden="true">›</i></button>
                    : null)}
              </>
            )}
          </>
        )}>
          <Win fill className={view === 'piece' ? '' : 'arena'}>{view === 'piece' ? editor : outcome}</Win>
        </Page>
      )}
    </>
  );
}

const TRY_TABS = [
  { v: 'back', label: 'Back to My Build', short: 'My Build', icon: <GameIcon kind="ui" id="hammer" size={26} /> },
  { v: 'piece', label: 'New piece', short: 'Piece', icon: <GameIcon kind="ui" id="forge" size={26} /> },
  { v: 'result', label: 'Result', icon: <GameIcon kind="ui" id="arena-7" size={26} /> },
  { v: 'changes', label: 'What changes', short: 'Changes', icon: <GameIcon kind="ui" id="up" size={26} /> },
  { v: 'fight', label: 'Watch a fight', short: 'Fight', icon: <GameIcon kind="ui" id="arena-5" size={26} /> },
] as const;
type TryTab = Exclude<(typeof TRY_TABS)[number]['v'], 'back'>;

type Piece = [IconKind, string, string, string, number?];
/** Every equipped piece, for the build strip. */
function piecesOf(build: Build): Piece[] {
  const m = build.mount, mount = m && mountById.get(m.mount);
  return [
    ...slots.flatMap((s) => { const g = build.gear[s], it = g && itemById.get(g.item); return it ? [['items', it.id, it.name, ageColor(it.age), g.level] as Piece] : []; }),
    ...(mount ? [['mounts', mount.id, mount.name, rarityColor(mount.rarity), m.level] as Piece] : []),
    ...build.pets.flatMap((x) => { const p = x && petById.get(x.pet); return p ? [['pets', p.id, p.name, rarityColor(p.rarity), x.level] as Piece] : []; }),
    ...build.skills.flatMap((x) => { const s = x && skillById.get(x.skill); return s ? [['skills', s.id, s.name, rarityColor(s.rarity), x.level] as Piece] : []; }),
  ];
}

function BuildStrip({ build, stats }: { build: Build; stats: Stats }) {
  const pieces = piecesOf(build);
  return (
    <span className="bstrip">
      <span className="bstrip-stats"><GameIcon kind="ui" id="power" size={22} /><b>{fmt(stats.power)}</b><Vals damage={stats.totalDamage} health={stats.health} /></span>
      <span className="bstrip-icons">
        {pieces.length ? pieces.map(([k, id, name, c], i) => <span key={`${k}-${id}-${i}`} className="mini-tile" style={{ '--tc': c } as CSSProperties} title={name}><GameIcon kind={k} id={id} size={24} /></span>)
          : <span className="muted small">Your build is empty so far.</span>}
      </span>
    </span>
  );
}

/** The build as its own tab, on small screens. */
export function YourBuild({ build, stats, children }: { build: Build; stats: Stats; children: ReactNode }) {
  const pieces = piecesOf(build);
  return (
    <div className="ybuild">
      <div className="ybuild-top"><div className="power"><GameIcon kind="ui" id="power" size={36} /><b><Out>{fmt(stats.power)}</Out></b><small>Power</small></div><Vals damage={stats.totalDamage} health={stats.health} big /></div>
      {pieces.length ? <div className="ybuild-tiles">{pieces.map(([k, id, name, c, lv], i) => <Tile key={`${k}-${id}-${i}`} kind={k} id={id} name={name} color={c} level={lv} label="" />)}</div>
        : <p className="note">Your build is empty so far.</p>}
      <div className="ybuild-foot">{children}</div>
    </div>
  );
}

/** The new piece: what it is, its level and substats, and which slot it replaces. */
function CandidateEditor({ kind, slot: where, cand, build, onChange, two }: {
  kind: PieceKind; slot: Slot | SkinSlot | null; cand: Candidate | null; build: Build; onChange: (c: Candidate | null) => void; two: boolean;
}) {
  const c = cand?.kind === kind ? cand : null;
  const pickSlot = (list: (PetPiece | SkillPiece | null)[], score: (x: PetPiece | SkillPiece) => number) => {
    const empty = list.findIndex((x) => !x);
    if (empty >= 0) return empty;
    let best = 0;
    list.forEach((x, i) => { if (x && score(x) < score(list[best]!)) best = i; });
    return best;
  };
  const petScore = (x: PetPiece | SkillPiece) => { const p = petById.get((x as PetPiece).pet); if (!p) return -1; const s = petStats(p, (x as PetPiece).level, build.asc.pets); return rules.powerDamage * s.damage + rules.powerHealth * s.health; };
  const skillScore = (x: PetPiece | SkillPiece) => { const s = skillById.get((x as SkillPiece).skill); return s ? rarityIndex(s.rarity) * 1000 + (x as SkillPiece).level : -1; };

  // Where the result isn't beside the editor, what the piece replaces is shown under it.
  const swap = !two && c && <Swap cand={c} build={build} />;
  if (kind === 'gear') return <PieceEditor key={where} kind="gear" slot={where} two={two} more={swap} piece={c?.piece} onChange={(p) => onChange(p ? { kind: 'gear', piece: p as GearPiece } : null)} />;
  if (kind === 'skin') return <PieceEditor key={where} kind="skin" slot={where} two={two} more={swap} piece={c?.piece} onChange={(p) => onChange(p ? { kind: 'skin', piece: p as SkinPiece } : null)} />;
  if (kind === 'mount') return <PieceEditor kind="mount" slot={null} two={two} more={swap} piece={c?.piece} onChange={(p) => onChange(p ? { kind: 'mount', piece: p as MountPiece } : null)} />;
  const isPet = kind === 'pet';
  const list = isPet ? build.pets : build.skills;
  const slot = c && (c.kind === 'pet' || c.kind === 'skill') ? c.slot : 0;
  const set = (p: AnyPiece | null, s = slot) => onChange(!p ? null : isPet ? { kind: 'pet', slot: s, piece: p as PetPiece } : { kind: 'skill', slot: s, piece: p as SkillPiece });
  return (
    <PieceEditor kind={kind} slot={null} two={two} piece={c?.piece} onChange={(p) => set(p, c ? slot : pickSlot(list, isPet ? petScore : skillScore))} more={c && (
      <>
        <div className="replaces keep">
          <span className="st-label">Replaces</span>
          {list.map((x, i) => {
            const thing = x && (isPet ? petById.get((x as PetPiece).pet) : skillById.get((x as SkillPiece).skill));
            return <Tile key={i} kind={isPet ? 'pets' : 'skills'} id={thing?.id} name={thing?.name} empty={!thing} color={thing ? rarityColor(thing.rarity) : undefined} size={48}
              level={x?.level} active={i === slot} label={thing?.name ?? 'Empty'} onClick={() => set(c.piece, i)} />;
          })}
        </div>
        {c.kind === 'skill' && (
          <label className="check keep"><input type="checkbox" checked={!!c.piece.owned} onChange={(e) => set({ ...c.piece, owned: e.target.checked })} />I already own it (its passive is already in my stats)</label>
        )}
        {swap}
      </>
    )} />
  );
}

/** What sits in the slot now, and what the new piece is. */
function Swap({ cand, build }: { cand: Candidate; build: Build }) {
  type View = { kind?: IconKind; id?: string; name: string; color?: string; level?: number | string; line: ReactNode } | null;
  let slot = '', now: View = null, next: View = null;
  if (cand.kind === 'gear') {
    const it = itemById.get(cand.piece.item);
    const v = (g?: GearPiece): View => { const x = g && itemById.get(g.item); if (!x || !g) return null; const s = withTech(build, itemStats(x, g.level, build.asc.forge), x.slot); return { kind: 'items', id: x.id, name: x.name, color: ageColor(x.age), level: g.level, line: <Vals damage={s.damage} health={s.health} /> }; };
    slot = it ? SLOT_NAMES[it.slot] : 'Item'; now = it ? v(build.gear[it.slot]) : null; next = v(cand.piece);
  } else if (cand.kind === 'pet') {
    const v = (x: PetPiece | null): View => { const p = x && petById.get(x.pet); if (!p || !x) return null; const s = withTech(build, petStats(p, x.level, build.asc.pets), 'petDamage', 'petHealth'); return { kind: 'pets', id: p.id, name: p.name, color: rarityColor(p.rarity), level: x.level, line: <Vals damage={s.damage} health={s.health} /> }; };
    slot = `Pet ${cand.slot + 1}`; now = v(build.pets[cand.slot]); next = v(cand.piece);
  } else if (cand.kind === 'mount') {
    const v = (x: MountPiece | null): View => { const m = x && mountById.get(x.mount); if (!m || !x) return null; const s = withTech(build, mountStats(m, x.level, build.asc.mounts), 'mountDamage', 'mountHealth'); return { kind: 'mounts', id: m.id, name: m.name, color: rarityColor(m.rarity), level: x.level, line: <Vals damage={s.damage} health={s.health} /> }; };
    slot = 'Mount'; now = v(build.mount); next = v(cand.piece);
  } else if (cand.kind === 'skin') {
    const s = skinById.get(cand.piece.skin);
    const v = (x?: SkinPiece): View => { const k = x && skinById.get(x.skin); if (!k || !x) return null; return { kind: 'skins', id: k.id, name: k.name, color: k.set ? '#ffcd34' : undefined, level: k.maxLevel ? `+${x.level}` : undefined, line: <b className={x.stat === 'damage' ? 'v-d' : 'v-h'}>+{pct(skinValue(x.roll, x.level))} {x.stat === 'damage' ? 'Damage' : 'Health'}</b> }; };
    slot = s ? `${SLOT_NAMES[s.slot]} skin` : 'Skin'; now = s ? v(build.skins?.[s.slot]) : null; next = v(cand.piece);
  } else {
    const v = (x: SkillPiece | null): View => { const s = x && skillById.get(x.skill); if (!s || !x) return null; const l = skillAt(s, x.level, build.asc.skills); return { kind: 'skills', id: s.id, name: s.name, color: rarityColor(s.rarity), level: x.level, line: <span className="small">Passive <Vals {...withTech(build, { damage: l.passiveDamage, health: l.passiveHealth }, 'passiveDamage', 'passiveHealth')} /></span> }; };
    slot = `Skill ${cand.slot + 1}`; now = v(build.skills[cand.slot]); next = v(cand.piece);
  }
  if (!next) return null;
  const card = (v: View, label: string) => (
    <div className={`swap-card ${label === 'New' ? 'new' : ''}`}>
      <span className="swap-label">{label}</span>
      {v ? <><Tile kind={v.kind} id={v.id} name={v.name} color={v.color} level={v.level} size={56} label="" /><b>{v.name}</b>{v.line}</> : <span className="muted">Empty</span>}
    </div>
  );
  return (
    <div className="swap keep">
      <h4>{slot}</h4>
      <div className="swap-grid">{card(now, 'Now')}<span className="swap-arrow" aria-hidden="true">➜</span>{card(next, 'New')}</div>
    </div>
  );
}

/** A fighter's face for the Arena: the helmet skin if one is worn, else the weapon. */
export function Avatar({ build, side }: { build: Build; side: 'a' | 'b' }) {
  const skin = build.skins?.helmet && skinById.get(build.skins.helmet.skin);
  const w = build.gear.weapon && itemById.get(build.gear.weapon.item);
  return (
    <span className={`avatar av-${side}`}>
      {skin ? <GameIcon kind="skins" id={skin.id} size={64} /> : w ? <GameIcon kind="items" id={w.id} size={60} /> : <GameIcon kind="ui" id="power" size={50} />}
    </span>
  );
}

interface Outcome { cand: Candidate; before: Stats; after: Stats; sim: ReturnType<typeof simulate> | null }

/** Who wins, in a word: up is the new piece, down is what you have. */
function judge({ sim }: Outcome) {
  const score = sim ? (sim.wins[1] + sim.draws / 2) / sim.fights : 0.5;
  const verdict = !sim ? null : score >= 0.55 ? 'up' : score <= 0.45 ? 'down' : 'even';
  const share = (n: number) => { const v = (n / (sim?.fights || 1)) * 100; return n > 0 && v < 1 ? '<1%' : `${v.toFixed(0)}%`; };
  return { verdict, share } as const;
}
const verdictText = (v: 'up' | 'down' | 'even', name: string) => (v === 'up' ? `Equip ${name}!` : v === 'down' ? 'Keep what you have' : 'About the same');

/** Small screens: the result in one line above the picker, always in sight. */
function Banner({ r, onClick }: { r: Outcome; onClick: () => void }) {
  const { verdict, share } = judge(r);
  if (!r.sim || !verdict) return <button type="button" className="banner" onClick={onClick}><span>Add a weapon to your build to run the fights.</span><i aria-hidden="true">›</i></button>;
  return (
    <button type="button" className={`banner v-${verdict}`} onClick={onClick}>
      <GameIcon kind="ui" id={verdict === 'down' ? 'down' : verdict === 'up' ? 'up' : 'power'} size={22} />
      <span><b>{verdictText(verdict, candidateName(r.cand))}</b> Wins {share(r.sim.wins[1])} of the fights.</span><i aria-hidden="true">›</i>
    </button>
  );
}

const BIG = ['Damage', 'Health', 'Power', 'Average weapon hit'];
function changeRows(a: Stats, b: Stats) {
  const rows: [string, number, number, (v: number) => string, boolean?][] = [
    ['Damage', a.totalDamage, b.totalDamage, (v) => fmt(v)],
    ['Health', a.health, b.health, (v) => fmt(v)],
    ['Power', a.power, b.power, (v) => fmt(v)],
    ['Average weapon hit', avgHit(a), avgHit(b), (v) => fmt(v)],
    ['Time between hits', a.interval, b.interval, (v) => `${v.toFixed(1)} s`, true],
    ['Critical Chance', a.critChance, b.critChance, (v) => pct(v)],
    ['Critical Damage', a.critDamage, b.critDamage, (v) => `+${pct(v, 0)}`],
    ['Double Chance', a.doubleChance, b.doubleChance, (v) => pct(v)],
    ['Block Chance', a.blockChance, b.blockChance, (v) => pct(v)],
    ['Lifesteal', a.lifesteal, b.lifesteal, (v) => pct(v)],
    ['Health Regen', a.regen, b.regen, (v) => pct(v)],
    [`${b.melee ? 'Melee' : 'Ranged'} Damage`, a.weaponPct, b.weaponPct, (v) => `+${pct(v)}`],
    ['Skill Damage', a.skillDamagePct, b.skillDamagePct, (v) => `+${pct(v)}`],
    ['Skill Cooldown', a.skillCooldown, b.skillCooldown, (v) => `−${pct(v)}`],
  ];
  return rows.filter(([, x, y]) => Math.abs(x - y) > 1e-9 * Math.max(1, Math.abs(x)));
}

function ChangeList({ rows }: { rows: ReturnType<typeof changeRows> }) {
  return (
    <ul className="changes">
      {rows.map(([label, x, y, f, lower]) => {
        const better = lower ? y < x : y > x;
        const rel = x ? (y - x) / Math.abs(x) : 0;
        return (
          <li key={label} className={better ? 'up' : 'down'}>
            <GameIcon kind="ui" id={better ? 'up' : 'down'} size={20} />
            <span>{label}</span>
            <span className="ch-v">{f(x)} <i>→</i> <b>{f(y)}</b></span>
            {BIG.includes(label) && <span className="ch-p">{rel > 0 ? '+' : '−'}{Math.abs(rel * 100).toFixed(1)}%</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** The verdict: the two builds, how often each wins, what to do, and the biggest changes. */
function Result({ r, build, onEquip, where }: { r: Outcome; build: Build; onEquip: (e: React.MouseEvent) => void; where: string }) {
  const { before: a, after: b, sim, cand } = r;
  const name = candidateName(cand);
  const withBuild = useMemo(() => withCandidate(build, cand), [build, cand]);
  const { verdict, share: w } = judge(r);
  const rows = changeRows(a, b);
  return (
    <div className="res-box">
      <div className="res">
        {sim && verdict ? (
          <>
            <div className="res-fight">
              <div className="vs">
                <div className="side"><Avatar build={build} side="a" /><b>Now</b><span><GameIcon kind="ui" id="power" size={18} />{fmt(a.power)}</span></div>
                <span className="vs-badge"><Out>VS</Out></span>
                <div className="side"><Avatar build={withBuild} side="b" /><b>With {name}</b><span><GameIcon kind="ui" id="power" size={18} />{fmt(b.power)}</span></div>
              </div>
              <div className="winbar" aria-label={`Now wins ${w(sim.wins[0])}, draws ${w(sim.draws)}, with ${name} wins ${w(sim.wins[1])}`}>
                {sim.wins[0] > 0 && <i className="wa" style={{ flexGrow: sim.wins[0] }}><span>{w(sim.wins[0])}</span></i>}
                {sim.draws > 0 && <i className="wd" style={{ flexGrow: sim.draws }}><span>{w(sim.draws)}</span></i>}
                {sim.wins[1] > 0 && <i className="wb" style={{ flexGrow: sim.wins[1] }}><span>{w(sim.wins[1])}</span></i>}
              </div>
            </div>
            <div className={`verdict v-${verdict}`} key={`${verdict}-${name}`}>
              <b><Out>{verdictText(verdict, name)}</Out></b>
              <p>With {name} you win <b>{w(sim.wins[1])}</b> of {sim.fights} simulated fights against your current build{sim.draws ? ` (${w(sim.draws)} draws)` : ''}.</p>
            </div>
          </>
        ) : <p className="note">Add a weapon to your build to run the fights.</p>}
        <div className="res-changes">{rows.length ? <ChangeList rows={rows.slice(0, 4)} /> : <p className="note">None of your stats change.</p>}</div>
        <button type="button" className={`btn big wide ${verdict === 'down' ? 'b-white' : 'b-green'}`} onClick={onEquip}><span>Equip {name}</span></button>
        <p className="small muted center res-note">Puts it in {where}. You can undo.</p>
      </div>
    </div>
  );
}

function Changes({ r, build }: { r: Outcome; build: Build }) {
  const rows = changeRows(r.before, r.after);
  return (
    <PagedFlow label="What changes" id="changes" col={290} maxCols={2}>
      <Swap cand={r.cand} build={build} />
      <h4>What changes</h4>
      {rows.length ? <ChangeList rows={rows} /> : <p className="note">None of your stats change.</p>}
    </PagedFlow>
  );
}

/** One fight played back, and the averages of all of them. */
function Fight({ r, build }: { r: Outcome; build: Build }) {
  const { sim, cand } = r;
  const withBuild = useMemo(() => withCandidate(build, cand), [build, cand]);
  if (!sim) return <div className="waiting"><p className="note">Add a weapon to your build to run the fights.</p></div>;
  const skills = (d: { weapon: number; skills: number }) => pct(d.skills / Math.max(1, d.weapon + d.skills), 0);
  return (
    <PagedFlow label="Watch a fight" id="fight" col={290} maxCols={2}>
      <Replay a={r.before} b={r.after} faces={[<Avatar build={build} side="a" />, <Avatar build={withBuild} side="b" />]} names={['Now', `With ${candidateName(cand)}`]} wins={['Current build wins', `${candidateName(cand)} wins`]} />
      <section className="keep">
        <h4>About the {sim.fights} fights</h4>
        <dl className="kv">
          <dt>Average length</dt><dd>{sim.avgTime.toFixed(1)} s{sim.koShare < 0.995 && <span className="muted"> · {pct(1 - sim.koShare, 0)} went to the {rules.arenaSeconds} s timer</span>}</dd>
          <dt>Arena Health</dt><dd>×{sim.hpMultiplier} for both</dd>
          <dt>Damage a second</dt><dd>{fmt(sim.dps[0].weapon + sim.dps[0].skills)} → {fmt(sim.dps[1].weapon + sim.dps[1].skills)}</dd>
          <dt>From skills</dt><dd>{skills(sim.dps[0])} → {skills(sim.dps[1])}</dd>
        </dl>
      </section>
    </PagedFlow>
  );
}

/** One simulated fight, played back sped up: Health bars, hits and crits. It starts when its tab opens. */
export function Replay({ a, b, faces, names, wins }: { a: Stats; b: Stats; faces: [ReactNode, ReactNode]; names: [string, string]; wins: [string, string] }) {
  const [run, setRun] = useState(1);
  const [t, setT] = useState(0);
  const [floats, setFloats] = useState<{ id: number; to: 0 | 1; text: string; kind: string; x: number }[]>([]);
  const trace = useMemo(() => {
    const tr: TraceFrame[] = [];
    const res = fight(a, b, 7000 + run * 104729, rules.arenaSeconds, tr);
    return { tr, res };
  }, [run, a, b]);
  const speed = Math.max(3, trace.res.time / 7);
  const raf = useRef(0);
  useEffect(() => {
    if (reducedMotion()) { setT(trace.res.time); return; }
    setT(0); setFloats([]);
    let last = 0, i = 0, fid = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const sim = Math.min(trace.res.time, ((now - t0) / 1000) * speed);
      const add: typeof floats = [];
      while (i < trace.tr.length && trace.tr[i].t <= sim) {
        for (const h of trace.tr[i].hits.slice(0, 3)) {
          add.push({ id: ++fid, to: h.to, kind: h.kind, x: Math.random() * 60 - 30, text: h.kind === 'block' ? 'Block' : fmt(h.amount) });
        }
        i++;
      }
      if (add.length) setFloats((f) => [...f.slice(-14), ...add]);
      if (sim - last > 0.05 || sim >= trace.res.time) { setT(sim); last = sim; }
      if (sim < trace.res.time) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [trace, speed]);
  let hp: [number, number] = [1, 1];
  for (const f of trace.tr) { if (f.t > t) break; hp = f.hp; }
  const done = t >= trace.res.time;
  const winner = trace.res.winner;
  return (
    <div className="replay keep">
      <div className="rp-top"><span>{names[0]}</span><b className="rp-time">{t.toFixed(1)} s</b><span>{names[1]}</span></div>
      <div className="rp-bars">
        <span className="hp a"><i style={{ width: `${hp[0] * 100}%` }} /></span>
        <span className="hp b"><i style={{ width: `${hp[1] * 100}%` }} /></span>
      </div>
      <div className="rp-stage">
        {([0, 1] as const).map((s) => (
          <div key={s} className={`rp-fighter f${s} ${done && winner !== null && winner !== s ? 'down' : ''}`}>
            {faces[s]}
            {floats.filter((f) => f.to === s).map((f) => <span key={f.id} className={`float k-${f.kind}`} style={{ '--x': `${f.x}px` } as CSSProperties} onAnimationEnd={() => setFloats((xs) => xs.filter((x) => x.id !== f.id))}>{f.text}</span>)}
          </div>
        ))}
        {done && <div className="rp-result"><Out>{winner === null ? 'Draw' : wins[winner]}</Out><small>{trace.res.ko ? `KO at ${trace.res.time.toFixed(1)} s` : 'On Health % at the timer'}</small></div>}
      </div>
      <div className="rp-foot">
        <span className="small muted">One of the simulated fights, ×{speed.toFixed(0)} speed.</span>
        <button type="button" className="btn b-white sm" onClick={() => setRun((r) => r + 1)}><span>Another fight</span></button>
      </div>
    </div>
  );
}

export function MyBuildPage() { return <FmPage title="My Build"><MyBuildView /></FmPage>; }
