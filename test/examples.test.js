import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildExamples } from '../scripts/build-examples.js';
import { ROOT } from './helpers.js';
import { VERSION } from '../src/version.js';

test('committed example outputs are current (run npm run examples)', () => {
  for (const f of buildExamples()) assert.equal(readFileSync(join(ROOT, f.path), 'utf8'), f.content, `${f.path} is stale`);
});

test('package.json version matches src/version.js and has no runtime dependencies', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.version, VERSION);
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.type, 'module');
});
