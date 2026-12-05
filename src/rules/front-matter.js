/** @type {import('./types.js').Rule} */
export default {
  id: 'PDR001',
  name: 'front-matter',
  title: 'Front matter',
  severity: 'error',
  description: 'Every decision file starts with readable YAML front matter between --- lines.',
  check(p) {
    if (!p.data) return [{ message: `No front matter (${p.fmError ?? 'missing'}).`, fix: 'Start the file with ---, the fields id, title, status, date and owner, then ---.' }];
    if (p.fmError) return [{ message: `Front matter has a line decision-ledger cannot read: ${p.fmError}.`, fix: 'Use "key: value" lines and [a, b] lists.' }];
    return [];
  },
};
