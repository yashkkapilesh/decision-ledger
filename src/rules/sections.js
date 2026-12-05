/** @type {import('./types.js').Rule} */
export default {
  id: 'PDR006',
  name: 'sections',
  title: 'Context and decision written',
  severity: 'error',
  description: 'The record has a non-empty ## Context and ## Decision section.',
  check(p) {
    if (!p.data) return [];
    /** @type {import('./types.js').Problem[]} */ const out = [];
    for (const [key, label] of [['context', 'Context'], ['decision', 'Decision']]) {
      const s = p.sections[key];
      if (!s) out.push({ message: `No ## ${label} section.`, fix: `Add a ## ${label} section${key === 'context' ? ' saying what forced the decision' : ' with the decision in one or two sentences'}.` });
      else if (!s.text.replace(/_[^_]*_/g, '').trim()) out.push({ message: `## ${label} is empty.`, fix: `Write the ${label.toLowerCase()} in plain words.`, line: s.line });
    }
    return out;
  },
};
