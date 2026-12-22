// Renders the League of Legends (PC) wiki's ability, item, rune and spell texts to plain text: evaluates the
// per-rank ({{ap}}) and per-level ({{pp}}, {{pplevel}}) progressions, variables and small formulas they use.
import { splitTop } from './wikitext.mjs';

// --- Numbers --------------------------------------------------------------------------------------
/**
 * Evaluates a wiki formula: + - * / ^ ( ), floor/ceil/abs/trunc, "round n", x, times and "a to b" (which binds
 * loosest and steps evenly from a at x = 1 to b at x = times). Returns NaN when it isn't a formula.
 */
export function evaluate(src, x = 1, times = 1) {
  const s = String(src).replace(/[−–]/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/,(?=\d{3}\b)/g, '');
  const toks = s.match(/\d*\.\d+(?:e-?\d+)?|\d+\.?(?:e-?\d+)?|[a-z]+|[-+*/^()]|\S/gi);
  if (!toks) return NaN;
  let i = 0;
  const bad = () => { throw new Error('not a formula'); };
  const word = (w) => toks[i]?.toLowerCase() === w;
  const range = () => {
    let a = round();
    while (word('to')) { i++; const b = round(); a = times > 1 ? a + ((b - a) * (x - 1)) / (times - 1) : a; }
    return a;
  };
  const round = () => { let a = sum(); while (word('round')) { i++; const n = unary(); a = Math.round(a * 10 ** n) / 10 ** n; } return a; };
  const sum = () => { let a = product(); while (toks[i] === '+' || toks[i] === '-') { const op = toks[i++]; const b = product(); a = op === '+' ? a + b : a - b; } return a; };
  const product = () => { let a = power(); while (toks[i] === '*' || toks[i] === '/') { const op = toks[i++]; const b = power(); a = op === '*' ? a * b : a / b; } return a; };
  const power = () => { const a = unary(); if (toks[i] === '^') { i++; return a ** power(); } return a; };
  const unary = () => {
    if (toks[i] === '-') { i++; return -unary(); }
    if (toks[i] === '+') { i++; return unary(); }
    for (const f of ['floor', 'ceil', 'abs', 'trunc']) if (word(f)) { i++; return Math[f](unary()); }
    if (word('x')) { i++; return x; }
    if (word('times')) { i++; return times; }
    if (toks[i] === '(') { i++; const v = range(); if (toks[i] !== ')') bad(); i++; return v; }
    if (/^[\d.]/.test(toks[i] ?? '')) return Number(toks[i++]);
    return bad();
  };
  try { const v = range(); return i === toks.length ? v : NaN; } catch { return NaN; }
}
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
/** 0.12345 → "0.123", 12.3456 → "12.35", 5 → "5" */
export const fmt = (v, digits) => (isNum(v) ? String(+(Math.round((v + Number.EPSILON) * 1e6) / 1e6).toFixed(digits ?? (Math.abs(v) < 0.1 ? 3 : 2))) : String(v).trim());

/** The values of an {{ap|…}}: one per rank. */
export function rankValues(args, ranks) {
  const out = [];
  let fill = ranks;
  for (const raw of args) {
    let spec = raw.trim();
    if (!spec) break;
    if (!/\bto\b|(?<=\d)to(?=\d)|\bx\b/.test(spec)) { const v = evaluate(spec); out.push(isNum(v) ? v : spec); continue; }
    let times;
    const m = spec.match(/^(.*[\dx)])\s+(\d+)$/s);
    if (m && isNum(evaluate(m[1], 1, 2))) { spec = m[1]; times = +m[2]; } else { times = fill || 1; fill = 0; }
    if (!isNum(evaluate(spec, 1, 2))) { out.push(spec); continue; }
    for (let k = 1; k <= times; k++) out.push(evaluate(spec, k, times));
  }
  return out;
}

