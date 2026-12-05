import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { main, parseArgs } from '../src/cli.js';
import { ROOT, SLACK, NOTES, io, tmpLedger, tmpEmpty } from './helpers.js';

test('argument parsing: flags, values, aliases, missing values', () => {
  const a = parseArgs(['report', '--dir', 'd', '-o', 'x.html', '--redact', '--min-confidence=0.7']);
  assert.deepEqual(a._, ['report']);
  assert.equal(a.flags.dir, 'd');
  assert.equal(a.flags.output, 'x.html');
  assert.equal(a.flags.redact, true);
  assert.equal(a.flags['min-confidence'], '0.7');
  assert.throws(() => parseArgs(['report', '--dir']), /Missing value/);
});

test('help, version, unknown command and usage errors', async () => {
  const h = io(ROOT);
  assert.equal(await main(['--help'], h.opts), 0);
  assert.match(h.out[0], /decision-ledger 0\.1\.0/);
  const v = io(ROOT);
  assert.equal(await main(['-v'], v.opts), 0);
  assert.equal(v.out[0], '0.1.0');
  const u = io(ROOT);
  assert.equal(await main(['nope'], u.opts), 2);
  assert.match(u.err[0], /Unknown command/);
  const m = io(ROOT);
  assert.equal(await main(['detect'], m.opts), 2);
  assert.equal(await main(['report', '--today', 'yesterday'], io(ROOT).opts), 2);
});

test('demo runs keyless and prints the ledger', async () => {
  const d = io(ROOT);
  assert.equal(await main(['demo'], d.opts), 0);
  const text = d.out.join('\n');
  assert.match(text, /4 decisions never left Slack/);
  assert.match(text, /0001 {3}12 Mar {2}Stripe as the only payment p…/);
  assert.ok(!/Priya|Marco/.test(text));
  const dir = tmpEmpty();
  assert.equal(await main(['demo', '--out', join(dir, 'o')], io(dir).opts), 0);
  assert.ok(existsSync(join(dir, 'o', 'ledger.html')) && existsSync(join(dir, 'o', 'card.svg')));
});

test('detect in json and md; capture --dry-run writes nothing; capture writes drafts', async () => {
  const dir = tmpLedger();
  const j = io(dir);
  assert.equal(await main(['detect', SLACK, '--format', 'json'], j.opts), 0);
  assert.equal(JSON.parse(j.out.join('\n')).candidates.length, 5);
  const md = io(dir);
  assert.equal(await main(['detect', NOTES, '--format', 'md'], md.opts), 0);
  assert.match(md.out[0], /\*\*Launch wallets one at a time, Apple Pay first\*\*/);
  const before = readdirSync(join(dir, 'decisions')).length;
  const dry = io(dir);
  assert.equal(await main(['capture', SLACK, '--dry-run', '--redact'], dry.opts), 0);
  assert.equal(readdirSync(join(dir, 'decisions')).length, before);
  assert.match(dry.out.join('\n'), /Would write 4 drafts/);
  const w = io(dir);
  assert.equal(await main(['capture', SLACK, '--redact'], w.opts), 0);
  assert.equal(readdirSync(join(dir, 'decisions')).length, before + 4);
});

test('new, supersede, show, search, index --check', async () => {
  const dir = tmpLedger();
  const n = io(dir);
  assert.equal(await main(['new', 'Google Pay in January', '--owner', 'PM', '--decision', 'Google Pay launches in January.', '--options', 'December; January', '--chosen', '2', '--tags', 'payments', '--supersedes', '3', '--date', '2026-12-04'], n.opts), 0);
  assert.match(n.out[0], /0016-google-pay-in-january\.md \(supersedes 0003/);
  const text = readFileSync(join(dir, 'decisions', '0016-google-pay-in-january.md'), 'utf8');
  assert.match(text, /\*\*January\*\* \(chosen\)/);
  assert.match(readFileSync(join(dir, 'decisions', '0003-cards-and-paypal-only-at-launch.md'), 'utf8'), /superseded_by: 16/);
  const s = io(dir);
  assert.equal(await main(['show', '0016'], s.opts), 0);
  assert.match(s.out[0], /In force/);
  const q = io(dir);
  assert.equal(await main(['search', 'google', 'pay', '--json'], q.opts), 0);
  assert.equal(JSON.parse(q.out.join('\n'))[0].number, 16);
  assert.equal(await main(['supersede', '9', '--by', '16'], io(dir).opts), 0);
  assert.equal(await main(['index', '--check'], io(dir).opts), 1);
  assert.equal(await main(['index'], io(dir).opts), 0);
  assert.equal(await main(['index', '--check'], io(dir).opts), 0);
  assert.equal(await main(['new', 'x', '--status', 'nope'], io(dir).opts), 2);
});

test('lint exit codes, formats and config file', async () => {
  const dir = tmpLedger();
  const l = io(dir);
  assert.equal(await main(['lint'], l.opts), 1);
  assert.match(l.out.join('\n'), /1 error, 7 warnings\. 10 of 15 entries clean\./);
  const s = io(dir);
  await main(['lint', '--format', 'sarif', '-o', 'lint.sarif'], s.opts);
  assert.equal(JSON.parse(readFileSync(join(dir, 'lint.sarif'), 'utf8')).runs[0].results.length, 8);
  writeFileSync(join(dir, '.decision-ledger.json'), JSON.stringify({ rules: { PDR010: 'warning' }, staleDays: 200 }));
  const c = io(dir);
  assert.equal(await main(['lint'], c.opts), 0);
  assert.match(c.out.join('\n'), /0 errors, 6 warnings/);
  assert.equal(await main(['lint', '--max-warnings', '2'], io(dir).opts), 1);
});

test('report writes html, card and badge', async () => {
  const dir = tmpLedger();
  const r = io(dir);
  assert.equal(await main(['report', '--format', 'html', '-o', 'out/l.html', '--card', 'out/c.svg', '--badge', '--project', 'Checkout', '--from', SLACK], r.opts), 0);
  assert.match(readFileSync(join(dir, 'out', 'l.html'), 'utf8'), /<h1>4 decisions never left Slack<\/h1>/);
  assert.match(readFileSync(join(dir, 'out', 'c.svg'), 'utf8'), /width="1200" height="630"/);
  assert.match(r.out.join('\n'), /img\.shields\.io\/badge\/decisions-/);
});
