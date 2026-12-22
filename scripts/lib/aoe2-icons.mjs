// Writes the AoE II icons as WebP under public/img/aoe2de/, in the sizes the other games use.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { decodeDds } from './aoe2-dds.mjs';

const IMG = '/img/aoe2de';
/** HUD icon file -> name used on the site. */
const STATS = {
  armor: 'armor', damage: 'attack', hp: 'hp', movementSpeed: 'speed', pierceAttack: 'pierce-attack', 'range-armor': 'pierce-armor', range: 'range',
  reloadTime: 'reload', garrison: 'garrison', convert: 'convert', workrate: 'work-rate', hpRegen: 'regen', blastRadius: 'blast',
};

/**
 * Icons are see-through where the game paints the player's colour; the pixels underneath still hold the shading.
 * Paint those parts player-one blue, as the game does.
 */
function paintPlayerColour(rgba) {
  const BLUE = [38, 84, 214];
  for (let i = 0; i < rgba.length; i += 4) {
    const a = rgba[i + 3] / 255;
    if (a === 1) continue;
    const light = (0.3 * rgba[i] + 0.59 * rgba[i + 1] + 0.11 * rgba[i + 2]) / 128;
    for (let k = 0; k < 3; k++) rgba[i + k] = Math.min(255, rgba[i + k] * a + BLUE[k] * light * (1 - a));
    rgba[i + 3] = 255;
  }
}

export async function writeAoe2Icons({ game, icons, sources, force }) {
  const art = `${game}/widgetui/textures/ingame`;
  // Icon files are numbered: "017_50730.DDS", "034_fletching.DDS".
  const numbered = (dir) => new Map(fs.readdirSync(`${art}/${dir}`).filter((f) => /^\d+_.*\.dds$/i.test(f)).map((f) => [parseInt(f, 10), `${art}/${dir}/${f}`]));
  const jobs = [];
  for (const [kind, dir] of [['units', 'units'], ['techs', 'tech'], ['buildings', 'buildings']]) {
    const files = numbered(dir);
    for (const [id, n] of Object.entries(icons[kind])) jobs.push({ out: `${kind}/${id}`, src: files.get(n), size: 128 });
  }
  for (const [id, { shield, ornament }] of Object.entries(icons.civs)) {
    jobs.push({ out: `civs/${id}`, src: `${art}/icons/civ_techtree_buttons/${shield}`, size: 256 });
    // The line drawing behind a civ's tech tree; "berbers.png" is on disk as "berber.png".
    const file = [ornament, ornament.replace(/s\.png$/, '.png')].map((x) => `${art}/emblems/${x}`).find((x) => fs.existsSync(x));
    jobs.push({ out: `ornaments/${id}`, src: file, size: 450 });
  }
  for (const a of [1, 2, 3, 4]) jobs.push({ out: `ui/age-${a}`, src: `${art}/icons/age-${a}.png`, size: 96 });
  for (const r of ['food', 'wood', 'gold', 'stone']) jobs.push({ out: `ui/resource-${r}`, src: `${art}/icons/resource_${r}.png`, size: 96 });
  jobs.push({ out: 'ui/resource-pop', src: `${art}/icons/pop.png`, size: 96 });
  for (const [f, name] of Object.entries(STATS)) jobs.push({ out: `ui/stat-${name}`, src: `${art}/staticons/${f}.png`, size: 96 });

  let written = 0;
  const missing = [], local = [];
  for (const j of jobs) {
    if (!j.src || !fs.existsSync(j.src)) { missing.push(j.out); continue; }
    const web = `${IMG}/${j.out}.webp`;
    const out = path.join('public', web);
    local.push(web);
    if (!force && fs.existsSync(out)) continue;
    fs.mkdirSync(path.dirname(out), { recursive: true });
    let img;
    if (j.src.toLowerCase().endsWith('.dds')) {
      const { width, height, rgba } = decodeDds(fs.readFileSync(j.src));
      paintPlayerColour(rgba);
      img = sharp(rgba, { raw: { width, height, channels: 4 } });
    } else img = sharp(j.src);
    await img.resize({ width: j.size, height: j.size, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85, alphaQuality: 90 }).toFile(out);
    written++;
  }
  // The same shape scripts/resolve-images.mjs writes for the other games; every image here is local.
  fs.writeFileSync(sources, JSON.stringify({ base: '', local, remote: {} }) + '\n');
  console.log(`Icons: ${written} written, ${local.length - written} already present, ${missing.length} missing${missing.length ? ': ' + missing.join(', ') : ''}`);
}
