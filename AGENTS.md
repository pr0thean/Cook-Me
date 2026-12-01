<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Rules

- No .env access — never read or edit .env files by any means (Bash cat/grep/sed included)
- Never create pull requests and commits. The user handles pushing to remote repository themselves.

## Code style

- **Function doc comments**: Use `/** ... */` JSDoc-style comments above functions, not `//`, so they show up in hover popups. `//` is still fine for explaining individual lines.
