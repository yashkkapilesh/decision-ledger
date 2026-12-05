// Command-line interface. Zero dependencies; hand-rolled argument parsing.
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve, basename, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLedger, nextNumber, addDecision, supersede, indexMarkdown, find, statusText } from './ledger.js';
import { loadConversation } from './ingest.js';
import { detect, DEFAULT_MIN_CONFIDENCE } from './detect.js';
import { planCapture, writeCapture } from './capture.js';
import { lint } from './lint.js';
import { search } from './search.js';
import { buildReport } from './report.js';
import { toHtml, toSvg, toTerminal, detectTerminal, toMarkdown, toSarif, toJson, badge, wrapCols } from './render/index.js';
import { llmSummaries, detectProvider, promptFor } from './llm.js';
import { pullChannel } from './slack.js';
import { serve } from './mcp.js';
import { loadConfig } from './config.js';
import { STATUSES } from './pdr.js';
import { isIsoDate, num, pl, today as todayFn } from './util.js';
import { VERSION } from './version.js';

const HERE = dirname(fileURLToPath(import.meta.url));
export const EXAMPLES = resolve(HERE, '..', 'examples');

const HELP = `decision-ledger ${VERSION} - product decision records that don't vanish into Slack.
Find decisions in Slack exports and meeting notes, file them as PDRs in
decisions/NNNN-title.md, then index, search, supersede and lint the ledger.

Usage:
  decision-ledger detect <slack-export|notes>   find decisions in a conversation
  decision-ledger capture <slack-export|notes>  draft PDRs for them into the ledger
  decision-ledger new "<title>" [options]       log a decision by hand
  decision-ledger index                         write decisions/README.md
  decision-ledger search "<query>"              ranked search
  decision-ledger show <number>                 print one decision
  decision-ledger supersede <old> --by <new>    record a reversal on both files
  decision-ledger lint                          check every record (CI gate)
  decision-ledger report [--from <input>]       ledger report: terminal, html, md, json
  decision-ledger demo [--out DIR]              keyless demo on the bundled examples
  decision-ledger slack-pull --channel C123     optional: pull a channel (SLACK_BOT_TOKEN)
  decision-ledger mcp                           run the MCP server (stdio)

Common options:
  --dir DIR             ledger directory (default: decisions, or "dir" in config)
  --project NAME        name shown in reports (default: config or folder name)
  --today YYYY-MM-DD    reference date for stale proposals (default: today)
  --format F            terminal | json | md, plus html (report) and sarif (lint)
  -o, --output FILE     write to FILE instead of stdout
  --config FILE         config file (default: ./.decision-ledger.json if present)
  --no-color            disable colours (also NO_COLOR=1)

detect / capture:
  --min-confidence N    0..1, default ${DEFAULT_MIN_CONFIDENCE}
  --redact              replace emails, phone numbers and people's names (people
                        become their role) in everything written or printed
  --names "A,B"         extra names to redact
  --roles FILE          JSON map of person or Slack user id to role
  --dry-run             capture: print the drafts instead of writing them
  --all                 capture: also draft decisions already in the ledger
  --llm                 capture, opt-in: add a labelled LLM summary of the
                        context (BYOK); never changes detection or scores

new:
  --decision TEXT --context TEXT --owner ROLE --status S --date D
  --options "A; B; C" --chosen N --tags a,b --links a,b --supersedes N

lint:   --max-warnings N   exit 1 when warnings exceed N (errors always exit 1)
index:  --check            exit 1 if decisions/README.md is out of date
report: --from INPUT       also show decisions found in a conversation
        --card FILE        write the 1200x630 SVG share card
        --badge            print a shields.io badge snippet

Exit codes: 0 ok, 1 lint errors / gate failed / index out of date, 2 usage or input error.`;

/**
 * @typedef {object} Args
 * @property {string[]} _
 * @property {Record<string, string|boolean>} flags
 */

const BOOL = new Set(['dry-run', 'redact', 'all', 'llm', 'check', 'badge', 'no-color', 'help', 'version', 'json', 'verbose']);
const ALIASES = /** @type {Record<string,string>} */ ({ o: 'output', h: 'help', v: 'version', d: 'dir' });

export class UsageError extends Error {}

/**
 * @param {string[]} argv
 * @returns {Args}
 */
