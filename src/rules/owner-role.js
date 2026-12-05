import { looksLikePerson } from '../roles.js';

/** @type {import('./types.js').Rule} */
export default {
  id: 'PDR008',
  name: 'owner-role',
  title: 'Owner is a role',
  severity: 'warning',
  description: 'The owner field names the accountable role (PM, EM, Design), not a person, so the record survives team changes.',
  check(p) {
    if (!p.data) return [];
    if (!p.owner) return [{ message: 'No owner.', fix: 'Add owner: with the accountable role, e.g. owner: PM.', line: p.keyLines.owner ?? 1 }];
    if (looksLikePerson(p.owner)) return [{ message: 'The owner field holds a person\'s name, not a role.', fix: 'Replace it with the accountable role (e.g. Head of Product). People change teams; roles stay.', line: p.keyLines.owner }];
    return [];
  },
};
