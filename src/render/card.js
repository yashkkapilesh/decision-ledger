// 1200x630 SVG share card: the finding beside a page of the ledger book. Fonts embedded; text escaped and fitted.
import { esc, pl } from '../util.js';
import { fontFaces, SANS, MONO } from './fonts.js';
import { fit, textWidth, truncate, wrap } from './text.js';
import { LIGHT } from './theme.js';

/** @typedef {import('../report.js').Report} Report */
/** @typedef {import('../report.js').Row} Row */

export const CARD = { width: 1200, height: 630, margin: 64 };
const PAGE = { x: 616, right: 1136, top: 64, spine: 18 };

/**
 * @param {number} x
 * @param {number} y
 * @param {string} s
 * @param {{size?: number, weight?: number, fill?: string, anchor?: string, mono?: boolean, extra?: string}} [o]
 */
function text(x, y, s, o = {}) {
  return `<text x="${x}" y="${y}" font-size="${o.size ?? 16}"${o.weight && o.weight !== 400 ? ` font-weight="${o.weight}"` : ''} fill="${o.fill ?? LIGHT.ink}"${o.anchor ? ` text-anchor="${o.anchor}"` : ''}${o.mono ? ` font-family='${MONO}'` : ''}${o.extra ?? ''}>${esc(s)}</text>`;
}

/**
 * Rows that fit on the card page. Overflow is folded into a "Brought forward" line, as in a real ledger.
 * @param {Row[]} rows
 * @param {number} avail  px available for rows
 */
export function pageRows(rows, avail) {
  const n = rows.length;
  if (!n) return { rows: [], rowH: 40, broughtForward: 0 };
  const rowH = Math.min(40, Math.floor(avail / n));
  if (rowH >= 26) return { rows, rowH, broughtForward: 0 };
  const cap = Math.floor(avail / 26);
  const keep = rows.slice(n - (cap - 1));
  return { rows: keep, rowH: 26, broughtForward: n - keep.length };
}

/**
 * Left column text layout, exposed for tests.
 * @param {Report} rep
 */
export function cardText(rep) {
  const colW = 488;
  const meta = truncate(`Decision ledger for ${rep.project}`, colW, 22, 400);
  const head = fit(rep.finding, { maxWidth: colW, max: 64, min: 44, weight: 800, maxLines: 2 });
  const figs = rep.figures.slice(rep.detection && rep.unrecorded ? 0 : 1, rep.detection && rep.unrecorded ? 3 : 4);
  const s = rep.summary;
  const sub = rep.detection && rep.unrecorded ? `The ledger holds ${s.total} ${pl(s.total, 'decision')}. Drafts for the ${rep.unrecorded} found in ${rep.detection.kind === 'slack' ? 'Slack' : 'the notes'} are ready to file.` : s.superseded ? `${s.total} recorded. A reversed decision stood for ${s.medianLifespan} ${pl(s.medianLifespan, 'day')}${s.superseded > 2 ? ' on the median' : ''}.` : `${s.total} ${pl(s.total, 'decision')} recorded, none reversed.`;
  const subLines = wrap(sub, colW, 22, 400, 2).lines;
  return { colW, meta, head, figs, subLines };
}

/**
 * 1200x630 SVG share card.
 * @param {Report} rep
 */
