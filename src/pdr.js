// Product decision records (PDRs): parse a decisions/NNNN-title.md file, render a new one.
import { parseFrontMatter, stringifyFrontMatter } from './frontmatter.js';
import { num, slugify } from './util.js';

export const STATUSES = ['proposed', 'accepted', 'superseded', 'deprecated', 'rejected'];
export const FIELD_ORDER = ['id', 'title', 'status', 'date', 'owner', 'deciders', 'tags', 'supersedes', 'superseded_by', 'links', 'source', 'confidence'];

/** Status words people write, mapped to the five canonical statuses. */
const STATUS_ALIASES = /** @type {Record<string,string>} */ ({ approved: 'accepted', decided: 'accepted', done: 'accepted', active: 'accepted', draft: 'proposed', open: 'proposed', pending: 'proposed', replaced: 'superseded', declined: 'rejected', retired: 'deprecated' });

/** Section headings and their synonyms. */
const SECTIONS = /** @type {[string, RegExp][]} */ ([
  ['context', /^(context|background|problem|situation|why)\b/i],
  ['options', /^(options|alternatives|choices|considered)/i],
  ['decision', /^(decision|outcome|resolution|we decided)\b/i],
  ['consequences', /^(consequences|impact|implications|trade-?offs|follow-?ups?)\b/i],
  ['links', /^(links|references|sources|related)\b/i],
]);

/**
 * @typedef {object} Section
 * @property {string} text   section body, trimmed
 * @property {number} line   1-based line of the heading in the file
 */

/**
 * @typedef {object} Option
 * @property {string} text
 * @property {boolean} chosen
 */

/**
 * @typedef {object} Pdr
 * @property {string} file              path relative to the ledger root's parent (posix)
 * @property {number|null} number       decision number (front matter id, else filename)
 * @property {number|null} fileNumber   number from the filename
 * @property {string} title
 * @property {string} status            canonical status ('' when missing)
 * @property {string} rawStatus
 * @property {string} date
 * @property {string} owner
 * @property {string[]} deciders
 * @property {string[]} tags
 * @property {number[]} supersedes
 * @property {number|null} supersededBy
 * @property {string[]} links
 * @property {string} source
 * @property {Record<string, any>|null} data
 * @property {string|null} fmError
 * @property {Record<string, number>} keyLines
 * @property {Record<string, Section>} sections
 * @property {Option[]} options
 * @property {string} decision          the decision statement (first paragraph of ## Decision)
 * @property {string} body
 * @property {string} text              whole file text
 */

/**
 * @param {any} v
 * @returns {string[]}
 */
function list(v) {
  if (v === null || v === undefined || v === '') return [];
  if (Array.isArray(v)) return v.map(String).map((s) => s.trim()).filter(Boolean);
  return String(v).split(/\s*,\s*/).filter(Boolean);
}

/**
 * Decision numbers from "3", "0003", "PDR-3", [3, 5].
 * @param {any} v
 * @returns {number[]}
 */
export function numbers(v) {
  return list(v)
    .map((s) => /(\d+)/.exec(s)?.[1])
    .filter((x) => x !== undefined)
    .map(Number);
}

/**
 * Parse one PDR file.
 * @param {string} text
 * @param {string} file
 * @returns {Pdr}
 */
export function parsePdr(text, file) {
  const fm = parseFrontMatter(text);
  const d = fm.data ?? {};
  const base = file.split('/').pop() ?? file;
  const fileNumber = /^(\d{1,6})[-_]/.exec(base)?.[1];
  const idNum = numbers(d.id)[0];
  const rawStatus = d.status === null || d.status === undefined ? '' : String(d.status).trim().toLowerCase();
  const status = STATUSES.includes(rawStatus) ? rawStatus : (STATUS_ALIASES[rawStatus] ?? (rawStatus ? 'invalid' : ''));
  const sections = parseSections(fm.body, fm.bodyLine);
  const h1 = /^#\s+(?:\d+[.:)]?\s*)?(.+)$/m.exec(fm.body)?.[1]?.trim() ?? '';
  const options = parseOptions(sections.options?.text ?? '');
  const decision = firstParagraph(sections.decision?.text ?? '');
  return {
    file,
    number: idNum ?? (fileNumber ? Number(fileNumber) : null),
    fileNumber: fileNumber ? Number(fileNumber) : null,
    title: d.title ? String(d.title) : h1,
    status,
    rawStatus,
    date: d.date === null || d.date === undefined ? '' : String(d.date),
    owner: d.owner === null || d.owner === undefined ? '' : String(d.owner),
    deciders: list(d.deciders),
    tags: list(d.tags),
    supersedes: numbers(d.supersedes),
    supersededBy: numbers(d.superseded_by)[0] ?? null,
    links: list(d.links),
    source: d.source ? String(d.source) : '',
    data: fm.data,
    fmError: fm.error,
    keyLines: fm.keyLines,
    sections,
    options,
    decision,
    body: fm.body,
    text,
  };
}

