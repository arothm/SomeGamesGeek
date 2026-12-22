// Builds the Age of Empires II: DE section's data and icons from a local install (your own game files).
//
//   node scripts/extract-aoe2.mjs --data     src/games/aoe2de/data/*.json   (npm run data:aoe2)
//   node scripts/extract-aoe2.mjs --icons    public/img/aoe2de/**.webp      (npm run icons:aoe2)
//   [--game="D:/SteamLibrary/steamapps/common/AoE2DE"] [--force]
//
// Where things come from: empires2_x2_p1.dat has every stat, cost, attack and technology effect;
// CivTechTrees/*.json says which civ gets what and in which age; the English string table has the names,
// help texts and civ bonuses. Only the ranked game's civs ("base" era) are kept.
// The two steps share this file because the data decides which icons are needed: run --data first.
import fs from 'node:fs';
import path from 'node:path';
import { buildAoe2Data } from './lib/aoe2-data.mjs';
import { writeAoe2Icons } from './lib/aoe2-icons.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=');
const has = (k) => process.argv.includes(`--${k}`);
const game = (arg('game') ?? 'D:/SteamLibrary/steamapps/common/AoE2DE').replace(/\\/g, '/').replace(/\/$/, '');
if (!fs.existsSync(`${game}/resources/_common/dat/empires2_x2_p1.dat`)) {
  console.error(`Game data not found in ${game}\nPass --game="<path to AoE2DE>"`);
  process.exit(1);
}
const out = 'src/games/aoe2de/data';
const pictures = 'scripts/.cache/aoe2/pictures.json'; // which game icon each entry uses, handed from one step to the other
const both = !has('data') && !has('icons');

if (has('data') || both) {
  const { files, icons, corrections } = buildAoe2Data(game);
  fs.mkdirSync(out, { recursive: true });
  for (const [name, rows] of Object.entries(files)) {
    // One record per line keeps the diffs of a game patch readable.
    fs.writeFileSync(path.join(out, name), Array.isArray(rows) ? `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]\n` : JSON.stringify(rows, null, 1) + '\n');
  }
  fs.mkdirSync(path.dirname(pictures), { recursive: true });
  fs.writeFileSync(pictures, JSON.stringify(icons));
  console.log('Data:', Object.entries(files['meta.json'].counts).map(([k, v]) => `${v} ${k}`).join(', '));
  if (corrections.length) console.log(`The .dat overrules the tech tree files on ${corrections.length} techs: ${corrections.join('; ')}`);
}
if (has('icons') || both) {
  if (!fs.existsSync(pictures)) { console.error('Run with --data first.'); process.exit(1); }
  await writeAoe2Icons({ game, icons: JSON.parse(fs.readFileSync(pictures, 'utf8')), sources: `${out}/image-sources.json`, force: has('force') });
}
