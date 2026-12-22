/* Shared pieces of the Forge Master pages. After the game's own look: flat bright art with thick dark outlines,
   white windows with coloured title bars, chunky buttons with a pressed lip, and a hand-drawn landscape that
   changes with the age. Every icon is the game's own (npm run icons:forgemaster); the scenes are drawn here. */
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Img from '../../components/Img';
import { PagedFlow, Screen } from '../../components/paged';
import { ages, fmt, RARITY_NAMES, type Rarity } from './data';

export const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export { fmt };

/* ---------- icons ---------- */

export type IconKind = 'items' | 'pets' | 'mounts' | 'skills' | 'skins' | 'ages' | 'slots' | 'ui' | 'tech';
export const iconSrc = (kind: IconKind, id: string) => `/img/forgemaster/${kind}/${id}.webp`;

/** Only what is on the open page is drawn, so icons load at once; the key drops the old picture when a slot changes. */
export function GameIcon({ kind, id, alt = '', size = 32, className = '' }: { kind: IconKind; id: string; alt?: string; size?: number; className?: string }) {
  return <Img key={`${kind}/${id}`} src={iconSrc(kind, id)} alt={alt} size={size} eager className={`gi ${className}`} />;
}

/** The game's sword (Damage) and heart (Health), drawn in its outlined style. */
export function Sword({ size = 16 }: { size?: number }) {
  return (
    <svg className="si" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19.5 2.5 21.5 4.5 10 16l-2-2z" fill="#e8eef7" stroke="#1e1c28" strokeWidth="2" strokeLinejoin="round" />
      <path d="M5.5 12.5l6 6M7 17l-3.5 3.5" stroke="#1e1c28" strokeWidth="4.4" strokeLinecap="round" />
      <path d="M5.5 12.5l6 6" stroke="#f5b82e" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M7 17l-3.5 3.5" stroke="#9a5b2e" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
export function Heart({ size = 16 }: { size?: number }) {
  return (
    <svg className="si" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 21s-8.5-5.3-8.5-11.2A4.8 4.8 0 0 1 12 6.6a4.8 4.8 0 0 1 8.5 3.2C20.5 15.7 12 21 12 21z" fill="#f2525a" stroke="#1e1c28" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M7.4 9.2a2.2 2.2 0 0 1 2.4-1.4" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity=".8" />
    </svg>
  );
}

/** Damage and Health with their icons. */
export function Vals({ damage, health, big }: { damage: number; health: number; big?: boolean }) {
  return (
    <span className={`vals ${big ? 'big' : ''}`}>
      {damage > 0 && <span className="v-d" title="Damage"><Sword size={big ? 22 : 16} /><b>{fmt(damage)}</b></span>}
      {health > 0 && <span className="v-h" title="Health"><Heart size={big ? 22 : 16} /><b>{fmt(health)}</b></span>}
    </span>
  );
}

export function RarityPill({ r }: { r: Rarity }) {
  return <span className="rpill" style={{ '--rc': `var(--r-${r})` } as CSSProperties}>{RARITY_NAMES[r]}</span>;
}
export function AgePill({ age }: { age: number }) {
  const a = ages[age];
  if (!a) return null;
  return <span className="apill" style={{ '--ac': SCENES[a.id]?.accent } as CSSProperties}><GameIcon kind="ages" id={a.id} size={18} />{a.name}</span>;
}

/** Text with the game's thick dark outline. */
export const Out = ({ children, className = '' }: { children: ReactNode; className?: string }) => <span className={`out ${className}`}>{children}</span>;

/** A game window: white body, thick outline, a coloured title bar. `fill` takes the height that is left. */
export function Win({ title, tone = 'blue', icon, aside, children, className = '', fill }: {
  title?: ReactNode; tone?: 'blue' | 'green' | 'red' | 'yellow' | 'purple' | 'ink'; icon?: ReactNode; aside?: ReactNode;
  children: ReactNode; className?: string; fill?: boolean;
}) {
  return (
    <section className={`win ${fill ? 'fill' : ''} ${className}`}>
      {title && (
        <header className={`win-head wh-${tone}`}>
          {icon}<h3><Out>{title}</Out></h3>{aside && <span className="win-aside">{aside}</span>}
        </header>
      )}
      <div className="win-body">{children}</div>
    </section>
  );
}

/** A square item tile: frame in the age or rarity colour, the icon, a level badge. The theme can resize it with --ts. */
export function Tile({ kind, id, name, color, level, size = 84, onClick, active, empty, emptyIcon, sub, stars, label }: {
  kind?: IconKind; id?: string; name?: string; color?: string; level?: number | string; size?: number; onClick?: () => void;
  active?: boolean; empty?: boolean; emptyIcon?: [IconKind, string]; sub?: ReactNode; stars?: number; label?: string;
}) {
  const body = (
    <>
      <span className="tile-face" style={{ '--ts': `${size}px`, '--tc': color ?? '#c9ced8' } as CSSProperties}>
        {empty || !kind || !id
          ? emptyIcon ? <GameIcon kind={emptyIcon[0]} id={emptyIcon[1]} size={size * 0.56} className="tile-ghost" /> : <span className="tile-plus" aria-hidden="true">+</span>
          : <GameIcon kind={kind} id={id} alt={name ?? ''} size={size * 0.78} />}
        {level != null && level !== '' && <span className="tile-lv">{typeof level === 'number' ? `Lv ${level}` : level}</span>}
        {!!stars && <span className="tile-stars" aria-label={`Ascension ${stars}`}>{Array.from({ length: stars }, (_, i) => <i key={i} />)}</span>}
      </span>
      {(label || name) && <span className="tile-name">{label ?? name}</span>}
      {sub && <span className="tile-sub">{sub}</span>}
    </>
  );
  return onClick
    ? <button type="button" className={`tile ${active ? 'on' : ''} ${empty ? 'empty' : ''}`} onClick={onClick} aria-pressed={active} aria-label={label ?? name}>{body}</button>
    : <span className={`tile ${empty ? 'empty' : ''}`}>{body}</span>;
}

/* ---------- controls ---------- */

export function Seg<T extends string | number>({ items, value, onChange, label, className = '' }: {
  items: { id: T; label: ReactNode; icon?: ReactNode; title?: string }[]; value: T; onChange: (v: T) => void; label: string; className?: string;
}) {
  return (
    <div className={`seg ${className}`} role="tablist" aria-label={label}>
      {items.map((it) => (
        <button key={String(it.id)} type="button" role="tab" aria-selected={value === it.id} title={it.title} className={value === it.id ? 'on' : ''} onClick={() => onChange(it.id)}>
          {it.icon}<span>{it.label}</span>
        </button>
      ))}
    </div>
  );
}

/** Level: a slider with − and + and the number, like the game's upgrade bar. */
export function Stepper({ value, max, onChange, label = 'Level', min = 1 }: { value: number; max: number; onChange: (v: number) => void; label?: string; min?: number }) {
  const set = (v: number) => onChange(Math.max(min, Math.min(max, Math.round(v) || min)));
  return (
    <div className="stepper">
      <span className="st-label">{label}</span>
      <button type="button" className="st-btn" onClick={() => set(value - 1)} aria-label={`${label} down`} disabled={value <= min}>−</button>
      <input type="range" min={min} max={max} value={value} onChange={(e) => set(+e.target.value)} aria-label={label}
        style={{ '--p': `${((value - min) / Math.max(1, max - min)) * 100}%` } as CSSProperties} />
      <button type="button" className="st-btn" onClick={() => set(value + 1)} aria-label={`${label} up`} disabled={value >= max}>+</button>
      <input type="number" className="st-num" min={min} max={max} value={value} onChange={(e) => set(+e.target.value)} aria-label={`${label} number`} />
    </div>
  );
}

/** Ascension 0–3 as the game's stars. */
export function AscStars({ value, onChange, label = 'Ascension' }: { value: number; onChange: (v: number) => void; label?: string }) {
  return (
    <div className="asc" role="group" aria-label={label}>
      <span className="st-label">{label}</span>
      {[1, 2, 3].map((n) => (
        <button key={n} type="button" className={`asc-star ${value >= n ? 'on' : ''}`} aria-pressed={value >= n}
          aria-label={`${label} ${n}`} title={['Mega', 'Ultra', 'Apex'][n - 1]} onClick={() => onChange(value === n ? n - 1 : n)}>
          <GameIcon kind="ui" id="ascension" size={26} />
        </button>
      ))}
    </div>
  );
}

export function RarityPills({ value, onChange, options }: { value: Rarity | ''; onChange: (r: Rarity | '') => void; options: Rarity[] }) {
  return (
    <div className="rpills" role="group" aria-label="Rarity">
      <button type="button" className={!value ? 'on' : ''} onClick={() => onChange('')}>All</button>
      {options.map((r) => (
        <button key={r} type="button" className={value === r ? 'on' : ''} style={{ '--rc': `var(--r-${r})` } as CSSProperties} onClick={() => onChange(r)}>{RARITY_NAMES[r]}</button>
      ))}
    </div>
  );
}

/** The game's character-screen tabs: an icon over a short name, all in one row. */
export function Tabs<T extends string>({ items, value, onChange, label }: {
  items: readonly { v: T; label: string; short?: string; icon: ReactNode }[]; value: T; onChange: (v: T) => void; label: string;
}) {
  return (
    <div className="ftabs" role="tablist" aria-label={label} style={{ '--n': items.length } as CSSProperties}>
      {items.map((it) => (
        <button key={it.v} type="button" role="tab" aria-selected={value === it.v} aria-label={it.label} className={value === it.v ? 'on' : ''} onClick={() => onChange(it.v)}>
          {it.icon}<span className="tl">{it.label}</span><span className="tsh">{it.short ?? it.label}</span>
        </button>
      ))}
    </div>
  );
}

/** True while the screen matches a media query. */
export function useMedia(query: string) {
  const [on, setOn] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const m = window.matchMedia(query);
    const set = () => setOn(m.matches);
    set();
    m.addEventListener('change', set);
    return () => m.removeEventListener('change', set);
  }, [query]);
  return on;
}

