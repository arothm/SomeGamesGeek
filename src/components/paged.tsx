/* Pages that never scroll. A screen has a fixed height; what doesn't fit goes on the next page, reached with the arrows,
   a swipe, the mouse wheel or the arrow / Page keys.
   - PagedGrid: a list of equal cards. It works out how many fit and shows that many per page.
   - PagedFlow: any mix of panels and text, set in newspaper columns; each page holds as many columns as fit. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { useLocation } from 'react-router-dom';

/** The page you were on, per screen, so going back to a list returns to the same place. */
const remembered = new Map<string, number>();

function usePages(id: string) {
  const { pathname } = useLocation();
  const key = `${pathname}|${id}`;
  const [state, setState] = useState(() => ({ key, page: remembered.get(key) ?? 0 }));
  const page = state.key === key ? state.page : remembered.get(key) ?? 0;
  const setPage = useCallback((p: number) => {
    remembered.set(key, p);
    setState({ key, page: p });
  }, [key]);
  return [page, setPage] as const;
}

/** The inside size of a box, kept up to date. */
function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/** Swipe, wheel and keys turn the page. */
function useTurn(ref: RefObject<HTMLElement | null>, page: number, pages: number, go: (p: number) => void, keys = true) {
  const now = useRef({ page, pages, go, keys });
  now.current = { page, pages, go, keys };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const by = (d: number) => {
      const { page: p, pages: n, go: g } = now.current;
      const to = Math.min(n - 1, Math.max(0, p + d));
      if (to !== p) g(to);
    };
    let x = 0, y = 0, touching = false, last = 0;
    const down = (e: TouchEvent) => {
      touching = e.touches.length === 1 && !(e.target as Element).closest('input[type=range], select');
      if (touching) { x = e.touches[0].clientX; y = e.touches[0].clientY; }
    };
    const up = (e: TouchEvent) => {
      if (!touching) return;
      touching = false;
      const dx = e.changedTouches[0].clientX - x, dy = e.changedTouches[0].clientY - y;
      // Either way works: sideways like a book, or up and down like the scrolling people are used to.
      const d = Math.abs(dx) > Math.abs(dy) ? dx : dy;
      if (Math.abs(d) > 45) by(d < 0 ? 1 : -1);
    };
    const wheel = (e: WheelEvent) => {
      const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (e.ctrlKey || Math.abs(d) < 8 || now.current.pages < 2) return;
      const t = performance.now();
      if (t - last > 380) { last = t; by(d > 0 ? 1 : -1); }
    };
    const key = (e: KeyboardEvent) => {
      if (!now.current.keys || e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('input, select, textarea, [role=tablist], [role=menu]')) return;
      const dialog = document.querySelector('dialog[open]');
      if (dialog && !dialog.contains(el)) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); by(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); by(-1); }
      else if (e.key === 'Home') now.current.go(0);
      else if (e.key === 'End') now.current.go(now.current.pages - 1);
    };
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('touchend', up, { passive: true });
    el.addEventListener('wheel', wheel, { passive: true });
    window.addEventListener('keydown', key);
    return () => {
      el.removeEventListener('touchstart', down);
      el.removeEventListener('touchend', up);
      el.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', key);
    };
  }, [ref]);
}

export function PageBar({ page, pages, go, label }: { page: number; pages: number; go: (p: number) => void; label: string }) {
  if (pages < 2) return <div className="pgbar" aria-hidden="true" />;
  return (
    <nav className="pgbar" aria-label={`${label}: pages`}>
      <button type="button" className="pgbtn" disabled={page === 0} onClick={() => go(page - 1)} aria-label="Previous page">‹</button>
      {pages <= 10
        ? <span className="pgdots">{Array.from({ length: pages }, (_, i) => <button key={i} type="button" className={i === page ? 'on' : ''} aria-label={`Page ${i + 1}`} aria-current={i === page ? 'page' : undefined} onClick={() => go(i)} />)}</span>
        : null}
      <span className="pgnum" aria-live="polite">{page + 1} / {pages}</span>
      <button type="button" className="pgbtn" disabled={page >= pages - 1} onClick={() => go(page + 1)} aria-label="Next page">›</button>
    </nav>
  );
}

