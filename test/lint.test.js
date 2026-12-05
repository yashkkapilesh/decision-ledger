import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lint } from '../src/lint.js';
import { loadLedger, ledgerFromFiles } from '../src/ledger.js';
import { RULES } from '../src/rules/index.js';
import { looksLikePerson, roleFromTitle } from '../src/roles.js';
import { DECISIONS, TODAY, pdr } from './helpers.js';

const ok = { id: '1', title: 'A', status: 'accepted', date: '2026-01-05', owner: 'PM' };
/** @param {{name: string, text: string}[]} files */
const run = (files, cfg = {}) => lint(ledgerFromFiles(files), { today: TODAY, config: cfg }).findings.map((f) => f.rule);

test('the example ledger has exactly the planted problems', () => {
  const r = lint(loadLedger(DECISIONS), { today: TODAY });
  assert.equal(r.errors, 1);
  assert.equal(r.warnings, 7);
  assert.equal(r.clean, 10);
  assert.deepEqual(r.findings.map((f) => `${f.number}:${f.rule}`), ['2:PDR010', '8:PDR008', '9:PDR007', '10:PDR011', '10:PDR012', '12:PDR011', '12:PDR012', '12:PDR013']);
});

test('a complete record is clean', () => {
  assert.deepEqual(run([{ name: '0001-a.md', text: pdr(ok) }]), []);
});

test('front matter, required fields, status, date and numbering', () => {
  assert.ok(run([{ name: '0001-a.md', text: '# no front matter\n' }]).includes('PDR001'));
  assert.ok(run([{ name: '0001-a.md', text: pdr({ id: '1', owner: 'PM' }) }]).includes('PDR002'));
  assert.ok(run([{ name: '0001-a.md', text: pdr({ ...ok, status: 'maybe' }) }]).includes('PDR003'));
  assert.ok(run([{ name: '0001-a.md', text: pdr({ ...ok, date: '2026-02-30' }) }]).includes('PDR004'));
  assert.ok(run([{ name: '0001-a.md', text: pdr({ ...ok, date: '2027-01-01' }) }]).includes('PDR004'));
  assert.ok(run([{ name: '0002-a.md', text: pdr(ok) }]).includes('PDR005'));
  assert.ok(run([{ name: 'a.md', text: pdr(ok) }]).includes('PDR005'));
  assert.equal(run([{ name: '0001-a.md', text: pdr(ok) }, { name: '0001-b.md', text: pdr(ok) }]).filter((r) => r === 'PDR005').length, 2);
});

test('sections, options, owner role, placeholders and consequences', () => {
  assert.ok(run([{ name: '0001-a.md', text: pdr(ok, '## Context\n\n## Decision\n\nX.\n') }]).includes('PDR006'));
  assert.ok(run([{ name: '0001-a.md', text: pdr(ok, '## Context\n\nWhy.\n\n## Options\n\n- **A**\n\n## Decision\n\nX.\n\n## Consequences\n\nY.\n') }]).includes('PDR007'));
  assert.ok(!run([{ name: '0001-a.md', text: pdr({ ...ok, status: 'rejected' }, '## Context\n\nWhy.\n\n## Decision\n\nNo.\n') }]).includes('PDR007'));
  assert.ok(run([{ name: '0001-a.md', text: pdr({ ...ok, owner: 'Dana Whitfield' }) }]).includes('PDR008'));
  assert.ok(run([{ name: '0001-a.md', text: pdr({ ...ok, owner: '' }) }]).includes('PDR008'));
  assert.ok(run([{ name: '0001-a.md', text: pdr(ok, '## Context\n\nWhy.\n\n## Options\n\n- A\n- B\n\n## Decision\n\nTBD next week.\n\n## Consequences\n\nY.\n') }]).includes('PDR012'));
  assert.ok(run([{ name: '0001-a.md', text: pdr(ok, '## Context\n\nWhy.\n\n## Options\n\n- A\n- B\n\n## Decision\n\nX.\n') }]).includes('PDR013'));
  assert.ok(looksLikePerson('Dana Whitfield') && looksLikePerson('dana@x.io'));
  for (const r of ['PM', 'Head of Product', 'Checkout team', 'Design', 'EM']) assert.ok(!looksLikePerson(r), r);
  assert.equal(roleFromTitle('Senior Product Manager'), 'PM');
  assert.equal(roleFromTitle('VP of Product'), 'Head of Product');
});

test('supersede links and pairs, stale proposals, severity overrides', () => {
  const a = pdr({ ...ok, status: 'superseded', superseded_by: '2' });
  const b = pdr({ ...ok, id: '2', date: '2026-02-01', supersedes: '[1]' });
  assert.deepEqual(run([{ name: '0001-a.md', text: a }, { name: '0002-b.md', text: b }]), []);
  assert.ok(run([{ name: '0001-a.md', text: a }]).includes('PDR009'));
  assert.ok(run([{ name: '0001-a.md', text: pdr(ok) }, { name: '0002-b.md', text: b }]).includes('PDR010'));
  assert.ok(run([{ name: '0001-a.md', text: a }, { name: '0002-b.md', text: pdr({ ...ok, id: '2' }) }]).includes('PDR010'));
  assert.ok(run([{ name: '0001-a.md', text: pdr({ ...ok, status: 'proposed', date: '2026-10-01' }) }]).includes('PDR011'));
  assert.ok(!run([{ name: '0001-a.md', text: pdr({ ...ok, status: 'proposed', date: '2026-10-01' }) }], { staleDays: 90 }).includes('PDR011'));
  assert.deepEqual(run([{ name: '0001-a.md', text: pdr({ ...ok, owner: '' }) }], { rules: { 'owner-role': 'off' } }), []);
  assert.equal(new Set(RULES.map((r) => r.id)).size, RULES.length);
});