export function parseArgs(argv) {
  /** @type {Args} */ const a = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const x = argv[i];
    if (x === '--') {
      a._.push(...argv.slice(i + 1));
      break;
    }
    const m = /^--?([a-zA-Z][\w-]*)(?:=(.*))?$/.exec(x);
    if (m && !/^-\d/.test(x)) {
      const key = ALIASES[m[1]] ?? m[1];
      if (m[2] !== undefined) a.flags[key] = m[2];
      else if (BOOL.has(key)) a.flags[key] = true;
      else {
        const v = argv[i + 1];
        if (v === undefined || (v.startsWith('-') && v.length > 1 && !/^-\d/.test(v))) throw new UsageError(`Missing value for --${key}`);
        a.flags[key] = v;
        i++;
      }
    } else a._.push(x);
  }
  return a;
}

/**
 * @param {Args} a
 * @param {string} k
 */
const str = (a, k) => (typeof a.flags[k] === 'string' ? /** @type {string} */ (a.flags[k]) : undefined);

/**
 * @param {string|undefined} v
 * @param {string} name
 */
function int(v, name) {
  if (v === undefined) return undefined;
  if (!/^\d+$/.test(v)) throw new UsageError(`--${name} must be a non-negative integer`);
  return Number(v);
}

/**
 * @param {string|undefined} v
 */
const csv = (v) => (v ? v.split(/\s*,\s*/).filter(Boolean) : []);

/**
 * @param {string} path
 * @param {string} content
 */
function put(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content.endsWith('\n') ? content : content + '\n');
}

/**
 * @typedef {object} IO
 * @property {(s:string)=>void} out
 * @property {(s:string)=>void} err
 * @property {boolean} color
 * @property {string} cwd
 * @property {Record<string,string|undefined>} env
 */

/**
 * Shared context: config, ledger dir, project, today.
 * @param {IO} io
 * @param {Args} a
 */
function ctx(io, a) {
  const config = loadConfig(str(a, 'config'), io.cwd);
  const dirArg = str(a, 'dir') ?? config.dir ?? 'decisions';
  const dir = resolve(io.cwd, dirArg);
  const label = relative(io.cwd, dir).replace(/\\/g, '/') || '.';
  const t = str(a, 'today') ?? todayFn(io.env);
  if (!isIsoDate(t)) throw new UsageError('--today must be YYYY-MM-DD');
  const project = str(a, 'project') ?? config.project ?? titleFromDir(io.cwd);
  return { config, dir, label: label.startsWith('..') ? dir : label, today: t, project };
}

/**
 * @param {string} cwd
 */
function titleFromDir(cwd) {
  const b = basename(resolve(cwd)) || 'Product';
  return b.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
}

/**
 * Roles from --roles FILE merged over config roles.
 * @param {IO} io
 * @param {Args} a
 * @param {import('./config.js').Config} config
 */
function roles(io, a, config) {
  const f = str(a, 'roles');
  if (!f) return config.roles;
  try {
    const j = JSON.parse(readFileSync(resolve(io.cwd, f), 'utf8'));
    return { ...(config.roles ?? {}), ...Object.fromEntries(Object.entries(j).filter(([, v]) => typeof v === 'string')) };
  } catch (e) {
    throw new UsageError(`--roles ${f}: ${/** @type {Error} */ (e).message}`);
  }
}

/**
 * Load + detect, shared by detect / capture / report --from.
 * @param {IO} io
 * @param {Args} a
 * @param {string} input
 * @param {ReturnType<typeof ctx>} c
 * @param {string} [label]
 */
function runDetect(io, a, input, c, label) {
  const abs = resolve(io.cwd, input);
  const conv = loadConversation(abs, { label: label ?? (relative(io.cwd, abs).replace(/\\/g, '/') || input), roles: roles(io, a, c.config) });
  const ledger = loadLedger(c.dir, c.label);
  const minRaw = str(a, 'min-confidence');
  const min = minRaw === undefined ? (c.config.minConfidence ?? DEFAULT_MIN_CONFIDENCE) : Number(minRaw);
  if (!Number.isFinite(min) || min < 0 || min > 1) throw new UsageError('--min-confidence must be between 0 and 1');
  const d = detect(conv, { minConfidence: min, ledger, redact: !!a.flags.redact, names: [...csv(str(a, 'names')), ...(c.config.redactNames ?? [])] });
  return { d, ledger };
}

/**
 * Write or print.
 * @param {IO} io
 * @param {Args} a
 * @param {string} body
 * @param {string} [note]
 */
