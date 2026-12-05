// Optional, opt-in LLM assist (BYOK). Never runs unless --llm is passed.
// Sends ONLY, per captured decision: its title, the decision sentence and the context messages
// shown in the draft (already redacted when --redact is on). The reply is added to the draft as a
// labelled, unverified summary. Detection, confidence and lint never depend on it.

/**
 * @typedef {object} Provider
 * @property {'anthropic'|'openai'|'ollama'} name
 * @property {string} model
 * @property {string} url
 * @property {Record<string,string>} headers
 */

const DEFAULT_MODELS = { anthropic: 'claude-sonnet-5-5', openai: 'gpt-4o-mini', ollama: 'llama3.1' };

/**
 * Pick a provider from environment variables. Keys are never logged or written.
 * @param {Record<string, string|undefined>} env
 * @returns {Provider|null}
 */
export function detectProvider(env = process.env) {
  const pick = (env.DECISION_LEDGER_LLM || '').toLowerCase();
  const model = env.DECISION_LEDGER_MODEL;
  if ((pick === 'anthropic' || !pick) && env.ANTHROPIC_API_KEY) {
    return {
      name: 'anthropic',
      model: model || DEFAULT_MODELS.anthropic,
      url: 'https://api.anthropic.com/v1/messages',
      headers: { 'content-type': 'application/json', 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    };
  }
  if ((pick === 'openai' || !pick) && env.OPENAI_API_KEY) {
    const base = (env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
    assertSafeUrl(base);
    return { name: 'openai', model: model || DEFAULT_MODELS.openai, url: `${base}/chat/completions`, headers: { 'content-type': 'application/json', authorization: `Bearer ${env.OPENAI_API_KEY}` } };
  }
  if ((pick === 'ollama' || !pick) && env.OLLAMA_HOST) {
    const host = (/^https?:\/\//.test(env.OLLAMA_HOST) ? env.OLLAMA_HOST : `http://${env.OLLAMA_HOST}`).replace(/\/+$/, '');
    assertSafeUrl(host);
    return { name: 'ollama', model: model || DEFAULT_MODELS.ollama, url: `${host}/api/chat`, headers: { 'content-type': 'application/json' } };
  }
  return null;
}

/**
 * Remote providers must use HTTPS; plain HTTP is only allowed for localhost.
 * @param {string} url
 */
export function assertSafeUrl(url) {
  const u = new URL(url);
  const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(u.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) throw new Error(`Refusing non-HTTPS LLM endpoint: ${u.origin}`);
}

const SYSTEM = [
  'You help a product manager write a product decision record from a chat thread.',
  'Summarise the context in at most two plain sentences: what question forced the decision and what was weighed.',
  'Do not invent facts, numbers, names or reasons that are not in the messages. Refer to people by the role shown.',
  'Reply with JSON only: {"summary": "..."}',
].join(' ');

/**
 * Exactly the text sent for one draft (also printed by --llm --dry-run).
 * @param {import('./capture.js').PlannedDraft} p
 */
export function promptFor(p) {
  const c = p.candidate;
  return [`Decision title: ${c.title}`, `Decision sentence: ${c.statement}`, 'Messages before it:', ...c.context.map((m) => `- ${m.who}: ${m.text}`)].join('\n');
}

/**
 * @param {Provider} p
 * @param {string} user
 * @param {typeof fetch} fetchImpl
 * @returns {Promise<string>}
 */
async function call(p, user, fetchImpl) {
  /** @type {any} */ let body;
  if (p.name === 'anthropic') body = { model: p.model, max_tokens: 300, temperature: 0, system: SYSTEM, messages: [{ role: 'user', content: user }] };
  else if (p.name === 'openai') body = { model: p.model, temperature: 0, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] };
  else body = { model: p.model, stream: false, format: 'json', options: { temperature: 0 }, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }] };
  const res = await fetchImpl(p.url, { method: 'POST', headers: p.headers, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
  if (!res.ok) throw new Error(`${p.name} HTTP ${res.status}`);
  const data = /** @type {any} */ (await res.json());
  if (p.name === 'anthropic') return String(data?.content?.[0]?.text ?? '');
  if (p.name === 'openai') return String(data?.choices?.[0]?.message?.content ?? '');
  return String(data?.message?.content ?? '');
}

/**
 * Validate a model reply. Returns null when unusable.
 * @param {string} raw
 */
export function parseReply(raw) {
  const m = /\{[\s\S]*\}/.exec(raw);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]);
    const summary = typeof j.summary === 'string' ? j.summary.replace(/\s+/g, ' ').trim() : '';
    if (!summary || summary.length > 600) return null;
    return { summary };
  } catch {
    return null;
  }
}

/**
 * Add a labelled LLM context summary to each planned draft.
 * @param {import('./capture.js').PlannedDraft[]} planned
 * @param {{env?: Record<string,string|undefined>, fetchImpl?: typeof fetch, log?: (s:string)=>void, max?: number}} [o]
 */
export async function llmSummaries(planned, o = {}) {
  const log = o.log ?? ((s) => process.stderr.write(s + '\n'));
  const provider = detectProvider(o.env ?? process.env);
  if (!provider) {
    log('decision-ledger: --llm given but no provider configured (set ANTHROPIC_API_KEY, OPENAI_API_KEY or OLLAMA_HOST). Continuing without it.');
    return { provider: null, added: 0, failed: 0 };
  }
  const list = planned.slice(0, o.max ?? 25);
  log(`decision-ledger: --llm sending ${list.length} draft(s) to ${provider.name} (${provider.model}). Sent per draft: its title, decision sentence and the context messages in the draft. Nothing else.`);
  let added = 0;
  let failed = 0;
  for (const p of list) {
    try {
      const r = parseReply(await call(provider, promptFor(p), o.fetchImpl ?? fetch));
      if (r) {
        p.draft.notes = [...(p.draft.notes ?? []), `LLM summary (unverified, ${provider.name}): ${r.summary}`];
        added++;
      } else failed++;
    } catch (e) {
      failed++;
      log(`decision-ledger: LLM call failed for "${p.candidate.title}": ${/** @type {Error} */ (e).message}`);
    }
  }
  return { provider, added, failed };
}
