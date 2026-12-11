/* Shared pieces of the Age of Empires III pages: headings, resource icons, unit cards, flags, motion helpers and the 3D canvases. */
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Img from '../../components/Img';
import { reducedMotion } from '../../components/motion';
import { civById, isLandMilitary, units, unitAge } from './data';
import { roleOf, ROLE_NAMES } from './engine/counters';
import type { Civ, Unit } from './types';
// three.js only loads when a 3D canvas is on screen, so the list pages stay light.
import type { RingCiv } from './scenes';
const loadScenes = () => import('./scenes');

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

export { Img };
export const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const fmt = (n: number) => n.toLocaleString('en-US');

/** Runs a state change inside a view transition where the browser has them, so lists glide into their new order. */
export function vt(fn: () => void) {
  const d = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (d.startViewTransition && !reducedMotion()) d.startViewTransition(() => flushSync(fn));
  else fn();
}

/* ---------- headings ---------- */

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

/** Titles arrive letter by letter. */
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

/* ---------- resources ---------- */

/** The game's own HUD resource icons, extracted from the local install (npm run icons:aoe3). */
const RES_ICON: Record<string, string> = {
  food: 'food', wood: 'wood', coin: 'gold', influence: 'influence', export: 'export', shipment: 'shipment',
  pop: 'pop', xp: 'xp', time: 'time', villagers: 'villagers',
};
const RES_LABEL: Record<string, string> = { coin: 'Coin', pop: 'Population', xp: 'Experience', time: 'Time' };
export function Res({ k, label }: { k: string; label?: boolean }) {
  const name = RES_LABEL[k] ?? cap(k);
  return <img className={`res res-${k}`} src={`/img/aoe3de/ui/resource-${RES_ICON[k] ?? k}.webp`} alt={label ? name : ''} title={name} width={22} height={22} loading="lazy" decoding="async" />;
}
export function Cost({ cost, big }: { cost: Unit['cost']; big?: boolean }) {
  const entries = Object.entries(cost).filter(([k, v]) => v && RES_ICON[k]);
  if (!entries.length) return <span className="muted">Free</span>;
  return (
    <span className={`cost ${big ? 'cost-big' : ''}`}>
      {entries.map(([k, v]) => <span key={k}><Res k={k} label />{v}</span>)}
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
    // Seen elements are kept per run: React runs effects twice in development, and a mark left on the
    // element by the first run would stop the second from ever watching it (so it would stay hidden).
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
        el.style.setProperty('--rx', `${(0.5 - y) * 10}deg`);
        el.style.setProperty('--ry', `${(x - 0.5) * 12}deg`);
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
      // Keep the chosen item in view when the row scrolls sideways.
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

export function Pips({ value, max = 5 }: { value: number; max?: number }) {
  return (
    <span className="pips" aria-label={`${value} of ${max}`}>
      {Array.from({ length: max }, (_, i) => <i key={i} className={i < value ? 'on' : ''} style={{ '--i': i } as CSSProperties} />)}
    </span>
  );
}

/** Five ratings as a pentagon that draws itself in. */
export function Radar({ values, labels }: { values: number[]; labels: string[] }) {
  const R = 92, C = 120, n = values.length;
  const pt = (i: number, r: number) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return [C + Math.cos(a) * r, C + Math.sin(a) * r];
  };
  const ring = (f: number) => Array.from({ length: n }, (_, i) => pt(i, R * f).join(',')).join(' ');
  const shape = values.map((v, i) => pt(i, (R * v) / 5).join(',')).join(' ');
  return (
    <svg className="radar" viewBox="-46 -6 332 252" role="img" aria-label={labels.map((l, i) => `${l} ${values[i]} of 5`).join(', ')}>
      {[0.2, 0.4, 0.6, 0.8, 1].map((f) => <polygon key={f} points={ring(f)} className="radar-ring" />)}
      {values.map((_, i) => <line key={i} x1={C} y1={C} x2={pt(i, R)[0]} y2={pt(i, R)[1]} className="radar-axis" />)}
      <polygon points={shape} className="radar-shape" />
      {values.map((v, i) => <circle key={i} cx={pt(i, (R * v) / 5)[0]} cy={pt(i, (R * v) / 5)[1]} r="3.5" className="radar-dot" />)}
      {labels.map((l, i) => {
        const [x, y] = pt(i, R + 16);
        return <text key={l} x={x} y={y} className="radar-label" textAnchor={x < C - 5 ? 'end' : x > C + 5 ? 'start' : 'middle'} dominantBaseline="middle">{l}</text>;
      })}
    </svg>
  );
}

/* ---------- units ---------- */

const military = units.filter((u) => isLandMilitary(u) && u.hp);
export const MAX = {
  hp: Math.max(...military.map((u) => u.hp ?? 0)),
  dmg: Math.max(...military.map((u) => Math.max(u.attacks.ranged?.damage ?? 0, u.attacks.hand?.damage ?? 0))),
  range: Math.max(...military.map((u) => u.attacks.ranged?.range ?? 0)),
  speed: Math.max(...military.map((u) => u.speed ?? 0)),
  los: Math.max(...military.map((u) => u.los ?? 0)),
};
export const roleName = (u: Unit) => (isLandMilitary(u) ? ROLE_NAMES[roleOf(u)] : u.types[0] ?? 'Unit');
export const mainDamage = (u: Unit) => Math.max(u.attacks.ranged?.damage ?? 0, u.attacks.hand?.damage ?? 0, u.attacks.siege?.damage ?? 0);

export function Portrait({ u, size = 'm' }: { u: Unit; size?: 's' | 'm' | 'l' }) {
  return <span className={`port port-${size}`}><Img src={u.icon} alt="" eager={size === 'l'} /></span>;
}

export function UnitMini({ u, sub }: { u: Unit; sub?: string }) {
  return (
    <Link to={`/aoe3de/units/${u.id}`} className="umini spot">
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
  const age = unitAge(u, civ);
  const n = age ? ['Exploration', 'Commerce', 'Fortress', 'Industrial', 'Imperial'].findIndex((a) => age.startsWith(a)) : -1;
  return (
    <Link to={`/aoe3de/units/${u.id}`} className="ucard spot tilt" data-rv style={{ '--i': i % 12, viewTransitionName: `u-${u.id}` } as CSSProperties}>
      <span className="ucard-top">
        <Portrait u={u} />
        {n >= 0 && <span className="agegem" title={age}>{ROMAN[n]}</span>}
      </span>
      <b className="ucard-name">{u.name}</b>
      <small className="ucard-role">{roleName(u)}</small>
      <Cost cost={u.cost} />
      {u.hp ? (
        <span className="ucard-meters">
          <Meter label="HP" value={u.hp} max={MAX.hp} />
          <Meter label="ATK" value={mainDamage(u)} max={MAX.dmg} />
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
          {[...civById.values()].filter((c) => c.id !== exclude).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </span>
    </label>
  );
}

/* ---------- 3D canvases, each with a flat fallback ---------- */

const has3d = typeof window !== 'undefined' && webglAvailable();

export function FlagRingHero({ civs, onFront }: { civs: RingCiv[]; onFront: (c: RingCiv) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const front = useRef(onFront);
  front.current = onFront;
  useEffect(() => {
    if (!has3d || !canvas.current) return;
    let h: { dispose: () => void } | undefined, dead = false;
    loadScenes().then((m) => { if (dead || !canvas.current) return; h = m.mountFlagRing(canvas.current, civs, {
      onHover: (c, x, y) => {
        const t = tip.current;
        if (!t) return;
        if (!c) { t.classList.remove('on'); return; }
        const r = canvas.current!.getBoundingClientRect();
        t.textContent = c.name;
        t.style.transform = `translate(${x - r.left}px, ${y - r.top - 18}px)`;
        t.classList.add('on');
      },
      onPick: (c) => navigate(`/aoe3de/civs/${c.id}`),
      onFront: (c) => front.current(c),
    }); });
    return () => { dead = true; h?.dispose(); };
  }, [civs, navigate]);
  if (!has3d) {
    return (
      <div className="ring-flat" aria-hidden="true">
        {civs.slice(0, 12).map((c, i) => <img key={c.id} src={c.flag} alt="" style={{ '--i': i } as CSSProperties} />)}
      </div>
    );
  }
  return (
    <>
      <canvas ref={canvas} className="ring-canvas" aria-label="The 24 civilizations' flags on a ring. Drag to turn it, click a flag to open that civilization." role="img" />
      <div ref={tip} className="ring-tip" aria-hidden="true" />
    </>
  );
}

export function BannerCanvas({ flag, name }: { flag: string; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!has3d || !canvas.current) return;
    let h: { dispose: () => void } | undefined, dead = false;
    loadScenes().then((m) => { if (!dead && canvas.current) h = m.mountBanner(canvas.current, flag); });
    return () => { dead = true; h?.dispose(); };
  }, [flag]);
  if (!has3d) return <img className="banner-flat" src={flag} alt={name} />;
  return <canvas ref={canvas} className="banner-canvas" role="img" aria-label={`Flag of the ${name}`} />;
}

export function ClashCanvas({ left, right, favor }: { left: string; right: string; favor: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!has3d || !canvas.current) return;
    let h: { dispose: () => void } | undefined, dead = false;
    loadScenes().then((m) => { if (!dead && canvas.current) h = m.mountClash(canvas.current, left, right, favor); });
    return () => { dead = true; h?.dispose(); };
  }, [left, right, favor]);
  if (!has3d) return <div className="clash-flat"><img src={left} alt="" /><img src={right} alt="" /></div>;
  return <canvas ref={canvas} className="clash-canvas" aria-hidden="true" />;
}

/* ---------- page frame ---------- */

/**
 * Wraps every Age of Empires III page: scopes the page styles (.a3), reveals [data-rv] blocks as they scroll in,
 * lights up cards under the pointer and names the tab. On the overview, the header floats over the flag ring
 * until the page scrolls (classes on <html>, read by the theme CSS).
 */
export function A3Page({ title, hero, children }: { title?: string; hero?: boolean; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const { pathname, search } = useLocation();
  useReveal(root, pathname + search);
  usePointerFx();
  useEffect(() => {
    document.title = title ? `${title} · Age of Empires III · SomeGamesGeek` : 'Age of Empires III · SomeGamesGeek';
  }, [title]);
  useEffect(() => {
    if (!hero) return;
    const html = document.documentElement;
    const on = () => html.classList.toggle('a3-scrolled', window.scrollY > 24);
    html.classList.add('a3-hero');
    on();
    addEventListener('scroll', on, { passive: true });
    return () => { removeEventListener('scroll', on); html.classList.remove('a3-hero', 'a3-scrolled'); };
  }, [hero]);
  return <div className={`a3${hero ? ' a3-on-hero' : ''}`} ref={root}>{children}</div>;
}
