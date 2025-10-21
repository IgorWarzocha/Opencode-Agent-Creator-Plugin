# Agent Registration Notes

This plugin writes agent definitions into either the project scope or the global
OpenCode configuration directories. Here is what the core application does with
those files:

- **Discovery locations** – OpenCode merges every `agent/**/*.md` file it finds
  under `~/.config/opencode/` and each project’s `.opencode/` directory when it
  builds `config.agent` (`packages/opencode/src/config/config.ts`).
- **In-memory cache** – The merged config is cached through `Instance.state`.
  The desktop/server processes reuse this cache, so new files are invisible
  until that state is disposed.
- **Cache invalidation** – Calls to `Config.update()` and CLI executions finish
  with `Instance.dispose()`, which forces the next request to reload agents.
  The long-lived UI/server does **not** dispose automatically after the plugin
  runs, so a restart (or another action that triggers `Instance.dispose()`) is
  currently required for live refresh.
- **File watcher** – There is an experimental file watcher (`FileWatcher.init`) but
  nothing reacts to its events yet, so it does not reload agents today.

### Implications for the Plugin

1. The plugin can safely write agent markdown files, but users must refresh the
   process (or run a command that calls `Instance.dispose()`) before the new
   agent appears in selection menus.
2. A future improvement could call a lightweight API that triggers
   `Instance.dispose()` after a write, or hook into the watcher to do this
   automatically.
3. Project-scoped agents are saved to `<project>/.opencode/agent/`, while global
   agents live in `~/.config/opencode/agent/`.

These notes are intended to guide future enhancements so the plugin can surface
agents in real time without requiring manual restarts.
