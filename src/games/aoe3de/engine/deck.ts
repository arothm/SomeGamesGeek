import { cardsByCiv, isTeamCard } from '../cards';
import { units } from '../data';
import type { CivProfile, Opening } from '../profiles';
import type { Card, Unit } from '../types';

export interface DeckCard { card: Card; key: boolean; why: string }
export interface Deck { byAge: Record<1 | 2 | 3 | 4, DeckCard[]>; size: number }
/** In a team game: each ally's civ name and army, so TEAM cards that help them rank higher. */
export interface DeckAlly { name: string; army: Unit[] }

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

const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** English plural of a unit name: Pikeman → Pikemen, Hussar → Hussars; Samurai and Yabusame stay as they are. */
export const pluralUnit = (name: string) =>
  /man$/.test(name) ? name.replace(/man$/, 'men') : /[^aeiou]y$/.test(name) ? name.replace(/y$/, 'ies') : /(s|x|ch|sh)$/.test(name) ? `${name}es` : /(ai|ame|ei)$/.test(name) ? name : `${name}s`;
const nameRe = (n: string) => `${esc(n)}|${esc(pluralUnit(n))}|${esc(n)}s`;

// Every unit name, longest first, so "Cavalry Archer" is found before the "Cavalry" type and "Ashigaru Musketeer" before "Musketeer".
const ALL_NAMES = [...new Set(units.map((u) => u.name))].sort((a, b) => b.length - a.length);
const NAMES_RE = new RegExp(`\\b(${ALL_NAMES.map(nameRe).join('|')})\\b`, 'gi');
const unitIdOfName = new Map<string, string>();
for (const u of units) for (const f of [u.name, pluralUnit(u.name), `${u.name}s`]) unitIdOfName.set(f.toLowerCase(), u.name.toLowerCase());
// Types too broad to say a card is "for" a unit.
const SKIP_TYPES = /^(land military|military|sees stealth|economic|abstractpikeman|merctype\d|affected by villager upgrades|hero|auto scout)$/i;
// Every unit type, longest first, so "Light ranged cavalry" is read as one type and not as "Cavalry".
const ALL_TYPES = [...new Set(units.flatMap((u) => u.types))].sort((a, b) => b.length - a.length);
const TYPES_RE = new RegExp(`\\b(${ALL_TYPES.map(esc).join('|')})s?\\b`, 'gi');

/**
 * Who a card's effect is for: the subject of each clause ("Cavalry get +15%…", "Pavisiers get…"), never the
 * targets after "against". Returns the unit names it names and the leftover text to test unit types on.
 */
function cardSubjects(card: Card) {
  const named = new Set<string>();
  const types = new Set<string>();
  // Cards that discount technologies name them ("New Order Infantry … cost -30%"): those aren't unit types.
  const techCard = /technolog/i.test(card.description);
  for (const clause of card.description.split(/;|\.\s/)) {
    const m = clause.match(/^(.*?)\b(gets?|costs?|now|can|are|train|have)\b/i);
    let subject = m ? m[1] : clause.split(/[+\-−]?\d/)[0];
    subject = subject.replace(/\bagainst\b.*$/i, '');
    subject = subject.replace(NAMES_RE, (hit) => { named.add(unitIdOfName.get(hit.toLowerCase()) ?? hit.toLowerCase()); return ' '; });
    if (techCard && /^costs?$/i.test(m?.[2] ?? '')) continue;
    for (const t of subject.matchAll(TYPES_RE)) types.add(t[1].toLowerCase());
  }
  return { named, types };
}

/** A shipment of this unit ("Delivers 5 Hussars", "Ships 6 Humbaracis"). */
function shipsUnit(card: Card, u: Unit) {
  if (!/deliver|ships|arrive/i.test(card.description)) return false;
  const found = new Set([...card.description.matchAll(NAMES_RE)].map((h) => unitIdOfName.get(h[0].toLowerCase()) ?? h[0].toLowerCase()));
  return found.has(u.name.toLowerCase());
}

function upgradesUnit(card: Card, u: Unit) {
  const { named, types } = cardSubjects(card);
  if (named.has(u.name.toLowerCase())) return 'name';
  if (u.types.some((t) => !SKIP_TYPES.test(t) && types.has(t.toLowerCase()))) return 'type';
  return null;
}

const STAT_TEXT = /hit ?points|attack|damage|combat|range|speed|cost|armor|resist/i;
const upgradedIn = (card: Card, army: Unit[]) =>
  army.find((u) => upgradesUnit(card, u) === 'name') ?? army.find((u) => upgradesUnit(card, u) === 'type');

function scoreCard(card: Card, army: Unit[], opening: Opening, allies: DeckAlly[] = []): { score: number; why: string } {
  if (NAVAL.test(card.name) || NAVAL.test(card.description)) return { score: -100, why: '' };
  const text = card.name + ' ' + card.description;
  let score = 0;
  let why = '';
  const shipped = army.find((u) => shipsUnit(card, u));
  if (shipped) {
    score += 6;
    why = `Ships ${pluralUnit(shipped.name)} for your army`;
  } else {
    // A card that names a unit outranks one that only matches its type.
    const upgraded = upgradedIn(card, army);
    if (upgraded && STAT_TEXT.test(text)) {
      score += 4;
      why = `Upgrades your ${pluralUnit(upgraded.name)}`;
    }
    // A TEAM card applies to your allies too.
    if (allies.length && isTeamCard(card) && STAT_TEXT.test(text)) {
      const helped = allies.map((a) => ({ a, u: upgradedIn(card, a.army) })).filter((x) => x.u);
      if (helped.length) {
        const parts = helped.map((x) => `${pluralUnit(x.u!.name)} (${x.a.name})`);
        const theirs = `your ${helped.length > 1 ? "allies'" : "ally's"} ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]}`;
        score += upgraded ? 2 : 3;
        why = upgraded ? `${why}, plus ${theirs}` : `TEAM card: upgrades ${theirs}`;
      }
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
export function buildDeck(profile: CivProfile, opening: Opening, army: Unit[], allies: DeckAlly[] = []): Deck {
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
    const s = scoreCard(c, army, opening, allies);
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
    .map((c) => ({ c, ...scoreCard(c, army, opening, allies) }))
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
