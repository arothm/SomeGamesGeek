import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { GAMES, lastGame } from '../games/registry';

/* The landing page: one tall tile per game. Each tile is built from that game's own pieces
   (flags, crests, loading-screen art, items) and styled like that game's menus. */

const A3 = '/img/aoe3de';
const A4 = '/img/aoe4';
const FM = '/img/forgemaster';

const A2 = '/img/aoe2de';
const LOL = '/img/lol/champions';

const AOE2_CRESTS = ['britons', 'franks', 'byzantines', 'mongols', 'japanese', 'aztecs', 'vikings', 'persians', 'teutons', 'ethiopians', 'khmer', 'spanish',
  'magyars', 'saracens', 'maya', 'poles', 'goths', 'hindustanis', 'celts', 'malians', 'chinese', 'sicilians', 'turks', 'berbers'].map((c) => `${A2}/civs/${c}.webp`);
const LOL_FACES = ['garen', 'lux', 'zed', 'jinx', 'thresh', 'leona', 'darius', 'annie', 'lee-sin', 'ashe', 'braum', 'orianna',
  'vi', 'ezreal', 'nasus', 'katarina', 'ekko', 'sona', 'riven', 'malphite', 'syndra', 'ornn', 'kaisa', 'irelia'].map((c) => `${LOL}/${c}.webp`);
const AOE3_FLAGS = ['flag-britishde', 'flag-frenchde', 'flag-spanishde', 'flag-portuguesede', 'flag-dutchde', 'flag-russiande', 'flag-germande', 'flag-ottomande',
  'flag-japanesede', 'flag-chinesede', 'flag-indiande', 'flag-aztecde', 'flag-incande', 'flag-iroquoisde', 'flag-siouxde', 'flag-swedishde',
  'flag-italiande', 'flag-maltesede', 'flag-mexicande', 'flag-american-act3-aoe3de', 'flag-ethiopian-aoe3de', 'flag-hausa', 'aoe3de-flag-danes', 'aoe3de-flag-poles']
  .map((f) => `${A3}/flags/${f}.webp`);
const AOE4_CRESTS = ['english', 'french', 'hre', 'rus', 'mongols', 'chinese', 'delhi-sultanate', 'abbasid-dynasty', 'ottomans', 'malians', 'byzantines', 'japanese',
  'ayyubids', 'jeanne-d-arc', 'order-of-the-dragon', 'zhu-xis-legacy', 'knights-templar', 'house-of-lancaster', 'golden-horde', 'macedonian-dynasty',
  'sengoku-daimyo', 'tughlaq-dynasty', 'vikings', 'scots'].map((c) => `${A4}/civs/${c}-aoe4.webp`);
const FM_ITEMS = ['abyssal-fork', 'astral-helm', 'blazing-greathelm', 'connection-ring', 'doom-mace', 'ember-hammer', 'feather-hat', 'gravity-hammer',
  'holoarmor', 'leather-belt', 'nazar-ring', 'paladin-armor', 'phoenix-treads', 'rainbow-gloves', 'shadow-scimitar', 'space-boots', 'staff-of-wisdom',
  'talon-necklace', 'trinity', 'virtual-bow', 'iron-ring', 'cardigan', 'beard', 'rock'].map((i) => `${FM}/items/${i}.webp`);
/** Wild Rift loading-screen art, resolved through the game's image list when the page opens. */
const WR_SPLASH = ['ahri', 'jinx', 'yasuo', 'thresh'].map((c) => `/img/wildrift/splash/${c}.png`);

interface TileArt {
  mosaic?: string[];
  focal: ReactNode;
  blurb: string;
}

