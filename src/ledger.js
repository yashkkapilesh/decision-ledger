// The ledger: a directory of PDR files. Load, summarise, index, add and supersede.
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, basename, resolve, sep } from 'node:path';
import { parsePdr, renderPdr, fileName, updateFrontMatter } from './pdr.js';
import { MAX_FILES, MAX_INPUT_BYTES, daysBetween, isIsoDate, median, mdCell, num, prettyDate } from './util.js';

/** @typedef {import('./pdr.js').Pdr} Pdr */

/**
 * @typedef {object} Ledger
 * @property {string} dir      display path of the ledger directory
 * @property {Pdr[]} entries   sorted by number, then file name
 */

/**
 * Read a text file with a size cap.
 * @param {string} path
 */
export function readText(path) {
  const st = statSync(path);
  if (st.size > MAX_INPUT_BYTES) throw new Error(`${basename(path)} is larger than ${MAX_INPUT_BYTES / 1024 / 1024} MB`);
  return readFileSync(path, 'utf8');
}

/**
 * Load every PDR in a directory (README.md and index files are skipped).
 * @param {string} dir     absolute or cwd-relative directory
 * @param {string} [label] display name for reports
 * @returns {Ledger}
 */
export function loadLedger(dir, label) {
  const abs = resolve(dir);
  if (!existsSync(abs)) return { dir: label ?? dir, entries: [] };
  if (!statSync(abs).isDirectory()) throw new Error(`${dir} is not a directory`);
  const names = readdirSync(abs)
    .filter((n) => n.toLowerCase().endsWith('.md') && !/^(readme|index|template)\b/i.test(n))
    .sort()
    .slice(0, MAX_FILES);
  const shown = (label ?? dir).replace(/\\/g, '/').replace(/\/+$/, '');
  const entries = names.map((n) => parsePdr(readText(join(abs, n)), `${shown}/${n}`));
  return { dir: shown, entries: sortEntries(entries) };
}

/**
 * Build a ledger from in-memory files (tests, MCP).
 * @param {{name: string, text: string}[]} files
 * @param {string} [dir]
 * @returns {Ledger}
 */
export function ledgerFromFiles(files, dir = 'decisions') {
  return { dir, entries: sortEntries(files.map((f) => parsePdr(f.text, `${dir}/${f.name}`))) };
}

/**
 * @param {Pdr[]} entries
 */
function sortEntries(entries) {
  return [...entries].sort((a, b) => (a.number ?? 1e9) - (b.number ?? 1e9) || a.file.localeCompare(b.file));
}

/**
 * Next free decision number.
 * @param {Ledger} ledger
 */
export function nextNumber(ledger) {
  return Math.max(0, ...ledger.entries.map((e) => Math.max(e.number ?? 0, e.fileNumber ?? 0))) + 1;
}

/**
 * @param {Ledger} ledger
 * @param {number} n
 */
export function find(ledger, n) {
  return ledger.entries.find((e) => e.number === n) ?? null;
}

/**
 * The status a reader should see: "superseded" wins when a later entry supersedes this one.
 * @param {Ledger} ledger
 * @param {Pdr} e
 */
export function effectiveStatus(ledger, e) {
  if (e.status === 'superseded' || e.supersededBy) return 'superseded';
  if (ledger.entries.some((x) => x !== e && x.supersedes.includes(/** @type {number} */ (e.number)))) return 'superseded';
  return e.status || 'unknown';
}

/**
 * Number of the entry that replaced e, if known.
 * @param {Ledger} ledger
 * @param {Pdr} e
 */
export function successorOf(ledger, e) {
  if (e.supersededBy) return e.supersededBy;
  const later = ledger.entries.find((x) => x !== e && e.number !== null && x.supersedes.includes(e.number));
  return later?.number ?? null;
}

/**
 * @typedef {object} Reversal
 * @property {Pdr} from
 * @property {Pdr} to
 * @property {number|null} days  lifespan of the reversed decision
 */

/**
 * Every supersession pair with the reversed decision's lifespan.
 * @param {Ledger} ledger
 * @returns {Reversal[]}
 */
export function reversals(ledger) {
  /** @type {Reversal[]} */ const out = [];
  for (const e of ledger.entries) {
    const s = successorOf(ledger, e);
    if (s === null) continue;
    const to = find(ledger, s);
    if (!to) continue;
    out.push({ from: e, to, days: isIsoDate(e.date) && isIsoDate(to.date) ? daysBetween(e.date, to.date) : null });
  }
  return out;
}

/**
 * @typedef {object} Summary
 * @property {number} total
 * @property {number} inForce      accepted and not superseded
 * @property {number} superseded
 * @property {number} proposed
 * @property {number} rejected
 * @property {number} deprecated
 * @property {string} first        earliest date
 * @property {string} last         latest date
 * @property {number} medianLifespan  median days a reversed decision stood
 * @property {Record<string, number>} byOwner  in-force decisions per owner
 */

/**
 * @param {Ledger} ledger
 * @returns {Summary}
 */
