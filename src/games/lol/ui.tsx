// Shared pieces of the League of Legends pages: the page wrapper, lane icons, buttons, champion and item icons, dialogs and the hero.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import Img from '../../components/Img';
import { Choice, PagedGrid } from '../../components/paged';
import { LANES, champions, championsIn, itemById, loadingUrl, type AbilityKey, type Champion, type Item, type Lane, type PlacedRune, type Rune, type Spell } from './data';
import type { Pick } from './engine/build';

export { Img };
export const fmt = (n: number) => n.toLocaleString('en-US');
export const plainStat = (n: number, digits = 0) => n.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 });

/** The wrapper of every page here: scopes the styles and sets the tab title. */
export function LolPage({ title, children }: { title?: string; children: ReactNode }) {
  useEffect(() => { document.title = title ? `${title} | League of Legends | SomeGamesGeek` : 'League of Legends | SomeGamesGeek'; }, [title]);
  return <div className="lol">{children}</div>;
}

/** Whether a media query holds, kept up to date. */
export function useMedia(query: string) {
  const [on, setOn] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query), set = () => setOn(m.matches);
    set();
    m.addEventListener('change', set);
    return () => m.removeEventListener('change', set);
  }, [query]);
  return on;
}

// --- Lanes ------------------------------------------------------------------------------------------------------------
/** Our own lane signs: the map's corners for the lanes, a claw for the jungle and a shield for the support. */
export function LaneIcon({ lane, size = 18 }: { lane: Lane; size?: number }) {
  return (
    <svg className="lane-i" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {lane === 'Top' && <><path d="M3 3h18l-4 4H7v10l-4 4z" /><path className="dim" d="M10 10h4v4h-4zM21 7v14H7l4-4h6v-6z" /></>}
      {lane === 'Mid' && <><path d="M17 3h4v4L7 21H3v-4z" /><path className="dim" d="M3 3h10l-4 4H7v2l-4 4zM21 21H11l4-4h2v-2l4-4z" /></>}
      {lane === 'Bot' && <><path d="M21 21H3l4-4h10V7l4-4z" /><path className="dim" d="M10 10h4v4h-4zM3 17V3h14l-4 4H7v6z" /></>}
      {lane === 'Jungle' && <path d="M6 2c4 4 5.500 8 5.500 13.500L12 22c-2-3.500-6-5-7.500-9.500 2 .5 3 1 4 2.500C8.500 10 8 6 6 2zM18 2c-3 4-4.500 8-4.500 12.500l.5 5c1-2.500 4.500-4 5.500-8.500-1.500.5-2.500 1-3.500 2.500C15.500 9 16.500 6 18 2z" />}
      {lane === 'Support' && <path d="M9 3h6l2 2.500-2 2h-1.500L16 18l-4 4-4-4 2.500-10.500H9l-2-2zM1.500 7H7l2 3-3 5zM22.500 7H17l-2 3 3 5z" />}
    </svg>
  );
}

