# Changelog

## Unreleased

- Improve report navigation, keyboard focus, mobile controls, and print behavior while retaining the tool-specific visual system.

All notable changes to this project are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-05

### Added

- `detect`: deterministic decision detection in Slack exports (folder, channel or JSON file) and plain notes,
  with phrase signals, negative signals (questions, hedges, hypotheticals), agreeing replies and reactions,
  owner roles, options, links, and a "ruled out" list with reasons.
- Relations to the existing ledger: resolves, reaffirms, supersedes, recorded.
- `capture`: PDR drafts in `decisions/NNNN-title.md` with front matter and Context, Options, Decision,
  Consequences and Links; settled proposals are marked superseded on both files.
- `new`, `index` (with `--check`), BM25 `search`, `show`, `supersede`.
- `lint` with 13 pluggable rules (PDR001 to PDR013), terminal, JSON, Markdown and SARIF 2.1.0 output, `--max-warnings`.
- `report`: terminal, Markdown, JSON and a self-contained HTML ledger report (strict CSP, light and dark, 400px),
  a 1200x630 SVG share card and a shields.io badge.
- `--redact` for emails, phone numbers and names (people become their role).
- MCP server (stdio) with `search_decisions`, `get_decision`, `log_decision`, `detect_decisions`, `lint_decisions`.
- Optional read-only Slack app manifest and `slack-pull` (SLACK_BOT_TOKEN, HTTPS, timeouts).
- Optional BYOK `capture --llm` context summaries (Anthropic, OpenAI-compatible, Ollama), clearly labelled.
- Agent Skill, composite GitHub Action, keyless `demo` command, bundled example ledger and Slack export.

[0.1.0]: https://github.com/yashkkapilesh/decision-ledger/releases/tag/v0.1.0
