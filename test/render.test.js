import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadLedger, ledgerFromFiles } from '../src/ledger.js';
import { lint } from '../src/lint.js';
import { detect } from '../src/detect.js';
import { loadConversation } from '../src/ingest.js';
import { buildReport } from '../src/report.js';
import { toHtml, toSvg, toTerminal, toMarkdown, toSarif, toJson, badge, cardText, pageRows, CSP, wrapCols, clip } from '../src/render/index.js';
import { fit, truncate, wrap, textWidth } from '../src/render/text.js';
import { DECISIONS, SLACK, TODAY, pdr } from './helpers.js';

const ledger = loadLedger(DECISIONS, 'examples/decisions');
const result = lint(ledger, { today: TODAY });
const det = detect(loadConversation(SLACK), { ledger, redact: true });
const rep = buildReport(ledger, { lint: result, detection: det, today: TODAY, project: 'Checkout' });
const plain = buildReport(ledger, { lint: result, today: TODAY, project: 'Checkout' });

test('report model: finding, lede, figures and draft rows', () => {
  assert.equal(rep.finding, '4 decisions never left Slack');
  assert.equal(plain.finding, '9 decisions in force, 3 reversed');
  assert.match(plain.lede, /119 days on the median/);
  assert.deepEqual(rep.figures.map((f) => f.value), ['9', '3', '2', '4', '5']);
  assert.equal(rep.rows.filter((r) => r.kind === 'draft').length, 4);
  assert.equal(rep.rows.find((r) => r.no === '0001')?.short, 'By 0013');
  assert.equal(rep.rows.find((r) => r.no === '0012')?.note, '65 days open');
});

test('HTML is self-contained with a strict CSP and embedded fonts', () => {
  const html = toHtml(rep);
  assert.ok(html.includes(`content="${CSP}"`));
  assert.ok(!/<script|https?:\/\/(?!github\.com|img\.shields)[^"\s]*\.(css|js|woff)/.test(html));
  assert.match(html, /@font-face\{font-family:"Schibsted Grotesk"/);
  assert.match(html, /<tr class="struck st-superseded">/);
  assert.match(html, /Found in Slack, not yet recorded/);
  assert.match(html, /prefers-color-scheme:dark/);
  assert.match(html, /Part of the PM tools family/);
});

test('user text is escaped in HTML, SVG and Markdown', () => {
  const evil = '<img src=x onerror=alert(1)> & "q"';
  const l = ledgerFromFiles([{ name: '0001-x.md', text: pdr({ id: '1', title: `"${evil.replace(/"/g, '')}"`, status: 'accepted', date: '2026-01-01', owner: '<b>PM</b>' }) }]);
  const r = buildReport(l, { lint: lint(l, { today: TODAY }), today: TODAY, project: '<script>x</script>' });
  for (const out of [toHtml(r), toSvg(r)]) {
    assert.ok(!out.includes('<img src=x'));
    assert.ok(!out.includes('<script>x'));
    assert.ok(out.includes('&lt;img src=x onerror=alert(1)&gt;'));
  }
  assert.ok(!toMarkdown(r).includes('<img'));
});

test('share card renders at full size with fitted headline and ledger rows', () => {
  const svg = toSvg(rep);
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="1200" height="630" viewBox="0 0 1200 630"/);
  assert.match(svg, /<rect width="1200" height="630" fill="#7F1D1D"\/>/);
  const t = cardText(rep);
  assert.ok(t.head.lines.length <= 2 && t.head.size >= 44 && t.head.size <= 64);
  for (const l of t.head.lines) assert.ok(textWidth(l, t.head.size, 800) <= t.colW);
  assert.equal((svg.match(/stroke="#B42323" stroke-width="2"/g) ?? []).length, 3);
  assert.ok(!/NaN|undefined/.test(svg));
});

test('card folds overflow into a "Brought forward" line; text helpers fit and truncate', () => {
  const rows = Array.from({ length: 40 }, () => rep.rows[0]);
  const p = pageRows(rows, 480);
  assert.ok(p.broughtForward > 0 && p.rows.length * p.rowH <= 480);
  assert.equal(pageRows(rep.rows.slice(0, 5), 480).rowH, 40);
  assert.ok(truncate('a very long decision title that will not fit', 120, 16).endsWith('…'));
  assert.equal(truncate('short', 200, 16), 'short');
  assert.ok(wrap('one two three four five six seven', 60, 16, 400, 2).lines.length <= 2);
  assert.equal(fit('Hi', { maxWidth: 500, max: 64, min: 44 }).size, 64);
  assert.deepEqual(wrapCols('aaaa bbbb cccc', 9), ['aaaa bbbb', 'cccc']);
  assert.equal(clip('abcdef', 4), 'abc…');
});

test('terminal output fits 80 columns, honours colour flag; md, json, sarif, badge', () => {
  const t = toTerminal(rep);
  assert.ok(t.split('\n').every((l) => l.length <= 80), t.split('\n').find((l) => l.length > 80));
  assert.ok(!t.includes('\x1b['));
  assert.ok(toTerminal(rep, { color: true }).includes('\x1b[9;2m'));
  assert.match(toMarkdown(rep), /\| 0001 \| 12 Mar 2026 \| ~~Stripe as the only payment processor~~ \|/);
  const j = toJson(rep);
  assert.equal(j.entries.length, 15);
  assert.equal(j.lint.errors, 1);
  const s = toSarif(result);
  assert.equal(s.version, '2.1.0');
  assert.equal(s.runs[0].results.length, 8);
  assert.equal(s.runs[0].results[0].level, 'error');
  const b = badge(plain);
  assert.equal(b.url, 'https://img.shields.io/badge/decisions-9%20in%20force%2C%203%20reversed-B42323');
});

test('empty ledger renders every surface without crashing', () => {
  const l = ledgerFromFiles([]);
  const r = buildReport(l, { lint: lint(l, { today: TODAY }), today: TODAY, project: 'Empty' });
  assert.equal(r.finding, '0 decisions in force, none reversed');
  assert.match(toHtml(r), /No decisions recorded yet/);
  assert.match(toSvg(r), /No decisions recorded yet/);
  assert.match(toTerminal(r), /No decisions recorded yet/);
});
