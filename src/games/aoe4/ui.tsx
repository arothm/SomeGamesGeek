/* Shared pieces of the Age of Empires IV pages: headings, HUD icons, unit cards, flags, motion helpers and the 3D canvases. */
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Img, { resolveImage } from '../../components/Img';
import { at, ageFor, categoryOf, CATEGORY_NAMES, civById, civs, isFieldArmy, units } from './data';
import type { Civ, Cost as CostT, Unit } from './types';
import { reducedMotion } from '../../components/motion';
// three.js and the world map only load when a 3D canvas is on screen, so the list pages stay light.
import type { AtlasCiv, AtlasLabel } from './scenes';
const loadScenes = () => import('./scenes');

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

export { Img };
export const ROMAN = ['I', 'II', 'III', 'IV'];
export const AGE_NAMES = ['Dark Age', 'Feudal Age', 'Castle Age', 'Imperial Age'];
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const fmt = (n: number) => n.toLocaleString('en-US');
export const flagOf = (c: Pick<Civ, 'flag'> | undefined) => resolveImage(c?.flag) ?? '';
/** The full-size flag from the game files, for big pictures and the 3D scenes. */
export const bigFlag = (c: Pick<Civ, 'id'>) => `/img/aoe4/flags/${c.id}.webp`;

/** Runs a state change inside a view transition where the browser has them, so lists glide into their new order. */
export function vt(fn: () => void) {
  const d = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (d.startViewTransition && !reducedMotion()) d.startViewTransition(() => flushSync(fn));
  else fn();
}

/* ---------- headings ---------- */

/** A section title between two gold rules that end in diamonds, like the game's menu headers. */
export function Orn({ children, as: Tag = 'h2', id }: { children: ReactNode; as?: 'h2' | 'h3'; id?: string }) {
  return <Tag className="orn" id={id} data-rv><span>{children}</span></Tag>;
}

export function PageHead({ eyebrow, title, lead, children }: { eyebrow: string; title: ReactNode; lead?: ReactNode; children?: ReactNode }) {
  return (
    <header className="ph">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="ph-title"><SplitTitle text={title} /></h1>
      {lead && <p className="lead">{lead}</p>}
      {children}
    </header>
  );
}

/** Titles rise in letter by letter. */
export function SplitTitle({ text }: { text: ReactNode }) {
  if (typeof text !== 'string') return <>{text}</>;
  let n = 0;
  return (
    <span className="split" aria-label={text}>
      {text.split(' ').map((w, wi, all) => (
        <Fragment key={wi}>
          <span className="split-w" aria-hidden="true">
            {[...w].map((ch, ci) => <span key={ci} className="split-c" style={{ '--c': n++ } as CSSProperties}>{ch}</span>)}
          </span>
          {wi < all.length - 1 ? ' ' : null}
        </Fragment>
      ))}
    </span>
  );
}

/* ---------- the game's own HUD art (npm run icons:aoe4) ---------- */

const RES_KEY: Record<string, string> = { food: 'food', wood: 'wood', gold: 'gold', stone: 'stone', oliveoil: 'oliveoil', 'olive oil': 'oliveoil', silver: 'silver', pop: 'pop', time: 'time' };
const RES_LABEL: Record<string, string> = { oliveoil: 'Olive oil', pop: 'Population', time: 'Time' };
export function Res({ k, label }: { k: string; label?: boolean }) {
  const key = RES_KEY[k] ?? k;
  const name = RES_LABEL[key] ?? cap(key);
  return <img className={`res res-${key}`} src={`/img/aoe4/ui/resource-${key}.webp`} alt={label ? name : ''} title={name} width={24} height={18} loading="lazy" decoding="async" />;
}
export function Cost({ cost, big }: { cost: CostT | Record<string, number> | undefined; big?: boolean }) {
  const entries = Object.entries(cost ?? {}).filter(([k, v]) => v && RES_KEY[k]);
  if (!entries.length) return <span className="muted">Free</span>;
  return (
    <span className={`cost ${big ? 'cost-big' : ''}`}>
      {entries.map(([k, v]) => <span key={k}><Res k={k} label />{v}</span>)}
    </span>
  );
}

