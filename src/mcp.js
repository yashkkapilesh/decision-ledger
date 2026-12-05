// Zero-dependency MCP server over stdio (newline-delimited JSON-RPC 2.0).
// Implements: initialize, notifications/initialized, ping, tools/list, tools/call.
import { createInterface } from 'node:readline';
import { loadLedger, find, nextNumber, addDecision, supersede, statusText, confined } from './ledger.js';
import { search } from './search.js';
import { lint } from './lint.js';
import { detect } from './detect.js';
import { conversationFromText } from './ingest.js';
import { STATUSES } from './pdr.js';
import { MAX_INPUT_BYTES, isIsoDate, num, today } from './util.js';
import { VERSION } from './version.js';

export const SUPPORTED_PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];

const dirProp = { dir: { type: 'string', description: 'Ledger directory, relative to the server working directory (default: decisions). Must stay inside it.' } };

export const TOOLS = [
  {
    name: 'search_decisions',
    description: 'Ranked full-text search over the product decision records (PDRs) in the ledger. Use it to answer "why did we decide X?" or "is there a decision about Y?". Returns number, title, effective status (superseded entries say what replaced them), date, owner role and the best-matching sentence.',
    inputSchema: { type: 'object', properties: { query: { type: 'string' }, status: { type: 'string', enum: ['accepted', 'in-force', 'superseded', 'proposed', 'rejected', 'deprecated'] }, tag: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 50, default: 10 }, ...dirProp }, required: ['query'] },
  },
  {
    name: 'get_decision',
    description: 'Get one decision record by number: front matter, effective status, and the full Markdown (context, options, decision, consequences, links).',
    inputSchema: { type: 'object', properties: { number: { type: 'integer', minimum: 1 }, ...dirProp }, required: ['number'] },
  },
  {
    name: 'log_decision',
    description: 'Write a new decision record into the ledger as decisions/NNNN-title.md (next free number). Optionally supersede an older decision, which updates both files. Set dry_run to preview without writing.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', maxLength: 200 },
        decision: { type: 'string', description: 'The decision in one or two sentences.' },
        context: { type: 'string' },
        options: { type: 'array', items: { type: 'string' }, maxItems: 12 },
        chosen: { type: 'integer', minimum: 1, description: '1-based index of the chosen option.' },
        owner: { type: 'string', description: 'Accountable role (PM, EM, Design...), not a person.' },
        status: { type: 'string', enum: STATUSES, default: 'accepted' },
        date: { type: 'string', description: 'YYYY-MM-DD (default: today).' },
        tags: { type: 'array', items: { type: 'string' }, maxItems: 12 },
        links: { type: 'array', items: { type: 'string' }, maxItems: 20 },
        supersedes: { type: 'integer', minimum: 1 },
        dry_run: { type: 'boolean', default: false },
        ...dirProp,
      },
      required: ['title', 'decision'],
    },
  },
  {
    name: 'detect_decisions',
    description: 'Find decisions in pasted chat text, meeting notes or a Slack export JSON (deterministic phrase rules: decided, final call, let\'s go with, agreed; questions and hedges are ruled out). Returns candidates with confidence, owner role, options, links and any related ledger entry. Does not write.',
    inputSchema: { type: 'object', properties: { text: { type: 'string' }, min_confidence: { type: 'number', minimum: 0, maximum: 1, default: 0.5 }, redact: { type: 'boolean', default: false }, ...dirProp }, required: ['text'] },
  },
  {
    name: 'lint_decisions',
    description: 'Check every decision record: front matter, status, dates, numbering, missing context/decision, alternatives, owner is a role, supersede links on both sides, stale proposals, placeholders, consequences.',
    inputSchema: { type: 'object', properties: { ...dirProp } },
  },
];

/**
 * @param {any} args
 * @param {string} cwd
 */
function ledgerDir(args, cwd) {
  return confined(cwd, typeof args?.dir === 'string' && args.dir ? args.dir : 'decisions');
}

