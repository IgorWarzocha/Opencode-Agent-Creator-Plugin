# OpenCode Agent Creator Plugin

> Gives your AI assistant the power to create specialized agents on demand

This plugin adds an `agent-create` tool that lets the LLM create reusable, specialized agents without leaving your conversation. When you ask for something like "create a security reviewer," the AI can now build that agent for you automatically.

---

## 🚀 How It Works

You simply ask the AI what you need, and it uses this tool to create the right agent:

**You say**: "I need someone to review my code for security issues"

**AI does**: `agent-create(description="Security expert who reviews code for vulnerabilities")`

**Result**: You now have a dedicated security reviewer agent ready to use.

---

## 📦 Installation

1. **Copy the plugin** to your OpenCode plugins folder
2. **Add to config**: `"file://<path>/Opencode-Agent-Creator-Plugin/index.ts"`
3. **Restart OpenCode**

---

## 💡 What the AI Can Create For You

### 🔍 Security Reviewer
When you ask for security help, the AI can create:
```text
agent-create(
  description="Senior security reviewer focused on vulnerabilities",
  tools=["read", "grep"],
  mode="primary"
)
```

### 📚 Documentation Writer
Need API docs? The AI builds:
```text
agent-create(
  description="Technical writer for API documentation", 
  scope="project",
  tools=["read", "write", "webfetch"]
)
```

### 🔬 Research Assistant
For deep research tasks:
```text
agent-create(
  description="Deep research analyst for web sources",
  tools=["webfetch", "read", "write"], 
  mode="subagent"
)
```

---

## ⚙️ Be Specific for Best Results

The AI needs clear guidance to create the right agent. **Be explicit about:**

| What to specify | Why it matters | What happens if you don't |
|-----------------|----------------|---------------------------|
| **`scope="project"`** | Creates agent for current repo only | Defaults to `global` (available everywhere) |
| **`scope="global"`** | Creates agent for all projects | Defaults to `global` |
| **`mode="primary"`** | Main task handler agent | Defaults to `all` (can do everything) |
| **`mode="subagent"`** | Helper agent for specific tasks | Defaults to `all` |
| **`tools=[...]`** | Limits agent to specific tools | Gets ALL tools (might be overkill) |

**Example**: Instead of "create a reviewer," say "create a **project-scoped** security reviewer that **only reads and greps** code."

---

## 🎯 Pro Tips for Users

- **Specify scope** if you want the agent tied to your current project
- **Limit tools** for focused agents (security reviewers don't need `bash` access)
- **Choose the right mode**: `primary` for main tasks, `subagent` for helpers
- **Be descriptive** in what you want - the AI uses this to build the agent's personality

---

## 📝 Important: Agent Discovery

**You must restart OpenCode after creating agents** to see them in the UI. Here's why:

1. **Agents are files** - The plugin saves agents as Markdown files
2. **OpenCode scans once** - OpenCode only looks for agents when it starts up
3. **Cache matters** - New agents won't appear until the next scan

Think of it like installing a new app - you need to restart for it to show up.

---

## 🔧 Available Tools

The AI can choose from these tools when creating agents: `bash`, `read`, `write`, `edit`, `list`, `glob`, `grep`, `webfetch`, `task`, `todowrite`, `todoread`

---

## 📚 Learn More

See [AGENT_DISCOVERY.md](./AGENT_DISCOVERY.md) to understand how OpenCode discovers and manages agents after they're created.
