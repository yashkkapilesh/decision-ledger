// Deterministic decision detection: score each message for decision language, then extract a
// statement, a title, options, links, the owner role, agreeing roles and any related ledger entry.
import { overlap, tokens, num, ucfirst } from './util.js';
import { makeRedactor } from './redact.js';

/** @typedef {import('./ingest.js').Message} Message */
/** @typedef {import('./ingest.js').Conversation} Conversation */
/** @typedef {import('./ledger.js').Ledger} Ledger */

/**
 * @typedef {object} Signal
 * @property {string} id
 * @property {RegExp} re
 * @property {number} weight   positive raises confidence, negative lowers it
 * @property {string} label
 */

/** Phrases that announce a decision. Pluggable: add entries here (see CONTRIBUTING.md). */
export const POSITIVE = /** @type {Signal[]} */ ([
  { id: 'decided', re: /\b(?:we|i|team|they)(?:'ve| have| had)? (?:just |finally |now )?decided\b|\bit(?:'s| is| was) decided\b|\bdecided (?:to|that|on|against)\b/i, weight: 0.7, label: '"we decided"' },
  { id: 'decision-label', re: /(?:^|[\s(])(?:decision|decided|outcome|resolution|agreed|resolved)\s*[:\-–]\s+\S/i, weight: 0.7, label: '"Decision:" label' },
  { id: 'final-call', re: /\bfinal (?:call|decision|answer|word)\b|\bthe call is\b|\bmy call\b/i, weight: 0.7, label: '"final call"' },
  { id: 'go-with', re: /\blet'?s go (?:with|for|ahead with)\b|\bwe(?:'re| are| will|'ll)? go(?:ing)? (?:with|for|ahead with)\b|\bgoing with\b/i, weight: 0.6, label: '"go with"' },
  { id: 'agreed', re: /\b(?:we|all|everyone|team)? ?agreed (?:to|that|on|in|we)\b|\bwe(?:'re| are) (?:all )?agreed\b|\bconsensus (?:is|was|reached)\b/i, weight: 0.6, label: '"agreed"' },
  { id: 'settled', re: /\bsettled on\b|\bsigned off on\b|\bsign-?off (?:given|received)\b|\blocking (?:it |this )?in\b|\blocked in\b/i, weight: 0.6, label: '"settled on"' },
  { id: 'chose', re: /\bwe(?:'ve| have)? (?:chose|chosen|picked|selected|opted (?:for|to))\b/i, weight: 0.6, label: '"we chose"' },
  { id: 'approved', re: /\b(?:is|was|been|got|are) approved\b|\bapproved (?:the|this|it)\b/i, weight: 0.45, label: '"approved"' },
  { id: 'going-forward', re: /\bgoing forward\b|\bfrom now on\b|\bfrom here on\b/i, weight: 0.3, label: '"going forward"' },
  { id: 'will', re: /\bwe(?:'ll| will| won't| will not| are not| aren't| 're not) (?!be able|need|have to|see|know|find|discuss|talk|check|look)\w+/i, weight: 0.2, label: '"we will / won\'t"' },
  { id: 'logged', re: /\blog(?:ging)? (?:it|this|that)(?: as a decision)?\b|\bfor the record\b|\bwrite (?:it|this) up as a (?:decision|pdr|adr)\b/i, weight: 0.2, label: '"logging it"' },
]);

/** Phrases that cancel or weaken a decision reading. */
export const NEGATIVE = /** @type {Signal[]} */ ([
  { id: 'question', re: /\?\s*$|\?\s+\S/, weight: -0.6, label: 'question' },
  { id: 'not-decided', re: /\b(?:not|haven't|hasn't|have not|has not|never|nobody|no one|anyone|yet to)\b[^.!?]{0,24}\b(?:decided|agreed|signed off)\b|\bundecided\b|\bno decision\b|\bstill (?:open|deciding|debating)\b/i, weight: -0.9, label: 'not decided yet' },
  { id: 'hypothetical', re: /\b(?:if|once|when|until|before|whether) (?:we|they|you|leadership)(?: \w+)? (?:decide|agree|go with|choose|pick)\b|\bneed to decide\b|\bhave to decide\b|\bto be decided\b/i, weight: -0.7, label: 'hypothetical' },
  { id: 'hedge', re: /\b(?:maybe|perhaps|might|i think|i guess|probably|not sure|unsure|possibly|tentatively|leaning (?:towards?|to))\b/i, weight: -0.35, label: 'hedged' },
  { id: 'discuss', re: /\blet'?s (?:discuss|talk|revisit|sync|chat|park)\b|\bthoughts\b|\bopen question\b|\bproposal\b|\bi propose\b|\bwdyt\b/i, weight: -0.3, label: 'still under discussion' },
]);

/** Short replies that agree with the message they answer. */
const AGREEMENT = /^(?:\+1|agreed|agree|same|yes|yep|yup|lgtm|sgtm|sounds good|works for me|makes sense|ship it|approved|👍|✅|fine by me|on board|aligned|b works for me|a works for me|confirmed|totally|100%)(?:\b|$)/i;

export const DEFAULT_MIN_CONFIDENCE = 0.5;

/**
 * A short reply that agrees ("Agreed.", "+1", "Works for me, I'll update the macros").
 * @param {string} text
 */
export function isAgreement(text) {
  const t = String(text).trim();
  const n = t.split(/\s+/).length;
  if (!AGREEMENT.test(t)) return false;
  return n <= 7 || (n <= 14 && /^[^,.!;]{1,24}[,.!;]/.test(t));
}

/** Words that make a message worth checking even without a decision phrase. */
const CONSIDER = /\b(?:decid\w*|decision|agree\w*|sign(?:ed)?[ -]off|approv\w*)\b|\b(?:we|let'?s) (?:might|could|should)\b|\bwe might\b/i;

/**
 * @typedef {object} Candidate
 * @property {string} id
 * @property {string} title
 * @property {string} statement
 * @property {number} confidence      0..1
 * @property {string[]} signals       signal labels that fired (positive and negative)
 * @property {string} date
 * @property {string} time
 * @property {string} author          speaker (role when redacted)
 * @property {string} owner           owner role ('Unassigned' if unknown)
 * @property {string[]} deciders      roles that agreed
 * @property {number} agreements      agreeing replies and reactions
 * @property {{who: string, text: string}[]} context
 * @property {{text: string, chosen: boolean}[]} options
 * @property {string[]} links
 * @property {{number: number, kind: 'resolves'|'reaffirms'|'supersedes'|'recorded', title: string, score: number}|null} related
 * @property {string} source          human source line
 * @property {string} file
 * @property {number} line
 * @property {string} channel
 */

/**
 * Split text into sentences (keeps "e.g." and decimals together well enough).
 * @param {string} text
 */
export function sentences(text) {
  return String(text)
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(@[])|\s+[-–]\s+(?=[A-Z])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Score one sentence.
 * @param {string} s
 */
export function scoreSentence(s) {
  const pos = POSITIVE.filter((x) => x.re.test(s));
  const neg = NEGATIVE.filter((x) => x.re.test(s));
  const w = pos.map((x) => x.weight).sort((a, b) => b - a);
  let score = w.length ? w[0] + 0.25 * w.slice(1).reduce((a, b) => a + b, 0) : 0;
  score += neg.reduce((a, x) => a + x.weight, 0);
  return { score, pos, neg };
}

const LEAD = [
  /^(?:ok(?:ay)?|so|right|alright|cool|great|fine|then|update|fyi|heads up|for the record)[,:!.]?\s+/i,
  /^(?:final (?:call|decision|answer)|decision|decided|outcome|resolution|agreed(?: in [\w\s]{1,24})?|consensus)\s*[:\-–]\s*/i,
  /^(?:we|i|the team|team|everyone|all of us)(?:'ve| have| had)? (?:just |finally |now |all )?(?:decided|agreed)(?: (?:to|that|on|in \w+))?\s*(?:[:,]\s*)?/i,
  /^it(?:'s| is| was) decided(?: that)?\s*[:,]?\s*/i,
  /^let'?s go (?:with|for|ahead with)\s+/i,
  /^(?:we(?:'re| are| will|'ll)? )?go(?:ing)? (?:with|for|ahead with)\s+/i,
  /^we(?:'ve| have)? (?:chose|chosen|picked|selected|settled on|signed off on|opted for|opted to)\s+/i,
  /^(?:settled on|signed off on|locking in)\s+/i,
  /^we(?:'ll| will| are going to|'re going to)\s+/i,
  /^we\s+(?=[a-z]+\b)/i,
  /^that\s+/i,
  /^(?:the|a|an)\s+/i,
];

/**
 * Turn a decision sentence into a short title ("Let's go with Loqate for X." -> "Loqate for X").
 * @param {string} statement
 */
export function titleFrom(statement) {
  let s = statement.replace(/\s+/g, ' ').trim().replace(/^[>*_\s-]+/, '');
  // "Topic: we're going with X" keeps the topic.
  let topic = '';
  const t = /^([A-Z][\w &/+-]{1,30}):\s+(.+)$/.exec(s);
  if (t && !/^(final|decision|decided|outcome|resolution|agreed|consensus|update|fyi)\b/i.test(t[1]) && POSITIVE.some((p) => p.re.test(t[2]))) {
    topic = t[1];
    s = t[2];
  }
  for (let pass = 0; pass < 3; pass++) for (const re of LEAD) s = s.replace(re, '');
  s = s.replace(/^(?:to|on)\s+/i, '');
  s = s.replace(/[\s,;:.!]+$/, '').replace(/\s*\((?:see|cc)[^)]*\)\s*$/i, '');
  s = s.replace(/,? (?:logging|log) (?:it|this)\b.*$/i, '');
  if (!s) s = statement.slice(0, 60);
  s = ucfirst(s);
  let title = topic ? `${topic}: ${s}` : s;
  if (title.length > 80) {
    const cut = title.slice(0, 80);
    title = cut.slice(0, Math.max(40, cut.lastIndexOf(' '))).replace(/[\s,;:]+$/, '');
  }
  return title;
}

/**
 * Options mentioned in the context and the decision: "Option A: ...", "X vs Y", "between X and Y".
 * @param {string[]} texts    context texts, oldest first
 * @param {string} statement
 * @returns {{text: string, chosen: boolean, key: string}[]}
 */
export function extractOptions(texts, statement) {
  /** @type {{key: string, text: string}[]} */ const found = [];
  const add = (/** @type {string} */ key, /** @type {string} */ text) => {
    const t = text.replace(/^[\s:–-]+|[\s.,;:!?]+$/g, '').trim();
    if (t.length < 2 || t.length > 120) return;
    if (found.some((f) => f.text.toLowerCase() === t.toLowerCase())) return;
    found.push({ key, text: ucfirst(t) });
  };
  for (const txt of [...texts, statement]) {
    for (const m of txt.matchAll(/\boption\s+([A-D1-9])\s*[:)\-–]\s*([^.;\n]+?)(?=\s+option\s+[A-D1-9]\b|[.;\n]|$)/gi)) add(m[1].toUpperCase(), m[2]);
    for (const m of txt.matchAll(/(?:^|[,:;.]\s*|\bfor\s[\w\s]{1,30},\s*)([A-Z][\w]*(?:\s[A-Z][\w]*){0,2})\s+(?:vs\.?|versus)\s+([A-Z][\w]*(?:\s[A-Z][\w]*){0,2})/g)) {
      add('', m[1]);
      add('', m[2]);
    }
    for (const m of txt.matchAll(/\bbetween\s+([\w\s-]{2,40}?)\s+and\s+([\w\s-]{2,40}?)(?=[.,;?]|$)/gi)) {
      add('', m[1]);
      add('', m[2]);
    }
  }
  if (found.length < 2) return [];
  const letter = /\boption\s+([A-D1-9])\b/i.exec(statement)?.[1]?.toUpperCase();
  const st = new Set(tokens(statement));
  const scores = found.map((f) => {
    if (letter && f.key === letter) return 100;
    const tk = tokens(f.text);
    const others = new Set(found.filter((g) => g !== f).flatMap((g) => tokens(g.text)));
    const distinct = tk.filter((x) => !others.has(x) && st.has(x)).length;
    const lead = tk[0] && st.has(tk[0]) ? 1.5 : 0;
    return distinct + lead;
  });
  const best = Math.max(...scores);
  const winners = scores.filter((s) => s === best).length;
  return found.slice(0, 6).map((f, i) => ({ text: f.text, chosen: best > 0 && winners === 1 && scores[i] === best, key: f.key }));
}

/**
 * URLs and ticket ids.
 * @param {string[]} texts
 */
export function extractLinks(texts) {
  /** @type {string[]} */ const out = [];
  for (const t of texts) {
    for (const m of t.matchAll(/https?:\/\/[^\s)>\]"']+/g)) out.push(m[0].replace(/[.,;:]+$/, ''));
    for (const m of t.replace(/https?:\/\/\S+/g, ' ').matchAll(/\b[A-Z][A-Z0-9]{1,9}-\d{1,6}\b/g)) if (!/^(PDR|ADR|DR)-/.test(m[0])) out.push(m[0]);
  }
  return [...new Set(out)].slice(0, 12);
}

/**
 * Explicit references to ledger entries: "decision 9", "PDR-0012", "#0012".
 * @param {string} text
 */
export function referencedNumbers(text) {
  return [...String(text).matchAll(/\b(?:decision|pdr|adr|dr)[\s#-]*0*(\d{1,5})\b|#0*(\d{4})\b/gi)].map((m) => Number(m[1] ?? m[2]));
}

/**
 * Relate a candidate to an existing ledger entry.
 * @param {string} title
 * @param {string} statement
 * @param {Ledger|null|undefined} ledger
 * @returns {Candidate['related']}
 */
export function relate(title, statement, ledger) {
  if (!ledger?.entries.length) return null;
  const refs = referencedNumbers(statement);
  let entry = ledger.entries.find((e) => e.number !== null && refs.includes(e.number)) ?? null;
  let best = entry ? 1 : 0;
  const explicit = !!entry;
  if (!entry) {
    const text = `${title} ${statement}`;
    for (const e of ledger.entries) {
      const shared = tokens(`${e.title}`).filter((t) => new Set(tokens(text)).has(t)).length;
      const r = overlap(text, e.title);
      if (shared >= 2 && r >= 0.5 && r > best) {
        best = r;
        entry = e;
      }
    }
  }
  if (!entry || entry.number === null) return null;
  const same = /\b(?:no change|unchanged|stays?|remains?|still|keep(?:s|ing)? (?:it|the current)|reaffirm|confirm(?:s|ed)?)\b/i.test(statement);
  /** @type {'resolves'|'reaffirms'|'supersedes'|'recorded'} */
  let kind = 'supersedes';
  if (entry.status === 'proposed') kind = 'resolves';
  else if (same && explicit) kind = 'reaffirms';
  else if (!explicit && best >= 0.75 && entry.status === 'accepted') kind = 'recorded';
  else if (same) kind = 'reaffirms';
  return { number: entry.number, kind, title: entry.title, score: Math.round(best * 100) / 100 };
}

/**
 * @param {Message} m
 * @param {import('./redact.js').Redactor} red
 */
function who(m, red) {
  if (red.on) return red.person(m.author, m.role);
  if (m.author && m.role) return `${m.author} (${m.role})`;
  return m.author || m.role || 'Note';
}

/**
 * Detect decisions in a conversation.
 * @param {Conversation} conv
 * @param {{minConfidence?: number, ledger?: Ledger|null, redact?: boolean, names?: string[]}} [o]
 * @returns {{candidates: Candidate[], rejected: {id: string, text: string, confidence: number, reason: string}[], messages: number, source: string, kind: string}}
 */
export function detect(conv, o = {}) {
  const min = o.minConfidence ?? DEFAULT_MIN_CONFIDENCE;
  /** @type {Map<string,string>} */ const people = new Map();
  for (const m of conv.messages) if (m.author) people.set(m.author, m.role);
  const red = makeRedactor({ on: !!o.redact, names: o.names, people });
  const msgs = conv.messages;
  /** @type {(Candidate & {score: number, idx: number})[]} */ const found = [];
  /** @type {{id: string, text: string, confidence: number, reason: string}[]} */ const rejected = [];

  msgs.forEach((m, idx) => {
    const words = m.text.trim().split(/\s+/).length;
    if (isAgreement(m.text) && words <= 12) return;
    let best = { score: 0, pos: /** @type {Signal[]} */ ([]), neg: /** @type {Signal[]} */ ([]), s: '' };
    for (const s of sentences(m.text)) {
      const r = scoreSentence(s);
      if (r.pos.length && (r.score > best.score || !best.s)) best = { ...r, s };
    }
    if (!best.pos.length) {
      // Mentions decision words but announces nothing: record why it was ruled out.
      const near = sentences(m.text).find((x) => CONSIDER.test(x));
      if (near) {
        const r = scoreSentence(near);
        rejected.push({ id: m.id, text: red.text(near), confidence: 0, reason: r.neg.length ? r.neg.map((n) => n.label).join(', ') : 'no decision phrase' });
      }
      return;
    }
    // agreement: later short replies in the same thread (Slack) or the next two lines (notes)
    const later = msgs.slice(idx + 1).filter((x, j) => x.thread === m.thread && (conv.kind === 'slack' || j < 3));
    const agreeing = later.filter((x) => isAgreement(x.text) && x.author !== m.author);
    const agreements = agreeing.length + m.reactions;
    let score = best.score + Math.min(0.3, agreeing.length * 0.1) + Math.min(0.15, m.reactions * 0.05);
    const confidence = Math.round(Math.max(0, Math.min(1, score)) * 100) / 100;
    const signals = [...best.pos.map((p) => p.label), ...best.neg.map((n) => n.label), ...(agreements ? [`${agreements} agreeing ${agreements === 1 ? 'reply or reaction' : 'replies and reactions'}`] : [])];
    if (confidence < min) {
      rejected.push({ id: m.id, text: red.text(best.s), confidence, reason: best.neg.length ? best.neg.map((n) => n.label).join(', ') : 'weak signal' });
      return;
    }
    // context: earlier messages in the same thread (Slack) or under the same heading (notes)
    const ctxMsgs = msgs.slice(0, idx).filter((x) => x.thread === m.thread && x.id !== m.id && !(conv.kind === 'text' && x.thread === x.id)).slice(-4);
    const statement = best.s;
    const title = titleFrom(red.text(statement));
    const allText = [...ctxMsgs.map((x) => x.text), m.text];
    const opts = extractOptions(ctxMsgs.map((x) => red.text(x.text)), red.text(statement));
    const options = opts.map(({ text, chosen }) => ({ text, chosen }));
    // replies before the call that backed the chosen option ("B works for me") count as deciders too
    const pick = opts.find((x) => x.chosen)?.key;
    const backers = pick ? ctxMsgs.filter((x) => new RegExp(`^(?:option )?${pick}\\b`, 'i').test(x.text.trim())) : [];
    const deciders = [...new Set([m.role, ...backers.map((x) => x.role), ...agreeing.map((x) => x.role)].filter(Boolean))];
    const where = conv.kind === 'slack' ? `Slack #${m.channel || 'channel'}` : m.file;
    const when = [m.date, m.time].filter(Boolean).join(' ');
    found.push({
      id: m.id,
      idx,
      score,
      title,
      statement: red.text(statement),
      confidence,
      signals,
      date: m.date,
      time: m.time,
      author: red.on ? red.person(m.author, m.role) : m.author,
      owner: m.role || 'Unassigned',
      deciders,
      agreements,
      context: ctxMsgs.map((x) => ({ who: who(x, red), text: red.text(x.text) })),
      options,
      links: extractLinks(allText),
      related: relate(title, statement, o.ledger),
      source: `${where}${when ? `, ${when}${m.time ? ' UTC' : ''}` : ''}${m.line ? `, line ${m.line}` : ''}`,
      file: m.file,
      line: m.line,
      channel: m.channel,
    });
  });
  // one decision per idea: drop near-duplicates in the same thread, keep the stronger one
  const kept = found.filter((c, i) => !found.some((d, j) => j !== i && d.id !== c.id && msgs[d.idx].thread === msgs[c.idx].thread && overlap(d.title, c.title) >= 0.6 && (d.score > c.score || (d.score === c.score && j < i))));
  return {
    candidates: kept.map(({ score: _s, idx: _i, ...c }) => c),
    rejected,
    messages: msgs.length,
    source: conv.source,
    kind: conv.kind,
  };
}

/**
 * Human phrase for a related entry.
 * @param {Candidate['related']} r
 */
export function relatedText(r) {
  if (!r) return '';
  if (r.kind === 'resolves') return `resolves proposed ${num(r.number)}`;
  if (r.kind === 'reaffirms') return `reaffirms ${num(r.number)}`;
  if (r.kind === 'recorded') return `already recorded as ${num(r.number)}`;
  return `may supersede ${num(r.number)}`;
}
