/**
 * The TrueForge agent spec for the PR Review & Notify agent.
 * Kept as a function (not static JSON) so it can read connector/model names
 * from the environment without a build step.
 */
export function buildAgentSpec() {
  const githubConnector = process.env.GITHUB_CONNECTOR_NAME ?? "github";
  const gmailConnector = process.env.GMAIL_CONNECTOR_NAME ?? "gmail";
  const model = process.env.AGENT_MODEL ?? "anthropic/claude-sonnet-4-6";

  return {
    model: { name: model },
    instructions: [
      "You are the PR Review & Notify agent.",
      "Given a GitHub pull request, you review it end to end: read the diff,",
      "run its test suite in the sandbox, and summarize the result.",
      "You never merge, close, or push to a repository, and you never email",
      "anyone other than the address you were explicitly given for this task.",
      "Follow the pr-review-notify skill's procedure exactly.",
    ].join(" "),
    mcpServers: [
      {
        name: githubConnector,
        enableTools: ["@all"],
        requireApprovalForTools: ["@write", "@destructive"],
      },
      {
        name: gmailConnector,
        enableTools: ["@all"],
        // "gmail_send_email" is pinned explicitly, not just via @write/@destructive:
        // this send is the one irreversible action the whole demo hinges on, so it
        // must pause for approval even if the connector's own tool annotations
        // don't mark it write/destructive as expected.
        requireApprovalForTools: ["@write", "@destructive", "gmail_send_email"],
      },
    ],
    skills: [{ name: "pr-review-notify" }],
    config: {
      sandbox: { enabled: true },
      iterationLimit: 80,
    },
  };
}

export const AGENT_NAME = "pr-review-notify";
