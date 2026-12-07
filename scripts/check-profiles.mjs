// Validates the curated civ profiles against the scraped data:
// every unit id must exist (and belong to the civ), every card name must exist in the civ's deck.
//
//   npm run check:aoe3
import fs from 'node:fs';
import { PROFILES } from '../src/games/aoe3de/profiles.ts';

const read = (f) => JSON.parse(fs.readFileSync(`src/games/aoe3de/data/${f}`, 'utf8'));
const units = new Map(read('units.json').map((u) => [u.id, u]));
const cards = read('cards.json');
const civs = new Set(read('civs.json').map((c) => c.id));

const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
let problems = 0;
for (const p of PROFILES) {
  if (!civs.has(p.id)) { console.log(`✗ unknown civ ${p.id}`); problems++; continue; }
  for (const id of new Set([...p.army.age2, ...p.army.age3, ...p.army.late])) {
    const u = units.get(id);
    if (!u) { console.log(`✗ ${p.id}: unknown unit "${id}"`); problems++; }
    else if (!u.civs.includes(p.id)) console.log(`  (note) ${p.id}: "${id}" not in its tech tree (card/mercenary unit?)`);
  }
  // A unit listed for an age must be available to this civ by then (per the wiki infobox age).
  const AGES = ['Exploration', 'Commerce', 'Fortress', 'Industrial', 'Imperial'];
  for (const [list, max, label] of [[p.army.age2, 2, 'Commerce'], [p.army.age3, 3, 'Fortress']]) {
    for (const id of list) {
      const u = units.get(id);
      const age = u?.ageByCiv?.[p.id] ?? u?.age;
      const n = AGES.findIndex((a) => age?.startsWith(a)) + 1;
      if (n > max) { console.log(`✗ ${p.id}: "${id}" listed for the ${label} Age but the wiki says ${age}`); problems++; }
    }
  }
  const names = new Map(cards[p.id].map((c) => [norm(c.name), c.name]));
  for (const name of [...p.deck.core, ...p.deck.aggro, ...p.deck.eco]) {
    if (names.has(norm(name))) continue;
    problems++;
    const words = norm(name).slice(0, 6);
    const near = [...names.values()].filter((n) => norm(n).includes(words) || name.split(' ').some((w) => w.length > 4 && n.includes(w))).slice(0, 5);
    console.log(`✗ ${p.id}: card "${name}" not found${near.length ? ` — did you mean: ${near.join(' | ')}` : ''}`);
  }
}
console.log(problems ? `\n${problems} problem(s).` : 'All profiles valid.');
process.exitCode = problems ? 1 : 0;
