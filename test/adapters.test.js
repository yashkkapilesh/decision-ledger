import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectProvider, assertSafeUrl, parseReply, llmSummaries, promptFor } from '../src/llm.js';
import { pullChannel } from '../src/slack.js';
import { planCapture } from '../src/capture.js';
import { detect } from '../src/detect.js';
import { loadConversation, fromSlack } from '../src/ingest.js';
import { loadLedger } from '../src/ledger.js';
import { DECISIONS, SLACK } from './helpers.js';

const planned = () => planCapture(detect(loadConversation(SLACK), { ledger: loadLedger(DECISIONS), redact: true }).candidates, loadLedger(DECISIONS)).planned;

test('provider detection from env, HTTPS only for remote endpoints', () => {
  assert.equal(detectProvider({}), null);
  assert.equal(detectProvider({ ANTHROPIC_API_KEY: 'k' })?.name, 'anthropic');
  assert.equal(detectProvider({ OPENAI_API_KEY: 'k', OPENAI_BASE_URL: 'https://x.example/v1' })?.url, 'https://x.example/v1/chat/completions');
  assert.equal(detectProvider({ OLLAMA_HOST: 'localhost:11434' })?.url, 'http://localhost:11434/api/chat');
  assert.throws(() => assertSafeUrl('http://evil.example'), /non-HTTPS/);
  assert.equal(parseReply('noise {"summary":"Short."} noise')?.summary, 'Short.');
  assert.equal(parseReply('{"nope":1}'), null);
});

test('LLM summaries are labelled, use only the draft text, and never touch detection (recorded fetch)', async () => {
  const p = planned();
  /** @type {any[]} */ const sent = [];
  const fetchImpl = /** @type {any} */ (async (/** @type {string} */ url, /** @type {any} */ init) => {
    sent.push({ url, body: JSON.parse(init.body), headers: init.headers });
    return { ok: true, json: async () => ({ content: [{ type: 'text', text: '{"summary":"Tokenisation would take three sprints, so the team chose to drop saved cards for v2."}' }] }) };
  });
  const conf = p.map((x) => x.candidate.confidence);
  const r = await llmSummaries(p, { env: { ANTHROPIC_API_KEY: 'test-key' }, fetchImpl, log: () => {} });
  assert.equal(r.added, 4);
  assert.match(String(p[0].draft.notes?.at(-1)), /^LLM summary \(unverified, anthropic\): Tokenisation/);
  assert.deepEqual(p.map((x) => x.candidate.confidence), conf);
  assert.equal(sent[0].body.messages[0].content, promptFor(p[0]));
  assert.ok(!JSON.stringify(sent).includes('Priya'));
  const none = await llmSummaries(planned(), { env: {}, log: () => {} });
  assert.equal(none.provider, null);
});

test('slack-pull adapter pages history, fetches threads and users (recorded fetch)', async () => {
  /** @type {string[]} */ const urls = [];
  const fetchImpl = /** @type {any} */ (async (/** @type {string} */ url, /** @type {any} */ init) => {
    urls.push(url);
    assert.equal(init.headers.authorization, 'Bearer xoxb-test');
    const u = new URL(url);
    const m = u.pathname.split('/').pop();
    let body;
    if (m === 'conversations.history') body = u.searchParams.get('cursor') ? { ok: true, messages: [{ ts: '1764583200.000100', user: 'U1', text: "Let's go with plan B." }] } : { ok: true, messages: [{ ts: '1764583100.000100', user: 'U1', text: 'Plan A or B?', reply_count: 1, thread_ts: '1764583100.000100' }], response_metadata: { next_cursor: 'c2' } };
    else if (m === 'conversations.replies') body = { ok: true, messages: [{ ts: '1764583100.000100', text: 'Plan A or B?' }, { ts: '1764583150.000100', user: 'U1', thread_ts: '1764583100.000100', text: 'B' }] };
    else body = { ok: true, user: { id: 'U1', name: 'ana', real_name: 'Ana', profile: { title: 'Product Manager' } } };
    return { ok: true, json: async () => body };
  });
  const r = await pullChannel({ channel: 'C0123ABCD', oldest: '2026-12-01', token: 'xoxb-test', fetchImpl });
  assert.equal(r.messages.length, 3);
  assert.equal(r.users[0].profile.title, 'Product Manager');
  assert.ok(urls.every((x) => x.startsWith('https://slack.com/api/')));
  assert.match(urls[0], /oldest=1796083200/);
  await assert.rejects(pullChannel({ channel: 'C0123ABCD', token: '' , fetchImpl }), /SLACK_BOT_TOKEN/);
  await assert.rejects(pullChannel({ channel: 'bad', token: 'x', fetchImpl }), /channel id/);
  assert.equal(fromSlack(r.messages, { channel: 'c', file: 'f' }).length, 3);
});
