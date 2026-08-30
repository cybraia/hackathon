/**
 * CLI driver for the PR Review & Notify agent.
 *
 * Opens a session against the saved "pr-review-notify" agent, asks it to
 * review a PR, and drives the human-in-the-loop pauses live in the
 * terminal: tool approvals (post the PR comment / send the email) and any
 * MCP OAuth step. This is the script to run on camera for the demo video -
 * every pause the harness inserts becomes a visible terminal prompt.
 *
 * Usage:
 *   npm run run -- <owner/repo> <pr-number> [notify-email]
 *
 * Example:
 *   npm run run -- truefoundry/trueforge 42 you@example.com
 */
import "dotenv/config";
import * as readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import {
  TrueForge,
  TrueForgeApi,
  isEventDelta,
  mergeEventDelta,
} from "@truefoundry/trueforge-sdk";
import { AGENT_NAME } from "../agent/agent-spec.js";

const rl = readline.createInterface({ input: stdin, output: stdout });

function parseArgs() {
  const [repo, prNumber, emailArg] = process.argv.slice(2);
  if (!repo || !prNumber) {
    console.error("Usage: npm run run -- <owner/repo> <pr-number> [notify-email]");
    process.exit(1);
  }
  const notifyEmail = emailArg ?? process.env.NOTIFY_EMAIL;
  if (!notifyEmail) {
    console.error("No notify email given and NOTIFY_EMAIL is not set in .env");
    process.exit(1);
  }
  return { repo, prNumber, notifyEmail };
}

/** Streams one turn, printing progress, and returns the events index + terminal state. */
async function runTurn(
  client: TrueForge,
  sessionId: string,
  input: TrueForgeApi.TurnInputItem[],
) {
  const events = new Map<string, TrueForgeApi.TurnStreamingEvent>();
  let terminal: TrueForgeApi.TurnDoneEvent | undefined;

  const stream = await client.sessions.createTurnStream(sessionId, { input });
  for await (const { data: event } of stream.withMetadata()) {
    if (isEventDelta(event)) {
      const base = events.get(event.id);
      if (base) mergeEventDelta(base, event);
      if (event.threadId === "main" && event.content) {
        stdout.write(event.content);
      }
      continue;
    }

    events.set(event.id, event);

    switch (event.type) {
      case "thread.created":
        console.log(`\n[subagent started] ${event.title}`);
        break;
      case "thread.done":
        console.log(`\n[subagent done] ${event.title}`);
        break;
      case "sandbox.created":
        console.log(`\n[sandbox ready] ${event.sandboxId}`);
        break;
      case "tool.response": {
        const preview = event.content.length > 200 ? event.content.slice(0, 200) + "..." : event.content;
        console.log(`\n[tool result] ${preview}`);
        break;
      }
      case "model.message":
        if (event.toolCalls?.length) {
          for (const call of event.toolCalls) {
            console.log(`\n[tool call] ${call.function.name}(${call.function.arguments})`);
          }
        }
        break;
      case "turn.done":
        terminal = event;
        break;
      default:
        break;
    }
  }

  return { events, terminal: terminal! };
}

/** Prompts the user in the terminal for each pending approval, and returns the resume input. */
async function resolveApprovals(
  events: Map<string, TrueForgeApi.TurnStreamingEvent>,
  pending: TrueForgeApi.ToolApprovalRequiredEvent[],
): Promise<TrueForgeApi.TurnInputItem[]> {
  const responses: TrueForgeApi.TurnInputItem[] = [];

  for (const req of pending) {
    for (const ref of req.toolCalls) {
      const msg = events.get(ref.sourceEventId);
      const call = msg?.type === "model.message" ? msg.toolCalls?.find((tc) => tc.id === ref.id) : undefined;

      console.log("\n--- APPROVAL REQUIRED ---");
      console.log(`Tool: ${call?.toolInfo.name ?? "(unknown)"}`);
      console.log(`Args: ${call?.function.arguments ?? "(unknown)"}`);
      const answer = await rl.question("Allow this? [y/N]: ");

      responses.push({
        type: "user.tool_approval",
        threadId: req.threadId,
        toolCallId: ref.id,
        approval:
          answer.trim().toLowerCase() === "y"
            ? { status: "allow" }
            : { status: "deny", reason: "denied by operator during demo" },
      });
    }
  }

  return responses;
}

async function resolveMcpAuth(pending: TrueForgeApi.McpAuthRequiredEvent) {
  console.log("\n--- MCP AUTHORIZATION REQUIRED ---");
  for (const server of pending.mcpServers) {
    console.log(`Authorize "${server.name}": ${server.authUrl}`);
  }
  await rl.question("Open the link(s) above, finish sign-in, then press Enter to continue...");
}

async function main() {
  const { repo, prNumber, notifyEmail } = parseArgs();

  const client = new TrueForge({
    baseUrl: process.env.TRUEFORGE_BASE_URL ?? "http://localhost:8790",
    timeoutInSeconds: 900,
  });

  const { data: session } = await client.sessions.create({ agent: { name: AGENT_NAME } });
  console.log(`Session: ${session.id}`);

  const task = [
    `Review PR #${prNumber} in ${repo}.`,
    "Run its test suite in the sandbox, assess risk in the diff, then draft a PR review comment",
    `and a short email digest to ${notifyEmail}.`,
    "Follow the pr-review-notify skill exactly, including pausing for approval before posting",
    "the comment or sending the email.",
  ].join(" ");

  let { events, terminal } = await runTurn(client, session.id, [{ type: "user.message", content: task }]);

  while (terminal.state.status === "done" && terminal.state.requiredActions?.length) {
    const approvals = terminal.state.requiredActions.filter(
      (a): a is TrueForgeApi.ToolApprovalRequiredEvent => a.type === "tool.approval_required",
    );
    const mcpAuths = terminal.state.requiredActions.filter(
      (a): a is TrueForgeApi.McpAuthRequiredEvent => a.type === "mcp.auth_required",
    );

    let resumeInput: TrueForgeApi.TurnInputItem[] = [];

    if (approvals.length) {
      resumeInput = await resolveApprovals(events, approvals);
    } else if (mcpAuths.length) {
      for (const pending of mcpAuths) await resolveMcpAuth(pending);
      resumeInput = [];
    } else {
      break;
    }

    ({ events, terminal } = await runTurn(client, session.id, resumeInput));
  }

  console.log("\n\n=== FINAL STATE ===");
  console.log(JSON.stringify(terminal.state, null, 2));
  rl.close();
}

main().catch((err) => {
  console.error(err);
  rl.close();
  process.exit(1);
});
