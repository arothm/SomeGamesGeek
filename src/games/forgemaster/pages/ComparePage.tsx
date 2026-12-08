import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  ages, ASCENSION_NAMES, fmt, gearSubs, itemById, items, itemsBySlot, itemStats, MAX_MOUNT_LEVEL, MAX_PET_LEVEL, MAX_SKILL_LEVEL,
  mountById, mounts, mountStats, pct, petById, pets, petStats, petSubs, RARITY_NAMES, rarities, rarityIndex, rules, skillAt,
  skillById, skills, SLOT_NAMES, slots, substats, substatById, type Rarity, type Slot,
} from '../data';
import {
  avgHit, computeStats, emptyBuild, withCandidate, type Build, type Candidate, type GearPiece, type MountPiece, type PetPiece,
  type SkillPiece, type Stats, type SubRoll,
} from '../engine/build';
import { simulate } from '../engine/sim';
import { Hero, Icon, RarityTag } from '../components/Bits';

const BUILD_KEY = 'fm:build';
const CAND_KEY = 'fm:candidate';
const FIGHTS = 400;

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? { ...fallback, ...JSON.parse(v) } : fallback;
  } catch { return fallback; }
}

/** "1.5m", "2,000", "3b" → number. */
function parseNum(s: string): number | null {
  const m = s.trim().replace(/,/g, '').match(/^(-?[\d.]+)\s*([kmbtqQ])?$/);
  if (!m) return null;
  const mult = { k: 1e3, m: 1e6, b: 1e9, t: 1e12, q: 1e15, Q: 1e18 }[m[2] as 'k'] ?? 1;
  const v = +m[1] * mult;
  return Number.isFinite(v) ? v : null;
}

function NumText({ value, onChange, placeholder, label }: { value: number | null; onChange: (v: number | null) => void; placeholder?: string; label: string }) {
  const [text, setText] = useState(value == null ? '' : fmt(value, 4));
  useEffect(() => { if (value == null) setText(''); }, [value]);
  return (
    <input
      aria-label={label} placeholder={placeholder} value={text}
      onChange={(e) => {
        setText(e.target.value);
        if (!e.target.value.trim()) onChange(null);
        else { const v = parseNum(e.target.value); if (v != null) onChange(v); }
      }}
    />
  );
}

const clampLevel = (v: number, max: number) => Math.max(1, Math.min(max, Math.round(v) || 1));

function LevelInput({ value, max, onChange, label }: { value: number; max: number; onChange: (v: number) => void; label: string }) {
  return <input type="number" min={1} max={max} value={value} aria-label={label} title={`Level (1–${max})`} onChange={(e) => onChange(clampLevel(+e.target.value, max))} />;
}

