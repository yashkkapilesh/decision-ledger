import { num } from '../util.js';

/** @type {import('./types.js').Rule} */
export default {
  id: 'PDR005',
  name: 'numbering',
  title: 'Unique numbering',
  severity: 'error',
  description: 'Each decision has a unique number that matches its NNNN- file name prefix.',
  check(p, ctx) {
    /** @type {import('./types.js').Problem[]} */ const out = [];
    if (p.number !== null && p.fileNumber !== null && p.number !== p.fileNumber) out.push({ message: `id ${p.number} does not match the file name prefix ${num(p.fileNumber)}.`, fix: 'Make the id and the file name agree, then run decision-ledger index.', line: p.keyLines.id });
    if (p.fileNumber === null) out.push({ message: 'File name has no NNNN- number prefix.', fix: `Rename it to ${num(p.number ?? 0)}-short-title.md.` });
    const dup = ctx.ledger.entries.filter((e) => e !== p && e.number !== null && e.number === p.number);
    if (dup.length) out.push({ message: `Number ${num(/** @type {number} */ (p.number))} is also used by ${dup.map((d) => d.file.split('/').pop()).join(', ')}.`, fix: 'Give one of them the next free number (decision-ledger new picks it for you).', line: p.keyLines.id });
    return out;
  },
};
