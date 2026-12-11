// Extracts Forge Master icons (items, pets, mounts, skills, skins, ages, gear slots, tech bonuses and interface
// icons such as Power and the stat arrows) from your own copy of the
// Android game and saves them as small WebP files under public/img/forgemaster/.
//
//   node scripts/extract-forgemaster-icons.mjs [--pull] [--apk=path/to/base.apk] [--python=python] [--force] [--report]
//
// --pull copies base.apk from a phone connected over USB debugging (adb) into scripts/.cache/fmgame/.
// Only the APK is copied: never the app's data folders, which hold account credentials.
// --report lists every match (site id -> game sprite).
//
// Needs Python with UnityPy (pip install UnityPy); scripts/lib/unity-sprites.py reads the Unity assets.
//
// How it matches: item icons are named after the item ("IconMedievalWeaponKatana"); the three newest ages
// number theirs per slot (IconHeroicWeapon1..6) in the order the game lists the items, apart from a few
// weapons checked by eye (NUMBERED_WEAPONS). Pet, mount and skill atlases are numbered (Pets_0…); their
// order was checked by eye against the art and is kept in the tables below, and the newest pets and mounts
// are named (Pets_StarWhale).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=');
const has = (k) => process.argv.includes(`--${k}`);
const CACHE = 'scripts/.cache/fmgame';
const APK = arg('apk') ?? `${CACHE}/base.apk`;
const PYTHON = arg('python') ?? process.env.FM_PYTHON ?? 'python';
const OUT = 'public/img/forgemaster';
const SIZE = 128;

// --- Get the APK ---------------------------------------------------------------------
if (has('pull')) {
  const adb = [path.join(process.env.LOCALAPPDATA ?? '', 'Android/Sdk/platform-tools/adb.exe'), 'adb'].find(
    (p) => p === 'adb' || fs.existsSync(p),
  );
  const env = { ...process.env, MSYS_NO_PATHCONV: '1' };
  const paths = execFileSync(adb, ['shell', 'pm', 'path', 'com.hariwn.legendofcivilizations'], { env, encoding: 'utf8' });
  const base = paths.split(/\r?\n/).map((l) => l.replace(/^package:/, '').trim()).find((p) => p.endsWith('/base.apk'));
  if (!base) throw new Error('Forge Master is not installed on the connected phone.');
  fs.mkdirSync(path.dirname(APK), { recursive: true });
  console.log('Copying base.apk from the phone…');
  execFileSync(adb, ['pull', base, APK], { env, stdio: 'inherit' });
}
if (!fs.existsSync(APK)) {
  console.error(`No APK at ${APK}. Connect your phone with USB debugging and pass --pull, or pass --apk=<base.apk>.`);
  process.exit(1);
}

// --- Export sprites ------------------------------------------------------------------
const WORK = `${CACHE}/unity`;
execFileSync(
  PYTHON,
  [
    '-I', 'scripts/lib/unity-sprites.py', APK, WORK,
    '^(Icon[A-Z]|Pets_|SkillIcons_|MountIcons_|AgeIcons_|Slots_|TechTreeIcons_\\d|arena_\\d$|fightPower$|coin$|gem$|hammer$|AscensionStar$|statUp$|statDown$|Clock$|skillTicket$|egg$|ShopResource_Hammers$)|(Hat|Head|Body|Weapon|Nose|Band)\\d?$',
  ],
  { stdio: 'inherit' },
);
const sprites = JSON.parse(fs.readFileSync(`${WORK}/sprites/index.json`, 'utf8'));
/** Base art only: the Ultra/Mega/Apex atlases are upgraded variants of the same pets, mounts and skills. */
const VARIANT = /^(Ultra|Mega|Apex)/;
const byName = new Map();
for (const s of sprites) if (!VARIANT.test(s.texture) && !byName.has(s.sprite)) byName.set(s.sprite, s);
/** Skin icons share names with the in-fight skin art, so they are looked up in their own atlas. */
const skinUi = new Map(sprites.filter((s) => s.texture === 'SkinsUiIcons').map((s) => [s.sprite, s]));

const game = JSON.parse(fs.readFileSync('src/games/forgemaster/data/game.json', 'utf8'));
const norm = (s = '') => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');

