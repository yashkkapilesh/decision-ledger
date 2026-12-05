// Stable JSON for scripts and CI.
import { VERSION } from '../version.js';

/**
 * @param {import('../report.js').Report} rep
 */
export function toJson(rep) {
  return {
    tool: 'decision-ledger',
    version: VERSION,
    project: rep.project,
    dir: rep.dir,
    today: rep.today,
    finding: rep.finding,
    summary: rep.summary,
    entries: rep.rows.filter((r) => r.kind === 'entry').map(({ kind: _k, ...r }) => r),
    reversals: rep.reversals.map((r) => ({ from: r.from.number, to: r.to.number, days: r.days })),
    lint: { errors: rep.lint.errors, warnings: rep.lint.warnings, clean: rep.lint.clean, total: rep.lint.total, findings: rep.lint.findings },
    detection: rep.detection,
  };
}