/**
 * @param {unknown} v
 * @param {number} max
 */
const s = (v, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '');

/**
 * Execute a tool. Returns an MCP CallToolResult.
 * @param {string} name
 * @param {any} args
 * @param {{cwd?: string, env?: Record<string,string|undefined>}} [o]
 */
export function callTool(name, args, o = {}) {
  const cwd = o.cwd ?? process.cwd();
  try {
    switch (name) {
      case 'search_decisions': {
        const ledger = loadLedger(ledgerDir(args, cwd), s(args?.dir) || 'decisions');
        const hits = search(ledger, s(args?.query, 500), { status: s(args?.status) || undefined, tag: s(args?.tag) || undefined, limit: Math.min(50, Number(args?.limit) || 10) });
        const results = hits.map((h) => ({ number: h.pdr.number, title: h.pdr.title, status: statusText(ledger, h.pdr), date: h.pdr.date, owner: h.pdr.owner, file: h.pdr.file, snippet: h.snippet, score: h.score }));
        const text = results.length ? results.map((r) => `${num(r.number ?? 0)} ${r.title} (${r.status}, ${r.date}, ${r.owner || 'no owner'})\n  ${r.snippet}`).join('\n') : 'No matching decisions.';
        return { content: [{ type: 'text', text }], structuredContent: { results } };
      }
      case 'get_decision': {
        const ledger = loadLedger(ledgerDir(args, cwd), s(args?.dir) || 'decisions');
        const n = Number(args?.number);
        const e = Number.isInteger(n) ? find(ledger, n) : null;
        if (!e) return { content: [{ type: 'text', text: `No decision ${args?.number}` }], isError: true };
        const data = { number: e.number, title: e.title, status: e.status, effective: statusText(ledger, e), date: e.date, owner: e.owner, deciders: e.deciders, tags: e.tags, supersedes: e.supersedes, superseded_by: e.supersededBy, links: e.links, file: e.file };
        return { content: [{ type: 'text', text: `${e.file} (${data.effective})\n\n${e.text}` }], structuredContent: { ...data, markdown: e.text } };
      }
      case 'log_decision': {
        const dir = ledgerDir(args, cwd);
        const ledger = loadLedger(dir);
        const title = s(args?.title, 200).replace(/\s+/g, ' ').trim();
        const decision = s(args?.decision).trim();
        if (!title || !decision) throw new Error('title and decision are required');
        const status = s(args?.status) || 'accepted';
        if (!STATUSES.includes(status)) throw new Error(`status must be one of ${STATUSES.join(', ')}`);
        const date = s(args?.date) || today(o.env);
        if (!isIsoDate(date)) throw new Error('date must be YYYY-MM-DD');
        const sup = Number.isInteger(args?.supersedes) ? args.supersedes : null;
        if (sup !== null && !find(ledger, sup)) throw new Error(`supersedes ${sup}: no such decision`);
        const opts = Array.isArray(args?.options) ? args.options.slice(0, 12).map((x, i) => ({ text: s(x, 300), chosen: args?.chosen === i + 1 })) : [];
        const n = nextNumber(ledger);
        const list = (/** @type {any} */ v, /** @type {number} */ m) => (Array.isArray(v) ? v.slice(0, m).map((x) => s(x, 300)).filter(Boolean) : []);
        const r = addDecision(dir, { number: n, title, status, date, owner: s(args?.owner, 80), tags: list(args?.tags, 12), links: list(args?.links, 20), context: s(args?.context), options: opts, decision }, { dryRun: !!args?.dry_run });
        if (sup !== null && !args?.dry_run) supersede(dir, sup, n);
        return { content: [{ type: 'text', text: `${args?.dry_run ? 'Would write' : 'Wrote'} ${r.name}${sup !== null ? `; ${num(sup)} marked superseded` : ''}\n\n${r.content}` }], structuredContent: { number: n, file: r.name, written: !args?.dry_run, content: r.content } };
      }
      case 'detect_decisions': {
        const text = s(args?.text, MAX_INPUT_BYTES);
        if (!text.trim()) throw new Error('text is required');
        let ledger = null;
        try {
          ledger = loadLedger(ledgerDir(args, cwd));
        } catch {
          ledger = null;
        }
        const d = detect(conversationFromText(text), { minConfidence: Number.isFinite(args?.min_confidence) ? args.min_confidence : 0.5, ledger, redact: !!args?.redact });
        const out = d.candidates.map((c) => `${c.confidence.toFixed(2)} ${c.title} (owner ${c.owner})\n  "${c.statement}"`).join('\n') || 'No decisions found.';
        return { content: [{ type: 'text', text: out }], structuredContent: /** @type {any} */ (d) };
      }
      case 'lint_decisions': {
        const ledger = loadLedger(ledgerDir(args, cwd), s(args?.dir) || 'decisions');
        const r = lint(ledger, { today: today(o.env) });
        const text = r.findings.length ? r.findings.map((f) => `${f.file}:${f.line} ${f.severity} ${f.rule} ${f.message} Fix: ${f.fix}`).join('\n') : `All ${r.total} decisions pass.`;
        return { content: [{ type: 'text', text: `${r.errors} errors, ${r.warnings} warnings\n${text}` }], structuredContent: /** @type {any} */ (r) };
      }
      default:
        return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
    }
  } catch (e) {
    return { content: [{ type: 'text', text: `Error: ${/** @type {Error} */ (e).message}` }], isError: true };
  }
}

