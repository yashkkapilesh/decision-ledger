# Slack app (optional)

decision-ledger works on a normal Slack export (Workspace settings > Import/Export data) with no app at all. Use this app only if you want to pull one channel on demand instead of waiting for an export.

## Set up

1. Go to api.slack.com/apps, choose **Create New App > From an app manifest**, pick your workspace and paste [`manifest.yml`](manifest.yml).
2. Install the app to the workspace and copy the **Bot User OAuth Token** (it starts with `xoxb-`).
3. In each channel you want to read, run `/invite @decision-ledger`. The bot sees only channels it has been invited to.
4. On your machine:

```bash
export SLACK_BOT_TOKEN=xoxb-...            # read from the environment only, never written to disk
decision-ledger slack-pull --channel C0123ABCD --oldest 2026-11-01 --out ./slack-pull
decision-ledger detect ./slack-pull --redact
decision-ledger capture ./slack-pull --dir decisions --redact --dry-run
```

`slack-pull` writes `users.json` and `<channel>/messages.json` in the same shape as a Slack export, so every other command treats it like one.

## Scopes and why

| Scope | Used for |
| --- | --- |
| `channels:history` | `conversations.history` and `conversations.replies` in public channels the bot is in |
| `groups:history` | the same in private channels the bot has been invited to |
| `users:read` | `users.info`, to turn a user id into a job title, so drafts name a role (PM, EM, Design) instead of a person |

The app cannot post, react, read DMs or see channels it has not been invited to. It has no event subscriptions or slash commands, because there is no hosted server: decision-ledger is a local CLI.

## Network and limits

- Calls go only to `https://slack.com/api/`, with a 20-second timeout per request.
- At most 20 pages of 200 messages per run, plus thread replies.
- The token is sent only in the `Authorization` header to Slack. It is never logged or written to disk.
- Pulled messages stay in the folder you name with `--out`. Delete it when you are done, or keep it out of git.
