import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  fmt, gearSubs, itemById, itemStats, MAX_MOUNT_LEVEL, MAX_PET_LEVEL, MAX_SKILL_LEVEL, mountById, mounts, mountStats, pct, petById, pets,
  petStats, petSubs, rarityIndex, rules, skillById, skills, skinById, skinSetById, SLOT_NAMES, substatById,
  type Rarity,
} from '../data';
import {
  avgHit, computeStats, withCandidate, type Build, type Candidate, type GearPiece, type MountPiece, type PetPiece,
  type SkillPiece, type SkinPiece, type Stats, type SubRoll,
} from '../engine/build';
import { simulate } from '../engine/sim';
import { AgeTag, Hero, Icon, RarityTag, type IconKind } from '../components/Bits';
import {
  exampleBuild, ItemSelect, LevelInput, newSkin, partLine, PieceSelect, skillLine, SkinFields, skinLine, SkinSelect, SubsEditor,
} from '../components/BuildParts';
import { GearSection, PetsSection, SkillsSection, SkinsMountSection, TechSection, TotalStatsSection } from '../components/BuildSections';
import { useAccount } from '../../../account/AccountContext';
import { useMyBuild } from '../buildStore';
import { SyncNote } from './MyBuildPage';

const CAND_KEY = 'fm:candidate';
const FIGHTS = 400;

export default function ComparePage() {
  const { build, sync, setBuild } = useMyBuild();
  const { entitled } = useAccount();
  const [cand, setCand] = useState<Candidate | null>(() => {
    try { return JSON.parse(localStorage.getItem(CAND_KEY) ?? 'null'); } catch { return null; }
  });
  const [candKind, setCandKind] = useState<Candidate['kind']>(cand?.kind ?? 'gear');
  const [undo, setUndo] = useState<{ prev: Build; name: string } | null>(null);
  useEffect(() => { try { localStorage.setItem(CAND_KEY, JSON.stringify(cand)); } catch { /* full or private */ } }, [cand]);

  const upd = (f: (b: Build) => void) => setBuild((b) => { const n = structuredClone(b); f(n); return n; });
  const current = useMemo(() => computeStats(build), [build]);
  const deferredBuild = useDeferredValue(build);
  const deferredCand = useDeferredValue(cand);
  const result = useMemo(() => {
    if (!deferredCand) return null;
    const before = computeStats(deferredBuild);
    const after = computeStats(withCandidate(deferredBuild, deferredCand), before.calibrated);
    if (!before.weapon && !after.weapon) return { cand: deferredCand, before, after, sim: null };
    return { cand: deferredCand, before, after, sim: simulate(before, after, FIGHTS) };
  }, [deferredBuild, deferredCand]);
  const hasBuild = Object.keys(build.gear).length > 0;
  const where = entitled ? 'My Build' : 'your build';

  const equip = () => {
    if (!cand) return;
    const name = candidateName(cand);
    setUndo({ prev: build, name });
    setBuild(withCandidate(build, cand));
    setCand(null);
  };
  const changeCand = (c: Candidate | null) => { setCand(c); if (c) setUndo(null); };
  const p = { build, upd, stats: current };

  return (
    <div className="page">
      <Hero
        title="Build Compare"
        lead="Add something you just forged, hatched or summoned. You'll see what it changes and who wins a simulated 1v1 Arena fight: your build as it is, against your build with the new piece."
      />
      {entitled ? (
        <div className="panel fm-build-strip">
          <BuildStrip build={build} stats={current} />
          <span className="fm-build-strip-end">
            <SyncNote sync={sync} />
            <Link className="btn small-btn" to="/forgemaster/build">{hasBuild ? 'Edit My Build' : 'Fill in My Build'}</Link>
            {!hasBuild && <button className="btn small-btn" onClick={() => setBuild(exampleBuild())}>Load an example</button>}
          </span>
        </div>
      ) : (
        <details className="panel fm-build-details" open={!hasBuild}>
          <summary>
            <h2>Your build</h2>
            <span className="fm-note">{hasBuild ? <BuildStrip build={build} stats={current} /> : 'Fill it in first: what you have equipped now.'}</span>
          </summary>
          <div className="fm-build-bar">
            <SyncNote sync={sync} />
            <span className="hero-actions">
              <button className="btn small-btn" onClick={() => setBuild(exampleBuild())}>Load an example</button>
              <button className="btn small-btn" onClick={() => { if (confirm('Clear your whole build?')) setBuild(emptyBuildKeep(build)); }}>Clear</button>
            </span>
          </div>
          <p className="fm-note">Saved in this browser. Members get My Build: the same build saved to their account and kept on every device.</p>
          <GearSection {...p} />
          <SkinsMountSection {...p} />
          <SkillsSection {...p} />
          <PetsSection {...p} />
          <TechSection {...p} />
          <TotalStatsSection {...p} />
        </details>
      )}

      <div className="fm-lab">
        <div className="panel">
          <h2 style={{ marginTop: 0 }}>Try a new piece</h2>
          <div className="seg fm-kind" role="tablist" aria-label="What you got">
            {(['gear', 'pet', 'mount', 'skill', 'skin'] as const).map((k) => (
              <button key={k} role="tab" aria-selected={candKind === k} className={candKind === k ? 'active' : ''} onClick={() => { setCandKind(k); changeCand(null); }}>
                {k === 'gear' ? 'Forged item' : k[0].toUpperCase() + k.slice(1)}
              </button>
            ))}
          </div>
          <CandidateEditor kind={candKind} cand={cand} build={build} onChange={changeCand} />
          {cand && <PieceDetails cand={cand} build={build} />}
        </div>
        <div className="sticky stack">
          {undo && (
            <div className="panel good fm-undo" role="status">
              <span>Equipped <strong>{undo.name}</strong> in {where}.</span>
              <button className="btn small-btn" onClick={() => { setBuild(undo.prev); setUndo(null); }}>Undo</button>
            </div>
          )}
          {!hasBuild && <p className="fm-note">Fill in at least your weapon {entitled ? 'in My Build' : 'above'} (or load the example) to run the comparison.</p>}
          {!cand && !undo && hasBuild && <p className="fm-note">Pick the new piece on the left to see what it changes.</p>}
          {result && cand && (
            <ResultPanel r={result} cand={result.cand} stale={deferredCand !== cand || deferredBuild !== build}
              onEquip={equip} equipLabel={`Equip ${candidateName(cand)} in ${where}`} />
          )}
        </div>
      </div>
    </div>
  );
}