/**
 * Handle one JSON-RPC message. Returns a response or null (notifications).
 * @param {any} msg
 * @param {{cwd?: string, env?: Record<string,string|undefined>}} [o]
 */
export function handleMessage(msg, o = {}) {
  const isReq = msg && typeof msg === 'object' && msg.jsonrpc === '2.0' && typeof msg.method === 'string';
  if (!isReq) return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid Request' } };
  const notification = !('id' in msg);
  const reply = (/** @type {any} */ result) => (notification ? null : { jsonrpc: '2.0', id: msg.id, result });
  const fail = (/** @type {number} */ code, /** @type {string} */ message) => (notification ? null : { jsonrpc: '2.0', id: msg.id, error: { code, message } });
  switch (msg.method) {
    case 'initialize': {
      const asked = msg.params?.protocolVersion;
      return reply({
        protocolVersion: SUPPORTED_PROTOCOLS.includes(asked) ? asked : SUPPORTED_PROTOCOLS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'decision-ledger', version: VERSION },
        instructions: 'decision-ledger keeps product decision records in decisions/NNNN-title.md. Search before answering "why did we...", log decisions the user confirms, and name owners by role. Deterministic; no network access.',
      });
    }
    case 'notifications/initialized':
    case 'notifications/cancelled':
      return null;
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: TOOLS });
    case 'tools/call': {
      const name = msg.params?.name;
      if (typeof name !== 'string' || !TOOLS.some((t) => t.name === name)) return fail(-32602, `Unknown tool: ${name}`);
      return reply(callTool(name, msg.params?.arguments ?? {}, o));
    }
    default:
      return fail(-32601, `Method not found: ${msg.method}`);
  }
}

/**
 * Run the stdio server until stdin closes.
 * @param {{input?: NodeJS.ReadableStream, output?: NodeJS.WritableStream, cwd?: string}} [o]
 * @returns {Promise<void>}
 */
export function serve(o = {}) {
  const input = o.input ?? process.stdin;
  const output = o.output ?? process.stdout;
  const rl = createInterface({ input, crlfDelay: Infinity });
  rl.on('line', (line) => {
    if (!line.trim()) return;
    if (line.length > MAX_INPUT_BYTES * 2) {
      output.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Message too large' } }) + '\n');
      return;
    }
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      output.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n');
      return;
    }
    const res = handleMessage(msg, { cwd: o.cwd });
    if (res) output.write(JSON.stringify(res) + '\n');
  });
  return new Promise((done) => rl.on('close', () => done()));
}