/** The game's gold age numeral in a dark medallion. */
export function AgeGem({ age, title }: { age?: number; title?: string }) {
  if (!age) return null;
  return (
    <span className="agegem" title={title ?? AGE_NAMES[age - 1]}>
      <img src={`/img/aoe4/ui/age-${age}.webp`} alt={`Age ${ROMAN[age - 1]}`} />
    </span>
  );
}

/* ---------- numbers ---------- */

export function CountUp({ to, dur = 1400 }: { to: number; dur?: number }) {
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
        const p = Math.min(1, Math.max(0, t - t0) / dur); // the first frame can be stamped before t0
        setV(Math.round(to * (1 - Math.pow(1 - p, 4))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    if (el.current) io.observe(el.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to, dur]);
  return <span ref={el} className="num">{fmt(v)}</span>;
}

/* ---------- motion helpers ---------- */

/** Anything marked data-rv fades up when it scrolls into view; siblings stagger by --i. */
export function useReveal(root: RefObject<HTMLElement | null>, key: string) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (reducedMotion() || !('IntersectionObserver' in window)) { el.querySelectorAll('[data-rv]').forEach((e) => e.classList.add('in')); return; }
    const io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }, { rootMargin: '0px 0px -8% 0px' });
    // Kept per run: React runs effects twice in development, and a mark on the element would stop the second run.
    const seen = new WeakSet<Element>();
    const scan = () => el.querySelectorAll('[data-rv]:not(.in)').forEach((e) => { if (seen.has(e)) return; seen.add(e); io.observe(e); });
    scan();
    let raf = 0;
    const mo = new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; scan(); }); });
    mo.observe(el, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); cancelAnimationFrame(raf); };
  }, [root, key]);
}

/** Cards light up where the pointer is (--mx/--my) and tilt toward it (--rx/--ry). */
export function usePointerFx() {
  useEffect(() => {
    if (reducedMotion() || !matchMedia('(hover: hover)').matches) return;
    let cur: HTMLElement | null = null;
    const move = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.('.spot, .tilt') as HTMLElement | null;
      if (cur && cur !== el) { cur.style.removeProperty('--rx'); cur.style.removeProperty('--ry'); }
      cur = el;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty('--mx', `${x * 100}%`);
      el.style.setProperty('--my', `${y * 100}%`);
      if (el.classList.contains('tilt')) {
        el.style.setProperty('--rx', `${(0.5 - y) * 9}deg`);
        el.style.setProperty('--ry', `${(x - 0.5) * 11}deg`);
      }
    };
    document.addEventListener('pointermove', move, { passive: true });
    return () => document.removeEventListener('pointermove', move);
  }, []);
}

/* ---------- segmented control with a sliding gold marker ---------- */

