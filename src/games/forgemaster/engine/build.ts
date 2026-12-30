// A player's build (gear, pets, mount, skills, ascension) and the stats it gives.
import {
  attackInterval, fairyBonus, itemById, itemStats, mountById, mountStats, petById, petStats, rules, skillAt, skillById,
  skinById, skinSetById, skinValue, substatById, type Item, type Skill, type SkinSet, type SkinSlot, type Slot, type TechId,
} from '../data';

export interface SubRoll { stat: string; value: number } // value as a fraction: 0.12 = +12%
export interface GearPiece { item: string; level: number; subs: SubRoll[] }
export interface PetPiece { pet: string; level: number; subs: SubRoll[] }
export interface MountPiece { mount: string; level: number; subs: SubRoll[] }
/** `owned`: a skill you already had, so its passive is already in your stats (only set on a skill you try). */
export interface SkillPiece { skill: string; level: number; owned?: boolean }
/** A worn skin: the stat it rolled, the roll (fraction) and its level. */
export interface SkinPiece { skin: string; stat: 'damage' | 'health'; roll: number; level: number }

export interface Build {
  gear: Partial<Record<Slot, GearPiece>>;
  pets: (PetPiece | null)[];
  mount: MountPiece | null;
  skills: (SkillPiece | null)[];
  /** Worn skins (optional: builds saved before skins existed have none). */
  skins?: Partial<Record<SkinSlot, SkinPiece>>;
  /** Tech tree bonuses as fractions (0.1 = +10%), own and clan trees added up. */
  tech?: Partial<Record<TechId, number>>;
  /** Skills owned but not equipped that we know of: they still give their passive. */
  ownedSkills?: SkillPiece[];
  /** This season's fairy. */
  fairy?: { id: string; level: number } | null;
  /** Ascension per pillar, 0–3. */
  asc: { forge: number; pets: number; mounts: number; skills: number };
  /** Bonuses we can not see (other owned skills' passives, events…). */
  extra: { damagePct: number; healthPct: number; attackSpeed: number; critChance: number; critDamage: number; };
  /** The Damage and Health on the player's stats screen, to account for everything else. Optional. */
  screen: { damage: number | null; health: number | null };
}

export const emptyBuild = (): Build => ({
  gear: {}, pets: [null, null, null], mount: null, skills: [null, null, null], skins: {}, tech: {},
  asc: { forge: 0, pets: 0, mounts: 0, skills: 0 },
  extra: { damagePct: 0, healthPct: 0, attackSpeed: 0, critChance: 0, critDamage: 0 },
  screen: { damage: null, health: null },
});

export interface Stats {
  /** Hero Damage before the weapon's Melee or Ranged Damage %, which only weapon hits get. Fights use this one. */
  damage: number;
  /** Total Damage as the stats screen shows it: with the Melee or Ranged Damage % of the weapon worn. */
  totalDamage: number;
  health: number;
  power: number;
  weapon: Item | null;
  melee: boolean;
  attackSpeed: number;
  interval: number;
  critChance: number;
  critDamage: number;
  doubleChance: number;
  blockChance: number;
  lifesteal: number;
  regen: number;
  /** Melee or Ranged Damage % (whichever the weapon uses): multiplies weapon hits. */
  weaponPct: number;
  skillDamagePct: number;
  skillCooldown: number;
  /** What the fairy adds, if any (already in the stat). */
  fairy: { stat: string; value: number } | null;
  /** Damage % from substats, extras and skins together: also boosts active skills. */
  damagePct: number;
  healthPct: number;
  /** Damage % and Health % from skins, and the full set worn (if any). */
  skinBonus: { damage: number; health: number; set: SkinSet | null };
  skills: { skill: Skill; level: number; damage: number; health: number }[];
  pets: number;
  hasMount: boolean;
  /** Flat parts before % bonuses, for the breakdown. */
  parts: { label: string; damage: number; health: number }[];
  /** Damage and Health added to match the stats screen (null: not calibrated). */
  calibrated: { damage: number; health: number } | null;
}

const subKey: Record<string, keyof Totals> = {
  'attack-speed': 'attackSpeed', 'block-chance': 'blockChance', 'critical-chance': 'critChance', 'critical-damage': 'critDamage',
  damage: 'damagePct', 'double-chance': 'doubleChance', health: 'healthPct', 'health-regen': 'regen', lifesteal: 'lifesteal',
  'melee-damage': 'meleePct', 'ranged-damage': 'rangedPct', 'skill-cooldown': 'skillCooldown', 'skill-damage': 'skillDamagePct',
};
type Totals = {
  attackSpeed: number; blockChance: number; critChance: number; critDamage: number; damagePct: number; doubleChance: number;
  healthPct: number; regen: number; lifesteal: number; meleePct: number; rangedPct: number; skillCooldown: number; skillDamagePct: number;
};

