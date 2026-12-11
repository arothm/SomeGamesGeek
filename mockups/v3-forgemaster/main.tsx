/* Forge Master v3 mockup: the whole section of the site, rebuilt on the site's real data, build engine and simulator.
   Open at /mockups/v3-forgemaster/ on the dev server. Nothing here is wired into the live site yet. */
import { StrictMode, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
// Rubik is bundled with the site (OFL licence), so no font is fetched from a third party.
import '@fontsource-variable/rubik/wght.css';
import './style.css';
import { AccountProvider } from '../../src/account/AccountContext';
import { GameIcon, Out, usePointerFx, useReveal, useToast, type IconKind } from './ui';
import { Hub, Items, Mounts, NotFound, Pets, Skills } from './pages';
import { ComparePage, MyBuildPage } from './build';

const NAV: { to: string; label: string; short: string; icon: [IconKind, string]; end?: boolean; cta?: boolean; more?: boolean }[] = [
  { to: '/', label: 'Overview', short: 'Forge', icon: ['ui', 'forge'], end: true },
  { to: '/items', label: 'Items', short: 'Items', icon: ['items', 'katana'] },
  { to: '/pets', label: 'Pets', short: 'Pets', icon: ['pets', 'cat'] },
  { to: '/mounts', label: 'Mounts', short: 'Mounts', icon: ['mounts', 'brown-horse'], more: true },
  { to: '/skills', label: 'Skills', short: 'Skills', icon: ['skills', 'meteorite'], more: true },
  { to: '/build', label: 'My Build', short: 'Build', icon: ['items', 'knight-helmet'] },
  { to: '/compare', label: 'Build Compare', short: 'Compare', icon: ['ui', 'power'], cta: true },
];

function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const [dialog, setDialog] = useState<'signin' | 'feedback' | null>(null);
  const [more, setMore] = useState(false);
  const toast = useToast();
  useReveal(main, pathname);
  usePointerFx();
  useEffect(() => { window.scrollTo({ top: 0 }); setMore(false); }, [pathname]);
  useEffect(() => { document.title = 'Forge Master mockup v3 · SomeGamesGeek'; }, []);
  const offsite = (e: { preventDefault(): void }) => { e.preventDefault(); toast.show('Not part of this mockup'); };
  const moreOn = NAV.some((n) => n.more && pathname.startsWith(n.to));

  return (
    <div className="app">
      <a className="skip" href="#main">Skip to content</a>
      <header className="hd">
        <div className="hd-in">
          <Link to="/" className="brand" aria-label="Forge Master overview">
            <img src="/img/marks/forgemaster.webp" alt="" className="brand-mark" />
            <span className="brand-text"><small>SomeGamesGeek</small><b><Out>Forge Master</Out></b></span>
          </Link>
          <MainNav pathname={pathname} />
          <div className="hd-end">
            <a href="/" className="btn b-ghost sm game-btn" onClick={offsite}><span>All games</span></a>
            <button type="button" className="btn b-blue sm" onClick={() => setDialog('signin')}><span>Sign in</span></button>
          </div>
        </div>
      </header>

      <main id="main" ref={main} className="main">
        <div className="page" key={pathname}>{children}</div>
      </main>

      <footer className="ft">
        <div className="ft-road" aria-hidden="true" />
        <p>SomeGamesGeek is an unofficial fan project. Forge Master is © Lessmore. Not endorsed by Lessmore.</p>
        <nav aria-label="Site">
          {['Pricing', 'Terms', 'Privacy', 'Refunds', 'Account'].map((l) => <a key={l} href="#" onClick={offsite}>{l}</a>)}
        </nav>
        <p className="ft-mock">Mockup v3 · not live yet</p>
      </footer>

      <button type="button" className="fab" onClick={() => setDialog('feedback')} aria-label="Send feedback" title="Send feedback">
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" fill="#fff" stroke="#1e1c28" strokeWidth="2.4" strokeLinejoin="round" /><path d="M8 9h8M8 12h5" stroke="#1e1c28" strokeWidth="2.2" strokeLinecap="round" /></svg>
      </button>

      <nav className="tabbar" aria-label="Forge Master sections">
        {NAV.filter((n) => !n.more).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={n.cta ? 'tab-cta' : undefined}>
            <span className="tab-ic"><GameIcon kind={n.icon[0]} id={n.icon[1]} size={30} eager /></span><span className="tab-l">{n.short}</span>
          </NavLink>
        ))}
        <button type="button" className={`tab-more ${moreOn ? 'active' : ''}`} aria-expanded={more} onClick={() => setMore((m) => !m)}>
          <span className="tab-ic dots3" aria-hidden="true"><i /><i /><i /></span><span className="tab-l">More</span>
        </button>
        {more && (
          <div className="more-pop" role="menu">
            {NAV.filter((n) => n.more).map((n) => (
              <NavLink key={n.to} to={n.to} role="menuitem"><GameIcon kind={n.icon[0]} id={n.icon[1]} size={32} eager />{n.label}</NavLink>
            ))}
          </div>
        )}
      </nav>

      {dialog === 'signin' && <SignIn onClose={() => setDialog(null)} />}
      {dialog === 'feedback' && <Feedback onClose={() => setDialog(null)} />}
      <div className={`toast ${toast.msg ? 'on' : ''}`} role="status">{toast.msg}</div>
    </div>
  );
}

