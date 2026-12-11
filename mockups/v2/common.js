// Shared helpers for the v2 mockups: tiny DOM builder, screen switching, reveal-on-scroll and count-up.
// No third-party code. Everything respects prefers-reduced-motion.
(function () {
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Number(n).toLocaleString('en-US');

  function countUp(root) {
    root.querySelectorAll('[data-count]:not([data-counted])').forEach((el) => {
      el.dataset.counted = '1';
      const end = Number(el.dataset.count);
      const dec = Number(el.dataset.dec || 0);
      if (RM) { el.textContent = dec ? end.toFixed(dec) : fmt(end); return; }
      const t0 = performance.now();
      const dur = 1100;
      const tick = (t) => {
        const p = Math.min(1, (t - t0) / dur);
        const v = end * (1 - Math.pow(1 - p, 3));
        el.textContent = dec ? v.toFixed(dec) : fmt(Math.round(v));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  let io;
  function reveal(root) {
    const items = root.querySelectorAll('.rv:not(.in)');
    if (RM || !('IntersectionObserver' in window)) { items.forEach((e) => e.classList.add('in')); countUp(root); return; }
    io ??= new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); countUp(e.target); io.unobserve(e.target); }
    }, { rootMargin: '0px 0px -6% 0px' });
    items.forEach((e) => io.observe(e));
  }

  /** Screens are <section data-screen="id">; links are href="#id". */
  function router(onShow) {
    const screens = [...document.querySelectorAll('[data-screen]')];
    const show = () => {
      const id = location.hash.slice(1) || screens[0].dataset.screen;
      const target = screens.find((s) => s.dataset.screen === id) || screens[0];
      for (const s of screens) {
        const on = s === target;
        s.hidden = !on;
        if (on) { s.classList.remove('enter'); void s.offsetWidth; s.classList.add('enter'); }
      }
      document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', a.getAttribute('href') === '#' + target.dataset.screen));
      window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
      onShow?.(target.dataset.screen, target);
      reveal(target);
      countUp(target.querySelector('.hero') || document.createElement('i'));
    };
    addEventListener('hashchange', show);
    show();
  }

  /** Gives each child of `parent` an --i index, for staggered entrances. */
  const stagger = (parent) => [...parent.children].forEach((c, i) => c.style.setProperty('--i', i));

  window.FX = { RM, esc, fmt, countUp, reveal, router, stagger };
})();
