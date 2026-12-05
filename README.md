# SomeGamesGeek

Game data, strategy and matchups — for geeks. The first game is **Age of Empires III: Definitive Edition**.

- **Civilizations**: bonuses, unique units, Home City cards (searchable by age), tech tree, wiki strategy and a competitive profile for all 24 civs.
- **Units**: sortable/filterable table of every unit with cost, HP, attacks, bonus multipliers and computed "strong against / weak against" lists.
- **1v1 Advisor** (`/aoe3de/1v1?you=british&vs=ottomans`): recommended opening and step-by-step plan, army combo per age with reasons, the opponent's counters to watch for, both sides' advantages, the opponent's weaknesses and how to exploit them, a 25-card deck, and a unit-vs-unit efficiency matrix.

## Run it

```powershell
npm install
npm run dev
```

## How the data works

| Step | Command | What it does |
| --- | --- | --- |
| Scrape | `node scripts/scrape-aoe3.mjs` | Reads civ pages, `/Strategy`, `/HCC` (cards) and `/Tree` subpages plus every unit/building page from the [AoE wiki](https://ageofempires.fandom.com/wiki/Age_of_Empires_III:_Definitive_Edition) via its MediaWiki API and writes `src/games/aoe3de/data/*.json`. |
| Icons | `node scripts/extract-game-icons.mjs` | Extracts icons from your local AoE3 DE install into `public/img/aoe3de/` as WebP (see below). |
| Images | `node scripts/resolve-images.mjs` | Records which images exist locally and the wiki URL of the rest into `image-sources.json`. |
| Validate | `npm run check:aoe3` | Checks that every unit id and card name in the curated profiles exists in the scraped data. |

`npm run scrape:aoe3` runs the first two.

The scraper is deliberately polite: one request at a time with 1.5 s between requests, up to 50 pages per request, backoff on errors, and a disk cache in `scripts/.cache/` (git-ignored) so re-runs never hit the wiki again. A full scrape from an empty cache is about 20 requests.

### Images

Icons come from the game itself: `scripts/extract-game-icons.mjs` reads a local Age of Empires III: Definitive Edition install (default `D:/SteamLibrary/steamapps/common/AoE3DE`, override with `--game="<path>"`). It:

1. opens the game's `.bar` archives (`scripts/lib/bar.mjs`, LZ4/zlib entries) and parses its binary XML (`scripts/lib/xmb.mjs`),
2. links each scraped unit, building, tech, Home City card and civ flag to its in-game icon via `protoy`, `techtreey`, `civs`, `homecity*.xml` and the English string table,
3. resizes the PNGs from `UI/UIResources*.bar` to small WebP files in `public/img/aoe3de/` (about 20 MB for ~2,500 icons).

It skips files that already exist (`--force` re-extracts). About 100 images have no in-game match (mostly native ceremonies and mercenary contracts); those fall back to the wiki's image URL, which loads fine in a browser. Scripted downloads from the wiki's image CDN get a Cloudflare bot challenge, so the scripts never download from it.

```powershell
npm run icons:aoe3
```

## How the 1v1 advisor works

- `src/games/aoe3de/profiles.ts` holds a hand-written profile per civ: power by phase, economy, mobility, preferred openings, core units per age, strengths, weaknesses, usual game plan, tips against them and key cards.
- `engine/counters.ts` estimates how cost-efficient unit A is against unit B from the scraped stats (damage, bonus multipliers, resistances, HP, cost, range) using a Lanchester square-law estimate, blended with the classic AoE3 counter triangle.
- `engine/matchup.ts` picks the opening from both civs' power curves, chooses the main unit that best counters the enemy's core army plus support units that cover its counters, and lists advantages and weaknesses.
- `engine/deck.ts` builds a 25-card deck: the civ's key cards for the opening, then shipments and upgrades for the recommended army and economy cards, split by age.

Advice is a starting point. Balance patches change things, so update `profiles.ts` as the meta moves.

## Adding another game

Put it under `src/games/<game-id>/` (data, pages, engine), add routes in `src/App.tsx` and a card on `src/pages/Home.tsx`.

## Credits

Text and data: Age of Empires Series Wiki (Fandom), CC BY-SA 3.0. Age of Empires and its images © Microsoft / World's Edge. This is an unofficial fan project.
