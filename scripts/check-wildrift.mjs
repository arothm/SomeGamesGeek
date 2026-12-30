// Checks the Wild Rift champions as the site shows them (both sources merged): npm run check:wildrift
// Run it after every scrape. A champion without abilities gives no error on the page, only an empty tab.
import { createServer } from 'vite';

const vite = await createServer({ configFile: false, server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
const { champions } = await vite.ssrLoadModule('/src/games/wildrift/data.ts');
await vite.close();

const problems = [];
for (const c of champions) {
  const bad = (m) => problems.push(`${c.name}: ${m}`);
  if (c.abilities.length < 4) bad(`only ${c.abilities.length} abilities`);
  for (const a of c.abilities) {
    if (!a.name || !a.icon) bad(`ability ${a.key ?? '?'} has no name or icon`);
    if (!a.description || a.description.length < 20) bad(`${a.name} has no description`);
  }
  if (!c.icon || !c.splash) bad('no portrait or splash');
  if (!c.positions.length) bad('no lane');
  if (!(c.stats?.hp?.base ?? c.stats?.hp)) bad('no health');
}
if (champions.length < 140) problems.push(`only ${champions.length} champions`);
if (problems.length) { console.error(problems.join('\n')); console.error(`\n${problems.length} problems`); process.exit(1); }
console.log(`All ${champions.length} champions have their abilities, pictures, lanes and stats`);
process.exit(0);