/** Damage % and Health % from worn skins, plus the set bonus when every piece of one set is worn. */
export function skinBonus(b: Build): Stats['skinBonus'] {
  let damage = 0, health = 0;
  const worn = Object.values(b.skins ?? {}).filter((p) => p && skinById.has(p.skin)) as SkinPiece[];
  for (const p of worn) {
    const v = skinValue(p.roll || 0, p.level || 0);
    if (p.stat === 'health') health += v; else damage += v;
  }
  const setId = worn.length ? skinById.get(worn[0].skin)!.set : null;
  const set = setId ? skinSetById.get(setId) ?? null : null;
  const full = !!set && set.pieces.every((id) => worn.some((p) => p.skin === id));
  if (full) { damage += set!.damage; health += set!.health; }
  return { damage, health, set: full ? set : null };
}

/** All substat lines of a build. */
export function allSubs(b: Build): SubRoll[] {
  return [
    ...Object.values(b.gear).flatMap((g) => g?.subs ?? []),
    ...b.pets.flatMap((p) => p?.subs ?? []),
    ...(b.mount?.subs ?? []),
  ];
}

/**
 * A build's stats. `other` is flat Damage/Health from sources outside the build: by default it is worked
 * out from the stats screen numbers; pass the current build's value when scoring a swapped-in piece, so
 * the new piece is not calibrated away.
 */
