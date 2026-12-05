// Optional .decision-ledger.json in the working directory.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * @typedef {object} Config
 * @property {string} [dir]              ledger directory (default: decisions)
 * @property {string} [project]          name shown in reports
 * @property {number} [staleDays]        proposals older than this are flagged (default 30)
 * @property {number} [minConfidence]    detection threshold (default 0.5)
 * @property {Record<string, 'error'|'warning'|'off'>} [rules]
 * @property {Record<string, string>} [roles]   person or Slack user id -> role
 * @property {string[]} [redactNames]
 */

/**
 * @param {string|undefined} file
 * @param {string} cwd
 * @returns {Config}
 */
export function loadConfig(file, cwd) {
  const path = resolve(cwd, file ?? '.decision-ledger.json');
  if (!existsSync(path)) {
    if (file) throw new Error(`config file not found: ${file}`);
    return {};
  }
  let j;
  try {
    j = JSON.parse(readFileSync(path, 'utf8'));
  } catch (e) {
    throw new Error(`${file ?? '.decision-ledger.json'}: ${/** @type {Error} */ (e).message}`);
  }
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('config must be a JSON object');
  /** @type {Config} */ const c = {};
  if (typeof j.dir === 'string') c.dir = j.dir;
  if (typeof j.project === 'string') c.project = j.project;
  if (Number.isFinite(j.staleDays)) c.staleDays = j.staleDays;
  if (Number.isFinite(j.minConfidence)) c.minConfidence = j.minConfidence;
  if (j.rules && typeof j.rules === 'object') c.rules = Object.fromEntries(Object.entries(j.rules).filter(([, v]) => ['error', 'warning', 'off'].includes(String(v))).map(([k, v]) => [k, /** @type {any} */ (v)]));
  if (j.roles && typeof j.roles === 'object') c.roles = Object.fromEntries(Object.entries(j.roles).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, String(v)]));
  if (Array.isArray(j.redactNames)) c.redactNames = j.redactNames.filter((x) => typeof x === 'string');
  return c;
}