export function toSvg(rep) {
  const { width: W, height: H, margin: M } = CARD;
  const t = cardText(rep);
  const out = [];
  out.push(text(M, M + 22, t.meta, { size: 22, fill: 'rgba(255,255,255,0.82)' }));
  const lh = Math.round(t.head.size * 1.02);
  let y = M + 50 + Math.round(t.head.size * 0.9);
  for (const line of t.head.lines) {
    out.push(`<text x="${M}" y="${y}" font-size="${t.head.size}" font-weight="800" letter-spacing="${(-0.02 * t.head.size).toFixed(2)}" fill="#fff">${esc(line)}</text>`);
    y += lh;
  }
  y += 10 - lh + 34;
  for (const l of t.subLines) {
    out.push(text(M, y, l, { size: 22, fill: 'rgba(255,255,255,0.86)' }));
    y += 31;
  }
  // inline figures, separated by fine rules
  let fx = M;
  const base = 446;
  t.figs.forEach((f, i) => {
    const labelW = Math.min(150, Math.max(textWidth(f.value, 64, 800), textWidth(f.label, 20, 400)));
    const lab = truncate(f.label, 150, 20, 400);
    if (i) out.push(`<line x1="${fx - 24}" y1="${base - 52}" x2="${fx - 24}" y2="${base + 30}" stroke="#fff" stroke-opacity="0.36"/>`);
    out.push(`<text x="${fx - 2}" y="${base}" font-size="64" font-weight="800" letter-spacing="-1.3" fill="#fff">${esc(f.value)}</text>`);
    out.push(text(fx, base + 30, lab, { size: 20, fill: 'rgba(255,255,255,0.86)' }));
    fx += Math.max(labelW, textWidth(lab, 20, 400)) + 48;
  });
  // footer lockup
  const fy = H - M + 2;
  let lx = M;
  for (const p of [
    { s: 'decision-ledger', w: 700, fill: '#fff' },
    { s: 'Part of the PM tools family', w: 400, fill: 'rgba(255,255,255,0.78)' },
  ]) {
    out.push(text(lx, fy, p.s, { size: 20, weight: p.w, fill: p.fill }));
    lx += textWidth(p.s, 20, p.w) + 20;
  }
  out.push(text(M, fy + 28, 'github.com/yashkkapilesh/decision-ledger', { size: 20, fill: 'rgba(255,255,255,0.78)' }));
  out.push(book(rep));
  const label = `${rep.finding}. ${rep.ledgerLine}. Decision ledger for ${rep.project}.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
<style>${fontFaces()}text{font-family:${SANS}}</style>
<rect width="${W}" height="${H}" fill="${LIGHT.field}"/>
${out.join('\n')}
</svg>
`;
}

/**
 * The ledger page, bleeding off the bottom edge.
 * @param {Report} rep
 */
