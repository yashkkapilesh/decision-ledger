import { daysBetween, isIsoDate } from '../util.js';

/** @type {import('./types.js').Rule} */
export default {
  id: 'PDR011',
  name: 'stale-proposal',
  title: 'No stale proposals',
  severity: 'warning',
  description: 'A proposed decision older than the stale limit (30 days by default) still needs a call.',
  check(p, ctx) {
    if (p.status !== 'proposed' || !isIsoDate(p.date)) return [];
    const age = daysBetween(p.date, ctx.today);
    if (age <= ctx.config.staleDays) return [];
    return [{ message: `Proposed ${age} days ago and still waiting for a call.`, fix: 'Decide it (accepted or rejected), or say in the record what is blocking it.', line: p.keyLines.status }];
  },
};
