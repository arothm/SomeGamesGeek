// Curated competitive profiles for each AoE3: DE civilization.
// Every factual statement here (bonuses, unit roles, ages, costs) is taken from the civ, unit and
// strategy pages of the Age of Empires Series Wiki that the scraper reads — do not add claims the
// wiki does not support. The 1–5 ratings, openings and deck picks are our own summaries.
// Unit ids must match units.json and be available in the listed age; card names must match
// cards.json (see `npm run check:aoe3`).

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
    identity: 'Manor Houses spawn a Settler when built; Longbowmen, Rangers (their skirmisher) and Rockets.',
    power: [3, 4, 4], eco: 5, mobility: 3,
    openings: ['semi-ff', 'ff', 'rush'],
    army: { age2: ['musketeer', 'longbowman', 'hussar'], age3: ['musketeer', 'longbowman', 'hussar', 'falconet'], late: ['musketeer', 'hussar', 'dragoon', 'culverin', 'rocket'] },
    strengths: [
      'Every Manor House spawns a Settler when built, so the British can create a large force of Settlers early.',
      'Longbowmen are long-ranged archers, good against infantry.',
      'Rangers are the British skirmisher: their rifle counters heavy infantry more effectively, at the cost of some range.',
    ],
    weaknesses: [
      'A Manor House costs 40 more wood than a House and builds slightly slower (the Virginia Company card cuts 50 wood off the cost).',
      'No Halberdiers: Pikemen fall off late, so Musketeers have to carry the anti-cavalry role.',
      'A fairly limited military roster.',
    ],
    gameplan: 'Gathers both food and wood early to build Manor Houses and snowball Settlers, then fields Musketeers, Longbowmen and Hussars, adding artillery later.',
    exploit: [
      'Pressure early: every Manor House is extra wood that is not going into an army.',
      'Hussars and other cavalry that are good against light infantry punish Longbowmen.',
      'Skirmishers trade well into their Musketeer core.',
    ],
    deck: {
      core: ['3 Settlers', 'Virginia Company', '4 Settlers', 'Royal Mint', '8 Settler'],
      aggro: ['6 Musketeers', '6 Longbowmen/6 Rangers', 'Cavalry Hitpoints', 'Cavalry Damage', '8 Musketeers', '5 Hussars'],
      eco: ['Advanced Mill', '9 Musketeers', '5 Hussars', 'Yeomen/Baker Rifles', '2 Falconets', 'Cavalry Combat'],
    },
  },
  {
    id: 'dutch',
    identity: 'Banks generate coin; Merchants cost coin but mine 15% faster; Commerce Age Skirmishers and Ruyters.',
    power: [2, 4, 5], eco: 4, mobility: 3,
    openings: ['ff', 'semi-ff', 'boom'],
    army: { age2: ['skirmisher', 'pikeman', 'hussar'], age3: ['skirmisher', 'halberdier', 'ruyter', 'hussar', 'falconet'], late: ['skirmisher', 'halberdier', 'hussar', 'heavy-cannon'] },
    strengths: [
      'Banks generate coin automatically (5 at first, up to 11 with cards and Excessive Taxation) and keep producing while Merchants are garrisoned.',
      'Skirmishers are available from the Commerce Age, one age earlier than for other civilizations.',
      'Ruyters are pistol-armed ranged cavalry, good against cavalry and artillery.',
    ],
    weaknesses: [
      'Merchants cost coin and are limited to 50, so every lost Merchant also slows military production.',
      'No Crossbowmen and no Musketeers (apart from the Church Blue Guards): early raid defence is hard and Halberdiers are their reliable late anti-cavalry.',
      'Only one cavalry upgrade card, and no 2 Falconet shipment in the Fortress Age.',
    ],
    gameplan: 'Builds Banks so coin flows without many Merchants, then masses Skirmishers with Pikemen/Halberdiers, Hussars and Ruyters.',
    exploit: [
      'Hit them early with Hussars plus anti-infantry infantry — the wiki notes this can beat the Dutch in the early game.',
      'Kill Merchants: they cost coin, so losses hurt their army as well as their economy.',
      'Banks keep paying while Merchants hide, so split your siege between Banks and the Town Center.',
    ],
    deck: {
      core: ['3 Merchants', 'Bank of Amsterdam', 'Bank of Rotterdam', '4 Merchants', 'Bank Wagon', 'Royal Mint'],
      aggro: ['8 Pikemen', '3 Hussars', 'Infantry Attack', 'TEAM Infantry Hitpoints', '7 Skirmishers'],
      eco: ['Dutch East India Company', 'Nassau Regiment', '8 Skirmishers', '9 Ruyters', 'Infantry Combat', '8 Halberdiers'],
    },
  },
  {
    id: 'french',
    identity: 'Coureurs des Bois gather and build 25% faster than Settlers; Cuirassiers are heavy cavalry with a trample attack.',
    power: [3, 4, 5], eco: 4, mobility: 4,
    openings: ['semi-ff', 'rush', 'ff'],
    army: { age2: ['musketeer', 'crossbowman', 'hussar'], age3: ['skirmisher', 'cuirassier', 'musketeer', 'falconet'], late: ['skirmisher', 'cuirassier', 'dragoon', 'culverin'] },
    strengths: [
      'Coureurs des Bois gather and build 25% faster than Settlers; the five starting Coureurs are worth 6.25 Settlers.',
      'Cuirassiers are heavy cavalry with a trample attack; Royal Guard Gendarmes and Voltigeurs.',
      'Very friendly with natives: "Blood Brothers" upgrades all native warriors and raises the Native Embassy limit to 6.',
    ],
    weaknesses: [
      'Coureurs cost more, train more slowly and have a lower train limit, so each loss hurts.',
      'Cuirassiers are costly and take 3 population each.',
      'Weak against German War Wagons (which destroy Gendarmes) backed by Needle Gunners.',
    ],
    gameplan: 'Strong Coureur economy with Musketeers, Crossbowmen and Hussars in the Commerce Age, then Skirmishers and Cuirassiers.',
    exploit: [
      'Kill Coureurs on resources — they are expensive and slow to replace.',
      'Ranged cavalry (War Wagons, Dragoons) handles Cuirassiers.',
      'Each Cuirassier costs 3 population, so trade them off and they struggle to rebuild.',
    ],
    deck: {
      core: ['3 Coureurs', '4 Coureurs', 'Northwest Passage', 'Royal Mint', 'Colbertism'],
      aggro: ['3 Hussars', '8 Crossbowmen', 'Hand Cavalry Hitpoints', 'TEAM Hand Cavalry Attack', 'Cent-Suisses'],
      eco: ['3 Cuirassiers', '8 Skirmishers', 'French Royal Army', 'Cavalry Combat', '2 Falconets', '5 Dragoons'],
    },
  },
  {
    id: 'germans',
    identity: 'Uhlans arrive with every non-TEAM shipment from the Commerce Age; Settler Wagons, Doppelsoldners and War Wagons.',
    power: [4, 4, 4], eco: 4, mobility: 5,
    openings: ['rush', 'raid', 'semi-ff'],
    army: { age2: ['uhlan', 'crossbowman', 'doppelsoldner'], age3: ['uhlan', 'skirmisher', 'war-wagon', 'doppelsoldner', 'falconet'], late: ['skirmisher', 'war-wagon', 'doppelsoldner', 'falconet'] },
    strengths: [
      'Free Uhlans with every Home City shipment (except TEAM) from the Commerce Age build cavalry quickly for early rushes.',
      'Doppelsoldners are heavy infantry with very high hand damage and an area-of-effect attack.',
      'Royal Guard Skirmishers (Needle Gunners) are better than any other non-French Skirmisher; Settler Wagons gather faster than Settlers.',
    ],
    weaknesses: [
      'Home City shipments need 10% more XP.',
      'Uhlans trade hitpoints for attack, so ranged cavalry takes them down.',
      'No 2 Falconet shipment in the Fortress Age, which limits their siege.',
    ],
    gameplan: 'Rushes with the Uhlans from the first Commerce Age shipments alongside Crossbowmen and Doppelsoldners, then adds Skirmishers and War Wagons.',
    exploit: [
      'Ranged cavalry such as Dragoons keeps Uhlans away.',
      'Skirmishers and artillery counter Doppelsoldners.',
      'Pikemen and Halberdiers stave off War Wagons; turtling is often better than trading early.',
    ],
    deck: {
      core: ['2 Settler Wagons', '3 Settler Wagons', 'Royal Mint', 'Advanced Mill'],
      aggro: ['5 Uhlans', '8 Crossbowmen/Landwehrs', 'TEAM Cavalry Attack', 'Cavalry Hitpoints', '3 Doppelsoldners'],
      eco: ['8 Skirmishers', '3 War Wagons/5 Prinz Chevaulegers', '9 Uhlans', 'Cavalry Combat', '5 Doppelsoldners', '1 Falconet'],
    },
  },
  {
    id: 'ottomans',
    identity: 'Town Centers spawn Yörüks for free; Janissaries, Abus Gunners and Commerce Age artillery.',
    power: [4, 4, 4], eco: 3, mobility: 3,
    openings: ['rush', 'semi-ff', 'ff'],
    army: { age2: ['janissary', 'abus-gunner', 'deli'], age3: ['janissary', 'abus-gunner', 'sipahi', 'falconet'], late: ['janissary', 'sipahi', 'great-bombard', 'cavalry-archer'] },
    strengths: [
      'Yörüks spawn for free at the Town Center; Mosque improvements raise the spawn rate and the limit.',
      'Artillery-class units from the Commerce Age: Abus Gunners (siege-damage anti-infantry) and Humbaracis.',
      'Janissaries are powerful heavy musket infantry; the Great Bombard (Industrial Age) is super-heavy artillery.',
    ],
    weaknesses: [
      'Yörüks start with a low limit (25) and build Town Centers 50% slower.',
      'Artillery-heavy roster: many units cost a lot of coin and population.',
      'Few infantry and cavalry options to protect the artillery; Sipahis come only from the Home City.',
    ],
    gameplan: 'Janissaries and Abus Gunners with early artillery from the Commerce Age, adding Delis and Sipahis and later the Great Bombard.',
    exploit: [
      'Powerful cavalry can wipe out the Ottoman army — go for their artillery.',
      'Protected artillery (e.g. Falconets) picks off Janissaries.',
      'Most of their units are coin-heavy: trade efficiently and drain their mines.',
    ],
    deck: {
      core: ['3 Yörüks', 'Silk Road', '5 Yörüks', 'Royal Mint'],
      aggro: ['5 Janissaries/Nizam Fusiliers', '7 Azaps', '3 Delis', 'Cebeci', 'Matrakci School'],
      eco: ['8 Janissaries/Nizam Fusiliers', '5 Sipahis', '6 Abus Gunners', '2 Falconets', 'Topçular', 'Enderun School'],
    },
  },
  {
    id: 'portuguese',
    identity: 'A free Covered Wagon every age; Cassadores, Organ Guns and Royal Guard Musketeers and Dragoons.',
    power: [2, 4, 5], eco: 5, mobility: 3,
    openings: ['ff', 'boom', 'semi-ff'],
    army: { age2: ['musketeer', 'crossbowman', 'hussar'], age3: ['cassador', 'musketeer', 'dragoon', 'organ-gun'], late: ['cassador', 'dragoon', 'organ-gun', 'culverin'] },
    strengths: [
      'A free Covered Wagon with every age-up allows rapid expansion and faster Settler training.',
      'Cassadores are skirmishers with low hitpoints but a strong attack; Organ Guns are anti-infantry artillery.',
      'Royal Guard Musketeers and Dragoons; the Explorer has the Spyglass ability.',
    ],
    weaknesses: [
      'No Settler cards — extra Settlers only come from Town Centers.',
      'No early siege: Organ Guns are poor against buildings, so Monitors and Mortars wait until the Industrial Age.',
      'Cassadores and Organ Guns have low health, so the army must stay mixed.',
    ],
    gameplan: 'Uses the extra Town Centers to boom, then Cassadores, Dragoons and Organ Guns from the Fortress Age.',
    exploit: [
      'Pressure before the Fortress Age: Cassadores and Organ Guns are not available in the Commerce Age.',
      'Fast cavalry kills Cassadores and Organ Guns quickly because of their low health.',
      'Find and kill the Covered Wagons before they become Town Centers.',
    ],
    deck: {
      core: ['Navigator', 'Feitorias', 'Royal Mint', 'Donatarios', 'Advanced Mill'],
      aggro: ['6 Musketeers', '8 Crossbowmen/Ordinance Riflemen', 'Gunpowder Infantry Attack', '8 Musketeers'],
      eco: ['8 Cassadores', '5 Dragoons', 'Dragoon Combat', '3 Organ Guns', 'TEAM Gunpowder Infantry Hitpoints', 'Estremoz Field Guns'],
    },
  },
  {
    id: 'russians',
    identity: 'Settlers and Blockhouse infantry train in batches — cheaper but weaker infantry; Strelets, Cossacks and Oprichniks.',
    power: [5, 3, 3], eco: 3, mobility: 4,
    openings: ['rush', 'raid', 'semi-ff'],
    army: { age2: ['strelet', 'cossack', 'rekrut'], age3: ['strelet', 'cossack', 'cavalry-archer', 'grenadier', 'falconet'], late: ['rekrut', 'oprichnik', 'cavalry-archer', 'grenadier'] },
    strengths: [
      'Settlers cost 13% less, and batches of 3 cut total training time by 30%; Blockhouse infantry cost 25% less and train 25% faster.',
      'Batch training lets them raise large armies quickly, which makes them great at rushing.',
      'Versatile cavalry, including Oprichniks for raiding villagers and buildings; population limit of 210.',
    ],
    weaknesses: [
      'Starts with only 5 Settlers.',
      'Blockhouse infantry have 20% less hitpoints and damage (a Veteran Rekrut equals a Musketeer).',
      'Batches need the full cost up front; Strelets are weak (but cheap) skirmishers.',
    ],
    gameplan: 'Strelet and Cossack pressure from the Commerce Age with batch-trained units and cavalry raids, then Grenadiers, Cavalry Archers and artillery.',
    exploit: [
      'Keep anti-cavalry near your villagers — Russian cavalry is deadly against players without it.',
      'Their infantry is 20% weaker per unit, so upgraded units win even fights.',
      'Hussars and other cavalry that are good against light infantry beat Strelet masses.',
    ],
    deck: {
      core: ['Polar Explorer', 'Royal Mint', 'Advanced Mill', 'Distributivism'],
      aggro: ['13 Streltsy', '5 Cossacks', 'New Order Regiments', 'Boyars', 'Tula Arms Foundry', '19 Streltsy'],
      eco: ['Suvorov Reforms', '6 Grenadiers', '7 Cossacks', 'Cavalry Combat', '2 Falconets', 'Strelet Combat'],
    },
  },
  {
    id: 'spanish',
    identity: 'Home City shipments need 25% less XP; Rodeleros, Lancers, War Dogs and Missionaries.',
    power: [4, 4, 4], eco: 3, mobility: 4,
    openings: ['rush', 'semi-ff', 'raid'],
    army: { age2: ['rodelero', 'crossbowman', 'pikeman', 'hussar'], age3: ['rodelero', 'skirmisher', 'lancer', 'hussar', 'falconet'], late: ['musketeer', 'lancer', 'skirmisher', 'culverin'] },
    strengths: [
      'Shipments need 25% less XP — 2–3 Exploration Age shipments are common.',
      'The Explorer trains War Dogs for early scouting and treasure hunting.',
      'Rodeleros are fast sword-and-buckler infantry; Lancers are heavy cavalry for killing infantry.',
    ],
    weaknesses: [
      'Can send only one Fort (other Europeans can send two).',
      'Royal Guard units fare poorly outside what they counter (Tercios and Espadas have low hand damage).',
      'Lancers are double-edged: heavy infantry can beat them too.',
    ],
    gameplan: 'Uses the faster shipments for early pressure with Rodeleros, Crossbowmen and Pikemen plus War Dog scouting, then Lancers and Skirmishers.',
    exploit: [
      'Expect shipments earlier than usual — be ready for the first wave.',
      'Lancers are made for killing infantry: answer them with cavalry or Pikemen.',
      'Their units are weak outside their counter role, so punish one-sided compositions.',
    ],
    deck: {
      core: ['3 Settlers', '4 Settlers', '5 Settlers', 'Royal Mint'],
      aggro: ['6 Rodeleros', '8 Pikemen', 'TEAM Hand Infantry Attack', 'Archaic Infantry Hitpoints', 'Tercio Tactics', 'Royal Decree to Claim the New World'],
      eco: ['8 Rodeleros', '5 Lancers', '5 Hussars', 'Archaic Infantry Combat', 'Cavalry Combat', '2 Falconets'],
    },
  },
  {
    id: 'swedes',
    identity: 'Torps gather nearby resources; Caroleans, Hakkapelits and Leather Cannons; cheaper, faster mercenary shipments.',
    power: [4, 4, 4], eco: 4, mobility: 3,
    openings: ['rush', 'ff', 'semi-ff'],
    army: { age2: ['carolean', 'crossbowman', 'hussar', 'leather-cannon'], age3: ['carolean', 'hakkapelit', 'hussar', 'leather-cannon'], late: ['carolean', 'hussar', 'falconet', 'culverin'] },
    strengths: [
      'Torps gather nearby resources by themselves, freeing Settlers for food and coin.',
      'Caroleans fire quickly, counter cavalry from range and can charge into melee; Leather Cannons are affordable Commerce Age anti-infantry artillery.',
      'Mercenary shipments cost 10% less coin and arrive 20 seconds faster; Jaegers and Black Riders are always at the Tavern.',
    ],
    weaknesses: [
      'The Torp economy is tricky: it needs several cards, and Torps must be spread out and kept alive.',
      'Settler limit of 90 and no Skirmishers — they rely on mercenaries for skirmishers, halberdier-like infantry and anti-heavy-cavalry ranged cavalry.',
      'Caroleans and Hakkapelits are generalists that fall behind specialised counters late.',
    ],
    gameplan: 'Either a Commerce Age rush with the 2 Leather Cannon and 8 Pikemen shipments plus Caroleans, or a fast Fortress Age (700 coin shipment) into Falconets and Caroleans.',
    exploit: [
      'Have cavalry or anti-artillery ready for the Falconet-and-Carolean push.',
      'Raid Torps: they are spread out and have to stay alive to gather.',
      'Late game, hard counters beat their generalist units.',
    ],
    deck: {
      core: ['3 Settlers', 'Blueberries', 'Oxenstierna Reforms', 'Dominions'],
      aggro: ['2 Leather Cannons', '3 Hussars', 'Hand Infantry/Hand Cavalry Hitpoints', 'Cavalry Damage', 'Engelsberg Ironworks'],
      eco: ['8 Caroleans', '5 Hakkapelits', 'Platoon Fire', 'Light Gun Carriages', '5 Hussars', 'Dalecarlian Rebellion'],
    },
  },
  {
    id: 'italians',
    identity: 'A free Settler with every technology; the Architect builds for free; Pavisiers and Basilica units.',
    power: [3, 4, 5], eco: 4, mobility: 2,
    openings: ['semi-ff', 'ff', 'boom'],
    army: { age2: ['pavisier', 'musketeer', 'hussar'], age3: ['pavisier', 'musketeer', 'hussar', 'falconet'], late: ['bersagliere', 'papal-lancer', 'culverin', 'mortar'] },
    strengths: [
      'Every technology spawns a Settler, and economic technologies can be researched in any age.',
      'Pavisiers are crossbowmen whose shield gives dual armor in the Defend and Hold Ground stances.',
      'Basilica units can be sent to any military shipment point.',
    ],
    weaknesses: [
      'Home City shipments need 7% more XP.',
      'Researching technologies for Settlers can delay the Commerce Age and leave them vulnerable early.',
      'The Architect builds very slowly, and Basilica units take time to mass.',
    ],
    gameplan: 'Delays the Commerce Age slightly to research economic technologies (each gives a Settler), defends with Pavisiers and Musketeers, then adds Papal units and artillery.',
    exploit: [
      'Pressure early, while they are spending on technologies instead of an army.',
      'Their shipments come later (+7% XP): trade before the big cards arrive.',
      'Basilica units are shipped like cards, so a lost army is slow to replace.',
    ],
    deck: {
      core: ['Merchant Republics', 'Florentine Football', 'Advanced Politicians', 'Monte de Pietà', 'Sienese Financers'],
      aggro: ['8 Pavisiers', '6 Musketeers', 'Infantry Hitpoints', 'TEAM Cavalry Attack'],
      eco: ['11 Pavisiers', '9 Musketeers', 'Heavy Paveses', 'Steel Bolts', '2 Falconets', 'Advanced Lombards'],
    },
  },
  {
    id: 'maltese',
    identity: 'Units gain hitpoints with each shipment and regenerate when idle; Order units, Hospitallers, Sentinels and Fire Throwers.',
    power: [3, 4, 4], eco: 3, mobility: 2,
    openings: ['semi-ff', 'rush', 'ff'],
    army: { age2: ['sentinel', 'crossbowman', 'hospitaller', 'fire-thrower'], age3: ['sentinel', 'crossbowman', 'hospitaller', 'dragoon', 'falconet'], late: ['sentinel', 'hospitaller', 'culverin', 'falconet'] },
    strengths: [
      'Units gain 2% hitpoints with each non-infinite shipment (1% for artillery and ships) and regenerate when idle.',
      'Very strong defence: Outposts, Forts, Commanderies, Fixed Guns, Depots and Hospitals, built by the Grand Master.',
      'Fire Throwers counter heavy infantry and light cavalry; Sentinels are stronger near buildings, especially fortifications.',
    ],
    weaknesses: [
      'No economic bonus — they rely on Home City shipments, which need 1% more XP.',
      'Without the "Tongue" cards, the Commandery only offers Order Hussars and Order Dragoons.',
      'Fixed Guns have a point-blank penalty and the Commandery deploy ability has a cooldown.',
    ],
    gameplan: 'Defensive play with Sentinels, Crossbowmen and Hospitallers backed by fortifications, then artillery; Fire Throwers add early punch.',
    exploit: [
      'Fight away from their buildings — Sentinels are stronger near them.',
      'Order units cost more and train more slowly: trade them off.',
      'Get inside Fixed Guns\' point-blank range.',
    ],
    deck: {
      core: ['3 Settlers', 'Distributivism', 'Barrakka Gardens', 'Carmelite Churches'],
      aggro: ['5 Sentinels', '8 Crossbowmen', 'Flame Throwers', 'Archaic Soldier Attack', 'Archaic Soldier Hitpoints'],
      eco: ['9 Sentinels', '5 Hospitallers', '12 Crossbowmen', 'Steel Bolts', '1 Falconet +1 Mortar', 'Archaic Soldier Combat'],
    },
  },
  {
    id: 'danes',
    identity: 'Age-ups 20% cheaper (cannot revolt); the Customs House earns from other players\' shipments; Snaphanes and Mounted Friskytte.',
    power: [4, 4, 4], eco: 4, mobility: 3,
    openings: ['semi-ff', 'rush', 'ff'],
    army: { age2: ['musketeer', 'crossbowman', 'hussar'], age3: ['musketeer', 'skirmisher', 'hussar', 'falconet'], late: ['musketeer', 'skirmisher', 'dragoon', 'heavy-cannon'] },
    strengths: [
      'Age-ups are 20% cheaper.',
      'The Customs House holds all resource crates and gives income whenever other players receive shipments.',
      'Snaphanes are stealthy militia for ambushes, especially against outlaws and artillery; Mounted Friskytte are ranged cavalry good against artillery.',
    ],
    weaknesses: [
      'Cannot revolt.',
      'Home City shipments need 5% more XP.',
      'Snaphanes lose hitpoints over time.',
    ],
    gameplan: 'Uses the cheaper age-ups to transition quickly, with Musketeers, Crossbowmen and Hussars early and Skirmishers and artillery later.',
    exploit: [
      'Snaphanes lose hitpoints over time — stall rather than fight them fresh.',
      'Their shipments come slightly later (+5% XP).',
      'Protect your artillery from ambushes by stealthy Snaphanes.',
    ],
    deck: {
      core: ['3 Settlers', 'Hygge', 'Agrarian Reforms', '5 Settlers'],
      aggro: ['12 Snaphaner', '8 Crossbowmen', '3 Hussars', 'Archaic Soldier Hitpoints', 'Lockbows'],
      eco: ['9 Musketeers', '8 Skirmishers', '5 Hussars', 'Order of the Dannebrog', 'Snaplock', '2 Falconets'],
    },
  },
  {
    id: 'poles',
    identity: 'Folwarks replace Mills and Livestock Pens; cheaper, faster-built buildings; the Hetman and Sejm; Winged Hussars.',
    power: [4, 4, 4], eco: 4, mobility: 5,
    openings: ['raid', 'rush', 'semi-ff'],
    army: { age2: ['winged-hussar', 'retainer', 'piechur', 'crossbowman'], age3: ['winged-hussar', 'piechur', 'cavalry-archer', 'falconet'], late: ['winged-hussar', 'cavalry-archer', 'heavy-cannon'] },
    strengths: [
      'Buildings (except walls) cost 15% less wood and build 15% faster.',
      'The Hetman builds the Sejm, which produces a chosen resource based on Settler population.',
      'Winged Hussars are fast heavy cavalry with extra attack range and a lance charge; Retainers are quick, affordable anti-cavalry cavalry; Piechurs are good against all infantry.',
    ],
    weaknesses: [
      'Buildings have 18% fewer hitpoints (except Town Centers and walls).',
      'Artillery has nothing unique — artillery strategies are virtually non-existent.',
      'Piechurs are the only regular infantry that stays useful late (and only against infantry); no "Fencing School" or "Grenade Launchers" cards.',
    ],
    gameplan: 'Folwark economy and cavalry-led pressure with Winged Hussars and Retainers, supported by Piechurs and Crossbowmen.',
    exploit: [
      'Heavy infantry and ranged light cavalry trade well into their cavalry-heavy army.',
      'Their buildings have 18% fewer hitpoints — siege pays off.',
      'Piechurs only beat infantry, so cavalry punishes them.',
    ],
    deck: {
      core: ['3 Settlers', 'Rzeczpospolita', 'Advanced Folwarks', 'Grain Export'],
      aggro: ['3 Winged Hussars', '6 Piechurs', 'TEAM Husaria', 'Polish Cavalry Combat', 'Koncerz'],
      eco: ['3 Winged Hussars', '8 Piechurs', 'Szlachta', '5 Cavalry Archers', 'Kircholm Veterans', '2 Falconets'],
    },
  },
  {
    id: 'aztecs',
    identity: 'All-infantry civ without cavalry or field artillery; Community Plaza ceremonies, Warrior Priests and Nobles\' Hut knights.',
    power: [4, 4, 3], eco: 3, mobility: 3,
    openings: ['rush', 'semi-ff', 'raid'],
    army: { age2: ['otontin-slinger', 'coyote-runner', 'puma-spearman'], age3: ['eagle-runner-knight', 'jaguar-prowl-knight', 'coyote-runner', 'arrow-knight'], late: ['eagle-runner-knight', 'arrow-knight', 'skull-knight'] },
    strengths: [
      'Cheap, easily massed War Hut infantry, and an all-infantry army is population-efficient.',
      'Jaguar Prowl Knights are good against heavy infantry and cavalry and can use stealth; Skull Knights hit hard with area damage.',
      'The War Chief doubles XP from nearby kills; Warrior Priests count as two units at the Community Plaza.',
    ],
    weaknesses: [
      'No field artillery: Arrow Knights are their anti-artillery and anti-building unit, but nothing compares to Falconets or Heavy Cannons.',
      'Mostly melee and all infantry, so artillery can wreck an advancing army.',
      'Military production depends on War Huts and Nobles\' Huts; Skull Knights are slow to train.',
    ],
    gameplan: 'Masses War Hut infantry (Otontin Slingers, Coyote Runners, Puma Spearmen), then Nobles\' Hut knights such as Eagle Runner, Jaguar Prowl and Arrow Knights.',
    exploit: [
      'Artillery shreds advancing Aztec infantry.',
      'Destroy War Huts and Nobles\' Huts to cut their production.',
      'Coyote Runners are good against skirmishers and artillery, so keep those behind your front line.',
    ],
    deck: {
      core: ['3 Villagers', '4 Villagers', 'Calendar Ceremony', 'Calmecac'],
      aggro: ['5 Coyote Runners', '9 Otontin Slingers', '6 Puma Spearmen', 'Coyote Combat', 'War Hut Training'],
      eco: ['6 Eagle Runner Knights', '10 Coyote Runners', 'Knight Hitpoints', 'Knight Attack', '7 Arrow Knights', 'Ruthlessness'],
    },
  },
  {
    id: 'haudenosaunee',
    identity: 'Travois build most buildings for free; Light Cannons, Rams and Mantlets give them siege; Tomahawks and Forest Prowlers.',
    power: [4, 4, 4], eco: 4, mobility: 3,
    openings: ['rush', 'semi-ff', 'ff'],
    army: { age2: ['tomahawk', 'aenna', 'kanya-horseman'], age3: ['forest-prowler', 'tomahawk', 'kanya-horseman', 'musket-rider', 'mantlet'], late: ['forest-prowler', 'musket-rider', 'light-cannon', 'mantlet'] },
    strengths: [
      'Travois build most buildings for free.',
      'Unlike other native civilizations they have artillery (Light Cannons), plus Rams and Mantlets for sieges.',
      'Tomahawks counter cavalry and shock troops; Forest Prowlers are efficient infantry killers.',
    ],
    weaknesses: [
      'Unimpressive cavalry.',
      'A weak navy, without the "Admiralty" card.',
      'Cannot mine coin directly: Villagers have to work a Tribal Marketplace next to a mine.',
    ],
    gameplan: 'Tomahawk, Aenna and Kanya Horseman pressure with siege support, then Forest Prowlers, Musket Riders and Light Cannons.',
    exploit: [
      'Skirmishers handle Tomahawks (heavy infantry).',
      'Their cavalry is weak, so cavalry fights favour you when Tomahawks are not around.',
      'Kill Rams and Mantlets before they reach your buildings.',
    ],
    deck: {
      core: ['3 Villagers', 'Forest Mother', '4 Villagers', 'Great House'],
      aggro: ['6 Tomahawks', '7 Aennas', '4 Kanya Horsemen', 'Warhut Warrior Attack', 'Warhut Warrior Hitpoints'],
      eco: ['8 Forest Prowlers', '6 Kanya Horsemen', '5 Musket Riders', 'Siege Combat', '5 Mantlets', 'Cavalry Hitpoints'],
    },
  },
  {
    id: 'lakota',
    identity: 'Cavalry civ with powerful, balanced cavalry but mediocre infantry; 200 population and no Houses needed.',
    power: [4, 4, 3], eco: 3, mobility: 5,
    openings: ['raid', 'rush', 'semi-ff'],
    army: { age2: ['axe-rider', 'bow-rider', 'cetan-bowman'], age3: ['axe-rider', 'bow-rider', 'rifle-rider', 'wakina-rifleman'], late: ['rifle-rider', 'axe-rider', 'tashunke-prowler'] },
    strengths: [
      'Very powerful and balanced cavalry; the War Chief aura makes nearby units faster.',
      'Start at 200 population with no Houses needed, and among the fastest to reach the maximum villager count.',
      'With their cards, Teepees boost the hitpoints and attack of nearby units, and the boosts stack (build limit 20).',
    ],
    weaknesses: [
      'Cannot build walls until the Industrial Age.',
      'Weak against Pikemen and Musketeers.',
      'Weak late-game economy (few farm and estate cards); coin needs a Tribal Marketplace.',
    ],
    gameplan: 'Short, quick cavalry attacks led by the War Chief, harassing weak spots in your economy.',
    exploit: [
      'Pikemen and Musketeers trade well against Lakota troops.',
      'Fortify early — they cannot wall until the Industrial Age.',
      'Drag the game out: their late-game economy is weak.',
    ],
    deck: {
      core: ['3 Villagers', 'Friendly Territory', 'Winter Counts', 'TEAM Buffalo Hunt'],
      aggro: ['4 Axe Riders', '7 Cetan Bowmen', 'Cavalry Damage', 'Leman Trade Muskets', '6 Club Warriors'],
      eco: ['5 Rifle Riders', '5 Axe Riders', 'Cavalry Combat', 'Marauders', '9 Wakina Rifles', 'Counting Coup'],
    },
  },
  {
    id: 'inca',
    identity: 'Kancha Houses produce food; Tambos replace Trading Posts; free Chasquis; garrisonable Kallankas and Strongholds.',
    power: [4, 4, 3], eco: 4, mobility: 3,
    openings: ['rush', 'semi-ff', 'boom'],
    army: { age2: ['jungle-bowman', 'plumed-spearman', 'chimu-runner'], age3: ['bolas-warrior', 'jungle-bowman', 'plumed-spearman', 'huaraca'], late: ['bolas-warrior', 'maceman', 'huaraca'] },
    strengths: [
      'Each Kancha House produces 0.6 food per second.',
      'Military units garrison in Kallankas and Strongholds; Tambos on native settlements are harder to siege than Trading Posts.',
      'Bolas Warriors slow enemies with area attacks and are good against cavalry; Plumed Spearmen are anti-cavalry.',
    ],
    weaknesses: [
      'Stronger early than late: they struggle against late-game Europeans with Factories and better units.',
      'Minor civilization alliances cost 25% more.',
      'Community Plaza ceremonies need constant attention.',
    ],
    gameplan: 'Plays like the Aztecs with a defensive bent: early unit shipments and Chasqui harassment, using Tambos as forward shipment points to hit your Town Center.',
    exploit: [
      'Survive the early aggression — the Inca struggle in the late game.',
      'Avoid fighting next to garrisoned Kallankas and Strongholds.',
      'Keep villagers close; Chasquis are used to harass them.',
    ],
    deck: {
      core: ['3 Villagers', 'Alpaca Wool', 'Sapa Inca', 'Llama Lifestyle'],
      aggro: ['6 Jungle Bowmen', '5 Plumed Spearmen', '6 Chimu Runners', 'Curare'],
      eco: ['8 Bolas Warriors', '9 Jungle Bowmen', 'Ranged Infantry Attack', 'Ranged Infantry Hitpoints', '7 Huaracas', 'Melee Infantry Combat'],
    },
  },
  {
    id: 'chinese',
    identity: 'Banner armies train mixed blocks of units; Villages instead of Houses; 220 population; Consulate and Wonders.',
    power: [4, 4, 4], eco: 4, mobility: 3,
    openings: ['semi-ff', 'rush', 'ff'],
    army: { age2: ['chu-ko-nu', 'qiang-pikeman', 'steppe-rider'], age3: ['arquebusier', 'changdao-swordsman', 'keshik', 'steppe-rider', 'flamethrower'], late: ['arquebusier', 'changdao-swordsman', 'meteor-hammer', 'hand-mortar'] },
    strengths: [
      'Banner armies raise large armies quickly, giving great rushing capabilities.',
      'The largest population limit (220); Villages give more population than Houses.',
      'Cards such as "Confucius\' Gift" make shipments arrive very fast.',
    ],
    weaknesses: [
      'Most of their units are weaker than other civilizations\' equivalents.',
      'Banner armies are expensive, and some units in a banner can be dead weight (e.g. Qiang Pikemen against Musketeers).',
      'Villages cost more than Houses and are limited to six.',
    ],
    gameplan: 'Masses banner armies (Old Han, Standard, Territorial) from the Commerce Age, with Keshiks and Steppe Riders for raids.',
    exploit: [
      'Pick units that make part of each banner army dead weight (e.g. Musketeers against Old Han Army pikemen).',
      'Hold a failed banner-army rush and they have wasted a lot of resources.',
      'Light artillery punishes big infantry clumps.',
    ],
    deck: {
      core: ['Northern Refugees', 'Year of the Goat', 'Western Refugees', 'Advanced Rice Paddy'],
      aggro: ['8 Chu Ko Nus', '9 Qiang Pikemen', '7 Steppe Riders', 'Standard Army Hitpoints', 'Mongolian Scourge'],
      eco: ['10 Arquebusiers', '10 Changdao Swordsmen', '10 Keshiks', 'Territorial Army Combat', 'Year of the Ox', 'New Army'],
    },
  },
  {
    id: 'indians',
    identity: 'Villagers cost wood; a free Villager with most shipments; Sepoys, Gurkhas, camel cavalry and elephants.',
    power: [3, 4, 5], eco: 4, mobility: 3,
    openings: ['semi-ff', 'ff', 'rush'],
    army: { age2: ['sepoy', 'rajput', 'sowar'], age3: ['sepoy', 'gurkha', 'sowar', 'zamburak'], late: ['sepoy', 'gurkha', 'mahout-lancer', 'howdah', 'flail-elephant'] },
    strengths: [
      'Hindu Villagers cost wood instead of food, and a free Villager comes with every shipment except TEAM and INFINITE cards.',
      'Sowars (camels) are good against archers, skirmishers and artillery; Zamburaks against cavalry; Gurkhas are long-range skirmishers.',
      'Powerful elephants, and Mansabdar units with strong auras.',
    ],
    weaknesses: [
      'Home City shipments need 9% more XP, and Villagers cannot gather food from livestock (it generates XP instead).',
      'Elephants cost a lot and take much population, and fall quickly to counter-cavalry, especially War Wagons.',
      'Villager training competes with buildings and army for wood.',
    ],
    gameplan: 'Sepoys, Rajputs and camel cavalry from the Commerce Age, then Gurkhas, Zamburaks and finally elephants.',
    exploit: [
      'Anti-cavalry units (and War Wagons) beat their elephants.',
      'Raid their wood: Villagers cost wood.',
      'Kill Mansabdars — the units around them lose their aura.',
    ],
    deck: {
      core: ['Favorable Karma', 'The Mystical Syllable', 'Goraksha', 'Advanced Rice Paddy'],
      aggro: ['5 Sepoy', '4 Sowars', '5 Rajputs', 'Camel Attack', 'Dravidian Martial Arts'],
      eco: ['8 Gurkhas', '9 Sepoy', '6 Sowars', '9 Zamburaks', 'Elephant Combat', 'Tame Elephants'],
    },
  },
  {
    id: 'japanese',
    identity: 'Shrines attract animals for a resource trickle; most cards can be sent twice; Samurai and Yumi Archers.',
    power: [3, 4, 5], eco: 4, mobility: 3,
    openings: ['semi-ff', 'ff', 'rush'],
    army: { age2: ['ashigaru-musketeer', 'yumi-archer', 'samurai'], age3: ['ashigaru-musketeer', 'yumi-archer', 'naginata-rider', 'yabusame-archer', 'flaming-arrow'], late: ['samurai', 'naginata-rider', 'flaming-arrow'] },
    strengths: [
      'Shrines attract animals and generate a steady resource trickle; the Toshogu Shrine boosts them.',
      'Most Home City cards can be sent twice.',
      'Samurai deal area damage; Naginata Riders kill archers, skirmishers and artillery; Yabusame Archers counter cavalry and artillery.',
    ],
    weaknesses: [
      'Villagers cannot hunt, so the early economy starts slowly; Villager limit of 75.',
      'Shrine output depends on placing them near animals.',
      'Defence relies on Castles.',
    ],
    gameplan: 'Shrine economy into Ashigaru Musketeers and Yumi Archers, then Samurai, Naginata Riders and Flaming Arrows.',
    exploit: [
      'Pressure early while their food is slow (no hunting).',
      'Destroy Shrines: it cuts their trickle and frees the animals for you.',
      'Skirmishers out-trade Ashigaru Musketeers (heavy infantry).',
    ],
    deck: {
      core: ['2 Villagers', '2 Shrine Wagons', 'Heavenly Kami', '5 Shrine Wagons'],
      aggro: ['5 Ashigaru Musketeers', '5 Yumi Archers/5 Meiji Riflemen', 'Ashigaru Musketeer Attack', 'Yumi Archer Attack'],
      eco: ['8 Ashigaru Musketeers', '9 Yumi Archers/9 Meiji Riflemen', '5 Naginata Riders/5 Meiji Uhlans', 'Way of the Bow', '2 Flaming Arrows', 'Daimyo Kiyomasa'],
    },
  },
  {
    id: 'ethiopians',
    identity: 'Influence economy from Mountain Monasteries on mines and the Livestock Market; Shotel Warriors, Gascenya and Neftenya.',
    power: [4, 4, 4], eco: 4, mobility: 3,
    openings: ['rush', 'semi-ff', 'ff'],
    army: { age2: ['shotel-warrior', 'gascenya', 'javelin-rider'], age3: ['neftenya', 'shotel-warrior', 'oromo-warrior', 'gascenya'], late: ['neftenya', 'oromo-warrior', 'sebastopol-mortar'] },
    strengths: [
      'Mountain Monasteries on mines gather coin and influence; a free Mountain Monastery Builder comes with every age-up.',
      'Shotel Warriors are fast shock troops good against light infantry; Neftenya are skirmishers with high hitpoints.',
      'Native warriors and artillery are upgraded for free with every age-up.',
    ],
    weaknesses: [
      'Influence is slow to gather early, which limits natives and mercenaries.',
      'Artillery costs influence and can only be trained at the Palace.',
      'Palaces are not as good as a Fort.',
    ],
    gameplan: 'Shotel Warriors and Gascenya in the Commerce Age, then Neftenya and Oromo Warriors.',
    exploit: [
      'Shotels are good against light infantry — don\'t answer them with skirmishers.',
      'Raid the Mountain Monasteries on mines.',
      'Their artillery comes only from the Palace: destroy it to stop production.',
    ],
    deck: {
      core: ['Trinity', 'Oromo Migrations', 'Lalibela Rock Church', '4 Villagers'],
      aggro: ['6 Shotel Warriors', '6 Gascenya', 'Gascenya Damage', 'Gascenya Hitpoints', 'Mass Levies'],
      eco: ['7 Neftenya', '9 Shotel Warriors', '4 Oromo Warriors', 'Hand Infantry Combat', 'Zebenyas', '1 Sebastopol Mortar'],
    },
  },
  {
    id: 'hausa',
    identity: 'A free Sanga Cattle with every shipment; Universities; Fulani Archers, Raiders, Maigadi and Lifidi Knights.',
    power: [4, 4, 4], eco: 4, mobility: 4,
    openings: ['rush', 'raid', 'semi-ff'],
    army: { age2: ['fulani-archer', 'raider', 'maigadi'], age3: ['fulani-archer', 'lifidi-knight', 'raider', 'javelin-rider'], late: ['lifidi-knight', 'fulani-archer', 'maigadi'] },
    strengths: [
      'A Sanga Cattle with every shipment secures influence from the Livestock Market.',
      'Universities provide unique technologies and generate influence (boosted by Griots).',
      'Raiders are mobile cavalry good against light infantry and villagers; Fulani Archers are good against heavy infantry and ranged cavalry.',
    ],
    weaknesses: [
      'Home City shipments need 8% more XP.',
      'Influence is slow early; artillery costs influence and can only be trained at the Palace.',
      'Griots are hard to use well.',
    ],
    gameplan: 'Raider harassment and Fulani Archer and Maigadi pressure, then Lifidi Knights.',
    exploit: [
      'Keep villagers safe — Raiders are good against them.',
      'Use hand cavalry, not ranged cavalry, against Fulani Archers.',
      'Their artillery comes only from the Palace.',
    ],
    deck: {
      core: ['Emir of Katsina', 'Hausa Kingdom', 'Advanced Agriculture', 'University of Timbuktu'],
      aggro: ['7 Fulani Archers', '5 Raiders', 'Hand Cavalry Damage', 'Hand Cavalry Hitpoints', 'Zazzau Cavalry'],
      eco: ['9 Fulani Archers', '5 Lifidi Knights', 'Fulani Archer Combat', 'Counter Cavalry Tactics', '8 Javelin Riders', 'Fodio Tactics'],
    },
  },
  {
    id: 'united-states',
    identity: 'Federal States add cards and bonuses each age; the General builds Forts; Regulars, Sharpshooters, Carbine Cavalry and Gatling Guns.',
    power: [3, 4, 5], eco: 4, mobility: 3,
    openings: ['semi-ff', 'ff', 'rush'],
    army: { age2: ['state-militia', 'regular', 'hussar'], age3: ['regular', 'sharpshooter', 'carbine-cavalry', 'hussar', 'gatling-gun'], late: ['regular', 'sharpshooter', 'gatling-gun', 'heavy-cannon'] },
    strengths: [
      'Federal States add Home City cards and grant 200–500 XP with each age-up.',
      'Regulars have more range than any other Musketeer; Sharpshooters gain range with each upgrade; Carbine Cavalry is good against heavy cavalry and artillery.',
      'Starts with a Collection of Books (100 XP) for a fast first shipment; the General can build Forts.',
    ],
    weaknesses: [
      'Starts with only 21 cards in the deck; Settler limit of 90.',
      'Economic bonuses mostly make future economy cheaper rather than speeding up military production.',
      'Poor Federal State or card choices can leave them behind.',
    ],
    gameplan: 'State Militia, Regulars and Hussars early, then Sharpshooters, Carbine Cavalry and Gatling Guns.',
    exploit: [
      'Pressure early — their economic bonuses depend on shipments.',
      'Sharpshooters have low hitpoints: cavalry dives them.',
      'Scout for the General: it can build Forts.',
    ],
    deck: {
      core: ['Virginia General Assembly', 'Hamiltonian Economics', 'Washington Lumber Mills', 'Irish Immigrants'],
      aggro: ['5 Regulars', '8 State Militia', 'Long Rifles', 'Springfield Armory', 'Lee\'s Legion'],
      eco: ['8 Regulars', '7 Sharpshooters', '5 Carbine Cavalry', 'Coffee Mill Guns', 'Rolling Artillery', 'United States Army'],
    },
  },
  {
    id: 'mexicans',
    identity: 'Federal States and revolutions from the Commerce Age; Haciendas and the Padre; Insurgentes, Soldados and Chinacos.',
    power: [4, 4, 4], eco: 4, mobility: 4,
    openings: ['rush', 'semi-ff', 'ff'],
    army: { age2: ['insurgente', 'salteador', 'chinaco'], age3: ['soldado', 'salteador', 'chinaco', 'dragoon', 'falconet'], late: ['soldado', 'chinaco', 'heavy-cannon'] },
    strengths: [
      'Can revolt from the Commerce Age, and some revolutions can revert to Mexico.',
      'Insurgentes are good against cavalry and buildings; Soldados are very sturdy heavy infantry.',
      'Chinacos are lance-armed heavy cavalry, good against skirmishers and able to hold their own against cavalry.',
    ],
    weaknesses: [
      'Haciendas are expensive; Settler limit of 85.',
      'A jack of all trades, master of none.',
      'Bad Federal State or revolution choices can cripple their strategy.',
    ],
    gameplan: 'Insurgente and Salteador pressure with Chinacos, then Soldados, Dragoons and artillery, with an early revolution as an option.',
    exploit: [
      'Punish an early Hacienda investment with pressure.',
      'Skirmishers out-trade Soldados (heavy infantry).',
      'Insurgentes are good against cavalry and buildings — answer them with infantry, not cavalry.',
    ],
    deck: {
      core: ['Alhóndiga de Granaditas', '4 Settlers', '5 Settlers', 'Comandante'],
      aggro: ['10 Insurgentes', '5 Salteadores', '3 Chinacos', 'Machetes', 'Chipotle Tactics'],
      eco: ['6 Soldados', '8 Salteadores', '5 Chinacos', 'Cavalry Combat', 'Leather Soldiers', '2 Falconets'],
    },
  },
];

export const profileById = Object.fromEntries(PROFILES.map((p) => [p.id, p])) as Record<string, CivProfile>;