// --- Buttons ----------------------------------------------------------------------------------------------------------
export interface Opt<T> { v: T; label: string; n?: number; icon?: ReactNode }
/** Tabs or filters: a row of buttons on wide screens, a menu on phones. */
export function Tabs<T extends string | number>({ items, value, onChange, label, kind = 'tabs' }: { items: Opt<T>[]; value: T; onChange: (v: T) => void; label: string; kind?: 'tabs' | 'pills' }) {
  return <Choice label={label} value={value} onChange={onChange} items={items}><Row items={items} value={value} onChange={onChange} label={label} kind={kind} /></Choice>;
}
/** The row of buttons by itself, for sets that fit any screen. */
export function Row<T extends string | number>({ items, value, onChange, label, kind = 'tabs' }: { items: Opt<T>[]; value: T; onChange: (v: T) => void; label: string; kind?: 'tabs' | 'pills' }) {
  return (
    <div className={`lrow lrow-${kind}`} role="group" aria-label={label}>
      {items.map((it) => <button key={it.v} type="button" className={it.v === value ? 'on' : ''} aria-pressed={it.v === value} onClick={() => onChange(it.v)}>{it.icon}<span>{it.label}</span></button>)}
    </div>
  );
}
/** The lanes as icons, like the role filter of champion select. `any` adds "all lanes". */
export function LaneRow({ value, onChange, lanes = LANES.map((l) => l.id), any }: { value: Lane | ''; onChange: (l: Lane | '') => void; lanes?: Lane[]; any?: boolean }) {
  return (
    <div className="lanes" role="group" aria-label="Lane">
      {any && <button type="button" className={`lane-b ${value === '' ? 'on' : ''}`} aria-pressed={value === ''} onClick={() => onChange('')}><b>All</b></button>}
      {LANES.filter((l) => lanes.includes(l.id)).map((l) => (
        <button key={l.id} type="button" className={`lane-b ${value === l.id ? 'on' : ''}`} aria-pressed={value === l.id} aria-label={l.label} title={l.label} onClick={() => onChange(l.id)}>
          <LaneIcon lane={l.id} size={20} /><span>{l.short}</span>
        </button>
      ))}
    </div>
  );
}
export function Search({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return <label className="lsearch"><span className="sr">{placeholder}</span><input type="search" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} /></label>;
}
export function Select({ value, onChange, label, items }: { value: string; onChange: (v: string) => void; label: string; items: { v: string; label: string }[] }) {
  return <label className="sel"><span className="sr">{label}</span><select value={value} onChange={(e) => onChange(e.target.value)}>{items.map((i) => <option key={i.v} value={i.v}>{i.label}</option>)}</select></label>;
}

/** A framed panel with a heading. */
export function Panel({ title, aside, children, className = '', keep = true }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; keep?: boolean }) {
  return <section className={`lpan ${keep ? 'keep' : ''} ${className}`}>{title && <h2 className="lpan-h"><span>{title}</span>{aside && <small>{aside}</small>}</h2>}{children}</section>;
}

/** A bar of up to three marks, as the client shows a champion's strengths. */
export function Rate({ label, value }: { label: string; value: number }) {
  return <div className="rate" aria-label={`${label}: ${value} of 3`}><span>{label}</span><span className="rate-m" aria-hidden="true">{[1, 2, 3].map((i) => <i key={i} className={i <= value ? 'on' : ''} />)}</span></div>;
}

// --- Tooltip -----------------------------------------------------------------------------------------------------------
/** A box with details on hover or keyboard focus. Touch goes straight to the link or button. */
export function Tip({ content, children }: { content: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null), box = useRef<HTMLDivElement>(null), id = useId();
  const place = useCallback(() => {
    const a = anchor.current?.getBoundingClientRect(), b = box.current;
    if (!a || !b) return;
    const w = b.offsetWidth, h = b.offsetHeight, vw = document.documentElement.clientWidth, below = a.top - h - 10 < 8 && window.innerHeight - a.bottom > a.top;
    b.style.left = `${Math.max(8, Math.min(vw - w - 8, a.left + a.width / 2 - w / 2))}px`;
    b.style.top = `${Math.max(8, Math.min(window.innerHeight - h - 8, below ? a.bottom + 10 : a.top - h - 10))}px`;
  }, []);
  useLayoutEffect(() => { if (open) place(); }, [open, place]);
  useEffect(() => {
    if (!open) return;
    const hide = () => setOpen(false);
    window.addEventListener('wheel', hide, { passive: true });
    window.addEventListener('resize', hide);
    window.addEventListener('pointerdown', hide);
    return () => { window.removeEventListener('wheel', hide); window.removeEventListener('resize', hide); window.removeEventListener('pointerdown', hide); };
  }, [open]);
  return (
    <span ref={anchor} className="ltip-a" aria-describedby={open ? id : undefined}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOpen(true); }} onPointerLeave={() => setOpen(false)}
      onFocus={(e) => { if (e.target.matches(':focus-visible')) setOpen(true); }} onBlur={() => setOpen(false)}>
      {children}
      {open && createPortal(<div ref={box} id={id} role="tooltip" className="ltip">{content}</div>, document.body)}
    </span>
  );
}