/* ---------- popup window ---------- */

/** The game's pop-up. It has a fixed height (`h`, or the screen if that is smaller), so what is inside pages instead of scrolling. */
export function Popup({ title, tone = 'blue', onClose, children, wide, h = 560, foot }: {
  title: ReactNode; tone?: 'blue' | 'green' | 'red' | 'yellow' | 'purple'; onClose: () => void; children: ReactNode; wide?: boolean; h?: number; foot?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const done = useRef(onClose);
  done.current = onClose;
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    const html = document.documentElement;
    html.classList.add('lock');
    return () => html.classList.remove('lock');
  }, []);
  const close = () => {
    const d = ref.current;
    if (!d || reducedMotion()) return done.current();
    d.classList.add('closing');
    setTimeout(() => done.current(), 180);
  };
  return (
    <dialog ref={ref} className={`pop ${wide ? 'wide' : ''}`} style={{ '--ph': `${h}px` } as CSSProperties} onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => e.target === ref.current && close()}>
      <div className="pop-in">
        <header className={`win-head wh-${tone}`}><h2><Out>{title}</Out></h2></header>
        <button type="button" className="pop-x" onClick={close} aria-label="Close">×</button>
        <div className="pop-body">{children}</div>
        {foot && <footer className="pop-actions">{foot}</footer>}
      </div>
    </dialog>
  );
}

