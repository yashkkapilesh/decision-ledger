import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadLedger, summarise, reversals, nextNumber, supersede, addDecision, indexMarkdown, statusText, find, confined, ledgerFromFiles, effectiveStatus } from '../src/ledger.js';
import { DECISIONS, tmpLedger, pdr } from './helpers.js';

test('loads the example ledger and summarises it', () => {
  const l = loadLedger(DECISIONS, 'examples/decisions');
  assert.equal(l.entries.length, 15);
  const s = summarise(l);
  assert.deepEqual([s.inForce, s.superseded, s.proposed, s.rejected], [9, 3, 2, 1]);
  assert.equal(s.first, '2026-03-12');
  assert.equal(s.medianLifespan, 119);
  assert.equal(nextNumber(l), 16);
});

test('reversals carry lifespans; effective status follows supersedes even when the old file forgot', () => {
  const l = loadLedger(DECISIONS);
  assert.deepEqual(reversals(l).map((r) => [r.from.number, r.to.number, r.days]), [[1, 13, 236], [2, 6, 70], [5, 11, 119]]);
  assert.equal(statusText(l, /** @type {any} */ (find(l, 2))), 'Superseded by 0006');
  const m = ledgerFromFiles([{ name: '0001-a.md', text: pdr({ id: '1', title: 'A', status: 'accepted', date: '2026-01-01' }) }, { name: '0002-b.md', text: pdr({ id: '2', title: 'B', status: 'accepted', date: '2026-02-01', supersedes: '[1]' }) }]);
  assert.equal(effectiveStatus(m, m.entries[0]), 'superseded');
});

test('supersede updates both files', () => {
  const dir = tmpLedger();
  supersede(join(dir, 'decisions'), 9, 15);
  const l = loadLedger(join(dir, 'decisions'));
  assert.equal(find(l, 9)?.status, 'superseded');
  assert.equal(find(l, 9)?.supersededBy, 15);
  assert.deepEqual(find(l, 15)?.supersedes, [9]);
  assert.throws(() => supersede(join(dir, 'decisions'), 3, 3), /itself/);
  assert.throws(() => supersede(join(dir, 'decisions'), 99, 3), /No decision 0099/);
});

test('addDecision refuses to overwrite; index lists struck-through reversals', () => {
  const dir = tmpLedger();
  const d = join(dir, 'decisions');
  const r = addDecision(d, { number: 16, title: 'New thing', date: '2026-12-01', decision: 'Do it.' });
  assert.ok(readdirSync(d).includes(r.name));
  assert.throws(() => addDecision(d, { number: 16, title: 'New thing', date: '2026-12-01', decision: 'x' }), /already exists/);
  const md = indexMarkdown(loadLedger(d));
  assert.match(md, /\| 0001 \| 2026-03-12 \| \[~~Stripe as the only payment processor~~\]/);
  assert.match(md, /16 decisions recorded/);
  assert.throws(() => confined(d, '../escape.md'), /outside/);
  assert.match(readFileSync(join(d, r.name), 'utf8'), /^---\nid: 16\n/);
});
