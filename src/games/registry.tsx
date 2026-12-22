import type { ReactNode } from 'react';

export interface GameShell {
  id: string;
  /** Short name for the header. */
  title: string;
  /** Full name for the game menu. */
  fullTitle: string;
  genre: string;
  /** Text mark, shown when the icon is missing. */
  mark: string;
  /** The game's own app icon (scripts/extract-game-marks.mjs). */
  icon?: string;
  /** Header links. On phones they become a bottom tab bar: `short` is the tab's label, `icon` a TabIcon name or an image path, `more` moves it into the More menu. */
  nav: { to: string; label: string; short?: string; icon: string; end?: boolean; cta?: boolean; more?: boolean }[];
  credit: ReactNode;
}

/** Every game on the site. Each has its own theme ([data-theme] in styles.css), nav and credits. */
export const GAMES: GameShell[] = [
  {
    id: 'aoe2de',
    icon: '/img/marks/aoe2de.webp',
    title: 'AoE II: DE',
    fullTitle: 'Age of Empires II: Definitive Edition',
    genre: 'Real-time strategy',
    mark: '♞',
    nav: [
      { to: '/aoe2de', label: 'Overview', icon: 'home', end: true },
      { to: '/aoe2de/civs', label: 'Civilizations', icon: 'flag' },
      { to: '/aoe2de/units', label: 'Units', icon: 'soldier' },
      { to: '/aoe2de/1v1', label: 'Matchup Advisor', short: 'Advisor', icon: 'swords', cta: true },
    ],
    credit: <>Age of Empires II and its images are © Microsoft / World's Edge.</>,
  },
  {
    id: 'aoe3de',
    icon: '/img/marks/aoe3de.webp',
    title: 'AoE III: DE',
    fullTitle: 'Age of Empires III: Definitive Edition',
    genre: 'Real-time strategy',
    mark: '⚔',
    nav: [
      { to: '/aoe3de', label: 'Overview', icon: 'home', end: true },
      { to: '/aoe3de/civs', label: 'Civilizations', icon: 'flag' },
      { to: '/aoe3de/units', label: 'Units', icon: 'soldier' },
      { to: '/aoe3de/1v1', label: 'Matchup Advisor', short: 'Advisor', icon: 'swords', cta: true },
    ],
    credit: <>Age of Empires and its images are © Microsoft / World's Edge.</>,
  },
  {
    id: 'aoe4',
    icon: '/img/marks/aoe4.webp',
    title: 'AoE IV',
    fullTitle: 'Age of Empires IV',
    genre: 'Real-time strategy',
    mark: '♜',
    nav: [
      { to: '/aoe4', label: 'Overview', icon: 'home', end: true },
      { to: '/aoe4/civs', label: 'Civilizations', icon: 'flag' },
      { to: '/aoe4/units', label: 'Units', icon: 'soldier' },
      { to: '/aoe4/1v1', label: 'Matchup Advisor', short: 'Advisor', icon: 'swords', cta: true },
    ],
    credit: <>Age of Empires IV and its images are © Microsoft / World's Edge / Relic Entertainment.</>,
  },
  {
    // Riot doesn't allow its logos on fan sites, so this one keeps a text mark.
    id: 'lol',
    title: 'LoL',
    fullTitle: 'League of Legends',
    genre: 'PC MOBA',
    mark: 'L',
    nav: [
      { to: '/lol', label: 'Overview', short: 'Home', icon: 'home', end: true },
      { to: '/lol/champions', label: 'Champions', short: 'Champs', icon: 'helmet' },
      { to: '/lol/items', label: 'Items', icon: 'bag' },
      { to: '/lol/runes', label: 'Runes & Spells', short: 'Runes', icon: 'rune' },
      { to: '/lol/1v1', label: 'Matchups', short: '1v1', icon: 'swords', cta: true },
    ],
    credit: <>League of Legends and its images are © Riot Games. SomeGamesGeek isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games.</>,
  },
  {
    id: 'wildrift',
    icon: '/img/marks/wildrift.webp',
    title: 'Wild Rift',
    fullTitle: 'League of Legends: Wild Rift',
    genre: 'Mobile MOBA',
    mark: '◆',
    nav: [
      { to: '/wildrift', label: 'Overview', short: 'Home', icon: 'home', end: true },
      { to: '/wildrift/champions', label: 'Champions', short: 'Champs', icon: 'helmet' },
      { to: '/wildrift/items', label: 'Items', icon: 'bag' },
      { to: '/wildrift/runes', label: 'Runes & Spells', short: 'Runes', icon: 'rune' },
      { to: '/wildrift/counters', label: 'Counters', icon: 'target' },
      { to: '/wildrift/1v1', label: 'Matchups', short: '1v1', icon: 'swords', cta: true },
    ],
    credit: <>League of Legends: Wild Rift and its images are © Riot Games. Not endorsed by Riot Games.</>,
  },
  {
    id: 'forgemaster',
    icon: '/img/marks/forgemaster.webp',
    title: 'Forge Master',
    fullTitle: 'Forge Master: Idle RPG',
    genre: 'Mobile idle RPG',
    mark: '⚒',
    nav: [
      { to: '/forgemaster', label: 'Overview', short: 'Home', icon: '/img/forgemaster/ui/forge.webp', end: true },
      { to: '/forgemaster/items', label: 'Items', icon: '/img/forgemaster/items/katana.webp' },
      { to: '/forgemaster/pets', label: 'Pets', icon: '/img/forgemaster/pets/cat.webp' },
      { to: '/forgemaster/mounts', label: 'Mounts', icon: '/img/forgemaster/mounts/brown-horse.webp', more: true },
      { to: '/forgemaster/skills', label: 'Skills', icon: '/img/forgemaster/skills/meteorite.webp', more: true },
      { to: '/forgemaster/build', label: 'My Build', short: 'Build', icon: '/img/forgemaster/items/knight-helmet.webp' },
      { to: '/forgemaster/compare', label: 'Build Compare', short: 'Compare', icon: '/img/forgemaster/ui/power.webp', cta: true },
    ],
    credit: <>Forge Master is © Lessmore. Not endorsed by Lessmore.</>,
  },
];

const LAST_GAME = 'sgg:last-game';
export const gameForPath = (pathname: string) => GAMES.find((g) => pathname === `/${g.id}` || pathname.startsWith(`/${g.id}/`));
export const rememberGame = (id: string) => {
  try { localStorage.setItem(LAST_GAME, id); } catch { /* private mode */ }
};
/** The game used last, if any (the landing page marks it). */
export const lastGame = () => {
  let last: string | null = null;
  try { last = localStorage.getItem(LAST_GAME); } catch { /* private mode */ }
  return GAMES.find((g) => g.id === last);
};
/** The game whose look site-wide pages borrow: the one used last, else the first. */
export const defaultGame = () => {
  let last: string | null = null;
  try { last = localStorage.getItem(LAST_GAME); } catch { /* private mode */ }
  return GAMES.find((g) => g.id === last) ?? GAMES[0];
};
