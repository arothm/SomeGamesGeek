/* AoE III v3 mockup: the whole section of the site, rebuilt on the site's real data and advisor logic.
   Open at /mockups/v3-aoe3/ on the dev server. Nothing here is wired into the live site yet. */
import { StrictMode, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
// Rubik is bundled with the site (OFL licence), so no font is fetched from a third party.
import '@fontsource-variable/rubik/wght.css';
import '@fontsource-variable/rubik/wght-italic.css';
import './style.css';
import { usePointerFx, useReveal, useToast } from './ui';
import { CivList, CivPage, Hub, Matchup, NotFound, UnitPage, UnitsList } from './pages';

const NAV = [
  { to: '/', label: 'Overview', short: 'Overview', icon: 'home', end: true },
  { to: '/civs', label: 'Civilizations', short: 'Civs', icon: 'flag' },
  { to: '/units', label: 'Units', short: 'Units', icon: 'soldier' },
  { to: '/1v1', label: 'Matchup Advisor', short: 'Advisor', icon: 'swords', cta: true },
];

const ICONS: Record<string, ReactNode> = {
  home: <path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  flag: <path d="M5 21V4m0 0h11l-2 4 2 4H5" />,
  soldier: <><circle cx="12" cy="6" r="3" /><path d="M6 21v-5a6 6 0 0 1 12 0v5M12 12v9M18 3l-2 7" /></>,
  swords: <path d="M4 4l9 9m-2 2 2 2 2-2-2-2m-8-9h3l9 9M20 4l-9 9m2 2-2 2-2-2 2-2m8-9h-3l-4 4" />,
  quill: <path d="M20 3c-6 1-11 6-13 13l-2 5 5-2c7-2 12-7 13-13 0-2-1-3-3-3ZM7 16l6-6" />,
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
  useEffect(() => { document.title = 'AoE III mockup v3 · SomeGamesGeek'; }, []);

  const offsite = (e: { preventDefault(): void }) => { e.preventDefault(); toast.show('Not part of this mockup'); };
  const hero = pathname === '/';

  return (
    <div className={`app ${hero ? 'on-hero' : ''}`}>
      <a className="skip" href="#main">Skip to content</a>
      <header className={`hd ${scrolled ? 'solid' : ''}`}>
        <div className="hd-in">
          <Link to="/" className="brand" aria-label="Age of Empires III overview">
            <img src="/img/marks/aoe3de.webp" alt="" className="brand-mark" />
            <span className="brand-text"><small>SomeGamesGeek</small><b>Age of Empires III</b></span>
          </Link>
          <MainNav pathname={pathname} />
          <div className="hd-end">
            <a href="/" className="btn btn-ghost btn-sm game-btn" title="All games">All games</a>
            <button type="button" className="btn btn-sm btn-leather" onClick={() => setDialog('signin')}>Sign in</button>
          </div>
        </div>
        <i className="hd-progress" key={pathname} aria-hidden="true" />
      </header>

      <main id="main" ref={main} className="main">
        <div className="page" key={pathname}>{children}</div>
      </main>

      <footer className="ft">
        <div className="ft-orn" aria-hidden="true" />
        <p>SomeGamesGeek is an unofficial fan project. Age of Empires and its images are © Microsoft / World's Edge.</p>
        <nav aria-label="Site">
          {['Pricing', 'Terms', 'Privacy', 'Refunds', 'Account'].map((l) => <a key={l} href="#" onClick={offsite}>{l}</a>)}
        </nav>
        <p className="ft-mock">Mockup v3 · not live yet</p>
      </footer>

      <button type="button" className="fab" onClick={() => setDialog('feedback')} aria-label="Send feedback" title="Send feedback">
        <Icon name="quill" />
      </button>

      <nav className="tabbar" aria-label="Age of Empires III sections">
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

/** Header links with a gold marker that glides to the current page. */
function MainNav({ pathname }: { pathname: string }) {
  const box = useRef<HTMLElement>(null);
  const [mark, setMark] = useState<CSSProperties>({ opacity: 0 });
  useLayoutEffect(() => {
    const place = () => {
      const a = box.current?.querySelector<HTMLElement>('a.active:not(.nav-cta)');
      setMark(a ? { width: a.offsetWidth - 28, transform: `translateX(${a.offsetLeft + 14}px)`, opacity: 1 } : { opacity: 0 });
    };
    place();
    const ro = new ResizeObserver(place);
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, [pathname]);
  return (
    <nav className="nav" ref={box} aria-label="Age of Empires III">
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
    setTimeout(onClose, 220);
  };
  return { ref, close };
}

function SignIn({ onClose }: { onClose: () => void }) {
  const { ref, close } = useDialog(onClose);
  const [mode, setMode] = useState<'in' | 'new'>('in');
  const [pin, setPin] = useState('');
  return (
    <dialog ref={ref} className="dlg" aria-labelledby="si-t" onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => e.target === ref.current && close()}>
      <div className="dlg-in parch">
        <button className="dlg-x" onClick={close} aria-label="Close">×</button>
        <p className="eyebrow">SomeGamesGeek account</p>
        <h2 id="si-t">{mode === 'in' ? 'Welcome back' : 'Join the expedition'}</h2>
        <div className="dlg-tabs" role="tablist">
          <button role="tab" aria-selected={mode === 'in'} onClick={() => setMode('in')}>Sign in</button>
          <button role="tab" aria-selected={mode === 'new'} onClick={() => setMode('new')}>Create account</button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); close(); }}>
          <label className="fld"><span>Username</span><input autoComplete="username" placeholder="e.g. musketeer42" /></label>
          <label className="fld">
            <span>6-digit PIN</span>
            <span className="pin">
              <input inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} aria-label="PIN" />
              {Array.from({ length: 6 }, (_, i) => <i key={i} className={i < pin.length ? 'on' : i === pin.length ? 'cur' : ''} />)}
            </span>
          </label>
          <button className="btn btn-leather btn-wide" type="submit">{mode === 'in' ? 'Sign in' : 'Create account'}</button>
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
      <div className="dlg-in parch letter">
        <button className="dlg-x" onClick={close} aria-label="Close">×</button>
        {sent ? (
          <div className="sealed">
            <span className="seal seal-stamp" aria-hidden="true">SG</span>
            <h2>Sealed and sent</h2>
            <p>Thank you. Every letter is read.</p>
            <button className="btn btn-leather" onClick={close}>Close</button>
          </div>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); setSent(true); }}>
            <p className="eyebrow">Feedback · Age of Empires III</p>
            <h2 id="fb-t">Write to us</h2>
            <div className="kinds" role="radiogroup" aria-label="Kind">
              {['Idea', 'Bug', 'Wrong data', 'Other'].map((k) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}>{k}</button>
              ))}
            </div>
            <label className="fld"><span>Your message</span><textarea rows={5} placeholder="What should be better?" /></label>
            <button className="btn btn-leather btn-wide" type="submit">Seal and send</button>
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
          <Route path="/civs" element={<CivList />} />
          <Route path="/civs/:id" element={<CivPage />} />
          <Route path="/units" element={<UnitsList />} />
          <Route path="/units/:id" element={<UnitPage />} />
          <Route path="/1v1" element={<Matchup />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Shell>
    </HashRouter>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
