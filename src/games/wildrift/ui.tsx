/* Shared pieces of the Wild Rift pages: icons, badges, controls, the Rift minimap, the 3D canvases and the page wrapper. */
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Link } from 'react-router-dom';
import BaseImg from '../../components/Img';
import { PagedFlow, PagedGrid } from '../../components/paged';
import { champions, POSITIONS, shopTabs } from './data';
import type { Champion, Item, Position, Rune, Spell } from './types';
import { reducedMotion } from '../../components/motion';
import type { CoreHandle } from './scenes';
// three.js is only fetched by pages that draw a scene.
const loadScenes = () => import('./scenes');

/** Only what is on this screen is drawn, so images load at once instead of when scrolled to. */
export const Img = (p: ComponentProps<typeof BaseImg>) => <BaseImg eager {...p} />;
export const fmt = (n: number) => n.toLocaleString('en-US');
export const pct = (v: number | null | undefined, d = 1) => (v == null ? '—' : `${v.toFixed(d)}%`);
export const laneLabel = (p: Position) => POSITIONS.find((x) => x.id === p)?.label ?? p;
export const laneShort = (p: Position) => POSITIONS.find((x) => x.id === p)?.short ?? p;

/** Runs a state change inside a view transition where the browser has them, so lists glide into their new order. */
export function vt(fn: () => void) {
  const d = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (d.startViewTransition && !reducedMotion()) d.startViewTransition(() => flushSync(fn));
  else fn();
}

/* ---------- lanes ---------- */

/** Each lane's accent: the hero's crystal, the minimap and the lane chips take it. */
export const LANE_COLOR: Record<Position, string> = {
  'Baron lane': '#a98bff', Jungle: '#5ee69a', Mid: '#0ac8b9', 'Dragon lane': '#ff9b4a', Support: '#f0d36e',
};

