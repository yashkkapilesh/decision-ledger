// Minimal, safe YAML front matter: scalars, inline lists and block lists only.
// No anchors, tags, multi-document or code execution. Unknown keys are preserved in order.

/** @typedef {string|number|boolean|null|string[]} Value */

/**
 * @param {string} raw
 * @returns {Value}
 */
function scalar(raw) {
  const s = raw.trim();
  if (s === '' || s === '~' || s === 'null') return null;
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(s) && !/^0\d/.test(s)) return Number(s);
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    return splitList(inner).map((x) => String(unquote(x.trim())));
  }
  return unquote(s);
}

/**
 * Split an inline list on commas outside quotes.
 * @param {string} s
 */
function splitList(s) {
  /** @type {string[]} */ const out = [];
  let cur = '';
  let q = '';
  for (const ch of s) {
    if (q) {
      if (ch === q) q = '';
      cur += ch;
    } else if (ch === '"' || ch === "'") {
      q = ch;
      cur += ch;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

/**
 * @param {string} s
 * @returns {string}
 */
function unquote(s) {
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) return s.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) return s.slice(1, -1).replace(/''/g, "'");
  return s.replace(/\s+#.*$/, '');
}

/**
 * Split a Markdown document into front matter and body.
 * @param {string} text
 * @returns {{data: Record<string, Value>|null, body: string, bodyLine: number, error: string|null, keyLines: Record<string, number>}}
 */
export function parseFrontMatter(text) {
  const src = String(text).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  if (!src.startsWith('---\n')) return { data: null, body: src, bodyLine: 1, error: 'no front matter', keyLines: {} };
  const end = src.indexOf('\n---', 3);
  if (end < 0) return { data: null, body: src, bodyLine: 1, error: 'front matter is not closed with ---', keyLines: {} };
  const head = src.slice(4, end);
  const afterIdx = src.indexOf('\n', end + 1);
  const body = afterIdx < 0 ? '' : src.slice(afterIdx + 1);
  const lines = head.split('\n');
  /** @type {Record<string, Value>} */ const data = Object.create(null);
  /** @type {Record<string, number>} */ const keyLines = {};
  let current = '';
  let error = null;
  lines.forEach((line, i) => {
    if (!line.trim() || line.trim().startsWith('#')) return;
    const item = /^\s+-\s*(.*)$/.exec(line) ?? /^-\s+(.*)$/.exec(line);
    if (item && current) {
      const prev = data[current];
      const list = Array.isArray(prev) ? prev : [];
      list.push(String(unquote(item[1].trim())));
      data[current] = list;
      return;
    }
    const m = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line);
    if (!m) {
      error ??= `cannot read front matter line ${i + 2}: "${line.slice(0, 40)}"`;
      return;
    }
    if (m[1] === '__proto__' || m[1] === 'constructor' || m[1] === 'prototype') return;
    current = m[1];
    keyLines[current] = i + 2;
    data[current] = scalar(m[2]);
  });
  return { data: { ...data }, body, bodyLine: head.split('\n').length + 3, error, keyLines };
}

/**
 * Quote a scalar if YAML would misread it.
 * @param {string} s
 */
function quote(s) {
  if (s === '') return '""';
  if (/^[\w./@#()+-][\w ./@#()+:,'’-]*$/.test(s) && !/: |^(true|false|null|~)$|^-?\d+(\.\d+)?$|^[-#]|\s$/.test(s) && !s.includes(', ')) return s;
  return `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/**
 * @param {Value|undefined} v
 */
function render(v) {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return `[${v.map((x) => (/^\d+$/.test(String(x)) ? String(x) : quote(String(x)))).join(', ')}]`;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return quote(String(v).replace(/\s+/g, ' ').trim());
}

/**
 * Serialise front matter (keys in the given order, then any extras).
 * @param {Record<string, Value|undefined>} data
 * @param {string[]} [order]
 */
export function stringifyFrontMatter(data, order = []) {
  const keys = [...order.filter((k) => k in data), ...Object.keys(data).filter((k) => !order.includes(k))];
  const lines = keys.filter((k) => data[k] !== undefined).map((k) => `${k}:${data[k] === null || data[k] === '' ? '' : ' ' + render(data[k])}`);
  return `---\n${lines.join('\n')}\n---\n`;
}
