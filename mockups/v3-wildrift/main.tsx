/* Wild Rift v3 mockup: the whole section of the site, rebuilt on the site's real data and engines.
   Open at /mockups/v3-wildrift/ on the dev server. Nothing here is wired into the live site yet. */
import { StrictMode, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
// Rubik is bundled with the site (OFL licence), so no font is fetched from a third party.
import '@fontsource-variable/rubik/wght.css';
import '@fontsource-variable/rubik/wght-italic.css';
import './style.css';
import { usePointerFx, useReveal, useToast } from './ui';
import { ChampionPage, Champions, Counters, Hub, Items, NotFound, Runes } from './pages';
import { MatchupPage } from './matchup';

const NAV = [
  { to: '/', label: 'Overview', short: 'Home', icon: 'home', end: true },
  { to: '/champions', label: 'Champions', short: 'Champs', icon: 'helmet' },
  { to: '/items', label: 'Items', short: 'Items', icon: 'bag' },
  { to: '/runes', label: 'Runes & Spells', short: 'Runes', icon: 'rune' },
  { to: '/counters', label: 'Counters', short: 'Counters', icon: 'target' },
  { to: '/1v1', label: 'Matchups', short: '1v1', icon: 'swords', cta: true },
];

const ICONS: Record<string, ReactNode> = {
  home: <path d="M4 20V10l8-6 8 6v10h-5v-6H9v6z" />,
  helmet: <path d="M5 14a7 7 0 0 1 14 0v5h-4l-1-4h-4l-1 4H5zM12 4v6M8 11h8" />,
  bag: <path d="M6 8h12l-1 12H7zM9 8V6a3 3 0 0 1 6 0v2" />,
  rune: <path d="M12 3l7 9-7 9-7-9zM12 8v8M9 12h6" />,
  target: <path d="M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zm0-5a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm0-4h.01M12 1v4m0 14v4M1 12h4m14 0h4" />,
  swords: <path d="M4 4l9 9m-2 2 2 2 2-2-2-2m-8-9h3l9 9M20 4l-9 9m2 2-2 2-2-2 2-2m8-9h-3l-4 4" />,
  chat: <path d="M4 5h16v11H9l-5 4zM8 9h8M8 12h5" />,
};
const Icon = ({ name }: { name: string }) => (
  <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
);

function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const main = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [dialog, setDialog] = useState<'signin' | 'feedback' | null>(null);
  const toast = useToast();
  useReveal(main, pathname);
  usePointerFx();

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    addEventListener('scroll', on, { passive: true });
    return () => removeEventListener('scroll', on);
  }, []);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [pathname]);
  useEffect(() => { document.title = 'Wild Rift mockup v3 · SomeGamesGeek'; }, []);

  const offsite = (e: { preventDefault(): void }) => { e.preventDefault(); toast.show('Not part of this mockup'); };
  const hero = pathname === '/' || /^\/champions\/[^/]+$/.test(pathname);

  return (
    <div className={`app ${hero ? 'on-hero' : ''}`}>
      <a className="skip" href="#main">Skip to content</a>
      <header className={`hd ${scrolled ? 'solid' : ''}`}>
        <div className="hd-in">
          <Link to="/" className="brand" aria-label="Wild Rift overview">
            <img src="/img/marks/wildrift.webp" alt="" className="brand-mark" />
            <span className="brand-text"><small>SomeGamesGeek</small><b>Wild Rift</b></span>
          </Link>
          <MainNav pathname={pathname} />
          <div className="hd-end">
            <a href="/" className="btn btn-ghost btn-sm game-btn" onClick={offsite}>All games</a>
            <button type="button" className="btn btn-sm btn-hex" onClick={() => setDialog('signin')}>Sign in</button>
          </div>
        </div>
        <i className="hd-progress" key={pathname} aria-hidden="true" />
      </header>

      <main id="main" ref={main} className="main">
        <div className="page" key={pathname}>{children}</div>
      </main>

      <footer className="ft">
        <i className="ft-gem" aria-hidden="true" />
        <p>SomeGamesGeek is an unofficial fan project. League of Legends: Wild Rift and its images are © Riot Games. Not endorsed by Riot Games.</p>
        <nav aria-label="Site">
          {['Pricing', 'Terms', 'Privacy', 'Refunds', 'Account'].map((l) => <a key={l} href="#" onClick={offsite}>{l}</a>)}
        </nav>
        <p className="ft-mock">Mockup v3 · not live yet</p>
      </footer>

      <button type="button" className="fab" onClick={() => setDialog('feedback')} aria-label="Send feedback" title="Send feedback">
        <Icon name="chat" />
      </button>

      <nav className="tabbar" aria-label="Wild Rift sections">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={n.cta ? 'tab-cta' : undefined}>
            <Icon name={n.icon} /><span>{n.short}</span>
          </NavLink>
        ))}
      </nav>

      {dialog === 'signin' && <SignIn onClose={() => setDialog(null)} />}
      {dialog === 'feedback' && <Feedback onClose={() => setDialog(null)} />}
      <div className={`toast ${toast.msg ? 'on' : ''}`} role="status">{toast.msg}</div>
    </div>
  );
}