/** A small map square with the lane drawn bright: the usual way MOBAs mark positions. */
export function LaneGlyph({ lane, size = 18 }: { lane: Position; size?: number }) {
  const on = { stroke: 'currentColor', strokeWidth: 2.6, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const off = { stroke: 'currentColor', strokeWidth: 1.2, fill: 'none', opacity: 0.32 };
  return (
    <svg className="lane-glyph" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="2" {...off} />
      {lane === 'Baron lane' && <path d="M4 20V4h16" {...on} />}
      {lane === 'Mid' && <path d="M5 19 19 5" {...on} />}
      {lane === 'Dragon lane' && <path d="M4 20h16V4" {...on} />}
      {lane === 'Jungle' && <><path d="M8 7l4 3-4 3z" fill="currentColor" stroke="none" /><path d="M16 11l-4 3 4 3z" fill="currentColor" stroke="none" /></>}
      {lane === 'Support' && <path d="M12 6l5 2v4c0 3-2.2 5.2-5 6-2.8-.8-5-3-5-6V8z" fill="currentColor" stroke="none" />}
    </svg>
  );
}

/**
 * The lane picker on the overview: a small Rift drawn in SVG. Three lanes run between the bases, the river crosses
 * the middle and the jungle fills the space between. The chosen lane glows and its minions march.
 */
export function Minimap({ value, onChange }: { value: Position; onChange: (p: Position) => void }) {
  const lanes: { id: Position; d: string; label: [number, number] }[] = [
    { id: 'Baron lane', d: 'M40 262V52q0-12 12-12h210', label: [62, 64] },
    { id: 'Mid', d: 'M52 248 248 52', label: [150, 136] },
    { id: 'Dragon lane', d: 'M52 260h196q12 0 12-12V38', label: [238, 238] },
  ];
  const active = (p: Position) => value === p || (value === 'Support' && p === 'Dragon lane');
  const pick = (p: Position) => () => onChange(p);
  const key = (p: Position) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onChange(p); } };
  return (
    <svg className="minimap" viewBox="0 0 300 300" role="group" aria-label="Choose a lane on the map" style={{ '--lane': LANE_COLOR[value] } as CSSProperties}>
      <defs>
        <linearGradient id="mm-river" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0ac8b9" stopOpacity=".05" /><stop offset=".5" stopColor="#0ac8b9" stopOpacity=".28" /><stop offset="1" stopColor="#0ac8b9" stopOpacity=".05" />
        </linearGradient>
        <radialGradient id="mm-blue"><stop offset="0" stopColor="#3aa0ff" /><stop offset="1" stopColor="#3aa0ff" stopOpacity="0" /></radialGradient>
        <radialGradient id="mm-red"><stop offset="0" stopColor="#ff4e5b" /><stop offset="1" stopColor="#ff4e5b" stopOpacity="0" /></radialGradient>
      </defs>
      <rect x="8" y="8" width="284" height="284" rx="14" className="mm-ground" />
      <path d="M30 120 120 30M180 270 270 180" className="mm-edge" />
      <path d="M96 96 204 204" className="mm-river" stroke="url(#mm-river)" />
      {/* the jungle, between the lanes on both sides of the river */}
      <g className={`mm-jungle ${value === 'Jungle' ? 'on' : ''}`} onClick={pick('Jungle')} onKeyDown={key('Jungle')} tabIndex={0} role="button" aria-pressed={value === 'Jungle'} aria-label="Jungle">
        <path d="M56 84v134l66-67z" /><path d="M84 56h134l-67 66z" />
        <path d="M244 82v134l-66-67z" /><path d="M82 244h134l-67-66z" />
      </g>
      <circle cx="44" cy="256" r="26" fill="url(#mm-blue)" opacity=".7" />
      <circle cx="256" cy="44" r="26" fill="url(#mm-red)" opacity=".7" />
      {lanes.map((l) => (
        <g key={l.id} className={`mm-lane ${active(l.id) ? 'on' : ''}`} onClick={pick(l.id)} onKeyDown={key(l.id)} tabIndex={0} role="button" aria-pressed={value === l.id} aria-label={laneLabel(l.id)}>
          <path d={l.d} className="mm-hit" />
          <path d={l.d} className="mm-road" />
          <path d={l.d} className="mm-flow" />
        </g>
      ))}
      <path d="M44 244l8-14 8 14z" className="mm-nexus blue" transform="translate(-8 4)" />
      <path d="M252 46l8-14 8 14z" className="mm-nexus red" transform="translate(-8 0)" />
      <g className={`mm-support ${value === 'Support' ? 'on' : ''}`} onClick={pick('Support')} onKeyDown={key('Support')} tabIndex={0} role="button" aria-pressed={value === 'Support'} aria-label="Support">
        <circle cx="206" cy="232" r="17" className="mm-pin" />
        <path d="M206 222l8 3v6c0 5-3.5 8.3-8 9.6-4.5-1.3-8-4.6-8-9.6v-6z" />
      </g>
      <text x="58" y="24" className={`mm-label ${value === 'Baron lane' ? 'on' : ''}`}>BARON</text>
      <text x="150" y="160" className={`mm-label ${value === 'Mid' ? 'on' : ''}`} transform="rotate(-45 150 160)" textAnchor="middle">MID</text>
      <text x="282" y="290" className={`mm-label ${value === 'Dragon lane' ? 'on' : ''}`} textAnchor="end">DRAGON</text>
      <text x="112" y="104" className={`mm-label ${value === 'Jungle' ? 'on' : ''}`} textAnchor="middle">JUNGLE</text>
      <text x="206" y="210" className={`mm-label ${value === 'Support' ? 'on' : ''}`} textAnchor="middle">SUPPORT</text>
    </svg>
  );
}

/* ---------- headings ---------- */

/** The top line of a page: its name, a short note beside it, and the page's tools under both.
    `plain` titles only repeat the tab bar's word, so phones leave them out and use the room. */
export function Head({ title, note, plain, children }: { title: string; note?: ReactNode; plain?: boolean; children?: ReactNode }) {
  return (
    <>
      <header className={`shead ${plain ? 'plain' : ''}`}><h1 className="shead-t"><SplitTitle text={title} /></h1>{note && <p>{note}</p>}</header>
      {children && <div className="stools">{children}</div>}
    </>
  );
}

/** Titles slide in letter by letter. */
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

/* ---------- numbers ---------- */

export function CountUp({ to, dur = 1300, decimals = 0 }: { to: number; dur?: number; decimals?: number }) {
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
        setV(to * (1 - Math.pow(1 - p, 4)));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    if (el.current) io.observe(el.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to, dur]);
  return <span ref={el} className="wr-num">{decimals ? v.toFixed(decimals) : fmt(Math.round(v))}</span>;
}

