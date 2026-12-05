import { isIsoDate } from '../util.js';

/** @type {import('./types.js').Rule} */
export default {
  id: 'PDR004',
  name: 'date',
  title: 'Valid date',
  severity: 'error',
  description: 'The date is a real calendar date in YYYY-MM-DD form and not in the future.',
  check(p, ctx) {
    if (!p.date) return [];
    if (!isIsoDate(p.date)) return [{ message: `"${p.date}" is not a YYYY-MM-DD date.`, fix: 'Write the day the decision was made, e.g. 2026-11-03.', line: p.keyLines.date }];
    if (p.date > ctx.today) return [{ message: `Dated ${p.date}, which is after ${ctx.today}.`, fix: 'Record the day the decision was made, not a target date.', line: p.keyLines.date }];
    return [];
  },
};
