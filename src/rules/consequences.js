/** @type {import('./types.js').Rule} */
export default {
  id: 'PDR013',
  name: 'consequences',
  title: 'Consequences written',
  severity: 'warning',
  description: 'Accepted decisions say what changes because of them and what cost was accepted.',
  check(p) {
    if (!p.data || !['accepted', 'proposed'].includes(p.status)) return [];
    const s = p.sections.consequences;
    if (s && s.text.replace(/_[^_]*_/g, '').trim()) return [];
    return [{ message: s ? '## Consequences is empty.' : 'No ## Consequences section.', fix: 'Say what changes, who is affected and what trade-off you accepted.', line: s?.line }];
  },
};