export function Seg<T extends string | number>({ items, value, onChange, label, className = '' }: {
  items: { v: T; label: ReactNode; n?: number }[]; value: T; onChange: (v: T) => void; label: string; className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [mark, setMark] = useState<CSSProperties>({ opacity: 0 });
  useLayoutEffect(() => {
    const place = () => {
      const b = box.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!b || !box.current) return;
      setMark({ width: b.offsetWidth, transform: `translateX(${b.offsetLeft}px)`, height: b.offsetHeight, top: b.offsetTop, opacity: 1 });
      const s = box.current;
      if (b.offsetLeft < s.scrollLeft || b.offsetLeft + b.offsetWidth > s.scrollLeft + s.clientWidth) s.scrollTo({ left: b.offsetLeft - 16, behavior: 'smooth' });
    };
    place();
    const ro = new ResizeObserver(place);
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, [value, items.length]);
  return (
    <div className={`seg ${className}`} ref={box} role="group" aria-label={label}>
      <i className="seg-mark" style={mark} aria-hidden="true" />
      {items.map((it) => (
        <button key={String(it.v)} type="button" aria-pressed={it.v === value} onClick={() => onChange(it.v)}>
          {it.label}{it.n !== undefined && <small>{it.n}</small>}
        </button>
      ))}
    </div>
  );
}

/* ---------- ratings ---------- */

/** The game rates civilizations 1 to 3 for how hard they are to play. */
export function Difficulty({ value }: { value?: number }) {
  if (!value) return null;
  const word = ['Basic', 'Intermediate', 'Expert'][value - 1] ?? '';
  return (
    <span className="diff" title={`Difficulty: ${word}`}>
      <span className="pips" aria-hidden="true">{[1, 2, 3].map((i) => <i key={i} className={i <= value ? 'on' : ''} />)}</span>
      <span>{word}</span>
    </span>
  );
}

/* ---------- units ---------- */

const field = units.filter((u) => isFieldArmy(u) && u.hp);
const top = <T,>(v: T | T[] | undefined) => (Array.isArray(v) ? v[v.length - 1] : v);
export const damageAt = (u: Unit, t: number) => Math.max(at(u.attacks.melee?.damage, t) ?? 0, at(u.attacks.ranged?.damage, t) ?? 0, at(u.attacks.siege?.damage, t) ?? 0);
// Bars are scaled to the 90th-percentile field unit, so a few elephants and bombards don't flatten everyone else; the bar caps at full.
const p90 = (xs: number[]) => {
  const s = xs.filter((x) => x > 0).sort((a, b) => a - b);
  return s[Math.floor(s.length * 0.9)] ?? 1;
};
export const MAX = {
  hp: p90(field.map((u) => top(u.hp) ?? 0)),
  dmg: p90(field.map((u) => damageAt(u, 9))),
  range: p90(field.map((u) => Math.max(u.attacks.ranged?.range ?? 0, u.attacks.siege?.range ?? 0))),
  speed: p90(field.map((u) => u.speed ?? 0)),
  los: p90(field.map((u) => u.los ?? 0)),
};
export const roleName = (u: Unit) => u.type[0] ?? CATEGORY_NAMES[categoryOf(u)];

export function Portrait({ u, size = 'm' }: { u: Unit; size?: 's' | 'm' | 'l' }) {
  return <span className={`port port-${size}`}><Img src={u.icon} alt="" eager={size === 'l'} /></span>;
}

export function UnitMini({ u, sub }: { u: Unit; sub?: string }) {
  return (
    <Link to={`/aoe4/units/${u.id}`} className="umini spot">
      <Portrait u={u} size="s" />
      <span><b>{u.name}</b><small>{sub ?? roleName(u)}</small></span>
    </Link>
  );
}

export function Meter({ label, value, max, show }: { label: string; value: number; max: number; show?: string }) {
  const w = Math.max(3, Math.min(100, (value / max) * 100));
  return (
    <div className="meter">
      <span className="meter-l">{label}</span>
      <span className="meter-bar"><i style={{ '--w': `${w}%` } as CSSProperties} /></span>
      <span className="meter-v">{show ?? value}</span>
    </div>
  );
}

export function UnitCard({ u, civ, i = 0 }: { u: Unit; civ?: string; i?: number }) {
  const age = ageFor(u, civ);
  const hp = at(u.hp, 0);
  const dmg = damageAt(u, 0);
  return (
    <Link to={`/aoe4/units/${u.id}`} className="ucard spot tilt" data-rv style={{ '--i': i % 12, viewTransitionName: `u-${u.id}` } as CSSProperties}>
      <span className="ucard-top">
        <Portrait u={u} />
        <AgeGem age={age} />
      </span>
      <b className="ucard-name">{u.name}</b>
      <small className="ucard-role">{roleName(u)}</small>
      <Cost cost={civ ? u.costByCiv?.[civ] ?? u.cost : u.cost} />
      {hp ? (
        <span className="ucard-meters">
          <Meter label="HP" value={hp} max={MAX.hp} />
          {dmg > 0 && <Meter label="ATK" value={dmg} max={MAX.dmg} />}
        </span>
      ) : null}
    </Link>
  );
}

/* ---------- civs ---------- */

export function Flag({ civ, className = '' }: { civ: Pick<Civ, 'flag' | 'name'> | undefined; className?: string }) {
  return <span className={`flag ${className}`}><Img src={civ?.flag} alt={civ?.name ?? ''} eager /></span>;
}

export function CivSelect({ value, onChange, label, exclude }: { value: string; onChange: (id: string) => void; label: string; exclude?: string }) {
  const civ = civById.get(value);
  return (
    <label className="civsel">
      <span className="civsel-l">{label}</span>
      <span className="civsel-row">
        <Flag civ={civ} className="flag-xs" />
        <select value={value} onChange={(e) => onChange(e.target.value)}>
          {!value && <option value="">Choose…</option>}
          {civs.filter((c) => c.id !== exclude).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </span>
    </label>
  );
}

/* ---------- where each civilization stands on the globe ---------- */

// Each civilization's historical seat (latitude, longitude). Where a variant shares its parent's capital, it gets
// another place tied to its own history, so the two flags don't share one pin.
const SEATS: Record<string, [number, number, string]> = {
  english: [51.51, -0.13, 'London'],
  'house-of-lancaster': [54.05, -2.80, 'Lancaster'],
  scots: [55.95, -3.19, 'Edinburgh'],
  french: [48.86, 2.35, 'Paris'],
  'jeanne-darc': [47.90, 1.91, 'Orléans'],
  'holy-roman-empire': [50.78, 6.08, 'Aachen'],
  'order-of-the-dragon': [47.50, 19.04, 'Buda'],
  rus: [55.75, 37.62, 'Moscow'],
  vikings: [59.86, 17.64, 'Uppsala'],
  byzantines: [41.01, 28.98, 'Constantinople'],
  'macedonian-dynasty': [40.64, 22.94, 'Thessaloniki'],
  ottomans: [40.19, 29.06, 'Bursa'],
  'abbasid-dynasty': [33.31, 44.36, 'Baghdad'],
  ayyubids: [30.04, 31.24, 'Cairo'],
  'knights-templar': [31.78, 35.23, 'Jerusalem'],
  'golden-horde': [46.90, 47.90, 'Sarai'],
  malians: [11.40, -8.40, 'Niani'],
  'delhi-sultanate': [28.61, 77.21, 'Delhi'],
  'tughlaq-dynasty': [19.94, 75.21, 'Daulatabad'],
  mongols: [47.20, 102.80, 'Karakorum'],
  chinese: [34.27, 108.94, "Chang'an"],
  'jin-dynasty': [39.90, 116.40, 'Zhongdu'],
  'zhu-xis-legacy': [30.27, 120.15, "Lin'an"],
  japanese: [35.01, 135.77, 'Kyoto'],
  'sengoku-daimyo': [35.18, 136.91, 'Owari'],
};
// A civilization added later without a seat yet lands at the middle of its continent.
const CONTINENT: [RegExp, number, number][] = [[/africa/i, 8, 15], [/asia/i, 40, 85], [/europe/i, 50, 12]];
const LABELS: AtlasLabel[] = [
  { text: 'Europe', lat: 52, lon: 24 },
  { text: 'Asia', lat: 47, lon: 80 },
  { text: 'Africa', lat: 4, lon: 21 },
];
export function atlasLayout(list: Civ[]): { civs: AtlasCiv[]; labels: AtlasLabel[] } {
  const out = list.map((c): AtlasCiv => {
    const seat = SEATS[c.id];
    const [, lat, lon] = seat ? [0, seat[0], seat[1]] : CONTINENT.find(([re]) => re.test(c.continent ?? '')) ?? [0, 45, 30];
    return { id: c.id, name: c.name, flag: bigFlag(c), lat: lat as number, lon: lon as number };
  });
  return { civs: out, labels: LABELS };
}

/* ---------- 3D canvases, each with a flat fallback ---------- */

const has3d = typeof window !== 'undefined' && webglAvailable();
const AGE_ART = [1, 2, 3, 4].map((a) => `/img/aoe4/ui/age-${a}.webp`);

export function AtlasHero({ list, onFront }: { list: Civ[]; onFront: (c: AtlasCiv) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const front = useRef(onFront);
  front.current = onFront;
  useEffect(() => {
    if (!has3d || !canvas.current) return;
    const { civs: placed, labels } = atlasLayout(list);
    let h: { dispose: () => void } | undefined, dead = false;
    loadScenes().then((m) => { if (dead || !canvas.current) return; h = m.mountAtlas(canvas.current, placed, labels, AGE_ART, {
      onHover: (c, x, y) => {
        const t = tip.current;
        if (!t) return;
        if (!c) { t.classList.remove('on'); return; }
        const r = canvas.current!.getBoundingClientRect();
        t.textContent = c.name;
        t.style.transform = `translate(${x - r.left}px, ${y - r.top - 18}px)`;
        t.classList.add('on');
      },
      onPick: (c) => navigate(`/aoe4/civs/${c.id}`),
      onFront: (c) => front.current(c),
    }); });
    return () => { dead = true; h?.dispose(); };
  }, [list, navigate]);
  if (!has3d) {
    return (
      <div className="atlas-flat" aria-hidden="true">
        {list.slice(0, 12).map((c, i) => <img key={c.id} src={bigFlag(c)} alt="" style={{ '--i': i } as CSSProperties} />)}
      </div>
    );
  }
  return (
    <>
      <canvas ref={canvas} className="atlas-canvas" role="img" aria-label={`A world globe with the flags of all ${list.length} civilizations, each planted at its historical seat. Drag to turn it, click a flag to open that civilization.`} />
      <div ref={tip} className="atlas-tip" aria-hidden="true" />
    </>
  );
}

export function TapestryCanvas({ civ }: { civ: Civ }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const url = bigFlag(civ);
  useEffect(() => {
    if (!has3d || !canvas.current) return;
    let h: { dispose: () => void } | undefined, dead = false;
    loadScenes().then((m) => { if (!dead && canvas.current) h = m.mountTapestry(canvas.current, url); });
    return () => { dead = true; h?.dispose(); };
  }, [url]);
  if (!has3d) return <img className="tapestry-flat" src={url} alt={`Flag of the ${civ.name}`} />;
  return <canvas ref={canvas} className="tapestry-canvas" role="img" aria-label={`Flag of the ${civ.name}`} />;
}

export function ClashCanvas({ you, opp, favor }: { you: Civ; opp: Civ; favor: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const a = bigFlag(you), b = bigFlag(opp);
  useEffect(() => {
    if (!has3d || !canvas.current) return;
    let h: { dispose: () => void } | undefined, dead = false;
    loadScenes().then((m) => { if (!dead && canvas.current) h = m.mountClash(canvas.current, a, b, favor); });
    return () => { dead = true; h?.dispose(); };
  }, [a, b, favor]);
  if (!has3d) return <div className="clash-flat"><img src={a} alt="" /><img src={b} alt="" /></div>;
  return <canvas ref={canvas} className="clash-canvas" aria-hidden="true" />;
}

/* ---------- page frame ---------- */

/**
 * Wraps every Age of Empires IV page: scopes the page styles (.a4), reveals [data-rv] blocks as they scroll in,
 * lights up cards under the pointer and names the tab. On the overview, the header floats over the globe
 * until the page scrolls (classes on <html>, read by the theme CSS).
 */
export function A4Page({ title, hero, children }: { title?: string; hero?: boolean; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const { pathname, search } = useLocation();
  useReveal(root, pathname + search);
  usePointerFx();
  useEffect(() => {
    document.title = title ? `${title} · Age of Empires IV · SomeGamesGeek` : 'Age of Empires IV · SomeGamesGeek';
  }, [title]);
  useEffect(() => {
    if (!hero) return;
    const html = document.documentElement;
    const on = () => html.classList.toggle('a4-scrolled', window.scrollY > 24);
    html.classList.add('a4-hero');
    on();
    addEventListener('scroll', on, { passive: true });
    return () => { removeEventListener('scroll', on); html.classList.remove('a4-hero', 'a4-scrolled'); };
  }, [hero]);
  return <div className={`a4${hero ? ' a4-on-hero' : ''}`} ref={root}>{children}</div>;
}
