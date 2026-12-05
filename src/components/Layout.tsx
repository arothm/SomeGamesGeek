import { useEffect, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';

interface GameShell {
  id: string;
  title: string;
  mark: string;
  nav: { to: string; label: string; end?: boolean; cta?: boolean }[];
  credit: ReactNode;
}

/** Each game section has its own theme (see [data-theme] in styles.css), nav and credits. */
const GAMES: GameShell[] = [
  {
    id: 'aoe3de',
    title: 'AoE III: DE',
    mark: '⚔',
    nav: [
      { to: '/aoe3de', label: 'AoE III: DE', end: true },
      { to: '/aoe3de/civs', label: 'Civilizations' },
      { to: '/aoe3de/units', label: 'Units' },
      { to: '/aoe3de/1v1', label: '1v1 Advisor', cta: true },
    ],
    credit: (
      <>
        Game data and text come from the{' '}
        <a href="https://ageofempires.fandom.com/wiki/Age_of_Empires_III:_Definitive_Edition" target="_blank" rel="noreferrer">
          Age of Empires Series Wiki
        </a>{' '}
        (CC BY-SA). Age of Empires and its images are © Microsoft / World's Edge.
      </>
    ),
  },
  {
    id: 'wildrift',
    title: 'Wild Rift',
    mark: '◆',
    nav: [
      { to: '/wildrift', label: 'Wild Rift', end: true },
      { to: '/wildrift/champions', label: 'Champions' },
      { to: '/wildrift/items', label: 'Items' },
      { to: '/wildrift/runes', label: 'Runes & Spells' },
      { to: '/wildrift/1v1', label: '1v1 Matchup', cta: true },
    ],
    credit: (
      <>
        Game data and text come from the{' '}
        <a href="https://leagueoflegends.fandom.com/wiki/Wild_Rift" target="_blank" rel="noreferrer">
          League of Legends Wiki
        </a>{' '}
        (CC BY-SA). League of Legends: Wild Rift and its images are © Riot Games. Not endorsed by Riot Games.
      </>
    ),
  },
];

export default function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const game = GAMES.find((g) => pathname === `/${g.id}` || pathname.startsWith(`/${g.id}/`));
  const theme = game?.id ?? 'home';

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className={`app theme-${theme}`}>
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark">{game?.mark ?? '◈'}</span> SomeGames<span className="accent">Geek</span>
        </Link>
        {game && (
          <nav className="mainnav">
            {game.nav.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={n.cta ? 'nav-cta' : undefined}>
                {n.label}
              </NavLink>
            ))}
          </nav>
        )}
        {game && <Link to="/" className="switch-game">All games</Link>}
      </header>
      <main className="content">{children}</main>
      <footer className="footer">
        <p>
          SomeGamesGeek is an unofficial fan project.{' '}
          {game ? game.credit : 'Each game’s data comes from its community wiki (CC BY-SA); game names and images belong to their publishers.'}
        </p>
      </footer>
    </div>
  );
}