/** The round "i" button: the page's rules and notes in a pop-up. */
export function Help({ title, children, h = 520, label = 'How it works' }: { title: string; children: ReactNode; h?: number; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="help" onClick={() => setOpen(true)} aria-label={label} title={label}>i</button>
      {open && <Popup title={title} onClose={() => setOpen(false)} h={h}><PagedFlow label={title} id="help" col={300} className="help-flow">{children}</PagedFlow></Popup>}
    </>
  );
}

/* ---------- motion ---------- */

export function CountUp({ to, dur = 1200, format = (v: number) => fmt(Math.round(v)) }: { to: number; dur?: number; format?: (v: number) => string }) {
  const [v, setV] = useState(reducedMotion() ? to : 0);
  const el = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (reducedMotion()) { setV(to); return; }
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, Math.max(0, t - t0) / dur);
        setV(to * (1 - Math.pow(1 - p, 3)));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    if (el.current) io.observe(el.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to, dur]);
  return <span ref={el} className="num">{format(v)}</span>;
}

/** Pointer position for the scene parallax and button shine. */
export function usePointerFx() {
  useEffect(() => {
    if (reducedMotion() || !matchMedia('(hover: hover)').matches) return;
    let raf = 0, x = 0, y = 0;
    const move = (e: PointerEvent) => {
      x = e.clientX / innerWidth - 0.5;
      y = e.clientY / innerHeight - 0.5;
      if (!raf) raf = requestAnimationFrame(() => {
        raf = 0;
        document.documentElement.style.setProperty('--px', x.toFixed(3));
        document.documentElement.style.setProperty('--py', y.toFixed(3));
      });
    };
    document.addEventListener('pointermove', move, { passive: true });
    return () => { document.removeEventListener('pointermove', move); cancelAnimationFrame(raf); };
  }, []);
}

