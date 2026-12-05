import { enhanceHtml } from './presentation.js';
// Self-contained, XSS-safe HTML report drawn as a bound ledger book.
import { esc, num, pl, prettyDate } from '../util.js';
import { VERSION } from '../version.js';
import { fontFaces, SANS, MONO } from './fonts.js';
import { LIGHT, DARK } from './theme.js';
import { RULES } from '../rules/index.js';
import { relatedText } from '../detect.js';

/** @typedef {import('../report.js').Report} Report */
/** @typedef {import('../report.js').Row} Row */

export const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:";

/**
 * @param {Row} r
 */
function ledgerRow(r) {
  const draft = r.kind === 'draft';
  const cls = [draft ? 'draft' : '', r.struck ? 'struck' : '', `st-${r.status}`].filter(Boolean).join(' ');
  const flag = r.problems ? `<span class="flag" title="${r.problems} ${pl(r.problems, 'lint finding')}"><span class="sr">, ${r.problems} ${pl(r.problems, 'lint finding')}</span><b aria-hidden="true">${r.problems}</b></span>` : '';
  const no = draft ? '<span class="dno">Draft</span>' : `<code>${esc(r.no || '????')}</code>${flag}`;
  const brief = /proposed (\d+)/.exec(r.note)?.[1] ? `Settles ${/proposed (\d+)/.exec(r.note)?.[1]}` : /supersede (\d+)/.exec(r.note) ? `Changes ${/supersede (\d+)/.exec(r.note)?.[1]}` : 'Not filed';
  const status = draft ? `<span class="s full">${esc(r.note ? r.note.replace(/^./, (c) => c.toUpperCase()) : 'Not recorded')}</span><span class="s brief">${esc(brief)}</span>` : `<span class="s">${esc(r.statusText)}</span>${r.note ? `<span class="note">${esc(r.note)}</span>` : ''}`;
  return `<tr class="${cls}"><td class="no">${no}</td><td class="date"><time datetime="${esc(r.date)}">${esc(prettyDate(r.date, { year: false }))}<span class="yr">${esc(r.date ? ` ${r.date.slice(0, 4)}` : '')}</span></time></td><td class="title"><span class="t">${esc(r.title)}</span>${r.struck ? '<span class="sr"> (superseded)</span>' : ''}</td><td class="owner">${esc(r.owner)}</td><td class="status">${status}</td></tr>`;
}

/**
 * The ledger book: the picture.
 * @param {Report} rep
 */
export function ledgerBook(rep) {
  const entries = rep.rows.filter((r) => r.kind === 'entry');
  const drafts = rep.rows.filter((r) => r.kind === 'draft');
  const nos = entries.map((r) => r.no).filter(Boolean);
  const range = nos.length ? `Entries ${nos[0]} to ${nos[nos.length - 1]}` : 'No entries yet';
  const where = rep.detection?.kind === 'slack' ? 'Slack' : 'meeting notes';
  const body = entries.length ? entries.map(ledgerRow).join('') : '<tr class="empty"><td class="no"></td><td colspan="4">No decisions recorded yet. Run <code>decision-ledger new "Title"</code> or <code>decision-ledger capture</code>.</td></tr>';
  const draftBody = drafts.length ? `<tbody class="drafts"><tr class="sub"><td class="no"></td><th colspan="4" scope="rowgroup">Found in ${esc(where)}, not yet recorded</th></tr>${drafts.map(ledgerRow).join('')}</tbody>` : '';
  return `<figure class="book" aria-label="${esc(`Decision ledger: ${rep.summary.total} entries, ${rep.summary.superseded} struck through as superseded${drafts.length ? `, ${drafts.length} drafts found in ${where}` : ''}`)}">
<div class="spine" aria-hidden="true"></div>
<div class="page">
<div class="pagehead"><b>${esc(rep.project)}</b><span>${esc(range)}</span></div>
<div class="scroll"><table class="ledger">
<thead><tr><th scope="col" class="no">No.</th><th scope="col" class="date">Date</th><th scope="col" class="title">Decision</th><th scope="col" class="owner">Owner</th><th scope="col" class="status">Status</th></tr></thead>
<tbody>${body}</tbody>${draftBody}
</table></div>
</div>
</figure>`;
}

