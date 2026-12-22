// Text helpers for scripts/fetch-lol.mjs: cleaning the official markup, and reading amounts and crowd control
// out of rendered ability texts.
import { evaluate } from './lol-wikitext.mjs';

export const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['.]/g, '').replace(/&/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The game client's markup → plain text. */
export const plain = (html = '') => html
  .replace(/<i>'[\s\S]*?<\/i>\s*$/, '').replace(/<i>May you[\s\S]*?<\/i>\s*$/, '') // flavour quotes
  .replace(/\[([^\]|]+?) Melee \|\| ([^\]|]+?) Ranged\]/g, '$1 (melee) / $2 (ranged)').replace(/\[(\d[^\]]*)\]/g, '$1')
  .replace(/<li>/gi, '\n• ').replace(/<br\s*\/?>|<hr\s*\/?>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '')
  .replace(/%i:\w+%\s*/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/(\d) ?- ?(?=\d)/g, '$1–')
  .replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').replace(/ ([.,])(?=\s|$)/g, '$1').trim();

/** Markup or an unfilled value that must not reach the site. */
export const TOKEN = /\{\{|\}\}|\{\||@[^@\s]+@|\[\[|\]\]|<\/?[a-z]+[^>]*>|%i:|'''|\bundefined\b|\bNaN\b|[\u27e6\u27e7]/;

/** "12 / 10 / 8" → [12, 10, 8]; anything else → null. */
export const numbers = (s) => {
  const v = s.split(' / ').map((x) => evaluate(x));
  return v.every(Number.isFinite) ? v : null;
};

/** "40 / 65 / 90 (+ 50% AP) of target's maximum health" → its base values and ratios. */
export function amount(label, text) {
  const out = { label, text, base: null, ratios: [] };
  let m = text.match(/^(\d[\d.]*(?: \/ \d[\d.]*)*)(%?)(?![\d.–])/);
  if (m) {
    out.base = numbers(m[1]);
    if (m[2]) out.percent = true;
  } else if ((m = text.match(/^(\d[\d.]*)–(\d[\d.]*)(%?) \(based on level\)/))) {
    out.base = [+m[1], +m[2]];
    out.byLevel = true;
    if (m[3]) out.percent = true;
  }
  // Top-level "(+ …)" groups are the ratios; what is left says what a percentage is of.
  const rest = m ? text.slice(m[0].length) : text;
  const groups = [];
  let depth = 0, start = 0, left = '';
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '(' && depth++ === 0) start = i;
    else if (rest[i] === ')' && --depth === 0) groups.push(rest.slice(start + 1, i));
    else if (depth <= 0) left += rest[i];
  }
  for (const g of groups) {
    const r = g.match(/^\+ (\d[\d.]*(?: \/ \d[\d.]*)*)(%?) (.+)$/);
    if (r) out.ratios.push({ stat: r[3], values: numbers(r[1]), ...(r[2] ? { percent: true } : {}) });
  }
  const of = left.replace(/\s+/g, ' ').trim().replace(/^of (the )?/, '');
  if (of) out.of = of;
  return out;
}

/** Linked crowd control keywords → the site's tags. */
const CC = {
  airborne: 'knockup', stun: 'stun', root: 'root', snare: 'root', slow: 'slow', charm: 'charm', fear: 'fear', flee: 'fear', taunt: 'taunt', berserk: 'berserk',
  silence: 'silence', suppression: 'suppression', suppress: 'suppression', ground: 'grounded', grounded: 'grounded', blind: 'blind', disarm: 'disarm',
  polymorph: 'polymorph', sleep: 'sleep', drowsy: 'drowsy', nearsight: 'nearsight', nearsighted: 'nearsight', cripple: 'cripple', 'knock down': 'knockdown',
};
// Sentences that mention crowd control without the ability causing it.
const NOT_CAUSED = /\bany (immobilizing|form of)|\bends? prematurely(?! and [A-Z])|\bcancel|ends [^.]* immediately|cooldown if|\bbecomes? immobilized|cannot (dash|be taken|be cast|remain|select|perform|enter|be displaced)|will not |unable to cast|will lose|even while|interrupted (if|by)|be interrupted|not displaced/i;
// Being immune to crowd control or cleansing it, inside a sentence that may cause some too.
const PROTECTION = /(?:\b(?:with|gain\w*|grant\w*|becom\w+|and is|while) )?(?:[^\s,.;]+ ){0,3}[^\s,.;]*\bimmun\w+(?: to [^,.;]*)?|\bcleans\w+ (?:(?! and [^\s,.;]+s\b)[^,.;])*|\bremov\w+ all [^,.;]*/gi;
const VERBS = [
  ['stun', /\bstun(s|ning)\b/i], ['root', /\broot(s|ing)\b/i], ['slow', /\bslow(s|ing) (them|enem|all|nearby|the target)/i], ['fear', /\bfear(s|ing)\b/i], ['charm', /\bcharm(s|ing)\b/i],
  ['taunt', /\btaunt(s|ing)\b/i], ['silence', /\bsilenc(es|ing)\b/i], ['knockup', /\bknock(s|ing) (\w+ )?(\w+ )?(up|back|aside|away)\b/i],
];
/** Where the text reads as if the ability did something to enemies that it does to its caster, or only reacts to. */
const EXCEPTIONS = { 'Alistar P': [], "Kai'Sa P": [], 'Kalista R': ['knockup'], 'Master Yi R': [], 'Nunu & Willump Q': [], 'Ornn P': ['knockup'], 'Ryze R': [], 'Taliyah R': ['knockup'], 'Teemo P': [] };
/**
 * The crowd control an ability causes, from the keywords (marked \u27e6like this\u27e7) and verbs in its description.
 * `log` gets every sentence looked at, with + or - for whether it counted.
 */
export function crowdControl(marked, champ, key, name, log) {
  const fixed = EXCEPTIONS[`${champ} ${key}`];
  if (fixed) return fixed;
  const found = new Set();
  // "Blitzcrank is slowed": the caster, not an enemy.
  const onSelf = new RegExp(`(^|[ ,])(${champ.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|he|she|it) (is|will( also)? be|becomes?) (\\w+ and )?(slowed|grounded|rooted|stunned|silenced|disarmed)`, 'i');
  const strip = (s) => s.replace(/\u27e6[^\u27e7]*\u27e7/g, '');
  for (const sentence of marked.join('\n').split(/(?<=[.;])\s+|\n/)) {
    const kept = (/immun|cleans|remov/i.test(sentence) ? sentence.replace(PROTECTION, '') : sentence)
      .replace(/\b(that|who) are [^,.;]*?(?= (are|is) )/g, ''); // "Enemies that are immobilized are also …"
    const keys = new Set([...kept.matchAll(/\u27e6([^\u27e7]+)\u27e7/g)].map((m) => CC[m[1]] ?? CC[m[1].replace(/s$/, '')]).filter(Boolean));
    for (const [k, re] of VERBS) if (re.test(strip(kept))) keys.add(k);
    if (/disrupt/i.test(kept) && !/silenc/i.test(strip(kept))) keys.delete('silence'); // only stops channels
    if (!keys.size) { if (/\u27e6(slow|stun|root|airborne|silence|fear)s?\u27e7/.test(sentence)) log.push(`- ${champ} ${key} ${name}: :: ${strip(sentence)}`); continue; }
    const shown = strip(sentence);
    const caused = !NOT_CAUSED.test(shown) && !onSelf.test(shown);
    log.push(`${caused ? '+' : '-'} ${champ} ${key} ${name}: ${[...keys].join(',')} :: ${shown}`);
    if (caused) keys.forEach((k) => found.add(k));
  }
  return [...found];
}
