import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFrontMatter, stringifyFrontMatter } from '../src/frontmatter.js';

test('parses scalars, inline lists, block lists and quoted strings', () => {
  const r = parseFrontMatter('---\nid: 7\ntitle: "Tax: inclusive"\nstatus: accepted\ntags: [pricing, "a, b"]\ndeciders:\n  - PM\n  - EM\nsuperseded_by:\nok: true\n---\n# Body\n');
  assert.equal(r.error, null);
  assert.deepEqual(r.data, { id: 7, title: 'Tax: inclusive', status: 'accepted', tags: ['pricing', 'a, b'], deciders: ['PM', 'EM'], superseded_by: null, ok: true });
  assert.equal(r.body, '# Body\n');
  assert.equal(r.keyLines.status, 4);
});

test('reports missing or unclosed front matter, ignores prototype keys', () => {
  assert.equal(parseFrontMatter('# no fm').data, null);
  assert.match(String(parseFrontMatter('---\nid: 1\n# never closed').error), /not closed/);
  const r = parseFrontMatter('---\n__proto__: x\nid: 1\n---\n');
  assert.equal(Object.getPrototypeOf(r.data), Object.prototype);
  assert.equal(r.data?.id, 1);
  assert.match(String(parseFrontMatter('---\nnot a pair\n---\n').error), /cannot read/);
});

test('stringify round-trips and quotes risky values', () => {
  const data = { id: 3, title: 'Apple Pay: launch', tags: ['ux', 'a, b'], supersedes: [1, 2], owner: null, date: '2026-01-02', n: '42' };
  const text = stringifyFrontMatter(data, ['id', 'title']);
  assert.match(text, /^---\nid: 3\ntitle: "Apple Pay: launch"\n/);
  assert.match(text, /supersedes: \[1, 2\]/);
  assert.match(text, /n: "42"/);
  const back = parseFrontMatter(text + 'body').data;
  assert.equal(back?.title, 'Apple Pay: launch');
  assert.deepEqual(back?.tags, ['ux', 'a, b']);
  assert.equal(back?.n, '42');
  assert.equal(back?.owner, null);
});
