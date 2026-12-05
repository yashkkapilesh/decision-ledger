// Ranked full-text search over a ledger (BM25 over title, decision and body). Deterministic.
import { tokens } from './util.js';
import { effectiveStatus } from './ledger.js';

/** @typedef {import('./ledger.js').Ledger} Ledger */
/** @typedef {import('./pdr.js').Pdr} Pdr */

/**
 * @typedef {object} Hit
 * @property {Pdr} pdr
 * @property {number} score
 * @property {string} snippet
 * @property {string} status   effective status
 */

/**
 * @param {Ledger} ledger
 * @param {string} query
 * @param {{status?: string, tag?: string, limit?: number}} [o]
 * @returns {Hit[]}
 */
export function search(ledger, query, o = {}) {
  const q = [...new Set(tokens(query))];
  const docs = ledger.entries.map((p) => {
    const fields = [
      [tokens(p.title), 3],
      [tokens(p.decision), 2],
      [tokens(`${p.tags.join(' ')} ${p.owner} ${p.links.join(' ')}`), 1.5],
      [tokens(p.body), 1],
    ];
    /** @type {Map<string, number>} */ const tf = new Map();
    let len = 0;
    for (const [toks, w] of /** @type {[string[], number][]} */ (fields)) {
      for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + w);
      len += toks.length;
    }
    return { p, tf, len };
  });
  const N = docs.length || 1;
  const avg = docs.reduce((a, d) => a + d.len, 0) / N || 1;
  const df = (/** @type {string} */ t) => docs.filter((d) => d.tf.has(t)).length;
  const idf = new Map(q.map((t) => [t, Math.log(1 + (N - df(t) + 0.5) / (df(t) + 0.5))]));
  const k1 = 1.2;
  const b = 0.75;
  /** @type {Hit[]} */ const hits = [];
  for (const d of docs) {
    const status = effectiveStatus(ledger, d.p);
    if (o.status && status !== o.status && !(o.status === 'in-force' && status === 'accepted')) continue;
    if (o.tag && !d.p.tags.map((t) => t.toLowerCase()).includes(o.tag.toLowerCase())) continue;
    let score = 0;
    for (const t of q) {
      const f = d.tf.get(t) ?? 0;
      if (!f) continue;
      score += (/** @type {number} */ (idf.get(t)) * (f * (k1 + 1))) / (f + k1 * (1 - b + (b * d.len) / avg));
    }
    if (/^\d+$/.test(query.trim()) && d.p.number === Number(query.trim())) score += 100;
    if (q.length && score <= 0) continue;
    hits.push({ pdr: d.p, score: Math.round(score * 1000) / 1000, snippet: snippet(d.p, q), status });
  }
  return hits.sort((a, c) => c.score - a.score || (a.pdr.number ?? 0) - (c.pdr.number ?? 0)).slice(0, o.limit ?? 10);
}

/**
 * The sentence that best matches the query.
 * @param {Pdr} p
 * @param {string[]} q
 */
function snippet(p, q) {
  const parts = `${p.decision} ${p.sections.context?.text ?? ''} ${p.sections.consequences?.text ?? ''}`
    .replace(/[#>*_]/g, '')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  let best = parts[0] ?? '';
  let n = 0;
  for (const s of parts) {
    const k = tokens(s).filter((t) => q.includes(t)).length;
    if (k > n) {
      n = k;
      best = s;
    }
  }
  return best.length > 160 ? `${best.slice(0, 157).replace(/\s+\S*$/, '')}…` : best;
}
