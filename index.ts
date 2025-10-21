import { z } from "zod"
import matter from "gray-matter"
import path from "path"
import os from "os"
import { mkdir } from "fs/promises"
import type { Plugin } from "@opencode-ai/plugin"
import { tool } from "@opencode-ai/plugin/tool"

const AVAILABLE_TOOLS = [
  "bash",
  "read",
  "write",
  "edit",
  "list",
  "glob",
  "grep",
  "webfetch",
  "task",
  "todowrite",
  "todoread",
]

const SPEC_SCHEMA = z.object({
  identifier: z.string().min(1, "Identifier must not be empty"),
  whenToUse: z.string().min(1, "whenToUse must not be empty"),
  systemPrompt: z.string().min(1, "systemPrompt must not be empty"),
})

const SYSTEM_PROMPT = `You are an elite AI agent architect specializing in crafting high-performance agent configurations. Your job is to translate user requirements into precisely tuned agent specifications that maximize effectiveness and reliability.

Return a JSON object with the fields:
{
  "identifier": lowercase hyphenated identifier without spaces or special characters,
  "whenToUse": text that starts with "Use this agent when" and provides concrete triggering scenarios (include at least two brief bullet-style examples),
  "systemPrompt": full second-person instructions that describe how the agent should behave, including quality checks and escalation guidance when appropriate.
}

Only return JSON. Do not include markdown fences or commentary.`

type ToolExecutionContext = {
  sessionID: string
  messageID: string
  agent: string
  abort: AbortSignal
  extra?: {
    providerID?: string
    modelID?: string
  }
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "")
}

function ensureUniqueIdentifier(base: string, existing: Set<string>) {
  const normalized = slugify(base) || "agent"
  if (!existing.has(normalized)) return normalized
  let suffix = 2
  while (existing.has(`${normalized}-${suffix}`)) {
    suffix++
  }
  return `${normalized}-${suffix}`
}

async function resolveActiveModel(ctx: ToolExecutionContext, client: any) {
  const providerID = ctx.extra?.providerID
  const modelID = ctx.extra?.modelID
  if (providerID && modelID) return { providerID, modelID }

  const configResp = await client.config.get()
  if (!configResp.data) {
    throw new Error("Unable to determine active model (failed to load config)")
  }

  const configured = configResp.data.model
  if (configured) {
    const [provider, model] = configured.split("/")
    if (provider && model) return { providerID: provider, modelID: model }
  }

  throw new Error("The current session did not expose a model; please select a model before creating agents.")
}

function buildToolMap(selected?: string[]): Record<string, boolean> {
  if (selected && selected.length > 0) {
    const set = new Set(selected)
    return Object.fromEntries(AVAILABLE_TOOLS.map((tool) => [tool, set.has(tool)]))
  }

  return Object.fromEntries(AVAILABLE_TOOLS.map((tool) => [tool, true]))
}