/** Substat lines of one piece: no stat twice, and Melee and Ranged Damage never together. */
function SubsEditor({ subs, count, onChange, label }: { subs: SubRoll[]; count: number; onChange: (s: SubRoll[]) => void; label: string }) {
  if (!count) return null;
  const rows = Array.from({ length: count }, (_, i) => subs[i] ?? { stat: '', value: 0 });
  const set = (i: number, r: SubRoll) => {
    const next = [...rows];
    next[i] = r;
    onChange(next.filter((x) => x.stat));
  };
  return (
    <div className="fm-row-sub">
      {rows.map((r, i) => {
        const others = rows.filter((_, j) => j !== i).map((x) => x.stat);
        const sub = substatById.get(r.stat);
        return (
          <div key={i} className="fm-subs">
            <select value={r.stat} aria-label={`${label} substat ${i + 1}`} onChange={(e) => {
              const s = substatById.get(e.target.value);
              set(i, { stat: e.target.value, value: s ? Math.min(r.value || s.max, s.max) : 0 });
            }}>
              <option value="">No substat</option>
              {substats
                .filter((s) => !others.includes(s.id) && !(s.id === 'melee-damage' && others.includes('ranged-damage')) && !(s.id === 'ranged-damage' && others.includes('melee-damage')))
                .map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <input
              type="number" step="0.01" disabled={!sub} aria-label={`${label} substat ${i + 1} value in percent`}
              title={sub ? `${sub.name}: ${sub.min * 100}–${sub.max * 100}%` : ''}
              value={sub ? +(r.value * 100).toFixed(2) : ''}
              placeholder="%"
              onChange={(e) => sub && set(i, { ...r, value: Math.max(0, Math.min(sub.max, (+e.target.value || 0) / 100)) })}
            />
          </div>
        );
      })}
    </div>
  );
}

const byRarity = <T extends { rarity: Rarity; name: string }>(xs: T[]) =>
  rarities.slice().reverse().map((r) => [r, xs.filter((x) => x.rarity === r).sort((a, b) => a.name.localeCompare(b.name))] as const).filter(([, l]) => l.length);

function ItemSelect({ slot, value, onChange }: { slot: Slot | null; value: string; onChange: (id: string) => void }) {
  const list = slot ? itemsBySlot(slot) : items;
  const groups = slot
    ? ages.map((a, i) => [a.name, list.filter((x) => x.age === i)] as const).reverse()
    : slots.map((s) => [SLOT_NAMES[s], itemsBySlot(s)] as const);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={slot ? `${SLOT_NAMES[slot]} item` : 'Item'}>
      <option value="">{slot ? 'Empty' : 'Choose an item…'}</option>
      {groups.filter(([, l]) => l.length).map(([g, l]) => (
        <optgroup key={g} label={g}>
          {l.map((it) => <option key={it.id} value={it.id}>{it.name}{slot ? '' : ` (${ages[it.age].name})`}{it.kind ? ` · ${it.kind}` : ''}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

function PieceSelect<T extends { id: string; name: string; rarity: Rarity }>({ list, value, onChange, label, empty }: { list: T[]; value: string; onChange: (id: string) => void; label: string; empty: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      <option value="">{empty}</option>
      {byRarity(list).map(([r, l]) => (
        <optgroup key={r} label={RARITY_NAMES[r]}>{l.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>
      ))}
    </select>
  );
}

const partLine = (d: number, h: number) => (
  <>{d > 0 && <span className="fm-dmg fm-num">{fmt(d)} Damage</span>}{d > 0 && h > 0 && ' · '}{h > 0 && <span className="fm-hp fm-num">{fmt(h)} Health</span>}</>
);

export default function ComparePage() {
  const [build, setBuild] = useState<Build>(() => load(BUILD_KEY, emptyBuild()));
  const [cand, setCand] = useState<Candidate | null>(() => {
    try { return JSON.parse(localStorage.getItem(CAND_KEY) ?? 'null'); } catch { return null; }
  });
  const [candKind, setCandKind] = useState<Candidate['kind']>(cand?.kind ?? 'gear');
  useEffect(() => { try { localStorage.setItem(BUILD_KEY, JSON.stringify(build)); } catch { /* full or private */ } }, [build]);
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

  return (
    <div className="page">
      <Hero
        title="Build Compare"
        lead="Enter the build you have equipped, then add something you just forged, hatched or summoned. You'll see what it changes and who wins a simulated 1v1 Arena fight: your build as it is, against your build with the new piece."
      />
      <div className="fm-lab">
        <div className="panel">
          <div className="panel-head">
            <h2 style={{ margin: 0 }}>Your build</h2>
            <span className="hero-actions">
              <button className="btn small-btn" onClick={() => setBuild(exampleBuild())}>Load an example</button>
              <button className="btn small-btn" onClick={() => { if (confirm('Clear your whole build?')) setBuild(emptyBuild()); }}>Clear</button>
            </span>
          </div>
          <p className="fm-note">Saved in this browser. Values are what your item, pet and mount screens show. Substats are in %.</p>

          <div className="fm-section-head"><h3>Gear</h3><span className="fm-note">Item · level</span></div>
          {slots.map((slot) => {
            const g = build.gear[slot];
            const it = g && itemById.get(g.item);
            return (
              <div key={slot} className="fm-row">
                <span className="fm-row-label">{it ? <Icon kind="items" id={it.id} alt="" size={30} /> : <Icon kind="slots" id={slot} alt="" size={30} />}{SLOT_NAMES[slot]}</span>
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

          <div className="fm-section-head"><h3>Pets</h3><span className="fm-note">Up to 3</span></div>
          {build.pets.map((p, i) => {
            const pet = p && petById.get(p.pet);
            return (
              <div key={i} className="fm-row">
                <span className="fm-row-label">{pet && <Icon kind="pets" id={pet.id} alt="" size={30} r={pet.rarity} />}Pet {i + 1}</span>
                <PieceSelect list={pets} value={p?.pet ?? ''} label={`Pet ${i + 1}`} empty="Empty" onChange={(id) => upd((b) => {
                  b.pets[i] = id ? { pet: id, level: p?.level ?? 1, subs: (p?.subs ?? []).slice(0, petSubs(petById.get(id)!.rarity)) } : null;
                })} />
                {p ? <LevelInput value={p.level} max={MAX_PET_LEVEL} label={`Pet ${i + 1} level`} onChange={(v) => upd((b) => { b.pets[i]!.level = v; })} /> : <span />}
                {pet && <SubsEditor subs={p!.subs} count={petSubs(pet.rarity)} label={`Pet ${i + 1}`} onChange={(s) => upd((b) => { b.pets[i]!.subs = s; })} />}
                {pet && <span className="fm-row-stat"><RarityTag r={pet.rarity} /> {partLine(...Object.values(petStats(pet, p!.level, build.asc.pets)) as [number, number])}</span>}
              </div>
            );
          })}

          <div className="fm-section-head"><h3>Mount</h3></div>
          {(() => {
            const m = build.mount;
            const mount = m && mountById.get(m.mount);
            return (
              <div className="fm-row">
                <span className="fm-row-label">{mount && <Icon kind="mounts" id={mount.id} alt="" size={30} r={mount.rarity} />}Mount</span>
                <PieceSelect list={mounts} value={m?.mount ?? ''} label="Mount" empty="None" onChange={(id) => upd((b) => {
                  b.mount = id ? { mount: id, level: m?.level ?? 1, subs: (m?.subs ?? []).slice(0, petSubs(mountById.get(id)!.rarity)) } : null;
                })} />
                {m ? <LevelInput value={m.level} max={MAX_MOUNT_LEVEL} label="Mount level" onChange={(v) => upd((b) => { b.mount!.level = v; })} /> : <span />}
                {mount && <SubsEditor subs={m!.subs} count={petSubs(mount.rarity)} label="Mount" onChange={(s) => upd((b) => { b.mount!.subs = s; })} />}
                {mount && <span className="fm-row-stat"><RarityTag r={mount.rarity} /> {partLine(...Object.values(mountStats(mount, m!.level, build.asc.mounts)) as [number, number])}</span>}
              </div>
            );
          })()}

          <div className="fm-section-head"><h3>Skills</h3><span className="fm-note">Up to 3</span></div>
          {build.skills.map((p, i) => {
            const sk = p && skillById.get(p.skill);
            return (
              <div key={i} className="fm-row">
                <span className="fm-row-label">{sk && <Icon kind="skills" id={sk.id} alt="" size={30} r={sk.rarity} />}Skill {i + 1}</span>
                <PieceSelect list={skills} value={p?.skill ?? ''} label={`Skill ${i + 1}`} empty="Empty" onChange={(id) => upd((b) => { b.skills[i] = id ? { skill: id, level: p?.level ?? 1 } : null; })} />
                {p ? <LevelInput value={p.level} max={MAX_SKILL_LEVEL} label={`Skill ${i + 1} level`} onChange={(v) => upd((b) => { b.skills[i]!.level = v; })} /> : <span />}
                {sk && <span className="fm-row-stat"><RarityTag r={sk.rarity} /> {skillLine(sk.id, p!.level, build.asc.skills)}</span>}
              </div>
            );
          })}

          <div className="fm-section-head"><h3>Ascension</h3></div>
          <div className="fm-fields">
            {(['forge', 'pets', 'mounts', 'skills'] as const).map((k) => (
              <label key={k} className="fm-field">{k === 'forge' ? 'Forge (gear)' : k[0].toUpperCase() + k.slice(1)}
                <select value={build.asc[k]} onChange={(e) => upd((b) => { b.asc[k] = +e.target.value; })}>
                  {ASCENSION_NAMES.map((n, i) => <option key={i} value={i}>{n}</option>)}
                </select>
              </label>
            ))}
          </div>

          <div className="fm-section-head"><h3>Match your stats screen</h3><span className="fm-note">Optional, recommended</span></div>
          <p className="fm-note">
            Your tech tree, the passives of skills you own but don't equip, and other bonuses are not in the build above. Type the Damage and Health
            your stats screen shows and the difference is added as "other sources", the same for both builds.
          </p>
          <div className="fm-fields">
            <label className="fm-field">Damage on your stats screen<NumText label="Stats screen Damage" placeholder="e.g. 1.25b" value={build.screen.damage} onChange={(v) => upd((b) => { b.screen.damage = v; })} /></label>
            <label className="fm-field">Health on your stats screen<NumText label="Stats screen Health" placeholder="e.g. 9.8b" value={build.screen.health} onChange={(v) => upd((b) => { b.screen.health = v; })} /></label>
          </div>
          <details className="member-more" style={{ marginTop: '.6rem' }}>
            <summary>Other % bonuses (tech tree, skins…)</summary>
            <div className="fm-fields" style={{ marginTop: '.5rem' }}>
              {([['damagePct', 'Damage %'], ['healthPct', 'Health %'], ['attackSpeed', 'Attack Speed %'], ['critChance', 'Critical Chance %'], ['critDamage', 'Critical Damage %']] as const).map(([k, l]) => (
                <label key={k} className="fm-field">{l}
                  <input type="number" step="0.1" value={+(build.extra[k] * 100).toFixed(2)} onChange={(e) => upd((b) => { b.extra[k] = (+e.target.value || 0) / 100; })} />
                </label>
              ))}
            </div>
          </details>

          <div className="fm-section-head"><h3>Your stats</h3></div>
          <StatsSummary s={current} />
        </div>

        <div className="sticky stack">
          <div className="panel">
            <h2 style={{ marginTop: 0 }}>Try a new piece</h2>
            <div className="seg fm-kind" role="tablist" aria-label="What you got">
              {(['gear', 'pet', 'mount', 'skill'] as const).map((k) => (
                <button key={k} role="tab" aria-selected={candKind === k} className={candKind === k ? 'active' : ''} onClick={() => { setCandKind(k); setCand(null); }}>
                  {k === 'gear' ? 'Forged item' : k[0].toUpperCase() + k.slice(1)}
                </button>
              ))}
            </div>
            <CandidateEditor kind={candKind} cand={cand} build={build} onChange={setCand} />
          </div>
          {!hasBuild && <p className="fm-note">Fill in at least your weapon on the left (or load the example) to run the comparison.</p>}
          {result && cand && <ResultPanel r={result} cand={result.cand} stale={deferredCand !== cand || deferredBuild !== build} />}
        </div>
      </div>
    </div>
  );
}

function skillLine(id: string, level: number, asc: number) {
  const s = skillById.get(id)!;
  const l = skillAt(s, level, asc);
  const what = s.kind === 'damage' ? <><span className="fm-dmg fm-num">{fmt(l.damage)}</span> every {s.cooldown} s</>
    : s.kind === 'summon' ? <><span className="fm-dmg fm-num">{fmt(l.damage)}</span> a shot for {s.duration} s</>
    : <>+{l.damage > 0 && <span className="fm-dmg fm-num">{fmt(l.damage)} Damage</span>}{l.damage > 0 && l.health > 0 && ' & '}{l.health > 0 && <span className="fm-hp fm-num">{fmt(l.health)} Health</span>} for {s.duration} s</>;
  return <>{what} · passive {partLine(l.passiveDamage, l.passiveHealth)}</>;
}

function StatsSummary({ s }: { s: Stats }) {
  return (
    <dl className="fm-kv">
      <dt>Damage</dt><dd className="fm-dmg fm-num">{fmt(s.damage)}</dd>
      <dt>Health</dt><dd className="fm-hp fm-num">{fmt(s.health)}</dd>
      <dt>Power</dt><dd className="fm-num">{fmt(s.power)}</dd>
      <dt>Weapon</dt><dd>{s.weapon ? `${s.weapon.name} (${s.melee ? 'melee' : 'ranged'})` : <span className="muted">none</span>}</dd>
      <dt>Hits every</dt><dd>{s.interval.toFixed(1)} s <span className="muted">(+{pct(s.attackSpeed)} Attack Speed)</span></dd>
      <dt>Crits</dt><dd>{pct(s.critChance)} for +{pct(s.critDamage, 0)}</dd>
      {s.doubleChance > 0 && <><dt>Double hit</dt><dd>{pct(s.doubleChance)}</dd></>}
      {s.blockChance > 0 && <><dt>Block</dt><dd>{pct(s.blockChance)}</dd></>}
      {s.lifesteal > 0 && <><dt>Lifesteal</dt><dd>{pct(s.lifesteal)}</dd></>}
      {s.regen > 0 && <><dt>Health Regen</dt><dd>{pct(s.regen)} a second</dd></>}
      {s.calibrated && <><dt>Other sources</dt><dd className="muted">{partLine(s.calibrated.damage, s.calibrated.health)}</dd></>}
    </dl>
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
    const old = it && build.gear[it.slot];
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
            <p className="fm-note">
              {partLine(...Object.values(itemStats(it, piece.level, build.asc.forge)) as [number, number])} · replaces your {SLOT_NAMES[it.slot].toLowerCase()}
              {old ? ` (${itemById.get(old.item)?.name}, level ${old.level})` : ' (empty now)'}.
            </p>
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
        <PieceSelect list={mounts} value={piece?.mount ?? ''} label="New mount" empty="Choose a mount…" onChange={(id) => set(id ? { mount: id, level: 1, subs: [] } : null)} />
        {piece && m && (
          <>
            <div className="fm-fields"><label className="fm-field">Level<LevelInput value={piece.level} max={MAX_MOUNT_LEVEL} label="New mount level" onChange={(v) => set({ ...piece, level: v })} /></label></div>
            <SubsEditor subs={piece.subs} count={petSubs(m.rarity)} label="New mount" onChange={(s) => set({ ...piece, subs: s })} />
            <p className="fm-note">Replaces {build.mount ? mountById.get(build.mount.mount)?.name : 'no mount'}.</p>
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
        <PieceSelect list={pets} value={piece?.pet ?? ''} label="New pet" empty="Choose a pet…" onChange={(id) => set(id ? { pet: id, level: 1, subs: [] } : null, piece ? slot : pickSlot(build.pets, petScore))} />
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
  const piece = c?.kind === 'skill' ? c.piece : null;
  const slot = c?.kind === 'skill' ? c.slot : 0;
  const set = (pc: SkillPiece | null, s = slot) => onChange(pc ? { kind: 'skill', slot: s, piece: pc } : null);
  return (
    <div className="stack-sm">
      <PieceSelect list={skills} value={piece?.skill ?? ''} label="New skill" empty="Choose a skill…" onChange={(id) => set(id ? { skill: id, level: 1 } : null, piece ? slot : pickSlot(build.skills, skillScore))} />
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
      {piece && <p className="fm-note">{skillLine(piece.skill, piece.level, build.asc.skills)}</p>}
    </div>
  );
}

function candidateName(c: Candidate) {
  if (c.kind === 'gear') return itemById.get(c.piece.item)?.name ?? 'the new item';
  if (c.kind === 'pet') return petById.get(c.piece.pet)?.name ?? 'the new pet';
  if (c.kind === 'mount') return mountById.get(c.piece.mount)?.name ?? 'the new mount';
  return skillById.get(c.piece.skill)?.name ?? 'the new skill';
}

function ResultPanel({ r, cand, stale }: { r: { before: Stats; after: Stats; sim: ReturnType<typeof simulate> | null }; cand: Candidate; stale: boolean }) {
  const { before: a, after: b, sim } = r;
  const name = candidateName(cand);
  const score = sim ? (sim.wins[1] + sim.draws / 2) / sim.fights : 0.5;
  const verdict = !sim ? null : score >= 0.55 ? 'up' : score <= 0.45 ? 'down' : 'even';
  const rows: [string, number, number, (v: number) => string, boolean][] = [
    ['Damage', a.damage, b.damage, (v) => fmt(v), true],
    ['Health', a.health, b.health, (v) => fmt(v), true],
    ['Power', a.power, b.power, (v) => fmt(v), true],
    ['Average weapon hit', avgHit(a), avgHit(b), (v) => fmt(v), true],
    ['Time between hits', a.interval, b.interval, (v) => `${v.toFixed(1)} s`, false],
    ['Critical Chance', a.critChance, b.critChance, (v) => pct(v), false],
    ['Critical Damage', a.critDamage, b.critDamage, (v) => `+${pct(v, 0)}`, false],
    ['Double Chance', a.doubleChance, b.doubleChance, (v) => pct(v), false],
    ['Block Chance', a.blockChance, b.blockChance, (v) => pct(v), false],
    ['Lifesteal', a.lifesteal, b.lifesteal, (v) => pct(v), false],
    ['Health Regen', a.regen, b.regen, (v) => pct(v), false],
    [`${b.melee ? 'Melee' : 'Ranged'} Damage`, a.weaponPct, b.weaponPct, (v) => `+${pct(v)}`, false],
    ['Skill Damage', a.skillDamagePct, b.skillDamagePct, (v) => `+${pct(v)}`, false],
    ['Skill Cooldown', a.skillCooldown, b.skillCooldown, (v) => `−${pct(v)}`, false],
  ];
  const shown = rows.filter(([, x, y, , always]) => always || Math.abs(x - y) > 1e-9);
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
      <table className="fm-delta">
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
      </table>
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

/** A mid-game example so the tool can be tried without typing a whole build. */
function exampleBuild(): Build {
  const b = emptyBuild();
  const pick = (slot: Slot, age: number, kind?: 'melee') => itemsBySlot(slot).find((i) => i.age === age && (!kind || i.kind === kind) && !(i.damage && i.health));
  const subsFor: Partial<Record<Slot, SubRoll[]>> = {
    weapon: [{ stat: 'critical-damage', value: 0.45 }, { stat: 'melee-damage', value: 0.22 }],
    helmet: [{ stat: 'lifesteal', value: 0.12 }, { stat: 'health', value: 0.08 }],
    armour: [{ stat: 'attack-speed', value: 0.18 }, { stat: 'critical-chance', value: 0.07 }],
    gloves: [{ stat: 'critical-chance', value: 0.09 }, { stat: 'damage', value: 0.06 }],
    necklace: [{ stat: 'critical-damage', value: 0.3 }, { stat: 'double-chance', value: 0.08 }],
    ring: [{ stat: 'attack-speed', value: 0.21 }, { stat: 'lifesteal', value: 0.09 }],
    shoes: [{ stat: 'health-regen', value: 0.02 }, { stat: 'block-chance', value: 0.03 }],
    belt: [{ stat: 'skill-damage', value: 0.12 }, { stat: 'damage', value: 0.05 }],
  };
  for (const slot of slots) {
    const it = pick(slot, 8, slot === 'weapon' ? 'melee' : undefined);
    if (it) b.gear[slot] = { item: it.id, level: 30 + slots.indexOf(slot) * 3, subs: subsFor[slot] ?? [] };
  }
  const has = (id: string) => (petById.has(id) ? id : pets[pets.length - 1].id);
  b.pets = [
    { pet: has('genie'), level: 12, subs: [{ stat: 'critical-chance', value: 0.06 }, { stat: 'lifesteal', value: 0.1 }] },
    { pet: has('spectral-tiger'), level: 8, subs: [{ stat: 'attack-speed', value: 0.15 }, { stat: 'damage', value: 0.07 }] },
    { pet: has('kitsune'), level: 20, subs: [{ stat: 'critical-damage', value: 0.25 }, { stat: 'health', value: 0.06 }] },
  ];
  b.mount = { mount: mountById.has('hover-disk') ? 'hover-disk' : mounts[0].id, level: 15, subs: [{ stat: 'attack-speed', value: 0.12 }, { stat: 'critical-chance', value: 0.05 }] };
  b.skills = [
    { skill: skillById.has('drone') ? 'drone' : skills[0].id, level: 6 },
    { skill: skillById.has('strafe-run') ? 'strafe-run' : skills[1].id, level: 5 },
    { skill: skillById.has('higher-morale') ? 'higher-morale' : skills[2].id, level: 4 },
  ];
  return b;
}
