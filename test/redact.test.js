import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRedactor } from '../src/redact.js';
import { detect } from '../src/detect.js';
import { loadConversation } from '../src/ingest.js';
import { SLACK } from './helpers.js';

test('redacts emails, phone numbers and names (people become roles); keeps dates and tickets', () => {
  const r = makeRedactor({ on: true, people: new Map([['Sam Okafor', 'Finance']]), names: ['Lena'] });
  assert.equal(r.text('Mail ap@larkspur.example or call +44 20 7946 0958, ask Sam or @Sam Okafor and Lena. PAY-260 on 2026-12-01, 3 sprints.'), 'Mail [email] or call [phone], ask [Finance] or [Finance] and [a teammate]. PAY-260 on 2026-12-01, 3 sprints.');
  assert.equal(r.person('Sam Okafor', 'Finance'), 'Finance');
  assert.equal(makeRedactor().text('a@b.co'), 'a@b.co');
});

test('--redact leaves no participant names, emails or phones in detection output', () => {
  const d = detect(loadConversation(SLACK), { redact: true });
  const json = JSON.stringify(d);
  for (const n of ['Priya', 'Marco', 'Aiko', 'Sam', 'Lena', 'Tom', 'Ines', 'larkspur.example/ap', 'ap@', '7946']) assert.ok(!json.includes(n), n);
  assert.ok(JSON.stringify(detect(loadConversation(SLACK))).includes('Priya'));
});
