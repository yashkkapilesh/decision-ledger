// SARIF 2.1.0 for lint findings (GitHub code scanning).
import { RULES } from '../rules/index.js';
import { VERSION } from '../version.js';

/**
 * @param {ReturnType<import('../lint.js').lint>} result
 */
export function toSarif(result) {
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'decision-ledger',
            version: VERSION,
            informationUri: 'https://github.com/yashkkapilesh/decision-ledger',
            rules: RULES.map((r) => ({ id: r.id, name: r.name, shortDescription: { text: r.title }, fullDescription: { text: r.description }, defaultConfiguration: { level: r.severity === 'error' ? 'error' : 'warning' } })),
          },
        },
        results: result.findings.map((f) => ({
          ruleId: f.rule,
          level: f.severity === 'error' ? 'error' : 'warning',
          message: { text: `${f.message} Fix: ${f.fix}` },
          locations: [{ physicalLocation: { artifactLocation: { uri: f.file }, region: { startLine: Math.max(1, f.line) } } }],
        })),
      },
    ],
  };
}
