import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { GAMES, type GameShell } from '../games/registry';
import GameMark from './GameMark';

/** The game's logo in the middle of the header; it opens the list of games. Each entry previews its game's own theme. */
export default function GameSwitcher({ current }: { current?: GameShell }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const links = [...(root.current?.querySelectorAll<HTMLAnchorElement>('.game-menu a') ?? [])];
        const i = links.indexOf(document.activeElement as HTMLAnchorElement);
        links[(i + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length]?.focus();
        e.preventDefault();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    root.current?.querySelector<HTMLAnchorElement>('.game-menu a[aria-current]')?.focus();
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="game-switcher" ref={root}>
      <button
        ref={button}
        type="button"
        className="game-switcher-btn"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={current ? `${current.fullTitle}: change game` : 'Choose a game'}
        onClick={() => setOpen((o) => !o)}
      >
        {current && <GameMark game={current} className="game-switcher-mark" />}
        <span className="game-switcher-current">{current?.title ?? 'Choose a game'}</span>
        <span className="game-switcher-chevron" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="game-menu" role="menu">
          {GAMES.map((g) => (
            <Link
              key={g.id}
              to={`/${g.id}`}
              role="menuitem"
              data-theme={g.id}
              className="game-menu-item"
              aria-current={g.id === current?.id ? 'true' : undefined}
              onClick={() => setOpen(false)}
            >
              <GameMark game={g} className="game-menu-mark" />
              <span className="game-menu-text">
                <strong>{g.fullTitle}</strong>
                <small>{g.genre}</small>
              </span>
              {g.id === current?.id && <span className="game-menu-check" aria-hidden="true">✓</span>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