/** One row of a {{pp}}: "35 to 95", "30; then +5*x for 9", "1;7;13", "1 to 16 by 5". Open-ended parts fill up to `size`. */
function rowOf(spec) {
  const vals = [];
  let fill = null;
  for (const part of spec.split(';').map((p) => p.trim()).filter(Boolean)) {
    const last = [...vals].reverse().find(isNum);
    const then = /\bthen\b/.test(part);
    let p = part.replace(/\bthen\b/g, last == null ? '0' : String(last)).replace(/\s*\bfor\s*$/, '');
    let times;
    let m = p.match(/^(.*?)\s*\bfor\b\s*(.+)$/s);
    if (m) { p = m[1]; times = Math.round(evaluate(m[2])); }
    else if (/to/.test(p) && (m = p.match(/^(.*?)\s*\bby\b\s*(.+)$/s))) {
      p = m[1];
      const [a, b] = [evaluate(p, 1, 2), evaluate(p, 2, 2)];
      times = Math.round(Math.abs(b - a) / evaluate(m[2]) + 1);
    }
    if (!isNum(evaluate(p, 1, 2))) { vals.push(part); continue; }
    const grows = /to|x/.test(p);
    if (!times && !grows) { vals.push(evaluate(p)); continue; }
    const seg = (n) => {
      const skip = then && Math.abs(evaluate(p, 1, n) - last) < 1e-9 ? 1 : 0; // "then 60 to 100": the 60 is already there
      return Array.from({ length: n }, (_, k) => evaluate(p, k + 1 + skip, n + skip));
    };
    if (times) vals.push(...seg(times)); else fill = { at: vals.length, seg };
  }
  return { size: vals.length, fill, vals };
}
const filled = (row, size) => (row.fill && size > row.size ? [...row.vals.slice(0, row.fill.at), ...row.fill.seg(size - row.size), ...row.vals.slice(row.fill.at)] : row.vals);

/** A {{pp}}/{{pplevel}} progression as text: "35–95 (based on level)", "50 / 55 / 60% (levels 1 / 7 / 13)". */
export function progression(pos, params, isLevel, plain) {
  const key = params.key ?? '', key1 = params.key1 ?? '';
  const a = rowOf(pos[0] ?? ''), b = rowOf(pos[1] ?? '');
  const explicit = b.size > 0 || !!b.fill;
  // An open-ended row takes the other row's length, or 18 levels when both are open.
  const size = a.fill && b.fill ? 18 : a.fill ? (explicit ? b.size : 18) : a.size;
  let top = filled(b, size), vals = filled(a, size);
  // Champion levels stop at 18 for display (the wiki's tables run past it).
  const type = plain(params.type ?? (params.label1 || 'level')).trim().replace(/^the /, '');
  const byLevel = type === 'level';
  if (byLevel && isLevel) {
    const n = explicit ? top.filter((v) => !isNum(v) || v <= 18).length : 18;
    if (n) { vals = vals.slice(0, n); top = top.slice(0, n); }
  }
  const digits = params.round && /^\d+$/.test(params.round) ? +params.round : undefined;
  const show = (v, k) => (isNum(v) ? fmt(v, digits) + k : plain(v));
  const same = vals.length > 1 && vals.every((v) => v === vals[0]);
  const asRange = (vals.length > 5) !== (params.changedisplay === 'true');
  const text = same ? show(vals[0], key) : asRange ? `${show(vals[0], '')}–${show(vals.at(-1), key)}`
    : vals.map((v, i) => show(v, i === vals.length - 1 ? key : '')).join(' / ');
  if (params.showtype === 'false' || same) return text;
  const topDefault = !explicit || (top[0] === 1 && top.every((v, i) => v === i + 1) && top.length === 18);
  if (byLevel) {
    if (topDefault) return `${text} (based on level)`;
    return `${text} (levels ${asRange ? `${show(top[0], '')}–${show(top.at(-1), '')}` : top.map((v) => show(v, '')).join(' / ')})`;
  }
  const known = !asRange && explicit && top.length === vals.length && top.length <= 5;
  return known ? `${text} (at ${top.map((v, i) => show(v, i === top.length - 1 ? key1 : '')).join(' / ')} ${type})` : `${text} (based on ${type})`;
}

// --- Templates ----------------------------------------------------------------------------------------
/** Split "a|b|c=d" into positional and named parameters without evaluating them. */
function parts(inner) {
  const [name, ...rest] = splitTop(inner);
  const pos = [], params = {};
  for (const p of rest) {
    const m = p.match(/^\s*([\w ]+?)\s*=(?!=)([\s\S]*)$/);
    if (!m) pos.push(p);
    else if (/^\d+$/.test(m[1])) pos[+m[1] - 1] = m[2];
    else params[m[1].toLowerCase()] = m[2];
  }
  return { name: name.trim(), pos, params };
}

