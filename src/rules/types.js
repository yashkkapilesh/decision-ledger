// Shared types for lint rules. One rule per file; register it in index.js.

/**
 * @typedef {object} Problem
 * @property {string} message     what is wrong, in plain words
 * @property {string} fix         how to fix it
 * @property {number} [line]      1-based line in the file (defaults to 1)
 */

/**
 * @typedef {object} Context
 * @property {import('../ledger.js').Ledger} ledger
 * @property {string} today       YYYY-MM-DD reference date
 * @property {{staleDays: number, requireLinks: boolean}} config
 */

/**
 * @typedef {object} Rule
 * @property {string} id              stable id, e.g. PDR001
 * @property {string} name            kebab-case name used in config
 * @property {string} title           human title
 * @property {'error'|'warning'} severity
 * @property {string} description     one sentence for docs and SARIF
 * @property {(pdr: import('../pdr.js').Pdr, ctx: Context) => Problem[]} check
 */

export {};