export function computeStats(b: Build, other?: { damage: number; health: number } | null): Stats {
  const t: Totals = {
    attackSpeed: b.extra.attackSpeed, blockChance: 0, critChance: b.extra.critChance, critDamage: rules.baseCritDamage + b.extra.critDamage,
    damagePct: b.extra.damagePct, doubleChance: 0, healthPct: b.extra.healthPct, regen: 0, lifesteal: 0,
    meleePct: 0, rangedPct: 0, skillCooldown: 0, skillDamagePct: 0,
  };
  for (const s of allSubs(b)) {
    const k = subKey[s.stat];
    if (k && substatById.has(s.stat)) t[k] += s.value || 0;
  }
  // The fairy goes by the substats equipped, and its bonus adds to them.
  const fairy = fairyBonus(b.fairy?.id, b.fairy?.level ?? 1, (stat) => t[subKey[stat]] ?? 0);
  if (fairy) t[subKey[fairy.stat]] += fairy.value;
  // Skins and set bonuses multiply on top of the Damage and Health substats (checked against a real profile's
  // stats screen: adding them gives too little Health for its Power).
  const skin = skinBonus(b);
  t.damagePct = (1 + t.damagePct) * (1 + skin.damage) - 1;
  t.healthPct = (1 + t.healthPct) * (1 + skin.health) - 1;

  const calibrating = !!(other || b.screen.damage || b.screen.health);
  const tech = (k: TechId) => 1 + Math.max(0, b.tech?.[k] ?? 0);
  const parts: Stats['parts'] = [{ label: 'Base', damage: rules.baseDamage, health: rules.baseHealth }];
  let weapon: Item | null = null;
  for (const [slot, g] of Object.entries(b.gear)) {
    const it = g && itemById.get(g.item);
    if (!it) continue;
    if (slot === 'weapon') weapon = it;
    const s = itemStats(it, g.level, b.asc.forge);
    const m = tech(slot as Slot); // each slot's Mastery node boosts that item
    parts.push({ label: it.name, damage: s.damage * m, health: s.health * m });
  }
  let pets = 0;
  for (const p of b.pets) {
    const pet = p && petById.get(p.pet);
    if (!pet) continue;
    pets++;
    const s = petStats(pet, p.level, b.asc.pets);
    parts.push({ label: pet.name, damage: s.damage * tech('petDamage'), health: s.health * tech('petHealth') });
  }
  const mount = b.mount && mountById.get(b.mount.mount);
  if (mount) {
    const s = mountStats(mount, b.mount!.level, b.asc.mounts);
    parts.push({ label: mount.name, damage: s.damage * tech('mountDamage'), health: s.health * tech('mountHealth') });
  }
  const sk: Stats['skills'] = [];
  for (const p of b.skills) {
    const skill = p && skillById.get(p.skill);
    if (!skill) continue;
    const l = skillAt(skill, p.level, b.asc.skills);
    // Owning a skill gives its passive Damage and Health.
    // A skill you already own has its passive in the stats screen numbers, when those are given.
    if (!(p.owned && calibrating)) parts.push({ label: `${skill.name} (passive)`, damage: l.passiveDamage * tech('passiveDamage'), health: l.passiveHealth * tech('passiveHealth') });
    sk.push({ skill, level: p.level, damage: l.damage * tech('skillDamage'), health: l.health * tech('skillDamage') });
  }
  for (const p of b.ownedSkills ?? []) {
    const skill = skillById.get(p.skill);
    if (!skill || b.skills.some((x) => x?.skill === p.skill)) continue;
    const l = skillAt(skill, p.level, b.asc.skills);
    parts.push({ label: `${skill.name} (passive, not equipped)`, damage: l.passiveDamage * tech('passiveDamage'), health: l.passiveHealth * tech('passiveHealth') });
  }

  const melee = weapon ? weapon.kind !== 'ranged' : true;
  const weaponPct = melee ? t.meleePct : t.rangedPct;
  let flatD = parts.reduce((a, p) => a + p.damage, 0);
  let flatH = parts.reduce((a, p) => a + p.health, 0);
  let damage = flatD * (1 + t.damagePct);
  let health = flatH * (1 + t.healthPct);
  // Calibrate to the stats screen: whatever is missing is added as flat Damage/Health from "other sources".
  let calibrated: Stats['calibrated'] = null;
  if (other || b.screen.damage || b.screen.health) {
    const addD = other ? other.damage : b.screen.damage ? Math.max(0, b.screen.damage / ((1 + t.damagePct) * (1 + weaponPct)) - flatD) : 0;
    const addH = other ? other.health : b.screen.health ? Math.max(0, b.screen.health / (1 + t.healthPct) - flatH) : 0;
    if (addD || addH) parts.push({ label: 'Other sources', damage: addD, health: addH });
    flatD += addD; flatH += addH;
    damage = flatD * (1 + t.damagePct);
    health = flatH * (1 + t.healthPct);
    calibrated = { damage: addD, health: addH };
  }

  return {
    damage, totalDamage: damage * (1 + weaponPct), health,
    // Power leaves out every substat; skins count.
    power: rules.powerDamage * flatD * (1 + skin.damage) + rules.powerHealth * flatH * (1 + skin.health),
    weapon, melee,
    attackSpeed: t.attackSpeed, interval: attackInterval(t.attackSpeed),
    critChance: Math.min(1, t.critChance), critDamage: t.critDamage,
    doubleChance: Math.min(1, t.doubleChance), blockChance: Math.min(1, t.blockChance),
    lifesteal: t.lifesteal, regen: t.regen,
    weaponPct,
    skillDamagePct: t.skillDamagePct, skillCooldown: Math.min(0.9, t.skillCooldown), fairy,
    damagePct: t.damagePct, healthPct: t.healthPct, skinBonus: skin,
    skills: sk, pets, hasMount: !!mount, parts, calibrated,
  };
}

/** Average weapon hit, counting crits and double hits. */
export const avgHit = (s: Stats) => s.totalDamage * (1 + s.critChance * s.critDamage) * (1 + s.doubleChance);

/** A copy of a build with one piece swapped in. */
export type Candidate =
  | { kind: 'gear'; piece: GearPiece }
  | { kind: 'pet'; slot: number; piece: PetPiece }
  | { kind: 'mount'; piece: MountPiece }
  | { kind: 'skill'; slot: number; piece: SkillPiece }
  | { kind: 'skin'; piece: SkinPiece };

export function withCandidate(b: Build, c: Candidate): Build {
  const n: Build = structuredClone(b);
  if (c.kind === 'gear') {
    const it = itemById.get(c.piece.item);
    if (it) n.gear[it.slot] = c.piece;
  } else if (c.kind === 'pet') n.pets[c.slot] = c.piece;
  else if (c.kind === 'mount') n.mount = c.piece;
  else if (c.kind === 'skin') {
    const s = skinById.get(c.piece.skin);
    if (s) n.skins = { ...(n.skins ?? {}), [s.slot]: c.piece };
  } else {
    // A skill you swap out is still yours, so its passive stays.
    const old = n.skills[c.slot];
    if (old && old.skill !== c.piece.skill) n.ownedSkills = [...(n.ownedSkills ?? []), old];
    n.skills[c.slot] = c.piece;
  }
  return n;
}
