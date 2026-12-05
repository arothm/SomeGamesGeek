import type { ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';

export default function Layout({ children }: { children: ReactNode }) {
  const inAoe3 = useLocation().pathname.startsWith('/aoe3de');
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark">⚔</span> SomeGames<span className="accent">Geek</span>
        </Link>
        {inAoe3 && (
          <nav className="mainnav">
            <NavLink to="/aoe3de" end>AoE III: DE</NavLink>
            <NavLink to="/aoe3de/civs">Civilizations</NavLink>
            <NavLink to="/aoe3de/units">Units</NavLink>
            <NavLink to="/aoe3de/1v1" className="nav-cta">1v1 Advisor</NavLink>
          </nav>
        )}
      </header>
      <main className="content">{children}</main>
      <footer className="footer">
        <p>
          SomeGamesGeek is a fan project. Game data and text come from the{' '}
          <a href="https://ageofempires.fandom.com/wiki/Age_of_Empires_III:_Definitive_Edition" target="_blank" rel="noreferrer">
            Age of Empires Series Wiki
          </a>{' '}
          (CC BY-SA). Age of Empires and its images are © Microsoft / World's Edge.
        </p>
      </footer>
    </div>
  );
}
