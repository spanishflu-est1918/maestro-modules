# Maestro Modules

Official modules for [Maestro](https://github.com/spanishflu-est1918/maestro).

## Modules

| Module | Description |
|--------|-------------|
| `agents` | AI agent management with chat interface |
| `browser` | Embedded browser tabs |
| `copilot` | AI assistant integration |
| `inbox` | Task inbox and triage |
| `linear` | Linear issue tracker integration |
| `notes` | Markdown notes editor |
| `notifications` | Desktop and push notifications |
| `orchestrator` | Multi-agent workflow orchestration |
| `performance` | System performance monitoring |
| `quick-capture` | Global quick capture overlay |
| `space-notes` | Per-space notes widget |
| `tags` | Tagging and categorization |
| `tasks` | Task management with kanban |
| `terminal` | Embedded terminal |
| `vault` | Archived spaces management |
| `whats-next` | Priority focus indicator |
| `workspace-mcp` | MCP server for Claude Code |

## Development

Each module is a self-contained package that can be built as an external module.

```bash
cd packages/<module-name>
pnpm build
```

## Creating Your Own Module

Use the [module template](https://github.com/spanishflu-est1918/maestro-module-template) to create a new module.

## License

MIT