function emit(io, a, body, note) {
  const output = str(a, 'output');
  if (output) {
    put(resolve(io.cwd, output), body);
    io.err(`${note ? `${note} → ` : 'Wrote '}${output}`);
  } else io.out(body.replace(/\n$/, ''));
}

/**
 * @param {IO} io
 * @param {Args} a
 * @param {string} [forced]
 */
function cmdDetect(io, a, forced) {
  const input = forced ?? a._[1];
  if (!input) throw new UsageError('detect: give a Slack export (folder or .json) or a notes file');
  const c = ctx(io, a);
  const { d } = runDetect(io, a, input, c);
  const fmt = (str(a, 'format') ?? (a.flags.json ? 'json' : 'terminal')).toLowerCase();
  if (fmt === 'json') emit(io, a, JSON.stringify(d, null, 2));
  else if (fmt === 'md' || fmt === 'markdown') emit(io, a, d.candidates.map((x) => `- **${x.title}** (${x.confidence.toFixed(2)}, ${x.owner}, ${x.date})\n  > ${x.statement}`).join('\n') || 'No decisions found.');
  else if (fmt === 'terminal' || fmt === 'text') emit(io, a, detectTerminal(d, { color: io.color && !str(a, 'output'), verbose: !!a.flags.verbose }));
  else throw new UsageError(`Unknown --format "${fmt}"`);
  return 0;
}

/**
 * @param {IO} io
 * @param {Args} a
 */
async function cmdCapture(io, a) {
  const input = a._[1];
  if (!input) throw new UsageError('capture: give a Slack export (folder or .json) or a notes file');
  const c = ctx(io, a);
  const { d, ledger } = runDetect(io, a, input, c);
  const { planned, skipped } = planCapture(d.candidates, ledger, { all: !!a.flags.all, date: c.today });
  const dry = !!a.flags['dry-run'];
  if (a.flags.llm) {
    const provider = detectProvider(io.env);
    if (provider && dry) {
      io.err(`--llm --dry-run: would send to ${provider.name} (${provider.model}):`);
      for (const p of planned) io.err(`--- ${p.candidate.title}\n${promptFor(p)}`);
    } else {
      const r = await llmSummaries(planned, { env: io.env, log: io.err });
      if (r.provider) io.err(`decision-ledger: added ${r.added} LLM summaries (labelled unverified); ${r.failed} discarded.`);
    }
  }
  const res = writeCapture(c.dir, planned, { dryRun: dry });
  if (dry) for (const w of res.written) io.out(`===== ${c.label}/${w.name} =====\n${w.content}`);
  const verb = dry ? 'Would write' : 'Wrote';
  io.out(`${verb} ${res.written.length} ${pl(res.written.length, 'draft')} to ${c.label}/ from ${d.candidates.length} ${pl(d.candidates.length, 'decision')} found in ${d.messages} messages.`);
  for (const w of res.written) io.out(`  ${w.name}`);
  for (const u of res.updated) io.out(`  ${u}  marked superseded (the draft settles it)`);
  for (const s of skipped) io.out(`  skipped "${s.candidate.title}": ${s.reason}`);
  if (!dry && res.written.length) io.out(`Next: review the drafts (owner, consequences), then run decision-ledger index.`);
  return 0;
}

/**
 * @param {IO} io
 * @param {Args} a
 */
function cmdNew(io, a) {
  const title = a._.slice(1).join(' ').trim();
  if (!title) throw new UsageError('new: give a title in quotes');
  const c = ctx(io, a);
  const ledger = loadLedger(c.dir, c.label);
  const status = (str(a, 'status') ?? 'accepted').toLowerCase();
  if (!STATUSES.includes(status)) throw new UsageError(`--status must be one of ${STATUSES.join(', ')}`);
  const date = str(a, 'date') ?? c.today;
  if (!isIsoDate(date)) throw new UsageError('--date must be YYYY-MM-DD');
  const chosen = int(str(a, 'chosen'), 'chosen');
  const options = (str(a, 'options') ?? '').split(';').map((s) => s.trim()).filter(Boolean).map((text, i) => ({ text, chosen: chosen === i + 1 }));
  const sup = int(str(a, 'supersedes'), 'supersedes');
  if (sup !== undefined && !find(ledger, sup)) throw new UsageError(`--supersedes ${sup}: no such decision in ${c.label}`);
  const n = nextNumber(ledger);
  const r = addDecision(c.dir, {
    number: n,
    title,
    status,
    date,
    owner: str(a, 'owner') ?? '',
    tags: csv(str(a, 'tags')),
    links: csv(str(a, 'links')),
    context: str(a, 'context') ?? '',
    options,
    decision: str(a, 'decision') ?? `_Write the decision in one or two sentences._`,
  }, { dryRun: !!a.flags['dry-run'] });
  if (a.flags['dry-run']) {
    io.out(r.content);
    return 0;
  }
  if (sup !== undefined) supersede(c.dir, sup, n);
  io.out(`Wrote ${c.label}/${r.name}${sup !== undefined ? ` (supersedes ${num(sup)}, which is now marked superseded)` : ''}`);
  return 0;
}