export function useToast() {
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(''), 2400);
    return () => clearTimeout(t);
  }, [msg]);
  return { msg, show: setMsg };
}

/** Sparks and confetti on a canvas over the page, for forging and wins. */
export function useSparks() {
  const ref = useRef<HTMLCanvasElement>(null);
  const parts = useRef<{ x: number; y: number; vx: number; vy: number; life: number; max: number; c: string; s: number; r: number; vr: number; sq: boolean }[]>([]);
  const raf = useRef(0);
  const burst = (x: number, y: number, colors: string[], n = 46, power = 1) => {
    const cv = ref.current;
    if (!cv || reducedMotion()) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const r = cv.getBoundingClientRect();
    if (cv.width !== r.width * dpr) { cv.width = r.width * dpr; cv.height = r.height * dpr; }
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5;
      const v = (4 + Math.random() * 7) * power;
      parts.current.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 40 + Math.random() * 30, c: colors[i % colors.length], s: 3 + Math.random() * 5, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, sq: Math.random() < 0.5 });
    }
    if (!raf.current) raf.current = requestAnimationFrame(step);
  };
  const step = () => {
    const cv = ref.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) { raf.current = 0; return; }
    const dpr = cv.width / Math.max(1, cv.getBoundingClientRect().width);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cv.width, cv.height);
    parts.current = parts.current.filter((p) => p.life < p.max);
    for (const p of parts.current) {
      p.life++; p.x += p.vx; p.y += p.vy; p.vy += 0.32; p.vx *= 0.985; p.r += p.vr;
      ctx.globalAlpha = 1 - Math.pow(p.life / p.max, 3);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.fillStyle = p.c; ctx.strokeStyle = '#1e1c28'; ctx.lineWidth = 1.6;
      if (p.sq) { ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s); ctx.strokeRect(-p.s / 2, -p.s / 2, p.s, p.s); }
      else { ctx.beginPath(); for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; ctx.lineTo(Math.cos(a) * p.s, Math.sin(a) * p.s); ctx.lineTo(Math.cos(a + Math.PI / 4) * p.s * 0.35, Math.sin(a + Math.PI / 4) * p.s * 0.35); } ctx.closePath(); ctx.fill(); ctx.stroke(); }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    raf.current = parts.current.length ? requestAnimationFrame(step) : 0;
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return { ref, burst };
}

/* ---------- scenes: a landscape per age, drawn flat like the game's backdrops ---------- */

type Shape = 'peaks' | 'castle' | 'town' | 'city' | 'planets' | 'crystals' | 'spikes' | 'temple';
interface SceneDef { sky: [string, string]; sun: string; cloud: string; far: string; mid: string; near: string; ground: string; accent: string; shape: Shape; night?: boolean }

