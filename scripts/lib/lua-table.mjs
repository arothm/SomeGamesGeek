// Parses the Lua table literals that wiki data modules return ("return { ["Ahri"] = { ... } }")
// into plain JS values. Supports strings ("", '', [[ ]]), numbers, booleans, nil, nested tables,
// [key] = v, name = v, positional items and -- / --[[ ]] comments. Tables with only positional
// items become arrays; anything else becomes an object.

export function parseLuaTable(src) {
  let i = 0;
  const n = src.length;
  const fail = (msg) => { throw new Error(`${msg} at ${i}: ${JSON.stringify(src.slice(i, i + 60))}`); };

  function skip() {
    for (;;) {
      while (i < n && /\s/.test(src[i])) i++;
      if (src.startsWith('--', i)) {
        const long = /^--\[(=*)\[/.exec(src.slice(i, i + 10));
        if (long) {
          const close = ']' + long[1] + ']';
          const end = src.indexOf(close, i);
          i = end < 0 ? n : end + close.length;
        } else {
          const end = src.indexOf('\n', i);
          i = end < 0 ? n : end + 1;
        }
        continue;
      }
      break;
    }
  }

  function str() {
    const q = src[i++];
    let out = '';
    while (i < n && src[i] !== q) {
      if (src[i] === '\\') {
        const c = src[i + 1];
        out += c === 'n' ? '\n' : c === 't' ? '\t' : c === '\n' ? '\n' : c;
        i += 2;
      } else out += src[i++];
    }
    i++;
    return out;
  }

  function longStr() {
    const m = /^\[(=*)\[/.exec(src.slice(i, i + 10));
    const close = ']' + m[1] + ']';
    const start = i + m[0].length;
    const end = src.indexOf(close, start);
    i = end + close.length;
    return src.slice(start, end).replace(/^\n/, '');
  }

  function value() {
    skip();
    const c = src[i];
    if (c === '{') return table();
    if (c === '"' || c === "'") return str();
    if (c === '[' && /^\[=*\[/.test(src.slice(i, i + 10))) return longStr();
    if (c === '-' || /[0-9.]/.test(c)) {
      // A number, or simple arithmetic on numbers ("2.5+1150/17") as some data modules use.
      const m = /^-?(0x[0-9a-f]+|\d*\.?\d+(e[+-]?\d+)?)(\s*[-+*/]\s*\(?\s*-?\d*\.?\d+\s*\)?)*/i.exec(src.slice(i, i + 80));
      if (!m) fail('bad number');
      i += m[0].length;
      if (/^-?[\d.]+(e[+-]?\d+)?$|^-?0x/i.test(m[0])) return Number(m[0]);
      return Function(`"use strict";return (${m[0]})`)(); // digits and + - * / ( ) only
    }
    const w = /^[A-Za-z_]\w*/.exec(src.slice(i, i + 40));
    if (w) {
      i += w[0].length;
      if (w[0] === 'true') return true;
      if (w[0] === 'false') return false;
      if (w[0] === 'nil') return null;
      fail('unexpected identifier ' + w[0]);
    }
    fail('unexpected value');
  }

  function table() {
    i++; // {
    const arr = [];
    const obj = {};
    let keyed = false;
    for (;;) {
      skip();
      if (src[i] === '}') { i++; break; }
      let key;
      if (src[i] === '[' && !/^\[=*\[/.test(src.slice(i, i + 10))) {
        i++;
        key = value();
        skip();
        if (src[i] !== ']') fail('expected ]');
        i++;
        skip();
        if (src[i] !== '=') fail('expected =');
        i++;
      } else {
        const m = /^([A-Za-z_]\w*)\s*=(?!=)/.exec(src.slice(i, i + 80));
        if (m) { key = m[1]; i += m[0].length; }
      }
      const v = value();
      if (key === undefined) arr.push(v);
      else if (typeof key === 'number' && Number.isInteger(key) && key >= 1) {
        arr[key - 1] = v;
      } else { keyed = true; obj[key] = v; }
      skip();
      if (src[i] === ',' || src[i] === ';') i++;
    }
    if (!keyed) return arr;
    arr.forEach((v, k) => { if (v !== undefined) obj[k + 1] = v; });
    return obj;
  }

  const r = src.indexOf('return');
  if (r < 0) fail('no return');
  i = r + 6;
  return value();
}