/**
 * @param {IO} io
 * @param {Args} a
 */
function cmdIndex(io, a) {
  const c = ctx(io, a);
  const ledger = loadLedger(c.dir, c.label);
  const md = indexMarkdown(ledger);
  const target = str(a, 'output') ? resolve(io.cwd, /** @type {string} */ (str(a, 'output'))) : join(c.dir, 'README.md');
  if (a.flags.check) {
    const cur = existsSync(target) ? readFileSync(target, 'utf8') : '';
    if (cur !== md) {
      io.err(`decision-ledger: ${relative(io.cwd, target)} is out of date. Run decision-ledger index.`);
      return 1;
    }
    io.out('Index is up to date.');
    return 0;
  }
  if (a.flags['dry-run']) {
    io.out(md);
    return 0;
  }
  put(target, md);
  io.out(`Wrote ${relative(io.cwd, target).replace(/\\/g, '/')} (${ledger.entries.length} ${pl(ledger.entries.length, 'entry', 'entries')})`);
  return 0;
}

/**
 * @param {IO} io
 * @param {Args} a
 */
function cmdSearch(io, a) {
  const q = a._.slice(1).join(' ').trim();
  if (!q) throw new UsageError('search: give a query');
  const c = ctx(io, a);
  const ledger = loadLedger(c.dir, c.label);
  const hits = search(ledger, q, { status: str(a, 'status'), tag: str(a, 'tag'), limit: int(str(a, 'limit'), 'limit') ?? 10 });
  if (a.flags.json || str(a, 'format') === 'json') {
    io.out(JSON.stringify(hits.map((h) => ({ number: h.pdr.number, title: h.pdr.title, status: h.status, date: h.pdr.date, owner: h.pdr.owner, file: h.pdr.file, score: h.score, snippet: h.snippet })), null, 2));
    return 0;
  }
  if (!hits.length) {
    io.out(`No decisions match "${q}".`);
    return 0;
  }
  for (const h of hits) {
    io.out(`${num(/** @type {number} */ (h.pdr.number ?? 0))}  ${h.pdr.title}  (${statusText(ledger, h.pdr)}, ${h.pdr.date || 'no date'}, ${h.pdr.owner || 'no owner'})`);
    for (const l of wrapCols(h.snippet, 74)) io.out(`      ${l}`);
  }
  return 0;
}

/**
 * @param {IO} io
 * @param {Args} a
 */
function cmdShow(io, a) {
  const n = int(a._[1]?.replace(/^0+(?=\d)/, ''), 'number');
  if (n === undefined) throw new UsageError('show: give a decision number');
  const c = ctx(io, a);
  const ledger = loadLedger(c.dir, c.label);
  const e = find(ledger, n);
  if (!e) throw new UsageError(`No decision ${num(n)} in ${c.label}`);
  if (a.flags.json || str(a, 'format') === 'json') io.out(JSON.stringify({ number: e.number, title: e.title, status: e.status, effective: statusText(ledger, e), date: e.date, owner: e.owner, deciders: e.deciders, tags: e.tags, supersedes: e.supersedes, supersededBy: e.supersededBy, links: e.links, decision: e.decision, options: e.options, file: e.file, text: e.text }, null, 2));
  else io.out(`${e.file}  (${statusText(ledger, e)})\n\n${e.text.trim()}`);
  return 0;
}

/**
 * @param {IO} io
 * @param {Args} a
 */
function cmdSupersede(io, a) {
  const oldN = int(a._[1], 'old');
  const by = int(str(a, 'by') ?? a._[2], 'by');
  if (oldN === undefined || by === undefined) throw new UsageError('supersede: decision-ledger supersede <old> --by <new>');
  const c = ctx(io, a);
  const r = supersede(c.dir, oldN, by, { dryRun: !!a.flags['dry-run'] });
  io.out(`${a.flags['dry-run'] ? 'Would mark' : 'Marked'} ${num(oldN)} superseded by ${num(by)}: updated ${r.files.join(' and ')}.`);
  return 0;
}

