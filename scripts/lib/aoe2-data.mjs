// Turns the AoE II: DE game files into the site's records: civs, units, techs, buildings.
import fs from 'node:fs';
import path from 'node:path';
import { readDat, RESOURCE } from './aoe2-dat.mjs';

const IMG = '/img/aoe2de';
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
const slug = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const num = (v) => +v.toFixed(4);
const push = (map, k, v) => { if (!map.has(k)) map.set(k, []); map.get(k).push(v); };
const mostCommon = (list) => {
  const n = new Map();
  for (const x of list) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
};

// --- Names used in the output ------------------------------------------------------------------
/** Attack and armour class number -> id used in the data (display names are in data.ts). */
const CLASS = {
  1: 'infantry', 2: 'capital-ship', 3: 'pierce', 4: 'melee', 5: 'elephant', 8: 'cavalry', 11: 'building', 13: 'stone-defense',
  14: 'predator', 15: 'archer', 16: 'ship', 17: 'ram', 18: 'tree', 19: 'unique', 20: 'siege', 21: 'standard-building', 22: 'wall',
  23: 'gunpowder', 24: 'boar', 25: 'monk', 26: 'castle', 27: 'spearman', 28: 'cavalry-archer', 29: 'shock-infantry', 30: 'camel',
  32: 'condottiero', 34: 'fishing-ship', 35: 'mameluke', 36: 'hero', 37: 'heavy-siege', 38: 'skirmisher', 39: 'royal-heir',
  41: 'fire-ship', 60: 'long-range-warship',
};
const className = (c) => CLASS[c];
const PIERCE = 3, MELEE = 4;
/** Classes the game leaves unnamed: every unit carries 31, and nothing does damage to any of them. */
const unnamed = (c) => !(c in CLASS);

/** Effect attribute number -> stat name. */
const STAT = {
  0: 'hp', 1: 'los', 2: 'garrison', 5: 'speed', 10: 'reload', 11: 'accuracy', 12: 'range', 13: 'workRate', 14: 'carry', 19: 'ballistics',
  20: 'minRange', 21: 'storage', 22: 'blastRadius', 24: 'bonusResist', 59: 'charge', 60: 'chargeRate', 63: 'ignoresArmor',
  100: 'cost', 101: 'trainTime', 102: 'projectiles', 103: 'cost', 104: 'cost', 105: 'cost', 106: 'cost', 107: 'maxProjectiles',
  108: 'garrisonHeal', 109: 'regen', 110: 'pop', 118: 'reflect',
};
const COST_ATTR = { 103: 'food', 104: 'wood', 105: 'gold', 106: 'stone' };
/** Attributes that only change looks, buttons, collision or the shown copy of a number. */
const COSMETIC = new Set([3, 4, 16, 17, 23, 25, 40, 42, 43, 46, 47, 48, 49, 50, 51, 53, 57, 58, 61, 66, 71, 73, 74, 75, 76, 77, 125, 130, 158]);
/** Stats that belong to the thing you pay for, not the thing that fights. */
const COST_STATS = new Set(['cost', 'trainTime', 'pop']);
const OP = { 0: 'set', 4: 'add', 5: 'mul', 10: 'set', 14: 'add', 15: 'mul' };

/** The civ-wide multiplier on every tech's price. */
const TECH_PRICE = 85;

const AGE_TECH = { 104: 1, 101: 2, 102: 3, 103: 4 };

const PACKED_TREBUCHET = 331, TREBUCHET = 42;
/** The game id whose stats a unit fights with: a trebuchet is trained packed and fights unpacked. */
const fights = (id) => (id === PACKED_TREBUCHET ? TREBUCHET : id);
/** Second bodies some units have, by game id. */
const FORMS = {
  1759: { id: 1738, name: 'Melee mode' }, 1761: { id: 1740, name: 'Melee mode' },
  1225: { id: 1252, name: 'Dismounted' }, 1227: { id: 1253, name: 'Dismounted' },
  1974: { id: 1976, name: 'Without shield' }, 1962: { id: 1980, name: 'Barrage' },
};
/** The tech tree lists the Town Center twice: the one you start with, and the one you build (its price and build time count). */
const TOWN_CENTER = 109, BUILT_TOWN_CENTER = 621;

const TAGS = {
  infantry: 1, archer: 15, cavalry: 8, 'cavalry-archer': 28, camel: 30, elephant: 5, siege: 20, gunpowder: 23, monk: 25, naval: 16,
  spearman: 27, skirmisher: 38, 'shock-infantry': 29, ram: 17, unique: 19, hero: 36,
};
const ECONOMIC = new Set(['villager', 'trade-cart', 'trade-cog', 'fishing-ship']);

