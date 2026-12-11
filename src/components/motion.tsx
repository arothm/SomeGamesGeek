import { useEffect, useRef, useState, type RefObject } from 'react';

export const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** What fades in as it scrolls into view. Elements rendered later (tabs, filters) are picked up too. */
const REVEAL = [
  '.panel', '.rv-item', '.civ-card', '.unit-chip', '.hc-card', '.deck-card', '.tree-grid > *',
  '.wr-champ-card', '.wr-meta-lane', '.wr-lane-card', '.wr-ability', '.wr-shop-item', '.wr-threat', '.wr-counter-row',
  '.fm-fact', '.fm-skill', '.data-table tbody tr',
].map((s) => `.content ${s}`).join(',');

/**
 * Scroll reveal for the whole page. Only elements this hook has seen get hidden (class "rv"), and the
 * classes come off again once they are in, so hover transforms keep working and nothing can stay hidden.
 */
export function useReveal(root: RefObject<HTMLElement | null>, key: string) {
  useEffect(() => {
    const el = root.current;
    if (!el || reducedMotion() || !('IntersectionObserver' in window)) return;
    const seen = new WeakSet<Element>();
    const io = new IntersectionObserver((entries) => {
      let i = 0;
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const t = e.target as HTMLElement;
        io.unobserve(t);
        t.style.setProperty('--i', String(Math.min(i++, 12)));
        t.classList.add('in');
        window.setTimeout(() => {
          t.classList.remove('rv', 'in');
          t.style.removeProperty('--i');
        }, 750 + Math.min(i, 12) * 45);
      }
    }, { rootMargin: '0px 0px -40px 0px' });
    const scan = () => {
      el.querySelectorAll(REVEAL).forEach((n) => {
        if (seen.has(n)) return;
        seen.add(n);
        // The Age of Empires III and IV pages run their own reveals.
        if (n.closest('.a3, .a4')) return;
        // Nested matches (a chip inside a panel) ride along with their parent.
        if (n.parentElement?.closest('.rv')) return;
        n.classList.add('rv');
        io.observe(n);
      });
    };
    scan();
    let queued = 0;
    const mo = new MutationObserver(() => {
      if (!queued) queued = requestAnimationFrame(() => { queued = 0; scan(); });
    });
    mo.observe(el, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
      cancelAnimationFrame(queued);
      el.querySelectorAll('.rv').forEach((n) => n.classList.remove('rv', 'in'));
    };
  }, [root, key]);
}

/** A number that counts up from zero the first time it is on screen. */
export function CountUp({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0));
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion() || !('IntersectionObserver' in window)) {
      setShown(value);
      return;
    }
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const step = (t: number) => {
        const k = Math.min(1, Math.max(0, t - t0) / 1100); // the first frame can be stamped before t0
        setShown(value * (1 - Math.pow(1 - k, 3)));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [value]);
  return <span ref={ref}>{shown.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</span>;
}
