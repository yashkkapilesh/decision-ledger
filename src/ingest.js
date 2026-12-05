// Read conversations into a flat list of messages: Slack exports (JSON), chat logs and meeting notes (text).
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';
import { readText } from './ledger.js';
import { roleFromTitle } from './roles.js';
import { MAX_FILES, isIsoDate } from './util.js';

/**
 * @typedef {object} Message
 * @property {string} id         stable id (Slack ts, or file:line)
 * @property {string} date       YYYY-MM-DD ('' when unknown)
 * @property {string} time       HH:MM UTC ('' when unknown)
 * @property {string} author     display name ('' for notes without speakers)
 * @property {string} role       short role (PM, EM, Design...) or ''
 * @property {string} text
 * @property {string} thread     id of the thread root (own id for top-level Slack messages; the heading for notes)
 * @property {number} reactions  count of agreement reactions (+1, white_check_mark, ...)
 * @property {string} channel
 * @property {string} file       source file (display path)
 * @property {number} line       1-based line for text inputs, 0 for Slack
 */

/**
 * @typedef {object} Conversation
 * @property {string} kind       'slack' | 'text'
 * @property {string} source     display path
 * @property {Message[]} messages
 */

const AGREE_REACTIONS = /^(\+1|thumbsup|white_check_mark|heavy_check_mark|ballot_box_with_check|100|ok_hand|raised_hands|handshake|check)$/;
const SKIP_SUBTYPES = new Set(['channel_join', 'channel_leave', 'channel_topic', 'channel_purpose', 'channel_name', 'pinned_item', 'group_join', 'bot_add', 'tombstone']);

/**
 * Slack markup to plain text.
 * @param {string} s
 * @param {Map<string, string>} names user id -> name
 */
