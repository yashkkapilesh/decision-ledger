# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 0.1.x | Yes |
| < 0.1 | No |

## Reporting a vulnerability

Please **do not open a public issue**. Use GitHub private vulnerability reporting:
**Security > Report a vulnerability** on this repository.

- Acknowledgement within **3 business days**.
- Initial assessment and severity within **7 days**.
- Fix or mitigation for high or critical issues targeted within **30 days**, with credit if you want it.

## Scope

In scope: the CLI, library, MCP server, GitHub Action, Slack adapter and the HTML, SVG and Markdown they
generate. For example: XSS in reports or cards, front matter injection from chat text into drafts, path
traversal through file names or MCP `dir` arguments, redaction that leaks a name, denial of service on
crafted input, leaking API keys or the Slack token.

Out of scope: vulnerabilities in Slack or LLM providers, and attacks that need someone who can already run
commands on your machine.

## Threat model (local-first)

- **Untrusted input**: Slack exports, notes, PDR files and MCP arguments are untrusted. No `eval`, no shell,
  no dynamic `import`. Inputs are capped at 5 MB per file and 2000 files.
- **Front matter**: parsed by a small safe parser (no YAML tags, no code). Values from chat text are quoted
  when written.
- **Generated output**: every user-derived string is escaped in HTML and SVG. Reports carry a strict CSP
  (`default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:`) and load nothing external.
- **File system**: file names come from slugs. MCP tools only touch paths inside the server's working directory.
- **Network**: none by default. `--llm` and `slack-pull` are opt-in, HTTPS only (plain HTTP only to localhost
  for Ollama), with timeouts. Keys come from env vars and are never written to disk or logs.
- **Supply chain**: zero runtime dependencies. CI actions are pinned to full commit SHAs.
