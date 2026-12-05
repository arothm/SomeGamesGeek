# SomeGamesGeek

Game data, strategy and matchups — for geeks. There's no landing page: the **Game** menu in the header switches games, and `/` opens the game you used last (stored in `localStorage`, first game otherwise). Each game has its own section, theme and 1v1 advisor:

- [Age of Empires III: Definitive Edition](#age-of-empires-iii-definitive-edition) (`/aoe3de`) — parchment & gold theme
- [League of Legends: Wild Rift](#league-of-legends-wild-rift) (`/wildrift`) — hextech navy & teal theme

## Run it

```powershell
npm install
npm run dev
```

## Age of Empires III: Definitive Edition

- **Civilizations**: bonuses, unique units, Home City cards (searchable by age), tech tree, wiki strategy and a competitive profile for all 24 civs.
- **Units**: sortable/filterable table of every unit with cost, HP, attacks, bonus multipliers and computed "strong against / weak against" lists.
- **1v1 Advisor** (`/aoe3de/1v1?you=british&vs=ottomans`): recommended opening and step-by-step plan, army combo per age with reasons, the opponent's counters to watch for, both sides' advantages, the opponent's weaknesses and how to exploit them, a 25-card deck, and a unit-vs-unit efficiency matrix.

### How the data works

| Step | Command | What it does |
| --- | --- | --- |
| Scrape | `node scripts/scrape-aoe3.mjs` | Reads civ pages, `/Strategy`, `/HCC` (cards) and `/Tree` subpages plus every unit/building page from the [AoE wiki](https://ageofempires.fandom.com/wiki/Age_of_Empires_III:_Definitive_Edition) via its MediaWiki API and writes `src/games/aoe3de/data/*.json`. |
| Icons | `node scripts/extract-game-icons.mjs` | Extracts icons from your local AoE3 DE install into `public/img/aoe3de/` as WebP (see below). |
| Images | `node scripts/resolve-images.mjs aoe3de` | Records which images exist locally and the wiki URL of the rest into `image-sources.json`. |
| Validate | `npm run check:aoe3` | Checks that every unit id and card name in the curated profiles exists in the scraped data. |

`npm run scrape:aoe3` runs the first two.

The scraper is deliberately polite: one request at a time with 1.5 s between requests, up to 50 pages per request, backoff on errors, and a disk cache in `scripts/.cache/` (git-ignored) so re-runs never hit the wiki again. A full scrape from an empty cache is about 20 requests.

#### Images

Icons come from the game itself: `scripts/extract-game-icons.mjs` reads a local Age of Empires III: Definitive Edition install (default `D:/SteamLibrary/steamapps/common/AoE3DE`, override with `--game="<path>"`). It:

1. opens the game's `.bar` archives (`scripts/lib/bar.mjs`, LZ4/zlib entries) and parses its binary XML (`scripts/lib/xmb.mjs`),
2. links each scraped unit, building, tech, Home City card and civ flag to its in-game icon via `protoy`, `techtreey`, `civs`, `homecity*.xml` and the English string table,
3. resizes the PNGs from `UI/UIResources*.bar` to small WebP files in `public/img/aoe3de/` (about 20 MB for ~2,500 icons).

It skips files that already exist (`--force` re-extracts). About 100 images have no in-game match (mostly native ceremonies and mercenary contracts); those fall back to the wiki's image URL, which loads fine in a browser. Scripted downloads from the wiki's image CDN get a Cloudflare bot challenge, so the scripts never download from it.

```powershell
npm run icons:aoe3
```

### How the 1v1 advisor works

- `src/games/aoe3de/profiles.ts` holds a hand-written profile per civ: power by phase, economy, mobility, preferred openings, core units per age, strengths, weaknesses, usual game plan, tips against them and key cards.
- `engine/counters.ts` estimates how cost-efficient unit A is against unit B from the scraped stats (damage, bonus multipliers, resistances, HP, cost, range) using a Lanchester square-law estimate, blended with the classic AoE3 counter triangle.
- `engine/matchup.ts` picks the opening from both civs' power curves, chooses the main unit that best counters the enemy's core army plus support units that cover its counters, and lists advantages and weaknesses.
- `engine/deck.ts` builds a 25-card deck: the civ's key cards for the opening, then shipments and upgrades for the recommended army and economy cards, split by age.

Advice is a starting point. Balance patches change things, so update `profiles.ts` as the meta moves.

## League of Legends: Wild Rift

- **Overview** (`/wildrift`): top picks per lane this patch, plus champions by lane.
- **Champions** (`/wildrift/champions`): filter by lane and class, sort by tier, win, pick or ban rate, pick a rank bracket. Each page has this patch's tier and rates per lane, WR-META's current build (start, core, boots, full build, runes, spells, skill order), counters and the items to buy against the champion, abilities, base stats with a level slider, a kit summary and the advisor's best and worst matchups.
- **Items** (`/wildrift/items`): the shop with stats, passives and build paths; search also matches effect text. Items newer than the wiki's list come from WR-META's tooltips.
- **Runes & spells** (`/wildrift/runes`): all five rune paths and the summoner spells.
- **1v1 Matchup** (`/wildrift/1v1?you=ahri&vs=yasuo&lane=Mid`): verdict, lane plan by phase, the opponent's abilities to respect and how to play around them, both sides' advantages, the opponent's weaknesses and how to exploit them, an adapted item build, runes and summoner spells, and a stat comparison.

### Data

`npm run scrape:wildrift` reads the [League of Legends Wiki](https://leagueoflegends.fandom.com/wiki/Wild_Rift) through its API (same throttling and caching as above, cache in `scripts/.cache/wildrift/`, about 25 requests from an empty cache):

- `Module:ChampionDataWR/data`, `Module:WRItemData/data` and `Module:SpellDataWR/data` are Lua tables, parsed by `scripts/lib/lua-table.mjs`;
- `<Champion>/WR` pages give abilities (inline, or through `Template:WR Data <Champion>/<n>`) and recommended builds;
- `Template:WR rune path infobox/*` and `Template:Rune data <Rune> (Wild Rift)` give the runes.

Wiki gaps the site works around:

- Many champions still have placeholder base stats (`1`) in the Wild Rift data. These show as "—". Attack range and move speed are filled from the PC game's data on the same wiki and marked "est.".
- 70 champions have no lane or subclass. `FALLBACK` in `src/games/wildrift/data.ts` fills them from community consensus, and the champion page says "estimated".
- A few champions have no ability data, and some newer champions have no data at all (listed in `meta.json`).

Wild Rift isn't on PC, so there is no local install to extract icons from. Images load from the wiki's image CDN in the browser (`image-sources.json`). The scripts never download from it.

#### WR-META

`npm run scrape:wrmeta` reads the free champion guide pages of [WR-META](https://wr-meta.com/) (174 pages, one request every 2.5 s with an honest User-Agent, cached for 24 h in `scripts/.cache/wrmeta/`; `--cached` re-parses the cache without any request, and champion names as arguments limit the run). `robots.txt` allows these pages. It writes `src/games/wildrift/data/wrmeta.json`:

- tier, win, pick and ban rate, trend and score per lane and rank bracket (Diamond+, Master+, Challenger, Legendary), and the patch;
- current base stats (they replace the wiki's, which are often placeholders or outdated);
- the build per lane: spells, start, core, boots, full build, runes and skill order;
- counters: the free threat lists (minor, even) and duo synergies, plus counter items;
- an item, rune and spell catalog from the icon tooltips, for things newer than the wiki's lists;
- abilities for champions the wiki has no Wild Rift page for yet (34 of them), with title, subclass and range from the PC data. When the PC data contradicts WR-META's classes it's dropped (the wiki's PC entry for Ambessa is a copy of Mel's).

What it doesn't take: the site's written guides (tips, strengths and weaknesses), and anything behind WR-META PRO: major and extreme threats, strong and ideal synergies, game plans, power spikes, the PRO tier list and analytics. Those are never requested and never inferred. Pages with no data (champions not in Wild Rift yet) are listed in `placeholders` and skipped. The site credits and links WR-META wherever its data shows. Its images (champion portraits, new items and runes) are hotlinked in the browser; the script downloads none.

### How the matchup advisor works

- `engine/kit.ts` reads each kit from the ability text: hard and soft crowd control, dashes, healing, shields, stealth, cleanses, executes, true damage, minion-blockable skill shots, ranges and cooldowns. It also maps the champion to an archetype (marksman, burst mage, juggernaut, …) with a power curve (early, mid, late). `CURVE_TWEAKS` holds community knowledge about lane bullies and scalers.
- `engine/matchup.ts` scores lane and game phases from the differences between the two kits, adds the classic class counters, then weighs in WR-META: the threat level each champion's page gives the other (averaged from both pages) and the win-rate gap this patch. Every term is antisymmetric, so A vs B is the mirror of B vs A. It writes the plan, the advantages (WR-META's points first), the weaknesses and the threats.
- `engine/build.ts` starts from WR-META's current build for the lane, else the wiki's best-fitting recommended loadout, else an archetype template. It then adapts the boots, enchant, anti-heal, defensive and penetration items, the secondary rune and the summoner spells to the opponent, explaining each change.

## Themes

Every game section sets `data-theme` on `<html>` (see `src/components/Layout.tsx`). `src/styles.css` defines a variable set per theme: `aoe3de` (parchment, gold, serif) and `wildrift` (navy, teal, angular cut corners, condensed caps), over a neutral base used only outside a game (404). Theme-specific flourishes are scoped under `[data-theme=…]` or `.theme-…`. Each entry in the header's Game menu renders in its own game's theme.

## Adding another game

Put it under `src/games/<game-id>/` (data, pages, engine) and register its `image-sources.json` with `registerImageSources()` in its data module. Then add routes in `src/App.tsx`, an entry (title, genre, mark, nav, credit) in `GAMES` in `src/games/registry.tsx` — it appears in the header's Game menu — and a `[data-theme='<game-id>']` block in `src/styles.css`. For a new wiki, create a client with `createWiki(api, cacheDir)` from `scripts/lib/wiki.mjs` and add the game to `scripts/resolve-images.mjs`.

## Credits

- Age of Empires data: Age of Empires Series Wiki (Fandom), CC BY-SA 3.0. Age of Empires and its images © Microsoft / World's Edge.
- Wild Rift data: League of Legends Wiki (Fandom), CC BY-SA 3.0; tiers, rates, current base stats, builds and counters from [WR-META](https://wr-meta.com/). League of Legends: Wild Rift and its images © Riot Games. SomeGamesGeek isn't endorsed by Riot Games.

This is an unofficial fan project.
