#!/usr/bin/env node
// Regenerates the committed example outputs in examples/. `npm run examples`
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadLedger, indexMarkdown } from '../src/ledger.js';
import { loadConversation } from '../src/ingest.js';
import { detect } from '../src/detect.js';
import { lint } from '../src/lint.js';
import { buildReport } from '../src/report.js';
import { planCapture, writeCapture } from '../src/capture.js';
import { toHtml, toSvg, toTerminal, detectTerminal, toMarkdown, toSarif, toJson, badge } from '../src/render/index.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const TODAY = '2026-12-05';

/**
 * @param {{write?: boolean}} [o]
 * @returns {{path: string, content: string}[]}
 */
export function buildExamples(o = {}) {
  const cwd = process.cwd();
  process.chdir(ROOT);
  try {
    /** @type {{path: string, content: string}[]} */ const out = [];
    const add = (/** @type {string} */ path, /** @type {string} */ content) => out.push({ path, content: content.endsWith('\n') ? content : content + '\n' });
    const ledger = loadLedger('examples/decisions');
    const result = lint(ledger, { today: TODAY });
    const slack = detect(loadConversation('examples/slack-export'), { ledger, redact: true });
    const notes = detect(loadConversation('examples/meeting-notes.md'), { ledger, redact: true });
    const withSlack = buildReport(ledger, { lint: result, detection: slack, today: TODAY, project: 'Checkout' });
    const plain = buildReport(ledger, { lint: result, today: TODAY, project: 'Checkout' });

    add('examples/decisions/README.md', indexMarkdown(ledger));
    add('examples/output/ledger.html', toHtml(withSlack));
    add('examples/output/card.svg', toSvg(withSlack));
    add('examples/output/ledger-only.html', toHtml(plain));
    add('examples/output/ledger-only-card.svg', toSvg(plain));
    add('examples/output/ledger.md', toMarkdown(withSlack));
    add('examples/output/ledger.json', JSON.stringify(toJson(withSlack), null, 2));
    add('examples/output/report.txt', toTerminal(withSlack));
    add('examples/output/lint.sarif', JSON.stringify(toSarif(result), null, 2));
    add('examples/output/detect-slack.json', JSON.stringify(slack, null, 2));
    add('examples/output/detect-slack.txt', detectTerminal(slack));
    add('examples/output/detect-notes.txt', detectTerminal(notes));
    add('examples/output/badge.json', JSON.stringify(badge(plain).endpoint, null, 2));
    const { planned } = planCapture(slack.candidates, ledger, { date: TODAY });
    for (const w of writeCapture(join(ROOT, 'examples/decisions'), planned, { dryRun: true }).written) add(`examples/output/drafts/${w.name}`, w.content);

    if (o.write) {
      for (const f of out) {
        mkdirSync(dirname(join(ROOT, f.path)), { recursive: true });
        writeFileSync(join(ROOT, f.path), f.content);
      }
    }
    return out;
  } finally {
    process.chdir(cwd);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const files = buildExamples({ write: true });
  process.stdout.write(`Wrote ${files.length} example files.\n`);
}
