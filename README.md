# PR Review & Notify Agent

A [TrueForge](https://github.com/truefoundry/trueforge) agent for [The Agent
Harness Hackathon](https://www.wemakedevs.org/hackathons/trueforge). Point it
at a GitHub pull request; it reads the diff, runs the test suite inside
TrueForge's sandbox, drafts a review comment and an email digest, then
**pauses for your approval** before posting the comment to GitHub or sending
the email.

## What the harness is doing here

- **Real tools, via MCP** - a GitHub connector to read the PR and post the
  review comment, a Gmail connector to send the digest.
- **A real sandbox** - the PR's code is cloned and its test suite actually
  executed inside TrueForge's sandbox, not just described.
- **A real approval gate** - posting the PR comment and sending the email are
  both `@write` actions, so the harness pauses the turn and waits for a human
  `allow`/`deny` before either happens. `scripts/run.ts` surfaces that pause
  as a live terminal prompt.

The procedure the agent follows lives in
[`skills/pr-review-notify/SKILL.md`](skills/pr-review-notify/SKILL.md).

## Prerequisites

1. TrueForge running locally: `npx @truefoundry/trueforge` (defaults to
   `http://localhost:8790`).
2. In the TrueForge chat UI, under **Settings**:
   - **Models** - configure your Anthropic key.
   - **Connectors** - add a GitHub MCP connector and a Gmail MCP connector.
     Note the exact names you give them.
   - **Skills** - register this repository (once pushed) with the path
     `skills/pr-review-notify`.
3. Node.js 20+.

## Setup

```bash
npm install
cp .env.example .env
# edit .env: connector names, model FQN, and where the digest email should go
```

## Save the agent on your TrueForge server

```bash
npm run create-agent
```

Re-run this any time you edit `agent/agent-spec.ts` or the skill.

## Run it

```bash
npm run run -- <owner/repo> <pr-number> [notify-email]
```

Example:

```bash
npm run run -- truefoundry/trueforge 42 you@example.com
```

The script prints tool calls, sandbox activity, and subagent threads as they
happen, and drops into an interactive `Allow this? [y/N]` prompt at each
approval gate - that moment is the one to have on screen for the demo video.

## Project layout

```
agent/agent-spec.ts          the agent's model, connectors, skill, and config
skills/pr-review-notify/     the SKILL.md procedure the agent follows
scripts/create-agent.ts      saves/updates the agent on your TrueForge server
scripts/run.ts                CLI driver: opens a session, streams the turn,
                              handles approval and MCP-auth pauses live
```

## Scope and safety

- Only reads and comments on PRs, and only sends email to the address you
  pass in - it never merges, closes, pushes, or emails anyone else.
- Keys, tokens, and `.env` are not committed (see `.gitignore`).

## Qodo Code Review Evidence

<!--
Fill in once you have a merged PR reviewed by Qodo:
- Link to at least one representative merged PR with meaningful hackathon code.
- 1-2 sentences on what Qodo surfaced and what you changed or dismissed, and why.
-->

- Reviewed PR: _link here_
- What Qodo found and what we did about it: _fill in_