/** Clearing keeps nothing but the empty shape. */
const emptyBuildKeep = (b: Build): Build => ({ ...structuredClone(b), gear: {}, pets: [null, null, null], mount: null, skills: [null, null, null], skins: {}, tech: {}, ownedSkills: [] });

/** One line with the build's icons and totals. */
function BuildStrip({ build, stats }: { build: Build; stats: Stats }) {
  const icons: [IconKind, string, string, Rarity?][] = [
    ...Object.values(build.gear).flatMap((g) => { const it = g && itemById.get(g.item); return it ? [['items', it.id, it.name] as [IconKind, string, string]] : []; }),
    ...build.pets.flatMap((x) => { const pt = x && petById.get(x.pet); return pt ? [['pets', pt.id, pt.name, pt.rarity] as [IconKind, string, string, Rarity]] : []; }),
    ...(build.mount && mountById.get(build.mount.mount) ? [['mounts', build.mount.mount, mountById.get(build.mount.mount)!.name, mountById.get(build.mount.mount)!.rarity] as [IconKind, string, string, Rarity]] : []),
    ...build.skills.flatMap((x) => { const s = x && skillById.get(x.skill); return s ? [['skills', s.id, s.name, s.rarity] as [IconKind, string, string, Rarity]] : []; }),
  ];
  if (!icons.length) return <span className="fm-note">Your build is empty.</span>;
  return (
    <span className="fm-strip">
      <span className="fm-strip-icons">{icons.map(([k, id, name, r]) => <span key={`${k}-${id}`} title={name}><Icon kind={k} id={id} alt={name} size={26} r={r} /></span>)}</span>
      <span className="fm-strip-stats">
        <span className="fm-dmg fm-num">{fmt(stats.damage)}</span> Damage · <span className="fm-hp fm-num">{fmt(stats.health)}</span> Health · <span className="fm-num">{fmt(stats.power)}</span> Power
      </span>
    </span>
  );
}

const subList = (subs: SubRoll[]) => subs.filter((s) => substatById.has(s.stat)).map((s) => (
  <span key={s.stat} className="fm-sub-chip">{substatById.get(s.stat)!.name} +{pct(s.value)}</span>
));

