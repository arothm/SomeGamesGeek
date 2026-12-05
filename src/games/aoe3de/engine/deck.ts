import { cardsByCiv } from '../cards';
import type { CivProfile, Opening } from '../profiles';
import type { Card, Unit } from '../types';

export interface DeckCard { card: Card; key: boolean; why: string }
export interface Deck { byAge: Record<1 | 2 | 3 | 4, DeckCard[]>; size: number }

const QUOTAS: Record<Opening, Record<1 | 2 | 3 | 4, number>> = {
  rush: { 1: 5, 2: 9, 3: 7, 4: 4 },
  raid: { 1: 5, 2: 9, 3: 7, 4: 4 },
  'semi-ff': { 1: 5, 2: 7, 3: 8, 4: 5 },
  ff: { 1: 6, 2: 6, 3: 8, 4: 5 },
  boom: { 1: 7, 2: 6, 3: 7, 4: 5 },
};

const NAVAL = /galleon|frigate|caravel|monitor|fishing|ship|fleet|armada|privateer|fluyt|junk|atakebune|fune|canoe|dhow|xebec|galley|sloop|steamer|ironclad|galleass|whal|admiralty|schooner|dock|harbor|naval|marines|nantucket|tekkousen|raft|carrack|sleighride|offshore|coastal|cannon boat|gunboat|east indiamen|bombay/i;
const ECO = /settler|villager|merchant|coureur|y[öo]r[üu]k|wagon|mill|plantation|estate|market|hunt|fur|lumber|silver|mint|crates|cords|shrine|paddy|farm|gather|food|wood|coin|influence|refugee|immigrant|karma|kami|bank|torp|folwark|hacienda|trade|cattle|sheep|cow|pig|llama|bison|elk|distributivism|reform|economic|capitalism|colbertism|textile|refrigeration/i;
const AGE_UP_CARD = /^(Northwest Passage|Navigator|Polar Explorer|Conquistador|Agha|Stadhouder|Buergermeister|Duelist|Bailiff|Rigskansler|Grand Hetman|Comandante|Sheriff)$/i;

const singular = (s: string) => s.toLowerCase().replace(/(ies)$/, 'y').replace(/(es|s)$/, '');

function mentionsUnit(card: Card, u: Unit) {
  const text = (card.name + ' ' + card.description).toLowerCase();
  const n = singular(u.name);
  return text.includes(n) || text.includes(u.name.toLowerCase());
}

function scoreCard(card: Card, army: Unit[], opening: Opening): { score: number; why: string } {
  if (NAVAL.test(card.name) || NAVAL.test(card.description)) return { score: -100, why: '' };
  const text = card.name + ' ' + card.description;
  let score = 0;
  let why = '';
  const shipped = army.find((u) => /deliver|ships|arrive/i.test(card.description) && mentionsUnit(card, u));
  if (shipped) {
    score += 6;
    why = `Ships ${shipped.name}s for your army`;
  } else {
    const upgraded = army.find((u) => mentionsUnit(card, u) || new RegExp(`\\b(${u.types.join('|')})\\b`, 'i').test(card.description));
    if (upgraded && /hitpoints|attack|damage|combat|range|speed|cost/i.test(text)) {
      score += 4;
      why = `Upgrades your ${upgraded.name}s`;
    }
  }
  const merc = /^Hire |Allies$|Mercenar|Contract |Recruit /i.test(card.name);
  const eco = ECO.test(card.name) || /gather|villager|settler|resource|trickle|livestock|fatten|crates? of|cords of|chests of/i.test(card.description);
  if (!why && !merc && eco) {
    score += opening === 'ff' || opening === 'boom' ? 3.5 : 2.5;
    why = 'Economy';
  }
  if (merc) score -= 1.5;
  if (/Spies|Agents|Assassins|Theaters|Ransom|Surgeons|Balloon/i.test(card.name)) score -= 2;
  if (/Fort$|Frontier|Fortifications|Walls|Town Militia|City Defense/i.test(card.name)) score -= 1;
  return { score, why };
}

/**
 * Builds a 25-card deck: the civ's curated key cards for the chosen opening first,
 * then the best-scoring remaining cards (shipments and upgrades for your army, economy) per age.
 */
export function buildDeck(profile: CivProfile, opening: Opening, army: Unit[]): Deck {
  const all = (cardsByCiv[profile.id] ?? []).filter((c) => c.age && c.age >= 1);
  const byName = new Map(all.map((c) => [c.name.toLowerCase(), c]));
  const aggressive = opening === 'rush' || opening === 'raid' || opening === 'semi-ff';
  const keyNames = [...profile.deck.core, ...(aggressive ? profile.deck.aggro : profile.deck.eco)];
  if (opening === 'semi-ff') keyNames.push(...profile.deck.eco.slice(0, 3));

  const quotas = QUOTAS[opening];
  const byAge: Deck['byAge'] = { 1: [], 2: [], 3: [], 4: [] };
  const used = new Set<string>();
  const bucket = (c: Card) => Math.min(4, c.age ?? 1) as 1 | 2 | 3 | 4;

  for (const n of keyNames) {
    const c = byName.get(n.toLowerCase());
    if (!c || used.has(c.id)) continue;
    used.add(c.id);
    const s = scoreCard(c, army, opening);
    byAge[bucket(c)].push({ card: c, key: true, why: s.why || 'Key card for this civ' });
  }
  // Age-up politician cards are usually sent first.
  for (const c of all) {
    if (!used.has(c.id) && c.age === 1 && AGE_UP_CARD.test(c.name) && byAge[1].length < quotas[1]) {
      used.add(c.id);
      byAge[1].push({ card: c, key: false, why: 'Strong first shipment' });
    }
  }
  const ranked = all
    .filter((c) => !used.has(c.id))
    .map((c) => ({ c, ...scoreCard(c, army, opening) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  // Don't fill the deck with five shipments of the same unit.
  const shipCount = new Map<string, number>();
  for (const l of Object.values(byAge)) for (const d of l) if (d.why.startsWith('Ships')) shipCount.set(d.why, (shipCount.get(d.why) ?? 0) + 1);
  const tooMany = (why: string) => why.startsWith('Ships') && (shipCount.get(why) ?? 0) >= 3;
  const take = (why: string) => why.startsWith('Ships') && shipCount.set(why, (shipCount.get(why) ?? 0) + 1);
  for (const age of [1, 2, 3, 4] as const) {
    for (const r of ranked) {
      if (byAge[age].length >= quotas[age]) break;
      if (bucket(r.c) !== age || used.has(r.c.id) || tooMany(r.why)) continue;
      take(r.why);
      used.add(r.c.id);
      byAge[age].push({ card: r.c, key: false, why: r.why });
    }
  }
  // Top up to 25 with whatever scores best, regardless of age.
  let size = Object.values(byAge).reduce((a, l) => a + l.length, 0);
  for (const r of ranked) {
    if (size >= 25) break;
    if (used.has(r.c.id) || tooMany(r.why)) continue;
    take(r.why);
    used.add(r.c.id);
    byAge[bucket(r.c)].push({ card: r.c, key: false, why: r.why });
    size++;
  }
  return { byAge, size };
}
