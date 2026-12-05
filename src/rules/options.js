/** @type {import('./types.js').Rule} */
export default {
  id: 'PDR007',
  name: 'options',
  title: 'Alternatives recorded',
  severity: 'warning',
  description: 'At least two options are listed, so a later reader knows what was turned down.',
  check(p) {
    if (!p.data || p.status === 'rejected') return [];
    const n = p.options.length;
    if (n >= 2) return [];
    return [{ message: n ? 'Only one option is listed, so nobody can see what was turned down.' : 'No options are listed.', fix: 'List the alternatives that were on the table (doing nothing counts) and bold the chosen one.', line: p.sections.options?.line }];
  },
};
