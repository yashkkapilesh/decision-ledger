// README badge: shields.io static badge URL + endpoint JSON. Oxblood, like the ledger cover.

/**
 * @param {string} s
 */
function shieldsEscape(s) {
  return encodeURIComponent(s.replace(/-/g, '--').replace(/_/g, '__'));
}

/**
 * @param {import('../report.js').Report} rep
 * @param {{link?: string}} [o]
 */
export function badge(rep, o = {}) {
  const s = rep.summary;
  const label = 'decisions';
  const message = `${s.inForce} in force${s.superseded ? `, ${s.superseded} reversed` : ''}`;
  const color = rep.lint.errors ? 'B42323' : '7F1D1D';
  const url = `https://img.shields.io/badge/${shieldsEscape(label)}-${shieldsEscape(message)}-${color}`;
  const link = o.link ?? 'https://github.com/yashkkapilesh/decision-ledger';
  return { label, message, color, url, markdown: `[![${label}: ${message}](${url})](${link})`, endpoint: { schemaVersion: 1, label, message, color } };
}