// --- Champions, items, runes, spells --------------------------------------------------------------------------------------
export function Face({ c, size = 48, className = '' }: { c: Champion; size?: number; className?: string }) {
  return <span className={`face ${className}`} style={{ width: size, height: size }}><Img src={c.icon} alt={c.name} size={size} eager /></span>;
}
/** An ability's icon with its key in the corner. */
export function AbIcon({ icon, name, k, size = 48 }: { icon: string; name: string; k: AbilityKey; size?: number }) {
  return <span className="abi" style={{ width: size, height: size }}><Img src={icon} alt={name} size={size} eager /><b aria-hidden="true">{k}</b></span>;
}

const statText = (s: Item['stats'][number]) => `${plainStat(s.value, 1)}${s.percent ? '%' : ''} ${s.label}`;
export function ItemStats({ i }: { i: Item }) {
  return i.stats.length ? <ul className="istats">{i.stats.map((s) => <li key={s.key + s.label}><b>{plainStat(s.value, 1)}{s.percent ? '%' : ''}</b> {s.label}</li>)}</ul> : null;
}
export function ItemTip({ i }: { i: Item }) {
  return (
    <>
      <div className="ltip-h"><Img src={i.icon} alt="" size={38} eager /><div><b>{i.name}</b><small className="gold">{i.cost ? `${fmt(i.cost)} gold` : 'Free'}</small></div></div>
      {i.stats.length > 0 && <p className="ltip-s">{i.stats.map(statText).join(' · ')}</p>}
      {i.effects.slice(0, 2).map((e, k) => <p key={k}><b>{e.name || e.kind}</b> {e.text.length > 220 ? `${e.text.slice(0, 217).replace(/\s\S*$/, '')}…` : e.text}</p>)}
    </>
  );
}
export function ItemIcon({ i, size = 44 }: { i: Item; size?: number }) {
  return <Tip content={<ItemTip i={i} />}><Link to={`/lol/items?item=${i.id}`} className="ii" aria-label={i.name}><Img src={i.icon} alt={i.name} size={size} eager /></Link></Tip>;
}
export function RuneIcon({ r, size = 40, keystone }: { r: Rune | PlacedRune; size?: number; keystone?: boolean }) {
  return <Tip content={<><div className="ltip-h"><Img src={r.icon} alt="" size={34} eager /><b>{r.name}</b></div><p>{r.summary}</p></>}><span className={`ri ${keystone ? 'ri-k' : ''}`} style={{ width: size, height: size }} tabIndex={0} aria-label={r.name}><Img src={r.icon} alt={r.name} size={size} eager /></span></Tip>;
}
export function SpellIcon({ s, size = 40 }: { s: Spell; size?: number }) {
  return <Tip content={<><div className="ltip-h"><Img src={s.icon} alt="" size={34} eager /><div><b>{s.name}</b><small>{s.cooldown} seconds</small></div></div><p>{s.summary}</p></>}><span className="si" tabIndex={0} aria-label={s.name}><Img src={s.icon} alt={s.name} size={size} eager /></span></Tip>;
}
/** An icon with a name and the reason it was picked. */
export function Why<T extends { name: string }>({ p, icon, tag }: { p: Pick<T>; icon: ReactNode; tag?: ReactNode }) {
  return <li className={`why ${p.changed ? 'changed' : ''}`}>{icon}<div><b>{p.value.name}{tag && <small>{tag}</small>}{p.changed && <em>For this opponent</em>}</b><p>{p.why}</p></div></li>;
}

// --- Dialogs ------------------------------------------------------------------------------------------------------------
export function Sheet({ title, icon, onClose, children }: { title: ReactNode; icon?: ReactNode; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} className="lsheet" onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="lsheet-in">
        <header className="lsheet-h">{icon}<h2>{title}</h2><button type="button" className="lx" onClick={onClose} aria-label="Close">×</button></header>
        {children}
      </div>
    </dialog>
  );
}

