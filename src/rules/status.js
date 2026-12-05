import { STATUSES } from '../pdr.js';

/** @type {import('./types.js').Rule} */
export default {
  id: 'PDR003',
  name: 'status',
  title: 'Known status',
  severity: 'error',
  description: `status is one of ${STATUSES.join(', ')}.`,
  check(p) {
    if (p.status !== 'invalid') return [];
    return [{ message: `Unknown status "${p.rawStatus}".`, fix: `Use one of: ${STATUSES.join(', ')}.`, line: p.keyLines.status }];
  },
};