// --- Items ----------------------------------------------------------------------------
const SLOT_WORD = { weapon: 'Weapon', helmet: 'Headgear', armour: 'Armor', gloves: 'Glove', necklace: 'Neck', ring: 'Ring', shoes: 'Foot', belt: 'Belt' };
/** Items whose game sprite carries a different name than the item ("<age>:<item name>" -> sprite name ending). */
const ITEM_ALIASES = {
  '0:War Mask': 'Mask', '0:Face Paint': 'Paint',
  '1:Cuirass': 'Quirass', '1:Valor': 'Valorsigil', '1:Stompers': 'Spurredstomper', '1:Baltazar Belt': 'Beltofbaltazar',
  '2:Pirate Sword': 'Piratessword', '2:Emerald': 'Emeraldeye', '2:Trinity': 'Trinityband',
  '3:Officer Hat': 'Officershat', '3:Nut': 'Bolt',
  '4:Space Boots': 'Spaceshoes',
  '5:Double Saber': 'Dualwieldmelee', '5:Light & Shield': 'Lightswordandshield', '5:Stellarium': 'Stellariumhelm',
  '5:Adamantium': 'Adamantiumsuit', '5:Gamma Collar': 'Gammaartifactscollar',
  '6:Spearsh': 'Mentalspear', '6:Virtual Bow': 'Simulatedbow', '6:Iron Holo': 'Stalkerhelm', '6:Impulse': 'Impulsecontroller',
  '6:Crystal Amulet': 'Crystallamulet', '6:Mobius Ring': 'Mobeusring', '6:Fast Travellers': 'Fasttravelshoes',
  '7:Black Staff': 'Quantumstaff', '7:Quantum Helm': 'Entanglementhelm', '7:Sub Mask': 'Subfrequencymask',
  '7:Higgs Collar': 'Higgsnecklace', '7:Antigravity Boots': 'Antiravityboots', '7:Black Belt': 'Uncertaintybelt',
  '9:Worshipper Gloves': 'Worshipergloves',
};
/** Numbered weapon sprites whose number differs from the item's place in the list (checked by eye). */
const NUMBERED_WEAPONS = {
  'Starlight Sword': 1, 'Gravity Hammer': 2, 'Comet Bow': 3, 'Astral Spear': 4, 'Orbit Scepter': 5,
  Leafblade: 1, 'Sylvan Bow': 2, 'Thorn Sickle': 3, 'Bloom Staff': 4, 'Seedburst Mace': 5,
};
const itemIcons = Object.keys(Object.fromEntries(byName)).filter((n) => n.startsWith('Icon'));
const counters = {};
const jobs = []; // [kind, id, spriteName]
const missing = [];
for (const it of game.items) {
  const age = game.ages[it.age].name;
  const pre = 'icon' + norm(age);
  const slot = norm(SLOT_WORD[it.slot]);
  const inSlot = itemIcons.filter((n) => {
    const m = norm(n);
    return m.startsWith(pre) && m.slice(pre.length).replace(/^l/, '').startsWith(slot);
  });
  const numbered = inSlot.some((n) => new RegExp(`^${pre}l?${slot}\\d+$`).test(norm(n)));
  let sprite;
  if (numbered) {
    const key = `${it.age}:${it.slot}`;
    counters[key] = (counters[key] ?? 0) + 1;
    const n = (it.slot === 'weapon' && NUMBERED_WEAPONS[it.name]) || counters[key];
    sprite = inSlot.find((s) => norm(s) === `${pre}${slot}${n}`);
  } else {
    const end = norm(ITEM_ALIASES[`${it.age}:${it.name}`] ?? it.name);
    const hits = inSlot.filter((s) => norm(s).endsWith(end));
    if (hits.length === 1) sprite = hits[0];
  }
  if (sprite) jobs.push(['items', it.id, sprite]);
  else missing.push(`item ${it.name} (${age} ${it.slot})`);
}