const ART: Record<string, TileArt> = {
  aoe2de: {
    mosaic: AOE2_CRESTS,
    focal: (
      <span className="lt-shields" aria-hidden="true">
        {['longbowman', 'paladin', 'trebuchet'].map((u, i) => (
          <span key={u} className="lt-shield" style={{ '--k': i } as CSSProperties}><img src={`${A2}/units/${u}.webp`} alt="" /></span>
        ))}
      </span>
    ),
    blurb: 'Every civilization, unit and technology, and a 1v1 Matchup Advisor.',
  },
  lol: {
    mosaic: LOL_FACES,
    focal: (
      <span className="lt-hexes" aria-hidden="true">
        {['lux', 'garen', 'jinx'].map((c, i) => (
          <span key={c} className="lt-hex" style={{ '--k': i } as CSSProperties}><img src={`${LOL}/${c}.webp`} alt="" /></span>
        ))}
      </span>
    ),
    blurb: 'Every champion, item and rune, builds with a reason for each pick, and lane matchups.',
  },
  aoe3de: {
    mosaic: AOE3_FLAGS,
    focal: (
      <span className="lt-cards" aria-hidden="true">
        {['musketeer-icon-aoe3de', 'hussar-aoe3de', 'falconet-aoe3de'].map((u, i) => (
          <span key={u} className="lt-card" style={{ '--k': i } as CSSProperties}><img src={`${A3}/units/${u}.webp`} alt="" /></span>
        ))}
      </span>
    ),
    blurb: 'Every civilization, unit and Home City card, and a 1v1 Matchup Advisor.',
  },
  aoe4: {
    mosaic: AOE4_CRESTS,
    focal: (
      <span className="lt-diamonds" aria-hidden="true">
        {['aoe4-spearman', 'aoe4-knight', 'aoe4-longbowman'].map((u, i) => (
          <span key={u} className="lt-diamond" style={{ '--k': i } as CSSProperties}><img src={`${A4}/units/${u}.webp`} alt="" /></span>
        ))}
      </span>
    ),
    blurb: 'Every civilization, unit, landmark and technology, and a 1v1 Advisor.',
  },
  wildrift: {
    focal: null,
    blurb: 'Tier lists, builds, counters, items and runes for every champion, and matchups.',
  },
  forgemaster: {
    mosaic: FM_ITEMS,
    focal: (
      <span className="lt-chips" aria-hidden="true">
        {[`${FM}/slots/weapon.webp`, `${FM}/pets/cat.webp`, `${FM}/mounts/brown-horse.webp`].map((src, i) => (
          <span key={src} className="lt-chip" style={{ '--k': i } as CSSProperties}><img src={src} alt="" /></span>
        ))}
      </span>
    ),
    blurb: 'Every item, pet, mount and skill, My Build, and a PvP fight simulator.',
  },
};

/** Wild Rift's loading-screen art comes from its image list, fetched once the page has painted. */
function useWildRiftSplash() {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    import('../games/wildrift/data/image-sources.json').then(({ default: s }) => {
      if (!live) return;
      const remote = s.remote as Record<string, string>;
      setUrls(WR_SPLASH.map((p) => remote[p]).filter(Boolean).map((r) => (r.startsWith('http') ? r : s.base + r)));
    }).catch(() => { /* the tile still works without art */ });
    return () => { live = false; };
  }, []);
  return urls;
}

export default function Landing() {
  const last = lastGame();
  const splash = useWildRiftSplash();
  useEffect(() => { document.title = 'SomeGamesGeek'; }, []);

  return (
    <div className="landing">
      <h1 className="lt-heading"><span>Choose your game</span></h1>
      <div className="lt-row">
        {GAMES.map((g, n) => {
          const art = ART[g.id];
          // Two copies so the drifting wall loops without a seam.
          const wall = art.mosaic ? [...art.mosaic, ...art.mosaic] : null;
          return (
            <Link key={g.id} to={`/${g.id}`} className={`lt lt-${g.id}`} style={{ '--n': n } as CSSProperties} aria-label={`${g.fullTitle}: ${art.blurb}`}>
              <span className="lt-bg" aria-hidden="true">
                {wall && <span className="lt-wall">{wall.map((src, i) => <img key={i} src={src} alt="" loading="lazy" decoding="async" />)}</span>}
                {g.id === 'wildrift' && (
                  <span className="lt-splash">
                    {splash.map((src, i) => <img key={src} src={src} alt="" decoding="async" referrerPolicy="no-referrer" style={{ '--k': i, '--of': splash.length } as CSSProperties} />)}
                  </span>
                )}
              </span>
              <span className="lt-shade" aria-hidden="true" />
              <span className="lt-frame" aria-hidden="true" />
              {art.focal && <span className="lt-focal">{art.focal}</span>}
              <span className="lt-body">
                {g.icon && <img className="lt-mark" src={g.icon} alt="" />}
                {!g.icon && <span className="lt-mark lt-mark-text" aria-hidden="true">{g.mark}</span>}
                <span className="lt-genre">{g.genre}</span>
                <span className="lt-title">{g.fullTitle}</span>
                <span className="lt-blurb">{art.blurb}</span>
              </span>
              {last?.id === g.id && <span className="lt-last">Last visited</span>}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