interface PieceView { icon?: [IconKind, string]; name: string; r?: Rarity; tags: ReactNode; lines: ReactNode[] }

/** What sits in the slot now, and what the new piece is: name, level, stats, substats. */
function pieceViews(c: Candidate, b: Build): { slot: string; now: PieceView | null; next: PieceView | null } {
  if (c.kind === 'gear') {
    const it = itemById.get(c.piece.item);
    const view = (g: GearPiece | undefined): PieceView | null => {
      const x = g && itemById.get(g.item);
      if (!x || !g) return null;
      return { icon: ['items', x.id], name: x.name, tags: <><AgeTag age={x.age} /> Level {g.level}</>, lines: [partLine(...Object.values(itemStats(x, g.level, b.asc.forge)) as [number, number]), <span key="s" className="fm-sub-chips">{subList(g.subs)}</span>] };
    };
    return { slot: it ? SLOT_NAMES[it.slot] : 'Item', now: it ? view(b.gear[it.slot]) : null, next: view(c.piece) };
  }
  if (c.kind === 'pet') {
    const view = (x: PetPiece | null): PieceView | null => {
      const pt = x && petById.get(x.pet);
      if (!pt || !x) return null;
      return { icon: ['pets', pt.id], name: pt.name, r: pt.rarity, tags: <><RarityTag r={pt.rarity} /> Level {x.level}</>, lines: [partLine(...Object.values(petStats(pt, x.level, b.asc.pets)) as [number, number]), <span key="s" className="fm-sub-chips">{subList(x.subs)}</span>] };
    };
    return { slot: `Pet ${c.slot + 1}`, now: view(b.pets[c.slot]), next: view(c.piece) };
  }
  if (c.kind === 'mount') {
    const view = (x: MountPiece | null): PieceView | null => {
      const m = x && mountById.get(x.mount);
      if (!m || !x) return null;
      return { icon: ['mounts', m.id], name: m.name, r: m.rarity, tags: <><RarityTag r={m.rarity} /> Level {x.level}</>, lines: [partLine(...Object.values(mountStats(m, x.level, b.asc.mounts)) as [number, number]), <span key="s" className="fm-sub-chips">{subList(x.subs)}</span>] };
    };
    return { slot: 'Mount', now: view(b.mount), next: view(c.piece) };
  }
  if (c.kind === 'skin') {
    const s = skinById.get(c.piece.skin);
    const view = (x: SkinPiece | undefined): PieceView | null => {
      const k = x && skinById.get(x.skin);
      if (!k || !x) return null;
      const set = k.set ? skinSetById.get(k.set) : null;
      return { name: k.name, tags: <>{set ? set.name : 'No set'}{k.maxLevel > 0 && <> · Level {x.level}</>}</>, lines: [skinLine(x)] };
    };
    return { slot: s ? `${SLOT_NAMES[s.slot]} skin` : 'Skin', now: s ? view(b.skins?.[s.slot]) : null, next: view(c.piece) };
  }
  const view = (x: SkillPiece | null): PieceView | null => {
    const s = x && skillById.get(x.skill);
    if (!s || !x) return null;
    return { icon: ['skills', s.id], name: s.name, r: s.rarity, tags: <><RarityTag r={s.rarity} /> Level {x.level}</>, lines: [skillLine(s.id, x.level, b.asc.skills)] };
  };
  return { slot: `Skill ${c.slot + 1}`, now: view(b.skills[c.slot]), next: view(c.piece) };
}

function PieceCard({ v, label }: { v: PieceView | null; label: string }) {
  return (
    <div className="fm-piece">
      <span className="fm-piece-label">{label}</span>
      {v ? (
        <>
          <span className="fm-piece-head">
            {v.icon && <Icon kind={v.icon[0]} id={v.icon[1]} alt="" size={40} r={v.r} />}
            <span><strong>{v.name}</strong><span className="fm-piece-tags">{v.tags}</span></span>
          </span>
          {v.lines.map((l, i) => <div key={i} className="fm-piece-line">{l}</div>)}
        </>
      ) : <span className="muted">Empty</span>}
    </div>
  );
}