/** Choosing a champion: lane filter, search and faces, like champion select. */
export function PickSheet({ title, lane, not, onPick, onClose }: { title: string; lane: Lane; not?: string; onPick: (c: Champion) => void; onClose: () => void }) {
  const [q, setQ] = useState(''), [all, setAll] = useState(false);
  const pool = all || q ? champions : championsIn(lane);
  const list = pool.filter((c) => c.id !== not && c.name.toLowerCase().replace(/[^a-z]/g, '').includes(q.toLowerCase().replace(/[^a-z]/g, ''))).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="stools stools-in pick-tools">
        <Search value={q} onChange={setQ} placeholder="Search champions" />
        <Row kind="pills" label="Show" value={all ? 'all' : 'lane'} onChange={(v) => setAll(v === 'all')} items={[{ v: 'lane', label: LANES.find((l) => l.id === lane)!.label }, { v: 'all', label: 'All' }]} />
      </div>
      <PagedGrid label="Champions" id={`pick:${lane}:${all}:${q}`} items={list} min={[62, 82]} row={[80, 102]} gap={8} empty={<p className="empty">No champion matches.</p>}
        render={(c) => <button key={c.id} type="button" className="ctile" onClick={() => onPick(c)}><span className="ctile-i"><Img src={c.icon} alt="" eager /></span><b>{c.name}</b></button>} />
    </Sheet>
  );
}

// --- Overview hero --------------------------------------------------------------------------------------------------------
/** Tall art of a champion on a hanging banner. If the art can't load, the self-hosted portrait stands on the banner instead. */
export function Banner({ c, lane, i }: { c: Champion; lane: Lane; i: number }) {
  const [art, setArt] = useState<'wait' | 'ok' | 'no'>('wait');
  return (
    <Link to={`/lol/champions/${c.id}`} className={`banner art-${art}`} style={{ '--i': i } as CSSProperties} aria-label={`${c.name}, ${LANES.find((l) => l.id === lane)!.label}`}>
      <span className="banner-art">
        <span className="banner-face"><Img src={c.icon} alt="" eager /></span>
        {art !== 'no' && <img src={loadingUrl(c)} alt="" referrerPolicy="no-referrer" decoding="async" onLoad={() => setArt('ok')} onError={() => setArt('no')} />}
      </span>
      <span className="banner-foot"><LaneIcon lane={lane} size={20} /><b>{c.name}</b><small>{c.title}</small></span>
    </Link>
  );
}

/** The circle of thin gold and blue lines behind the hero, drawn in SVG and turning slowly. */
export function HextechRing() {
  const ticks = (n: number, r1: number, r2: number) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return `M${(300 + Math.cos(a) * r1).toFixed(1)} ${(300 + Math.sin(a) * r1).toFixed(1)}L${(300 + Math.cos(a) * r2).toFixed(1)} ${(300 + Math.sin(a) * r2).toFixed(1)}`; }).join('');
  const poly = (n: number, r: number, turn = 0) => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * Math.PI * 2; return `${(300 + Math.cos(a) * r).toFixed(1)},${(300 + Math.sin(a) * r).toFixed(1)}`; }).join(' ');
  return (
    <svg className="ring" viewBox="0 0 600 600" aria-hidden="true">
      <g className="ring-a"><circle cx="300" cy="300" r="286" /><circle cx="300" cy="300" r="268" /><path d={ticks(72, 268, 278)} /><path d={ticks(12, 258, 286)} /></g>
      <g className="ring-b"><polygon points={poly(4, 262)} /><polygon points={poly(4, 262, Math.PI / 4)} /><circle cx="300" cy="300" r="186" /><path d={ticks(48, 178, 186)} /></g>
      <g className="ring-c"><circle cx="300" cy="300" r="120" /><polygon points={poly(6, 120)} /><path d={ticks(24, 104, 112)} /></g>
    </svg>
  );
}

/** Items an item is made of, by id, that are still in the shop. */
export const itemsOf = (ids: number[]) => ids.map((id) => itemById.get(id)).filter((i): i is Item => !!i);
