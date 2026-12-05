// Turn detected decisions into PDR drafts, and optionally write them into the ledger.
import { nextNumber, addDecision, supersede, find } from './ledger.js';
import { relatedText } from './detect.js';
import { num, ucfirst } from './util.js';

/** @typedef {import('./detect.js').Candidate} Candidate */
/** @typedef {import('./ledger.js').Ledger} Ledger */

/**
 * @typedef {object} PlannedDraft
 * @property {Candidate} candidate
 * @property {import('./pdr.js').Draft} draft
 * @property {string} file
 * @property {number|null} resolves   proposed decision this one settles (superseded on write)
 */

/**
 * @param {string} s
 */
function sentence(s) {
  const t = ucfirst(s.replace(/\s+/g, ' ').trim().replace(/^(?:final (?:call|decision|answer)|decision|decided|outcome|resolution|agreed(?: in [\w\s]{1,24}?)?|consensus)\s*[:\-–]\s*/i, ''));
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

/**
 * Which candidates become new records. "already recorded" and "reaffirms" are skipped unless all=true.
 * @param {Candidate[]} candidates
 * @param {Ledger} ledger
 * @param {{all?: boolean, date?: string}} [o]
 * @returns {{planned: PlannedDraft[], skipped: {candidate: Candidate, reason: string}[]}}
 */
export function planCapture(candidates, ledger, o = {}) {
  let n = nextNumber(ledger);
  /** @type {PlannedDraft[]} */ const planned = [];
  /** @type {{candidate: Candidate, reason: string}[]} */ const skipped = [];
  for (const c of candidates) {
    if (!o.all && c.related && (c.related.kind === 'recorded' || c.related.kind === 'reaffirms')) {
      skipped.push({ candidate: c, reason: relatedText(c.related) });
      continue;
    }
    const rel = c.related;
    const relEntry = rel ? find(ledger, rel.number) : null;
    const ctx = c.context.map((m) => `> **${m.who}**: ${m.text}`);
    const notes = [];
    if (rel?.kind === 'resolves') notes.push(`This settles proposed decision ${num(rel.number)} (${rel.title}).`);
    if (rel?.kind === 'supersedes') notes.push(`This may change decision ${num(rel.number)} (${rel.title}). If it does, run \`decision-ledger supersede ${rel.number} --by ${n}\`.`);
    notes.push(`Captured by decision-ledger from ${c.source} (confidence ${c.confidence.toFixed(2)}: ${c.signals.join(', ')}).`);
    const draft = {
      number: n,
      title: c.title,
      status: 'accepted',
      date: c.date || o.date || '',
      owner: c.owner === 'Unassigned' ? '' : c.owner,
      deciders: c.deciders,
      tags: relEntry?.tags ?? [],
      supersedes: rel?.kind === 'resolves' ? [rel.number] : [],
      links: c.links,
      source: c.source,
      confidence: c.confidence,
      context: ctx.length ? ctx.join('\n>\n') : '_Add the background: what question forced this decision?_',
      notes,
      options: c.options,
      decision: sentence(c.statement),
    };
    planned.push({ candidate: c, draft, file: `${num(n)}-${draft.title}`, resolves: rel?.kind === 'resolves' ? rel.number : null });
    n++;
  }
  return { planned, skipped };
}

/**
 * Write planned drafts into dir. Proposed decisions they resolve are marked superseded.
 * @param {string} dir
 * @param {PlannedDraft[]} planned
 * @param {{dryRun?: boolean}} [o]
 */
export function writeCapture(dir, planned, o = {}) {
  /** @type {{name: string, content: string}[]} */ const written = [];
  /** @type {string[]} */ const updated = [];
  for (const p of planned) {
    const r = addDecision(dir, p.draft, o);
    written.push({ name: r.name, content: r.content });
    if (p.resolves !== null && !o.dryRun) {
      const s = supersede(dir, p.resolves, p.draft.number);
      updated.push(s.files[0]);
    }
  }
  return { written, updated };
}
