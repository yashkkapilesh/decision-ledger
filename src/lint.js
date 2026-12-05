// Run the lint rules over a ledger.
import { RULES } from './rules/index.js';
import { today as todayFn } from './util.js';

/** @typedef {import('./ledger.js').Ledger} Ledger */

/**
 * @typedef {object} Finding
 * @property {string} rule        rule id (PDR001)
 * @property {string} name        rule name
 * @property {string} title
 * @property {'error'|'warning'} severity
 * @property {string} file
 * @property {number} line
 * @property {number|null} number decision number
 * @property {string} message
 * @property {string} fix
 */

/**
 * @typedef {object} LintConfig
 * @property {number} [staleDays]
 * @property {Record<string, 'error'|'warning'|'off'>} [rules]  override severity by rule id or name
 */

/**
 * @param {Ledger} ledger
 * @param {{today?: string, config?: LintConfig}} [o]
 * @returns {{findings: Finding[], errors: number, warnings: number, clean: number, total: number}}
 */
export function lint(ledger, o = {}) {
  const cfg = o.config ?? {};
  const ctx = { ledger, today: o.today ?? todayFn(), config: { staleDays: cfg.staleDays ?? 30, requireLinks: false } };
  /** @type {Finding[]} */ const findings = [];
  for (const p of ledger.entries) {
    for (const rule of RULES) {
      const sev = cfg.rules?.[rule.id] ?? cfg.rules?.[rule.name] ?? rule.severity;
      if (sev === 'off') continue;
      for (const pr of rule.check(p, ctx)) {
        findings.push({ rule: rule.id, name: rule.name, title: rule.title, severity: sev, file: p.file, line: pr.line ?? 1, number: p.number, message: pr.message, fix: pr.fix });
      }
    }
  }
  const dirty = new Set(findings.map((f) => f.file));
  return {
    findings,
    errors: findings.filter((f) => f.severity === 'error').length,
    warnings: findings.filter((f) => f.severity === 'warning').length,
    clean: ledger.entries.filter((e) => !dirty.has(e.file)).length,
    total: ledger.entries.length,
  };
}
