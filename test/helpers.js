import { mkdtempSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const DECISIONS = join(ROOT, 'examples', 'decisions');
export const SLACK = join(ROOT, 'examples', 'slack-export');
export const NOTES = join(ROOT, 'examples', 'meeting-notes.md');
export const TODAY = '2026-12-05';

/** Fresh temp dir with a copy of the example ledger in ./decisions */
export function tmpLedger() {
  const dir = mkdtempSync(join(tmpdir(), 'decision-ledger-test-'));
  cpSync(DECISIONS, join(dir, 'decisions'), { recursive: true });
  return dir;
}

/** Empty temp dir */
export function tmpEmpty() {
  return mkdtempSync(join(tmpdir(), 'decision-ledger-test-'));
}

/**
 * Capture CLI output.
 * @param {string} cwd
 */
export function io(cwd) {
  /** @type {string[]} */ const out = [];
  /** @type {string[]} */ const err = [];
  return { out, err, opts: { cwd, color: false, env: { DECISION_LEDGER_TODAY: TODAY }, out: (/** @type {string} */ s) => out.push(s), err: (/** @type {string} */ s) => err.push(s) } };
}

/**
 * A minimal PDR file.
 * @param {Record<string, string>} fm
 * @param {string} [body]
 */
export function pdr(fm, body = '## Context\n\nWhy.\n\n## Options considered\n\n- **A** (chosen)\n- B\n\n## Decision\n\nWe do A.\n\n## Consequences\n\nSome.\n') {
  return `---\n${Object.entries(fm).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\n# Title\n\n${body}`;
}