/** Our own palette for each age (frames, chips and the scene behind the page). */
export const SCENES: Record<string, SceneDef> = {
  primitive: { sky: ['#ffc98f', '#ffe9c7'], sun: '#fff4d6', cloud: '#fff6e6', far: '#e9b47e', mid: '#cf8f55', near: '#a8693a', ground: '#7d4c2a', accent: '#c98a52', shape: 'peaks' },
  medieval: { sky: ['#8fd0f5', '#e2f5ff'], sun: '#fffbe8', cloud: '#ffffff', far: '#b8dba0', mid: '#7cc06a', near: '#4f9b48', ground: '#3d7a3a', accent: '#5fb24f', shape: 'castle' },
  'early-modern': { sky: ['#7ec6dd', '#f4ead0'], sun: '#fff6dc', cloud: '#fffaf0', far: '#bfcfa6', mid: '#8fae7c', near: '#62886a', ground: '#4b6b57', accent: '#3fa3a0', shape: 'town' },
  modern: { sky: ['#9dbbe0', '#edf2f8'], sun: '#ffffff', cloud: '#ffffff', far: '#b4c1d6', mid: '#8796b2', near: '#5f6d8c', ground: '#485473', accent: '#4f86d9', shape: 'city' },
  space: { sky: ['#191b45', '#3f3478'], sun: '#ffd86b', cloud: '#5a4c99', far: '#4a3f8a', mid: '#352d70', near: '#272257', ground: '#1d1945', accent: '#6c6cff', shape: 'planets', night: true },
  interstellar: { sky: ['#26124a', '#7a3384'], sun: '#ff9bd2', cloud: '#7d3f8f', far: '#7c3f92', mid: '#5a2c74', near: '#41205a', ground: '#2f1743', accent: '#b24fd6', shape: 'planets', night: true },
  multiverse: { sky: ['#30195e', '#c4559f'], sun: '#ffe3f4', cloud: '#9a4ea0', far: '#9b4d9c', mid: '#6f3a85', near: '#4f2a6a', ground: '#381d4f', accent: '#e05fae', shape: 'crystals', night: true },
  quantum: { sky: ['#0c2638', '#1f7380'], sun: '#bffcff', cloud: '#2a7d86', far: '#277682', mid: '#1b5866', near: '#124150', ground: '#0c303d', accent: '#21c2c8', shape: 'crystals', night: true },
  underworld: { sky: ['#2e0f1f', '#88303c'], sun: '#ff9f5a', cloud: '#6a2a37', far: '#6b2538', mid: '#4d1a2b', near: '#36121f', ground: '#250b15', accent: '#e0483f', shape: 'spikes', night: true },
  divine: { sky: ['#ffd98a', '#fff7e3'], sun: '#ffffff', cloud: '#ffffff', far: '#f2d79a', mid: '#e5bf6c', near: '#cf9f4c', ground: '#ad7f35', accent: '#f0b429', shape: 'temple' },
  heroic: { sky: ['#ff8a5c', '#ffd29e'], sun: '#fff1c9', cloud: '#ffe2c4', far: '#e0784f', mid: '#bb5338', near: '#8f3a2a', ground: '#66271d', accent: '#ff6a3d', shape: 'peaks' },
  infinite: { sky: ['#232877', '#7482ff'], sun: '#e8ecff', cloud: '#5a64c4', far: '#5560c4', mid: '#3d4799', near: '#2c3479', ground: '#1f265e', accent: '#6c7bff', shape: 'crystals', night: true },
  eternal: { sky: ['#0f1020', '#33304e'], sun: '#ffd76a', cloud: '#3a3858', far: '#403d60', mid: '#2c2a48', near: '#1f1e36', ground: '#151426', accent: '#e8b53a', shape: 'temple', night: true },
};
export const ageColor = (age: number) => SCENES[ages[age]?.id]?.accent ?? '#9aa3b5';
export const rarityColor = (r: Rarity) => `var(--r-${r})`;
export const sceneVars = (id: string): CSSProperties => {
  const s = SCENES[id] ?? SCENES.medieval;
  return { '--sky1': s.sky[0], '--sky2': s.sky[1], '--sun': s.sun, '--cloud': s.cloud, '--far': s.far, '--mid': s.mid, '--near': s.near, '--ground': s.ground, '--accent': s.accent } as CSSProperties;
};

function rng(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}
const W = 1600, BASE = 330;