// --- Pets, mounts, skills ----------------------------------------------------------
/** Pets_<n> atlas order (checked by eye). Newer pets have named sprites (Pets_StarWhale). */
const PET_ATLAS = [
  'Panda', 'Chicken', 'Serpent', 'Cerberus', 'Kitsune', 'Electry', 'Dog', 'Cat', 'Snail', 'Mouse', 'Turtle', 'Hedgehog',
  'Bear', 'Ostrich', 'Spider', 'Scorpion', 'Griffin', 'Saber Tooth', 'Unicorn', 'Tiger', 'Treant', 'Enchanted Elk',
  'Baby Dragon', 'Genie', 'Spectral Tiger',
];
const MOUNT_ATLAS = [
  'Lily Pad', 'Brown Horse', 'Dino', 'Lily Leaf', 'Brown Leaf', 'Crab', 'Turtle', 'Pig', 'Goat', 'Bike', 'Giant Bee',
  'Droid', 'Mini Dragon', 'Hover Disk', 'Hover Board',
];
const SKILL_ATLAS = [
  'Meat', 'Arrows', 'Shout', 'Berserk', 'Thorns', 'Worm', 'Buff', 'Arrow Rain', 'Cannon Barrage', 'Morale', 'Shurikens',
  'Meteorite', 'Stampede', 'Bomb', 'Lightning', 'Higher Morale', 'Strafe Run', 'Drone', 'Death Laser', 'Stomp',
  'Ghost Rush', 'Falling Blades', 'Giant Forge', 'Infinite Renewal', 'Firing Squad', 'Barrel Roll', 'Eternal Leaves',
];
const fromAtlas = (kind, list, atlas, prefix) => {
  for (const x of list) {
    const i = atlas.indexOf(x.name);
    const sprite = i >= 0 ? `${prefix}${i}` : `${prefix}${x.name.replace(/[^A-Za-z0-9]/g, '')}`;
    if (byName.has(sprite)) jobs.push([kind, x.id, sprite]);
    else missing.push(`${kind.slice(0, -1)} ${x.name}`);
  }
};
fromAtlas('pets', game.pets, PET_ATLAS, 'Pets_');
fromAtlas('mounts', game.mounts, MOUNT_ATLAS, 'MountIcons_');
fromAtlas('skills', game.skills, SKILL_ATLAS, 'SkillIcons_');

// Age icons follow the game's own age art order, which differs from the age order in the middle.
const AGE_ART = ['primitive', 'medieval', 'early-modern', 'modern', 'space', 'interstellar', 'quantum', 'multiverse', 'divine', 'underworld', 'heroic', 'infinite', 'eternal'];
for (const a of game.ages) {
  const i = AGE_ART.indexOf(a.id);
  if (i >= 0 && byName.has(`AgeIcons_${i}`)) jobs.push(['ages', a.id, `AgeIcons_${i}`]);
  else missing.push(`age ${a.name}`);
}
const SLOT_ART = ['helmet', 'armour', 'gloves', 'necklace', 'ring', 'weapon', 'shoes', 'belt'];
SLOT_ART.forEach((s, i) => byName.has(`Slots_${i}`) ? jobs.push(['slots', s, `Slots_${i}`]) : missing.push(`slot ${s}`));

// --- Interface icons: Power, currencies, stat arrows, arena leagues -------------------
const UI = {
  power: 'fightPower', coin: 'coin', gem: 'gem', hammer: 'hammer', ascension: 'AscensionStar', up: 'statUp', down: 'statDown',
  clock: 'Clock', ticket: 'skillTicket', egg: 'egg', forge: 'ShopResource_Hammers',
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`arena-${n}`, `arena_${n}`])),
};
for (const [id, sprite] of Object.entries(UI)) byName.has(sprite) ? jobs.push(['ui', id, sprite]) : missing.push(`ui ${id}`);

/** Tech tree bonus icons (TechTreeIcons_<n>, checked by eye): gear pieces with a star, pets with a paw, the mount with a horseshoe. */
const TECH_ART = {
  weapon: 14, helmet: 15, armour: 16, shoes: 17, gloves: 18, belt: 19, necklace: 20, ring: 21,
  petDamage: 40, petHealth: 41, mountDamage: 36, mountHealth: 37, skillDamage: 35, passiveDamage: 22, passiveHealth: 23,
};
for (const [id, n] of Object.entries(TECH_ART)) byName.has(`TechTreeIcons_${n}`) ? jobs.push(['tech', id, `TechTreeIcons_${n}`]) : missing.push(`tech ${id}`);

