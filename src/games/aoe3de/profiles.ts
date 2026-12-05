// Curated competitive profiles for each AoE3: DE civilization.
// These are hand-written summaries of how each civ is usually played in 1v1 (supremacy),
// combined at runtime with the scraped unit stats to produce matchup advice.
// Unit ids must match units.json; card names must match cards.json (see `npm run check:aoe3`).

export type Opening = 'rush' | 'semi-ff' | 'ff' | 'boom' | 'raid';

export interface CivProfile {
  id: string;
  /** One-line identity of the civ. */
  identity: string;
  /** Military strength by phase, 1–5: [Commerce Age, Fortress Age, Industrial/Imperial]. */
  power: [number, number, number];
  /** Economic / boom potential, 1–5. */
  eco: number;
  /** Mobility & raiding potential, 1–5. */
  mobility: number;
  /** Preferred openings, best first. */
  openings: Opening[];
  /** Core military unit ids by phase. */
  army: { age2: string[]; age3: string[]; late: string[] };
  strengths: string[];
  weaknesses: string[];
  /** What this civ typically does — shown to their opponent as "what to expect". */
  gameplan: string;
  /** Tips for playing against this civ. */
  exploit: string[];
  /** Key Home City cards. `core` goes in every deck; `aggro`/`eco` by opening. */
  deck: { core: string[]; aggro: string[]; eco: string[] };
}

export const OPENINGS: Record<Opening, { name: string; summary: string }> = {
  rush: {
    name: 'Commerce Age Rush',
    summary: 'Age up quickly, ship military cards and attack before the opponent has a stable army.',
  },
  'semi-ff': {
    name: 'Semi Fast Fortress',
    summary: 'Reach Commerce Age, build a defensive core army with 1–2 military shipments, then age up to Fortress around 8–9 min.',
  },
  ff: {
    name: 'Fast Fortress',
    summary: 'Skip most of the Commerce Age, reach Fortress by ~7 min and win with stronger units and big shipments.',
  },
  boom: {
    name: 'Economic Boom',
    summary: 'Invest in villagers and eco cards, defend with the Town Center and minimal army, then out-produce.',
  },
  raid: {
    name: 'Cavalry Raids',
    summary: 'Use fast units to hit villagers on resources, forcing the opponent to garrison while you out-boom them.',
  },
};

