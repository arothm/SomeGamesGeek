import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import GameSwitcher from './GameSwitcher';
import GameMark from './GameMark';
import AccountButton from '../account/AccountButton';
import FeedbackButton from '../feedback/FeedbackButton';
import { defaultGame, gameForPath, rememberGame, type GameShell } from '../games/registry';
import TabIcon from './TabIcon';
import { useReveal } from './motion';

/** Site-wide pages, not tied to one game. */
const SITE_PAGES = new Set(['/account', '/pricing', '/terms', '/privacy', '/refunds', '/admin/feedback']);

export default function Layout({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const own = gameForPath(pathname);
  // Site-wide pages like the account page keep the look and menu of the game you came from.
  const game = own ?? (SITE_PAGES.has(pathname) ? defaultGame() : undefined);
  const landing = pathname === '/';
  const theme = game?.id ?? (landing ? 'landing' : 'base');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    if (own) rememberGame(own.id);
  }, [theme, own]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  const main = useRef<HTMLElement>(null);
  useReveal(main, pathname);

  return (
    <div className={`app theme-${theme}`}>
      <header className="topbar">
        <div className="topbar-in">
          <Link to="/" className="brand" aria-label="SomeGamesGeek: all games">
            {game ? (
              <>
                <GameMark game={game} className="brand-mark" />
                <span className="brand-text">SomeGames<span className="accent">Geek</span></span>
              </>
            ) : (
              <img className="brand-logo" src="/brand/logo.svg" alt="SomeGamesGeek" width={212} height={32} />
            )}
          </Link>
          {!landing && <GameSwitcher current={game} />}
          {game && (
            <nav className="mainnav" aria-label={game.title}>
              {game.nav.map((n) => (
                <NavLink key={n.to} to={n.to} end={n.end} className={n.cta ? 'nav-cta' : undefined}>
                  <span>{n.label}</span>
                </NavLink>
              ))}
            </nav>
          )}
          <span className="topbar-end"><AccountButton /></span>
        </div>
      </header>
      <main className="content" ref={main}>
        <div className="page-enter" key={pathname}>{children}</div>
      </main>
      {game && <TabBar game={game} pathname={pathname} />}
      {pathname !== '/admin/feedback' && <FeedbackButton game={own?.id} />}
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

/** Phones: the game's sections as a bottom tab bar, styled by each theme. Items marked `more` sit in a pop-up. */
function TabBar({ game, pathname }: { game: GameShell; pathname: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLElement>(null);
  const main = game.nav.filter((n) => !n.more);
  const more = game.nav.filter((n) => n.more);
  const moreActive = more.some((n) => pathname === n.to || pathname.startsWith(n.to + '/'));
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <nav className="tabbar" ref={root} aria-label={`${game.title} sections`} style={{ '--tabs': main.length + (more.length ? 1 : 0) } as CSSProperties}>
      {main.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} className={n.cta ? 'tab-cta' : undefined}>
          <TabIcon name={n.icon} />
          <span>{n.short ?? n.label}</span>
        </NavLink>
      ))}
      {more.length > 0 && (
        <button type="button" className={moreActive ? 'active' : undefined} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <TabIcon name="more" />
          <span>More</span>
        </button>
      )}
      {open && (
        <div className="tabbar-more" role="menu">
          {more.map((n) => (
            <NavLink key={n.to} to={n.to} role="menuitem">
              <TabIcon name={n.icon} />
              <span>{n.label}</span>
            </NavLink>
          ))}
        </div>
      )}
    </nav>
  );
}
