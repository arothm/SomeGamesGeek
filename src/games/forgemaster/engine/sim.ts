// A 1v1 Arena fight between two builds, run in 0.1 s ticks with the published Arena rules:
// 60 s timer (then the higher Health % wins), max Health × (1 + 0.5 per pet + 0.5 per skill + 2 for a
// mount) and both fighters get the bigger multiplier. Pets and mounts do not attack; they add stats.
//
// What we model: weapon swings every attack interval, windup and projectile flight, crits, double hits,
// blocks, lifesteal (weapon hits only), Health Regen from normal max Health, damage skills, buffs and
// the drone. What we do not: walking (melee is treated as already in reach), dodging, hitboxes.
import { rules } from '../data';
import type { Stats } from './build';

export interface FightResult { winner: 0 | 1 | null; time: number; hpLeft: [number, number]; ko: boolean }
export interface SimSummary {
  fights: number;
  wins: [number, number];
  draws: number;
  avgTime: number;
  koShare: number;
  avgHpLeft: [number, number];
  /** Damage dealt per second over the fights, split by source. */
  dps: [{ weapon: number; skills: number }, { weapon: number; skills: number }];
  hpMultiplier: number;
}

/** One moment of a traced fight: Health left (fraction of max) and what landed. Only ticks where something happened are kept. */
export interface TraceFrame {
  t: number;
  hp: [number, number];
  hits: { to: 0 | 1; amount: number; kind: 'hit' | 'crit' | 'block' | 'skill' }[];
}

const TICK = rules.tick;
const ticks = (s: number) => Math.max(0, Math.round(s / TICK));

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const arenaMultiplier = (s: Stats) => 1 + rules.hpPerPet * s.pets + rules.hpPerSkill * s.skills.length + (s.hasMount ? rules.hpForMount : 0);

interface Fighter {
  s: Stats;
  hp: number;
  maxHp: number;
  buffD: number;
  buffs: { until: number; d: number; h: number }[];
  nextSwing: number;
  pendingHits: number[];
  /** Attacks landed so far, for bonuses on every 5th one. */
  attacks: number;
  skillNext: number[];
  summons: { until: number; next: number; dmg: number }[];
  dealt: { weapon: number; skills: number };
}

function fighter(s: Stats, mult: number): Fighter {
  return {
    s, hp: s.health * mult, maxHp: s.health * mult, buffD: 0, buffs: [],
    nextSwing: 0, pendingHits: [], attacks: 0,
    skillNext: s.skills.map((k) => ticks(k.skill.firstCast)),
    summons: [], dealt: { weapon: 0, skills: 0 },
  };
}