/** The far silhouette for an age: mountains, a castle, a town, a skyline, crystals, spikes or a temple. */
function farPath(shape: Shape): string {
  const r = rng(shape.length * 977 + 13);
  let d = `M0 ${BASE + 20}`, holes = '';
  if (shape === 'peaks') {
    let x = 0;
    while (x < W) { const w = 120 + r() * 170, h = 90 + r() * 150; d += `L${x + w / 2} ${BASE - h}L${x + w} ${BASE - 10 - r() * 30}`; x += w; }
  } else if (shape === 'castle' || shape === 'town') {
    let x = 0;
    while (x < W) {
      const tower = r() < (shape === 'castle' ? 0.45 : 0.25);
      const w = tower ? 46 + r() * 30 : 70 + r() * 90, h = tower ? 150 + r() * 90 : 60 + r() * 70;
      const top = BASE - h;
      if (tower && shape === 'castle') {
        d += `L${x} ${top}`;
        for (let i = 0; i < 4; i++) { const s = w / 4; d += `L${x + i * s} ${top - 12}L${x + i * s + s / 2} ${top - 12}L${x + i * s + s / 2} ${top}L${x + (i + 1) * s} ${top}`; }
        d += `L${x + w} ${BASE}`;
      } else if (tower) {
        d += `L${x} ${top}L${x + w / 2} ${top - 60}L${x + w} ${top}L${x + w} ${BASE}`;
      } else if (shape === 'castle') {
        d += `L${x} ${BASE - h * 0.55}`;
        for (let i = 0; i < 5; i++) { const s = w / 5; d += `L${x + i * s} ${BASE - h * 0.55 - 9}L${x + i * s + s / 2} ${BASE - h * 0.55 - 9}L${x + i * s + s / 2} ${BASE - h * 0.55}L${x + (i + 1) * s} ${BASE - h * 0.55}`; }
        d += `L${x + w} ${BASE}`;
      } else {
        d += `L${x} ${top}L${x + w / 2} ${top - 34}L${x + w} ${top}L${x + w} ${BASE}`;
      }
      x += w + (shape === 'town' ? 6 : 0);
    }
  } else if (shape === 'city') {
    let x = 0;
    while (x < W) {
      const w = 50 + r() * 80, h = 80 + r() * 200;
      d += `L${x} ${BASE - h}`;
      if (r() < 0.3) d += `L${x + w / 2 - 2} ${BASE - h}L${x + w / 2 - 2} ${BASE - h - 30}L${x + w / 2 + 2} ${BASE - h - 30}L${x + w / 2 + 2} ${BASE - h}`;
      d += `L${x + w} ${BASE - h}L${x + w} ${BASE}`;
      x += w + 4;
    }
  } else if (shape === 'planets') {
    let x = 0;
    while (x < W) { const w = 140 + r() * 200, h = 30 + r() * 60; d += `Q${x + w / 2} ${BASE - h * 2} ${x + w} ${BASE - 6}`; x += w; }
  } else if (shape === 'crystals') {
    let x = 0;
    while (x < W) {
      const n = 2 + Math.floor(r() * 3);
      for (let i = 0; i < n; i++) { const w = 26 + r() * 30, h = 90 + r() * 190; d += `L${x} ${BASE - h * 0.6}L${x + w / 2} ${BASE - h}L${x + w} ${BASE - h * 0.6}L${x + w} ${BASE}`; x += w - 6; }
      x += 30 + r() * 80;
      d += `L${x} ${BASE}`;
    }
  } else if (shape === 'spikes') {
    let x = 0;
    while (x < W) { const w = 30 + r() * 60, h = 60 + r() * 200; d += `L${x + w * 0.45} ${BASE - h}L${x + w * 0.6} ${BASE - h + 20}L${x + w} ${BASE - 20 - r() * 30}`; x += w; }
  } else {
    // temple: a pediment on columns over a stepped base; the gaps between columns are holes (even-odd fill)
    let x = 40;
    d += `L0 ${BASE - 20}L${x} ${BASE - 20}`;
    while (x < W) {
      if (r() < 0.5) {
        const w = 200 + r() * 110, h = 120 + r() * 60, top = BASE - h, cols = 5 + Math.floor(r() * 2), inner = w - 24, col = inner / (cols * 2 - 1);
        d += `L${x} ${BASE - 20}L${x} ${BASE - 30}L${x + 8} ${BASE - 30}L${x + 8} ${top + 16}L${x} ${top + 16}L${x} ${top}L${x + w / 2} ${top - 44}L${x + w} ${top}L${x + w} ${top + 16}L${x + w - 8} ${top + 16}L${x + w - 8} ${BASE - 30}L${x + w} ${BASE - 30}L${x + w} ${BASE - 20}`;
        for (let i = 0; i < cols - 1; i++) { const gx = x + 12 + col * (i * 2 + 1); holes += `M${gx} ${top + 24}H${gx + col}V${BASE - 34}H${gx}Z`; }
        x += w;
        const gap = 30 + r() * 60;
        d += `L${x + gap} ${BASE - 20}`;
        x += gap;
      } else { const w = 90 + r() * 120; d += `L${x} ${BASE - 38}L${x + w} ${BASE - 38}L${x + w} ${BASE - 20}`; x += w; }
    }
  }
  return `${d}L${W} ${BASE + 20}L${W} 460L0 460Z${holes}`;
}
const hills = (y: number, amp: number, seed: number, n = 7) => {
  const r = rng(seed);
  let d = `M0 ${y}`;
  const step = W / n;
  for (let i = 0; i < n; i++) d += `Q${i * step + step / 2} ${y - amp * (0.4 + r())} ${(i + 1) * step} ${y + (r() - 0.5) * amp * 0.5}`;
  return `${d}L${W} 460L0 460Z`;
};
const CLOUD = 'M0 40a26 26 0 0 1 30-25 36 36 0 0 1 64-6 28 28 0 0 1 46 18 20 20 0 0 1 4 39H6A20 20 0 0 1 0 40z';

