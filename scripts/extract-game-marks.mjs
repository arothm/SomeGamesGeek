// Saves each game's own app icon as public/img/marks/<game id>.webp, for the header and the Game menu.
//
//   node scripts/extract-game-marks.mjs [--aoe3="D:/SteamLibrary/steamapps/common/AoE3DE"]
//        [--aoe4="D:/SteamLibrary/steamapps/common/Age of Empires IV"] [--forgemaster-apk=scripts/.cache/fmgame/base.apk]
//
// Sources: the AoE III and AoE IV icons come from the games' .exe files (your own installs), Forge Master's from
// its APK (see extract-forgemaster-icons.mjs --pull), Wild Rift's from the League of Legends wiki, which already
// serves the Wild Rift section's images. A game whose source is missing keeps its text mark.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { readExeIcon } from './lib/pe-icon.mjs';
import { createWiki, UA } from './lib/wiki.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=') ?? d;
const OUT = 'public/img/marks';
const SIZE = 96;
fs.mkdirSync(OUT, { recursive: true });

const save = async (id, input) => {
  await sharp(input)
    .resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: 90, alphaQuality: 95 })
    .toFile(`${OUT}/${id}.webp`);
  console.log(`  ${id}.webp`);
};
const tryIt = async (id, fn) => {
  try {
    await fn();
  } catch (e) {
    console.warn(`  ${id}: skipped (${e.message})`);
  }
};

console.log('Saving game icons…');
for (const [id, exe] of [
  ['aoe3de', `${arg('aoe3', 'D:/SteamLibrary/steamapps/common/AoE3DE')}/AoE3DE_s.exe`],
  ['aoe2de', `${arg('aoe2', 'D:/SteamLibrary/steamapps/common/AoE2DE')}/AoE2DE_s.exe`],
  ['aoe4', `${arg('aoe4', 'D:/SteamLibrary/steamapps/common/Age of Empires IV')}/RelicCardinal.exe`],
]) {
  await tryIt(id, async () => {
    const icon = readExeIcon(exe);
    if (!icon.png) throw new Error('icon is not a PNG');
    await save(id, icon.png);
  });
}

await tryIt('forgemaster', async () => {
  const apk = arg('forgemaster-apk', 'scripts/.cache/fmgame/base.apk');
  if (!fs.existsSync(apk)) throw new Error(`no APK at ${apk}`);
  // Android launcher icon: transparent foreground layer at the highest density.
  const png = execFileSync(
    arg('python', process.env.FM_PYTHON ?? 'python'),
    ['-I', '-c', 'import sys,zipfile; sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read("res/mipmap-xxxhdpi-v4/ic_launcher_foreground.png"))', apk],
    { maxBuffer: 1 << 24 },
  );
  // The adaptive-icon foreground has a wide safe-zone margin: trim it so the art fills the mark.
  await save('forgemaster', await sharp(png).trim().toBuffer());
});

await tryIt('wildrift', async () => {
  const wiki = createWiki('https://wiki.leagueoflegends.com/en-us/api.php', 'scripts/.cache/lolwiki');
  const url = (await wiki.getImageUrls(['Wild Rift icon.png'], 256)).get('Wild Rift icon.png');
  if (!url) throw new Error('not on the wiki');
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  // Rounded corners, like the app icon on a phone.
  const r = SIZE * 0.22;
  const mask = Buffer.from(`<svg width="${SIZE}" height="${SIZE}"><rect width="${SIZE}" height="${SIZE}" rx="${r}" ry="${r}"/></svg>`);
  const img = await sharp(Buffer.from(await res.arrayBuffer())).resize(SIZE, SIZE).png().toBuffer();
  await save('wildrift', await sharp(img).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer());
});