function PieceDetails({ cand, build }: { cand: Candidate; build: Build }) {
  const { slot, now, next } = pieceViews(cand, build);
  if (!next) return null;
  return (
    <div className="fm-swap">
      <h3>{slot}</h3>
      <div className="fm-swap-grid">
        <PieceCard v={now} label="Now" />
        <span className="fm-swap-arrow" aria-hidden="true">→</span>
        <PieceCard v={next} label="New" />
      </div>
    </div>
  );
}

/** The new piece: what it is, its level and substats, and which slot it goes in. */
function CandidateEditor({ kind, cand, build, onChange }: { kind: Candidate['kind']; cand: Candidate | null; build: Build; onChange: (c: Candidate | null) => void }) {
  const c = cand?.kind === kind ? cand : null;
  // Pets and skills replace an empty slot first, else the weakest one.
  const pickSlot = (list: (PetPiece | SkillPiece | null)[], score: (x: PetPiece | SkillPiece) => number) => {
    const empty = list.findIndex((x) => !x);
    if (empty >= 0) return empty;
    let best = 0;
    list.forEach((x, i) => { if (x && score(x) < score(list[best]!)) best = i; });
    return best;
  };
  const petScore = (x: PetPiece | SkillPiece) => {
    const p = petById.get((x as PetPiece).pet);
    if (!p) return -1;
    const s = petStats(p, (x as PetPiece).level, build.asc.pets);
    return rules.powerDamage * s.damage + rules.powerHealth * s.health;
  };
  const skillScore = (x: PetPiece | SkillPiece) => {
    const s = skillById.get((x as SkillPiece).skill);
    return s ? rarityIndex(s.rarity) * 1000 + (x as SkillPiece).level : -1;
  };

  if (kind === 'gear') {
    const piece = c?.kind === 'gear' ? c.piece : null;
    const it = piece && itemById.get(piece.item);
    const set = (p: GearPiece | null) => onChange(p ? { kind: 'gear', piece: p } : null);
    return (
      <div className="stack-sm">
        <ItemSelect slot={null} value={piece?.item ?? ''} onChange={(id) => set(id ? { item: id, level: 1, subs: [] } : null)} />
        {piece && it && (
          <>
            <div className="fm-fields">
              <label className="fm-field">Level<LevelInput value={piece.level} max={rules.itemMaxLevelResearch} label="New item level" onChange={(v) => set({ ...piece, level: v })} /></label>
            </div>
            <SubsEditor subs={piece.subs} count={gearSubs(it)} label="New item" onChange={(s) => set({ ...piece, subs: s })} />
          </>
        )}
      </div>
    );
  }
  if (kind === 'mount') {
    const piece = c?.kind === 'mount' ? c.piece : null;
    const m = piece && mountById.get(piece.mount);
    const set = (p: MountPiece | null) => onChange(p ? { kind: 'mount', piece: p } : null);
    return (
      <div className="stack-sm">
        <PieceSelect list={mounts} kind="mounts" value={piece?.mount ?? ''} label="New mount" empty="Choose a mount…" required onChange={(id) => set(id ? { mount: id, level: 1, subs: [] } : null)} />
        {piece && m && (
          <>
            <div className="fm-fields"><label className="fm-field">Level<LevelInput value={piece.level} max={MAX_MOUNT_LEVEL} label="New mount level" onChange={(v) => set({ ...piece, level: v })} /></label></div>
            <SubsEditor subs={piece.subs} count={petSubs(m.rarity)} label="New mount" onChange={(s) => set({ ...piece, subs: s })} />
          </>
        )}
      </div>
    );
  }
  if (kind === 'pet') {
    const piece = c?.kind === 'pet' ? c.piece : null;
    const slot = c?.kind === 'pet' ? c.slot : 0;
    const p = piece && petById.get(piece.pet);
    const set = (pc: PetPiece | null, s = slot) => onChange(pc ? { kind: 'pet', slot: s, piece: pc } : null);
    return (
      <div className="stack-sm">
        <PieceSelect list={pets} kind="pets" value={piece?.pet ?? ''} label="New pet" empty="Choose a pet…" required onChange={(id) => set(id ? { pet: id, level: 1, subs: [] } : null, piece ? slot : pickSlot(build.pets, petScore))} />
        {piece && p && (
          <>
            <div className="fm-fields">
              <label className="fm-field">Level<LevelInput value={piece.level} max={MAX_PET_LEVEL} label="New pet level" onChange={(v) => set({ ...piece, level: v })} /></label>
              <label className="fm-field">Replaces
                <select value={slot} onChange={(e) => set(piece, +e.target.value)}>
                  {build.pets.map((x, i) => <option key={i} value={i}>Pet {i + 1}: {x ? petById.get(x.pet)?.name : 'empty'}</option>)}
                </select>
              </label>
            </div>
            <SubsEditor subs={piece.subs} count={petSubs(p.rarity)} label="New pet" onChange={(s) => set({ ...piece, subs: s })} />
          </>
        )}
      </div>
    );
  }
  if (kind === 'skin') {
    const piece = c?.kind === 'skin' ? c.piece : null;
    const s = piece && skinById.get(piece.skin);
    const set = (p: SkinPiece | null) => onChange(p ? { kind: 'skin', piece: p } : null);
    return (
      <div className="stack-sm">
        <SkinSelect slot={null} value={piece?.skin ?? ''} empty="Choose a skin…" required onChange={(id) => set(id ? newSkin(id) : null)} />
        {piece && s && <SkinFields piece={piece} label="New skin" onChange={set} />}
      </div>
    );
  }
  const piece = c?.kind === 'skill' ? c.piece : null;
  const slot = c?.kind === 'skill' ? c.slot : 0;
  const set = (pc: SkillPiece | null, s = slot) => onChange(pc ? { kind: 'skill', slot: s, piece: pc } : null);
  return (
    <div className="stack-sm">
      <PieceSelect list={skills} kind="skills" value={piece?.skill ?? ''} label="New skill" empty="Choose a skill…" required onChange={(id) => set(id ? { skill: id, level: 1 } : null, piece ? slot : pickSlot(build.skills, skillScore))} />
      {piece && (
        <div className="fm-fields">
          <label className="fm-field">Level<LevelInput value={piece.level} max={MAX_SKILL_LEVEL} label="New skill level" onChange={(v) => set({ ...piece, level: v })} /></label>
          <label className="fm-field">Replaces
            <select value={slot} onChange={(e) => set(piece, +e.target.value)}>
              {build.skills.map((x, i) => <option key={i} value={i}>Skill {i + 1}: {x ? skillById.get(x.skill)?.name : 'empty'}</option>)}
            </select>
          </label>
        </div>
      )}
      {piece && (
        <label className="check">
          <input type="checkbox" checked={!!piece.owned} onChange={(e) => set({ ...piece, owned: e.target.checked })} />
          I already own it (its passive is already in my stats)
        </label>
      )}
    </div>
  );
}

