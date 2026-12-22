/* Shared pieces of the Age of Empires II pages: icons, costs, unit cards, emblems, tabs, the rose window and the page frame. */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import Img, { resolveImage } from '../../components/Img';
import { reducedMotion } from '../../components/motion';
import {
  AGE_ROMAN, ageIcon, ageName, CATEGORY_NAMES, categoryOf, resourceIcon, statIcon, type Age, type Civ, type Cost as CostT, type Resource, type StatIcon, type Unit,
} from './data';
import { CENTER, RINGS, seatOf, SIZE, type WindowCiv } from './rose';
import type { RoseHandle } from './scenes';

export { Img };

/** Runs a state change inside a view transition where the browser has them. */
export function vt(fn: () => void) {
  const d = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (d.startViewTransition && !reducedMotion()) d.startViewTransition(() => flushSync(fn));
  else fn();
}

/* ---------- small pieces ---------- */

export const focusOf = (c: Civ) => c.focus.replace(/ civilization$/, '');
/** A unit's page, keeping the civ you came from. */
export const unitTo = (u: Unit, civ?: string) => `/aoe2de/units/${u.id}${civ && u.civs.includes(civ) ? `?civ=${civ}` : ''}`;

const RES: Record<Resource, string> = { food: 'Food', wood: 'Wood', gold: 'Gold', stone: 'Stone' };
export function Cost({ cost }: { cost: CostT }) {
  const list = (Object.keys(RES) as Resource[]).filter((r) => cost[r]);
  if (!list.length) return <span className="cost"><span>Free</span></span>;
  return <span className="cost">{list.map((r) => <span key={r}><img src={resourceIcon(r)} alt={RES[r]} title={RES[r]} width={18} height={18} />{cost[r]}</span>)}</span>;
}
export const AgeGem = ({ age }: { age: Age }) => <img className="agegem" src={ageIcon(age)} alt={`Age ${AGE_ROMAN[age - 1]}`} title={ageName(age)} width={24} height={24} />;
export const Stat = ({ k, v, label }: { k: StatIcon; v: ReactNode; label: string }) => <span className="mstat" title={label}><img src={statIcon(k)} alt={label} width={16} height={16} />{v}</span>;

export function Emblem({ civ, size = 'm' }: { civ?: Civ; size?: 's' | 'm' | 'l' | 'xl' }) {
  return <span className={`emb emb-${size}`}>{civ && <Img src={civ.emblem} alt="" eager />}</span>;
}
export function Portrait({ u, size = 'm' }: { u: { icon: string; name: string }; size?: 's' | 'm' | 'l' }) {
  return <span className={`port port-${size}`}><Img src={u.icon} alt={u.name} eager /></span>;
}
export const kindLabel = (u: Unit) => `${u.kind === 'unique' ? 'Unique ' : u.kind === 'regional' ? 'Regional ' : ''}${CATEGORY_NAMES[categoryOf(u)]}`.replace(/^(\w+ )(\w)/, (_, a: string, b: string) => a + b.toLowerCase());

export function UnitMini({ u, sub, civ, right }: { u: Unit; sub?: ReactNode; civ?: string; right?: ReactNode }) {
  return (
    <Link to={unitTo(u, civ)} className="umini">
      <Portrait u={u} size="s" /><span><b>{u.name}</b>{sub && <small>{sub}</small>}</span>{right}
    </Link>
  );
}

/* ---------- segmented buttons ---------- */

export function Seg<T extends string | number>({ items, value, onChange, label, className = '' }: {
  items: { v: T; label: ReactNode; n?: number }[]; value: T; onChange: (v: T) => void; label: string; className?: string;
}) {
  return (
    <div className={`seg ${className}`} role="group" aria-label={label}>
      {items.map((it) => (
        <button key={String(it.v)} type="button" aria-pressed={it.v === value} onClick={() => onChange(it.v)}>{it.label}{it.n !== undefined && <small>{it.n}</small>}</button>
      ))}
    </div>
  );
}
export function Pick<T extends string>({ label, value, onChange, children }: { label: string; value: T; onChange: (v: T) => void; children: ReactNode }) {
  return <label className="sel"><span className="sr">{label}</span><select value={value} onChange={(e) => onChange(e.target.value as T)}>{children}</select></label>;
}
export function Search({ value, onChange, what, focus }: { value: string; onChange: (v: string) => void; what: string; focus?: boolean }) {
  return <label className="search"><span className="sr">Search {what}</span><input type="search" autoFocus={focus} placeholder={`Search ${what}`} value={value} onChange={(e) => onChange(e.target.value)} /></label>;
}

/* ---------- numbers ---------- */

