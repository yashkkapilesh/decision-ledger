// Redaction for conversation text: emails, phone numbers and names (people become their role).

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// +44 20 7946 0958, (415) 555-0134, 415-555-0134, 07700 900123. Requires 9+ digits in total.
const PHONE = /(?<![\w/.-])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{2,4}(?:[\s.-]\d{2,4}){1,4}(?![\w/-])/g;

/**
 * @typedef {object} Redactor
 * @property {(s: string) => string} text   redact free text
 * @property {(name: string, role: string) => string} person  what to show instead of a speaker's name
 * @property {boolean} on
 */

/**
 * @param {string} s
 */
function escRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Build a redactor. Off = identity.
 * @param {{on?: boolean, names?: string[], people?: Map<string,string>}} [o]  people: known name -> role
 * @returns {Redactor}
 */
export function makeRedactor(o = {}) {
  if (!o.on) return { on: false, text: (s) => s, person: (n) => n };
  const people = o.people ?? new Map();
  /** @type {[RegExp, string][]} */ const subs = [];
  const all = new Map(people);
  for (const n of o.names ?? []) if (n.trim() && !all.has(n.trim())) all.set(n.trim(), '');
  // Longest names first so "Priya Raman" wins over "Priya".
  const names = [...all.keys()].filter((n) => n.length > 1).sort((a, b) => b.length - a.length);
  for (const n of names) {
    const role = all.get(n) || 'a teammate';
    subs.push([new RegExp(`@?\\b${escRe(n)}\\b`, 'g'), `[${role}]`]);
    const first = n.split(/\s+/)[0];
    if (first !== n && first.length > 2) subs.push([new RegExp(`@?\\b${escRe(first)}\\b`, 'g'), `[${role}]`]);
  }
  return {
    on: true,
    text(s) {
      let t = String(s).replace(EMAIL, '[email]').replace(PHONE, (m) => (m.replace(/\D/g, '').length >= 9 ? '[phone]' : m));
      for (const [re, rep] of subs) t = t.replace(re, rep);
      return t;
    },
    person: (_name, role) => role || 'Participant',
  };
}