function candidateName(c: Candidate) {
  if (c.kind === 'gear') return itemById.get(c.piece.item)?.name ?? 'the new item';
  if (c.kind === 'pet') return petById.get(c.piece.pet)?.name ?? 'the new pet';
  if (c.kind === 'mount') return mountById.get(c.piece.mount)?.name ?? 'the new mount';
  if (c.kind === 'skin') return skinById.get(c.piece.skin)?.name ?? 'the new skin';
  return skillById.get(c.piece.skill)?.name ?? 'the new skill';
}

function ResultPanel({ r, cand, stale, onEquip, equipLabel }: { r: { before: Stats; after: Stats; sim: ReturnType<typeof simulate> | null }; cand: Candidate; stale: boolean; onEquip: () => void; equipLabel: string }) {
  const { before: a, after: b, sim } = r;
  const name = candidateName(cand);
  const score = sim ? (sim.wins[1] + sim.draws / 2) / sim.fights : 0.5;
  const verdict = !sim ? null : score >= 0.55 ? 'up' : score <= 0.45 ? 'down' : 'even';
  const rows: [string, number, number, (v: number) => string][] = [
    ['Damage', a.damage, b.damage, (v) => fmt(v)],
    ['Health', a.health, b.health, (v) => fmt(v)],
    ['Power', a.power, b.power, (v) => fmt(v)],
    ['Average weapon hit', avgHit(a), avgHit(b), (v) => fmt(v)],
    ['Time between hits', a.interval, b.interval, (v) => `${v.toFixed(1)} s`],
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
  const lowerIsBetter = new Set(['Time between hits']);
  const w = (n: number) => {
    const v = (n / (sim?.fights || 1)) * 100;
    return n > 0 && v < 1 ? '<1%' : `${v.toFixed(0)}%`;
  };
  return (
    <div className="panel" style={{ opacity: stale ? 0.7 : 1 }}>
      {sim && verdict && (
        <div className={`fm-verdict ${verdict}`}>
          <h2>{verdict === 'up' ? `Equip ${name}` : verdict === 'down' ? 'Keep what you have' : 'About the same'}</h2>
          <p style={{ margin: 0 }}>
            With {name} equipped you win <strong>{w(sim.wins[1])}</strong> of {sim.fights} simulated 1v1 Arena fights against your current build
            {sim.draws ? <> ({w(sim.draws)} draws)</> : null}.
          </p>
          <div className="fm-winbar" aria-hidden="true">
            {sim.wins[0] > 0 && <i className="a" style={{ width: `${(sim.wins[0] / sim.fights) * 100}%` }}>{w(sim.wins[0])}</i>}
            {sim.draws > 0 && <i className="d" style={{ width: `${(sim.draws / sim.fights) * 100}%` }}>{w(sim.draws)}</i>}
            {sim.wins[1] > 0 && <i className="b" style={{ width: `${(sim.wins[1] / sim.fights) * 100}%` }}>{w(sim.wins[1])}</i>}
          </div>
          <div className="fm-note" style={{ display: 'flex', justifyContent: 'space-between' }}><span>Current build</span><span>Draw</span><span>With {name}</span></div>
        </div>
      )}
      {!sim && <p className="fm-note">Add a weapon to your build to run the fights.</p>}
      <h3 style={{ marginTop: '1rem' }}>What changes</h3>
      {!shown.length && <p className="fm-note">None of your stats change.</p>}
      {shown.length > 0 && <table className="fm-delta">
        <thead><tr><th>Stat</th><th>Now</th><th>With {name}</th><th>Change</th></tr></thead>
        <tbody>
          {shown.map(([label, x, y, f]) => {
            const better = lowerIsBetter.has(label) ? y < x : y > x;
            const same = Math.abs(x - y) < 1e-9;
            const rel = x ? (y - x) / Math.abs(x) : 0;
            return (
              <tr key={label}>
                <td>{label}</td>
                <td className="fm-num">{f(x)}</td>
                <td className="fm-num">{f(y)}</td>
                <td className={`fm-num ${same ? 'muted' : better ? 'fm-up' : 'fm-down'}`}>
                  {same ? '—' : ['Damage', 'Health', 'Power', 'Average weapon hit'].includes(label) ? `${rel > 0 ? '+' : '−'}${Math.abs(rel * 100).toFixed(1)}%` : better ? '▲' : '▼'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>}
      <button className={`btn ${verdict === 'down' ? '' : 'btn-primary'} fm-equip`} onClick={onEquip}>{equipLabel}</button>
      {sim && (
        <>
          <h3 style={{ marginTop: '1rem' }}>The fights</h3>
          <dl className="fm-kv">
            <dt>Average length</dt><dd>{sim.avgTime.toFixed(1)} s{sim.koShare < 1 && <span className="muted"> · {pct(1 - sim.koShare, 0)} went to the {rules.arenaSeconds} s timer</span>}</dd>
            <dt>Arena Health</dt><dd>×{sim.hpMultiplier} for both</dd>
            <dt>Damage a second</dt><dd>now <span className="fm-dmg fm-num">{fmt(sim.dps[0].weapon + sim.dps[0].skills)}</span> → with {name} <span className="fm-dmg fm-num">{fmt(sim.dps[1].weapon + sim.dps[1].skills)}</span></dd>
            <dt>From skills</dt><dd>{pct(sim.dps[0].skills / Math.max(1, sim.dps[0].weapon + sim.dps[0].skills), 0)} → {pct(sim.dps[1].skills / Math.max(1, sim.dps[1].weapon + sim.dps[1].skills), 0)}</dd>
          </dl>
          <p className="fm-note">
            Simulated with the Arena rules: {rules.arenaSeconds} s, then the higher Health % wins; weapon swings in 0.1 s steps with windup and projectile flight;
            crits, double hits, blocks, lifesteal and regen; skills from 4 s on. It leaves out walking (melee starts in reach) and assumes the drone
            shoots once a second. Treat close results as a coin flip.
          </p>
        </>
      )}
    </div>
  );
}
