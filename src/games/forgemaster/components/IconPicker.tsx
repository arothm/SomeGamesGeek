import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Rarity } from '../data';
import { Icon, type IconKind } from './Bits';

export interface PickOption { id: string; name: string; detail?: string; kind?: IconKind; rarity?: Rarity }
export interface PickGroup { label: string; options: PickOption[] }

interface Props {
  value: string;
  onChange: (id: string) => void;
  groups: PickGroup[];
  /** Accessible name of the control. */
  label: string;
  /** Text of the "nothing chosen" choice. */
  empty: string;
  /** Icon shown for the empty choice (e.g. the gear slot outline). */
  emptyIcon?: { kind: IconKind; id: string };
  /** Hide the empty choice from the list (the button still shows it until something is picked). */
  required?: boolean;
}

/** A dropdown like <select>, but every choice shows its game icon. Type to search; arrows, Enter and Escape work. */
export default function IconPicker({ value, onChange, groups, label, empty, emptyIcon, required }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState<{ up: boolean; right: boolean }>({ up: false, right: false });
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();

  const all = useMemo(() => groups.flatMap((g) => g.options), [groups]);
  const current = all.find((o) => o.id === value);

  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () => groups.map((g) => ({ ...g, options: g.options.filter((o) => !q || o.name.toLowerCase().includes(q)) })).filter((g) => g.options.length),
    [groups, q],
  );
  const flat = useMemo(() => {
    const f: (PickOption | null)[] = !required && !q ? [null] : [];
    for (const g of shown) f.push(...g.options);
    return f;
  }, [shown, required, q]);

  const openList = () => {
    const r = button.current!.getBoundingClientRect();
    setPlace({ up: innerHeight - r.bottom < 340 && r.top > innerHeight - r.bottom, right: r.left + 300 > innerWidth });
    setQuery('');
    setOpen(true);
  };
  const close = (focus = true) => {
    setOpen(false);
    if (focus) button.current?.focus();
  };
  const pick = (o: PickOption | null) => {
    onChange(o?.id ?? '');
    close();
  };

  // Start on the chosen entry; after typing, on the first match.
  useEffect(() => {
    if (!open) return;
    const i = q ? 0 : flat.findIndex((o) => (o?.id ?? '') === value);
    setActive(Math.max(0, i));
  }, [open, q]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) close(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(flat.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'PageDown') { e.preventDefault(); setActive((a) => Math.min(flat.length - 1, a + 8)); }
    else if (e.key === 'PageUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 8)); }
    else if (e.key === 'Enter') { e.preventDefault(); if (flat.length) pick(flat[active] ?? null); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Tab') close(false);
  };

  let i = !required && !q ? 1 : 0;
  const optionId = (n: number) => `${id}-o${n}`;

  return (
    <div className="fm-pick" ref={root}>
      <button
        ref={button} type="button" className="fm-pick-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={label}
        onClick={() => (open ? close() : openList())}
        onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); openList(); } }}
      >
        {current
          ? <>{current.kind && <Icon kind={current.kind} id={current.id} alt="" size={24} r={current.rarity} />}<span className="fm-pick-name">{current.name}</span>{current.detail && <span className="fm-pick-detail">{current.detail}</span>}</>
          : <>{emptyIcon && <Icon kind={emptyIcon.kind} id={emptyIcon.id} alt="" size={24} />}<span className="fm-pick-name muted">{empty}</span></>}
        <span className="fm-pick-chevron" aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className={`fm-pick-pop ${place.up ? 'up' : ''} ${place.right ? 'right' : ''}`}>
          <input
            autoFocus className="fm-pick-search" placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onKey}
            role="combobox" aria-label={`Search ${label}`} aria-expanded="true" aria-controls={`${id}-list`}
            aria-activedescendant={flat.length ? optionId(active) : undefined}
          />
          <div className="fm-pick-list" role="listbox" id={`${id}-list`} aria-label={label} ref={list}>
            {!required && !q && (
              <div id={optionId(0)} data-i={0} role="option" aria-selected={!value} className={`fm-pick-opt ${active === 0 ? 'active' : ''}`}
                onPointerEnter={() => setActive(0)} onClick={() => pick(null)}>
                {emptyIcon ? <Icon kind={emptyIcon.kind} id={emptyIcon.id} alt="" size={28} eager /> : <span className="fm-pick-blank" />}
                <span className="fm-pick-name muted">{empty}</span>
              </div>
            )}
            {shown.map((g) => (
              <div key={g.label} role="group" aria-label={g.label}>
                <div className="fm-pick-group" aria-hidden="true">{g.label}</div>
                {g.options.map((o) => {
                  const n = i++;
                  return (
                    <div key={o.id} id={optionId(n)} data-i={n} role="option" aria-selected={o.id === value}
                      className={`fm-pick-opt ${active === n ? 'active' : ''} ${o.id === value ? 'chosen' : ''}`}
                      onPointerEnter={() => setActive(n)} onClick={() => pick(o)}>
                      {o.kind && <Icon kind={o.kind} id={o.id} alt="" size={28} r={o.rarity} eager />}
                      <span className="fm-pick-name">{o.name}</span>
                      {o.detail && <span className="fm-pick-detail">{o.detail}</span>}
                    </div>
                  );
                })}
              </div>
            ))}
            {!flat.length && <p className="fm-pick-none muted">No matches</p>}
          </div>
        </div>
      )}
    </div>
  );
}