/**
 * @param {IO} io
 * @param {Args} a
 */
function cmdLint(io, a) {
  const c = ctx(io, a);
  const ledger = loadLedger(c.dir, c.label);
  const r = lint(ledger, { today: c.today, config: { staleDays: c.config.staleDays, rules: c.config.rules } });
  const fmt = (str(a, 'format') ?? (a.flags.json ? 'json' : 'terminal')).toLowerCase();
  if (fmt === 'json') emit(io, a, JSON.stringify(r, null, 2));
  else if (fmt === 'sarif') emit(io, a, JSON.stringify(toSarif(r), null, 2));
  else if (fmt === 'md' || fmt === 'markdown') emit(io, a, toMarkdown(buildReport(ledger, { lint: r, today: c.today, project: c.project })));
  else if (fmt === 'terminal' || fmt === 'text') {
    const red = (/** @type {string} */ s) => (io.color ? `\x1b[31m${s}\x1b[0m` : s);
    const yel = (/** @type {string} */ s) => (io.color ? `\x1b[33m${s}\x1b[0m` : s);
    const lines = [];
    let file = '';
    for (const f of r.findings) {
      if (f.file !== file) {
        file = f.file;
        lines.push('', file);
      }
      const lead = `  ${String(f.line).padStart(4)}  ${f.severity === 'error' ? red('error  ') : yel('warning')}  ${f.rule}  `;
      const w = 4 + 2 + 7 + 2 + 6 + 2 + 2;
      const body = wrapCols(f.message, 80 - w);
      lines.push(lead + body[0], ...body.slice(1).map((b) => ' '.repeat(w) + b));
      for (const l of wrapCols(`Fix: ${f.fix}`, 80 - w)) lines.push(' '.repeat(w) + (io.color ? `\x1b[2m${l}\x1b[0m` : l));
    }
    lines.push('', `${r.errors} ${pl(r.errors, 'error')}, ${r.warnings} ${pl(r.warnings, 'warning')}. ${r.clean} of ${r.total} ${pl(r.total, 'entry', 'entries')} clean.`);
    emit(io, a, lines.join('\n').replace(/^\n/, ''));
  } else throw new UsageError(`Unknown --format "${fmt}"`);
  const maxW = int(str(a, 'max-warnings'), 'max-warnings');
  if (r.errors) return 1;
  if (maxW !== undefined && r.warnings > maxW) {
    io.err(`decision-ledger: ${r.warnings} warnings > --max-warnings ${maxW}`);
    return 1;
  }
  return 0;
}

/**
 * @param {IO} io
 * @param {Args} a
 * @param {{from?: string, fromLabel?: string}} [o]
 */
function cmdReport(io, a, o = {}) {
  const c = ctx(io, a);
  const ledger = loadLedger(c.dir, c.label);
  const r = lint(ledger, { today: c.today, config: { staleDays: c.config.staleDays, rules: c.config.rules } });
  const from = o.from ?? str(a, 'from');
  const detection = from ? runDetect(io, a, from, c, o.fromLabel).d : null;
  const rep = buildReport(ledger, { lint: r, detection, today: c.today, project: c.project });
  const fmt = (str(a, 'format') ?? (a.flags.json ? 'json' : 'terminal')).toLowerCase();
  if (fmt === 'terminal' || fmt === 'text') emit(io, a, toTerminal(rep, { color: io.color && !str(a, 'output'), verbose: !!a.flags.verbose }));
  else if (fmt === 'html') emit(io, a, toHtml(rep), rep.finding);
  else if (fmt === 'md' || fmt === 'markdown') emit(io, a, toMarkdown(rep));
  else if (fmt === 'json') emit(io, a, JSON.stringify(toJson(rep), null, 2));
  else throw new UsageError(`Unknown --format "${fmt}"`);
  const card = str(a, 'card');
  if (card) {
    put(resolve(io.cwd, card), toSvg(rep));
    io.err(`Share card → ${card}`);
  }
  if (a.flags.badge) io.out(`\nBadge: ${badge(rep).markdown}`);
  return 0;
}

/**
 * Keyless demo on the bundled examples.
 * @param {IO} io
 * @param {Args} a
 */