export function slackText(s, names = new Map()) {
  return String(s ?? '')
    .replace(/<@([A-Z0-9]+)(?:\|([^>]+))?>/g, (_, id, label) => `@${label ?? names.get(id) ?? id}`)
    .replace(/<#[A-Z0-9]+\|([^>]*)>/g, (_, n) => `#${n}`)
    .replace(/<!(here|channel|everyone)[^>]*>/g, '@$1')
    .replace(/<(https?:\/\/[^|>]+)\|([^>]+)>/g, (_, url, label) => (label === url ? url : `${label} (${url})`))
    .replace(/<(https?:\/\/[^>]+)>/g, '$1')
    .replace(/<mailto:[^|>]+\|([^>]+)>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/**
 * @param {string} ts Slack timestamp "1764585720.000200"
 */
function tsParts(ts) {
  const ms = Math.round(Number(ts) * 1000);
  if (!Number.isFinite(ms) || ms <= 0) return { date: '', time: '' };
  const iso = new Date(ms).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

/**
 * @param {string} text
 * @param {string} file
 */
function parseJson(text, file) {
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Error(`${file}: not valid JSON (${/** @type {Error} */ (e).message})`);
  }
}

/**
 * @typedef {object} Directory
 * @property {Map<string, {name: string, role: string}>} users
 */

/**
 * Read users.json (Slack export) into id -> {name, role}.
 * @param {any} json
 */
export function slackUsers(json) {
  /** @type {Map<string, {name: string, role: string}>} */ const users = new Map();
  if (!Array.isArray(json)) return users;
  for (const u of json) {
    if (!u || typeof u.id !== 'string') continue;
    const p = u.profile ?? {};
    const name = String(p.real_name || u.real_name || p.display_name || u.name || u.id);
    users.set(u.id, { name, role: roleFromTitle(String(p.title ?? '')) });
  }
  return users;
}

/**
 * Convert Slack message objects into Messages.
 * @param {any[]} raw
 * @param {{channel: string, file: string, users?: Map<string, {name: string, role: string}>, roles?: Record<string,string>}} o
 * @returns {Message[]}
 */
export function fromSlack(raw, o) {
  const users = o.users ?? new Map();
  const names = new Map([...users].map(([id, u]) => [id, u.name]));
  /** @type {Message[]} */ const out = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object' || typeof m.text !== 'string' || !m.ts) continue;
    if (m.subtype && SKIP_SUBTYPES.has(m.subtype)) continue;
    const u = users.get(m.user);
    const prof = m.user_profile ?? {};
    const author = String(u?.name || prof.real_name || prof.display_name || m.username || m.user || '');
    const role = o.roles?.[author] ?? o.roles?.[m.user] ?? u?.role ?? roleFromTitle(String(prof.title ?? ''));
    const reactions = Array.isArray(m.reactions) ? m.reactions.filter((r) => AGREE_REACTIONS.test(String(r?.name ?? '').replace(/::skin-tone-\d/, ''))).reduce((n, r) => n + (Number(r.count) || 0), 0) : 0;
    const ts = String(m.ts);
    out.push({ id: ts, ...tsParts(ts), author, role, text: slackText(m.text, names), thread: m.thread_ts ? String(m.thread_ts) : ts, reactions, channel: o.channel, file: o.file, line: 0 });
  }
  return out.sort((a, b) => Number(a.id) - Number(b.id));
}

const LINE_RE = [
  // [2026-12-01 10:42] Name (Role): text
  /^\[?(\d{4}-\d{2}-\d{2})[ T](\d{1,2}:\d{2})(?::\d{2})?\]?\s+([^:]{1,60}?):\s+(.+)$/,
  // [10:42] Name: text
  /^\[(\d{1,2}:\d{2})(?::\d{2})?\]\s+([^:]{1,60}?):\s+(.+)$/,
];

/**
 * Parse a chat log or meeting notes.
 * Lines like "[2026-12-01 10:42] Name (PM): text" or "Name: text" become messages;
 * other bullets and paragraphs become speaker-less messages. Date headings set the date.
 * @param {string} text
 * @param {{file: string, roles?: Record<string,string>}} o
 * @returns {Message[]}
 */
export function fromText(text, o) {
  const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
  /** @type {Message[]} */ const out = [];
  let date = '';
  let section = '';
  let inFm = false;
  const fmDate = /^---\n[\s\S]*?\bdate:\s*"?(\d{4}-\d{2}-\d{2})/.exec(lines.join('\n'))?.[1];
  if (fmDate) date = fmDate;
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (i === 0 && line === '---') {
      inFm = true;
      return;
    }
    if (inFm) {
      if (line === '---') inFm = false;
      return;
    }
    if (!line) return;
    const d = /\b(\d{4}-\d{2}-\d{2})\b/.exec(line);
    if (/^#{1,6}\s/.test(line) || /^(date|when)\s*:/i.test(line)) {
      if (d && isIsoDate(d[1])) date = d[1];
      if (/^#{1,6}\s/.test(line)) section = `${o.file}:${i + 1}`;
      return;
    }
    let author = '';
    let time = '';
    let body = line.replace(/^(?:[-*+]|\d+[.)])\s+/, '');
    let mdate = date;
    const a = LINE_RE[0].exec(line);
    const b = LINE_RE[1].exec(line);
    const c = /^(?:[-*+]\s+)?(?:\*\*)?([A-Z][\w.'’-]*(?: [A-Z][\w.'’-]*){0,3}(?: \([^)]{1,30}\))?)(?:\*\*)?:\s+(.+)$/.exec(line);
    if (a && isIsoDate(a[1])) [mdate, time, author, body] = [a[1], a[2].padStart(5, '0'), a[3], a[4]];
    else if (b) [time, author, body] = [b[1].padStart(5, '0'), b[2], b[3]];
    else if (c && !/^(decision|decided|agreed|outcome|action|actions|todo|note|notes|context|options?|attendees|owner|status|next steps?|question|risk|link|links)\b/i.test(c[1])) [author, body] = [c[1], c[2]];
    let role = '';
    const r = /^(.*?)\s*\(([^)]{1,30})\)$/.exec(author);
    if (r) {
      author = r[1].trim();
      role = roleFromTitle(r[2]) || r[2].trim();
    }
    role = o.roles?.[author] ?? role;
    const id = `${o.file}:${i + 1}`;
    out.push({ id, date: mdate, time, author, role, text: body, thread: section || id, reactions: 0, channel: '', file: o.file, line: i + 1 });
  });
  return out;
}

