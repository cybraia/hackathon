/**
 * Saves (or updates) the PR Review & Notify agent on a running TrueForge
 * server, from agent/agent-spec.ts. Run this once after you've configured
 * the model and the github/gmail MCP connectors in the TrueForge UI, and
 * again any time you edit the spec or the skill.
 *
 * Usage: npm run create-agent
 */
import "dotenv/config";
import { TrueForge } from "@truefoundry/trueforge-sdk";
import { AGENT_NAME, buildAgentSpec } from "../agent/agent-spec.js";

async function main() {
  const client = new TrueForge({
    baseUrl: process.env.TRUEFORGE_BASE_URL ?? "http://localhost:8790",
  });

  const manifest = buildAgentSpec();

  try {
    const { data: agent } = await client.agents.create({
      name: AGENT_NAME,
      manifest,
    });
    console.log(`Created agent "${agent.name}" (id: ${agent.id})`);
    return;
  } catch (err) {
    console.log(`Create failed (likely already exists): ${(err as Error).message}`);
    console.log("Looking for an existing agent with the same name to update...");
  }

  const { data: agents } = await client.agents.list();
  const existing = agents.find((agent) => agent.name === AGENT_NAME);
  if (existing) {
    const { data: updated } = await client.agents.update(existing.id, { manifest });
    console.log(`Updated agent "${updated.name}" (id: ${updated.id})`);
    return;
  }

  throw new Error(
    `No existing agent named "${AGENT_NAME}" was found either - check TRUEFORGE_BASE_URL and that the server is running.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
