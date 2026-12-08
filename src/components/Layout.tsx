import { useEffect, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import GameSwitcher from './GameSwitcher';
import GameMark from './GameMark';
import { gameForPath, rememberGame } from '../games/registry';

export default function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const game = gameForPath(pathname);
  const theme = game?.id ?? 'base';

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    if (game) rememberGame(game.id);
  }, [theme, game]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className={`app theme-${theme}`}>
      <header className="topbar">
        <Link to={game ? `/${game.id}` : '/'} className="brand">
          {game ? <GameMark game={game} className="brand-mark" /> : <span className="brand-mark">◈</span>} SomeGames<span className="accent">Geek</span>
        </Link>
        <GameSwitcher current={game} />
        {game && (
          <nav className="mainnav">
            {game.nav.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end} className={n.cta ? 'nav-cta' : undefined}>
                {n.label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>
      <main className="content">{children}</main>
      <footer className="footer">
        <p>
          SomeGamesGeek is an unofficial fan project.{' '}
          {game ? game.credit : 'Game names and images belong to their publishers.'}
        </p>
      </footer>
    </div>
  );
}
