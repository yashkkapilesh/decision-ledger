// Optional Slack adapter: pull one channel's history with a bot token into a Slack-export-shaped JSON file.
// Off unless you run `decision-ledger slack-pull` with SLACK_BOT_TOKEN set. HTTPS only, 20 s timeouts.

const API = 'https://slack.com/api/';

/**
 * @param {string} method
 * @param {Record<string,string>} params
 * @param {{token: string, fetchImpl?: typeof fetch}} o
 */
async function api(method, params, o) {
  const url = `${API}${method}?${new URLSearchParams(params)}`;
  const res = await (o.fetchImpl ?? fetch)(url, { headers: { authorization: `Bearer ${o.token}` }, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Slack ${method}: HTTP ${res.status}`);
  const data = /** @type {any} */ (await res.json());
  if (!data.ok) throw new Error(`Slack ${method}: ${data.error ?? 'error'}`);
  return data;
}

/**
 * Fetch a channel's messages (and thread replies) since `oldest` (YYYY-MM-DD).
 * @param {{channel: string, oldest?: string, token?: string, fetchImpl?: typeof fetch, maxPages?: number}} o
 * @returns {Promise<{messages: any[], users: any[]}>}
 */
export async function pullChannel(o) {
  const token = o.token ?? process.env.SLACK_BOT_TOKEN;
  if (!token) throw new Error('Set SLACK_BOT_TOKEN (a bot token with channels:history, groups:history and users:read). See slack/README.md.');
  if (!/^[A-Z0-9]{8,12}$/.test(o.channel)) throw new Error('--channel must be a Slack channel id like C0123ABCD');
  const oldest = o.oldest ? String(Date.parse(`${o.oldest}T00:00:00Z`) / 1000) : '0';
  /** @type {any[]} */ const messages = [];
  let cursor = '';
  for (let page = 0; page < (o.maxPages ?? 20); page++) {
    const data = await api('conversations.history', { channel: o.channel, oldest, limit: '200', ...(cursor ? { cursor } : {}) }, { token, fetchImpl: o.fetchImpl });
    for (const m of data.messages ?? []) {
      messages.push(m);
      if (m.reply_count && m.thread_ts === m.ts) {
        const r = await api('conversations.replies', { channel: o.channel, ts: m.ts, limit: '200' }, { token, fetchImpl: o.fetchImpl });
        messages.push(...(r.messages ?? []).filter((/** @type {any} */ x) => x.ts !== m.ts));
      }
    }
    cursor = data.response_metadata?.next_cursor ?? '';
    if (!cursor) break;
  }
  const ids = [...new Set(messages.map((m) => m.user).filter(Boolean))];
  const users = [];
  for (const id of ids.slice(0, 200)) {
    try {
      const u = await api('users.info', { user: id }, { token, fetchImpl: o.fetchImpl });
      users.push({ id: u.user.id, name: u.user.name, real_name: u.user.real_name, profile: { real_name: u.user.profile?.real_name, display_name: u.user.profile?.display_name, title: u.user.profile?.title } });
    } catch {
      /* missing users:read scope: roles stay unknown */
    }
  }
  messages.sort((a, b) => Number(a.ts) - Number(b.ts));
  return { messages, users };
}