/**
 * Load a conversation from a file or directory.
 * - Slack export root (users.json + channel folders), a channel folder of day files, or one JSON file
 *   (an array of messages, or {"messages": [...]} as returned by conversations.history).
 * - Anything else is read as text (chat log or meeting notes).
 * @param {string} path
 * @param {{label?: string, roles?: Record<string,string>, channel?: string}} [o]
 * @returns {Conversation}
 */
export function loadConversation(path, o = {}) {
  const label = (o.label ?? path).replace(/\\/g, '/').replace(/\/+$/, '');
  if (!existsSync(path)) throw new Error(`${path} does not exist`);
  const st = statSync(path);
  if (st.isDirectory()) {
    const usersFile = join(path, 'users.json');
    const users = existsSync(usersFile) ? slackUsers(parseJson(readText(usersFile), 'users.json')) : new Map();
    const entries = readdirSync(path).sort();
    const channelDirs = entries.filter((n) => !n.startsWith('.') && statSync(join(path, n)).isDirectory());
    /** @type {Message[]} */ const messages = [];
    let files = 0;
    const readDay = (/** @type {string} */ dir, /** @type {string} */ channel, /** @type {string} */ shown) => {
      for (const f of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
        if (++files > MAX_FILES) throw new Error(`more than ${MAX_FILES} files in ${label}`);
        if (['users.json', 'channels.json', 'groups.json', 'dms.json', 'mpims.json', 'integration_logs.json', 'canvases.json'].includes(f)) continue;
        const json = parseJson(readText(join(dir, f)), f);
        const arr = Array.isArray(json) ? json : Array.isArray(json?.messages) ? json.messages : [];
        messages.push(...fromSlack(arr, { channel, file: `${shown}/${f}`, users, roles: o.roles }));
      }
    };
    if (channelDirs.length) for (const c of channelDirs) readDay(join(path, c), c, `${label}/${c}`);
    else readDay(path, o.channel ?? basename(path), label);
    messages.sort((a, b) => Number(a.id) - Number(b.id));
    return { kind: 'slack', source: label, messages };
  }
  const text = readText(path);
  if (/\.json$/i.test(path) || /^\s*[[{]/.test(text)) {
    const json = parseJson(text, label);
    const arr = Array.isArray(json) ? json : Array.isArray(json?.messages) ? json.messages : null;
    if (!arr) throw new Error(`${label}: expected a Slack export (an array of messages or {"messages": [...]})`);
    return { kind: 'slack', source: label, messages: fromSlack(arr, { channel: o.channel ?? basename(path).replace(/\.json$/i, ''), file: label, roles: o.roles }) };
  }
  return { kind: 'text', source: label, messages: fromText(text, { file: label, roles: o.roles }) };
}

/**
 * Build a conversation from raw text (MCP, tests).
 * @param {string} text
 * @param {string} [name]
 * @returns {Conversation}
 */
export function conversationFromText(text, name = 'input.txt') {
  const t = String(text);
  if (/^\s*[[{]/.test(t)) {
    try {
      const json = JSON.parse(t);
      const arr = Array.isArray(json) ? json : Array.isArray(json?.messages) ? json.messages : null;
      if (arr) return { kind: 'slack', source: name, messages: fromSlack(arr, { channel: '', file: name }) };
    } catch {
      /* fall through to text */
    }
  }
  return { kind: 'text', source: name, messages: fromText(t, { file: name }) };
}
