import { useEffect, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import GameSwitcher from './GameSwitcher';
import GameMark from './GameMark';
import AccountButton from '../account/AccountButton';
import { defaultGame, gameForPath, rememberGame } from '../games/registry';

/** Site-wide pages, not tied to one game. */
const SITE_PAGES = new Set(['/account', '/pricing', '/terms', '/privacy', '/refunds']);

export default function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const own = gameForPath(pathname);
  // Site-wide pages like the account page keep the look and menu of the game you came from.
  const game = own ?? (SITE_PAGES.has(pathname) ? defaultGame() : undefined);
  const theme = game?.id ?? 'base';

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    if (own) rememberGame(own.id);
  }, [theme, own]);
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
        <span className="topbar-end"><AccountButton /></span>
      </header>
      <main className="content">{children}</main>
      <footer className="footer">
        <p>
          SomeGamesGeek is an unofficial fan project.{' '}
          {game ? game.credit : 'Game names and images belong to their publishers.'}
        </p>
        <nav className="footer-links" aria-label="Site">
          <Link to="/pricing">Pricing</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/privacy">Privacy</Link>
          <Link to="/refunds">Refunds</Link>
          <Link to="/account">Account</Link>
        </nav>
      </footer>
    </div>
  );
}