function book(rep) {
  const { x, right, top, spine } = PAGE;
  const H = CARD.height;
  const o = [];
  // stacked page edges, then spine with stitching
  o.push(`<rect x="${x + 10}" y="${top + 10}" width="${right - x}" height="${H}" fill="#fff" stroke="${LIGHT.lrule}"/>`);
  o.push(`<rect x="${x + 5}" y="${top + 5}" width="${right - x}" height="${H}" fill="#fff" stroke="${LIGHT.lrule}"/>`);
  o.push(`<rect x="${x}" y="${top}" width="${right - x}" height="${H}" fill="#fff"/>`);
  o.push(`<rect x="${x - spine}" y="${top}" width="${spine}" height="${H}" fill="${LIGHT.spine}"/>`);
  o.push(`<line x1="${x - spine / 2}" y1="${top + 10}" x2="${x - spine / 2}" y2="${H}" stroke="#fff" stroke-opacity="0.55" stroke-width="2" stroke-dasharray="8 7"/>`);
  const colNo = x + 22;
  const margin = x + 92;
  const colTitle = margin + 18;
  const colStatus = right - 112;
  const headY = top + 40;
  o.push(text(colNo, headY, 'No.', { size: 15, weight: 600, fill: LIGHT.ink2 }));
  o.push(text(colTitle, headY, 'Decision', { size: 15, weight: 600, fill: LIGHT.ink2 }));
  o.push(text(colStatus, headY, 'Status', { size: 15, weight: 600, fill: LIGHT.ink2 }));
  const rule0 = headY + 14;
  o.push(`<line x1="${x}" y1="${rule0}" x2="${right}" y2="${rule0}" stroke="${LIGHT.ink2}"/><line x1="${x}" y1="${rule0 + 3}" x2="${right}" y2="${rule0 + 3}" stroke="${LIGHT.ink2}"/>`);
  const startY = rule0 + 3;
  const pr = pageRows(rep.rows, H - startY - 4);
  const size = Math.max(14, Math.min(19, Math.round(pr.rowH * 0.5)));
  let ry = startY;
  /** @type {{label: string, no: string, title: string, status: string, kind: string, struck: boolean, problems: number, fill?: string}[]} */
  const lines = [];
  if (pr.broughtForward) lines.push({ label: 'bf', no: '', title: `Brought forward: ${pr.broughtForward} earlier ${pl(pr.broughtForward, 'entry', 'entries')}`, status: '', kind: 'bf', struck: false, problems: 0 });
  for (const r of pr.rows) lines.push({ label: '', no: r.kind === 'draft' ? 'Draft' : r.no, title: r.title, status: r.kind === 'draft' ? 'Not filed' : r.short, kind: r.kind, struck: r.struck, problems: r.problems });
  for (const l of lines) {
    const by = ry + pr.rowH - Math.round((pr.rowH - size) / 2) - 2;
    const draft = l.kind === 'draft';
    const ink = draft ? LIGHT.pencil : l.struck ? LIGHT.ink2 : LIGHT.ink;
    if (l.kind === 'bf') o.push(text(colTitle, by, l.title, { size: size - 1, fill: LIGHT.ink2 }));
    else {
      o.push(draft ? text(colNo, by, l.no, { size: size - 2, weight: 600, fill: LIGHT.pencil }) : text(colNo, by, l.no, { size: size - 2, weight: 600, mono: true }));
      if (l.problems) {
        const cx = colNo + textWidth('0000', size - 2, 600) + 16;
        o.push(`<circle cx="${cx}" cy="${by - size * 0.34}" r="${size * 0.5}" fill="none" stroke="${LIGHT.redink}" stroke-width="1.6"/>`);
        o.push(text(cx, by - size * 0.34 + size * 0.24, String(l.problems), { size: Math.round(size * 0.66), weight: 700, fill: LIGHT.redink, anchor: 'middle' }));
      }
      const maxW = colStatus - colTitle - 18;
      const title = truncate(l.title, maxW, size, 500);
      if (l.struck) {
        // pin the struck text to its measured width so the red line ends where the words end
        const tw = Math.round(textWidth(title, size, 500) * 0.98);
        o.push(text(colTitle, by, title, { size, weight: 500, fill: ink, extra: ` textLength="${tw}" lengthAdjust="spacing"` }));
        const sy = by - size * 0.32;
        o.push(`<line x1="${colTitle - 3}" y1="${sy}" x2="${colTitle + tw + 3}" y2="${sy}" stroke="${LIGHT.redink}" stroke-width="2"/>`);
      } else o.push(text(colTitle, by, title, { size, weight: 500, fill: ink }));
      const sFill = draft ? LIGHT.pencil : l.struck ? LIGHT.redink : l.status === 'Proposed' ? LIGHT.amber : l.status === 'In force' ? LIGHT.ink : LIGHT.ink2;
      o.push(text(colStatus, by, truncate(l.status, right - colStatus - 12, size - 1, 600), { size: size - 1, weight: 600, fill: sFill }));
    }
    ry += pr.rowH;
    o.push(`<line x1="${x}" y1="${ry}" x2="${right}" y2="${ry}" stroke="${draft ? LIGHT.pencil : LIGHT.lrule}"${draft ? ' stroke-dasharray="4 4" stroke-opacity="0.7"' : ''}/>`);
  }
  // red double margin rule and the status column rule run the full page
  o.push(`<line x1="${margin}" y1="${top}" x2="${margin}" y2="${H}" stroke="${LIGHT.margin}" stroke-width="1.5"/><line x1="${margin + 4}" y1="${top}" x2="${margin + 4}" y2="${H}" stroke="${LIGHT.margin}" stroke-width="1.5"/>`);
  o.push(`<line x1="${colStatus - 14}" y1="${rule0 + 3}" x2="${colStatus - 14}" y2="${H}" stroke="${LIGHT.crule}"/>`);
  if (!rep.rows.length) o.push(text(colTitle, startY + 40, 'No decisions recorded yet', { size: 18, fill: LIGHT.ink2 }));
  return o.join('\n');
}