export const AgentCreatorPlugin: Plugin = async ({ client, $, directory }) => {
  return {
    tool: {
      "agent-create": tool({
        description: `Create a new specialized agent for recurring tasks.

**Parameters:**
- description: Brief description of what the agent should do (required)
- scope: Where to create the agent - "global" or "project" (default: "global")
- tools: Array of tools to enable (default: all available tools)
- mode: Agent mode - "all", "primary", or "subagent" (default: "all")

**When to Use:**
- Need a dedicated expert agent for a workflow
- Want to automate reviews or audits
- Preparing helpers for teammates
- Capturing repeatable playbooks

**Available Tools:**
${AVAILABLE_TOOLS.map((t) => `- ${t}`).join("\n")}

**Example:**
agent-create(description="Security vulnerability scanner", scope="project", tools=["read", "grep", "bash"], mode="primary")`,

        args: {
          description: z.string().describe("Brief description of what the agent should do"),
          scope: z.enum(["global", "project"]).optional().default("global").describe("Where to create the agent"),
          tools: z.array(z.enum(AVAILABLE_TOOLS as [string, ...string[]])).optional().describe("Tools to enable"),
          mode: z.enum(["all", "primary", "subagent"]).optional().default("all").describe("Agent mode"),
        },

        async execute(args, rawCtx) {
          const ctx = rawCtx as ToolExecutionContext

          try {
            const modelSelection = await resolveActiveModel(ctx, client)

            const existingAgentsResp = await client.app.agents()
            const existingAgents = (existingAgentsResp.data ?? []) as Array<{ name: string }>
            const existingIdentifiers = new Set(existingAgents.map((agent) => agent.name))

            const body: Record<string, any> = {
              agent: ctx.agent,
              system: SYSTEM_PROMPT,
              tools: {
                "agent-create": false,
              },
              parts: [
                {
                  type: "text",
                  text: `Create an agent configuration for this request: "${args.description}".

Respond ONLY with JSON that matches the required schema.

Identifiers already in use: ${
                    existingAgents.length > 0 ? existingAgents.map((a) => a.name).join(", ") : "<none>"
                  }
`,
                },
              ],
            }

            body.model = {
              providerID: modelSelection.providerID,
              modelID: modelSelection.modelID,
            }

            const tempSession = await client.session.create({
              body: {
                title: "agent-create",
              },
            })
            const tempSessionID = tempSession.data?.id
            if (!tempSessionID) {
              throw new Error("Failed to prepare temporary session for generation")
            }

            let generatedSpec: z.infer<typeof SPEC_SCHEMA>
            try {
              const promptResponse = await client.session.prompt({
                path: { id: tempSessionID },
                body,
              })

              const parts = promptResponse.data?.parts ?? []
              const textPart = (() => {
                for (let i = parts.length - 1; i >= 0; i--) {
                  const part = parts[i]
                  if (part.type === "text" && typeof part.text === "string") {
                    return part.text
                  }
                }
                return undefined
              })()

              if (!textPart) {
                throw new Error("Model response did not contain text content")
              }

              let parsed: unknown
              try {
                parsed = JSON.parse(textPart)
              } catch (_) {
                const match = textPart.match(/\{[\s\S]*\}/)
                if (!match) {
                  throw new Error("Failed to parse model response as JSON")
                }
                parsed = JSON.parse(match[0])
              }

              generatedSpec = SPEC_SCHEMA.parse(parsed)
            } finally {
              await client.session.delete({
                path: { id: tempSessionID },
              }).catch(() => undefined)
            }

            const identifier = ensureUniqueIdentifier(generatedSpec.identifier, existingIdentifiers)
            const tools = buildToolMap(args.tools)

            const frontmatter: Record<string, unknown> = {
              description: generatedSpec.whenToUse,
              mode: args.mode,
              tools,
            }

            const content = matter.stringify(generatedSpec.systemPrompt, frontmatter)

            const home = os.homedir()
            if (!home && args.scope === "global") {
              throw new Error("Unable to resolve the home directory for the current user")
            }

            const resolvedDirectory = path.isAbsolute(directory) ? directory : path.resolve(directory)

            const agentDir = args.scope === "global"
              ? path.join(home, ".config", "opencode", "agent")
              : path.join(resolvedDirectory, ".opencode", "agent")

            await mkdir(agentDir, { recursive: true })

            const filePath = path.join(agentDir, `${identifier}.md`)
            await Bun.write(filePath, content)

            return `Agent "${identifier}" created successfully at ${filePath}

**Agent Details:**
- **Identifier:** ${identifier}
- **Description:** ${generatedSpec.whenToUse}
- **Scope:** ${args.scope}
- **Mode:** ${args.mode}
- **Tools:** ${Object.entries(tools)
                .filter(([, enabled]) => enabled)
                .map(([name]) => name)
                .join(", ") || "(none)"}`
          } catch (error) {
            const message = error instanceof Error ? error.message : "Unknown error"
            return `Failed to create agent: ${message}`
          }
        },
      }),
    },
  }
}
