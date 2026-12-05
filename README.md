# decision-ledger

Find the product decisions buried in Slack and meeting notes, file them as decision records in your repo, and keep the ledger honest. For PMs and EMs who are tired of asking "wait, didn't we decide this in October?".

![decision-ledger share card: 4 decisions never left Slack, next to the ledger page with superseded entries struck through](examples/output/card.svg)

[![CI](https://github.com/yashkkapilesh/decision-ledger/actions/workflows/ci.yml/badge.svg)](https://github.com/yashkkapilesh/decision-ledger/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
![Node >= 20](https://img.shields.io/badge/node-%3E%3D20-339933)
![zero dependencies](https://img.shields.io/badge/dependencies-0-success)

The HTML report draws the ledger as a bound book: one ruled line per decision, a red margin, reversed decisions struck through, and the decisions found in Slack pencilled in underneath, waiting to be filed ([open the example](examples/output/ledger.html)).

![decision-ledger HTML report for the example checkout team](docs/report.png)

## What's New

- **v0.1.0** (2026-12-05): first release. Deterministic decision detection in Slack exports and notes, PDR drafting into `decisions/NNNN-title.md`, index, BM25 search, supersede on both files, 13 lint rules (terminal, JSON, Markdown, SARIF), an HTML ledger report, an SVG share card, a badge, `--redact`, an MCP server with `search_decisions`, `get_decision` and `log_decision`, an Agent Skill and an optional read-only Slack app.

## Why

Product decisions get made in threads: "final call: we drop saved cards on mobile web for v2", three thumbs up, and it is gone. Six months later nobody can say what was decided, who owned it, what the alternatives were, or whether a later thread reversed it. Architecture Decision Records solved this for engineers, but nobody writes them for product calls, because writing them is the chore.

decision-ledger does the chore:

1. **Detect**: reads a Slack export (or a channel pulled with the optional Slack app) or plain meeting notes, and scores every sentence against fixed phrase rules. It finds the decisions, works out the owner's role, the options that were on the table, the agreeing replies, and any ticket or doc links. Questions, hedges and "once we decide" are ruled out, with the reason shown.
2. **Relate**: compares each decision with the ledger you already have. It knows when a thread *settles* a proposed record, *reaffirms* one (no new record needed), *changes* one, or is *already recorded*.
3. **Draft**: writes a PDR with front matter (`id`, `title`, `status`, `date`, `owner`, `deciders`, `tags`, `supersedes`, `links`, `source`) and sections for Context (the thread, quoted), Options considered, Decision, Consequences and Links. Settled proposals are marked superseded on both files.
4. **Keep it honest**: index, search, supersede and lint. Lint catches broken supersede chains, stale proposals, placeholders, missing alternatives and owners recorded as people instead of roles, and gates CI.

## Quickstart

```bash
# no install, no API key: the bundled example ledger and three days of its Slack channel
npx decision-ledger demo

# your own team
npx decision-ledger detect slack-export/ --redact                 # what was decided, and is it recorded?
npx decision-ledger capture slack-export/ --redact --dry-run      # preview the drafts
npx decision-ledger capture slack-export/ --redact                # write decisions/NNNN-*.md
npx decision-ledger search "address autocomplete"                 # what did we decide?
npx decision-ledger lint                                          # CI gate
```

From source:

```bash
git clone https://github.com/yashkkapilesh/decision-ledger && cd decision-ledger
node bin/decision-ledger.js demo      # zero dependencies, so no npm install needed
npm test                              # 56 tests, node --test
```

Keyless demo that also writes the HTML report and share card:

```bash
npx decision-ledger demo --out ./demo-out
```

## Sample output

Real output of `npx decision-ledger demo --no-color`, on [`examples/decisions/`](examples/decisions) (a fictional checkout team's ledger of 15 PDRs) and [`examples/slack-export/`](examples/slack-export) (three days of its `#product-checkout` channel):

```text
decision-ledger  Checkout  examples/decisions

4 decisions never left Slack
The ledger holds 15 decisions since 12 Mar: 9 in force, 3 reversed after 119
days on the median. 4 more were made in Slack and never written down. Each one
is drafted below, ready to file.

  No.    Date    Decision                       Owner         Status
  0001   12 Mar  Stripe as the only payment p…  PM            Superseded by 0013
! 0002   19 Mar  Require an account before ch…  PM            Superseded by 0006
  0003   2 Apr   Cards and PayPal only at lau…  PM            In force
  0004   16 Apr  Addresses live in the custom…  EM            In force
  0005   7 May   Multi-step checkout first      Design        Superseded by 0011
  0006   28 May  Allow guest checkout           PM            In force
  0007   11 Jun  Tax-inclusive prices in the…   Finance       In force
! 0008   2 Jul   No buy now, pay later in 2026  Dana Whitfi…  In force
! 0009   23 Jul  Retry a failed payment once    EM            In force
! 0010   13 Aug  Address autocomplete from a…   PM            Proposed
  0011   3 Sep   One-page checkout behind a f…  Design        In force
! 0012   1 Oct   Saved cards on mobile web      PM            Proposed
  0013   3 Nov   Add Adyen for EU card paymen…  PM            In force
  0014   20 Nov  Accept crypto payments         PM            Rejected
  0015   28 Nov  Coupon field moves to the or…  Design        In force

  Found in Slack, not yet recorded
  draft  1 Dec   Drop saved cards on mobile w…  PM            resolves 0012
  draft  2 Dec   Loqate for address autocompl…  PM            resolves 0010
  draft  2 Dec   Apple Pay: 9 December launch…  Head of Pro…  not recorded
  draft  3 Dec   Show delivery estimates on t…  PM            not recorded

Hygiene  1 error, 7 warnings  10 of 15 entries clean, ! marks the rest
  0002  PDR010  Marked superseded, but superseded_by is empty (0006 says it
                replaces this one).
  0008  PDR008  The owner field holds a person's name, not a role.
  0009  PDR007  Only one option is listed, so nobody can see what was turned
                down.
  0010  PDR011  Proposed 114 days ago and still waiting for a call.
  0010  PDR012  The decision says "to be chosen", so nothing has been decided
                yet.
  0012  PDR011  Proposed 65 days ago and still waiting for a call.
  …and 2 more. Run decision-ledger lint for all of them.
```

`decision-ledger detect examples/slack-export` explains each find, and what it ruled out (excerpt):

```text
5 decisions found in 19 messages

  0.85  Drop saved cards on mobile web for v2 and revisit in Q1
        1 Dec 10:02  PM  with EM, Design  PAY-260
        "Final call: we drop saved cards on mobile web for v2 and revisit in
        Q1."
        resolves proposed 0012  Saved cards on mobile web

  0.60  Payment retries stay at one attempt; no change to decision 9
        3 Dec 09:05  EM
        "Agreed in standup: payment retries stay at one attempt; no change to
        decision 9."
        reaffirms 0009  Retry a failed payment once

Ruled out  5  talks about deciding, announces nothing
  question                  "Should we decide on refunds as store credit before…
  hedged                    "I think we might move the promo code below the tot…
```

The draft `capture` writes for the first one ([`examples/output/drafts/0016-…md`](examples/output/drafts/0016-drop-saved-cards-on-mobile-web-for-v2-and-revisit-in-q1.md), with `--redact`):

```markdown
---
id: 16
title: Drop saved cards on mobile web for v2 and revisit in Q1
status: accepted
date: 2026-12-01
owner: PM
deciders: [PM, EM, Design]
tags: [payments, mobile]
supersedes: [12]
superseded_by:
links: [PAY-260]
source: "Slack #product-checkout, 2026-12-01 10:02 UTC"
confidence: 0.85
---

# 0016. Drop saved cards on mobile web for v2 and revisit in Q1

## Context

> **PM**: Saved cards on mobile web (decision 12 is still open). Option A: keep saved cards on mobile web for v2. Option B: drop them for v2 and revisit in Q1. Thoughts? The estimate is in PAY-260.
>
> **EM**: B. Tokenisation on mobile web is about 3 sprints, and it would push the Adyen work.
>
> **Design**: B works for me if we keep the "remember me" toggle for addresses.

This settles proposed decision 0012 (Saved cards on mobile web).

## Options considered

- Keep saved cards on mobile web for v2
- **Drop them for v2 and revisit in Q1** (chosen)

## Decision

We drop saved cards on mobile web for v2 and revisit in Q1.
```

Every committed artifact is in [`examples/output/`](examples/output): [HTML report](examples/output/ledger.html), [share card](examples/output/card.svg), [Markdown](examples/output/ledger.md), [JSON](examples/output/ledger.json), [SARIF](examples/output/lint.sarif), [detection JSON](examples/output/detect-slack.json), the [drafts](examples/output/drafts) and the generated [ledger index](examples/decisions/README.md). [`examples/meeting-notes.md`](examples/meeting-notes.md) shows detection on plain notes.

## Why not ChatPRD, Dovetail, Notion AI or "just ask the LLM"?

ChatPRD helps you write documents, Dovetail organises research, and Notion AI or Slack AI will summarise a channel if you ask. None of them keep a numbered, version-controlled record of what was decided, by which role, instead of what, and what later replaced it. An LLM summary changes every time you ask and cannot be diffed or gated in CI. decision-ledger is deterministic: the same export always gives the same decisions, confidence and drafts, and the ledger is plain Markdown in your repo, next to the code it explains. It runs locally, needs no account or key, and sends nothing anywhere. If you already keep ADRs, the format will feel familiar; decision-ledger adds the part ADR tools skip, which is getting the decision out of Slack in the first place.

## How detection works

Each sentence is scored against fixed phrase rules. The score is the strongest positive signal, plus a quarter of any other positive signals, plus the negatives, plus agreement:

| Signal | Weight | Matches, for example |
| --- | --- | --- |
| "we decided" | +0.70 | we decided, it's decided, decided to / against |
| "Decision:" label | +0.70 | Decision: …, Agreed: …, Outcome: …, Resolved: … |
| "final call" | +0.70 | final call, final decision, the call is, my call |
| "go with" | +0.60 | let's go with, we're going with, going ahead with |
| "agreed" | +0.60 | we agreed to, everyone agreed, consensus reached |
| "settled on" | +0.60 | settled on, signed off on, locking it in |
| "we chose" | +0.60 | we chose, we picked, we opted for |
| "approved" | +0.45 | is approved, approved the plan |
| "going forward" | +0.30 | going forward, from now on |
| "we will / won't" | +0.20 | we'll ship, we won't support |
| "logging it" | +0.20 | for the record, log this as a decision |
| not decided yet | -0.90 | not decided, nobody has agreed, still open |
| hypothetical | -0.70 | once we decide, need to decide, to be decided |
| question | -0.60 | any sentence that asks |
| hedged | -0.35 | maybe, I think, probably, leaning towards |
| still under discussion | -0.30 | let's discuss, thoughts?, I propose |
| agreeing replies | +0.10 each, up to +0.30 | "+1", "B works for me", "agreed" in the thread |
| reactions | +0.05 each, up to +0.15 | :+1:, :white_check_mark:, :100:, :ok_hand: |

A sentence is a decision at **0.50** or more (`--min-confidence`). Messages that mention deciding but stay under the line are listed as "ruled out" with the reason. Context is the earlier messages in the same thread (or under the same heading in notes). Options come from "Option A / B", "A vs B" and "X or Y" phrasing, and the chosen one from the decision sentence or the letter in agreeing replies. Owner is the author's role, from the Slack profile title, a `(Role)` in notes, or `--roles`.

Relation to the existing ledger uses explicit references ("decision 12", "PDR-0012", "#0012") and word overlap with record titles and decisions:

| Relation | Means | `capture` does |
| --- | --- | --- |
| resolves | the thread decides a **proposed** record | drafts a new record that supersedes it, marks the proposal superseded |
| reaffirms | the thread repeats a record in force | nothing (shown in `detect`) |
| supersedes | the thread changes a record in force | drafts it with a note; you confirm with `decision-ledger supersede` |
| recorded | already in the ledger, no reference needed | nothing (use `--all` to draft anyway) |

## Lint rules

Each rule is its own file in [`src/rules/`](src/rules). Errors exit 1; warnings exit 1 only past `--max-warnings`.

| Rule | Name | Default | Checks |
| --- | --- | --- | --- |
| PDR001 | `front-matter` | error | Every decision file starts with readable YAML front matter between `---` lines. |
| PDR002 | `required-fields` | error | The id, title, status and date fields are present. |
| PDR003 | `status` | error | status is one of proposed, accepted, superseded, deprecated, rejected. |
| PDR004 | `date` | error | The date is a real calendar date in YYYY-MM-DD form and not in the future. |
| PDR005 | `numbering` | error | Each decision has a unique number that matches its `NNNN-` file name prefix. |
| PDR006 | `sections` | error | The record has a non-empty `## Context` and `## Decision`. |
| PDR007 | `options` | warning | At least two options are listed, so a later reader knows what was turned down. |
| PDR008 | `owner-role` | warning | The owner is a role (PM, EM, Design), not a person, so the record survives team changes. |
| PDR009 | `supersede-links` | error | `supersedes` and `superseded_by` point at decisions that exist. |
| PDR010 | `supersede-pairs` | error | A superseded decision names its successor, and the successor lists it under `supersedes`. |
| PDR011 | `stale-proposal` | warning | A proposed decision older than 30 days (`staleDays`) still needs a call. |
| PDR012 | `placeholder` | warning | The decision does not contain TBD, TODO, ??? or "to be decided". |
| PDR013 | `consequences` | warning | Accepted decisions say what changes and what cost was accepted. |

The example ledger has one planted problem of most kinds, so the demo shows them.

## Usage

```text
decision-ledger detect <slack-export|notes>   [--redact] [--names "A,B"] [--roles FILE] [--min-confidence N] [--format terminal|json|md]
decision-ledger capture <slack-export|notes>  [--dir DIR] [--redact] [--dry-run] [--all] [--llm]
decision-ledger new "<title>"                 [--decision T --context T --owner ROLE --options "A; B" --chosen N --status S --date D --tags a,b --links a,b --supersedes N]
decision-ledger index                         [--check] [--dry-run]
decision-ledger search "<query>"              [--status S] [--tag T] [--format terminal|json]
decision-ledger show <number>
decision-ledger supersede <old> --by <new>
decision-ledger lint                          [--format terminal|json|md|sarif] [--max-warnings N]
decision-ledger report                        [--from INPUT] [--format terminal|html|md|json] [-o FILE] [--card FILE] [--badge]
decision-ledger demo                          [--out DIR]
decision-ledger slack-pull --channel C0123ABCD --out DIR [--oldest YYYY-MM-DD]
decision-ledger mcp
```

Inputs for `detect` and `capture`: a Slack export folder (with `users.json` and one folder per channel), a single channel folder, a channel JSON file, or plain text / Markdown notes with lines like `[2026-12-02 10:30] Priya (PM): Let's go with Loqate.` or `Name (Role): text`.

Exit codes: `0` ok, `1` lint errors, warnings over `--max-warnings`, or index out of date with `--check`, `2` usage or input error.

Share card and badge:

```bash
npx decision-ledger report --format html -o ledger.html --card card.svg --badge
# Badge: ![decisions: 9 in force, 3 reversed](https://img.shields.io/badge/decisions-9%20in%20force%2C%203%20reversed-B42323)  (oxblood 7F1D1D when lint is clean)
```

## Install for your agent harness

**Claude Code (Agent Skill)**: copy the skill folder:

```bash
mkdir -p ~/.claude/skills && cp -r skill/decision-ledger ~/.claude/skills/
```

Then ask: *"what did we decide about address autocomplete?"*, *"find the decisions in this Slack export"* or *"log this as a decision"*. The skill runs the CLI (deterministic), then writes commentary.

**Codex, Cursor, Gemini CLI**: point the tool at the same [`skill/decision-ledger/SKILL.md`](skill/decision-ledger/SKILL.md) (for example, reference it from `AGENTS.md`, `.cursor/rules` or `GEMINI.md`).

### MCP server

`decision-ledger mcp` speaks MCP over stdio (JSON-RPC 2.0, zero dependencies):

| Tool | Does |
| --- | --- |
| `search_decisions` | ranked search; returns number, title, effective status, owner, date and a snippet |
| `get_decision` | one record: front matter, effective status and the full Markdown |
| `log_decision` | writes `decisions/NNNN-title.md` (next free number), optionally superseding an older one; `dry_run` previews |
| `detect_decisions` | finds decisions in pasted text or a Slack export JSON, with relations to the ledger; never writes |
| `lint_decisions` | the 13 lint rules as JSON |

The `dir` argument must stay inside the server's working directory.

```bash
claude mcp add decision-ledger -- npx -y decision-ledger mcp
```

Claude Desktop (`claude_desktop_config.json`) or Cursor (`.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "decision-ledger": { "command": "npx", "args": ["-y", "decision-ledger", "mcp"] }
  }
}
```

From a clone, use `"command": "node", "args": ["/path/to/decision-ledger/bin/decision-ledger.js", "mcp"]`.

### Slack app (optional)

A normal Slack export works with no app. To pull one channel on demand instead, create the read-only app from [`slack/manifest.yml`](slack/manifest.yml) (scopes `channels:history`, `groups:history`, `users:read`; no events, no slash commands, nothing hosted), then:

```bash
SLACK_BOT_TOKEN=xoxb-... npx decision-ledger slack-pull --channel C0123ABCD --oldest 2026-11-01 --out ./slack-pull
npx decision-ledger capture ./slack-pull --redact --dry-run
```

See [`slack/README.md`](slack/README.md).

## GitHub Action

Gate pull requests that touch the ledger, and upload findings to code scanning:

```yaml
# .github/workflows/decisions.yml
name: Decision ledger
on:
  pull_request:
    paths: ['decisions/**']
permissions:
  contents: read
  security-events: write
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683 # v4.2.2
      - uses: yashkkapilesh/decision-ledger@v0.1.0
        with:
          dir: decisions
          max-warnings: '10'
          sarif: decision-ledger.sarif
      - uses: github/codeql-action/upload-sarif@ff0a06e83cb2de871e5a09832bc6a81e7276941f # v3.28.18
        if: always()
        with:
          sarif_file: decision-ledger.sarif
```

See [`action.yml`](action.yml). The action also fails if `decisions/README.md` is out of date (`index-check`).

## Privacy

- **Local-first**: detection, drafting, search, lint and reports run on your machine. No telemetry, no login, no network calls by default.
- **`--redact`**: replaces email addresses with `[email]`, phone numbers with `[phone]`, and people's names (full and first names, from the Slack users list, chat lines and `--names`) with their role, or `[a teammate]` when the role is unknown. It applies to everything printed or written, including drafts and reports. The example outputs were made with it.
- **Optional LLM (`capture --llm`, BYOK)**: off unless you pass `--llm` *and* configure a provider. For each draft, exactly three things are sent: its title, its decision sentence and the context messages already quoted in the draft (after `--redact`, if given). Nothing else from the export is sent. `--llm --dry-run` prints the exact text instead of sending it. The reply is added as a separate note labelled *LLM summary (unverified)*; it never changes detection, confidence or the decision text.
- **Optional Slack pull**: only `slack-pull` talks to Slack, only to `https://slack.com/api/`, with your bot token from `SLACK_BOT_TOKEN`.
- Keys are read from env vars only and are never written to disk or logs. Remote endpoints must be HTTPS (plain HTTP only to localhost for Ollama), with 30-second timeouts (20 seconds for Slack).

## Configuration

Optional `.decision-ledger.json` in the working directory (or `--config file`):

```json
{
  "dir": "decisions",
  "project": "Checkout",
  "staleDays": 30,
  "minConfidence": 0.5,
  "roles": { "U02ABCDEF": "PM", "Priya Raman": "PM" },
  "redactNames": ["Project Falcon"],
  "rules": { "consequences": "off", "PDR008": "error" }
}
```

| Variable | Purpose |
| --- | --- |
| `ANTHROPIC_API_KEY` | Anthropic (default provider for `--llm`) |
| `OPENAI_API_KEY`, `OPENAI_BASE_URL` | OpenAI or any OpenAI-compatible endpoint |
| `OLLAMA_HOST` | local Ollama (e.g. `localhost:11434`) |
| `DECISION_LEDGER_LLM` | force `anthropic`, `openai` or `ollama` |
| `DECISION_LEDGER_MODEL` | override the model name |
| `SLACK_BOT_TOKEN` | only for `slack-pull` |
| `DECISION_LEDGER_TODAY` | fixed reference date (YYYY-MM-DD) for reproducible reports |
| `NO_COLOR` | disable colours |

## Library use

```js
import { loadLedger, loadConversation, detect, lint, search } from 'decision-ledger';
const ledger = loadLedger('decisions');
const found = detect(loadConversation('slack-export'), { ledger });
console.log(found.candidates.map((c) => [c.confidence, c.title]));
```

## Roadmap

- Slack message shortcut ("Log as decision") for teams willing to host a tiny endpoint
- Microsoft Teams and Google Chat export formats, and Zoom / Meet transcript files
- Linear and Jira links resolved into titles (opt-in, token via env)
- A `decision-ledger diff` that explains what changed in the ledger between two git refs
- A timeline view of reversals across quarters
- PNG share card

## Contributing

Lint rules and decision signals are pluggable: one file per rule in `src/rules/`, and the phrase signals live in `src/detect.js`. See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, tests and how to add a rule, a signal or an input format. To record a terminal demo, run `vhs docs/demo.tape` ([vhs](https://github.com/charmbracelet/vhs)). Please read the [Code of Conduct](CODE_OF_CONDUCT.md). Security issues: see [SECURITY.md](SECURITY.md).

## Part of the PM tools family

Small, local-first, deterministic tools for product managers:

- [momtest-lint](https://github.com/yashkkapilesh/momtest-lint): grades the interviewer, not the interview, with a deterministic Interviewer Score
- [contradiction-miner](https://github.com/yashkkapilesh/contradiction-miner): research synthesis that surfaces disagreement instead of averaging it away
- [pulse](https://github.com/yashkkapilesh/pulse): what the internet said about your product in the last 30 days
- [churn-autopsy](https://github.com/yashkkapilesh/churn-autopsy): a cause-of-death certificate for every customer you lost
- [interview-copilot](https://github.com/yashkkapilesh/interview-copilot): a quiet side-panel co-pilot for live customer interviews
- [prdroast](https://github.com/yashkkapilesh/prdroast): a deterministic 12-dimension PRD critic with a shareable score card
- [reqlint](https://github.com/yashkkapilesh/reqlint): ESLint for requirements, with EARS/INCOSE rules and SARIF
- [spec-bridge](https://github.com/yashkkapilesh/spec-bridge): compile a PRD into Spec Kit and OpenSpec specs
- [receipts](https://github.com/yashkkapilesh/receipts): an evidence-graded PRD, every claim linked to its source
- [edge-oracle](https://github.com/yashkkapilesh/edge-oracle): turns a user story into a ranked edge-case matrix
- [spec-drift](https://github.com/yashkkapilesh/spec-drift): did we build what we specified?
- [trace-graph](https://github.com/yashkkapilesh/trace-graph): why does this feature exist? Traceability from quote to release
- [rice-calibrate](https://github.com/yashkkapilesh/rice-calibrate): a forecasting score for RICE estimates
- [hippo-detector](https://github.com/yashkkapilesh/hippo-detector): roadmap provenance: where each item really came from
- [premortem](https://github.com/yashkkapilesh/premortem): a red-team panel for product bets
- [roadmap-timemachine](https://github.com/yashkkapilesh/roadmap-timemachine): churn analytics for roadmaps
- [statusd](https://github.com/yashkkapilesh/statusd): cross-tool status diffs, written for three audiences
- [decision-ledger](https://github.com/yashkkapilesh/decision-ledger): **this repo**
- [meeting-receipt](https://github.com/yashkkapilesh/meeting-receipt): the cost and outcome of every meeting
- [alignment-radar](https://github.com/yashkkapilesh/alignment-radar): a misalignment heatmap across stakeholders
- [exec-lens](https://github.com/yashkkapilesh/exec-lens): docs rewritten for any audience
- [ab-sanity](https://github.com/yashkkapilesh/ab-sanity): would your A/B test survive a stats reviewer?
- [track-audit](https://github.com/yashkkapilesh/track-audit): tracking plan vs code
- [metric-tree](https://github.com/yashkkapilesh/metric-tree): north-star metric decomposition
- [launch-gate](https://github.com/yashkkapilesh/launch-gate): launch readiness in CI
- [post-launch-review](https://github.com/yashkkapilesh/post-launch-review): an open post-launch evaluation
- [screen2process](https://github.com/yashkkapilesh/screen2process): as-is processes from screen recordings
- [uat-runner](https://github.com/yashkkapilesh/uat-runner): from acceptance criteria to a recorded UAT run
- [rules-archaeologist](https://github.com/yashkkapilesh/rules-archaeologist): business rules recovered from legacy code
- [change-impact](https://github.com/yashkkapilesh/change-impact): BRD diff and impact analysis
- [pm-wrapped](https://github.com/yashkkapilesh/pm-wrapped): a year-in-review for PMs
- [pm-bench](https://github.com/yashkkapilesh/pm-bench): an open benchmark of LLMs on PM work
- [product-sense-daily](https://github.com/yashkkapilesh/product-sense-daily): a daily product-sense puzzle
- [pm-interview-gym](https://github.com/yashkkapilesh/pm-interview-gym): mock PM interviews
- [product-md](https://github.com/yashkkapilesh/product-md): product.md and a Product Context MCP server

If decision-ledger saved you one "didn't we already decide this?" meeting, a star helps other PMs find it. Thank you!

## License

[MIT](LICENSE) © 2026 yashkkapilesh

The HTML report and share card embed two fonts under the SIL Open Font License 1.1: [Schibsted Grotesk](src/assets/fonts/OFL-SchibstedGrotesk.txt) and [JetBrains Mono](src/assets/fonts/OFL-JetBrainsMono.txt). The subset files and their licences live in `src/assets/fonts/`.
