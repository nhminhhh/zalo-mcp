# Contributing to `zalo-mcp`

Contributions, bug reports, and feature requests are welcome!

## Development Setup

```bash
git clone https://github.com/nhminhhh/zalo-mcp.git
cd zalo-mcp
npm install
```

## Checks

Run typechecking, unit/integration tests, and build before opening a PR:

```bash
npm run typecheck
npm test
npm run build
```

## Guidelines

- Keep all tool inputs validated with `zod` and clear `.describe(...)` annotations.
- Add unit or `InMemoryTransport` MCP integration tests in `tests/` for any new tool, resource, or client behavior.
- Never commit `.env` files or real Zalo tokens.
