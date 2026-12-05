/** @type {import('./types.js').Rule} */
export default {
  id: 'PDR002',
  name: 'required-fields',
  title: 'Required fields',
  severity: 'error',
  description: 'The id, title, status and date fields are present.',
  check(p) {
    if (!p.data) return [];
    const missing = ['id', 'title', 'status', 'date'].filter((k) => p.data?.[k] === null || p.data?.[k] === undefined || p.data?.[k] === '');
    return missing.length ? [{ message: `Missing ${missing.join(', ')}.`, fix: `Add ${missing.map((k) => `${k}:`).join(', ')} to the front matter.`, line: 1 }] : [];
  },
};