export function CountUp({ to, dur = 1400 }: { to: number; dur?: number }) {
  const [v, setV] = useState(reducedMotion() ? to : 0);
  useEffect(() => {
    if (reducedMotion()) { setV(to); return; }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, Math.max(0, t - t0) / dur);
      setV(Math.round(to * (1 - (1 - p) ** 4)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, dur]);
  return <>{v}</>;
}
/** A bar from 0 to 1. */
export const Bar = ({ v, label, cls = '' }: { v: number; label: string; cls?: string }) => (
  <span className={`sbar ${cls}`}><small>{label}</small><i style={{ '--w': `${Math.round(6 + v * 94)}%` } as CSSProperties} /></span>
);

/* ---------- a dialog over the page ---------- */

export function Sheet({ title, onClose, children, className = '' }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} className={`a2dlg ${className}`} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="a2dlg-in">
        <header><h2>{title}</h2><button type="button" className="a2x" onClick={onClose} aria-label="Close">×</button></header>
        {children}
      </div>
    </dialog>
  );
}

/* ---------- the rose window ---------- */

function webgl() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}
const has3d = typeof window !== 'undefined' && webgl();

export function RoseWindow({ civs, featured, onHover }: { civs: WindowCiv[]; featured: WindowCiv; onHover: (c: WindowCiv | null) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), tip = useRef<HTMLDivElement>(null), handle = useRef<RoseHandle | null>(null);
  const [ready, setReady] = useState(false);
  const navigate = useNavigate();
  const cb = useRef(onHover);
  cb.current = onHover;
  const now = useRef(featured);
  now.current = featured;
  useEffect(() => {
    if (!has3d || !canvas.current) return;
    let dead = false;
    let last: string | null = null;
    import('./scenes').then((m) => {
      if (dead || !canvas.current) return;
      handle.current = m.mountRose(canvas.current, civs, {
        onHover: (c, x, y) => {
          const t = tip.current;
          if (c && t && canvas.current) {
            const r = canvas.current.getBoundingClientRect();
            t.textContent = c.name;
            t.style.transform = `translate(${x - r.left}px, ${y - r.top - 16}px)`;
          }
          t?.classList.toggle('on', !!c);
          if ((c?.id ?? null) !== last) { last = c?.id ?? null; cb.current(c); }
        },
        onPick: (c) => navigate(`/aoe2de/civs/${c.id}`),
        onReady: () => setReady(true),
      });
      handle.current.feature(now.current.id);
    }).catch(() => { /* the flat window stays */ });
    return () => { dead = true; handle.current?.dispose(); handle.current = null; };
  }, [civs, navigate]);
  useEffect(() => { handle.current?.feature(featured.id); }, [featured]);
  return (
    <>
      {!ready && <FlatRose civs={civs} featured={featured} />}
      {has3d && <canvas ref={canvas} className="rose-canvas" role="img" aria-label="The shields of all 56 civilizations in a stained-glass rose window. Drag to turn it, click a shield to open that civilization." />}
      <div ref={tip} className="rose-tip" aria-hidden="true" />
    </>
  );
}
/** The same window drawn flat: without WebGL, and for the moment before it is ready. */
function FlatRose({ civs, featured }: { civs: WindowCiv[]; featured: WindowCiv }) {
  const pct = (v: number) => `${(v * 50).toFixed(2)}%`;
  return (
    <div className="rose-flat"><div>
      {RINGS.map((r, i) => <i key={i} className={`rf-ring rf-${i}`} style={{ width: `${r.out * 100}%`, '--n': r.n } as CSSProperties} />)}
      {civs.map((c, i) => {
        const s = seatOf(i);
        return (
          <Link key={c.id} to={`/aoe2de/civs/${c.id}`} title={c.name} style={{ left: `calc(50% + ${pct(Math.sin(s.angle) * s.at)})`, top: `calc(50% - ${pct(Math.cos(s.angle) * s.at)})`, width: `${s.seat * SIZE * 50}%` }}>
            <img src={c.emblem} alt={c.name} />
          </Link>
        );
      })}
      <span className="rf-mid" style={{ width: `${CENTER * 100}%` }}><img src={featured.emblem} alt="" /></span>
    </div></div>
  );
}
export const windowCiv = (c: Civ): WindowCiv => ({ id: c.id, name: c.name, emblem: resolveImage(c.emblem) ?? c.emblem });

/* ---------- page frame ---------- */

/** Wraps every page: scopes the page styles (.a2) and names the tab. */
export function A2Page({ title, children }: { title?: string; children: ReactNode }) {
  useEffect(() => { document.title = `${title ? `${title} · ` : ''}Age of Empires II · SomeGamesGeek`; }, [title]);
  return <div className="a2">{children}</div>;
}
