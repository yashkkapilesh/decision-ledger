/** @type {import('./types.js').Rule} */
export default {
  id: 'PDR012',
  name: 'placeholder',
  title: 'No placeholders in the decision',
  severity: 'warning',
  description: 'The decision section does not contain TBD, TODO, ??? or "to be decided".',
  check(p) {
    const s = p.sections.decision;
    if (!s) return [];
    const m = /\b(TBD|TBC|TODO|to be (?:decided|chosen|confirmed|agreed|determined))\b|\?\?\?/i.exec(s.text);
    if (!m) return [];
    return [{ message: `The decision says "${m[0]}", so nothing has been decided yet.`, fix: 'Write the decision once it is made, or keep the status as proposed and note what it waits on.', line: s.line }];
  },
};
