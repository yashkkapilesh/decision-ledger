import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { search } from '../src/search.js';
import { loadLedger, find } from '../src/ledger.js';
import { detect } from '../src/detect.js';
import { loadConversation } from '../src/ingest.js';
import { planCapture, writeCapture } from '../src/capture.js';
import { lint } from '../src/lint.js';
import { DECISIONS, SLACK, TODAY, tmpLedger } from './helpers.js';

test('search ranks title matches first and filters by status and tag', () => {
  const l = loadLedger(DECISIONS);
  const hits = search(l, 'guest checkout account');
  assert.deepEqual(hits.slice(0, 2).map((h) => h.pdr.number), [6, 2]);
  assert.equal(hits[1].status, 'superseded');
  assert.ok(search(l, 'adyen', { status: 'superseded' }).every((h) => h.status === 'superseded'));
  assert.ok(search(l, 'checkout', { tag: 'payments' }).every((h) => h.pdr.tags.includes('payments')));
  assert.deepEqual(search(l, 'zebra unicorn'), []);
  assert.equal(search(l, '13')[0].pdr.number, 13);
  assert.match(search(l, 'idempotency')[0].snippet, /idempotency key/);
});

test('capture plans drafts, skips reaffirmations, and settles proposals on write', () => {
  const dir = tmpLedger();
  const d = join(dir, 'decisions');
  const l = loadLedger(d);
  const det = detect(loadConversation(SLACK), { ledger: l, redact: true });
  const { planned, skipped } = planCapture(det.candidates, l, { date: TODAY });
  assert.deepEqual(planned.map((p) => p.draft.number), [16, 17, 18, 19]);
  assert.equal(skipped.length, 1);
  assert.match(skipped[0].reason, /reaffirms 0009/);
  assert.equal(planned[0].draft.decision, 'We drop saved cards on mobile web for v2 and revisit in Q1.');
  const res = writeCapture(d, planned);
  assert.equal(res.written.length, 4);
  assert.deepEqual(res.updated.sort(), ['0010-address-autocomplete-from-a-postal-api.md', '0012-saved-cards-on-mobile-web.md']);
  const after = loadLedger(d);
  assert.equal(find(after, 12)?.supersededBy, 16);
  assert.deepEqual(find(after, 16)?.supersedes, [12]);
  const text = readFileSync(join(d, readdirSync(d).find((n) => n.startsWith('0016')) ?? ''), 'utf8');
  assert.match(text, /\*\*Drop them for v2 and revisit in Q1\*\* \(chosen\)/);
  assert.ok(!/Priya|Marco|Aiko/.test(text));
  // the new drafts introduce no lint errors
  assert.equal(lint(after, { today: TODAY }).findings.filter((f) => f.severity === 'error' && f.number && f.number > 15).length, 0);
});
