# OpenCode Agent Creator Plugin

Create reusable OpenCode agents directly from the LLM workflow. The plugin exposes
an `agent-create` tool so the model can persist scoped agent definitions without
leaving the chat interface.

## Table of Contents

- [Features](#features)
- [Installation](#installation)
- [Usage](#usage)
- [Parameters](#parameters)
- [Examples](#examples)
- [How It Works](#how-it-works)
- [Limitations](#limitations)
- [Development Notes](#development-notes)

## Features

- **LLM-driven creation** – Agents are generated with structured prompts and
  stored as Markdown files with frontmatter.
- **Scoped output** – Supports global (`~/.config/opencode/agent/`) and
  project-specific (`<project>/.opencode/agent/`) targets.
- **Tool curation** – Toggle any of the built-in OpenCode tools for the agent’s
  capabilities.
- **Mode selection** – Choose between `all`, `primary`, and `subagent` roles.

## Installation

1. Copy or symlink the plugin directory into your OpenCode plugin folder.
2. Ensure the plugin entry appears in `config.plugin` (for example,
   `"file://<path>/Opencode-Agent-Creator-Plugin/index.ts"`).
3. Restart OpenCode so the new tool is registered.

## Usage

Invoke the tool from the assistant by calling:

```text
agent-create(description="A code reviewer focused on security vulnerabilities")
```

Optional arguments can scope the agent, tweak tooling, or adjust its mode:

```text
agent-create(
  description="Security vulnerability scanner for web applications",
  scope="project",
  tools=["read", "grep", "bash", "webfetch"],
  mode="primary"
)
```

## Parameters

| Name         | Type     | Default   | Description                                      |
|--------------|----------|-----------|--------------------------------------------------|
| `description`| string   | —         | Required summary of the agent’s responsibility.  |
| `scope`      | enum     | `global`  | `global` saves to the user config, `project` saves alongside the repo. |
| `tools`      | string[] | all tools | Subset of OpenCode tools to enable.              |
| `mode`       | enum     | `all`     | `all`, `primary`, or `subagent`.                 |

Available tool identifiers: `bash`, `read`, `write`, `edit`, `list`, `glob`,
`grep`, `webfetch`, `task`, `todowrite`, `todoread`.

## Examples

```text
# Focused code reviewer
agent-create(description="Senior reviewer focused on security and best practices", tools=["read", "grep"], mode="primary")

# Documentation specialist
agent-create(description="Technical writer for REST API docs", scope="project", tools=["read", "write", "webfetch"])

# Research assistant
agent-create(description="Deep research analyst for web sources", tools=["webfetch", "read", "write"], mode="subagent")
```

## How It Works

1. The tool asks the active model (matching the current session selection) to
   generate a JSON agent spec.
2. The response is validated with `zod` and persisted as Markdown with frontmatter.
3. Files are saved under the correct scope using platform-agnostic paths.
4. A summary message is returned to the user with the identifier and file path.

See [AGENT_DISCOVERY.md](./AGENT_DISCOVERY.md) for details on how OpenCode
discovers and caches agents.

## Limitations

- OpenCode caches agent definitions. After the plugin writes a new file you may
  need to restart or trigger `Instance.dispose()` (for example, by running a CLI
  command) before the agent appears in the UI.
- The tool creates a temporary session to keep generation isolated; older server
  versions that forbid session creation may need a security exception.

## Development Notes

- Paths are resolved with `os.homedir()` and `path.resolve` so the plugin works
  across platforms.
- Temporary sessions are cleaned up after each generation.
- Additional architecture notes live in [AGENT_DISCOVERY.md](./AGENT_DISCOVERY.md).

> **Tip:** Provide complete instructions in the arguments you pass to
> `agent-create`. If you omit details like `scope="project"` or
> `mode="subagent"`, the model will choose defaults (`global` scope and `all`
> mode). Likewise, specify the tool list when you need strict control; otherwise
> every built-in tool is enabled. Clear requests lead to predictable agent
> definitions.