export const PROFILES: CivProfile[] = [
  {
    id: 'british',
    identity: 'Boom civ: every Manor House spawns a Settler; Redcoat Musketeers and Life Guard Hussars.',
    power: [3, 4, 4], eco: 5, mobility: 3,
    openings: ['semi-ff', 'ff', 'rush'],
    army: { age2: ['musketeer', 'longbowman', 'hussar'], age3: ['musketeer', 'longbowman', 'hussar', 'falconet'], late: ['musketeer', 'hussar', 'dragoon', 'culverin', 'rocket'] },
    strengths: [
      'Manor Houses give free Settlers — one of the fastest villager booms in the game.',
      'Royal Guard Musketeers and Hussars are top-tier mainline units.',
      'Longbowmen out-range most Commerce Age infantry.',
    ],
    weaknesses: [
      'Manor Houses cost extra wood, so the early military is thin.',
      'Anti-heavy-infantry is weaker (archaic Longbows / Rangers instead of real Skirmishers).',
      'No light cavalry until Dragoons in the Fortress Age.',
    ],
    gameplan: 'Booms with Manor Houses, then either fast-fortresses or hits around 6–7 min with Musketeers, Longbowmen and Hussars.',
    exploit: [
      'Punish the wood-heavy Manor House start with early pressure or raids.',
      'Mass skirmishers/heavy infantry counters: Longbows struggle against artillery and cavalry.',
      'Trade aggressively before Redcoat and Life Guard upgrades come online.',
    ],
    deck: {
      core: ['3 Settlers', 'Virginia Company', '4 Settlers', 'Royal Mint', '8 Settler'],
      aggro: ['6 Musketeers', '6 Longbowmen/6 Rangers', 'Cavalry Hitpoints', 'Cavalry Damage', '8 Musketeers', '5 Hussars'],
      eco: ['Advanced Mill', '9 Musketeers', '5 Hussars', 'Yeomen/Baker Rifles', '2 Falconets', 'Cavalry Combat'],
    },
  },
  {
    id: 'dutch',
    identity: 'Coin economy with Banks; Merchants cost coin. Skirmishers, Halberdiers and Ruyters.',
    power: [2, 4, 5], eco: 4, mobility: 3,
    openings: ['ff', 'semi-ff', 'boom'],
    army: { age2: ['skirmisher', 'pikeman', 'hussar', 'ruyter'], age3: ['skirmisher', 'halberdier', 'ruyter', 'hussar', 'falconet'], late: ['skirmisher', 'halberdier', 'hussar', 'heavy-cannon'] },
    strengths: [
      'Banks give a coin trickle that scales very hard into the late game.',
      'Ruyters are cheap, durable light cavalry that answer enemy cavalry and archers.',
      'Strong Fortress Age shipments (Skirmishers, Halberdiers, Nassau Regiment).',
    ],
    weaknesses: [
      'Villager count is capped lower early and Merchants cost coin, so early eco is slow.',
      'Weak against early aggression before Banks pay off.',
      'Little anti-artillery beyond Hussars and Culverins.',
    ],
    gameplan: 'Builds Banks and usually fast-fortresses into Skirmishers, Ruyters and Halberdiers, then grinds you down with coin.',
    exploit: [
      'Pressure early — the Dutch eco is slow until Banks are up.',
      'Raid coin and Banks are hard to kill, so target their Merchants on mines.',
      'Force fights before their late-game coin advantage takes over.',
    ],
    deck: {
      core: ['3 Merchants', 'Bank of Amsterdam', 'Bank of Rotterdam', '4 Merchants', 'Bank Wagon', 'Royal Mint'],
      aggro: ['8 Pikemen', '3 Hussars', 'Infantry Attack', 'TEAM Infantry Hitpoints', '7 Skirmishers'],
      eco: ['Dutch East India Company', 'Nassau Regiment', '8 Skirmishers', '9 Ruyters', 'Infantry Combat', '8 Halberdiers'],
    },
  },
  {
    id: 'french',
    identity: 'Coureurs des Bois gather and fight better; Cuirassiers are the strongest heavy cavalry.',
    power: [3, 4, 5], eco: 4, mobility: 4,
    openings: ['semi-ff', 'rush', 'ff'],
    army: { age2: ['musketeer', 'crossbowman', 'hussar'], age3: ['skirmisher', 'cuirassier', 'musketeer', 'falconet'], late: ['skirmisher', 'cuirassier', 'dragoon', 'culverin'] },
    strengths: [
      'Coureurs des Bois gather faster than Settlers — strong economy that can also defend.',
      'Cuirassiers (with Gendarme upgrade) dominate light infantry and artillery.',
      'Balanced roster with all standard counters.',
    ],
    weaknesses: [
      'Coureurs are more expensive, so losing villagers hurts more.',
      'Cuirassiers are coin-hungry; a long war can drain the mines.',
      'Commerce Age army is standard — no unique early power spike.',
    ],
    gameplan: 'Plays a solid semi-FF or Hussar/Crossbow pressure, then transitions into Skirmishers + Cuirassiers.',
    exploit: [
      'Mass heavy infantry with pikes / halberds against Cuirassiers.',
      'Kill Coureurs on the mines — each loss is costly.',
      'Keep artillery protected; Cuirassiers will dive it.',
    ],
    deck: {
      core: ['3 Coureurs', '4 Coureurs', 'Northwest Passage', 'Royal Mint', 'Colbertism'],
      aggro: ['3 Hussars', '8 Crossbowmen', 'Hand Cavalry Hitpoints', 'TEAM Hand Cavalry Attack', 'Cent-Suisses'],
      eco: ['3 Cuirassiers', '8 Skirmishers', 'French Royal Army', 'Cavalry Combat', '2 Falconets', '5 Dragoons'],
    },
  },
  {
    id: 'germans',
    identity: 'Free Uhlans with every shipment; Settler Wagons; strong mercenary access.',
    power: [4, 4, 4], eco: 4, mobility: 5,
    openings: ['rush', 'raid', 'semi-ff'],
    army: { age2: ['uhlan', 'crossbowman', 'doppelsoldner'], age3: ['uhlan', 'skirmisher', 'war-wagon', 'doppelsoldner', 'falconet'], late: ['skirmisher', 'war-wagon', 'doppelsoldner', 'falconet'] },
    strengths: [
      'Every shipment also brings free Uhlans — a constant stream of raiding cavalry.',
      'Settler Wagons gather faster and add durable villagers.',
      'War Wagons are excellent ranged cavalry; mercenaries arrive early.',
    ],
    weaknesses: [
      'No Musketeer line — heavy infantry relies on Doppelsoldners or cards.',
      'Uhlans trade poorly into pikes and musketeers.',
      'Shipments are slow (more expensive Home City XP).',
    ],
    gameplan: 'Uhlan raids from the first shipments, Crossbow/Uhlan pressure in Age II, then War Wagons and Skirmishers.',
    exploit: [
      'Keep spear/pike infantry near your villagers to blunt Uhlan raids.',
      'Musketeers and Halberdiers trade very well into Uhlan-heavy armies.',
      'Take map control early — German shipments arrive slower than yours.',
    ],
    deck: {
      core: ['2 Settler Wagons', '3 Settler Wagons', 'Royal Mint', 'Advanced Mill'],
      aggro: ['5 Uhlans', '8 Crossbowmen/Landwehrs', 'TEAM Cavalry Attack', 'Cavalry Hitpoints', '3 Doppelsoldners'],
      eco: ['8 Skirmishers', '3 War Wagons/5 Prinz Chevaulegers', '9 Uhlans', 'Cavalry Combat', '5 Doppelsoldners', '1 Falconet'],
    },
  },
  {
    id: 'ottomans',
    identity: 'Free Villagers from the Town Center; Janissaries, Abus Guns and great artillery.',
    power: [4, 4, 4], eco: 3, mobility: 3,
    openings: ['rush', 'semi-ff', 'ff'],
    army: { age2: ['janissary', 'abus-gunner', 'deli'], age3: ['janissary', 'abus-gunner', 'sipahi', 'falconet'], late: ['janissary', 'sipahi', 'great-bombard', 'cavalry-archer'] },
    strengths: [
      'Villagers are free and auto-spawn — very resilient early economy.',
      'Janissaries are tanky heavy infantry; Abus Guns shred heavy infantry at range.',
      'Strong Fortress Age artillery (Great Bombard, Falconets).',
    ],
    weaknesses: [
      'Villager production is slower without the "Silk Road"/mosque techs.',
      'No real skirmisher — Abus Guns are fragile against cavalry.',
      'Few eco cards; the late game eco is average.',
    ],
    gameplan: 'Very often a Janissary/Abus Gun rush with Deli support around 5 min, or a semi-FF into artillery.',
    exploit: [
      'Hussar-type cavalry kills Abus Guns and artillery.',
      'Wall or stay near the Town Center against the early Janissary timing.',
      'Out-scale them: their eco falls behind boom civs later.',
    ],
    deck: {
      core: ['3 Yörüks', 'Silk Road', '5 Yörüks', 'Royal Mint'],
      aggro: ['5 Janissaries/Nizam Fusiliers', '7 Azaps', '3 Delis', 'Cebeci', 'Matrakci School'],
      eco: ['8 Janissaries/Nizam Fusiliers', '5 Sipahis', '6 Abus Gunners', '2 Falconets', 'Topçular', 'Enderun School'],
    },
  },
  {
    id: 'portuguese',
    identity: 'Extra Town Center wagons each age; Cassadores, Organ Guns and strong Dragoons.',
    power: [2, 4, 5], eco: 5, mobility: 3,
    openings: ['ff', 'boom', 'semi-ff'],
    army: { age2: ['musketeer', 'crossbowman', 'hussar'], age3: ['cassador', 'musketeer', 'dragoon', 'organ-gun'], late: ['cassador', 'dragoon', 'organ-gun', 'culverin'] },
    strengths: [
      'Free Covered Wagon every age — multiple Town Centers and massive boom.',
      'Cassadores out-range and shred heavy infantry; Organ Guns are cheap anti-infantry artillery.',
      'Royal Guard Dragoons are excellent ranged cavalry.',
    ],
    weaknesses: [
      'Weak Commerce Age military — vulnerable to early rushes.',
      'No Uhlan-style raiders; Hussars are only standard.',
      'Relies on getting to Fortress Age safely.',
    ],
    gameplan: 'Builds a second Town Center and fast-fortresses into Cassadores, Dragoons and Organ Guns.',
    exploit: [
      'Rush them — the Commerce Age army is weak and the 2nd TC is expensive.',
      'Heavy cavalry dives Cassadores and Organ Guns.',
      'Do not let the game go long unpunished: their boom snowballs.',
    ],
    deck: {
      core: ['Navigator', 'Feitorias', 'Royal Mint', 'Donatarios', 'Advanced Mill'],
      aggro: ['6 Musketeers', '8 Crossbowmen/Ordinance Riflemen', 'Gunpowder Infantry Attack', '8 Musketeers'],
      eco: ['8 Cassadores', '5 Dragoons', 'Dragoon Combat', '3 Organ Guns', 'TEAM Gunpowder Infantry Hitpoints', 'Estremoz Field Guns'],
    },
  },
  {
    id: 'russians',
    identity: 'Villagers and infantry trained in batches; cheap Strelets and Cossacks; Blockhouses.',
    power: [5, 3, 3], eco: 3, mobility: 4,
    openings: ['rush', 'raid', 'semi-ff'],
    army: { age2: ['strelet', 'cossack', 'rekrut'], age3: ['strelet', 'cossack', 'cavalry-archer', 'grenadier', 'falconet'], late: ['rekrut', 'oprichnik', 'cavalry-archer', 'grenadier'] },
    strengths: [
      'Batch training makes huge Commerce Age armies (Strelet spam).',
      'Cossacks are cheap raiding cavalry; Oprichniks burn buildings.',
      'Blockhouses act as barracks + towers for early defense.',
    ],
    weaknesses: [
      'Units are individually weak — falls off if the rush fails.',
      'Economy is slower early (batch villagers delay production).',
      'Strelets melt to cavalry and artillery.',
    ],
    gameplan: 'Strelet + Cossack rush with big batch shipments around 5 min, with Cossack raids on villagers.',
    exploit: [
      'Hussars / heavy cavalry tear through Strelet masses.',
      'Defend with Town Center fire and walls, then out-tech them in Fortress Age.',
      'Falconets and grenadiers punish clumped Strelets.',
    ],
    deck: {
      core: ['Polar Explorer', 'Royal Mint', 'Advanced Mill', 'Distributivism'],
      aggro: ['13 Streltsy', '5 Cossacks', 'New Order Regiments', 'Boyars', 'Tula Arms Foundry', '19 Streltsy'],
      eco: ['Suvorov Reforms', '6 Grenadiers', '7 Cossacks', 'Cavalry Combat', '2 Falconets', 'Strelet Combat'],
    },
  },
  {
    id: 'spanish',
    identity: 'Faster shipments; Rodeleros, Lancers and War Dogs; Missionaries heal.',
    power: [4, 4, 4], eco: 3, mobility: 4,
    openings: ['rush', 'semi-ff', 'raid'],
    army: { age2: ['rodelero', 'crossbowman', 'pikeman', 'hussar'], age3: ['rodelero', 'skirmisher', 'lancer', 'hussar', 'falconet'], late: ['musketeer', 'lancer', 'skirmisher', 'culverin'] },
    strengths: [
      'Shipments arrive faster and more often — strong early pressure.',
      'Rodeleros are excellent anti-infantry melee units; Lancers crush cavalry fights.',
      'War Dogs are great early raiders.',
    ],
    weaknesses: [
      'Fewer economic cards than other Europeans.',
      'Rodeleros are vulnerable to cavalry and artillery.',
      'Lacks a strong unique skirmisher.',
    ],
    gameplan: 'Aggressive Rodelero/Crossbow rush with frequent shipments, plus War Dog raids.',
    exploit: [
      'Cavalry beats Rodeleros and Crossbows; keep them off your villagers.',
      'Walls and Town Center fire blunt the early shipment spike.',
      'Out-boom if you survive — Spanish eco is modest.',
    ],
    deck: {
      core: ['3 Settlers', '4 Settlers', '5 Settlers', 'Royal Mint'],
      aggro: ['6 Rodeleros', '8 Pikemen', 'TEAM Hand Infantry Attack', 'Archaic Infantry Hitpoints', 'Tercio Tactics', 'Royal Decree to Claim the New World'],
      eco: ['8 Rodeleros', '5 Lancers', '5 Hussars', 'Archaic Infantry Combat', 'Cavalry Combat', '2 Falconets'],
    },
  },
  {
    id: 'swedes',
    identity: 'Torps gather nearby resources; Caroleans, Hakkapelits and Leather Cannons.',
    power: [4, 4, 4], eco: 4, mobility: 3,
    openings: ['rush', 'semi-ff', 'ff'],
    army: { age2: ['carolean', 'crossbowman', 'hussar', 'leather-cannon'], age3: ['carolean', 'hakkapelit', 'hussar', 'leather-cannon'], late: ['carolean', 'hussar', 'falconet', 'culverin'] },
    strengths: [
      'Torps give an efficient wood/food/coin economy that is hard to raid.',
      'Caroleans have a strong melee charge; Leather Cannons are Commerce Age artillery.',
      'Hakkapelits are durable ranged cavalry and mercenaries are cheaper.',
    ],
    weaknesses: [
      'No standard Skirmisher line (relies on cards / Jaegers).',
      'Torp economy requires careful building placement.',
      'Leather Cannons are fragile.',
    ],
    gameplan: 'Torp economy into a strong Carolean + Leather Cannon timing, then Hakkapelits.',
    exploit: [
      'Cavalry dives Leather Cannons and Crossbows.',
      'Skirmishers / heavy-infantry counters handle Caroleans at range.',
      'Raid Torps that are placed far from the base.',
    ],
    deck: {
      core: ['3 Settlers', 'Blueberries', 'Oxenstierna Reforms', 'Dominions'],
      aggro: ['2 Leather Cannons', '3 Hussars', 'Hand Infantry/Hand Cavalry Hitpoints', 'Cavalry Damage', 'Engelsberg Ironworks'],
      eco: ['8 Caroleans', '5 Hakkapelits', 'Platoon Fire', 'Light Gun Carriages', '5 Hussars', 'Dalecarlian Rebellion'],
    },
  },
  {
    id: 'italians',
    identity: 'Free Settler with every technology; Pavisiers, Papal units and the Basilica.',
    power: [3, 4, 5], eco: 4, mobility: 2,
    openings: ['semi-ff', 'ff', 'boom'],
    army: { age2: ['pavisier', 'musketeer', 'hussar'], age3: ['pavisier', 'musketeer', 'hussar', 'falconet'], late: ['bersagliere', 'papal-lancer', 'culverin', 'mortar'] },
    strengths: [
      'Every economic tech gives a free Settler — fast tech-driven boom.',
      'Pavisiers are tough crossbowmen; Royal Guard artillery is powerful.',
      'Basilica units and Lombards add flexible resources.',
    ],
    weaknesses: [
      'Low mobility — few fast units early.',
      'Spending on techs delays early army.',
      'Weak to raids while booming.',
    ],
    gameplan: 'Tech-boom with free Settlers, defend with Pavisiers/Musketeers and go into strong Fortress/Industrial artillery.',
    exploit: [
      'Raid with cavalry — Italians lack fast responders.',
      'Pressure before techs and Lombards pay off.',
      'Cavalry dives their artillery.',
    ],
    deck: {
      core: ['Merchant Republics', 'Florentine Football', 'Advanced Politicians', 'Monte de Pietà', 'Sienese Financers'],
      aggro: ['8 Pavisiers', '6 Musketeers', 'Infantry Hitpoints', 'TEAM Cavalry Attack'],
      eco: ['11 Pavisiers', '9 Musketeers', 'Heavy Paveses', 'Steel Bolts', '2 Falconets', 'Advanced Lombards'],
    },
  },
  {
    id: 'maltese',
    identity: 'Units gain HP with each shipment and heal when idle; Hospitallers and Fire Throwers.',
    power: [3, 4, 4], eco: 3, mobility: 2,
    openings: ['semi-ff', 'rush', 'ff'],
    army: { age2: ['sentinel', 'crossbowman', 'hospitaller', 'fire-thrower'], age3: ['sentinel', 'crossbowman', 'hospitaller', 'dragoon', 'falconet'], late: ['sentinel', 'hospitaller', 'culverin', 'falconet'] },
    strengths: [
      'Units gain hitpoints with every shipment and heal while idle.',
      'Hospitallers are elite heavy melee infantry; Sentinels are durable musketeers.',
      'Strong defensive options (Fire Towers, Wall Guns, Fixed Guns).',
    ],
    weaknesses: [
      'Slow, low-mobility army.',
      'Few economic bonuses.',
      'Vulnerable to kiting light infantry and artillery.',
    ],
    gameplan: 'Defensive semi-FF with Sentinels/Crossbows, then Hospitallers and artillery; can also rush with Fire Throwers.',
    exploit: [
      'Kite with ranged cavalry and skirmishers — Maltese units are slow.',
      'Artillery punishes heavy infantry blobs.',
      'Take map control and out-expand them.',
    ],
    deck: {
      core: ['3 Settlers', 'Distributivism', 'Barrakka Gardens', 'Carmelite Churches'],
      aggro: ['5 Sentinels', '8 Crossbowmen', 'Flame Throwers', 'Archaic Soldier Attack', 'Archaic Soldier Hitpoints'],
      eco: ['9 Sentinels', '5 Hospitallers', '12 Crossbowmen', 'Steel Bolts', '1 Falconet +1 Mortar', 'Archaic Soldier Combat'],
    },
  },
  {
    id: 'danes',
    identity: 'Cheaper age-ups; Snaphanes and Customs House; strong Musketeer/Hussar play.',
    power: [4, 4, 4], eco: 4, mobility: 3,
    openings: ['semi-ff', 'rush', 'ff'],
    army: { age2: ['snaphane', 'crossbowman', 'hussar'], age3: ['musketeer', 'skirmisher', 'hussar', 'falconet'], late: ['musketeer', 'skirmisher', 'dragoon', 'heavy-cannon'] },
    strengths: [
      'Age-ups are cheaper — fast and flexible transitions.',
      'Snaphanes are cheap early gunpowder infantry.',
      'Full European roster with Skirmishers, Halberdiers and Heavy Cannon.',
    ],
    weaknesses: [
      'Cannot revolt — late game has a lower ceiling.',
      'Customs House value depends on enemy shipments.',
      'Early cavalry is only standard Hussars.',
    ],
    gameplan: 'Cheap age-ups into Snaphane/Hussar pressure or a quick Fortress with Musketeers and Skirmishers.',
    exploit: [
      'Mass cavalry against their light infantry.',
      'Deny shipments-based value by trading efficiently.',
      'Take the game late — no revolution options.',
    ],
    deck: {
      core: ['3 Settlers', 'Hygge', 'Agrarian Reforms', '5 Settlers'],
      aggro: ['12 Snaphaner', '8 Crossbowmen', '3 Hussars', 'Archaic Soldier Hitpoints', 'Lockbows'],
      eco: ['9 Musketeers', '8 Skirmishers', '5 Hussars', 'Order of the Dannebrog', 'Snaplock', '2 Falconets'],
    },
  },
  {
    id: 'poles',
    identity: 'Folwark economy and Winged Hussars — the best heavy cavalry charge in the game.',
    power: [4, 4, 4], eco: 4, mobility: 5,
    openings: ['raid', 'rush', 'semi-ff'],
    army: { age2: ['winged-hussar', 'piechur', 'crossbowman'], age3: ['winged-hussar', 'piechur', 'cavalry-archer', 'falconet'], late: ['winged-hussar', 'cavalry-archer', 'heavy-cannon'] },
    strengths: [
      'Winged Hussars hit extremely hard and trample infantry.',
      'Very mobile cavalry-centric army; great at raiding.',
      'Banner system gives flexible military bonuses.',
    ],
    weaknesses: [
      'Expensive cavalry — losing Hussars is a big setback.',
      'Weak to massed pikes/musketeers and anti-cav units.',
      'Limited standard light infantry.',
    ],
    gameplan: 'Winged Hussar raids and cavalry-heavy pressure supported by Piechurs/Crossbows.',
    exploit: [
      'Pikes, Halberdiers and Musketeers trade very well into Winged Hussars.',
      'Keep villagers near the Town Center and walls against raids.',
      'Ranged cavalry (dragoons) kites their heavy cavalry.',
    ],
    deck: {
      core: ['3 Settlers', 'Rzeczpospolita', 'Advanced Folwarks', 'Grain Export'],
      aggro: ['3 Winged Hussars', '6 Piechurs', 'TEAM Husaria', 'Polish Cavalry Combat', 'Koncerz'],
      eco: ['3 Winged Hussars', '8 Piechurs', 'Szlachta', '5 Cavalry Archers', 'Kircholm Veterans', '2 Falconets'],
    },
  },
  {
    id: 'aztecs',
    identity: 'Infantry-only native civ; dances at the Community Plaza; Coyote Runners and Knights.',
    power: [4, 4, 3], eco: 3, mobility: 3,
    openings: ['rush', 'semi-ff', 'raid'],
    army: { age2: ['otontin-slinger', 'coyote-runner', 'puma-spearman'], age3: ['eagle-runner-knight', 'jaguar-prowl-knight', 'coyote-runner', 'arrow-knight'], late: ['eagle-runner-knight', 'arrow-knight', 'skull-knight'] },
    strengths: [
      'Cheap, fast infantry and very strong Commerce Age shipments.',
      'Coyote Runners counter cavalry and raid; Eagle Runner Knights kite heavy infantry.',
      'Warrior Priests boost the Community Plaza dances.',
    ],
    weaknesses: [
      'No cavalry and no gunpowder artillery — vulnerable to artillery.',
      'Units have low hitpoints and get trampled by heavy cavalry.',
      'Late game falls off against Industrial artillery.',
    ],
    gameplan: 'Coyote/Otontin rush or raids with Coyotes, transitioning into Eagle Runner Knights and Arrow Knights.',
    exploit: [
      'Falconets and grenadiers shred Aztec infantry blobs.',
      'Heavy cavalry tramples their light infantry.',
      'Survive the early aggression and out-scale them late.',
    ],
    deck: {
      core: ['3 Villagers', '4 Villagers', 'Calendar Ceremony', 'Calmecac'],
      aggro: ['5 Coyote Runners', '9 Otontin Slingers', '6 Puma Spearmen', 'Coyote Combat', 'War Hut Training'],
      eco: ['6 Eagle Runner Knights', '10 Coyote Runners', 'Knight Hitpoints', 'Knight Attack', '7 Arrow Knights', 'Ruthlessness'],
    },
  },
  {
    id: 'haudenosaunee',
    identity: 'Free-building Travois and a strong siege & cavalry roster; Tomahawks and Kanya.',
    power: [4, 4, 4], eco: 4, mobility: 4,
    openings: ['rush', 'semi-ff', 'ff'],
    army: { age2: ['tomahawk', 'aenna', 'kanya-horseman'], age3: ['forest-prowler', 'tomahawk', 'kanya-horseman', 'musket-rider', 'mantlet'], late: ['forest-prowler', 'musket-rider', 'light-cannon', 'mantlet'] },
    strengths: [
      'Travois build structures for free — very flexible build orders.',
      'Strong Commerce Age army and siege (Mantlets, Rams) to break bases.',
      'Kanya Horsemen are good all-round cavalry; Forest Prowlers are strong skirmishers.',
    ],
    weaknesses: [
      'Native infantry has lower hitpoints than European equivalents.',
      'Relies on a successful Commerce Age push.',
      'No gunpowder artillery until Light Cannons.',
    ],
    gameplan: 'Aggressive Tomahawk/Aenna/Kanya timing with siege support, then Forest Prowlers and Musket Riders.',
    exploit: [
      'Artillery punishes their infantry.',
      'Heavy infantry with ranged support out-trades Tomahawks.',
      'Wall and defend the early timing, then out-scale.',
    ],
    deck: {
      core: ['3 Villagers', 'Forest Mother', '4 Villagers', 'Great House'],
      aggro: ['6 Tomahawks', '7 Aennas', '4 Kanya Horsemen', 'Warhut Warrior Attack', 'Warhut Warrior Hitpoints'],
      eco: ['8 Forest Prowlers', '6 Kanya Horsemen', '5 Musket Riders', 'Siege Combat', '5 Mantlets', 'Cavalry Hitpoints'],
    },
  },
  {
    id: 'lakota',
    identity: 'Cavalry civ: Axe Riders, Bow Riders, Rifle Riders; fast mobile army.',
    power: [4, 4, 3], eco: 4, mobility: 5,
    openings: ['raid', 'rush', 'semi-ff'],
    army: { age2: ['axe-rider', 'bow-rider', 'cetan-bowman'], age3: ['axe-rider', 'bow-rider', 'rifle-rider', 'wakina-rifleman'], late: ['rifle-rider', 'axe-rider', 'tashunke-prowler'] },
    strengths: [
      'The most mobile army in the game — excellent raids and map control.',
      'Start at 200 population, no houses needed.',
      'Rifle Riders and Bow Riders give strong ranged cavalry options.',
    ],
    weaknesses: [
      'Cavalry is expensive in coin and food.',
      'No artillery and weak against massed heavy infantry.',
      'Struggles to siege defended bases.',
    ],
    gameplan: 'Axe Rider / Bow Rider raids and harassment, then Rifle Riders to dominate the Fortress Age.',
    exploit: [
      'Mass pike/musketeer heavy infantry and anti-cavalry units.',
      'Walls and Town Center garrisons stop raids.',
      'Push with artillery — Lakota lack counters to defensive buildings.',
    ],
    deck: {
      core: ['3 Villagers', 'Friendly Territory', 'Winter Counts', 'TEAM Buffalo Hunt'],
      aggro: ['4 Axe Riders', '7 Cetan Bowmen', 'Cavalry Damage', 'Leman Trade Muskets', '6 Club Warriors'],
      eco: ['5 Rifle Riders', '5 Axe Riders', 'Cavalry Combat', 'Marauders', '9 Wakina Rifles', 'Counting Coup'],
    },
  },
  {
    id: 'inca',
    identity: 'Kancha Houses produce food; strong defensive Strongholds and Bolas Warriors.',
    power: [3, 4, 4], eco: 4, mobility: 2,
    openings: ['semi-ff', 'boom', 'ff'],
    army: { age2: ['jungle-bowman', 'plumed-spearman', 'chimu-runner'], age3: ['bolas-warrior', 'jungle-bowman', 'plumed-spearman', 'huaraca'], late: ['bolas-warrior', 'maceman', 'huaraca'] },
    strengths: [
      'Kancha Houses trickle food; strong defensive buildings (Strongholds, Kallankas).',
      'Bolas Warriors shut down cavalry; Plumed Spearmen are solid anti-cav.',
      'Priestesses can convert enemy units.',
    ],
    weaknesses: [
      'No cavalry and no gunpowder artillery.',
      'Slow army that struggles to chase.',
      'Vulnerable to massed artillery and heavy infantry.',
    ],
    gameplan: 'Defensive build behind Strongholds, Jungle Bowmen and Spearmen, then Bolas Warriors and Huaracas.',
    exploit: [
      'Artillery and skirmishers out-range their infantry.',
      'Take map control — Inca can not chase cavalry raids well.',
      'Avoid fighting under their Strongholds.',
    ],
    deck: {
      core: ['3 Villagers', 'Alpaca Wool', 'Sapa Inca', 'Llama Lifestyle'],
      aggro: ['6 Jungle Bowmen', '5 Plumed Spearmen', '6 Chimu Runners', 'Curare'],
      eco: ['8 Bolas Warriors', '9 Jungle Bowmen', 'Ranged Infantry Attack', 'Ranged Infantry Hitpoints', '7 Huaracas', 'Melee Infantry Combat'],
    },
  },
  {
    id: 'chinese',
    identity: 'Banner Armies (mixed unit groups) and Villages; massive population and late game.',
    power: [3, 4, 5], eco: 4, mobility: 3,
    openings: ['ff', 'semi-ff', 'boom'],
    army: { age2: ['chu-ko-nu', 'qiang-pikeman', 'steppe-rider'], age3: ['arquebusier', 'changdao-swordsman', 'keshik', 'steppe-rider', 'flamethrower'], late: ['arquebusier', 'changdao-swordsman', 'meteor-hammer', 'hand-mortar'] },
    strengths: [
      'Banner armies give large, mixed groups quickly.',
      'Huge late-game population and strong eco cards.',
      'Wide counters: Keshiks, Steppe Riders, Flamethrowers, Hand Mortars.',
    ],
    weaknesses: [
      'Weak early army (Chu Ko Nus are fragile).',
      'Banner armies force fixed compositions.',
      'Units are individually average.',
    ],
    gameplan: 'Fast Fortress with Wonders, then large banner armies (Old Han/Standard/Territorial).',
    exploit: [
      'Rush them in Commerce Age before banner armies roll.',
      'Artillery punishes big infantry clumps.',
      'Keep cavalry on their villagers to slow the boom.',
    ],
    deck: {
      core: ['Northern Refugees', 'Year of the Goat', 'Western Refugees', 'Advanced Rice Paddy'],
      aggro: ['8 Chu Ko Nus', '9 Qiang Pikemen', '7 Steppe Riders', 'Standard Army Hitpoints', 'Mongolian Scourge'],
      eco: ['10 Arquebusiers', '10 Changdao Swordsmen', '10 Keshiks', 'Territorial Army Combat', 'Year of the Ox', 'New Army'],
    },
  },
  {
    id: 'indians',
    identity: 'Wood-cost Villagers, Sacred Cows; Sepoys, Gurkhas and war elephants.',
    power: [3, 4, 5], eco: 4, mobility: 3,
    openings: ['semi-ff', 'ff', 'rush'],
    army: { age2: ['sepoy', 'rajput', 'sowar'], age3: ['sepoy', 'gurkha', 'sowar', 'zamburak'], late: ['sepoy', 'gurkha', 'mahout-lancer', 'howdah', 'flail-elephant'] },
    strengths: [
      'Villagers cost wood — food goes straight into the army.',
      'Sowars (camels) are strong anti-cavalry; Gurkhas are excellent skirmishers.',
      'Elephants are devastating in the late game.',
    ],
    weaknesses: [
      'Can not kill livestock for food.',
      'Elephants are expensive and slow to mass.',
      'Early army is average.',
    ],
    gameplan: 'Sepoy/Sowar Commerce Age play, then Gurkhas and Zamburaks, ending with elephants.',
    exploit: [
      'Skirmishers counter Sepoys; artillery counters elephants poorly — use heavy infantry against elephants.',
      'Pressure their wood lines — Villager production needs wood.',
      'Out-trade before elephants arrive.',
    ],
    deck: {
      core: ['Favorable Karma', 'The Mystical Syllable', 'Goraksha', 'Advanced Rice Paddy'],
      aggro: ['5 Sepoy', '4 Sowars', '5 Rajputs', 'Camel Attack', 'Dravidian Martial Arts'],
      eco: ['8 Gurkhas', '9 Sepoy', '6 Sowars', '9 Zamburaks', 'Elephant Combat', 'Tame Elephants'],
    },
  },
  {
    id: 'japanese',
    identity: 'Shrines generate resources; Daimyos; strong Samurai and Yumi archers.',
    power: [3, 4, 5], eco: 4, mobility: 3,
    openings: ['semi-ff', 'ff', 'rush'],
    army: { age2: ['ashigaru-musketeer', 'yumi-archer', 'samurai'], age3: ['ashigaru-musketeer', 'yumi-archer', 'naginata-rider', 'yabusame-archer', 'flaming-arrow'], late: ['samurai', 'naginata-rider', 'flaming-arrow'] },
    strengths: [
      'Shrines generate a passive resource trickle.',
      'Most cards can be sent twice — very flexible decks.',
      'Daimyos give big army bonuses; Samurai are elite.',
    ],
    weaknesses: [
      'Can not hunt — slower early food.',
      'Units are expensive.',
      'Relies on Shrines and cherry orchards for food.',
    ],
    gameplan: 'Shrine-based eco into Ashigaru/Yumi play, then Daimyo-led Fortress Age armies with Naginata Riders.',
    exploit: [
      'Pressure early — Japanese food is slow without hunts.',
      'Skirmishers out-range Ashigaru; heavy cavalry dives Yumi.',
      'Kill shrines and outposts to cut their trickle.',
    ],
    deck: {
      core: ['2 Villagers', '2 Shrine Wagons', 'Heavenly Kami', '5 Shrine Wagons'],
      aggro: ['5 Ashigaru Musketeers', '5 Yumi Archers/5 Meiji Riflemen', 'Ashigaru Musketeer Attack', 'Yumi Archer Attack'],
      eco: ['8 Ashigaru Musketeers', '9 Yumi Archers/9 Meiji Riflemen', '5 Naginata Riders/5 Meiji Uhlans', 'Way of the Bow', '2 Flaming Arrows', 'Daimyo Kiyomasa'],
    },
  },
  {
    id: 'ethiopians',
    identity: 'Influence economy, Mountain Monasteries on mines; Shotel Warriors and Gascenya.',
    power: [4, 4, 4], eco: 4, mobility: 3,
    openings: ['rush', 'semi-ff', 'ff'],
    army: { age2: ['shotel-warrior', 'gascenya', 'javelin-rider'], age3: ['neftenya', 'shotel-warrior', 'oromo-warrior', 'gascenya'], late: ['neftenya', 'oromo-warrior', 'sebastopol-mortar'] },
    strengths: [
      'Shotel Warriors are fast anti-infantry melee units that raid well.',
      'Neftenya are powerful skirmishers; Oromo Warriors are strong cavalry.',
      'Influence lets them buy unique shipments and techs.',
    ],
    weaknesses: [
      'Javelin Riders are fragile.',
      'Influence economy is slower to start.',
      'Limited artillery options.',
    ],
    gameplan: 'Shotel/Gascenya pressure with fast shipments, then Neftenya and Oromo cavalry.',
    exploit: [
      'Heavy cavalry and musketeers trade well into Shotels.',
      'Artillery punishes their infantry.',
      'Raid the monasteries on mines.',
    ],
    deck: {
      core: ['Trinity', 'Oromo Migrations', 'Lalibela Rock Church', '4 Villagers'],
      aggro: ['6 Shotel Warriors', '6 Gascenya', 'Gascenya Damage', 'Gascenya Hitpoints', 'Mass Levies'],
      eco: ['7 Neftenya', '9 Shotel Warriors', '4 Oromo Warriors', 'Hand Infantry Combat', 'Zebenyas', '1 Sebastopol Mortar'],
    },
  },
  {
    id: 'hausa',
    identity: 'Universities and Influence; free cattle each shipment; Raiders and Lifidi Knights.',
    power: [4, 4, 4], eco: 4, mobility: 4,
    openings: ['rush', 'raid', 'semi-ff'],
    army: { age2: ['fulani-archer', 'raider', 'maigadi'], age3: ['fulani-archer', 'lifidi-knight', 'raider', 'javelin-rider'], late: ['lifidi-knight', 'fulani-archer', 'maigadi'] },
    strengths: [
      'Raiders are excellent early hit-and-run cavalry.',
      'Lifidi Knights are tanky heavy cavalry.',
      'Free cattle and Universities give a strong scaling economy.',
    ],
    weaknesses: [
      'Fulani Archers are fragile to cavalry.',
      'Limited artillery.',
      'Influence economy needs Universities to work.',
    ],
    gameplan: 'Raider harassment and Fulani Archer pressure, then Lifidi Knights in Fortress Age.',
    exploit: [
      'Heavy infantry and pikes stop Raiders and Lifidi charges.',
      'Cavalry kills Fulani Archers.',
      'Wall and keep villagers close early.',
    ],
    deck: {
      core: ['Emir of Katsina', 'Hausa Kingdom', 'Advanced Agriculture', 'University of Timbuktu'],
      aggro: ['7 Fulani Archers', '5 Raiders', 'Hand Cavalry Damage', 'Hand Cavalry Hitpoints', 'Zazzau Cavalry'],
      eco: ['9 Fulani Archers', '5 Lifidi Knights', 'Fulani Archer Combat', 'Counter Cavalry Tactics', '8 Javelin Riders', 'Fodio Tactics'],
    },
  },
  {
    id: 'united-states',
    identity: 'Federal States age-up choices; Regulars, Sharpshooters, Carbine Cavalry and Gatling Guns.',
    power: [3, 4, 5], eco: 4, mobility: 3,
    openings: ['semi-ff', 'ff', 'rush'],
    army: { age2: ['state-militia', 'regular', 'hussar'], age3: ['regular', 'sharpshooter', 'carbine-cavalry', 'hussar', 'gatling-gun'], late: ['regular', 'sharpshooter', 'gatling-gun', 'heavy-cannon'] },
    strengths: [
      'Federal States let them tailor bonuses every age.',
      'Regulars are flexible heavy infantry; Sharpshooters counter heavy infantry.',
      'Gatling Guns and late cards are very strong.',
    ],
    weaknesses: [
      'Limited Commerce Age unit variety.',
      'Some power is locked behind state choices.',
      'Mid game can be awkward vs strong cavalry.',
    ],
    gameplan: 'Semi-FF with State Militia/Regulars and Hussars, then Sharpshooters, Carbine Cavalry and Gatling Guns.',
    exploit: [
      'Pressure early before state bonuses stack up.',
      'Heavy cavalry dives Gatling Guns and Sharpshooters.',
      'Artillery punishes their infantry mass.',
    ],
    deck: {
      core: ['Virginia General Assembly', 'Hamiltonian Economics', 'Washington Lumber Mills', 'Irish Immigrants'],
      aggro: ['5 Regulars', '8 State Militia', 'Long Rifles', 'Springfield Armory', 'Lee\'s Legion'],
      eco: ['8 Regulars', '7 Sharpshooters', '5 Carbine Cavalry', 'Coffee Mill Guns', 'Rolling Artillery', 'United States Army'],
    },
  },
  {
    id: 'mexicans',
    identity: 'Haciendas, Padres and early revolutions; Insurgentes, Soldados and Chinacos.',
    power: [4, 4, 4], eco: 4, mobility: 4,
    openings: ['rush', 'semi-ff', 'ff'],
    army: { age2: ['insurgente', 'salteador', 'chinaco'], age3: ['soldado', 'salteador', 'chinaco', 'dragoon', 'falconet'], late: ['soldado', 'chinaco', 'heavy-cannon'] },
    strengths: [
      'Haciendas give a flexible resource economy.',
      'Insurgentes are cheap, mass-able infantry; Chinacos are strong cavalry.',
      'Can revolt early for flexible power spikes.',
    ],
    weaknesses: [
      'Insurgentes are weak individually.',
      'Haciendas are expensive investments that can be raided.',
      'Few artillery cards.',
    ],
    gameplan: 'Insurgente/Salteador pressure with Chinaco support, then Soldados, Dragoons and artillery.',
    exploit: [
      'Artillery and skirmishers punish Insurgente masses.',
      'Raid Haciendas and Settlers.',
      'Heavy infantry counters Chinacos.',
    ],
    deck: {
      core: ['Alhóndiga de Granaditas', '4 Settlers', '5 Settlers', 'Comandante'],
      aggro: ['10 Insurgentes', '5 Salteadores', '3 Chinacos', 'Machetes', 'Chipotle Tactics'],
      eco: ['6 Soldados', '8 Salteadores', '5 Chinacos', 'Cavalry Combat', 'Leather Soldiers', '2 Falconets'],
    },
  },
];

export const profileById = Object.fromEntries(PROFILES.map((p) => [p.id, p])) as Record<string, CivProfile>;
