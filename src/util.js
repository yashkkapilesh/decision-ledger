// Small shared helpers. No dependencies.

/** Maximum size of any single input file we accept (bytes). Inputs are untrusted. */
export const MAX_INPUT_BYTES = 5 * 1024 * 1024;
/** Maximum number of files read from one directory. */
export const MAX_FILES = 2000;

/**
 * Escape text for HTML/SVG/XML output.
 * @param {unknown} s
 * @returns {string}
 */
export function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Make text safe to embed in a Markdown table cell or line.
 * @param {unknown} s
 */
export function mdCell(s) {
  return String(s ?? '')
    .replace(/\s+/g, ' ')
    .replace(/\|/g, '\\|')
    .replace(/<(?=[a-zA-Z!/?])/g, '&lt;')
    .trim();
}

/**
 * kebab-case slug, ASCII only.
 * @param {string} text
 * @param {number} [max]
 */
export function slugify(text, max = 56) {
  const s = String(text)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (s.length <= max) return s || 'decision';
  const cut = s.slice(0, max);
  const i = cut.lastIndexOf('-');
  return (i > 12 ? cut.slice(0, i) : cut).replace(/-+$/, '');
}

/**
 * Zero-padded decision number.
 * @param {number} n
 */
export function num(n) {
  return String(n).padStart(4, '0');
}

/** Words ignored when comparing text. */
const STOP = new Set(
  'a an the and or of to in on for with by from at as is are be been being it its this that these those we will shall must should can could may might would our us i you they them he she not no so than then into via per each any all just let lets go going went only decided decide decision agreed agree final call'.split(' '),
);

/**
 * Tiny suffix stemmer (good enough for matching, not linguistics).
 * @param {string} w
 */
export function stem(w) {
  let s = w.replace(/ies$/, 'y');
  s = s.replace(/(?<=[a-z]{3})(ing|ed|es|s)$/, '');
  s = s.replace(/(?<=[a-z]{3})e$/, '');
  return s;
}

/**
 * Content tokens: lowercase, stopwords removed, stemmed.
 * @param {string} text
 * @returns {string[]}
 */
export function tokens(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map(stem);
}

/**
 * Overlap coefficient between token sets (share of the smaller set found in the larger).
 * @param {string} a
 * @param {string} b
 */
export function overlap(a, b) {
  const A = new Set(tokens(a));
  const B = new Set(tokens(b));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const t of A) if (B.has(t)) inter++;
  return inter / Math.min(A.size, B.size);
}

/**
 * Is this a valid calendar date in YYYY-MM-DD form?
 * @param {unknown} s
 */
export function isIsoDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/**
 * Whole days from a to b (YYYY-MM-DD).
 * @param {string} a
 * @param {string} b
 */
export function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

/**
 * Today's date as YYYY-MM-DD; DECISION_LEDGER_TODAY pins it for reproducible output.
 * @param {Record<string, string|undefined>} [env]
 */
export function today(env = process.env) {
  const fixed = env.DECISION_LEDGER_TODAY;
  if (fixed && isIsoDate(fixed)) return fixed;
  return new Date().toISOString().slice(0, 10);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * "3 Nov 2026" from YYYY-MM-DD.
 * @param {string} iso
 * @param {{year?: boolean}} [o]
 */
export function prettyDate(iso, o = {}) {
  if (!isIsoDate(iso)) return String(iso ?? '');
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${o.year === false ? '' : ` ${y}`}`;
}

/**
 * Plural helper.
 * @param {number} n
 * @param {string} one
 * @param {string} [many]
 */
export function pl(n, one, many) {
  return n === 1 ? one : (many ?? `${one}s`);
}

/**
 * Upper-case first char.
 * @param {string} s
 */
export function ucfirst(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/**
 * Median of a list of numbers (0 for an empty list).
 * @param {number[]} xs
 */
export function median(xs) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}
