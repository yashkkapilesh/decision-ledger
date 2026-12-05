// The report model shared by every renderer: ledger rows, summary, reversals, lint and detection.
import { summarise, reversals, effectiveStatus, statusText, successorOf } from './ledger.js';
import { relatedText } from './detect.js';
import { daysBetween, isIsoDate, num, pl, prettyDate } from './util.js';

/** @typedef {import('./ledger.js').Ledger} Ledger */
/** @typedef {ReturnType<import('./lint.js').lint>} LintResult */
/** @typedef {ReturnType<import('./detect.js').detect>} Detection */

/**
 * @typedef {object} Row
 * @property {'entry'|'draft'} kind
 * @property {string} no           "0013" or "" for drafts
 * @property {string} date         YYYY-MM-DD
 * @property {string} title
 * @property {string} owner
 * @property {string} status       effective status, or 'draft'
 * @property {string} statusText   "Superseded by 0013", "In force", "Draft"
 * @property {string} short        short status for tight spaces ("In force", "By 0013")
 * @property {boolean} struck      drawn struck through (superseded)
 * @property {number} problems     lint findings on this entry
 * @property {string} note         extra note (age of a proposal, draft relation)
 * @property {string} file
 */

/**
 * @typedef {object} Report
 * @property {string} project
 * @property {string} dir
 * @property {string} today
 * @property {ReturnType<typeof summarise>} summary
 * @property {Row[]} rows
 * @property {ReturnType<typeof reversals>} reversals
 * @property {LintResult} lint
 * @property {Detection|null} detection
 * @property {number} unrecorded   detected decisions not yet in the ledger
 * @property {string} finding
 * @property {string} ledgerLine   "9 decisions in force, 3 reversed"
 * @property {string} lede
 * @property {{value: string, label: string}[]} figures
 */

/**
 * @param {Ledger} ledger
 * @param {{lint: LintResult, detection?: Detection|null, today: string, project?: string}} o
 * @returns {Report}
 */
export function buildReport(ledger, o) {
  const s = summarise(ledger);
  const byFile = new Map();
  for (const f of o.lint.findings) byFile.set(f.file, (byFile.get(f.file) ?? 0) + 1);
  /** @type {Row[]} */ const rows = ledger.entries.map((e) => {
    const st = effectiveStatus(ledger, e);
    const succ = st === 'superseded' ? successorOf(ledger, e) : null;
    const age = st === 'proposed' && isIsoDate(e.date) ? daysBetween(e.date, o.today) : null;
    return {
      kind: 'entry',
      no: e.number === null ? '' : num(e.number),
      date: e.date,
      title: e.title || e.file.split('/').pop() || '',
      owner: e.owner || 'Unassigned',
      status: st,
      statusText: statusText(ledger, e),
      short: st === 'superseded' ? (succ ? `By ${num(succ)}` : 'Superseded') : statusText(ledger, e),
      struck: st === 'superseded',
      problems: byFile.get(e.file) ?? 0,
      note: age !== null && age > 0 ? `${age} ${pl(age, 'day')} open` : '',
      file: e.file,
    };
  });
  const det = o.detection ?? null;
  const fresh = det ? det.candidates.filter((c) => !c.related || (c.related.kind !== 'recorded' && c.related.kind !== 'reaffirms')) : [];
  for (const c of fresh) {
    rows.push({ kind: 'draft', no: '', date: c.date, title: c.title, owner: c.owner, status: 'draft', statusText: 'Not recorded', short: 'Not recorded', struck: false, problems: 0, note: relatedText(c.related), file: c.source });
  }
  const project = o.project || 'this product';
  const ledgerLine = `${s.inForce} ${pl(s.inForce, 'decision')} in force, ${s.superseded ? `${s.superseded} reversed` : 'none reversed'}`;
  const where = det?.kind === 'slack' ? 'Slack' : 'the meeting notes';
  const span = s.first ? ` since ${prettyDate(s.first, { year: s.first.slice(0, 4) !== s.last.slice(0, 4) })}` : '';
  const finding = det && fresh.length ? `${fresh.length} ${pl(fresh.length, 'decision')} never left ${det.kind === 'slack' ? 'Slack' : 'the meeting notes'}` : ledgerLine;
  const parts = [];
  if (!s.total) parts.push('No decisions recorded yet.');
  else if (det && fresh.length) parts.push(`The ledger holds ${s.total} ${pl(s.total, 'decision')}${span}: ${s.inForce} in force, ${s.superseded} reversed${s.superseded ? ` after ${s.medianLifespan} ${pl(s.medianLifespan, 'day')}${s.superseded > 2 ? ' on the median' : ''}` : ''}.`);
  else {
    parts.push(`${s.total} ${pl(s.total, 'decision')} recorded${s.first ? ` between ${prettyDate(s.first, { year: s.first.slice(0, 4) !== s.last.slice(0, 4) })} and ${prettyDate(s.last)}` : ''}.`);
    if (s.superseded) parts.push(`A reversed decision stood for ${s.medianLifespan} ${pl(s.medianLifespan, 'day')}${s.superseded > 2 ? ' on the median' : ''}.`);
  }
  if (det && fresh.length) parts.push(`${fresh.length} more ${pl(fresh.length, 'was', 'were')} made in ${where} and never written down. Each one is drafted below, ready to file.`);
  else if (s.proposed) parts.push(`${s.proposed} ${pl(s.proposed, 'proposal is', 'proposals are')} still waiting for a call.`);
  const dirty = o.lint.total - o.lint.clean;
  /** @type {{value: string, label: string}[]} */ const figures = [
    { value: String(s.inForce), label: 'in force' },
    { value: String(s.superseded), label: 'reversed' },
    { value: String(s.proposed), label: 'awaiting a call' },
  ];
  if (det) figures.push({ value: String(fresh.length), label: `found in ${det.kind === 'slack' ? 'Slack' : 'notes'}, not recorded` });
  figures.push({ value: String(dirty), label: `${pl(dirty, 'entry', 'entries')} flagged` });
  return { project, dir: ledger.dir, today: o.today, summary: s, rows, reversals: reversals(ledger), lint: o.lint, detection: det, unrecorded: fresh.length, finding, ledgerLine, lede: parts.join(' '), figures };
}
