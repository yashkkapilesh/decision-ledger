import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { handleMessage, serve } from '../src/mcp.js';
import { tmpLedger } from './helpers.js';

const dir = tmpLedger();
const call = (/** @type {string} */ name, /** @type {any} */ args, cwd = dir) => handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, { cwd, env: { DECISION_LEDGER_TODAY: '2026-12-05' } });

test('initialize and tools/list', () => {
  const r = handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
  assert.equal(r?.result.protocolVersion, '2025-03-26');
  assert.equal(r?.result.serverInfo.name, 'decision-ledger');
  const l = handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  assert.deepEqual(l?.result.tools.map((/** @type {any} */ t) => t.name), ['search_decisions', 'get_decision', 'log_decision', 'detect_decisions', 'lint_decisions']);
  assert.equal(handleMessage({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
});

test('search_decisions, get_decision, lint_decisions', () => {
  const s = call('search_decisions', { query: 'why did we add adyen' });
  assert.equal(s?.result.structuredContent.results[0].number, 13);
  const g = call('get_decision', { number: 1 });
  assert.equal(g?.result.structuredContent.effective, 'Superseded by 0013');
  assert.match(g?.result.structuredContent.markdown, /Stripe/);
  assert.equal(call('get_decision', { number: 99 })?.result.isError, true);
  assert.equal(call('lint_decisions', {})?.result.structuredContent.errors, 1);
});

test('log_decision writes (or previews) and can supersede', () => {
  const before = readdirSync(join(dir, 'decisions')).length;
  const dry = call('log_decision', { title: 'Refunds go to the original payment method', decision: 'Refunds go back to the card or PayPal used.', dry_run: true });
  assert.equal(dry?.result.structuredContent.written, false);
  assert.equal(readdirSync(join(dir, 'decisions')).length, before);
  const w = call('log_decision', { title: 'Refunds go to the original payment method', decision: 'Refunds go back to the card or PayPal used.', owner: 'Finance', options: ['Store credit', 'Original method'], chosen: 2, supersedes: 14 });
  assert.equal(w?.result.structuredContent.number, 16);
  assert.equal(call('get_decision', { number: 14 })?.result.structuredContent.effective, 'Superseded by 0016');
  assert.equal(call('log_decision', { title: 'x' })?.result.isError, true);
  assert.equal(call('log_decision', { title: 'x', decision: 'y', dir: '../../etc' })?.result.isError, true);
});

test('detect_decisions on pasted text', () => {
  const r = call('detect_decisions', { text: '[2026-12-04 10:00] Ana (PM): Final call: we ship refunds to store credit in the UK only.\n[2026-12-04 10:05] Ben (EM): Should we do the EU too?' });
  assert.equal(r?.result.structuredContent.candidates.length, 1);
  assert.equal(r?.result.structuredContent.candidates[0].owner, 'PM');
});

test('errors and the stdio transport', async () => {
  assert.equal(handleMessage({ jsonrpc: '2.0', id: 9, method: 'nope' })?.error.code, -32601);
  assert.equal(call('nope', {})?.error.code, -32602);
  assert.equal(handleMessage({ id: 1 })?.error.code, -32600);
  const input = new PassThrough();
  const output = new PassThrough();
  const chunks = [];
  output.on('data', (d) => chunks.push(d.toString()));
  const done = serve({ input, output, cwd: dir });
  input.write('{"jsonrpc":"2.0","id":1,"method":"ping"}\nnot json\n');
  input.end();
  await done;
  const lines = chunks.join('').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(lines[0], { jsonrpc: '2.0', id: 1, result: {} });
  assert.equal(lines[1].error.code, -32700);
});
