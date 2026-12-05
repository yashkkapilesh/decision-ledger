import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadConversation, slackText, fromText, fromSlack, conversationFromText } from '../src/ingest.js';
import { SLACK, tmpEmpty } from './helpers.js';

test('Slack export folder: users.json titles become roles; threads and reactions kept', () => {
  const c = loadConversation(SLACK, { label: 'examples/slack-export' });
  assert.equal(c.kind, 'slack');
  const m = c.messages.find((x) => x.text.startsWith('Final call'));
  assert.equal(m?.author, 'Priya Raman');
  assert.equal(m?.role, 'PM');
  assert.equal(m?.reactions, 3);
  assert.equal(m?.date, '2026-12-01');
  assert.equal(m?.time, '10:02');
  assert.notEqual(m?.thread, m?.id);
  assert.ok(c.messages.every((x, i, a) => !i || Number(a[i - 1].id) <= Number(x.id)));
});

test('Slack markup is converted to plain text', () => {
  const names = new Map([['U1', 'Sam']]);
  assert.equal(slackText('<@U1> see <https://a.example|plan> in <#C1|general> &amp; <!here>', names), '@Sam see plan (https://a.example) in #general & @here');
});

test('single JSON file and conversations.history shape; bad JSON is a clear error', () => {
  const dir = tmpEmpty();
  writeFileSync(join(dir, 'h.json'), JSON.stringify({ ok: true, messages: [{ ts: '1764583200.0001', user: 'U9', text: 'We decided to ship.', user_profile: { real_name: 'Ana', title: 'Engineering Manager' } }, { ts: '1764583300.0001', subtype: 'channel_join', text: 'joined' }] }));
  const c = loadConversation(join(dir, 'h.json'));
  assert.equal(c.messages.length, 1);
  assert.equal(c.messages[0].role, 'EM');
  writeFileSync(join(dir, 'bad.json'), '{nope');
  assert.throws(() => loadConversation(join(dir, 'bad.json')), /not valid JSON/);
  mkdirSync(join(dir, 'chan'));
  writeFileSync(join(dir, 'chan', '2026-12-01.json'), '[]');
  assert.equal(loadConversation(join(dir, 'chan')).messages.length, 0);
  assert.equal(fromSlack([null, { text: 'x' }, 5], { channel: 'c', file: 'f' }).length, 0);
});

test('chat logs and notes: timestamps, speakers, inline roles, date headings, sections', () => {
  const ms = fromText('## 2026-11-02 Sync\n[2026-11-03 10:42] Priya (Product Manager): We decided X.\n[09:00] Marco: ok\nTom (Support): fine\n- Decision: ship Y.\n\n## Other\nplain note', { file: 'n.md' });
  assert.equal(ms[0].date, '2026-11-03');
  assert.equal(ms[0].role, 'PM');
  assert.equal(ms[0].author, 'Priya');
  assert.equal(ms[1].time, '09:00');
  assert.equal(ms[1].date, '2026-11-02');
  assert.equal(ms[2].role, 'Support');
  assert.equal(ms[3].author, '');
  assert.equal(ms[3].text, 'Decision: ship Y.');
  assert.equal(ms[3].line, 5);
  assert.notEqual(ms[4].thread, ms[3].thread);
  assert.equal(conversationFromText('[{"ts":"1.0","text":"hi"}]').kind, 'slack');
});
