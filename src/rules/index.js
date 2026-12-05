// Rule registry. Add a rule: create a file in this folder, import it here, add tests (see CONTRIBUTING.md).
import frontMatter from './front-matter.js';
import requiredFields from './required-fields.js';
import status from './status.js';
import date from './date.js';
import numbering from './numbering.js';
import sections from './sections.js';
import options from './options.js';
import ownerRole from './owner-role.js';
import supersedeLinks from './supersede-links.js';
import supersedePairs from './supersede-pairs.js';
import staleProposal from './stale-proposal.js';
import placeholder from './placeholder.js';
import consequences from './consequences.js';

/** @type {import('./types.js').Rule[]} */
export const RULES = [frontMatter, requiredFields, status, date, numbering, sections, options, ownerRole, supersedeLinks, supersedePairs, staleProposal, placeholder, consequences];