/** Header links with a teal marker that glides to the current page. */
function MainNav({ pathname }: { pathname: string }) {
  const box = useRef<HTMLElement>(null);
  const [mark, setMark] = useState<CSSProperties>({ opacity: 0 });
  useLayoutEffect(() => {
    const place = () => {
      const a = box.current?.querySelector<HTMLElement>('a.active:not(.nav-cta)');
      setMark(a ? { width: a.offsetWidth - 24, transform: `translateX(${a.offsetLeft + 12}px)`, opacity: 1 } : { opacity: 0 });
    };
    place();
    const ro = new ResizeObserver(place);
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, [pathname]);
  return (
    <nav className="nav" ref={box} aria-label="Wild Rift">
      {NAV.map((n) => (
        <NavLink key={n.to} to={n.to} end={n.end} className={n.cta ? 'nav-cta' : undefined}><span>{n.label}</span></NavLink>
      ))}
      <i className="nav-mark" style={mark} aria-hidden="true" />
    </nav>
  );
}

/* ---------- dialogs (look only: nothing is sent from the mockup) ---------- */

function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  const close = () => {
    const d = ref.current;
    if (!d) return onClose();
    d.classList.add('closing');
    setTimeout(onClose, 200);
  };
  return { ref, close };
}

function SignIn({ onClose }: { onClose: () => void }) {
  const { ref, close } = useDialog(onClose);
  const [mode, setMode] = useState<'in' | 'new'>('in');
  const [pin, setPin] = useState('');
  return (
    <dialog ref={ref} className="dlg" aria-labelledby="si-t" onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => e.target === ref.current && close()}>
      <div className="dlg-in frame">
        <button className="x" onClick={close} aria-label="Close">×</button>
        <p className="eyebrow">SomeGamesGeek account</p>
        <h2 id="si-t">{mode === 'in' ? 'Welcome back, summoner' : 'Join the Rift'}</h2>
        <div className="dlg-tabs" role="tablist">
          <button role="tab" aria-selected={mode === 'in'} onClick={() => setMode('in')}>Sign in</button>
          <button role="tab" aria-selected={mode === 'new'} onClick={() => setMode('new')}>Create account</button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); close(); }}>
          <label className="fld"><span>Username</span><input autoComplete="username" placeholder="e.g. midorfeed" /></label>
          <label className="fld">
            <span>6-digit PIN</span>
            <span className="pin">
              <input inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} aria-label="PIN" />
              {Array.from({ length: 6 }, (_, i) => <i key={i} className={i < pin.length ? 'on' : i === pin.length ? 'cur' : ''} />)}
            </span>
          </label>
          <button className="btn btn-play btn-wide" type="submit"><span>{mode === 'in' ? 'Sign in' : 'Create account'}</span></button>
          <p className="small muted center">Accounts save your builds and picks. Membership is optional.</p>
        </form>
      </div>
    </dialog>
  );
}

function Feedback({ onClose }: { onClose: () => void }) {
  const { ref, close } = useDialog(onClose);
  const [kind, setKind] = useState('Idea');
  const [sent, setSent] = useState(false);
  return (
    <dialog ref={ref} className="dlg" aria-labelledby="fb-t" onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => e.target === ref.current && close()}>
      <div className="dlg-in frame">
        <button className="x" onClick={close} aria-label="Close">×</button>
        {sent ? (
          <div className="sent">
            <span className="sent-gem" aria-hidden="true">✓</span>
            <h2>Message sent</h2>
            <p>Thank you. Every message is read.</p>
            <button className="btn btn-hex" onClick={close}>Close</button>
          </div>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); setSent(true); }}>
            <p className="eyebrow">Feedback · Wild Rift</p>
            <h2 id="fb-t">Tell us</h2>
            <div className="kinds" role="radiogroup" aria-label="Kind">
              {['Idea', 'Bug', 'Wrong data', 'Other'].map((k) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}>{k}</button>
              ))}
            </div>
            <label className="fld"><span>Your message</span><textarea rows={5} placeholder="What should be better?" /></label>
            <button className="btn btn-play btn-wide" type="submit"><span>Send</span></button>
          </form>
        )}
      </div>
    </dialog>
  );
}

function App() {
  return (
    <HashRouter>
      <Shell>
        <Routes>
          <Route path="/" element={<Hub />} />
          <Route path="/champions" element={<Champions />} />
          <Route path="/champions/:id" element={<ChampionPage />} />
          <Route path="/items" element={<Items />} />
          <Route path="/runes" element={<Runes />} />
          <Route path="/counters" element={<Counters />} />
          <Route path="/1v1" element={<MatchupPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Shell>
    </HashRouter>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
