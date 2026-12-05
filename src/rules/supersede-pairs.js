import { find } from '../ledger.js';
import { num } from '../util.js';

/** @type {import('./types.js').Rule} */
export default {
  id: 'PDR010',
  name: 'supersede-pairs',
  title: 'Both sides of a reversal agree',
  severity: 'error',
  description: 'A superseded decision names its successor, and the successor lists it under supersedes.',
  check(p, ctx) {
    /** @type {import('./types.js').Problem[]} */ const out = [];
    const n = p.number;
    if (n === null) return out;
    const by = ctx.ledger.entries.filter((e) => e !== p && e.supersedes.includes(n));
    if (p.status === 'superseded' && p.supersededBy === null) {
      out.push(by.length
        ? { message: `Marked superseded, but superseded_by is empty (${num(/** @type {number} */ (by[0].number))} says it replaces this one).`, fix: `Add superseded_by: ${by[0].number}, or run decision-ledger supersede ${n} --by ${by[0].number}.`, line: p.keyLines.status }
        : { message: 'Marked superseded, but nothing says which decision replaced it.', fix: 'Add superseded_by: with the newer decision number.', line: p.keyLines.status });
    }
    if (by.length && p.status && p.status !== 'superseded') out.push({ message: `${num(/** @type {number} */ (by[0].number))} supersedes this decision, but its status is still "${p.status}".`, fix: `Run decision-ledger supersede ${n} --by ${by[0].number}.`, line: p.keyLines.status });
    if (p.supersededBy !== null) {
      const succ = find(ctx.ledger, p.supersededBy);
      if (succ && !succ.supersedes.includes(n)) out.push({ message: `superseded_by ${num(p.supersededBy)}, but ${num(p.supersededBy)} does not list ${num(n)} under supersedes.`, fix: `Add ${n} to supersedes in ${succ.file.split('/').pop()}.`, line: p.keyLines.superseded_by });
    }
    return out;
  },
};
