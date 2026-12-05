// Terminal output: the ledger as aligned columns. 80 columns, restrained colour, NO_COLOR aware (via o.color).
import { num, pl, prettyDate } from '../util.js';
import { relatedText } from '../detect.js';

/** @typedef {import('../report.js').Report} Report */

export const COLS = 80;

/**
 * @param {boolean} on
 */
export function palette(on) {
  /** @param {string} code */
  const c = (code) => (/** @type {string} */ s) => (on && s ? `\x1b[${code}m${s}\x1b[0m` : s);
  // oxblood-ish red for the signature number; strike for superseded entries
  return { bold: c('1'), dim: c('2'), red: c('31'), yellow: c('33'), sig: c('1;38;5;124'), strike: c('9;2') };
}

/**
 * Word-wrap plain text to width; long words are hard-split.
 * @param {string} s
 * @param {number} width
 */
export function wrapCols(s, width) {
  const words = String(s).replace(/\s+/g, ' ').trim().split(' ');
  /** @type {string[]} */ const lines = [];
  let cur = '';
  for (let w of words) {
    while (w.length > width) {
      if (cur) lines.push(cur);
      cur = '';
      lines.push(w.slice(0, width));
      w = w.slice(width);
    }
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= width) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

/**
 * Shorten to n columns with an ellipsis.
 * @param {string} s
 * @param {number} n
 */
export function clip(s, n) {
  const t = String(s);
  return t.length <= n ? t : t.slice(0, Math.max(0, n - 1)).replace(/\s+$/, '') + '…';
}

/**
 * The ledger report for the terminal.
 * @param {Report} rep
 * @param {{color?: boolean, verbose?: boolean}} [o]
 */
export function toTerminal(rep, o = {}) {
  const p = palette(!!o.color);
  const s = rep.summary;
  const out = [];
  out.push(`${p.bold('decision-ledger')}  ${clip(rep.project, 40)}  ${p.dim(clip(rep.dir, COLS - 20 - Math.min(40, rep.project.length)))}`, '');
  const n = /^(\d+)/.exec(rep.finding)?.[1] ?? '';
  out.push(p.bold(n ? `${p.sig(n)}${rep.finding.slice(n.length)}` : rep.finding));
  out.push(...wrapCols(rep.lede, COLS), '');
  const W = { no: 5, date: 6, owner: 12, status: 18 };
  const tW = COLS - 2 - W.no - W.date - W.owner - W.status - 8;
  out.push(p.dim(`  ${'No.'.padEnd(W.no)}  ${'Date'.padEnd(W.date)}  ${'Decision'.padEnd(tW)}  ${'Owner'.padEnd(W.owner)}  Status`));
  let drafts = false;
  for (const r of rep.rows) {
    if (r.kind === 'draft' && !drafts) {
      drafts = true;
      out.push('', p.dim(`  Found in ${rep.detection?.kind === 'slack' ? 'Slack' : 'notes'}, not yet recorded`));
    }
    const title = clip(r.title, tW).padEnd(tW);
    const status = r.kind === 'draft' ? clip((r.note || 'not recorded').replace('resolves proposed', 'resolves'), W.status) : clip(r.statusText, W.status);
    const st = r.struck ? p.red(status) : r.status === 'proposed' ? p.yellow(status) : r.kind === 'draft' ? p.dim(status) : status;
    const no = r.kind === 'draft' ? p.dim('draft') : r.no.padEnd(W.no);
    const flag = r.problems ? p.red('!') : ' ';
    const line = `${flag} ${no}  ${(prettyDate(r.date, { year: false }) || '').padEnd(W.date)}  ${r.struck ? p.strike(title) : r.kind === 'draft' ? p.dim(title) : title}  ${clip(r.owner, W.owner).padEnd(W.owner)}  ${st}`;
    out.push(line.replace(/\s+$/, ''));
  }
  if (!rep.rows.length) out.push('  No decisions recorded yet. Try: decision-ledger new "Title" --owner PM');
  out.push('');
  const L = rep.lint;
  if (L.findings.length) {
    out.push(`${p.bold('Hygiene')}  ${L.errors ? p.red(`${L.errors} ${pl(L.errors, 'error')}`) : '0 errors'}, ${L.warnings ? p.yellow(`${L.warnings} ${pl(L.warnings, 'warning')}`) : '0 warnings'}  ${p.dim(`${L.clean} of ${L.total} entries clean, ! marks the rest`)}`);
    const shown = o.verbose ? L.findings : L.findings.filter((f) => f.severity === 'error').concat(L.findings.filter((f) => f.severity === 'warning')).slice(0, 6);
    for (const f of shown) {
      const lead = `  ${(f.number === null ? '????' : num(f.number)).padEnd(5)} ${f.rule}  `;
      const body = wrapCols(f.message, COLS - lead.length);
      out.push((f.severity === 'error' ? p.red(lead) : lead) + body[0], ...body.slice(1).map((b) => ' '.repeat(lead.length) + b));
    }
    if (shown.length < L.findings.length) out.push(p.dim(`  …and ${L.findings.length - shown.length} more. Run decision-ledger lint for all of them.`));
  } else if (rep.rows.length) out.push(`${p.bold('Hygiene')}  every entry passes all checks`);
  return out.join('\n');
}

/**
 * Detection results for the terminal.
 * @param {ReturnType<typeof import('../detect.js').detect>} d
 * @param {{color?: boolean, verbose?: boolean}} [o]
 */
export function detectTerminal(d, o = {}) {
  const p = palette(!!o.color);
  const out = [];
  const n = d.candidates.length;
  out.push(`${p.bold('decision-ledger')}  ${p.dim(clip(d.source, COLS - 18))}`, '');
  out.push(p.bold(`${p.sig(String(n))} ${pl(n, 'decision')} found in ${d.messages} ${pl(d.messages, 'message')}`), '');
  for (const c of d.candidates) {
    const when = [prettyDate(c.date, { year: false }), c.time].filter(Boolean).join(' ');
    out.push(`  ${p.bold(c.confidence.toFixed(2))}  ${p.bold(clip(c.title, COLS - 8))}`);
    const meta = [when, c.owner, c.deciders.length > 1 ? `with ${c.deciders.filter((x) => x !== c.owner).join(', ')}` : '', c.links.slice(0, 3).join(' ')].filter(Boolean).join('  ');
    out.push(`        ${p.dim(clip(meta, COLS - 8))}`);
    for (const l of wrapCols(`"${c.statement}"`, COLS - 8).slice(0, o.verbose ? 9 : 2)) out.push(`        ${l}`);
    if (c.related) out.push(`        ${p.red(relatedText(c.related))}  ${p.dim(clip(c.related.title, COLS - 32))}`);
    out.push('');
  }
  if (!n) out.push('  No decision language found.', '');
  if (d.rejected.length) {
    out.push(`${p.bold('Ruled out')}  ${d.rejected.length}  ${p.dim('talks about deciding, announces nothing')}`);
    for (const r of d.rejected.slice(0, o.verbose ? 100 : 5)) {
      const reason = clip(r.reason, 24);
      out.push(`  ${p.dim(reason.padEnd(24))}  ${clip(`"${r.text}"`, COLS - 28)}`);
    }
    if (!o.verbose && d.rejected.length > 5) out.push(p.dim(`  …and ${d.rejected.length - 5} more (--verbose)`));
  }
  return out.join('\n').replace(/\n+$/, '');
}
