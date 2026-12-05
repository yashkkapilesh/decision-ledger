// Owner roles. A decision record names the accountable role (PM, EM, Design...), not a person.

/** Job title patterns to short role names. First match wins. */
export const ROLE_PATTERNS = /** @type {[RegExp, string][]} */ ([
  [/\b(head|vp|director|chief)\b.*\bproduct\b|\bcpo\b/i, 'Head of Product'],
  [/\b(head|vp|director)\b.*\bengineering\b|\bcto\b/i, 'Head of Engineering'],
  [/\bproduct (manager|owner|lead)\b|\bpm\b|\bpo\b|\bgpm\b/i, 'PM'],
  [/\bengineering (manager|lead)\b|\btech(nical)? lead\b|\bem\b|\btl\b/i, 'EM'],
  [/\b(product |ux |ui )?design(er)?\b|\bux\b/i, 'Design'],
  [/\b(software|backend|frontend|staff|senior|principal)? ?engineer\b|\bdeveloper\b|\bdev\b/i, 'Engineering'],
  [/\bqa\b|\bquality\b|\btest(er|ing)?\b/i, 'QA'],
  [/\bdata\b|\banalyst\b|\banalytics\b/i, 'Data'],
  [/\bfinance\b|\bcfo\b|\bcontroller\b/i, 'Finance'],
  [/\blegal\b|\bcounsel\b|\bcompliance\b/i, 'Legal'],
  [/\bsupport\b|\bcustomer success\b|\bcx\b|\bcs\b/i, 'Support'],
  [/\bmarketing\b|\bgrowth\b/i, 'Marketing'],
  [/\bsales\b|\baccount exec/i, 'Sales'],
  [/\bsecurity\b/i, 'Security'],
  [/\bceo\b|\bfounder\b/i, 'CEO'],
]);

/** Short role names that are acceptable as an owner value. */
const ROLE_WORDS = /^(pm|po|em|tl|qa|ux|ui|cto|cpo|ceo|cfo|vp|gpm|design|engineering|product|data|finance|legal|support|marketing|sales|security|ops|operations|platform|growth|research|team|squad|guild|council|leadership|head|lead|manager|owner|director|chief|of|and|the|&|\/|-|[a-z]+ team|[a-z]+ lead)$/i;

/**
 * Normalise a job title to a short role, or '' when nothing matches.
 * @param {string} title
 */
export function roleFromTitle(title) {
  const t = String(title ?? '').trim();
  if (!t) return '';
  for (const [re, role] of ROLE_PATTERNS) if (re.test(t)) return role;
  return '';
}

/**
 * Does an owner value look like a person's name (or email) rather than a role?
 * "Dana Whitfield" -> true, "PM" / "Head of Product" / "Checkout team" -> false.
 * @param {string} owner
 */
export function looksLikePerson(owner) {
  const o = String(owner ?? '').trim();
  if (!o) return false;
  if (/@/.test(o)) return true;
  if (roleFromTitle(o)) return false;
  const words = o.split(/\s+/);
  if (words.every((w) => ROLE_WORDS.test(w))) return false;
  if (/\bteam\b|\bsquad\b|\bguild\b|\bcouncil\b/i.test(o)) return false;
  return words.length >= 1 && words.length <= 4 && words.every((w) => /^[A-Z][a-z'’-]+$/.test(w) || /^[A-Z]\.?$/.test(w)) && words.length >= 2;
}