function cmdDemo(io, a) {
  io.err('Demo on the bundled examples: a fictional checkout team\'s ledger (examples/decisions)\nand three days of its Slack channel (examples/slack-export). No API key, no network.\n');
  const dir = join(EXAMPLES, 'decisions');
  const base = parseArgs(['report', '--dir', dir, '--project', 'Checkout', '--today', str(a, 'today') ?? '2026-12-05', '--redact']);
  const code = cmdReport(io, { _: base._, flags: { ...base.flags, ...(a.flags['no-color'] ? { 'no-color': true } : {}) } }, { from: join(EXAMPLES, 'slack-export'), fromLabel: 'examples/slack-export' });
  const out = str(a, 'out');
  if (out) {
    const o = resolve(io.cwd, out);
    const reportArgs = { _: ['report'], flags: { ...base.flags } };
    const silent = { ...io, out: () => {}, err: () => {} };
    cmdReport(silent, { _: reportArgs._, flags: { ...reportArgs.flags, format: 'html', output: join(o, 'ledger.html'), card: join(o, 'card.svg') } }, { from: join(EXAMPLES, 'slack-export'), fromLabel: 'examples/slack-export' });
    io.out(`\nWrote the HTML ledger report and share card to ${out}/ (ledger.html, card.svg).`);
  } else {
    io.out('\nNext  decision-ledger demo --out ./demo-out     HTML report and share card');
    io.out('      decision-ledger capture examples/slack-export --dir examples/decisions --dry-run --redact');
  }
  return code;
}

/**
 * @param {IO} io
 * @param {Args} a
 */
async function cmdSlackPull(io, a) {
  const channel = str(a, 'channel');
  const out = str(a, 'out') ?? str(a, 'output');
  if (!channel || !out) throw new UsageError('slack-pull: --channel C0123ABCD --out DIR [--oldest YYYY-MM-DD]');
  const oldest = str(a, 'oldest');
  if (oldest && !isIsoDate(oldest)) throw new UsageError('--oldest must be YYYY-MM-DD');
  const r = await pullChannel({ channel, oldest, token: io.env.SLACK_BOT_TOKEN });
  const dir = resolve(io.cwd, out);
  put(join(dir, 'users.json'), JSON.stringify(r.users, null, 2));
  put(join(dir, channel, 'messages.json'), JSON.stringify(r.messages, null, 2));
  io.out(`Wrote ${r.messages.length} messages and ${r.users.length} users to ${out}/. Next: decision-ledger detect ${out}`);
  return 0;
}

/**
 * Main entry. Returns the exit code.
 * @param {string[]} argv
 * @param {{out?: (s:string)=>void, err?: (s:string)=>void, cwd?: string, color?: boolean, env?: Record<string,string|undefined>}} [o]
 */
export async function main(argv, o = {}) {
  /** @type {IO} */ const io = {
    out: o.out ?? ((s) => process.stdout.write(s + '\n')),
    err: o.err ?? ((s) => process.stderr.write(s + '\n')),
    cwd: o.cwd ?? process.cwd(),
    color: false,
    env: o.env ?? process.env,
  };
  try {
    const a = parseArgs(argv);
    io.color = o.color ?? (!a.flags['no-color'] && !io.env.NO_COLOR && !!process.stdout.isTTY);
    if (a.flags['no-color']) io.color = false;
    const cmd = a._[0];
    if (a.flags.version) {
      io.out(VERSION);
      return 0;
    }
    if (a.flags.help || !cmd || cmd === 'help') {
      io.out(HELP);
      return cmd || a.flags.help ? 0 : 2;
    }
    switch (cmd) {
      case 'detect':
        return cmdDetect(io, a);
      case 'capture':
        return await cmdCapture(io, a);
      case 'new':
      case 'log':
        return cmdNew(io, a);
      case 'index':
        return cmdIndex(io, a);
      case 'search':
        return cmdSearch(io, a);
      case 'show':
        return cmdShow(io, a);
      case 'supersede':
        return cmdSupersede(io, a);
      case 'lint':
        return cmdLint(io, a);
      case 'report':
        return cmdReport(io, a);
      case 'demo':
        return cmdDemo(io, a);
      case 'slack-pull':
        return await cmdSlackPull(io, a);
      case 'mcp':
        await serve();
        return 0;
      default:
        throw new UsageError(`Unknown command "${cmd}". Run decision-ledger --help.`);
    }
  } catch (e) {
    io.err(`decision-ledger: ${/** @type {Error} */ (e).message}`);
    return 2;
  }
}