export function summarise(ledger) {
  const st = ledger.entries.map((e) => effectiveStatus(ledger, e));
  const count = (/** @type {string} */ s) => st.filter((x) => x === s).length;
  const dates = ledger.entries.map((e) => e.date).filter(isIsoDate).sort();
  /** @type {Record<string, number>} */ const byOwner = {};
  ledger.entries.forEach((e, i) => {
    if (st[i] !== 'accepted') return;
    const o = e.owner || 'Unassigned';
    byOwner[o] = (byOwner[o] ?? 0) + 1;
  });
  const life = reversals(ledger).map((r) => r.days).filter((d) => d !== null);
  return {
    total: ledger.entries.length,
    inForce: count('accepted'),
    superseded: count('superseded'),
    proposed: count('proposed'),
    rejected: count('rejected'),
    deprecated: count('deprecated'),
    first: dates[0] ?? '',
    last: dates[dates.length - 1] ?? '',
    medianLifespan: median(/** @type {number[]} */ (life)),
    byOwner,
  };
}

/** Status words for people. */
export const STATUS_LABEL = /** @type {Record<string,string>} */ ({ accepted: 'In force', superseded: 'Superseded', proposed: 'Proposed', rejected: 'Rejected', deprecated: 'Deprecated', invalid: 'Unknown status', unknown: 'No status' });

/**
 * Human status line for one entry ("Superseded by 0013").
 * @param {Ledger} ledger
 * @param {Pdr} e
 */
export function statusText(ledger, e) {
  const st = effectiveStatus(ledger, e);
  if (st === 'superseded') {
    const s = successorOf(ledger, e);
    return s ? `Superseded by ${num(s)}` : 'Superseded';
  }
  return STATUS_LABEL[st] ?? st;
}

/**
 * Markdown index (decisions/README.md).
 * @param {Ledger} ledger
 */
export function indexMarkdown(ledger) {
  const s = summarise(ledger);
  const rows = ledger.entries.map((e) => {
    const name = e.file.split('/').pop();
    const st = statusText(ledger, e);
    const title = effectiveStatus(ledger, e) === 'superseded' ? `~~${mdCell(e.title)}~~` : mdCell(e.title);
    return `| ${e.number === null ? '?' : num(e.number)} | ${mdCell(e.date)} | [${title}](${name}) | ${mdCell(e.owner || 'Unassigned')} | ${mdCell(st)} |`;
  });
  return `# Decision ledger

<!-- Generated by decision-ledger index. Edit the decision files, then run it again. -->

${s.total} decisions recorded${s.first ? ` between ${prettyDate(s.first)} and ${prettyDate(s.last)}` : ''}: ${s.inForce} in force, ${s.superseded} superseded, ${s.proposed} proposed, ${s.rejected} rejected${s.deprecated ? `, ${s.deprecated} deprecated` : ''}.

| No. | Date | Decision | Owner | Status |
| --- | --- | --- | --- | --- |
${rows.join('\n')}
`;
}

/**
 * Confine a path to a root directory.
 * @param {string} root
 * @param {string} p
 */
export function confined(root, p) {
  const r = resolve(root);
  const abs = resolve(r, p);
  if (abs !== r && !abs.startsWith(r + sep)) throw new Error(`Path outside ${root} is not allowed: ${p}`);
  return abs;
}

/**
 * Write a new decision file into dir. Returns its path.
 * @param {string} dir absolute directory
 * @param {import('./pdr.js').Draft} draft
 * @param {{dryRun?: boolean}} [o]
 */
export function addDecision(dir, draft, o = {}) {
  const name = fileName(draft.number, draft.title);
  const path = confined(dir, name);
  const content = renderPdr(draft);
  if (!o.dryRun) {
    if (existsSync(path)) throw new Error(`${name} already exists`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path, content);
  }
  return { name, path, content };
}

/**
 * Mark decision `oldN` as superseded by `newN`, updating both files.
 * @param {string} dir absolute directory
 * @param {number} oldN
 * @param {number} newN
 * @param {{dryRun?: boolean}} [o]
 */
export function supersede(dir, oldN, newN, o = {}) {
  if (oldN === newN) throw new Error('A decision cannot supersede itself');
  const ledger = loadLedger(dir);
  const a = find(ledger, oldN);
  const b = find(ledger, newN);
  if (!a) throw new Error(`No decision ${num(oldN)} in ${dir}`);
  if (!b) throw new Error(`No decision ${num(newN)} in ${dir}`);
  const aName = a.file.split('/').pop() ?? '';
  const bName = b.file.split('/').pop() ?? '';
  const aText = updateFrontMatter(a.text, { status: 'superseded', superseded_by: newN });
  const bText = updateFrontMatter(b.text, { supersedes: [...new Set([...b.supersedes, oldN])].sort((x, y) => x - y) });
  if (!o.dryRun) {
    writeFileSync(confined(dir, aName), aText);
    writeFileSync(confined(dir, bName), bText);
  }
  return { files: [aName, bName], old: a, replacement: b };
}
