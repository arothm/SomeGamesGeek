// Reader for Age of Empires II: DE's empires2_x2_p1.dat ("VER 8.9"): effects, civs with their units, techs.
//
// The file is one raw-deflate stream. The front of it (terrains, sounds, graphics, map scripts) holds nothing
// the site needs, so the reader looks for the effect table by its shape instead of walking through all that;
// everything after it is read field by field, and a wrong layout shows up at once as a missing string marker.
import fs from 'node:fs';
import zlib from 'node:zlib';

const MARK = 0x0a60; // every string is: u16 marker, u16 length, bytes
const round = (v) => +v.toPrecision(7);

/** Civ-side resources a unit cost or tech cost can name. */
export const RESOURCE = { 0: 'food', 1: 'wood', 2: 'stone', 3: 'gold' };

export function readDat(file) {
  const b = zlib.inflateRawSync(fs.readFileSync(file));
  const version = b.toString('latin1', 0, 7);
  let o = 0;
  const skip = (n) => { o += n; };
  const i8 = () => b.readInt8(o++);
  const u8 = () => b[o++];
  const i16 = () => { const v = b.readInt16LE(o); o += 2; return v; };
  const u16 = () => { const v = b.readUInt16LE(o); o += 2; return v; };
  const i32 = () => { const v = b.readInt32LE(o); o += 4; return v; };
  const f32 = () => { const v = b.readFloatLE(o); o += 4; return round(v); };
  const list = (n, fn) => Array.from({ length: n }, fn);
  const str = () => {
    if (b.readUInt16LE(o) !== MARK) throw new Error(`No string at ${o}: the .dat layout has changed (${version})`);
    const n = b.readUInt16LE(o + 2);
    const s = b.toString('utf8', o + 4, o + 4 + n);
    o += 4 + n;
    return s;
  };

  const effect = () => {
    const name = str();
    const commands = list(u16(), () => ({ type: u8(), a: i16(), b: i16(), c: i16(), d: f32() }));
    return { name, commands };
  };

  /** Finds the effect table: an i32 count followed by exactly that many well-formed effects. */
  const findEffects = () => {
    const isEffect = (p) => {
      if (p + 6 > b.length || b.readUInt16LE(p) !== MARK) return 0;
      const n = b.readUInt16LE(p + 2);
      const cmds = b.readUInt16LE(p + 4 + n);
      return n < 200 && cmds < 5000 ? p + 6 + n + cmds * 11 : 0;
    };
    for (let p = b.indexOf('\x60\x0a', 0, 'latin1'); p >= 0; p = b.indexOf('\x60\x0a', p + 1, 'latin1')) {
      const n = b.readInt32LE(p - 4);
      if (n < 500 || n > 20000) continue;
      let q = p, i = 0;
      while (i < n && (q = isEffect(q))) i++;
      if (i === n) return p - 4;
    }
    throw new Error('Effect table not found');
  };

  /** Finds the graphics table (i16 count, one i32 per slot, then the records) and reads each animation's timing. */
  const readGraphics = (end) => {
    const graphic = () => {
      str(); str(); str();
      skip(10 + 8);
      const deltas = i16();
      skip(2 + 4);
      const angleSounds = i8();
      const frames = i16();
      const angles = i16();
      skip(4);
      const frameDuration = f32();
      skip(4 + 1);
      const id = i16();
      skip(2);
      if (deltas < 0 || angles < 0) throw new Error('bad graphic');
      skip(deltas * 16 + (angleSounds ? angles * 24 : 0));
      return { id, frames, frameDuration };
    };
    for (let p = b.indexOf('\x60\x0a', 0, 'latin1'); p >= 0 && p < end; p = b.indexOf('\x60\x0a', p + 1, 'latin1')) {
      for (let n = 5000; n < 30000 && p - 4 * n - 2 > 0; n++) {
        if (b.readInt16LE(p - 4 * n - 2) !== n) continue;
        try {
          o = p;
          const out = new Map();
          for (let i = 0; i < n; i++) if (b.readInt32LE(p - 4 * (n - i))) { const g = graphic(); if (g.id !== i) throw new Error('order'); out.set(i, g); }
          return out;
        } catch { /* not the table: keep looking */ }
      }
    }
    throw new Error('Graphics table not found');
  };

  const TASK = 69;
  const unit = () => {
    const u = {};
    u.type = i8();
    u.id = i16();
    u.nameId = i32();
    u.createId = i32();
    u.class = i16();
    skip(9);
    u.hp = i16();
    u.los = f32();
    u.garrison = i8();
    u.size = [f32(), f32()];
    skip(4 + 4);
    u.dead = i16();
    skip(4);
    u.icon = i16();
    u.hidden = i8();
    skip(2);
    u.enabled = i8();
    skip(1 + 8 + 8 + 2);
    u.terrain = i16();
    skip(1);
    u.capacity = i16();
    skip(4);
    u.blastDefense = i8();
    skip(4 + 4 + 1);
    u.helpId = i32();
    skip(8 + 9 + 12 + 8);
    u.storage = list(3, () => ({ type: i16(), amount: f32(), flag: i8() }));
    skip(u8() * 5);
    skip(4 + 16 + 2);
    u.key = str();
    u.copy = i16();
    u.base = i16();
    if (u.type >= 20) u.speed = f32();
    if (u.type >= 30) skip(4 + 4 + 1 + 2 + 1 + 4 + 1 + 24);
    if (u.type >= 40) {
      skip(2);
      u.searchRadius = f32();
      u.workRate = f32();
      u.dropSites = list(i16(), i16);
      skip(1 + 4 + 8 + 1);
      u.tasks = list(i16(), () => {
        const end = o + TASK;
        skip(5);
        const t = { action: i16(), class: i16(), unit: i16() };
        o = end;
        return t;
      });
    }
    if (u.type >= 50) {
      u.baseArmor = i16();
      u.attacks = list(i16(), () => [i16(), i16()]);
      u.armors = list(i16(), () => [i16(), i16()]);
      skip(2);
      u.bonusResist = f32();
      u.range = f32();
      u.blastWidth = f32();
      u.reload = f32();
      u.projectile = i16();
      u.accuracy = i16();
      u.ability = u8();
      u.frameDelay = i16();
      skip(12);
      u.blastLevel = i8();
      u.minRange = f32();
      u.dispersion = f32();
      u.attackGraphic = i16();
      u.shownMeleeArmor = i16();
      u.shownAttack = i16();
      u.shownRange = f32();
      u.shownReload = f32();
      u.blastDamage = f32();
      skip(4 + 4 + 2 + 4 + 2);
    }
    if (u.type === 60) {
      skip(1);
      u.smart = i8();
      u.passThrough = i8();
      skip(2);
      u.arc = f32();
    }
    if (u.type >= 70) {
      u.costs = list(3, () => ({ type: i16(), amount: i16(), flag: i16() }));
      u.trainAt = list(i16(), () => ({ time: i16(), unit: i16(), button: i8(), hotkey: i32() }));
      skip(8);
      u.creatable = i8();
      u.hero = i8();
      skip(4 + 2 + 2 + 2 + 2);
      u.maxCharge = f32();
      u.rechargeRate = f32();
      u.chargeEvent = i16();
      u.chargeType = i16();
      skip(2);
      u.chargeProjectile = i32();
      skip(5 + 12 + 12);
      u.projectiles = f32();
      u.maxProjectiles = u8();
      skip(12);
      u.projectile2 = i32();
      skip(4 + 1);
      u.shownPierceArmor = i16();
    }
    if (u.type === 80) {
      skip(2 * 6);
      skip(1 + 2 + 1);
      u.stack = i16();
      skip(4);
      u.tech = i16();
      skip(1);
      u.annexes = list(4, () => { const id = i16(); skip(8); return id; }).filter((x) => x >= 0);
      u.head = i16();
      u.transform = i16();
      skip(4 + 8);
      u.garrisonType = i8();
      skip(8 + 2 + 6);
    }
    return u;
  };

  const effectsAt = findEffects();
  const graphics = readGraphics(effectsAt);
  o = effectsAt;
  const effects = list(i32(), effect);

  // Unit headers: the task lists again, one per unit id. Nothing in them is needed.
  for (let n = i32(); n > 0; n--) if (u8()) skip(i16() * TASK);

  const civs = list(i16(), () => {
    i8();
    const name = str();
    const resources = u16();
    const techTree = i16();
    const teamBonus = i16();
    const res = list(resources, f32);
    const iconSet = i8();
    const present = list(i16(), i32);
    const units = present.map((p) => (p ? unit() : null));
    return { name, techTree, teamBonus, resources: res, iconSet, units };
  });

  const techs = list(i16(), (_, id) => {
    const t = { id };
    t.requires = list(6, i16);
    t.costs = list(3, () => ({ type: i16(), amount: i16(), flag: i8() }));
    t.requireCount = i16();
    t.civ = i16();
    t.fullTech = i16();
    t.nameId = i32();
    t.createId = i32();
    t.effect = i16();
    t.type = i16();
    t.icon = i16();
    t.helpId = i32();
    skip(4);
    t.key = str();
    t.repeatable = i8();
    t.researchAt = list(i16(), () => ({ unit: i16(), time: i16(), button: i8(), hotkey: i32() }));
    return t;
  });
  if (techs.length < 1000) throw new Error('Tech table looks wrong');

  return { version, effects, civs, techs, graphics };
}