/* ---------- motion helpers ---------- */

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
        el.style.setProperty('--rx', `${(0.5 - y) * 8}deg`);
        el.style.setProperty('--ry', `${(x - 0.5) * 10}deg`);
      }
    };
    document.addEventListener('pointermove', move, { passive: true });
    return () => document.removeEventListener('pointermove', move);
  }, []);
}

/* ---------- segmented control with a sliding marker ---------- */

export function Seg<T extends string | number>({ items, value, onChange, label, className = '' }: {
  items: { v: T; label: ReactNode; n?: number }[]; value: T; onChange: (v: T) => void; label: string; className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [mark, setMark] = useState<CSSProperties>({ opacity: 0 });
  useLayoutEffect(() => {
    const place = () => {
      const b = box.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!b || !box.current) { setMark({ opacity: 0 }); return; }
      setMark({ width: b.offsetWidth, transform: `translateX(${b.offsetLeft}px)`, height: b.offsetHeight, top: b.offsetTop, opacity: 1 });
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

/** The lanes as a Seg, each with its map glyph (on phones the name sits under it, so all of them fit). */
export function LaneSeg({ value, onChange, all, lanes = POSITIONS.map((p) => p.id), className }: {
  value: Position | ''; onChange: (p: Position | '') => void; all?: string; lanes?: Position[]; className?: string;
}) {
  const items: { v: Position | ''; label: ReactNode }[] = [
    ...(all ? [{ v: '' as const, label: all }] : []),
    ...lanes.map((p) => ({ v: p, label: <><LaneGlyph lane={p} size={16} /><span>{laneShort(p)}</span></> })),
  ];
  return <Seg items={items} value={value} onChange={onChange} label="Lane" className={`lane-seg ${className ?? ''}`} />;
}

/**
 * The five positions as the game's position select shows them: a row of framed buttons, each with its lane mark
 * and full name, the chosen one lit in its lane colour. Arrow keys move between them.
 */
export function PositionPicker({ value, onChange, label = 'Position' }: { value: Position; onChange: (p: Position) => void; label?: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (e: KeyboardEvent, k: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (k + d + POSITIONS.length) % POSITIONS.length;
    refs.current[n]?.focus();
    onChange(POSITIONS[n].id);
  };
  return (
    <div className="pospick" role="radiogroup" aria-label={label}>
      {POSITIONS.map((p, k) => (
        <button key={p.id} ref={(el) => { refs.current[k] = el; }} type="button" role="radio" aria-checked={value === p.id} tabIndex={value === p.id ? 0 : -1}
          className={value === p.id ? 'on' : ''} style={{ '--lc': LANE_COLOR[p.id] } as CSSProperties}
          onClick={() => onChange(p.id)} onKeyDown={(e) => move(e, k)}>
          <span className="pos-badge"><LaneGlyph lane={p.id} size={26} /></span>
          <span className="pos-name">{p.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------- badges ---------- */

/** The tier letter (S+ … D) in a small hexagon, coloured by rank. */
export function Tier({ tier, size = 'md' }: { tier: string | null | undefined; size?: 'sm' | 'md' }) {
  if (!tier) return null;
  return <span className={`tier tier-${size} t-${tier.replace('+', 'p').toLowerCase()}`} title={`Tier ${tier}`}><b>{tier}</b></span>;
}

/** Win rate with a colour cue around 50%. */
export function Win({ v, d = 1 }: { v: number | null | undefined; d?: number }) {
  if (v == null) return <span className="muted">—</span>;
  return <span className={`win ${v >= 51 ? 'hi' : v <= 49 ? 'lo' : ''}`}>{v.toFixed(d)}%</span>;
}

/** The game rates champions 1 to 3 on damage, toughness, utility and difficulty. */
export function Rating({ label, value, max = 3 }: { label: string; value: number; max?: number }) {
  return (
    <div className="rating">
      <span>{label}</span>
      <span className="rating-bar" aria-label={`${value} of ${max}`}>
        {Array.from({ length: max }, (_, k) => <i key={k} className={k < value ? 'on' : ''} style={{ '--k': k } as CSSProperties} />)}
      </span>
    </div>
  );
}

/* ---------- icons ---------- */

export function ChampIcon({ c, size = 48, className = '' }: { c: Champion; size?: number; className?: string }) {
  return <span className={`cicon ${className}`} style={{ width: size, height: size }}><Img src={c.icon} alt={c.name} size={size} /></span>;
}

/* ---------- tooltips ---------- */

/**
 * A hextech-framed tooltip. Opens on hover or keyboard focus; on touch screens the first tap opens it and a second
 * tap follows the link (if the icon is one). It sits in a layer over the page, flipped below when there's no room above.
 */
export function Tip({ content, children, className = '' }: { content: ReactNode; children: ReactNode; className?: string }) {
  const id = useId();
  const anchor = useRef<HTMLSpanElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const touch = useRef(false);
  // Above the icon when it fits there, else below; in both cases held inside the screen.
  const place = useCallback(() => {
    const a = anchor.current?.getBoundingClientRect(), b = box.current;
    if (!a || !b) return;
    const w = b.offsetWidth, h = b.offsetHeight, vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const below = a.top - h - 10 < 8 && vh - a.bottom > a.top;
    b.style.left = `${Math.max(8, Math.min(vw - w - 8, a.left + a.width / 2 - w / 2))}px`;
    b.style.top = `${Math.max(8, Math.min(vh - h - 8, below ? a.bottom + 10 : a.top - h - 10))}px`;
    b.dataset.side = below ? 'below' : 'above';
  }, []);
  useLayoutEffect(() => { if (open) place(); }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (!anchor.current?.contains(e.target as Node)) setOpen(false); };
    const hide = () => setOpen(false);
    document.addEventListener('pointerdown', close);
    window.addEventListener('wheel', hide, { passive: true });
    window.addEventListener('resize', hide);
    // Tabbing to an icon on another page turns to it first; place the tooltip again once it has arrived.
    const t = setTimeout(place, 420);
    return () => { clearTimeout(t); document.removeEventListener('pointerdown', close); window.removeEventListener('wheel', hide); window.removeEventListener('resize', hide); };
  }, [open, place]);
  return (
    <span ref={anchor} className={`tip-anchor ${className}`} aria-describedby={open ? id : undefined}
      onPointerDown={(e) => { touch.current = e.pointerType !== 'mouse'; }}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOpen(true); }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') setOpen(false); }}
      onFocus={() => { if (!touch.current) setOpen(true); }} onBlur={() => setOpen(false)}
      onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
      onClickCapture={(e) => { if (touch.current && !open) { e.preventDefault(); e.stopPropagation(); setOpen(true); } touch.current = false; }}>
      {children}
      {open && createPortal(<div ref={box} id={id} role="tooltip" className="wr-tip">{content}</div>, document.body)}
    </span>
  );
}

const statLine = (s: Item['stats'][number]) => `+${s.value}${s.percent ? '%' : ''} ${s.label}`;

export function ItemTip({ i }: { i: Item }) {
  const tabs = shopTabs(i);
  return (
    <>
      <div className="wr-tip-hd">
        <Img src={i.icon} alt="" size={40} />
        <div><b>{i.name}</b><small>{i.cost ? <span className="gold">{fmt(i.cost)} gold</span> : null}{tabs.length > 0 && <> · Shop: {tabs.join(' / ')}</>}</small></div>
      </div>
      {i.stats.length > 0 && <ul className="wr-tip-stats">{i.stats.map((s) => <li key={s.key + s.label}>{statLine(s)}</li>)}</ul>}
      {i.effects.map((e, k) => <p key={k}><b className="kind">{e.kind}{e.name ? ` – ${e.name}` : ''}:</b> {e.text}</p>)}
    </>
  );
}

export function ItemIcon({ i, size = 40, label = false }: { i: Item; size?: number; label?: boolean }) {
  return (
    <Tip content={<ItemTip i={i} />}>
      <Link to={`/wildrift/items?item=${i.id}`} className={`iicon ${label ? 'with-label' : ''}`} aria-label={i.name}>
        <span className="iicon-f" style={{ width: size, height: size }}><Img src={i.icon} alt={i.name} size={size} /></span>
        {label && <span className="iicon-l">{i.name}</span>}
      </Link>
    </Tip>
  );
}

/** The shop tab an item sits under, as a small tag. */
export function ShopTag({ i }: { i: Item }) {
  const tabs = shopTabs(i);
  if (!tabs.length) return null;
  return <span className={`shop-tag st-${tabs[0].toLowerCase()}`}>{tabs.join(' / ')}</span>;
}

/** A rune with the reason it was picked. */
export function RuneReason({ r, why, size = 34, changed = false }: { r: Rune; why?: string; size?: number; changed?: boolean }) {
  return (
    <div className={`wr-why ${changed ? 'changed' : ''}`}>
      <RuneIcon r={r} size={size} />
      <div><b>{r.name}</b>{why && <small>{why}</small>}</div>
    </div>
  );
}

export function RuneIcon({ r, size = 36 }: { r: Rune; size?: number }) {
  return (
    <Tip content={<>
      <div className="wr-tip-hd"><Img src={r.icon} alt="" size={40} /><div><b>{r.name}</b><small>{r.path === 'Keystone' ? 'Keystone' : `${r.path} rune`}</small></div></div>
      <p>{r.description}</p>
    </>}>
      <span className={`ricon ${r.path === 'Keystone' ? 'key' : ''}`} tabIndex={0} role="img" aria-label={r.name} style={{ width: size, height: size }}>
        <Img src={r.icon} alt={r.name} size={size} />
      </span>
    </Tip>
  );
}

export function SpellIcon({ s, size = 36 }: { s: Spell; size?: number }) {
  return (
    <Tip content={<>
      <div className="wr-tip-hd"><Img src={s.icon} alt="" size={40} /><div><b>{s.name}</b><small>Summoner spell{s.cooldown ? ` · ${s.cooldown}s cooldown` : ''}</small></div></div>
      <p>{s.effect}</p>
    </>}>
      <span className="sicon" tabIndex={0} role="img" aria-label={s.name} style={{ width: size, height: size }}>
        <Img src={s.icon} alt={s.name} size={size} />
      </span>
    </Tip>
  );
}

/** A champion as a small link chip with a caption. */
export function ChampChip({ c, sub, to }: { c: Champion; sub?: ReactNode; to?: string }) {
  return (
    <Link to={to ?? `/wildrift/champions/${c.id}`} className="chip spot">
      <ChampIcon c={c} size={36} />
      <span><b>{c.name}</b>{sub && <small>{sub}</small>}</span>
    </Link>
  );
}

/** A tug-of-war bar: blue share on the left, red on the right. */
export function FavorBar({ score, label }: { score: number; label?: string }) {
  const p = Math.round(50 + score * 50);
  return (
    <span className="wr-favor" title={label ?? `${p}% / ${100 - p}%`} style={{ '--p': `${p}%` } as CSSProperties}>
      <i className="favor-b" /><i className="favor-r" /><i className="favor-mid" />
    </span>
  );
}

export function Verdict({ tone, children }: { tone: 'up' | 'down' | 'even'; children: ReactNode }) {
  return <span className={`wr-verdict v-${tone}`}>{children}</span>;
}

/* ---------- champion picker, in a sheet ---------- */

/** Search, lane filter and pages of portraits. */
export function ChampGrid({ value, onPick, exclude = [], initialLane, side = 'blue' }: {
  value?: string; onPick: (id: string) => void; exclude?: string[]; initialLane?: Position; side?: 'blue' | 'red';
}) {
  const [q, setQ] = useState('');
  const [lane, setLane] = useState<Position | ''>(initialLane ?? '');
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return champions.filter((c) => (!s || c.name.toLowerCase().includes(s)) && (!lane || c.positions.includes(lane)));
  }, [q, lane]);
  return (
    <div className={`cgrid side-${side}`}>
      <div className="cgrid-tools">
        <input className="search" type="search" placeholder="Search champions" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search champions" autoFocus={matchMedia('(hover: hover)').matches} />
        <LaneSeg value={lane} onChange={setLane} all="All" />
      </div>
      <PagedGrid label="Champions" id={`pick:${lane}:${q}`} items={list} min={[62, 84]} row={[76, 88]} gap={6} empty={<p className="empty">No champion matches.</p>}
        render={(c) => (
          <button key={c.id} type="button" className={`cpick ${value === c.id ? 'on' : ''}`} disabled={value !== c.id && exclude.includes(c.id)} onClick={() => onPick(c.id)} title={c.name}>
            <ChampIcon c={c} size={56} />
            <span>{c.name}</span>
          </button>
        )} />
    </div>
  );
}

/** Phones: a row of icons, one lit, with its full text under it (as a tab list; the text turns pages when it is long). */
export function IconTabs<T>({ items, label, id, icon, name, badge, children }: {
  items: T[]; label: string; id: string; icon: (x: T) => string | null; name: (x: T) => string; badge?: (x: T) => string; children: (x: T) => ReactNode;
}) {
  const [k, setK] = useState(0);
  const at = Math.min(k, items.length - 1);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (at + d + items.length) % items.length;
    refs.current[n]?.focus();
    setK(n);
  };
  return (
    <div className="itabs">
      <div className="itabs-row" role="tablist" aria-label={label} onKeyDown={move}>
        {items.map((x, i) => (
          <button key={name(x)} ref={(el) => { refs.current[i] = el; }} type="button" role="tab" aria-selected={i === at} aria-label={name(x)} tabIndex={i === at ? 0 : -1} onClick={() => setK(i)}>
            <Img src={icon(x)} alt="" />{badge && <b>{badge(x)}</b>}
          </button>
        ))}
      </div>
      <div className="itabs-body" role="tabpanel" aria-label={name(items[at])}>
        <PagedFlow key={at} label={name(items[at])} id={`${id}:${at}`} col={280} maxCols={1}>{children(items[at])}</PagedFlow>
      </div>
    </div>
  );
}

/** Whether a media query holds, kept up to date. */
export function useMedia(query: string) {
  const [on, setOn] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const set = () => setOn(m.matches);
    set();
    m.addEventListener('change', set);
    return () => m.removeEventListener('change', set);
  }, [query]);
  return on;
}
/** A PagedFlow whose columns get narrower on a phone held sideways, so two fit there. */
export function Flow(p: ComponentProps<typeof PagedFlow>) {
  const short = useMedia('(max-height: 520px)');
  return <PagedFlow {...p} col={short ? 250 : p.col} />;
}
export const PHONE = '(max-width: 860px), (max-height: 520px)';

/** A dialog that rises from the bottom on phones and sits in the middle on wider screens. */
export function Sheet({ title, onClose, children, side }: { title: ReactNode; onClose: () => void; children: ReactNode; side?: 'blue' | 'red' }) {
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
  return (
    <dialog ref={ref} className={`sheet ${side ? `side-${side}` : ''}`} onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => e.target === ref.current && close()}>
      <div className="sheet-in">
        <div className="sheet-hd">
          <h2 className="sheet-t">{title}</h2>
          <button type="button" className="x" onClick={close} aria-label="Close">×</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/* ---------- 3D canvases (the CSS look stands in without WebGL) ---------- */

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}
const has3d = typeof window !== 'undefined' && webglAvailable();

export function CoreCanvas({ color }: { color: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const h = useRef<CoreHandle | null>(null);
  const first = useRef(color);
  useEffect(() => {
    if (!has3d) return;
    let dead = false;
    loadScenes().then((m) => {
      if (dead || !canvas.current) return;
      h.current = m.mountCore(canvas.current);
      h.current.pulse(first.current);
    });
    return () => { dead = true; h.current?.dispose(); h.current = null; };
  }, []);
  useEffect(() => { first.current = color; h.current?.pulse(color); }, [color]);
  if (!has3d) return <div className="core-flat" aria-hidden="true" />;
  return <canvas ref={canvas} className="core-canvas" aria-hidden="true" />;
}

export function SeamCanvas({ score }: { score: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!has3d) return;
    let dead = false, h: { dispose(): void } | null = null;
    loadScenes().then((m) => { if (!dead && canvas.current) h = m.mountSeam(canvas.current, score); });
    return () => { dead = true; h?.dispose(); };
  }, [score]);
  if (!has3d) return <i className="seam-flat" aria-hidden="true" />;
  return <canvas ref={canvas} className="seam-canvas" aria-hidden="true" />;
}

/** Wraps every Wild Rift page: scopes the page styles (.wr), lights up cards under the pointer and names the tab. */
export function WrPage({ title, children }: { title?: string; children: ReactNode }) {
  usePointerFx();
  useEffect(() => {
    document.title = title ? `${title} · Wild Rift · SomeGamesGeek` : 'Wild Rift · SomeGamesGeek';
  }, [title]);
  return <div className="wr">{children}</div>;
}