/** Header tabs, with a yellow tab that slides to the current page (like the game's selected tab). */
function MainNav({ pathname }: { pathname: string }) {
  const box = useRef<HTMLElement>(null);
  const [mark, setMark] = useState<CSSProperties>({ opacity: 0 });
  useLayoutEffect(() => {
    const place = () => {
      const a = box.current?.querySelector<HTMLElement>('a.active:not(.nav-cta)');
      setMark(a ? { width: a.offsetWidth, transform: `translateX(${a.offsetLeft}px)`, opacity: 1 } : { opacity: 0 });
    };
    place();
    const ro = new ResizeObserver(place);
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, [pathname]);
  return (
    <nav className="nav" ref={box} aria-label="Forge Master">
      <i className="nav-mark" style={mark} aria-hidden="true" />
      {NAV.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} className={n.cta ? 'nav-cta' : undefined}>
          {n.cta && <GameIcon kind={n.icon[0]} id={n.icon[1]} size={22} eager />}<span>{n.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}

/* ---------- dialogs (look only: nothing is sent from the mockup) ---------- */

function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  const close = () => {
    const d = ref.current;
    if (!d) return onClose();
    d.classList.add('closing');
    setTimeout(onClose, 180);
  };
  return { ref, close };
}

function SignIn({ onClose }: { onClose: () => void }) {
  const { ref, close } = useDialog(onClose);
  const [mode, setMode] = useState<'in' | 'new'>('in');
  const [pin, setPin] = useState('');
  return (
    <dialog ref={ref} className="pop" aria-labelledby="si-t" onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => e.target === ref.current && close()}>
      <div className="pop-in">
        <header className="win-head wh-blue"><h2 id="si-t"><Out>{mode === 'in' ? 'Welcome back, smith' : 'New account'}</Out></h2></header>
        <button className="pop-x" onClick={close} aria-label="Close">×</button>
        <div className="pop-body">
          <div className="seg wide" role="tablist">
            <button role="tab" aria-selected={mode === 'in'} className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}><span>Sign in</span></button>
            <button role="tab" aria-selected={mode === 'new'} className={mode === 'new' ? 'on' : ''} onClick={() => setMode('new')}><span>Create account</span></button>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); close(); }}>
            <label className="fld">Username<input autoComplete="username" placeholder="e.g. anvilqueen" /></label>
            <label className="fld">6-digit PIN
              <span className="pin">
                <input inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} aria-label="PIN" />
                {Array.from({ length: 6 }, (_, i) => <i key={i} className={i < pin.length ? 'on' : i === pin.length ? 'cur' : ''} />)}
              </span>
            </label>
            <button className="btn b-green big wide" type="submit"><span>{mode === 'in' ? 'Sign in' : 'Create account'}</span></button>
            <p className="small muted center">Accounts save your build on every device. Membership is optional.</p>
          </form>
        </div>
      </div>
    </dialog>
  );
}

function Feedback({ onClose }: { onClose: () => void }) {
  const { ref, close } = useDialog(onClose);
  const [kind, setKind] = useState('Idea');
  const [sent, setSent] = useState(false);
  return (
    <dialog ref={ref} className="pop" aria-labelledby="fb-t" onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => e.target === ref.current && close()}>
      <div className="pop-in">
        <header className="win-head wh-yellow"><h2 id="fb-t"><Out>{sent ? 'Message sent' : 'Feedback'}</Out></h2></header>
        <button className="pop-x" onClick={close} aria-label="Close">×</button>
        <div className="pop-body">
          {sent ? (
            <div className="sent">
              <GameIcon kind="ui" id="up" size={64} />
              <p>Thank you. Every message is read.</p>
              <button className="btn b-green" onClick={close}><span>Close</span></button>
            </div>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); setSent(true); }}>
              <div className="seg wide" role="radiogroup" aria-label="Kind">
                {['Idea', 'Bug', 'Wrong data', 'Other'].map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}><span>{k}</span></button>
                ))}
              </div>
              <label className="fld">Your message<textarea rows={5} placeholder="What should be better?" /></label>
              <button className="btn b-green big wide" type="submit"><span>Send</span></button>
            </form>
          )}
        </div>
      </div>
    </dialog>
  );
}

function App() {
  return (
    <HashRouter>
      <AccountProvider>
        <Shell>
          <Routes>
            <Route path="/" element={<Hub />} />
            <Route path="/items" element={<Items />} />
            <Route path="/pets" element={<Pets />} />
            <Route path="/mounts" element={<Mounts />} />
            <Route path="/skills" element={<Skills />} />
            <Route path="/build" element={<MyBuildPage />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Shell>
      </AccountProvider>
    </HashRouter>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
