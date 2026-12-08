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
  nav: { to: string; label: string; end?: boolean; cta?: boolean }[];
  credit: ReactNode;
}

/** Every game on the site. Each has its own theme ([data-theme] in styles.css), nav and credits. */
export const GAMES: GameShell[] = [
  {
    id: 'aoe3de',
    icon: '/img/marks/aoe3de.webp',
    title: 'AoE III: DE',
    fullTitle: 'Age of Empires III: Definitive Edition',
    genre: 'Real-time strategy',
    mark: '⚔',
    nav: [
      { to: '/aoe3de', label: 'Overview', end: true },
      { to: '/aoe3de/civs', label: 'Civilizations' },
      { to: '/aoe3de/units', label: 'Units' },
      { to: '/aoe3de/1v1', label: 'Matchup Advisor', cta: true },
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
      { to: '/aoe4', label: 'Overview', end: true },
      { to: '/aoe4/civs', label: 'Civilizations' },
      { to: '/aoe4/units', label: 'Units' },
      { to: '/aoe4/1v1', label: '1v1 Advisor', cta: true },
    ],
    credit: <>Age of Empires IV and its images are © Microsoft / World's Edge / Relic Entertainment.</>,
  },
  {
    id: 'wildrift',
    icon: '/img/marks/wildrift.webp',
    title: 'Wild Rift',
    fullTitle: 'League of Legends: Wild Rift',
    genre: 'Mobile MOBA',
    mark: '◆',
    nav: [
      { to: '/wildrift', label: 'Overview', end: true },
      { to: '/wildrift/champions', label: 'Champions' },
      { to: '/wildrift/items', label: 'Items' },
      { to: '/wildrift/runes', label: 'Runes & Spells' },
      { to: '/wildrift/counters', label: 'Counters' },
      { to: '/wildrift/1v1', label: 'Matchups', cta: true },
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
      { to: '/forgemaster', label: 'Overview', end: true },
      { to: '/forgemaster/items', label: 'Items' },
      { to: '/forgemaster/pets', label: 'Pets' },
      { to: '/forgemaster/mounts', label: 'Mounts' },
      { to: '/forgemaster/skills', label: 'Skills' },
      { to: '/forgemaster/build', label: 'My Build' },
      { to: '/forgemaster/compare', label: 'Build Compare', cta: true },
    ],
    credit: <>Forge Master is © Lessmore. Not endorsed by Lessmore.</>,
  },
];

const LAST_GAME = 'sgg:last-game';
export const gameForPath = (pathname: string) => GAMES.find((g) => pathname === `/${g.id}` || pathname.startsWith(`/${g.id}/`));
export const rememberGame = (id: string) => {
  try { localStorage.setItem(LAST_GAME, id); } catch { /* private mode */ }
};
/** The game to open at "/": the one used last, else the first. */
export const defaultGame = () => {
  let last: string | null = null;
  try { last = localStorage.getItem(LAST_GAME); } catch { /* private mode */ }
  return GAMES.find((g) => g.id === last) ?? GAMES[0];
};
