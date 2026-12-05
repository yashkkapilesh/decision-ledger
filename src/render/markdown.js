// Markdown report (for PR comments, wikis and the MCP server).
import { mdCell, num, pl, prettyDate } from '../util.js';
import { relatedText } from '../detect.js';

/** @typedef {import('../report.js').Report} Report */

/**
 * @param {Report} rep
 */
export function toMarkdown(rep) {
  const out = [];
  out.push(`# ${rep.finding}`, '', `Decision ledger for **${mdCell(rep.project)}** (\`${mdCell(rep.dir)}\`). ${mdCell(rep.lede)}`, '');
  out.push(rep.figures.map((f) => `**${f.value}** ${f.label}`).join(' · '), '');
  out.push('## Ledger', '', '| No. | Date | Decision | Owner | Status |', '| --- | --- | --- | --- | --- |');
  for (const r of rep.rows) {
    const title = r.struck ? `~~${mdCell(r.title)}~~` : r.kind === 'draft' ? `_${mdCell(r.title)}_` : mdCell(r.title);
    const status = r.kind === 'draft' ? `Not recorded${r.note ? `, ${r.note}` : ''}` : `${r.statusText}${r.note ? ` (${r.note})` : ''}`;
    out.push(`| ${r.kind === 'draft' ? 'draft' : r.no} | ${prettyDate(r.date)} | ${title} | ${mdCell(r.owner)} | ${mdCell(status)} |`);
  }
  const d = rep.detection;
  if (d) {
    out.push('', `## Found in ${d.kind === 'slack' ? 'Slack' : 'the notes'} (${d.candidates.length})`, '', `${d.messages} messages read from \`${mdCell(d.source)}\`.`, '');
    for (const c of d.candidates) {
      out.push(`- **${mdCell(c.title)}** (${c.confidence.toFixed(2)}, ${mdCell(c.owner)}, ${prettyDate(c.date)})${c.related ? `: ${relatedText(c.related)}` : ''}`, `  > ${mdCell(c.statement)}`);
    }
    if (d.rejected.length) out.push('', `Ruled out: ${d.rejected.map((r) => `"${mdCell(r.text)}" (${r.reason})`).join('; ')}.`);
  }
  if (rep.reversals.length) {
    out.push('', `## Reversals (${rep.reversals.length})`, '', '| Reversed | Replaced by | Stood for |', '| --- | --- | ---: |');
    for (const r of rep.reversals) out.push(`| ${num(/** @type {number} */ (r.from.number))} ${mdCell(r.from.title)} | ${num(/** @type {number} */ (r.to.number))} ${mdCell(r.to.title)} | ${r.days === null ? 'n/a' : `${r.days} ${pl(r.days, 'day')}`} |`);
  }
  const L = rep.lint;
  out.push('', `## Ledger hygiene: ${L.errors} ${pl(L.errors, 'error')}, ${L.warnings} ${pl(L.warnings, 'warning')}`, '');
  if (!L.findings.length) out.push('Every entry passes all checks.');
  else {
    out.push('| File | Rule | Problem | Fix |', '| --- | --- | --- | --- |');
    for (const f of L.findings) out.push(`| \`${mdCell(f.file.split('/').pop())}:${f.line}\` | ${f.rule} ${f.severity} | ${mdCell(f.message)} | ${mdCell(f.fix)} |`);
  }
  out.push('', '---', '', `Generated locally by [decision-ledger](https://github.com/yashkkapilesh/decision-ledger), part of the PM tools family.`, '');
  return out.join('\n');
}
