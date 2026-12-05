---
name: decision-ledger
description: Keep product decisions from vanishing into Slack. Finds decision language ("we decided", "let's go with", "agreed", "final call") in Slack exports and meeting notes, drafts product decision records (PDRs) into decisions/NNNN-title.md, and indexes, searches, supersedes and lints the ledger. Use when someone says "log this decision", "write a PDR / decision record", "what did we decide about X", "find the decisions in this Slack export / these notes", "did we already decide this", "we're reversing decision 12", "check our decision log", or "why did we choose X".
---

# decision-ledger: product decision records

decision-ledger is a deterministic CLI. Run it first, then add your judgement. Never invent decisions,
owners, dates or numbers that the CLI or the records do not contain.

## 1. Run the CLI (deterministic)

Prefer the installed CLI, otherwise npx (zero dependencies, no API key). The ledger lives in `decisions/`
unless `.decision-ledger.json` or `--dir` says otherwise.

```bash
npx -y decision-ledger search "address autocomplete"            # "what did we decide about X?"
npx -y decision-ledger show 13                                   # one record in full
npx -y decision-ledger detect <slack-export-or-notes> --redact   # decisions hiding in a conversation
npx -y decision-ledger capture <slack-export-or-notes> --redact --dry-run   # preview the drafts
npx -y decision-ledger capture <slack-export-or-notes> --redact             # write them
npx -y decision-ledger new "Title" --decision "..." --context "..." --owner PM --options "A; B" --chosen 2
npx -y decision-ledger supersede 9 --by 16                       # record a reversal on both files
npx -y decision-ledger lint                                      # record hygiene (exit 1 on errors)
npx -y decision-ledger index                                     # rewrite decisions/README.md
```

- Always pass `--redact` when the input is a real conversation. Drafts then name roles (PM, EM, Design),
  not people, and emails and phone numbers are removed.
- Run `capture --dry-run` first and show the user the drafts. Write them only when they agree.
- `detect` reports how each decision relates to the ledger: **resolves** (settles a proposed record),
  **reaffirms** (no new record needed), **supersedes** (a reversal: confirm, then run `supersede`),
  or **recorded** (already in the ledger). Respect that: do not file a duplicate.
- Only use `--llm` if the user asks for it. It sends each draft's title, decision sentence and context
  messages to their configured provider.
- MCP is available too: `decision-ledger mcp` exposes `search_decisions`, `get_decision`, `log_decision`,
  `detect_decisions` and `lint_decisions`.

## 2. Write commentary (your judgement)

1. Answer the question first ("We decided on 2 Dec to use Loqate for UK and Ireland, record 0017"), quoting
   the record number and status. If a record is superseded, follow it to the one in force and say so.
2. For new drafts, fill what the CLI could not know: Consequences (what changes, what cost was accepted)
   and any missing option that was on the table. Ask the owner rather than guessing.
3. Turn lint findings into a short to-do list, errors first. Stale proposals need a decision or a
   `rejected` status, not a new date.
4. Never edit a superseded record's Decision text. History is kept by striking through, not rewriting.

## Fallback (CLI unavailable)

If neither `decision-ledger` nor `npx` can run, keep the same shape by hand:

- File each decision as `decisions/NNNN-short-title.md` (next free number, four digits) with front matter:
  `id`, `title`, `status` (proposed, accepted, superseded, deprecated, rejected), `date` (YYYY-MM-DD),
  `owner` (a role, not a person), `deciders`, `tags`, `supersedes`, `superseded_by`, `links`, `source`.
- Body sections: `## Context`, `## Options considered` (bold the chosen one), `## Decision`,
  `## Consequences`, `## Links`.
- A message counts as a decision when it announces one ("we decided", "let's go with", "agreed:",
  "final call") and is not a question, a hedge ("maybe", "I think") or a hypothetical ("once we decide").
- On a reversal, set the old record to `superseded` with `superseded_by`, and list it under `supersedes`
  in the new one.
- Say clearly that the result was produced without the deterministic tool.
