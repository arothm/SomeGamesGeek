# SomeGamesGeek

Game data, strategy and matchups — for geeks. There's no landing page: the **Game** menu in the header switches games, and `/` opens the game you used last (stored in `localStorage`, first game otherwise). Each game has its own section, theme and 1v1 advisor:

- [Age of Empires III: Definitive Edition](#age-of-empires-iii-definitive-edition) (`/aoe3de`) — parchment & gold theme
- [Age of Empires IV](#age-of-empires-iv) (`/aoe4`) — heraldic night blue, azure & old gold theme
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

## Age of Empires IV

- **Overview** (`/aoe4`): all 25 civilizations and variants, grouped by the release that added them.
- **Civilizations** (`/aoe4/civs`): focus, difficulty and unique units. Each civ page has the wiki overview and strengths, civ bonuses, starting resources, landmarks per age (the Knights Templar's Commanderies too), the full unit roster by category with the age the civ gets each unit, and unique technologies with cost and effect.
- **Units** (`/aoe4/units?civ=english&type=ranged`): every unit with cost, HP, attack, armor, range and speed; ranges such as `70–95` go from the first tier to Elite. Each unit page shows its stats per tier (Early, Regular, Veteran, Elite, or per age), bonus damage, the civs that have it, the wiki's tactics section, and computed "strong against / weak against" lists for the Feudal, Castle or Imperial Age.
- **1v1 Advisor** (`/aoe4/1v1?you=english&vs=french`): edge per age, a recommended opening (Feudal aggression, Fast Castle, Feudal defence into Castle, or defend and out-scale) with a step-by-step plan, which landmark to build in each age, an army for the Feudal, Castle and Imperial Ages with reasons, what the opponent will likely field, their counters to your army, both sides' advantages, the opponent's roster gaps, and a unit-vs-unit efficiency matrix.

### Data

`npm run scrape:aoe4` reads the [AoE wiki](https://ageofempires.fandom.com/wiki/Age_of_Empires_IV) through its API (same throttling and caching, cache in `scripts/.cache/aoe4/`, about 20 requests from an empty cache) and writes `src/games/aoe4/data/*.json`:

- `Template:4icons` is the wiki's registry of every AoE IV civ, unit, building, technology and landmark (name, icon file, page). It decides what gets fetched.
- Units come from `{{Infobox AoE4 unit}}`: tiered stats (`70 <small>(Regular)</small><br />80 <small>(Veteran)</small>`), bonus damage, ranged resistance for siege, charge damage, the age per civ ("Dark Age for Mongols and Golden Horde"), and availability from `{{AoE4 Unit Availability}}` (civs listed there get a replacement unit instead).
- Buildings and landmarks come from `{{Infobox building}}`, technologies from `{{Techbox}}`, and civs from `{{Infobox civilization}}` plus their page sections (bonuses, landmarks per age, unique units and technologies). Variant civs that only point at their parent's landmarks (`#lsth`) get the parent's.

Icons come from the game itself: `scripts/extract-aoe4-icons.mjs` reads a local Age of Empires IV install (default `D:/SteamLibrary/steamapps/common/Age of Empires IV`, override with `--game="<path>"`). It:

1. opens Relic's `.sga` archives in `cardinal/archives/` (`scripts/lib/sga.mjs`, versions 10 and 11, zlib entries),
2. reads the attribute files in `Attrib.sga` (`scripts/lib/rgd.mjs`: squad, entity, upgrade and race blueprints). Each blueprint pairs an icon path with a display-name string, and `LocaleEnglish.sga` turns that string into the name the wiki uses, so "Longbowman" becomes `races/english/units/archer_2`. Civ flags come from the race blueprints,
3. decodes the icons, which are BC7 textures (`.rrtex`) in `UIArt.sga` (`scripts/lib/rrtex.mjs`, pure JS), and writes small WebP files to `public/img/aoe4/` (about 5 MB).

755 of the 768 images match. The rest are 3 generic ship classes, the Skâne Crossbowman, the House of Wisdom wings and two other techs, and they fall back to the wiki's image URL in the browser. The script skips files that already exist (`--force` re-extracts), `--report` lists every match, and `--dry-run` matches without writing. The scripts never download from the wiki's image CDN.

```powershell
npm run icons:aoe4
```

### How the 1v1 advisor works

Unlike AoE III there are no hand-written civ profiles: everything comes from the scraped data.

- `engine/combat.ts` estimates how cost-efficient unit A is against unit B at a given age. It uses the tier each unit is at in that age, damage per hit (base plus class bonuses, minus melee or ranged armor, with siege ranged resistance), rate of fire, HP and cost (batch-trained units are priced per unit). It then applies a Lanchester square-law estimate with free volleys for ranged units, contact limits for melee and area damage against infantry.
- `engine/matchup.ts` builds each civ's field army per age from its real roster (no villagers, scouts, spies, wall-breaking siege or spawned militia). It guesses what the opponent fields from each unit's general strength (signature units first), then picks your main unit plus support units that cover its counters. The edge per age gives the opening, and landmark descriptions decide the landmark picks: military or economy, depending on the plan.

It ignores technologies, blacksmith upgrades and micro, so treat it as a starting point.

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

## Accounts and memberships (server)

The site has one account system for every game: a username and a 6-digit PIN, no email (`src/account/`, header button, `/account` page). It needs `server/index.mjs`, a dependency-free Node 18+ server. Each account is one JSON file in `DATA_DIR/accounts/` holding the PIN hash, a little saved data per game (`GET`/`PUT /api/data/<game>`) and the membership state. The API is listed at the top of the file.

- PINs are stored only as salted scrypt hashes; a forgotten PIN can't be reset. Changing the PIN signs out every other device.
- 6 digits can be brute-forced, so the server limits it: 5 wrong PINs lock that username for 15 minutes (doubling each time, up to a day), one IP gets 20 wrong PINs an hour, 10 new accounts a day and 60 requests a minute.
- Sign-in is an HttpOnly, SameSite=Lax cookie signed with `SESSION_SECRET` (made and kept in `DATA_DIR/session-secret` when not set). Writes must be JSON, so other sites can't post forms to it.
- Old Forge Master saves (`DATA_DIR/fm-builds/`) become accounts the first time their owner signs in with the same username and PIN.

Locally, run `npm run server` next to `npm run dev` (Vite proxies `/api` to port 8787).

### Memberships (Gumroad)

Members-only features sit behind `<Members>` (`src/account/Members.tsx`) and, for saved data, `MEMBERS_ONLY_DATA` in the server. Today that is Forge Master's My Build. While neither Gumroad nor PayPal is configured, memberships are off and those features are open to everyone.

New memberships go through Gumroad, which takes cards, Apple Pay and Google Pay with no buyer account and pays out to a bank account. The product is a Gumroad **Membership** with a **license key** block in its content (the server checks every purchase by its key). To turn it on, set in `DATA_DIR/server.env`:

```sh
GUMROAD_PRODUCT_ID=...            # from the license key block on the product's Content tab
GUMROAD_PRODUCT_URL=https://you.gumroad.com/l/membership
GUMROAD_PRICE_LABEL=$1.99 every 6 months
GUMROAD_PING_KEY=...              # long random string, e.g. node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
GUMROAD_PING_SECRET_FILE=...      # optional: file holding Gumroad's ping signing secret
```

Then in Gumroad, Settings > Advanced > Ping endpoint: `https://your-domain/api/gumroad/ping/<GUMROAD_PING_KEY>`, and preferably turn on "Sign my pings" and put that secret in the file. Restart; the log says `Memberships on (Gumroad)`.

How it works:

- "Become a member" opens Gumroad's checkout in a new tab (`?wanted=true`). The link carries `sgg=<username>.<signature>`, which Gumroad sends back in the ping's `url_params`, so the payment lands on the right account and can't be pointed at someone else's. The site loads no payment scripts. With `PUBLIC_URL` set, the link also carries `referrer=<site>/account`, so Gumroad's "Continue shopping" button leads back to the site instead of Gumroad's marketplace (Gumroad has no setting to hide it).
- A ping is only a hint: the server takes its license key and asks Gumroad's license API (no secret needed) for the real state, then turns the membership on. The account tab checks every 5 seconds and turns "member" by itself.
- Memberships are re-read from Gumroad every 6 hours (and on "Check my membership"): cancelled ones run to the end of the period paid for, failed payments keep access while Gumroad retries, ended or refunded ones stop.
- Bought on Gumroad without the site's button? The account page no longer offers linking, but `POST /api/billing/link` with `{licenseKey}` (signed in) still links a purchase by the license key from the receipt.
- Members cancel or change their card from "Manage membership" in their Gumroad receipt email (Gumroad has no cancel API). Refunds: Gumroad > Sales > the sale > Refund.
- Testing: buying your own product on Gumroad makes a free test purchase. The server only accepts test purchases for `ADMIN_USERS` accounts.

PayPal (the previous setup) still runs for memberships taken through it: keep its `PAYPAL_*` settings while any are active. With only PayPal configured, new memberships go to PayPal as before (`scripts/paypal-setup.mjs` makes its product, plan and webhook).

### On a VPS

Build the site, run the server behind your web server, and set `TRUST_PROXY=1` so the limits see the real client IP and the cookie gets `Secure`:

```sh
npm ci && npm run build
PORT=8787 DATA_DIR=/var/lib/somegamesgeek TRUST_PROXY=1 node server/index.mjs
```

nginx, next to the existing static site:

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:8787;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 256k;
}
```

Or let the server serve the site too with `STATIC_DIR=dist` (it falls back to `index.html` for client routes). Keep it running with systemd or pm2, and back up `DATA_DIR`.

### Feedback

Every page has a Feedback button. Messages (category, game, page, text, an optional reply address, and the username only if the sender ticks the box) are stored one file each in `DATA_DIR/feedback/`, without IP addresses, and deleted after 12 months as the privacy notice promises. Limits: 5 an hour and 20 a day per IP, 500 a day in total, plus a hidden field that catches bots.

- `ADMIN_USERS=yourname` in `server.env` lets those accounts open the inbox at `/admin/feedback` (also linked from their account page) to mark messages done or delete them.
- `FEEDBACK_WEBHOOK_URL=https://discord.com/api/webhooks/...` (optional) also posts each new message to a Discord channel (a Slack incoming webhook works too), so you see it on your phone.

## Themes

Every game section sets `data-theme` on `<html>` (see `src/components/Layout.tsx`). `src/styles.css` defines a variable set per theme: `aoe3de` (parchment, gold, serif), `aoe4` (night blue, azure and old gold, engraved capitals, square banners) and `wildrift` (navy, teal, angular cut corners, condensed caps), over a neutral base used only outside a game (404). Theme-specific flourishes are scoped under `[data-theme=…]` or `.theme-…`. Each entry in the header's Game menu renders in its own game's theme.

## Adding another game

Put it under `src/games/<game-id>/` (data, pages, engine) and register its `image-sources.json` with `registerImageSources()` in its data module. Then add routes in `src/App.tsx`, an entry (title, genre, mark, nav, credit) in `GAMES` in `src/games/registry.tsx` — it appears in the header's Game menu — and a `[data-theme='<game-id>']` block in `src/styles.css`. For a new wiki, create a client with `createWiki(api, cacheDir)` from `scripts/lib/wiki.mjs` and add the game to `scripts/resolve-images.mjs`.

## Credits

- Age of Empires data: Age of Empires Series Wiki (Fandom), CC BY-SA 3.0. Age of Empires and its images © Microsoft / World's Edge; Age of Empires IV also © Relic Entertainment.
- Wild Rift data: League of Legends Wiki (Fandom), CC BY-SA 3.0; tiers, rates, current base stats, builds and counters from [WR-META](https://wr-meta.com/). League of Legends: Wild Rift and its images © Riot Games. SomeGamesGeek isn't endorsed by Riot Games.

This is an unofficial fan project.