/** One fight. `seed` makes it repeatable; pass `trace` to record what happens, for a replay. */
export function fight(a: Stats, b: Stats, seed = 1, seconds = rules.arenaSeconds, trace?: TraceFrame[]): FightResult & { dealt: [Fighter['dealt'], Fighter['dealt']] } {
  const rnd = mulberry32(seed);
  const mult = Math.max(arenaMultiplier(a), arenaMultiplier(b));
  const F = [fighter(a, mult), fighter(b, mult)];
  const end = ticks(seconds);
  const regenEvery = ticks(rules.regenPeriod);

  for (let k = 0; k <= end; k++) {
    const dmgTo = [0, 0];
    const events: TraceFrame['hits'] = [];
    const hpBefore = [F[0].hp, F[1].hp];
    for (let i = 0; i < 2; i++) {
      const me = F[i], foe = F[1 - i], s = me.s;
      const heroDamage = (s.damage / (1 + s.damagePct) + me.buffD) * (1 + s.damagePct);
      // Buffs running out.
      for (const bf of me.buffs.filter((x) => x.until === k)) {
        me.buffD -= bf.d;
        me.maxHp -= bf.h;
        me.hp = Math.min(me.hp, me.maxHp);
      }
      me.buffs = me.buffs.filter((x) => x.until > k);
      // Weapon: a swing starts every interval; the hit lands after the windup and the projectile's flight.
      if (k === me.nextSwing) {
        me.pendingHits.push(k + Math.max(1, ticks((s.weapon?.windup ?? 0.6) + (s.weapon?.flight ?? 0))));
        me.nextSwing += ticks(s.interval);
      }
      for (const at of me.pendingHits.filter((x) => x === k)) {
        const hits = rnd() < s.doubleChance ? 2 : 1;
        const fifth = ++me.attacks % 5 === 0 ? 1 + s.fifthHit : 1;
        for (let h = 0; h < hits; h++) {
          if (rnd() < foe.s.blockChance) { if (trace) events.push({ to: (1 - i) as 0 | 1, amount: 0, kind: 'block' }); continue; }
          const crit = rnd() < s.critChance ? 1 + s.critDamage : 1;
          const d = heroDamage * (1 + s.weaponPct) * crit * fifth;
          dmgTo[1 - i] += d;
          if (trace) events.push({ to: (1 - i) as 0 | 1, amount: d, kind: crit > 1 ? 'crit' : 'hit' });
          me.dealt.weapon += d;
          me.hp = Math.min(me.maxHp, me.hp + d * s.lifesteal);
        }
        void at;
      }
      me.pendingHits = me.pendingHits.filter((x) => x > k);
      // Skills: first cast at 4 s; buffs and the drone start their cooldown when they end.
      s.skills.forEach((sk, j) => {
        if (me.skillNext[j] !== k) return;
        const cd = sk.skill.cooldown * (1 - s.skillCooldown);
        const skillMult = (1 + s.damagePct) * (1 + s.skillDamagePct);
        if (sk.skill.kind === 'damage') {
          const d = sk.damage * skillMult * sk.skill.oneTarget;
          dmgTo[1 - i] += d;
          if (trace) events.push({ to: (1 - i) as 0 | 1, amount: d, kind: 'skill' });
          me.dealt.skills += d;
          me.skillNext[j] = k + Math.max(1, ticks(cd));
        } else if (sk.skill.kind === 'summon') {
          me.summons.push({ until: k + ticks(sk.skill.duration), next: k, dmg: sk.damage * skillMult });
          me.skillNext[j] = k + ticks(sk.skill.duration) + Math.max(1, ticks(cd));
        } else {
          const h = sk.health * (1 + s.healthPct) * mult;
          me.buffs.push({ until: k + ticks(sk.skill.duration), d: sk.damage, h });
          me.buffD += sk.damage;
          me.maxHp += h;
          me.hp += h;
          if (sk.skill.healsOnCast) me.hp = Math.min(me.maxHp, me.hp + h);
          me.skillNext[j] = k + ticks(sk.skill.duration) + Math.max(1, ticks(cd));
        }
      });
      // The drone: one shot a second while it is out (our assumption).
      for (const sm of me.summons) {
        if (sm.next === k && k < sm.until) {
          dmgTo[1 - i] += sm.dmg;
          me.dealt.skills += sm.dmg;
          if (trace) events.push({ to: (1 - i) as 0 | 1, amount: sm.dmg, kind: 'skill' });
          sm.next = k + ticks(1);
        }
      }
      me.summons = me.summons.filter((x) => x.until > k);
      // Health Regen heals from normal max Health, not the Arena's.
      if (s.regen > 0 && k > 0 && k % regenEvery === 0) me.hp = Math.min(me.maxHp, me.hp + s.health * s.regen);
    }
    F[0].hp -= dmgTo[0];
    F[1].hp -= dmgTo[1];
    if (trace && (events.length || F[0].hp !== hpBefore[0] || F[1].hp !== hpBefore[1] || k === 0)) {
      trace.push({ t: k * TICK, hp: [Math.max(0, F[0].hp / F[0].maxHp), Math.max(0, F[1].hp / F[1].maxHp)], hits: events });
    }
    const dead = [F[0].hp <= 0, F[1].hp <= 0];
    if (dead[0] || dead[1]) {
      return {
        winner: dead[0] && dead[1] ? null : dead[0] ? 1 : 0, time: k * TICK, ko: true,
        hpLeft: [Math.max(0, F[0].hp / F[0].maxHp), Math.max(0, F[1].hp / F[1].maxHp)], dealt: [F[0].dealt, F[1].dealt],
      };
    }
  }
  const p = [F[0].hp / F[0].maxHp, F[1].hp / F[1].maxHp] as [number, number];
  return { winner: Math.abs(p[0] - p[1]) < 1e-9 ? null : p[0] > p[1] ? 0 : 1, time: seconds, ko: false, hpLeft: p, dealt: [F[0].dealt, F[1].dealt] };
}

/** Many fights with different luck. */
export function simulate(a: Stats, b: Stats, fights = 300): SimSummary {
  const out: SimSummary = {
    fights, wins: [0, 0], draws: 0, avgTime: 0, koShare: 0, avgHpLeft: [0, 0],
    dps: [{ weapon: 0, skills: 0 }, { weapon: 0, skills: 0 }], hpMultiplier: Math.max(arenaMultiplier(a), arenaMultiplier(b)),
  };
  let time = 0;
  for (let n = 0; n < fights; n++) {
    const r = fight(a, b, 1000 + n * 7919);
    if (r.winner === null) out.draws++; else out.wins[r.winner]++;
    out.avgTime += r.time / fights;
    out.koShare += (r.ko ? 1 : 0) / fights;
    out.avgHpLeft[0] += r.hpLeft[0] / fights;
    out.avgHpLeft[1] += r.hpLeft[1] / fights;
    for (const i of [0, 1]) {
      out.dps[i].weapon += r.dealt[i].weapon;
      out.dps[i].skills += r.dealt[i].skills;
    }
    time += Math.max(TICK, r.time);
  }
  for (const i of [0, 1]) {
    out.dps[i].weapon /= time;
    out.dps[i].skills /= time;
  }
  return out;
}