// --- Text ----------------------------------------------------------------------------------------
function loadStrings(game) {
  const map = new Map();
  for (const line of fs.readFileSync(`${game}/resources/en/strings/key-value/key-value-strings-utf8.txt`, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^(\d+)\s+"((?:[^"\\]|\\.)*)"/);
    if (m) map.set(+m[1], m[2].replace(/\\n/g, '\n').replace(/\\"/g, '"'));
  }
  return map;
}
const plain = (s = '') => s.replace(/<static_cost=(\w+),(\d+)>/g, (_, res, n) => `${n} ${res.toLowerCase()}`).replace(/<\/?[a-z]+>/gi, '').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).join('\n').trim();
const oneLine = (s) => plain(s).replace(/\s*\n\s*/g, ' ').trim();

/** The game's help text for a unit, building or tech, without its "Create X (cost)" heading, stat line and upgrade list. */
function helpText(raw = '') {
  const upgrades = raw.match(/<i>\s*Upgrades?:\s*([\s\S]*?)<i>/)?.[1];
  const body = raw.replace(/<GREY>[\s\S]*?<DEFAULT>/g, '').split('\n')
    .filter((l, i) => !(i === 0 && /<b> \(|<cost>/.test(l)) && !/<(hp|attack|armor|piercearmor|range|garrison)>/.test(l));
  return { text: plain(body.join('\n')).replace(/\n{2,}/g, '\n'), upgrades: upgrades ? oneLine(upgrades) : undefined };
}
const matchup = (text, word) => text.replace(/vs\. /g, 'vs ').match(new RegExp(`${word} vs (.+?)\\.(?:\\s|$)`, 'is'))?.[1].replace(/\s+/g, ' ');

/** The civ description the tech tree shows: focus line, bonuses, unique techs, team bonus. */
function civText(raw) {
  const blocks = raw.split(/<b>\s*(Unique Units?|Unique Techs?|Team Bonus(?:es)?)\s*:?\s*<b>\s*:?/i);
  const bullets = (s) => s.replace(/•/g, '\n•').split('\n').map((l) => l.trim()).reduce((out, l) => {
    if (!l) return out;
    if (l.startsWith('•') || !out.length) out.push(l.replace(/^•\s*/, ''));
    else out[out.length - 1] += (/\/$/.test(out[out.length - 1]) ? '' : ' ') + l; // a bonus the game wraps onto a second line
    return out;
  }, []).map(oneLine).filter(Boolean);
  const [focus, ...rest] = blocks[0].trim().split('\n');
  const out = { focus: oneLine(focus), bonuses: bullets(rest.join('\n')), teamBonus: '', techs: {} };
  for (let i = 1; i < blocks.length; i += 2) {
    if (/team/i.test(blocks[i])) out.teamBonus = bullets(blocks[i + 1]).join('; ');
    if (/techs/i.test(blocks[i])) {
      for (const l of bullets(blocks[i + 1])) {
        const m = l.match(/^(.+?)\s*\((.+)\)$/);
        if (m) out.techs[slug(m[1])] = m[2];
      }
    }
  }
  return out;
}

/** The version number inside a Windows program (its VS_FIXEDFILEINFO block). */
function fileVersion(exe) {
  if (!fs.existsSync(exe)) return undefined;
  const b = fs.readFileSync(exe);
  const p = b.indexOf(Buffer.from([0xbd, 0x04, 0xef, 0xfe]));
  if (p < 0) return undefined;
  const hi = b.readUInt32LE(p + 8), lo = b.readUInt32LE(p + 12);
  return [hi >>> 16, hi & 0xffff, lo >>> 16, lo & 0xffff].join('.');
}

export function buildAoe2Data(game) {
  const datDir = `${game}/resources/_common/dat`;
  const dat = readDat(`${datDir}/empires2_x2_p1.dat`);
  const strings = loadStrings(game);
  const text = (id) => strings.get(id);
  const help = (treeHelpId) => helpText(text(treeHelpId - 79000)); // the tech tree shows its own copy of the help, 79000 up
  /** The name on the unit itself; the tech tree's own labels are abbreviated ("E. Varangian Guard"). */
  const niceName = (id) => oneLine(text(id) ?? '').replace(/\s*\((Packed|Male|Empty|Ranged|Focus Fire)\)$/, '');
  const commands = (tech) => (tech.effect >= 0 ? dat.effects[tech.effect].commands : []);

  const list = readJson(`${datDir}/civilizations.json`).civilization_list
    .map((c, index) => ({ ...c, index })) // the list and the .dat share one order
    .filter((c) => c.era === 'base' && c.unique_unit_id)
    .map((c) => ({ ...c, id: slug(text(c.name_string_id)) }));
  const civIds = list.map((c) => c.id);
  const U = dat.civs[list[0].index].units; // unit records are the same for every ranked civ; bonuses come from techs

  // ---- Tech tree nodes, by what they are.
  // The tree files can lag a balance patch behind the .dat, so the .dat decides which techs a civ can research.
  const disabled = new Map(list.map((c) => [c.id, new Set(dat.effects[dat.civs[c.index].techTree].commands.filter((x) => x.type === 102).map((x) => x.d))]));
  /** Can a civ ever research this tech: not switched off for it, and everything it requires within reach. */
  function reachable(id, civ, depth = 0) {
    const t = dat.techs[id];
    if (id in AGE_TECH) return true;
    if (depth > 8 || disabled.get(civ.id).has(id) || (t.civ !== -1 && t.civ !== civ.index)) return false;
    const requires = t.requires.filter((x) => x >= 0);
    return requires.filter((x) => reachable(x, civ, depth + 1)).length >= Math.min(t.requireCount, requires.length);
  }
  const corrections = [];
    const nodes = { Unit: new Map(), Tech: new Map(), Building: new Map() };
  for (const c of list) {
    const tree = readJson(`${datDir}/CivTechTrees/${c.tech_tree_name}.json`);
    for (const n of [...tree.civ_techs_buildings, ...tree.civ_techs_units]) {
      const needs = (n['Prerequisite IDs'] ?? []).filter((x, i) => x > 0 && n['Prerequisite Types'][i] === 'Tech');
      let ok = n['Node Status'] !== 'NotAvailable';
      if (n['Use Type'] === 'Tech' && n['Node Type'] === 'Research' && ok !== reachable(n['Node ID'], c)) {
        ok = !ok;
        corrections.push(`${c.id} ${ok ? 'gets' : 'lacks'} ${n.Name}`);
      }
      push(nodes[n['Use Type']], n['Node ID'], {
        civ: c.id, ok, age: n['Age ID'], building: n['Building ID'],
        node: n['Node Type'], picture: n['Picture Index'], help: n['Help String ID'], needs, from: n['Link ID'], tech: n['Trigger Tech ID'],
      });
    }
  }

  /** Which civs have it, in which age most get it, and the civs that get it in another. */
  const spread = (entries) => {
    const ageOf = new Map();
    for (const e of entries.filter((x) => x.ok)) ageOf.set(e.civ, Math.min(ageOf.get(e.civ) ?? 9, e.age));
    const age = mostCommon([...ageOf.values()]);
    const other = Object.fromEntries([...ageOf].filter(([, a]) => a !== age));
    return { age, ageByCiv: Object.keys(other).length ? other : undefined, civs: civIds.filter((c) => ageOf.has(c)) };
  };

  /** Common, regional (a handful of civs) or unique. A few regional things are filed as common; almost no civ lists them. */
  const kindOf = (entries) => {
    const node = entries[0].node ?? '';
    return /^Unique/.test(node) ? 'unique' : /^Regional/.test(node) || new Set(entries.map((e) => e.civ)).size < 10 ? 'regional' : 'common';
  };
  /** Civs that lack it: everyone else for a common thing, only the civs whose tree crosses it out for a regional or unique one. */
  const without = (entries, civs) => civIds.filter((c) => !civs.includes(c) && (kindOf(entries) === 'common' || entries.some((e) => e.civ === c)));

  // ---- Which game ids make up each entry: units trained at two buildings have one id per building.
  const collect = (map) => {
    const out = new Map();
    for (const id of [...map.keys()].sort((a, b) => a - b)) {
      const name = niceName(U[id].nameId);
      if (!out.has(slug(name))) out.set(slug(name), { name, ids: [] });
      out.get(slug(name)).ids.push(id);
    }
    return out;
  };
  const unitIds = collect(nodes.Unit), buildingIds = collect(nodes.Building);
  const slugOf = (ids) => new Map([...ids].flatMap(([s, x]) => x.ids.map((id) => [id, s])));
  const unitSlug = slugOf(unitIds), buildingSlug = slugOf(buildingIds);

  // ---- Techs: the tree's own, plus the ones that upgrade a unit.
  const techSlug = new Map([...nodes.Tech.keys()].map((id) => [id, slug(niceName(dat.techs[id].nameId))]));
  const steps = new Map(); // unit game id -> every { from, tech } that turns another unit into it
  for (const t of dat.techs) {
    if (!t.researchAt.some((r) => r.unit > 0)) continue;
    for (const c of commands(t)) {
      if (c.type === 3 && unitSlug.has(c.a) && unitSlug.has(c.b) && unitSlug.get(c.a) !== unitSlug.get(c.b)) push(steps, c.b, { from: c.a, tech: t.id });
    }
  }
  // Upgrades also turn the earlier units of a line (Archer straight to Arbalester); the tech tree names the direct step.
  const upgradeOf = new Map([...steps].map(([id, all]) => {
    const node = nodes.Unit.get(id).find((e) => e.ok) ?? nodes.Unit.get(id)[0];
    return [id, all.find((x) => x.tech === node.tech && x.from === node.from) ?? all.find((x) => x.tech === node.tech) ?? all[0]];
  }));
  const upgradeTechs = new Map(); // tech game id -> units it leads to
  for (const [to, s] of upgradeOf) if (!techSlug.has(s.tech)) push(upgradeTechs, s.tech, to);
  for (const [id, tos] of upgradeTechs) techSlug.set(id, `upgrade-${unitSlug.get(tos[0])}`);

  // ---- Effects.
  const ageTech = (age) => dat.techs.find((t) => AGE_TECH[t.id] === age);
  /** A building becomes another game object as its owner ages up: the id it has in each age, [Dark, Feudal, Castle, Imperial]. */
  const agedIds = (id) => {
    const ids = [id];
    for (const age of [2, 3, 4]) ids.push(commands(ageTech(age)).findLast((c) => c.type === 3 && (c.a === id || c.a === ids.at(-1)))?.b ?? ids.at(-1));
    return ids;
  };
  // `fight` = the ids whose stats count, `pay` = the ids whose price counts.
  const units = [...unitIds].map(([id, u]) => ({ id, main: u.ids[0], fight: Array(4).fill(fights(u.ids[0])), pay: Array(4).fill(u.ids[0]) }));
  const buildings = [...buildingIds].map(([id, b]) => ({ id, main: b.ids[0], fight: agedIds(b.ids[0]), pay: agedIds(b.ids[0] === TOWN_CENTER ? BUILT_TOWN_CENTER : b.ids[0]) }));
  const groups = new Map();
  for (const u of units) push(groups, U[u.fight[0]].class, u.id);
  /** Attack and armour values carry their class in the high byte; the sign covers both parts. */
  const split = (d) => ({ cls: Math.floor(Math.abs(d) / 256), v: Math.sign(d) * (Math.abs(d) % 256) });

  /** Game commands as { op, stat, v, groups | units | buildings | techs }, and how many could not be expressed. */
  function effectsOf(cmds) {
    const found = new Map(); // change -> what it hits -> how often in each age
    let skipped = 0;
    const hits = (base, kind, id) => {
      const k = JSON.stringify(base);
      if (!found.has(k)) found.set(k, { base, units: new Map(), buildings: new Map(), techs: new Map() });
      const m = found.get(k)[kind];
      if (!m.has(id)) m.set(id, [0, 0, 0, 0]);
      return m.get(id);
    };
    for (const c of cmds) {
      if (OP[c.type]) {
        if (COSMETIC.has(c.c)) continue;
        let base;
        if (c.c === 8 || c.c === 9) {
          const { cls, v } = split(c.d);
          if (unnamed(cls)) continue;
          base = { op: OP[c.type], stat: c.c === 8 ? 'armor' : 'attack', cls: className(cls), v: OP[c.type] === 'mul' ? num(v / 100) : v };
        } else if (STAT[c.c]) base = { op: OP[c.type], stat: STAT[c.c], ...(COST_ATTR[c.c] ? { res: COST_ATTR[c.c] } : {}), v: num(c.d) };
        else { skipped++; continue; }
        if (base.stat === 'hp' && base.v < 0) continue; // removes the Huns' Houses
        for (const [kind, items] of [['units', units], ['buildings', buildings]]) {
          for (const it of items) {
            (COST_STATS.has(base.stat) ? it.pay : it.fight).forEach((id, i) => {
              if (c.a === id || (c.a === -1 && c.b === U[id].class)) hits(base, kind, it.id)[i]++;
            });
          }
        }
      } else if (c.type === 101 || c.type === 103) {
        // Tech price (b = resource) and research time; c = 0 set, 1 or -1 add, 2 multiply.
        if (!techSlug.has(c.a)) continue;
        const mode = c.type === 101 ? c.c : c.c === -1 ? 0 : c.c;
        const base = { op: { 0: 'set', 2: 'mul' }[mode] ?? 'add', stat: c.type === 101 ? 'cost' : 'time', ...(c.type === 101 ? { res: RESOURCE[c.b] } : {}), v: num(c.d) };
        hits(base, 'techs', techSlug.get(c.a)).forEach((_, i, n) => n[i]++);
      } else if (c.type === 1 && c.a === TECH_PRICE) {
        if (c.d !== 1) hits({ op: 'set', stat: 'techCost', v: num(c.d) }, 'techs', '*');
      } else if (![2, 3, 8, 12, 18, 102].includes(c.type) && c.type < 200) skipped++; // resources, spawned units, enemy-side effects
    }
    const effects = [];
    const ALWAYS = '1,2,3,4';
    for (const { base, units: us, buildings: bs, techs: ts } of found.values()) {
      if (base.stat === 'techCost') { effects.push(base); continue; }
      const times = Math.max(...[us, bs, ts].flatMap((m) => [...m.values()].flat()));
      for (let n = 1; n <= times; n++) { // the same change twice in a list applies twice
        const agesOf = (m, id) => m.get(id).flatMap((k, i) => (k >= n ? [i + 1] : [])).join();
        const pick = (m, ages) => [...m.keys()].filter((id) => agesOf(m, id) === ages);
        // Some changes reach a building only in the shape it has in one age (Persian Town Centers: +5% in the Dark Age, +10% in Feudal…).
        for (const ages of new Set([us, bs, ts].flatMap((m) => [...m.keys()].map((id) => agesOf(m, id))))) {
          if (!ages) continue;
          const hit = pick(us, ages), b = pick(bs, ages), t = pick(ts, ages);
          const whole = [...groups].filter(([, ids]) => ids.length > 2 && ids.every((id) => hit.includes(id))).map(([g]) => g).sort((x, y) => x - y);
          const rest = hit.filter((id) => !whole.some((g) => groups.get(g).includes(id)));
          effects.push({
            ...base, ...(ages !== ALWAYS ? { ages: ages.split(',').map(Number) } : {}),
            ...(whole.length ? { groups: whole } : {}), ...(rest.length ? { units: rest } : {}), ...(b.length ? { buildings: b } : {}), ...(t.length ? { techs: t } : {}),
          });
        }
      }
    }
    return { effects, skipped };
  }

  // ---- What happens on its own as a player ages up: scouts get faster, eagles and buildings stronger…
  const builtTechs = new Set(U.filter((u) => u?.type === 80 && u.tech >= 0).map((u) => u.tech));
  const isAuto = (t) => !(t.id in AGE_TECH) && !t.researchAt.some((r) => r.unit > 0 && r.time > 0);
  /** When an automatic tech fires: the age it needs and the researched techs it waits for; null = never. */
  function when(t, civ, depth = 0) {
    if (depth > 8) return null;
    if (t.requireCount === 0) return { age: 1, techs: [] };
    const met = [];
    for (const r of t.requires.filter((x) => x >= 0)) {
      const q = dat.techs[r];
      if (r in AGE_TECH) met.push({ age: AGE_TECH[r], techs: [] });
      else if (q.civ !== -1 && q.civ !== civ) continue;
      else if (builtTechs.has(r)) met.push({ age: 1, techs: [] });
      else if (isAuto(q)) { const w = when(q, civ, depth + 1); if (w) met.push(w); }
      else if (techSlug.has(r)) met.push({ age: 1, techs: [techSlug.get(r)] });
    }
    if (met.length < t.requireCount) return null;
    const use = met.sort((a, b) => a.techs.length - b.techs.length || a.age - b.age).slice(0, t.requireCount);
    return { age: Math.max(...use.map((m) => m.age)), techs: [...new Set(use.flatMap((m) => m.techs))] };
  }
  // Square brackets mark the developers' scenario and test techs; the named ones belong to other game modes.
  const everyone = dat.techs
    .filter((t) => t.civ === -1 && t.effect >= 0 && t.requireCount > 0 && isAuto(t) && !/^\[|Paphos|Antiquity|Hero Shadow|Reset|Vedic|Kshatriyas/i.test(t.key))
    .map((t) => ({ t, w: when(t, -1) })).filter((x) => x.w && !x.w.techs.length);

  const LIVE = { 0: 'hp', 1: 'los', 5: 'speed', 10: 'reload', 12: 'range', 102: 'projectiles', 107: 'maxProjectiles' };
  function applyTo(s, id, c) {
    if (![0, 4, 5].includes(c.type) || !(c.a === id || (c.a === -1 && c.b === s.class))) return;
    const change = (old, v) => (c.type === 0 ? v : c.type === 4 ? old + v : old * v);
    if (c.c === 8 || c.c === 9) {
      const m = c.c === 8 ? s.armors : s.attacks;
      const { cls, v } = split(c.d);
      m.set(cls, Math.round(change(m.get(cls) ?? 0, c.type === 5 ? v / 100 : v)));
    } else if (LIVE[c.c]) s[LIVE[c.c]] = change(s[LIVE[c.c]], c.d);
  }
  const fresh = (u) => ({ ...u, attacks: new Map(u.attacks), armors: new Map(u.armors) });
  /** A unit or building as it stands in each age with nothing researched: { 1..4: stats }. */
  function stages(id) {
    let cur = id, s = fresh(U[id]);
    const out = { 1: s };
    for (const age of [2, 3, 4]) {
      s = fresh(s);
      for (const c of [ageTech(age), ...everyone.filter((n) => n.w.age === age).map((n) => n.t)].flatMap(commands)) {
        if (c.type === 3 && (c.a === cur || c.a === id) && U[c.b]) { cur = c.b; s = fresh(U[c.b]); } else applyTo(s, cur, c);
      }
      out[age] = s;
    }
    return out;
  }

  // ---- Records.
  const price = (costs) => Object.fromEntries(costs.filter((x) => x.type in RESOURCE && x.amount > 0 && x.flag).map((x) => [RESOURCE[x.type], x.amount]));
  const isBase = (c) => c === PIERCE || c === MELEE;
  /** Attack parts: the base attack first, then the bonuses, strongest first. */
  const damage = (m) => [...m].filter(([c, v]) => v && !unnamed(c))
    .sort((a, b) => Number(isBase(b[0])) - Number(isBase(a[0])) || b[1] - a[1]).map(([c, v]) => ({ cls: className(c), v }));
  function combat(s) {
    const attacks = damage(s.attacks);
    const main = attacks[0] && /^(melee|pierce)$/.test(attacks[0].cls) ? attacks[0] : undefined;
    const second = s.projectiles > 1 && s.projectile2 >= 0 ? damage(new Map(U[s.projectile2]?.attacks)) : [];
    const frame = dat.graphics.get(s.attackGraphic)?.frameDuration ?? 0;
    const out = { hp: Math.round(s.hp) };
    if (main) { out.attack = main.v; out.attackType = main.cls; }
    out.attacks = attacks;
    out.armor = s.armors.get(MELEE) ?? 0;
    out.pierceArmor = s.armors.get(PIERCE) ?? 0;
    out.armors = Object.fromEntries([...s.armors].filter(([c]) => !unnamed(c) && !isBase(c)).map(([c, v]) => [className(c), v]));
    if (s.range > 0) out.range = num(s.range);
    if (s.minRange > 0) out.minRange = num(s.minRange);
    if (attacks.length) { out.reload = num(s.reload); out.attackDelay = num(s.frameDelay * frame); }
    if (s.projectile >= 0 && attacks.length) { out.accuracy = s.accuracy; out.projectileSpeed = num(U[s.projectile]?.speed ?? 0); }
    if (s.projectiles > 1) out.projectiles = s.projectiles;
    if (s.maxProjectiles > Math.max(1, s.projectiles)) out.maxProjectiles = s.maxProjectiles;
    if (second.length) out.extraAttacks = second;
    if (s.blastWidth > 0) { out.blastRadius = num(s.blastWidth); out.blastDamage = num(s.blastDamage); }
    if (s.maxCharge > 0) { out.charge = num(s.maxCharge); if (s.rechargeRate < 100) out.chargeRate = num(s.rechargeRate); }
    if (s.ability & 1) out.ignoresArmor = true;
    if (s.ability & 4) out.stripsArmor = true;
    if (s.speed) out.speed = num(s.speed);
    out.los = num(s.los);
    if (s.garrison > 0) out.garrison = s.garrison;
    return out;
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /** What changes in the ages after the one it arrives in. */
  function laterAges(st, from, stats = combat) {
    const out = {};
    for (let a = from + 1; a <= 4; a++) {
      const was = stats(st[a - 1]), now = stats(st[a]);
      const diff = Object.fromEntries(Object.entries(now).filter(([k, v]) => !same(v, was[k])));
      if (Object.keys(diff).length) out[a] = { ...out[a - 1], ...diff };
      else if (out[a - 1]) out[a] = out[a - 1];
    }
    return Object.keys(out).length ? out : undefined;
  }

  const unitRecords = units.map(({ id, main, fight: [fight] }) => {
    const { name, ids } = unitIds.get(id);
    const entries = ids.flatMap((g) => nodes.Unit.get(g).map((e) => ({ ...e, game: g })));
    const { age, ageByCiv, civs } = spread(entries);
    const u = U[main];
    const st = stages(fight);
    const about = help(entries[0].help);
    const places = new Map();
    for (const e of entries.filter((x) => x.ok)) push(places, buildingSlug.get(e.building), e);
    const trainedAt = [...places].map(([building, es]) => {
      const s = spread(es);
      const own = U[es[0].game].trainAt.find((t) => buildingSlug.get(t.unit) === building) ?? U[es[0].game].trainAt[0];
      return { building, age: s.age, time: own?.time ?? 0, civs: s.civs };
    }).sort((a, b) => b.civs.length - a.civs.length || (a.building === 'castle' ? -1 : 0))
      .map((p) => ({ ...p, civs: p.civs.length < civs.length ? p.civs : undefined }));
    const step = upgradeOf.get(main);
    const by = step && dat.techs[step.tech];
    const from = step && { unit: unitSlug.get(step.from), tech: techSlug.get(step.tech), cost: price(by.costs), time: by.researchAt.find((r) => r.unit > 0).time };
    const needs = [...new Set(entries.flatMap((e) => (e.ok ? e.needs : [])))].filter((t) => techSlug.has(t)).map((t) => techSlug.get(t)).filter((t) => t !== from?.tech);
    const tags = Object.entries(TAGS).filter(([, c]) => U[fight].armors.some(([x]) => x === c)).map(([t]) => t);
    if (U[fight].range > 0 && U[fight].projectile >= 0) tags.push('ranged');
    if (ECONOMIC.has(id)) tags.push('economic');
    const form = main === PACKED_TREBUCHET ? { name: 'Packed', ...combat(fresh(u)) } : FORMS[main] && { name: FORMS[main].name, ...combat(stages(FORMS[main].id)[age]) };
    return {
      id, name,
      icon: `${IMG}/units/${id}.webp`,
      kind: tags.includes('hero') ? 'hero' : kindOf(entries),
      line: id, // filled in below
      tags,
      group: U[fight].class,
      building: trainedAt[0].building,
      trainedAt,
      age, ageByCiv, civs,
      missingCivs: without(entries, civs),
      cost: price(u.costs),
      pop: u.costs.find((x) => x.type === 4)?.amount ?? 0,
      trainTime: trainedAt[0].time,
      needs: needs.length ? needs : undefined,
      upgradeFrom: from,
      upgradesTo: [],
      ...combat(st[age]),
      byAge: laterAges(st, age),
      form: form || undefined,
      description: about.text,
      strongVs: matchup(about.text, 'Strong'),
      weakVs: matchup(about.text, 'Weak'),
      upgradeNotes: about.upgrades,
      gameIds: ids,
    };
  });
  const unitRecord = new Map(unitRecords.map((u) => [u.id, u]));
  for (const u of unitRecords) if (u.upgradeFrom) unitRecord.get(u.upgradeFrom.unit).upgradesTo.push(u.id);
  /** The first unit of the upgrade chain names the line. */
  const lineOf = (u) => (u.upgradeFrom ? lineOf(unitRecord.get(u.upgradeFrom.unit)) : u.id);
  for (const u of unitRecords) u.line = lineOf(u);

  const civInfo = new Map(list.map((c) => [c.id, civText(text(c.tech_tree_description_string_id))]));

  const techRecords = [...techSlug].map(([gameId, id]) => {
    const t = dat.techs[gameId];
    const targets = upgradeTechs.get(gameId);
    // A unit upgrade belongs to the civs that have the upgraded unit.
    const entries = nodes.Tech.get(gameId) ?? targets.flatMap((u) => nodes.Unit.get(u));
    const { age, ageByCiv, civs } = spread(entries);
    const about = helpText(text(t.helpId - 79000));
    const { effects, skipped } = effectsOf(commands(t));
    const leads = unitRecords.filter((u) => u.upgradeFrom?.tech === id).map((u) => ({ from: u.upgradeFrom.unit, to: u.id }));
    const name = targets ? unitRecord.get(unitSlug.get(targets[0])).name : niceName(t.nameId);
    const requires = t.requires.filter((r) => techSlug.has(r) && !(r in AGE_TECH)).map((r) => techSlug.get(r));
    const at = [];
    for (const e of entries.filter((x) => x.ok)) at.push(buildingSlug.get(e.building));
    return {
      id, name,
      icon: targets ? `${IMG}/units/${unitSlug.get(targets[0])}.webp` : `${IMG}/techs/${id}.webp`,
      kind: gameId in AGE_TECH ? 'age' : targets ? 'upgrade' : kindOf(entries),
      building: [...new Set(at)].sort((a, b) => at.filter((x) => x === b).length - at.filter((x) => x === a).length),
      age, ageByCiv, civs,
      missingCivs: without(entries, civs),
      cost: price(t.costs),
      time: t.researchAt.find((r) => r.unit > 0)?.time ?? 0,
      requires: requires.length ? requires : undefined,
      effect: oneLine(about.text) || (civs.length === 1 && civInfo.get(civs[0]).techs[slug(name)]) || leads.map((s) => `Upgrades ${unitRecord.get(s.from).name} to ${unitRecord.get(s.to).name}.`).join(' '),
      unitUpgrades: leads.length ? leads : undefined,
      effects,
      partial: skipped || (!effects.length && !targets && !leads.length && commands(t).some((c) => c.type in OP)) ? true : undefined,
      gameId,
    };
  });

  const buildingRecords = buildings.map(({ id, main, pay: [pay] }) => {
    const { name, ids } = buildingIds.get(id);
    const entries = ids.flatMap((g) => nodes.Building.get(g));
    const { age, ageByCiv, civs } = spread(entries);
    const st = stages(main);
    const about = help(entries[0].help);
    // A tower or wall upgrade (Guard Tower, Keep…) is reached through a tech.
    const via = dat.techs.find((t) => techSlug.has(t.id) && !(t.id in AGE_TECH) && commands(t).some((c) => c.type === 3 && c.b === main && buildingSlug.has(c.a)));
    const from = via && commands(via).find((c) => c.type === 3 && c.b === main && buildingSlug.has(c.a));
    return {
      id, name,
      icon: `${IMG}/buildings/${id}.webp`,
      kind: kindOf(entries),
      age, ageByCiv, civs,
      missingCivs: without(entries, civs),
      cost: price(U[pay].costs),
      buildTime: U[pay].trainAt[0]?.time ?? 0,
      upgradeFrom: from ? { building: buildingSlug.get(from.a), tech: techSlug.get(via.id) } : undefined,
      ...combat(st[age]),
      byAge: laterAges(st, age),
      trains: unitRecords.filter((r) => r.trainedAt.some((t) => t.building === id)).map((r) => r.id),
      researches: techRecords.filter((r) => r.building.includes(id)).map((r) => r.id),
      description: about.text,
      gameId: main,
    };
  });

  // ---- Civs.
  /** The civ's automatic techs that really apply: some bonuses switch others off as soon as they fire. */
  const automatic = (index) => {
    const own = dat.techs.filter((t) => t.civ === index && isAuto(t)).map((t) => ({ t, w: when(t, index) })).filter((x) => x.w);
    const switches = [...dat.effects[dat.civs[index].techTree].commands, ...own.filter((x) => !x.w.techs.length).flatMap((x) => commands(x.t))];
    const off = new Set(switches.filter((c) => c.type === 102).map((c) => c.d));
    return own.filter((x) => !off.has(x.t.id));
  };
  const civRecords = list.map((c) => {
    const info = civInfo.get(c.id);
    const mine = (r) => r.civs.includes(c.id);
    const missing = (records) => records.filter((r) => r.missingCivs.includes(c.id)).map((r) => r.id);
    const bonusEffects = [];
    const civ = dat.civs[c.index];
    const always = effectsOf(dat.effects[civ.techTree].commands).effects;
    if (always.length) bonusEffects.push({ age: 1, effects: always });
    for (const { t, w } of automatic(c.index)) {
      const { effects } = effectsOf(commands(t));
      // Bonuses per garrisoned relic are a chain of techs the game fires as relics come in.
      const relic = +t.key.match(/Relic \+1 .*(\d)$/)?.[1] || undefined;
      if (effects.length) bonusEffects.push({ age: relic ? 3 : w.age, techs: w.techs.length ? w.techs : undefined, relic, effects });
    }
    const special = unitRecords.filter((u) => mine(u) && (u.kind === 'unique' || u.kind === 'hero'));
    return {
      id: c.id,
      name: text(c.name_string_id),
      emblem: `${IMG}/civs/${c.id}.webp`,
      ornament: `${IMG}/ornaments/${c.id}.webp`,
      focus: info.focus,
      bonuses: info.bonuses,
      teamBonus: info.teamBonus,
      uniqueUnits: special.filter((u) => !special.some((s) => s.id === u.upgradeFrom?.unit)).map((u) => u.id),
      regionalUnits: unitRecords.filter((u) => mine(u) && u.kind === 'regional').map((u) => u.id),
      uniqueTechs: techRecords.filter((t) => t.kind === 'unique' && mine(t)).sort((a, b) => a.age - b.age)
        .map((t) => ({ id: t.id, name: t.name, icon: t.icon, effect: info.techs[slug(t.name)] ?? t.effect, age: t.age, cost: t.cost, time: t.time })),
      uniqueBuildings: buildingRecords.filter((b) => mine(b) && b.kind !== 'common').map((b) => b.id),
      units: unitRecords.filter(mine).map((u) => u.id),
      missingUnits: missing(unitRecords),
      techs: techRecords.filter((t) => mine(t) && t.kind !== 'upgrade').map((t) => t.id),
      missingTechs: missing(techRecords.filter((t) => t.kind !== 'upgrade')),
      buildings: buildingRecords.filter(mine).map((b) => b.id),
      missingBuildings: missing(buildingRecords),
      bonusEffects: bonusEffects.sort((a, b) => a.age - b.age),
      teamBonusEffects: civ.teamBonus >= 0 ? effectsOf(dat.effects[civ.teamBonus].commands).effects : [],
    };
  });

  // ---- Which game picture each entry uses.
  const DEFAULT_PICTURE = { monk: 33, 'trade-cart': 34 }; // these two are drawn differently per civ
  const icons = {
    units: Object.fromEntries(units.map((u) => [u.id, DEFAULT_PICTURE[u.id] ?? nodes.Unit.get(u.main)[0].picture])),
    techs: Object.fromEntries([...nodes.Tech].map(([g, e]) => [techSlug.get(g), e[0].picture])),
    buildings: Object.fromEntries(buildings.map((b) => [b.id, nodes.Building.get(b.main)[0].picture])),
    civs: Object.fromEntries(list.map((c) => [c.id, { shield: path.basename(c.tech_tree_image_path), ornament: path.basename(c.emblem_image_path) }])),
  };

  const byName = (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
  const manifest = path.resolve(game, '../../appmanifest_813780.acf');
  const plainTechs = techRecords.filter((t) => t.kind !== 'upgrade');
  return {
    icons,
    corrections,
    files: {
      'civs.json': civRecords.sort(byName),
      'units.json': unitRecords.sort(byName),
      'techs.json': techRecords.sort(byName),
      'buildings.json': buildingRecords.sort(byName),
      'meta.json': {
        build: fileVersion(`${game}/AoE2DE_s.exe`),
        steamBuild: fs.existsSync(manifest) ? fs.readFileSync(manifest, 'utf8').match(/"buildid"\s+"(\d+)"/)?.[1] : undefined,
        dataVersion: dat.version,
        dataDate: fs.statSync(`${datDir}/empires2_x2_p1.dat`).mtime.toISOString().slice(0, 10),
        extracted: new Date().toISOString().slice(0, 10),
        counts: {
          civs: civRecords.length, units: unitRecords.length, unitLines: new Set(unitRecords.map((u) => u.line)).size,
          techs: plainTechs.length, unitUpgrades: techRecords.length - plainTechs.length, buildings: buildingRecords.length,
        },
      },
    },
  };
}