/**
 * @param {{ champStat(name: string, key: string): unknown, itemStat?(name: string, key: string): unknown, page?(title: string): string | undefined }} data
 */
export function createRenderer(data) {
  const unknown = new Map();

  /**
   * Wikitext → plain text. `ctx.vars` keeps {{#vardefine}} values between calls, `ctx.ranks` is the number of
   * ranks an ability has (5, or 3 for ultimates) and `ctx.markTips` puts ⟦keyword⟧ before each linked keyword.
   */
  function text(src, ctx = {}) {
    ctx.vars ??= new Map();
    let s = expand(String(src ?? '').replace(/<!--[\s\S]*?-->/g, ''), ctx);
    s = s.replace(/<ref[^>]*\/>/gi, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
    s = s.replace(/\[\[(?:File|Image|Category):(?:[^[\]]|\[\[[^\]]*\]\])*\]\]/gi, '');
    s = s.replace(/\[\[[^|\]]+\|([^\]]*)\]\]/g, '$1').replace(/\[\[([^\]]+)\]\]/g, '$1');
    s = s.replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, '$1');
    s = s.replace(/'{2,}/g, (m) => (m.length === 4 || m.length === 6 ? "'" : '')); // bold/italics; four are a bold mark next to an apostrophe
    s = s.replace(/<sup>2<\/sup>/gi, '²');
    s = s.replace(/<li[^>]*>/gi, '\n• ').replace(/<br\s*\/?>|<\/ul>|<ul[^>]*>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '');
    s = s.replace(/^\s*\*+\s*/gm, '• ').replace(/^\s*:+\s*/gm, '');
    s = s.replace(/&nbsp;|\u00a0/g, ' ').replace(/&minus;/g, '-').replace(/&times;/g, '×').replace(/&ndash;/g, '–').replace(/&amp;/g, '&').replace(/&#37;/g, '%');
    s = s.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').replace(/ ([.,;:!?)])(?=\s|$)/g, '$1').replace(/\( /g, '(').replace(/ ?\(\s*\)/g, '').replace(/\bthe The\b/g, 'the')
      .replace(/\)(?=[A-Za-z(])/g, ') ').replace(/([a-z%])(?=\(\+)/g, '$1 ');
    s = s.split('\n').filter((l) => !/^(•\s*)?(for more details|see (the )?(notes|pets|details)|main article)\b/i.test(l)).join('\n');
    return s.trim();
  }

  function expand(s, ctx) {
    let out = '', i = 0;
    for (;;) {
      const a = s.indexOf('{{', i);
      if (a < 0) return out + s.slice(i);
      let depth = 0, j = a;
      for (; j < s.length; j++) {
        if (s.startsWith('{{', j)) { depth++; j++; } else if (s.startsWith('}}', j)) { depth--; j++; if (!depth) break; }
      }
      if (depth) return out + s.slice(i, a) + s.slice(a + 2); // unbalanced on the wiki: drop the braces
      out += s.slice(i, a) + template(s.slice(a + 2, j - 1), ctx);
      i = j + 1;
    }
  }

  function template(inner, ctx) {
    const fn = inner.match(/^\s*#(\w+)\s*:([\s\S]*)$/);
    if (fn) return parserFunction(fn[1].toLowerCase(), fn[2], ctx);
    const { name, pos, params } = parts(inner);
    const p = (k) => expand(pos[k] ?? '', ctx).trim();
    const named = (k) => (params[k] == null ? undefined : expand(params[k], ctx).trim());
    const iconOnly = params.icononly?.trim() === 'true';
    const n = name.toLowerCase().replace(/_/g, ' ');
    switch (n) {
      case 'ap': {
        const round = named('round');
        const digits = /^\d+$/.test(round ?? '') ? +round : undefined;
        const vals = rankValues(pos.map((_, k) => p(k)), ctx.ranks ?? 5);
        const shown = vals.map((v) => (isNum(v) ? fmt(v, digits) : v) + (named('key') ?? ''));
        return new Set(shown).size === 1 ? shown[0] : shown.join(' / ');
      }
      case 'pp': case 'pplevel': {
        const named2 = Object.fromEntries(Object.keys(params).map((k) => [k, named(k)]));
        return progression([p(0), p(1)], named2, n === 'pplevel' || !params.type, (v) => text(String(v), ctx));
      }
      case 'fd': { const v = evaluate(p(0)); return isNum(v) ? fmt(v, 3) : p(0); }
      case 'tip': case 'sti': case 'stil': case 'wrtip': {
        if (iconOnly) return '';
        const shown = named('text') ?? (p(1) || p(0).replace(/ \((buff|debuff)\)$/, ''));
        return ctx.markTips ? `\u27e6${p(0).toLowerCase()}\u27e7${shown}` : shown;
      }
      case 'ft': return ` ${p(0)} `; // two wordings of the same thing: the first
      case 'as': case 'sbc': case 'tt': case 'nowrap': case 'sic': case 'ccs': case 'nie': case 'aug': case 'color':
        return n === 'aug' ? p(1) : p(0);
      case 'ii': case 'si': case 'bi': case 'ri': case 'ui': case 'ci': case 'wri':
        return iconOnly ? '' : named('text') ?? (p(1) || p(0));
      case 'iis': case 'uis': case 'cis': case 'ris': case 'sis': case 'nies':
        return `${p(1) || p(0)}'s`;
      case 'ai': return p(2) || (/^[ipqwer]$/i.test(p(0)) ? `${p(1)}'s ${/^[ip]$/i.test(p(0)) ? 'passive' : p(0)}` : p(0).replace(/ \d$/, ''));
      case 'ais': return `${p(2) || p(0).replace(/ \d$/, '')}'s`;
      case 'cai': case 'cais': {
        const k = /^[ip]$/i.test(p(0)) ? 'passive' : p(0);
        return (p(2) || (p(1) ? `${p(1)}'s ${k}` : k)) + (n === 'cais' ? "'s" : '');
      }
      case 'cci': return p(2);
      case 'g': { const v = named('text') ?? p(0); return isNum(evaluate(v)) || /^[\d./ –]+$/.test(v) ? `${v} gold` : v || 'gold'; }
      case 'rd': {
        if (!params.pp) return `${p(0)} (melee) / ${p(1)} (ranged)`;
        // Two progressions, for melee and for ranged champions.
        const type = named('type') ?? 'level';
        const side = (k) => progression([p(k), named('levels') ?? named(`levels${k + 1}`) ?? ''], { type, key: named('key') ?? '', key1: named('key1') ?? '', showtype: 'false' }, true, (v) => text(String(v), ctx));
        return `${side(0)} (melee) / ${side(1)} (ranged)${named('showtype') === 'false' ? '' : ` (based on ${type})`}`;
      }
      case 'dv': return pos.map((_, k) => p(k)).filter(Boolean).join(' / ');
      case 'adaptive': return `${/ to |x/.test(p(0)) ? progression([p(0), ''], { ...(params.pp === 'level' ? {} : { showtype: undefined }) }, true, String) : p(0)} adaptive force`;
      case 'recurring': return p(0);
      case 'rutngt': { const v = evaluate(p(0)); return `${isNum(v) ? fmt(Math.ceil(v / 0.033 - 1e-9) * 0.033, 3) : p(0)} seconds`; } // whole game ticks
      case 'critical damage': return criticalDamage(p, named, ctx);
      case 'ccd': return String(data.champStat(p(0), p(1)) ?? '');
      case 'cid': return String(data.itemStat?.(p(0), p(1)) ?? '');
      case 'degree': case 'degrees': return '°';
      case 'times': return '×';
      case 'divided by': return '÷';
      case 'minus': return '-';
      case 'plus': return '+';
      case 'equals': return '=';
      case 'lc': return p(0).toLowerCase();
      case 'expr': { const v = evaluate(p(0)); return isNum(v) ? fmt(v) : p(0); }
      case 'minutedisplay': { const v = evaluate(p(0)); return `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}`; }
      case 'tip data/control ward': return 'grants sight of the area around it, reveals and disables enemy wards, and reveals stealthed traps and camouflaged champions';
      case 'unique': return p(1) ? `${p(0)}: ${p(1)}` : p(0);
      case 'column': return p(1);
      case 'st': {
        const out = [];
        for (let k = 0; k < pos.length; k += 2) out.push(`${p(k)}: ${p(k + 1)}`);
        return out.join('; ') + '\n';
      }
      case 'bug': case 'pending for test': case 'effect at cast time end': case 'effect at cast time start': case 'anchor': case 'clr':
      case 'ccib': case 'supnote': case 'always quickcast': case 'unit-targeted cancel conditions': case 'sm2': case 'lmb': case 'rmb': case 'note':
        return n === 'ccib' ? p(2) || p(1) : '';
      default: {
        // {{Data Champion/Ability|pst2|param}}: another ability's field
        const d = /^(tip data|data .+)\/.+/i.test(name) && data.page?.(name);
        if (d) return expand(field(d, p(1)) ?? '', ctx);
        const f = name.match(/^(lcfirst|ucfirst):\s*([\s\S]*)$/i);
        if (f) { const v = expand(f[2], ctx); return v && (/^l/i.test(f[1]) ? v[0].toLowerCase() : v[0].toUpperCase()) + v.slice(1); }
        unknown.set(n, (unknown.get(n) ?? 0) + 1);
        return '';
      }
    }
  }

  function parserFunction(fn, body, ctx) {
    const args = splitTop(body);
    const at = (k) => expand(args[k] ?? '', ctx).trim();
    switch (fn) {
      case 'vardefine': ctx.vars.set(at(0), at(1)); return '';
      case 'vardefineecho': ctx.vars.set(at(0), at(1)); return at(1);
      case 'var': return ctx.vars.get(at(0)) ?? '';
      case 'expr': { const v = evaluate(at(0)); return isNum(v) ? fmt(v, 6) : at(0); }
      case 'if': return at(0) ? at(1) : at(2);
      case 'ifeq': return at(0) === at(1) ? at(2) : at(3);
      case 'invoke': return String(data.itemStat?.(at(2).replace(/^item\s*=\s*/, ''), at(3).replace(/^datatype\s*=\s*/, '')) ?? '');
      default: unknown.set('#' + fn, (unknown.get('#' + fn) ?? 0) + 1); return '';
    }
  }

  // {{critical damage|base|bonus}}: a critical strike's damage, and what Infinity Edge adds to it.
  function criticalDamage(p, named, ctx) {
    const ieMod = (evaluate(named('ie') ?? '') || Number(data.itemStat?.('Infinity Edge', 'critdamage')) || 0) / 100;
    const key = named('flat') === 'true' ? '' : '%';
    if (named('critscaling') === 'true') {
      const both = (spec, mul) => { const row = [1, 2].map((x) => evaluate(spec, x, 2) * mul); return `${fmt(row[0])}–${fmt(row[1])}${key}`; };
      return `${both(p(0), 1)} (+ ${both(p(1) || p(0), ieMod)} with Infinity Edge) (based on critical strike chance)`;
    }
    const mod = named('mod') ? evaluate(named('mod')) : 1;
    const main = evaluate(p(0) || '0') * mod - (evaluate(named('base') ?? '0') || 0);
    const ie = evaluate(p(1) || p(0) || '0') * ieMod * mod;
    if (!isNum(main) || !isNum(ie)) return `${text(p(0), ctx)}${key}`;
    if (!main) return `${fmt(ie)}${key} (with Infinity Edge)`;
    return ie ? `${fmt(main)}${key} (+ ${fmt(ie)}${key} with Infinity Edge)` : `${fmt(main)}${key}`;
  }

  return { text, unknown };
}

/** The value of one parameter in an ability/rune data page ("|cooldown = …"), or undefined. */
export function field(wikitext, key) { return fields(wikitext)[key]; }
/** All parameters of the data template in a page. Values keep their wikitext. */
export function fields(wikitext) {
  const src = wikitext.replace(/<!--[\s\S]*?-->/g, '');
  // The page is one big template: "{{{{{1<noinclude>|Ability data</noinclude>}}}|Name|{{{2|}}}|…|key = value … }}".
  const start = src.search(/\{\{\{\{\{1/);
  const body = start < 0 ? src : src.slice(start + 2, src.lastIndexOf('}}'));
  const out = {};
  for (const part of splitTop(body).slice(1)) {
    const m = part.match(/^\s*([\w ]+?)\s*=(?!=)([\s\S]*)$/);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}
/** {{#vardefine}}s written before the data template (they apply to every parameter). */
export const preamble = (wikitext) => {
  const src = wikitext.replace(/<!--[\s\S]*?-->/g, '');
  const start = src.search(/\{\{\{\{\{1/);
  return start > 0 ? src.slice(0, start) : '';
};