/**
 * @param {Report} rep
 */
function reversalsBlock(rep) {
  const rv = rep.reversals;
  if (!rv.length) return '';
  const max = Math.max(...rv.map((r) => r.days ?? 0), 1);
  const rows = rv
    .map((r) => {
      const w = r.days === null ? 0 : Math.max(2, Math.round((r.days / max) * 100));
      return `<tr><td class="id"><code>${esc(num(/** @type {number} */ (r.from.number)))}</code></td><td class="what"><span class="old">${esc(r.from.title)}</span><span class="new">Replaced by <code>${esc(num(/** @type {number} */ (r.to.number)))}</code> ${esc(r.to.title)}</span></td><td class="life"><span class="bar"><i style="width:${w}%"></i></span></td><td class="num">${r.days === null ? 'n/a' : `${r.days} ${pl(r.days, 'day')}`}</td></tr>`;
    })
    .join('');
  return `<section class="block" aria-labelledby="h-rev"><h2 id="h-rev">Reversals <span class="n">${rv.length}</span></h2>
<p class="intro">Each line is a decision that was later superseded, with how long it stood. Short lives point at decisions made without enough evidence.</p>
<div class="scroll"><table class="data rev"><thead><tr><th scope="col">No.</th><th scope="col">Decision</th><th scope="col" class="life">Stood for</th><th scope="col" class="num">Days</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
}

/**
 * @param {Report} rep
 */
function detectionBlock(rep) {
  const d = rep.detection;
  if (!d) return '';
  const where = d.kind === 'slack' ? 'Slack' : 'the notes';
  const rows = d.candidates
    .map((c) => `<tr><td class="when"><time datetime="${esc(c.date)}">${esc(prettyDate(c.date, { year: false }))}</time>${c.time ? `<span>${esc(c.time)} UTC</span>` : ''}</td><td class="what"><b>${esc(c.title)}</b><q>${esc(c.statement)}</q>${c.related ? `<span class="rel">${esc(relatedText(c.related).replace(/^./, (x) => x.toUpperCase()))}</span>` : ''}</td><td>${esc(c.owner)}${c.deciders.length > 1 ? `<span class="sub2">with ${esc(c.deciders.filter((x) => x !== c.owner).join(', '))}</span>` : ''}</td><td class="num">${esc(c.confidence.toFixed(2))}</td></tr>`)
    .join('');
  const ruled = d.rejected.length
    ? `<h3>Ruled out <span class="n">${d.rejected.length}</span></h3><p class="why">Messages that talk about deciding but do not announce a decision.</p><ul class="ruled">${d.rejected.map((r) => `<li><q>${esc(r.text)}</q><span>${esc(r.reason)}</span></li>`).join('')}</ul>`
    : '';
  return `<section class="block" aria-labelledby="h-det"><h2 id="h-det">Found in ${esc(where)} <span class="n">${d.candidates.length}</span></h2>
<p class="intro">${d.messages} ${pl(d.messages, 'message')} read from <code>${esc(d.source)}</code>. Confidence comes from fixed phrase rules (decided, final call, let's go with, agreed) plus agreeing replies, minus questions and hedges. <code>decision-ledger capture</code> files the new ones as drafts.</p>
${d.candidates.length ? `<div class="scroll"><table class="data det"><thead><tr><th scope="col">When</th><th scope="col">Decision</th><th scope="col">Owner</th><th scope="col" class="num">Confidence</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="empty">No decision language found.</p>'}
${ruled}</section>`;
}

/**
 * @param {Report} rep
 */
function lintBlock(rep) {
  const L = rep.lint;
  if (!L.findings.length) return `<section class="block" aria-labelledby="h-lint"><h2 id="h-lint">Ledger hygiene</h2><p class="empty">Every entry passes all ${RULES.length} checks.</p></section>`;
  /** @type {Map<string, import('../lint.js').Finding[]>} */ const g = new Map();
  for (const f of L.findings) g.set(f.rule, [...(g.get(f.rule) ?? []), f]);
  const order = RULES.map((r) => r.id);
  const groups = [...g]
    .sort((a, b) => (a[1][0].severity === b[1][0].severity ? 0 : a[1][0].severity === 'error' ? -1 : 1) || b[1].length - a[1].length || order.indexOf(a[0]) - order.indexOf(b[0]))
    .map(([id, fs]) => {
      const rule = RULES.find((r) => r.id === id);
      return `<section class="group"><h3>${esc(fs[0].title)} <span class="n">${fs.length}</span>${fs[0].severity === 'error' ? ' <span class="sev">error</span>' : ''}</h3><p class="why">${esc(rule?.description ?? '')}</p><ol class="findings">${fs
        .map((f) => `<li><code class="ref">${esc(f.file.split('/').pop())}:${esc(f.line)}</code><div class="what"><p>${esc(f.message)}</p><p class="fix"><b>Fix:</b> ${esc(f.fix)}</p></div><code class="rid">${esc(f.rule)}</code></li>`)
        .join('')}</ol></section>`;
    })
    .join('');
  return `<section class="block" aria-labelledby="h-lint"><h2 id="h-lint">Ledger hygiene <span class="n">${L.errors} ${pl(L.errors, 'error')}, ${L.warnings} ${pl(L.warnings, 'warning')}</span></h2>
<p class="intro">${L.clean} of ${L.total} entries pass all ${RULES.length} checks. The rest are listed by check, with the file and line to edit.</p>${groups}</section>`;
}

/**
 * @param {Report} rep
 */
function ownersBlock(rep) {
  const o = Object.entries(rep.summary.byOwner).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (!o.length) return '';
  return `<section class="block half" aria-labelledby="h-own"><h2 id="h-own">Who owns what is in force</h2><div class="scroll"><table class="data own"><thead><tr><th scope="col">Owner</th><th scope="col" class="num">Decisions in force</th></tr></thead><tbody>${o.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num">${v}</td></tr>`).join('')}</tbody></table></div></section>`;
}

/**
 * @param {typeof LIGHT & {page?: string}} t
 */
function vars(t) {
  return `--paper:${t.paper};--page:${t.page ?? t.paper};--ink:${t.ink};--ink2:${t.ink2};--rule:${t.rule};--field:${t.field};--spine:${t.spine};--lrule:${t.lrule};--crule:${t.crule};--margin:${t.margin};--redink:${t.redink};--pencil:${t.pencil};--amber:${t.amber}`;
}

/**
 * Self-contained HTML report.
 * @param {Report} rep
 */
function raw_toHtml(rep) {
  const figs = rep.figures.map((f, i) => `<div class="fig${i === 0 ? ' hero' : ''}"><b>${esc(f.value)}</b><span>${esc(f.label)}</span></div>`).join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${esc(rep.finding)}: ${esc(rep.project)} (decision-ledger)</title>
<style>
${fontFaces()}
:root{${vars(LIGHT)};--sans:${SANS};--mono:${MONO};color-scheme:light}
:root[data-theme=dark]{${vars(DARK)};color-scheme:dark}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){${vars(DARK)};color-scheme:dark}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--paper);color:var(--ink);font:400 16px/1.55 var(--sans)}
.wrap{width:min(1120px,calc(100% - 2 * max(5vw,16px)));margin-inline:auto}
code{font-family:var(--mono);font-size:13px;overflow-wrap:anywhere}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.band{background:var(--field);color:#fff;padding:44px 0 128px}
.meta{margin:0;font-size:16px;color:rgba(255,255,255,.82)}
.meta b{color:#fff;font-weight:600}
h1{margin:8px 0 16px;font-size:52px;line-height:1.05;font-weight:800;letter-spacing:-.02em;max-width:26ch;text-wrap:balance}
.lede{margin:0;max-width:64ch;color:rgba(255,255,255,.88);text-wrap:pretty}
.figs{display:flex;flex-wrap:wrap;align-items:flex-end;margin:36px 0 0}
.fig{display:flex;flex-direction:column;padding:0 32px;border-left:1px solid rgba(255,255,255,.36);min-width:0}
.fig:first-child{padding-left:0;border-left:0}
.fig b{font-size:48px;line-height:1;font-weight:800;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.fig.hero b{font-size:96px;font-weight:900;letter-spacing:-.04em;line-height:.86}
.fig span{margin-top:10px;font-size:16px;color:rgba(255,255,255,.82);max-width:16ch;line-height:1.3}
.fig.hero span{color:#fff;font-weight:600}
.bookwrap{margin-top:-88px}
.book{margin:0;display:flex;min-width:0}
.spine{flex:none;width:22px;background:var(--spine);border-radius:3px 0 0 3px;background-image:repeating-linear-gradient(180deg,transparent 0 14px,rgba(255,255,255,.55) 14px 22px);background-size:2px 100%;background-repeat:no-repeat;background-position:11px 0}
.page{flex:1;min-width:0;background:var(--page);color:var(--ink);border:1px solid var(--lrule);border-left:0;padding:20px 0 28px;box-shadow:5px 5px 0 -1px var(--page),5px 5px 0 0 var(--lrule),10px 10px 0 -1px var(--page),10px 10px 0 0 var(--crule)}
.pagehead{display:flex;justify-content:space-between;gap:16px;padding:0 24px 12px;font-size:13px;color:var(--ink2)}
.pagehead b{color:var(--ink);font-weight:700}
.scroll{overflow-x:auto;min-width:0}
.ledger{width:100%;border-collapse:collapse}
.ledger td.no,.ledger td.date,.fig b{font-variant-numeric:tabular-nums}
.ledger th,.ledger td{height:46px;padding:0 16px 10px;vertical-align:bottom;text-align:left;border-bottom:1px solid var(--lrule)}
.ledger thead th{height:40px;font-size:13px;font-weight:600;color:var(--ink2);border-bottom:3px double var(--ink2)}
.ledger .no{width:96px;padding-left:24px;white-space:nowrap;border-right:4px double var(--margin)}
.ledger .no code{font-size:14px;font-weight:600}
.ledger .date{width:118px;white-space:nowrap;color:var(--ink2)}
.ledger .owner{width:160px;border-left:1px solid var(--crule)}
.ledger .status{width:236px;border-left:1px solid var(--crule);padding-right:24px}
.ledger td.title .t{font-weight:500}
.ledger .note{display:block;font-size:13px;color:var(--ink2);line-height:1.2;margin-top:2px}
.ledger td.status .s{white-space:nowrap}
.ledger .brief{display:none}
.flag{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;margin-left:8px;border:1.5px solid var(--redink);border-radius:50%;color:var(--redink);font:700 11px/1 var(--sans);transform:rotate(-8deg);vertical-align:2px}
tr.struck td.title .t{color:var(--ink2);text-decoration:line-through;text-decoration-color:var(--redink);text-decoration-thickness:2px}
tr.struck td.date,tr.struck td.owner{color:var(--ink2)}
tr.struck td.status .s{color:var(--redink);font-weight:600}
tr.st-proposed td.status .s{color:var(--amber);font-weight:600}
tr.st-rejected td.status .s,tr.st-deprecated td.status .s{color:var(--ink2)}
tr.st-accepted td.status .s{font-weight:600}
tr.st-proposed td.status .note{color:var(--amber)}
.drafts tr.sub th,.drafts tr.sub td{height:56px;font-size:13px;font-weight:600;color:var(--pencil);border-bottom:1px dashed var(--pencil)}
tr.draft td{color:var(--pencil);border-bottom:1px dashed var(--lrule)}
tr.draft td.title .t{font-weight:500}
.dno{font-size:13px;font-weight:600}
tr.empty td{color:var(--ink2)}
main{padding:24px 0 16px}
.block{margin:56px 0 0;min-width:0}
h2{margin:0 0 8px;font-size:24px;line-height:1.2;font-weight:700;letter-spacing:-.01em}
h2 .n,h3 .n{color:var(--ink2);font-weight:400}
.intro{margin:0 0 24px;max-width:70ch;color:var(--ink2)}
h3{margin:0;font-size:16px;font-weight:700}
.block > h3{margin-top:40px}
.sev{font-size:13px;font-weight:600;color:var(--redink);margin-left:4px}
.why{margin:2px 0 8px;color:var(--ink2);max-width:70ch}
table.data{width:100%;border-collapse:collapse}
.data th,.data td{text-align:left;vertical-align:top;padding:12px 16px 12px 0;border-bottom:1px solid var(--rule)}
.data thead th{font-size:13px;font-weight:600;color:var(--ink2);border-bottom:1px solid var(--ink)}
.data .num{text-align:right;padding-right:0;white-space:nowrap}
.data td.id{white-space:nowrap}
.data td.id code{font-weight:600}
.rev .old{display:block;font-weight:500;text-decoration:line-through;text-decoration-color:var(--redink);text-decoration-thickness:2px}
.rev .new{display:block;font-size:13px;color:var(--ink2);margin-top:2px}
.rev .life{width:34%}
.bar{display:block;height:10px;margin-top:7px;background:var(--crule)}
.bar i{display:block;height:100%;background:var(--field)}
:root[data-theme=dark] .bar i{background:var(--margin)}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]) .bar i{background:var(--margin)}}
.det .when{white-space:nowrap;width:96px}
.det .when span{display:block;font-size:13px;color:var(--ink2)}
.det .what b{display:block;font-weight:600}
.det q{display:block;margin-top:2px;color:var(--ink2);max-width:70ch}
.det .rel{display:block;margin-top:4px;font-size:13px;font-weight:600;color:var(--redink)}
.sub2{display:block;font-size:13px;color:var(--ink2)}
.ruled{list-style:none;margin:8px 0 0;padding:0}
.ruled li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 24px;padding:10px 0;border-top:1px solid var(--rule)}
.ruled q{color:var(--ink2)}
.ruled span{font-size:13px;color:var(--ink2);text-align:right}
.group{border-top:1px solid var(--ink);padding:16px 0 8px;min-width:0}
.findings{list-style:none;margin:0;padding:0}
.findings li{display:grid;grid-template-columns:minmax(0,300px) minmax(0,1fr) 64px;gap:0 24px;padding:12px 0;border-top:1px solid var(--rule)}
.findings li:first-child{border-top:0}
.findings .ref{font-weight:600}
.findings .rid{color:var(--ink2);text-align:right}
.what{min-width:0}
.what p{margin:0;max-width:70ch}
.fix{color:var(--ink2)}
.fix b{color:var(--ink);font-weight:600}
.half{max-width:560px}
.empty{margin:0;padding:16px 0;border-top:1px solid var(--ink)}
footer{margin:64px auto 0;padding:24px 0 48px;border-top:1px solid var(--rule);font-size:13px;color:var(--ink2)}
.lockup{display:flex;flex-wrap:wrap;gap:4px 16px;margin:0 0 8px}
.lockup b{color:var(--ink);font-weight:700}
footer p{margin:0;max-width:72ch}
@media (max-width:960px){
.figs{display:grid;grid-template-columns:repeat(2,minmax(0,max-content));gap:24px 0}
.fig{padding:0 32px 0 24px}.fig:nth-child(2n){padding-left:0;border-left:0}
.fig.hero{grid-column:1/-1;padding:0}
.ledger .owner{width:120px}.ledger .status{width:200px}
.findings li{grid-template-columns:minmax(0,1fr) auto;gap:4px 16px}
.findings .what{grid-column:1/-1;grid-row:2}
}
@media (max-width:720px){
h1{font-size:40px}
.band{padding:32px 0 112px}
.fig b{font-size:40px}.fig.hero b{font-size:40px;font-weight:800;letter-spacing:-.02em;line-height:1}
.figs{grid-template-columns:repeat(3,minmax(0,1fr));gap:20px 0;margin-top:28px}
.fig,.fig.hero,.fig:nth-child(n){grid-column:auto;padding:0 12px 0 14px;border-left:1px solid rgba(255,255,255,.36)}.fig:nth-child(3n+1){padding-left:0;border-left:0}
.fig span{margin-top:6px;font-size:14px}
.bookwrap{margin-top:-72px}
.spine{width:14px;background-position:6px 0}
.page{padding:16px 0 20px;box-shadow:4px 4px 0 -1px var(--page),4px 4px 0 0 var(--lrule)}
.pagehead{padding:0 16px 10px 68px}
.ledger thead{display:none}
.ledger,.ledger tbody{display:block}
.ledger tr{display:grid;grid-template-columns:60px auto auto minmax(0,1fr);grid-template-areas:"no title title title" "no date owner status";column-gap:0;row-gap:4px;border-bottom:1px solid var(--lrule);padding:10px 0;background:linear-gradient(90deg,transparent 52px,var(--margin) 52px 53.5px,transparent 53.5px 55px,var(--margin) 55px 56.5px,transparent 56.5px)}
.ledger td{display:block;height:auto;padding:0 16px 0 0;border:0}
.ledger td.no{grid-area:no;width:auto;padding:2px 0 0 12px;border:0}
.ledger .no code{font-size:12px}
.flag{display:flex;margin:6px 0 0;width:18px;height:18px}
.ledger td.title{grid-area:title;padding-left:12px}
.ledger td.date,.ledger td.owner,.ledger td.status{font-size:13px;width:auto;border:0;padding:0 0 0 12px;line-height:1.3}
.ledger td.date{grid-area:date}
.ledger td.owner{grid-area:owner}
.ledger td.status{grid-area:status;justify-self:end;text-align:right;padding-right:16px}
.ledger td.status .note{display:none}
.ledger td.status .s{white-space:nowrap}
.ledger .yr,.ledger .full{display:none}.ledger .brief{display:inline}
.ledger td.owner{white-space:nowrap}
tr.draft{border-bottom-style:dashed}
.drafts tr.sub{display:block;padding:20px 0 8px 68px;border-bottom:1px dashed var(--pencil);background:none}
.drafts tr.sub td{display:none}
.drafts tr.sub th{display:block;height:auto;padding:0;border:0}
.ruled li{grid-template-columns:1fr}
.data.det thead{display:none}
.data.det,.data.det tbody{display:block}
.data.det tr{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:6px 16px;padding:14px 0;border-bottom:1px solid var(--rule)}
.data.det td{border:0;padding:0;width:auto}
.data.det td.when span{display:inline;margin-left:8px}
.data.det td.what{grid-column:1/-1;grid-row:2}
.data.det .sub2{display:inline;margin-left:6px}
.ruled span{text-align:left}
.rev .life{display:none}
}
@media print{.band,.spine{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
</style>
</head>
<body>
<header class="band">
<div class="wrap">
<p class="meta">Decision ledger for <b>${esc(rep.project)}</b></p>
<h1>${esc(rep.finding)}</h1>
<p class="lede">${esc(rep.lede)}</p>
<div class="figs">${figs}</div>
</div>
</header>
<div class="bookwrap"><div class="wrap">
${ledgerBook(rep)}
</div></div>
<main class="wrap">
${detectionBlock(rep)}
${reversalsBlock(rep)}
${lintBlock(rep)}
${ownersBlock(rep)}
</main>
<footer class="wrap">
<p class="lockup"><b>decision-ledger</b><span>Part of the PM tools family</span><span>github.com/yashkkapilesh/decision-ledger</span></p>
<p>Generated locally from <code>${esc(rep.dir)}</code>${rep.detection ? ` and <code>${esc(rep.detection.source)}</code>` : ''} by decision-ledger ${esc(VERSION)} on ${esc(rep.today)}. Deterministic: the same files always give the same report. Nothing left this machine.</p>
</footer>
</body>
</html>
`;
}

export function toHtml(...args) { return enhanceHtml(raw_toHtml(...args)); }