// --- Skins ------------------------------------------------------------------------------
/** Sprite name of each skin set ("<name>Hat" or "<name>Head", "<name>Body", "<name>Weapon"). */
const SET_ART = {
  'santa-set': 'Santa', 'snowboard-set': 'Ski', 'snowman-set': 'Snowman', 'leprechaun-set': 'Leprechaun', 'flower-set': 'Flowerman',
  'druid-set': 'Druid', 'bunny-set': 'Bunny', 'clown-set': 'Clown', 'millionaire-set': 'Millionair', 'fishbowl-set': 'Fishbowl',
  'eagle-set': 'Eagle', 'skater-set': 'Skater', 'cat-set': 'Cat', 'shark-set': 'Mermaid', 'mushroom-set': 'Mushroom', 'anubis-set': 'Anubis',
  'boxer-set': 'Boxer', 'shadow-set': 'Shadow', 'cube-guy-set': 'Cubeguy', 'lava-man-set': 'Lavaman', 'chef-set': 'Chef', 'king-set': 'King',
  'knight-set': 'Knight', 'demon-set': 'Demon', 'skeleton-set': 'Skeleton', 'mummy-set': 'Mummy', 'reaper-set': 'Reaper',
  'crimson-faemoth': 'Moth', 'umbral-shade': 'DarkPlanetWarrior', 'granite-warden': 'Guardian',
};
/** Skins outside the sets, by name (checked by eye). */
const LOOSE_SKINS = {
  'Red Nose': 'RudolfRedNose', 'Carrot Stick': 'SnowmanNose', 'Grandpa Hair': 'GrandpaHead', Headband: 'HeadBand', Glasses: 'NerdHat',
  'Mush Cap': 'ShroomHat', Sunglasses: 'SunglassesHat', Eyepatch: 'KittyearsHat', Balaclava: 'BalaklavaHat', 'Smiley Face': 'SamsDisarmingSmileHat',
  Mohawk: 'MohawkHat', 'Zombie Mask': 'GreenskinHat', 'Disguise Glasses': 'PartymaskHat', 'Paper Hat': 'PaperHat', 'Imp Horns': 'HornsHat',
  'Pumpkin Head': 'PumpkinHat', 'Bucket Helm': 'BucketHat', 'Vampire Fangs': 'FangsHat',
  ...Object.fromEntries(['Common', 'Rare', 'Epic', 'Legendary', 'Ultimate', 'Mythic'].map((r, i) => [`${r} Eggshell`, `EggHead${i}`])),
};
const SKIN_PART = { helmet: ['Hat', 'Head'], armour: ['Body'], weapon: ['Weapon'] };
for (const s of game.skins ?? []) {
  const base = s.set && SET_ART[s.set];
  const sprite = base ? SKIN_PART[s.slot].map((p) => base + p).find((n) => skinUi.has(n)) : LOOSE_SKINS[s.name];
  if (sprite && skinUi.has(sprite)) jobs.push(['skins', s.id, sprite, skinUi.get(sprite)]);
  else missing.push(`skin ${s.name}`);
}

// --- Write ------------------------------------------------------------------------------
const used = new Map();
for (const [, , sprite] of jobs) used.set(sprite, (used.get(sprite) ?? 0) + 1);
const twice = [...used].filter(([, n]) => n > 1).map(([s]) => s);
if (twice.length) console.warn(`Sprites used more than once: ${twice.join(', ')}`);

let written = 0;
for (const [kind, id, sprite, entry] of jobs) {
  if (has('report')) console.log(`${kind}/${id} <- ${sprite}`);
  const dest = path.join(OUT, kind, `${id}.webp`);
  if (!has('force') && fs.existsSync(dest)) continue;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  await sharp((entry ?? byName.get(sprite)).file)
    .trim({ threshold: 0 })
    .resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, withoutEnlargement: true })
    .webp({ quality: 88, alphaQuality: 90 })
    .toFile(dest);
  written++;
}
console.log(`${jobs.length} icons matched, ${written} written to ${OUT}`);

// The site shows an icon only for files listed here (anything else gets the initials fallback).
const local = fs
  .readdirSync(OUT, { recursive: true })
  .map((f) => f.toString().replace(/\\/g, '/'))
  .filter((f) => f.endsWith('.webp'))
  .map((f) => `/img/forgemaster/${f}`)
  .sort();
fs.writeFileSync('src/games/forgemaster/data/image-sources.json', JSON.stringify({ base: '', local, remote: {} }));
console.log(`Listed ${local.length} icons in src/games/forgemaster/data/image-sources.json`);
if (missing.length) {
  console.warn(`No icon for ${missing.length}:\n  ${missing.join('\n  ')}`);
  process.exitCode = 1;
}