export function Scene({ age, compact, className = '' }: { age: string; compact?: boolean; className?: string }) {
  const def = SCENES[age] ?? SCENES.medieval;
  const far = useMemo(() => farPath(def.shape), [def.shape]);
  const stars = useMemo(() => { const r = rng(7); return Array.from({ length: 46 }, () => [r() * W, r() * 240, 0.8 + r() * 1.8, r() * 4] as const); }, []);
  const planets = def.shape === 'planets' || def.shape === 'crystals';
  const gid = `sky${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <div className={`scene ${compact ? 'compact' : ''} ${def.night ? 'night' : ''} ${className}`} style={sceneVars(age)} aria-hidden="true">
      <svg viewBox={`0 0 ${W} 460`} preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="sky1" /><stop offset="1" className="sky2" /></linearGradient>
        </defs>
        <rect width={W} height="460" fill={`url(#${gid})`} />
        <g className="stars">{stars.map(([x, y, s, d], i) => <circle key={i} cx={x} cy={y} r={s} style={{ animationDelay: `${d}s` }} />)}</g>
        <g className="sun lay" style={{ '--d': 0.6 } as CSSProperties}>
          <circle cx="1210" cy="110" r="96" className="halo" />
          <circle cx="1210" cy="110" r="56" />
          {planets && <><circle cx="300" cy="90" r="34" className="planet" /><ellipse cx="300" cy="90" rx="58" ry="10" className="ring" /></>}
        </g>
        <g className="clouds">
          {[[120, 70, 1.3, 0], [640, 130, 0.9, -30], [1000, 50, 1.1, -60], [1400, 150, 0.8, -15]].map(([x, y, s, delay], i) => (
            <path key={i} d={CLOUD} transform={`translate(${x} ${y}) scale(${s})`} style={{ animationDelay: `${delay}s` }} />
          ))}
        </g>
        <g className="lay" style={{ '--d': 1 } as CSSProperties}><path key={def.shape} className="far" d={far} fillRule="evenodd" /></g>
        <g className="lay" style={{ '--d': 1.8 } as CSSProperties}><path className="mid" d={hills(360, 46, 3)} /></g>
        <g className="lay" style={{ '--d': 2.8 } as CSSProperties}><path className="near" d={hills(396, 30, 9, 5)} /></g>
        <rect className="ground" y="418" width={W} height="42" />
        <path className="road" d={`M0 432H${W}`} />
      </svg>
    </div>
  );
}

/** One screen of a page: the landscape behind it, a title row with tools, and the part that pages. */
export function Page({ scene = 'medieval', title, note, head, children, className = '' }: { scene?: string; title: ReactNode; note?: ReactNode; head?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <>
      <Scene age={scene} compact className="backdrop" />
      <Screen className={className} head={(
        <>
          <header className="shead"><h1 className="shead-t"><Out>{title}</Out></h1>{note && <p>{note}</p>}</header>
          {head}
        </>
      )}>{children}</Screen>
    </>
  );
}

/** Wraps every Forge Master page: scopes its styles (.fm), runs the scene parallax and sets the tab title. */
export function FmPage({ title, children }: { title?: string; children: ReactNode }) {
  usePointerFx();
  useEffect(() => {
    document.title = title ? `${title} · Forge Master · SomeGamesGeek` : 'Forge Master · SomeGamesGeek';
  }, [title]);
  return <div className="fm">{children}</div>;
}
