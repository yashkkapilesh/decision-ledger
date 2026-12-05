# Contributing to decision-ledger

Thanks for helping decisions stay findable. Bug reports, new lint rules, better phrase signals and new input
formats are all welcome.

## Dev setup

```bash
git clone https://github.com/yashkkapilesh/decision-ledger && cd decision-ledger
node --version            # >= 20
npm test                  # node --test, nothing to install
npm run lint              # syntax and safety checks (scripts/lint.js)
node bin/decision-ledger.js demo
```

There are no runtime or dev dependencies. Please keep it that way.

## Project layout

| Path | What |
| --- | --- |
| `src/ingest.js` | Slack export and notes parsing into messages |
| `src/detect.js` | phrase signals (`POSITIVE`, `NEGATIVE`), scoring, options, relations to the ledger |
| `src/capture.js` | turning candidates into PDR drafts |
| `src/pdr.js`, `src/frontmatter.js` | the PDR format |
| `src/ledger.js` | loading, index, supersede, summary |
| `src/rules/*.js` | **one lint rule per file** |
| `src/search.js` | BM25 search |
| `src/redact.js` | `--redact` |
| `src/render/` | terminal, Markdown, JSON, HTML, SVG card, SARIF, badge |
| `src/mcp.js` | MCP server |
| `examples/` | example ledger, Slack export, notes and **committed generated output** |

## Adding a lint rule

1. Create `src/rules/my-rule.js`:

   ```js
   /** @type {import('./types.js').Rule} */
   export default {
     id: 'PDR014',                     // next free id, stable
     name: 'my-rule',                  // kebab-case, used in config
     title: 'Human title',
     severity: 'warning',              // or 'error'
     description: 'One sentence for docs and SARIF.',
     check(pdr, ctx) {                 // ctx: { ledger, today, config }
       if (!pdr.data || pdr.decision.length > 20) return [];
       return [{ message: 'What is wrong.', fix: 'How to fix it.', line: pdr.sections.decision?.line }];
     },
   };
   ```
2. Register it in `src/rules/index.js`.
3. Add positive **and** negative tests in `test/lint.test.js`.
4. Add a row to the rules table in `README.md`.
5. Run `npm run examples` and commit the outputs (a test checks they are current).

Rules must be deterministic: no network, no randomness, and dates only from `ctx.today`.

## Adding a decision signal

Signals are entries in `POSITIVE` or `NEGATIVE` in `src/detect.js`: `{ id, re, weight, label }`. Add sentences
that should and should not match to `test/detect.test.js`, and check the bundled examples still give the same
candidates (`npm run examples`, then `git diff examples/`).

## Adding an input format

Add a parser in `src/ingest.js` that returns the `Message` shape (date, time, author, role, text, thread,
reactions), wire it into `loadConversation`, and add a fixture under `test/fixtures/`.

## Pull requests

- Keep PRs focused and include tests. `npm run check` must pass.
- Do not hand-edit `examples/output/`; regenerate it with `npm run examples`.
- Record a terminal demo with `vhs docs/demo.tape` if you change the CLI output.
- Use conventional commit messages (`feat:`, `fix:`, `docs:`).
