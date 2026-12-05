import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parsePdr, renderPdr, updateFrontMatter, parseOptions, numbers, fileName } from '../src/pdr.js';
import { DECISIONS } from './helpers.js';

test('parses an example PDR: fields, sections, options, decision', () => {
  const p = parsePdr(readFileSync(join(DECISIONS, '0013-add-adyen-for-eu-card-payments.md'), 'utf8'), 'decisions/0013-add-adyen-for-eu-card-payments.md');
  assert.equal(p.number, 13);
  assert.equal(p.fileNumber, 13);
  assert.equal(p.status, 'accepted');
  assert.deepEqual(p.supersedes, [1]);
  assert.deepEqual(p.deciders, ['PM', 'Finance', 'EM']);
  assert.equal(p.options.length, 2);
  assert.equal(p.options.find((o) => o.chosen)?.text, 'Route EU cards through Adyen, keep Stripe for everything else');
  assert.match(p.decision, /^From 1 December, EU-issued cards go through Adyen/);
  assert.ok(p.sections.consequences.line > 20);
});

test('status aliases, numbers and options parsing', () => {
  assert.equal(parsePdr('---\nstatus: Approved\n---\n', 'x/0001-a.md').status, 'accepted');
  assert.equal(parsePdr('---\nstatus: maybe\n---\n', 'x/0001-a.md').status, 'invalid');
  assert.deepEqual(numbers('PDR-0012, 3'), [12, 3]);
  assert.deepEqual(parseOptions('- A\n- **B** (chosen)\n- [x] C\n- _placeholder_'), [{ text: 'A', chosen: false }, { text: 'B', chosen: true }, { text: 'C', chosen: true }]);
  assert.equal(fileName(7, 'Let’s ship: one page!'), '0007-let-s-ship-one-page.md');
});

test('renderPdr output parses back to the same record', () => {
  const md = renderPdr({ number: 21, title: 'Ship it', date: '2026-12-01', owner: 'PM', tags: ['x'], supersedes: [4], links: ['ABC-1'], context: 'Because.', options: [{ text: 'A', chosen: true }, { text: 'B', chosen: false }], decision: 'We ship A.' });
  const p = parsePdr(md, 'decisions/0021-ship-it.md');
  assert.equal(p.number, 21);
  assert.equal(p.title, 'Ship it');
  assert.deepEqual(p.supersedes, [4]);
  assert.equal(p.decision, 'We ship A.');
  assert.equal(p.options.length, 2);
});

test('updateFrontMatter keeps the body byte-for-byte', () => {
  const src = '---\nid: 2\nstatus: accepted\ncustom: kept\n---\n\n# 0002. X\n\nBody *with* | pipes\n';
  const out = updateFrontMatter(src, { status: 'superseded', superseded_by: 9 });
  assert.ok(out.endsWith('\n# 0002. X\n\nBody *with* | pipes\n'));
  assert.match(out, /status: superseded/);
  assert.match(out, /superseded_by: 9/);
  assert.match(out, /custom: kept/);
});
