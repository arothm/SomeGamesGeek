/* Forge Master: My Build (the game's equipment screen) and Build Compare (an Arena result with a fight replay).
   Both run on the site's real build engine, store and simulator. */
import { useDeferredValue, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ages, gearSubs, itemById, items, itemStats, MAX_MOUNT_LEVEL, MAX_PET_LEVEL, MAX_SKILL_LEVEL, mountById, mounts, mountStats, pct, petById,
  pets, petStats, petSubs, rarities, rarityIndex, RARITY_NAMES, rules, skillAt, skillById, skills, skinById, skins, SKIN_SLOTS,
  skinSets, skinValue, SLOT_NAMES, slots, substatById, substats, TECH_BONUSES,
  type Rarity, type SkinSlot, type Slot,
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
  ageColor, AscStars, FmPage, fmt, GameIcon, Heart, Out, PageHead, Popup, rarityColor, reducedMotion, Seg, Stepper, Sword, Tile,
  useSparks, Vals, Win, type IconKind,
} from './ui';

const CAND_KEY = 'fm:candidate';
const FIGHTS = 400;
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

interface Opt { kind: IconKind; id: string; name: string; color: string; detail?: string }
interface Group { label: string; options: Opt[] }

function groupsFor(kind: PieceKind, slot: Slot | SkinSlot | null): Group[] {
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

/** A searchable grid of tiles, like the game's inventory. */
function PickGrid({ groups, value, onPick, none }: { groups: Group[]; value: string; onPick: (id: string) => void; none?: string }) {
  const [q, setQ] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // open on the piece that is in the slot now
    const b = box.current, on = b?.querySelector<HTMLElement>('.tile.on');
    if (b && on) b.scrollTop = on.offsetTop - b.clientHeight / 2 + on.offsetHeight / 2;
  }, []);
  const s = q.trim().toLowerCase();
  const shown = groups.map((g) => ({ ...g, options: g.options.filter((o) => !s || o.name.toLowerCase().includes(s)) })).filter((g) => g.options.length);
  return (
    <div className="pick">
      <label className="search sm">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="3" /><path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" /></svg>
        <input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
      </label>
      <div className="pick-list" ref={box}>
        {none && !s && <div className="pick-tiles"><Tile empty label={none} size={56} onClick={() => onPick('')} active={!value} /></div>}
        {shown.map((g) => (
          <div key={g.label} className="pick-group">
            <h5>{g.label}</h5>
            <div className="pick-tiles">
              {g.options.map((o) => <Tile key={o.id} kind={o.kind} id={o.id} name={o.name} color={o.color} size={56} active={o.id === value} onClick={() => onPick(o.id)} />)}
            </div>
          </div>
        ))}
        {!shown.length && <p className="muted small">No matches.</p>}
      </div>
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

/** Choose a piece, then its level, substats (or a skin's stat, roll and level). */
function PieceEditor({ kind, slot, piece, onChange, none }: { kind: PieceKind; slot: Slot | SkinSlot | null; piece: AnyPiece | null | undefined; onChange: (p: AnyPiece | null) => void; none?: string }) {
  const groups = useMemo(() => groupsFor(kind, slot), [kind, slot]);
  const id = pieceId(kind, piece);
  return (
    <div className="editor">
      <PickGrid groups={groups} value={id} none={none} onPick={(n) => onChange(n ? makePiece(kind, n, piece) : null)} />
      {piece && <PieceFields kind={kind} piece={piece} onChange={onChange} />}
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

type EditKey = { t: 'gear'; slot: Slot } | { t: 'skin'; slot: SkinSlot } | { t: 'pet'; i: number } | { t: 'skill'; i: number } | { t: 'mount' };

const SubDots = ({ n, of }: { n: number; of: number }) => (of ? <span className="dots" aria-label={`${n} of ${of} substats`}>{Array.from({ length: of }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span> : null);

function Equipment({ build, stats, onEdit }: { build: Build; stats: Stats; onEdit: (k: EditKey) => void }) {
  const gear = (slot: Slot) => {
    const g = build.gear[slot], it = g && itemById.get(g.item);
    return (
      <Tile key={slot} kind="items" id={it?.id} name={it?.name} empty={!it} emptyIcon={['slots', slot]} color={it ? ageColor(it.age) : undefined}
        level={g?.level} stars={it ? build.asc.forge : 0} size={76} label={it ? it.name : SLOT_NAMES[slot]} onClick={() => onEdit({ t: 'gear', slot })}
        sub={it ? <SubDots n={g!.subs.length} of={gearSubs(it)} /> : undefined} />
    );
  };
  return (
    <div className="equip">
      <div className="eq-col">{LEFT.map(gear)}</div>
      <div className="eq-hero">
        <div className="power"><GameIcon kind="ui" id="power" size={46} eager /><b><Out>{fmt(stats.power)}</Out></b><small>Power</small></div>
        <Vals damage={stats.damage} health={stats.health} big />
        <p className="eq-weapon small">{stats.weapon ? <>{stats.melee ? 'Melee' : 'Ranged'} · a hit every {stats.interval.toFixed(1)} s</> : <span className="muted">No weapon yet</span>}</p>
        <div className="eq-skins">
          {SKIN_SLOTS.map((slot) => {
            const p = build.skins?.[slot], s = p && skinById.get(p.skin);
            return <Tile key={slot} kind="skins" id={s?.id} name={s?.name} empty={!s} color={s?.set ? '#ffcd34' : undefined} size={56} label={s ? s.name : `${SLOT_NAMES[slot]} skin`}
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
  const asc = (k: Pillar, label: string) => <AscStars value={build.asc[k]} onChange={(v) => upd((b) => { b.asc[k] = v; })} label={label} />;
  return (
    <div className="comp">
      <div className="comp-row">
        <h4>Mount</h4>
        <div className="comp-tiles">
          <Tile kind="mounts" id={mount?.id} name={mount?.name} empty={!mount} color={mount ? rarityColor(mount.rarity) : undefined} level={m?.level} stars={mount ? build.asc.mounts : 0}
            size={70} label={mount?.name ?? 'Mount'} onClick={() => onEdit({ t: 'mount' })} sub={mount ? <SubDots n={m!.subs.length} of={petSubs(mount.rarity)} /> : undefined} />
        </div>
        {asc('mounts', 'Mount ascension')}
      </div>
      <div className="comp-row">
        <h4>Pets</h4>
        <div className="comp-tiles">
          {build.pets.map((p, i) => {
            const pet = p && petById.get(p.pet);
            return <Tile key={i} kind="pets" id={pet?.id} name={pet?.name} empty={!pet} color={pet ? rarityColor(pet.rarity) : undefined} level={p?.level} stars={pet ? build.asc.pets : 0}
              size={70} label={pet?.name ?? `Pet ${i + 1}`} onClick={() => onEdit({ t: 'pet', i })} sub={pet ? <SubDots n={p!.subs.length} of={petSubs(pet.rarity)} /> : undefined} />;
          })}
        </div>
        {asc('pets', 'Pet ascension')}
      </div>
      <div className="comp-row">
        <h4>Skills</h4>
        <div className="comp-tiles">
          {build.skills.map((p, i) => {
            const s = p && skillById.get(p.skill);
            return <Tile key={i} kind="skills" id={s?.id} name={s?.name} empty={!s} color={s ? rarityColor(s.rarity) : undefined} level={p?.level} stars={s ? build.asc.skills : 0}
              size={70} label={s?.name ?? `Skill ${i + 1}`} onClick={() => onEdit({ t: 'skill', i })} />;
          })}
        </div>
        {asc('skills', 'Skill ascension')}
      </div>
    </div>
  );
}

function Tech({ build, upd }: { build: Build; upd: Upd }) {
  return (
    <>
      <p className="small muted">The total of each bonus from your own tech trees and your clan's, e.g. 10 for +10%. Leave the rest empty.</p>
      <div className="tech">
        {(['Gear', 'Pets & mount', 'Skills'] as const).map((g) => (
          <div key={g} className="tech-group">
            <h5>{g}</h5>
            {TECH_BONUSES.filter((t) => t.group === g).map((t) => (
              <label key={t.id} className="tech-row">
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
          </div>
        ))}
      </div>
    </>
  );
}

function TotalStats({ build, upd, s }: { build: Build; upd: Upd; s: Stats }) {
  const row = (icon: ReactNode, label: string, value: ReactNode, cls = '') => <div className={`ts-row ${cls}`}><span className="ts-ic">{icon}</span><span>{label}</span><b>{value}</b></div>;
  return (
    <div className="ts">
      {row(<GameIcon kind="ui" id="power" size={30} />, 'Power', fmt(s.power), 'big')}
      {row(<Sword size={24} />, 'Damage', <span className="v-d">{fmt(s.damage)}</span>)}
      {row(<Heart size={24} />, 'Health', <span className="v-h">{fmt(s.health)}</span>)}
      {row(<GameIcon kind="ui" id="clock" size={24} />, 'Hits every', <>{s.interval.toFixed(1)} s <small className="muted">+{pct(s.attackSpeed)} speed</small></>)}
      {row(<GameIcon kind="ui" id="up" size={22} />, 'Critical', <>{pct(s.critChance)} <small className="muted">for +{pct(s.critDamage, 0)}</small></>)}
      {s.doubleChance > 0 && row(<b className="ts-x">×2</b>, 'Double hit', pct(s.doubleChance))}
      {s.blockChance > 0 && row(<b className="ts-x">⛨</b>, 'Block', pct(s.blockChance))}
      {s.lifesteal > 0 && row(<Heart size={20} />, 'Lifesteal', pct(s.lifesteal))}
      {s.regen > 0 && row(<Heart size={20} />, 'Health Regen', `${pct(s.regen)} a second`)}
      {(s.skinBonus.damage > 0 || s.skinBonus.health > 0) && row(<GameIcon kind="ui" id="ascension" size={22} />, 'Skins', <>{s.skinBonus.damage > 0 && `+${pct(s.skinBonus.damage)} D`} {s.skinBonus.health > 0 && `+${pct(s.skinBonus.health)} H`}</>)}
      {s.calibrated && row(<span className="ts-x">≈</span>, 'Other sources', <small><Vals damage={s.calibrated.damage} health={s.calibrated.health} /></small>)}
      <details className="more">
        <summary>Match your stats screen</summary>
        <p className="small muted">Type the Damage and Health your stats screen shows: the difference (passives of skills you own but don't equip, other bonuses) is added as "other sources", the same for both builds in Compare.</p>
        <label className="fld">Damage on your stats screen<NumText label="Stats screen Damage" placeholder="e.g. 1.25b" value={build.screen.damage} onChange={(v) => upd((b) => { b.screen.damage = v; })} /></label>
        <label className="fld">Health on your stats screen<NumText label="Stats screen Health" placeholder="e.g. 9.8b" value={build.screen.health} onChange={(v) => upd((b) => { b.screen.health = v; })} /></label>
      </details>
      <details className="more">
        <summary>Other % bonuses</summary>
        <div className="fld-grid">
          {([['damagePct', 'Damage %'], ['healthPct', 'Health %'], ['attackSpeed', 'Attack Speed %'], ['critChance', 'Critical Chance %'], ['critDamage', 'Critical Damage %']] as const).map(([k, l]) => (
            <label key={k} className="fld">{l}<input type="number" step="0.1" value={+(build.extra[k] * 100).toFixed(2)} onChange={(e) => upd((b) => { b.extra[k] = (+e.target.value || 0) / 100; })} /></label>
          ))}
        </div>
      </details>
    </div>
  );
}

/** The popup that edits one slot of the build. */
function EditPopup({ k, build, upd, onClose }: { k: EditKey; build: Build; upd: Upd; onClose: () => void }) {
  let kind: PieceKind, slot: Slot | SkinSlot | null = null, piece: AnyPiece | null | undefined, title: string;
  let set: (p: AnyPiece | null) => void;
  if (k.t === 'gear') { kind = 'gear'; slot = k.slot; piece = build.gear[k.slot]; title = SLOT_NAMES[k.slot]; set = (p) => upd((b) => { if (p) b.gear[k.slot] = p as GearPiece; else delete b.gear[k.slot]; }); }
  else if (k.t === 'skin') { kind = 'skin'; slot = k.slot; piece = build.skins?.[k.slot]; title = `${SLOT_NAMES[k.slot]} skin`; set = (p) => upd((b) => { b.skins ??= {}; if (p) b.skins[k.slot] = p as SkinPiece; else delete b.skins[k.slot]; }); }
  else if (k.t === 'pet') { kind = 'pet'; piece = build.pets[k.i]; title = `Pet ${k.i + 1}`; set = (p) => upd((b) => { b.pets[k.i] = (p as PetPiece) ?? null; }); }
  else if (k.t === 'skill') { kind = 'skill'; piece = build.skills[k.i]; title = `Skill ${k.i + 1}`; set = (p) => upd((b) => { b.skills[k.i] = (p as SkillPiece) ?? null; }); }
  else { kind = 'mount'; piece = build.mount; title = 'Mount'; set = (p) => upd((b) => { b.mount = (p as MountPiece) ?? null; }); }
  return (
    <Popup title={title} onClose={onClose} tone={kind === 'gear' ? 'blue' : kind === 'skin' ? 'yellow' : 'purple'} wide>
      <PieceEditor kind={kind} slot={slot} piece={piece} onChange={set} />
      <div className="pop-actions">
        {piece && <button type="button" className="btn b-red" onClick={() => { set(null); onClose(); }}><span>Remove</span></button>}
        <button type="button" className="btn b-green" onClick={onClose}><span>Done</span></button>
      </div>
    </Popup>
  );
}

/** Where the build is kept, and whether it is saved. */
function SyncNote({ sync }: { sync: SyncStatus }) {
  const { user, available, openSignIn } = useAccount();
  if (!available) return <span className="sync">Saved in this browser.</span>;
  if (!user) return <span className="sync">Saved in this browser. <button type="button" className="link" onClick={() => openSignIn('login', 'Sign in to keep your build on every device.')}>Sign in</button> to keep it on every device.</span>;
  const text = sync.state === 'syncing' ? 'Saving…' : sync.state === 'saved' ? `Saved to ${user.username}` : sync.state === 'error' ? `Not saved online: ${sync.error}` : 'Saved in this browser.';
  return <span className={`sync ${sync.state}`} role="status">{text}</span>;
}

function BuildEditor({ build, setBuild, stats }: { build: Build; setBuild: (b: Build | ((b: Build) => Build)) => void; stats: Stats }) {
  const [edit, setEdit] = useState<EditKey | null>(null);
  const upd: Upd = (f) => setBuild((b) => { const n = structuredClone(b); f(n); return n; });
  return (
    <>
      <div className="build-grid">
        <div className="stack">
          <Win title="Equipment" tone="blue" aside={<AscStars value={build.asc.forge} onChange={(v) => upd((b) => { b.asc.forge = v; })} label="Gear ascension" />}>
            <Equipment build={build} stats={stats} onEdit={setEdit} />
          </Win>
          <Win title="Mount, pets & skills" tone="purple"><Companions build={build} upd={upd} onEdit={setEdit} /></Win>
          <Win title="Tech bonuses" tone="green"><Tech build={build} upd={upd} /></Win>
        </div>
        <div className="sticky">
          <Win title="Total stats" tone="yellow"><TotalStats build={build} upd={upd} s={stats} /></Win>
        </div>
      </div>
      {edit && <EditPopup k={edit} build={build} upd={upd} onClose={() => setEdit(null)} />}
    </>
  );
}

/* =====================================================================================
   My Build
   ===================================================================================== */

function MyBuildView() {
  return (
    <>
      <PageHead eyebrow="Forge Master · members" title="My Build" age="divine"
        lead="Everything you have equipped, in one place: gear, skins and mount, skills, pets and tech tree bonuses. Build Compare tests new pieces against it." />
      <div className="wrap">
        <Members feature="My Build" perks={['Your whole build saved to your account, on every device.', 'Build Compare uses it, and one click equips a better piece.']}>
          <MyBuild />
        </Members>
      </div>
    </>
  );
}

function MyBuild() {
  const { build, sync, setBuild } = useMyBuild();
  const stats = useMemo(() => computeStats(build), [build]);
  return (
    <>
      <div className="build-bar win" data-rv>
        <SyncNote sync={sync} />
        <span className="bar-actions">
          <Link className="btn b-yellow" to="/forgemaster/compare"><GameIcon kind="ui" id="power" size={22} /><span>Try a new piece</span></Link>
          <button type="button" className="btn b-white" onClick={() => { if (!Object.keys(build.gear).length || confirm('Replace your build with the example?')) setBuild(exampleBuild()); }}><span>Load an example</span></button>
          <button type="button" className="btn b-red" onClick={() => { if (confirm('Clear your whole build?')) setBuild(emptyBuild()); }}><span>Clear</span></button>
        </span>
      </div>
      <p className="small muted">Tap a slot to change it. Values are what your item, pet and mount screens show; substats are in %.</p>
      <BuildEditor build={build} setBuild={setBuild} stats={stats} />
    </>
  );
}

/* =====================================================================================
   Build Compare
   ===================================================================================== */

function candidateName(c: Candidate) {
  if (c.kind === 'gear') return itemById.get(c.piece.item)?.name ?? 'the new item';
  if (c.kind === 'pet') return petById.get(c.piece.pet)?.name ?? 'the new pet';
  if (c.kind === 'mount') return mountById.get(c.piece.mount)?.name ?? 'the new mount';
  if (c.kind === 'skin') return skinById.get(c.piece.skin)?.name ?? 'the new skin';
  return skillById.get(c.piece.skill)?.name ?? 'the new skill';
}

function CompareView() {
  const { build, sync, setBuild } = useMyBuild();
  const { entitled } = useAccount();
  const [cand, setCand] = useState<Candidate | null>(() => { try { return JSON.parse(localStorage.getItem(CAND_KEY) ?? 'null'); } catch { return null; } });
  const [kind, setKind] = useState<PieceKind>(cand?.kind ?? 'gear');
  const [undo, setUndo] = useState<{ prev: Build; name: string } | null>(null);
  const [open, setOpen] = useState(false);
  const sparks = useSparks();
  useEffect(() => { try { localStorage.setItem(CAND_KEY, JSON.stringify(cand)); } catch { /* full or private */ } }, [cand]);

  const current = useMemo(() => computeStats(build), [build]);
  const dBuild = useDeferredValue(build), dCand = useDeferredValue(cand);
  const result = useMemo(() => {
    if (!dCand) return null;
    const before = computeStats(dBuild);
    const after = computeStats(withCandidate(dBuild, dCand), before.calibrated);
    if (!before.weapon && !after.weapon) return { cand: dCand, before, after, sim: null };
    return { cand: dCand, before, after, sim: simulate(before, after, FIGHTS) };
  }, [dBuild, dCand]);
  const hasBuild = Object.keys(build.gear).length > 0;
  const where = entitled ? 'My Build' : 'your build';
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

  return (
    <>
      <PageHead eyebrow="Forge Master · Arena" title="Build Compare" age="heroic"
        lead="Add something you just forged, hatched or summoned. See what it changes, and who wins a simulated 1v1 Arena fight: your build as it is, against your build with the new piece." />
      <canvas ref={sparks.ref} className="sparks fixed" aria-hidden="true" />
      <div className="wrap">
        <div className="strip win" data-rv>
          <BuildStrip build={build} stats={current} />
          <span className="bar-actions">
            <SyncNote sync={sync} />
            {entitled
              ? <Link className="btn b-blue" to="/forgemaster/build"><span>{hasBuild ? 'Edit My Build' : 'Fill in My Build'}</span></Link>
              : <button type="button" className="btn b-blue" onClick={() => setOpen((o) => !o)} aria-expanded={open}><span>{open ? 'Close your build' : hasBuild ? 'Edit your build' : 'Fill in your build'}</span></button>}
            {!hasBuild && <button type="button" className="btn b-white" onClick={() => setBuild(exampleBuild())}><span>Load an example</span></button>}
          </span>
        </div>
        {!entitled && open && <div className="inline-build"><BuildEditor build={build} setBuild={setBuild} stats={current} /></div>}

        <div className="lab">
          <Win title="New piece" tone="yellow" icon={<GameIcon kind="ui" id="forge" size={34} />}>
            <Seg label="What you got" className="kind-seg" value={kind} onChange={(k) => { setKind(k); change(null); }}
              items={(['gear', 'pet', 'mount', 'skill', 'skin'] as const).map((k) => ({ id: k, label: k === 'gear' ? 'Forged item' : k[0].toUpperCase() + k.slice(1), icon: <GameIcon kind={KIND_ICON[k][0]} id={KIND_ICON[k][1]} size={26} eager /> }))} />
            <CandidateEditor kind={kind} cand={cand} build={build} onChange={change} />
            {cand && <Swap cand={cand} build={build} />}
          </Win>
          <div className="sticky stack">
            {undo && (
              <div className="undo win" role="status">
                <GameIcon kind="ui" id="up" size={28} />
                <span>Equipped <b>{undo.name}</b> in {where}.</span>
                <button type="button" className="btn b-white sm" onClick={() => { setBuild(undo.prev); setUndo(null); }}><span>Undo</span></button>
              </div>
            )}
            {!hasBuild && <p className="note">Fill in at least your weapon {entitled ? 'in My Build' : 'above'} (or load the example) to run the comparison.</p>}
            {!cand && !undo && hasBuild && <p className="note">Pick the new piece to see what it changes.</p>}
            {result && cand && <Arena r={result} build={build} stale={dCand !== cand || dBuild !== build} onEquip={equip} equipLabel={`Equip ${candidateName(cand)}`} where={where} />}
          </div>
        </div>
      </div>
    </>
  );
}

function BuildStrip({ build, stats }: { build: Build; stats: Stats }) {
  const icons: [IconKind, string, string, string][] = [
    ...slots.flatMap((s) => { const g = build.gear[s], it = g && itemById.get(g.item); return it ? [['items', it.id, it.name, ageColor(it.age)] as [IconKind, string, string, string]] : []; }),
    ...(build.mount && mountById.get(build.mount.mount) ? [['mounts', build.mount.mount, mountById.get(build.mount.mount)!.name, rarityColor(mountById.get(build.mount.mount)!.rarity)] as [IconKind, string, string, string]] : []),
    ...build.pets.flatMap((x) => { const p = x && petById.get(x.pet); return p ? [['pets', p.id, p.name, rarityColor(p.rarity)] as [IconKind, string, string, string]] : []; }),
    ...build.skills.flatMap((x) => { const s = x && skillById.get(x.skill); return s ? [['skills', s.id, s.name, rarityColor(s.rarity)] as [IconKind, string, string, string]] : []; }),
  ];
  return (
    <span className="bstrip">
      <span className="bstrip-t"><b><Out>Your build</Out></b>
        <span className="bstrip-stats"><GameIcon kind="ui" id="power" size={22} /><b>{fmt(stats.power)}</b><Vals damage={stats.damage} health={stats.health} /></span>
      </span>
      <span className="bstrip-icons">
        {icons.length ? icons.map(([k, id, name, c], i) => <span key={`${k}-${id}-${i}`} className="mini-tile" style={{ '--tc': c } as CSSProperties} title={name}><GameIcon kind={k} id={id} size={30} /></span>)
          : <span className="muted small">Empty so far.</span>}
      </span>
    </span>
  );
}

/** The new piece: what it is, its level and substats, and which slot it replaces. */
function CandidateEditor({ kind, cand, build, onChange }: { kind: PieceKind; cand: Candidate | null; build: Build; onChange: (c: Candidate | null) => void }) {
  const c = cand?.kind === kind ? cand : null;
  const [gearSlot, setGearSlot] = useState<Slot>(c?.kind === 'gear' ? itemById.get(c.piece.item)?.slot ?? 'weapon' : 'weapon');
  const [skinSlot, setSkinSlot] = useState<SkinSlot>(c?.kind === 'skin' ? skinById.get(c.piece.skin)?.slot ?? 'helmet' : 'helmet');
  const pickSlot = (list: (PetPiece | SkillPiece | null)[], score: (x: PetPiece | SkillPiece) => number) => {
    const empty = list.findIndex((x) => !x);
    if (empty >= 0) return empty;
    let best = 0;
    list.forEach((x, i) => { if (x && score(x) < score(list[best]!)) best = i; });
    return best;
  };
  const petScore = (x: PetPiece | SkillPiece) => { const p = petById.get((x as PetPiece).pet); if (!p) return -1; const s = petStats(p, (x as PetPiece).level, build.asc.pets); return rules.powerDamage * s.damage + rules.powerHealth * s.health; };
  const skillScore = (x: PetPiece | SkillPiece) => { const s = skillById.get((x as SkillPiece).skill); return s ? rarityIndex(s.rarity) * 1000 + (x as SkillPiece).level : -1; };

  if (kind === 'gear') {
    return (
      <>
        <Seg label="Slot" className="slot-seg" value={gearSlot} onChange={(s) => { setGearSlot(s); onChange(null); }}
          items={slots.map((s) => ({ id: s, label: SLOT_NAMES[s], icon: <GameIcon kind="slots" id={s} size={22} eager /> }))} />
        <PieceEditor kind="gear" slot={gearSlot} piece={c?.piece} onChange={(p) => onChange(p ? { kind: 'gear', piece: p as GearPiece } : null)} />
      </>
    );
  }
  if (kind === 'skin') {
    return (
      <>
        <Seg label="Skin slot" value={skinSlot} onChange={(s) => { setSkinSlot(s); onChange(null); }} items={SKIN_SLOTS.map((s) => ({ id: s, label: SLOT_NAMES[s] }))} />
        <PieceEditor kind="skin" slot={skinSlot} piece={c?.piece} onChange={(p) => onChange(p ? { kind: 'skin', piece: p as SkinPiece } : null)} />
      </>
    );
  }
  if (kind === 'mount') return <PieceEditor kind="mount" slot={null} piece={c?.piece} onChange={(p) => onChange(p ? { kind: 'mount', piece: p as MountPiece } : null)} />;
  const isPet = kind === 'pet';
  const list = isPet ? build.pets : build.skills;
  const slot = c && (c.kind === 'pet' || c.kind === 'skill') ? c.slot : 0;
  const set = (p: AnyPiece | null, s = slot) => onChange(!p ? null : isPet ? { kind: 'pet', slot: s, piece: p as PetPiece } : { kind: 'skill', slot: s, piece: p as SkillPiece });
  return (
    <>
      <PieceEditor kind={kind} slot={null} piece={c?.piece} onChange={(p) => set(p, c ? slot : pickSlot(list, isPet ? petScore : skillScore))} />
      {c && (
        <div className="replaces">
          <span className="st-label">Replaces</span>
          {list.map((x, i) => {
            const thing = x && (isPet ? petById.get((x as PetPiece).pet) : skillById.get((x as SkillPiece).skill));
            return <Tile key={i} kind={isPet ? 'pets' : 'skills'} id={thing?.id} name={thing?.name} empty={!thing} color={thing ? rarityColor(thing.rarity) : undefined} size={52}
              level={x?.level} active={i === slot} label={thing?.name ?? 'Empty'} onClick={() => set(c.piece, i)} />;
          })}
        </div>
      )}
      {c?.kind === 'skill' && (
        <label className="check"><input type="checkbox" checked={!!c.piece.owned} onChange={(e) => set({ ...c.piece, owned: e.target.checked })} />I already own it (its passive is already in my stats)</label>
      )}
    </>
  );
}

/** What sits in the slot now, and what the new piece is. */
function Swap({ cand, build }: { cand: Candidate; build: Build }) {
  type View = { kind?: IconKind; id?: string; name: string; color?: string; level?: number | string; line: ReactNode } | null;
  let slot = '', now: View = null, next: View = null;
  if (cand.kind === 'gear') {
    const it = itemById.get(cand.piece.item);
    const v = (g?: GearPiece): View => { const x = g && itemById.get(g.item); if (!x || !g) return null; const s = itemStats(x, g.level, build.asc.forge); return { kind: 'items', id: x.id, name: x.name, color: ageColor(x.age), level: g.level, line: <Vals damage={s.damage} health={s.health} /> }; };
    slot = it ? SLOT_NAMES[it.slot] : 'Item'; now = it ? v(build.gear[it.slot]) : null; next = v(cand.piece);
  } else if (cand.kind === 'pet') {
    const v = (x: PetPiece | null): View => { const p = x && petById.get(x.pet); if (!p || !x) return null; const s = petStats(p, x.level, build.asc.pets); return { kind: 'pets', id: p.id, name: p.name, color: rarityColor(p.rarity), level: x.level, line: <Vals damage={s.damage} health={s.health} /> }; };
    slot = `Pet ${cand.slot + 1}`; now = v(build.pets[cand.slot]); next = v(cand.piece);
  } else if (cand.kind === 'mount') {
    const v = (x: MountPiece | null): View => { const m = x && mountById.get(x.mount); if (!m || !x) return null; const s = mountStats(m, x.level, build.asc.mounts); return { kind: 'mounts', id: m.id, name: m.name, color: rarityColor(m.rarity), level: x.level, line: <Vals damage={s.damage} health={s.health} /> }; };
    slot = 'Mount'; now = v(build.mount); next = v(cand.piece);
  } else if (cand.kind === 'skin') {
    const s = skinById.get(cand.piece.skin);
    const v = (x?: SkinPiece): View => { const k = x && skinById.get(x.skin); if (!k || !x) return null; return { kind: 'skins', id: k.id, name: k.name, color: k.set ? '#ffcd34' : undefined, level: k.maxLevel ? `+${x.level}` : undefined, line: <b className={x.stat === 'damage' ? 'v-d' : 'v-h'}>+{pct(skinValue(x.roll, x.level))} {x.stat === 'damage' ? 'Damage' : 'Health'}</b> }; };
    slot = s ? `${SLOT_NAMES[s.slot]} skin` : 'Skin'; now = s ? v(build.skins?.[s.slot]) : null; next = v(cand.piece);
  } else {
    const v = (x: SkillPiece | null): View => { const s = x && skillById.get(x.skill); if (!s || !x) return null; const l = skillAt(s, x.level, build.asc.skills); return { kind: 'skills', id: s.id, name: s.name, color: rarityColor(s.rarity), level: x.level, line: <span className="small">Passive <Vals damage={l.passiveDamage} health={l.passiveHealth} /></span> }; };
    slot = `Skill ${cand.slot + 1}`; now = v(build.skills[cand.slot]); next = v(cand.piece);
  }
  if (!next) return null;
  const card = (v: View, label: string) => (
    <div className={`swap-card ${label === 'New' ? 'new' : ''}`}>
      <span className="swap-label">{label}</span>
      {v ? <><Tile kind={v.kind} id={v.id} name={v.name} color={v.color} level={v.level} size={64} label="" /><b>{v.name}</b>{v.line}</> : <span className="muted">Empty</span>}
    </div>
  );
  return (
    <div className="swap">
      <h4>{slot}</h4>
      <div className="swap-grid">{card(now, 'Now')}<span className="swap-arrow" aria-hidden="true">➜</span>{card(next, 'New')}</div>
    </div>
  );
}

/** A fighter's face for the Arena: the helmet skin if one is worn, else the weapon. */
function Avatar({ build, side }: { build: Build; side: 'a' | 'b' }) {
  const skin = build.skins?.helmet && skinById.get(build.skins.helmet.skin);
  const w = build.gear.weapon && itemById.get(build.gear.weapon.item);
  return (
    <span className={`avatar av-${side}`}>
      {skin ? <GameIcon kind="skins" id={skin.id} size={64} /> : w ? <GameIcon kind="items" id={w.id} size={60} /> : <GameIcon kind="ui" id="power" size={50} />}
    </span>
  );
}

function Arena({ r, build, stale, onEquip, equipLabel, where }: {
  r: { cand: Candidate; before: Stats; after: Stats; sim: ReturnType<typeof simulate> | null }; build: Build; stale: boolean;
  onEquip: (e: React.MouseEvent) => void; equipLabel: string; where: string;
}) {
  const { before: a, after: b, sim, cand } = r;
  const name = candidateName(cand);
  const withBuild = useMemo(() => withCandidate(build, cand), [build, cand]);
  const score = sim ? (sim.wins[1] + sim.draws / 2) / sim.fights : 0.5;
  const verdict = !sim ? null : score >= 0.55 ? 'up' : score <= 0.45 ? 'down' : 'even';
  const w = (n: number) => { const v = (n / (sim?.fights || 1)) * 100; return n > 0 && v < 1 ? '<1%' : `${v.toFixed(0)}%`; };
  const rows: [string, number, number, (v: number) => string, boolean?][] = [
    ['Damage', a.damage, b.damage, (v) => fmt(v)],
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
  const shown = rows.filter(([, x, y]) => Math.abs(x - y) > 1e-9 * Math.max(1, Math.abs(x)));
  return (
    <Win title="Arena" tone="red" icon={<GameIcon kind="ui" id="arena-7" size={36} />} className={`arena ${stale ? 'stale' : ''}`} rv={false}>
      {sim && verdict && (
        <>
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
          <div className={`verdict v-${verdict}`} key={`${verdict}-${name}`}>
            <b><Out>{verdict === 'up' ? `Equip ${name}!` : verdict === 'down' ? 'Keep what you have' : 'About the same'}</Out></b>
            <p>With {name} you win <b>{w(sim.wins[1])}</b> of {sim.fights} simulated fights against your current build{sim.draws ? ` (${w(sim.draws)} draws)` : ''}.</p>
          </div>
        </>
      )}
      {!sim && <p className="note">Add a weapon to your build to run the fights.</p>}
      <h4>What changes</h4>
      {!shown.length && <p className="note">None of your stats change.</p>}
      {shown.length > 0 && (
        <ul className="changes">
          {shown.map(([label, x, y, f, lower]) => {
            const better = lower ? y < x : y > x;
            const rel = x ? (y - x) / Math.abs(x) : 0;
            const big = ['Damage', 'Health', 'Power', 'Average weapon hit'].includes(label);
            return (
              <li key={label} className={better ? 'up' : 'down'}>
                <GameIcon kind="ui" id={better ? 'up' : 'down'} size={20} />
                <span>{label}</span>
                <span className="ch-v">{f(x)} <i>→</i> <b>{f(y)}</b></span>
                {big && <span className="ch-p">{rel > 0 ? '+' : '−'}{Math.abs(rel * 100).toFixed(1)}%</span>}
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className={`btn big wide ${verdict === 'down' ? 'b-white' : 'b-green'}`} onClick={onEquip}><span>{equipLabel}</span></button>
      <p className="small muted center">Puts it in {where}. You can undo.</p>
      {sim && <Replay a={a} b={b} buildA={build} buildB={withBuild} name={name} />}
      {sim && (
        <details className="more">
          <summary>About the fights</summary>
          <dl className="kv">
            <dt>Average length</dt><dd>{sim.avgTime.toFixed(1)} s{sim.koShare < 1 && <span className="muted"> · {pct(1 - sim.koShare, 0)} went to the {rules.arenaSeconds} s timer</span>}</dd>
            <dt>Arena Health</dt><dd>×{sim.hpMultiplier} for both</dd>
            <dt>Damage a second</dt><dd>{fmt(sim.dps[0].weapon + sim.dps[0].skills)} → {fmt(sim.dps[1].weapon + sim.dps[1].skills)}</dd>
            <dt>From skills</dt><dd>{pct(sim.dps[0].skills / Math.max(1, sim.dps[0].weapon + sim.dps[0].skills), 0)} → {pct(sim.dps[1].skills / Math.max(1, sim.dps[1].weapon + sim.dps[1].skills), 0)}</dd>
          </dl>
          <p className="small muted">
            Simulated with the Arena rules: {rules.arenaSeconds} s, then the higher Health % wins; weapon swings in 0.1 s steps with windup and projectile
            flight; crits, double hits, blocks, lifesteal and regen; skills from 4 s on. It leaves out walking (melee starts in reach) and assumes the
            drone shoots once a second. Treat close results as a coin flip.
          </p>
        </details>
      )}
    </Win>
  );
}

/** One simulated fight, played back sped up: Health bars, hits and crits. */
function Replay({ a, b, buildA, buildB, name }: { a: Stats; b: Stats; buildA: Build; buildB: Build; name: string }) {
  const [run, setRun] = useState(0);
  const [t, setT] = useState(0);
  const [floats, setFloats] = useState<{ id: number; to: 0 | 1; text: string; kind: string; x: number }[]>([]);
  const trace = useMemo(() => {
    if (!run) return null;
    const tr: TraceFrame[] = [];
    const res = fight(a, b, 7000 + run * 104729, rules.arenaSeconds, tr);
    return { tr, res };
  }, [run, a, b]);
  const speed = trace ? Math.max(3, trace.res.time / 7) : 1;
  const raf = useRef(0);
  useEffect(() => {
    if (!trace) return;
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
  if (!trace) {
    return <button type="button" className="btn b-blue wide watch" onClick={() => setRun(1)}><GameIcon kind="ui" id="arena-5" size={26} /><span>Watch one fight</span></button>;
  }
  let hp: [number, number] = [1, 1];
  for (const f of trace.tr) { if (f.t > t) break; hp = f.hp; }
  const done = t >= trace.res.time;
  const winner = trace.res.winner;
  return (
    <div className="replay">
      <div className="rp-top"><span>Now</span><b className="rp-time">{t.toFixed(1)} s</b><span>With {name}</span></div>
      <div className="rp-bars">
        <span className="hp a"><i style={{ width: `${hp[0] * 100}%` }} /></span>
        <span className="hp b"><i style={{ width: `${hp[1] * 100}%` }} /></span>
      </div>
      <div className="rp-stage">
        {([0, 1] as const).map((s) => (
          <div key={s} className={`rp-fighter f${s} ${done && winner !== null && winner !== s ? 'down' : ''}`}>
            <Avatar build={s === 0 ? buildA : buildB} side={s === 0 ? 'a' : 'b'} />
            {floats.filter((f) => f.to === s).map((f) => <span key={f.id} className={`float k-${f.kind}`} style={{ '--x': `${f.x}px` } as CSSProperties} onAnimationEnd={() => setFloats((xs) => xs.filter((x) => x.id !== f.id))}>{f.text}</span>)}
          </div>
        ))}
        {done && <div className="rp-result"><Out>{winner === null ? 'Draw' : winner === 1 ? `${name} wins` : 'Current build wins'}</Out><small>{trace.res.ko ? `KO at ${trace.res.time.toFixed(1)} s` : 'On Health % at the timer'}</small></div>}
      </div>
      <div className="rp-foot">
        <span className="small muted">One of the simulated fights, ×{speed.toFixed(0)} speed.</span>
        <button type="button" className="btn b-white sm" onClick={() => setRun((r) => r + 1)}><span>Another fight</span></button>
      </div>
    </div>
  );
}

export function MyBuildPage() { return <FmPage title="My Build"><MyBuildView /></FmPage>; }
export function ComparePage() { return <FmPage title="Build Compare"><CompareView /></FmPage>; }