/**
 * @param {string} body
 * @param {number} firstLine
 * @returns {Record<string, Section>}
 */
function parseSections(body, firstLine) {
  /** @type {Record<string, Section>} */ const out = {};
  const lines = body.split('\n');
  let cur = '';
  /** @type {string[]} */ let buf = [];
  const flush = () => {
    if (cur && out[cur]) out[cur].text = buf.join('\n').trim();
  };
  lines.forEach((line, i) => {
    const h = /^##\s+(.+?)\s*#*$/.exec(line);
    if (h) {
      flush();
      buf = [];
      const hit = SECTIONS.find(([, re]) => re.test(h[1].trim()));
      cur = hit && !out[hit[0]] ? hit[0] : '';
      if (cur) out[cur] = { text: '', line: firstLine + i };
      return;
    }
    if (/^#\s/.test(line)) {
      flush();
      cur = '';
      buf = [];
      return;
    }
    if (cur) buf.push(line);
  });
  flush();
  return out;
}

/**
 * Options are list items; the chosen one is bold or marked "(chosen)".
 * @param {string} text
 * @returns {Option[]}
 */
export function parseOptions(text) {
  return text
    .split('\n')
    .map((l) => /^\s*(?:[-*+]|\d+[.)])\s+(.+)$/.exec(l)?.[1])
    .filter((x) => typeof x === 'string' && x.trim() && !/^_[^_]+_$/.test(x.trim()))
    .map((t) => {
      const s = /** @type {string} */ (t);
      const chosen = /\*\*[^*]+\*\*|\((chosen|selected|picked)\)|\[x\]/i.test(s);
      return { text: s.replace(/\*\*/g, '').replace(/\s*\((chosen|selected|picked)\)\s*/i, ' ').replace(/^\[[ x]\]\s*/i, '').trim(), chosen };
    });
}

/**
 * @param {string} text
 */
function firstParagraph(text) {
  return (text.split(/\n\s*\n/)[0] ?? '').replace(/^\s*[-*]\s+/gm, '').replace(/\s+/g, ' ').trim();
}

/**
 * File name for a new decision.
 * @param {number} n
 * @param {string} title
 */
export function fileName(n, title) {
  return `${num(n)}-${slugify(title)}.md`;
}

/**
 * @typedef {object} Draft
 * @property {number} number
 * @property {string} title
 * @property {string} [status]
 * @property {string} date
 * @property {string} [owner]
 * @property {string[]} [deciders]
 * @property {string[]} [tags]
 * @property {number[]} [supersedes]
 * @property {string[]} [links]
 * @property {string} [source]
 * @property {number} [confidence]
 * @property {string} [context]
 * @property {Option[]} [options]
 * @property {string} decision
 * @property {string} [consequences]
 * @property {string[]} [notes]   extra lines appended to Context (e.g. labelled LLM summary)
 */

/**
 * Render a new PDR as Markdown with front matter.
 * @param {Draft} d
 */
export function renderPdr(d) {
  const fm = stringifyFrontMatter(
    {
      id: d.number,
      title: d.title,
      status: d.status ?? 'accepted',
      date: d.date,
      owner: d.owner || null,
      deciders: d.deciders?.length ? d.deciders : undefined,
      tags: d.tags ?? [],
      supersedes: d.supersedes?.length ? d.supersedes : undefined,
      superseded_by: null,
      links: d.links ?? [],
      source: d.source || undefined,
      confidence: d.confidence,
    },
    FIELD_ORDER,
  );
  const opts = d.options?.length ? d.options.map((o) => `- ${o.chosen ? `**${o.text}** (chosen)` : o.text}`).join('\n') : '- _List the options that were on the table, and mark the chosen one in bold._';
  const ctx = [d.context?.trim() || '_What problem or question forced this decision?_', ...(d.notes ?? [])].join('\n\n');
  const links = d.links?.length ? d.links.map((l) => `- ${l}`).join('\n') : '- _Tickets, docs, threads._';
  return `${fm}
# ${num(d.number)}. ${d.title}

## Context

${ctx}

## Options considered

${opts}

## Decision

${d.decision.trim()}

## Consequences

${d.consequences?.trim() || '_What changes because of this, and what we accept as the cost. To be filled in by the owner._'}

## Links

${links}
`;
}

/**
 * Rewrite selected front matter keys of an existing PDR, keeping the body byte-for-byte.
 * @param {string} text
 * @param {Record<string, any>} changes
 */
export function updateFrontMatter(text, changes) {
  const fm = parseFrontMatter(text);
  if (!fm.data) throw new Error('file has no front matter to update');
  const data = { ...fm.data, ...changes };
  return stringifyFrontMatter(data, FIELD_ORDER) + fm.body;
}
