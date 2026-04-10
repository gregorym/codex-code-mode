# Codex Code Mode

This repo contains a local stdio MCP server that gives Codex an `execute_typescript` tool backed by TanStack AI Code Mode's QuickJS sandbox.

## What it does

- Exposes a single MCP tool: `execute_typescript`
- Lets Codex send a TypeScript function body to a QuickJS sandbox
- Returns the code's result plus captured `console.log` output
- Does not call another model

## Prerequisites

- Node 24+
- `pnpm`

## Build

```sh
cd /Users/greg/code/codex-code-mode
pnpm install
pnpm check
pnpm test
```

`pnpm test` rebuilds `dist/index.js` and runs a smoke test that connects to the MCP server over stdio, lists tools, and verifies `execute_typescript` returns a result and captured logs.

## Install Into Codex

The local install created for this machine uses a symlink plus a home-local marketplace entry:

```sh
ln -sfn /Users/greg/code/codex-code-mode /Users/greg/plugins/codex-code-mode
```

Marketplace file:

`/Users/greg/.agents/plugins/marketplace.json`

## Notes

- The code runs in a QuickJS sandbox, not in your OS process.
- There is no filesystem, shell, process, or network access in the sandbox as currently configured.
- You can tune defaults with `TANSTACK_CODE_MODE_TIMEOUT_MS` and `TANSTACK_CODE_MODE_MEMORY_LIMIT_MB`.
- Code should be written as a function body, so top-level `return` works.

Example tool input:

```ts
const values = [1, 2, 3, 4]
const doubled = values.map((value) => value * 2)
console.log('doubled', JSON.stringify(doubled))
return doubled
```
