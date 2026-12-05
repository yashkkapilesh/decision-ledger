import { find } from '../ledger.js';
import { num } from '../util.js';

/** @type {import('./types.js').Rule} */
export default {
  id: 'PDR009',
  name: 'supersede-links',
  title: 'Supersede links resolve',
  severity: 'error',
  description: 'The supersedes and superseded_by fields point at decisions that exist.',
  check(p, ctx) {
    /** @type {import('./types.js').Problem[]} */ const out = [];
    for (const n of p.supersedes) if (!find(ctx.ledger, n)) out.push({ message: `supersedes ${num(n)}, which is not in the ledger.`, fix: 'Fix the number, or restore the missing decision file.', line: p.keyLines.supersedes });
    if (p.supersededBy !== null && !find(ctx.ledger, p.supersededBy)) out.push({ message: `superseded_by ${num(p.supersededBy)}, which is not in the ledger.`, fix: 'Fix the number, or add the newer decision.', line: p.keyLines.superseded_by });
    return out;
  },
};