export function PagedGrid<T>({ items, render, min, row, gap = 12, id = '', label, className = '', empty, maxCols = 99, keys }: {
  items: T[]; render: (item: T, i: number) => ReactNode;
  /** Narrowest card, or [phone, desktop]. */
  min: number | [number, number];
  /** Shortest card, or [phone, desktop]. */
  row: number | [number, number];
  gap?: number; id?: string; label: string; className?: string; empty?: ReactNode; maxCols?: number;
  /** false: the arrow and Page keys don't turn this one (for a second list on the same screen). */
  keys?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(box);
  const wide = w >= 700 ? 1 : 0;
  const mw = Array.isArray(min) ? min[wide] : min, mh = Array.isArray(row) ? row[wide] : row;
  const cols = Math.min(maxCols, Math.max(1, Math.floor((w + gap) / (mw + gap))));
  const rows = Math.max(1, Math.floor((h + gap) / (mh + gap)));
  const per = cols * rows;
  const pages = Math.max(1, Math.ceil(items.length / per));
  const [want, setPage] = usePages(id);
  const page = Math.min(want, pages - 1);
  useTurn(box, page, pages, setPage, keys);
  const shown = w && h ? items.slice(page * per, (page + 1) * per) : [];
  return (
    <>
      <div className="pgbox" ref={box}>
        {items.length === 0 && empty}
        <div key={`${id}:${page}`} className={`pggrid ${className}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`, gap } as CSSProperties}>
          {shown.map(render)}
        </div>
      </div>
      <PageBar page={page} pages={pages} go={setPage} label={label} />
    </>
  );
}

export function PagedFlow({ children, col = 340, gap = 18, id = '', label, className = '', maxCols = 4, keys }: {
  children: ReactNode;
  /** Narrowest column. */
  col?: number;
  gap?: number; id?: string; label: string; className?: string; maxCols?: number; keys?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(box);
  const cols = Math.min(maxCols, Math.max(1, Math.floor((w + gap) / (col + gap))));
  const [pages, setPages] = useState(1);
  const [want, setPage] = usePages(id);
  const page = Math.min(want, pages - 1);
  useTurn(box, page, pages, setPage, keys);
  // How many pages the columns run to; checked again when the content or an image changes the length.
  useLayoutEffect(() => {
    const el = flow.current;
    if (!el || !w || !h) return;
    let raf = 0;
    const count = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setPages(Math.max(1, Math.ceil((el.scrollWidth + gap - 4) / (w + gap)))));
    };
    setPages(Math.max(1, Math.ceil((el.scrollWidth + gap - 4) / (w + gap))));
    const mo = new MutationObserver(count);
    mo.observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['open'] });
    el.addEventListener('load', count, true);
    document.fonts?.ready.then(count);
    return () => { cancelAnimationFrame(raf); mo.disconnect(); el.removeEventListener('load', count, true); };
  }, [w, h, cols, gap]);
  // Tabbing to something on another page turns to it.
  const onFocus = (e: React.FocusEvent) => {
    const el = flow.current;
    if (!el || !w) return;
    const x = e.target.getBoundingClientRect().left - el.getBoundingClientRect().left;
    const to = Math.floor((x + 1) / (w + gap));
    if (to !== page && to >= 0 && to < pages) setPage(to);
  };
  return (
    <>
      <div className="pgbox" ref={box} onFocus={onFocus}>
        <div ref={flow} className={`pgflow ${className}`} style={{ height: h || undefined, columnCount: cols, columnGap: gap, transform: `translateX(${-page * (w + gap)}px)` } as CSSProperties}>
          {children}
        </div>
      </div>
      <PageBar page={page} pages={pages} go={setPage} label={label} />
    </>
  );
}

/** One screen: a heading and tools at the top, and the paged part filling the rest. */
export function Screen({ head, children, className = '' }: { head?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`screen ${className}`}>
      {head && <div className="screen-head">{head}</div>}
      <div className="screen-body">{children}</div>
    </div>
  );
}

/** A choice that is a row of buttons where there is room and a menu on phones, so it never runs off the side. */
export function Choice<T extends string | number>({ items, value, onChange, label, children }: {
  items: { v: T; label: string; n?: number }[]; value: T; onChange: (v: T) => void; label: string;
  /** The row of buttons, in the game's own style. */
  children: ReactNode;
}) {
  return (
    <>
      <div className="choice-wide">{children}</div>
      <label className="sel choice-narrow"><span className="sr">{label}</span>
        <select value={value} onChange={(e) => { const it = items.find((x) => String(x.v) === e.target.value); if (it) onChange(it.v); }}>
          {items.map((it) => <option key={it.v} value={it.v}>{it.label}{it.n != null ? ` (${it.n})` : ''}</option>)}
        </select>
      </label>
    </>
  );
}
