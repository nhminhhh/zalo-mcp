#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createZaloMcpServer, SERVER_NAME, SERVER_VERSION } from "./server.js";

function printHelp(): void {
  console.log(`${SERVER_NAME} v${SERVER_VERSION}
Model Context Protocol (MCP) server for Zalo Official Account (OA) & ZNS.

Usage:
  zalo-mcp              Start MCP server over stdio
  zalo-mcp --help       Show this help message
  zalo-mcp --version    Show version

Environment variables:
  ZALO_OA_ACCESS_TOKEN         Zalo OA access token
  ZALO_OA_REFRESH_TOKEN        Optional OAuth v4 refresh token
  ZALO_APP_ID                  Optional Zalo App ID (for auto-refresh)
  ZALO_APP_SECRET              Optional Zalo App Secret (for auto-refresh)
  ZALO_REQUEST_TIMEOUT_MS      Optional HTTP timeout in ms (default: 15000)`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    printHelp();
    process.exit(0);
  }
  if (args.includes("--version") || args.includes("-v")) {
    console.log(SERVER_VERSION);
    process.exit(0);
  }

  const server = createZaloMcpServer();
  const transport = new StdioServerTransport();

  const shutdown = async (): Promise<void> => {
    await server.close();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  await server.connect(transport);
}

main().catch((error) => {
  console.error("Fatal error starting zalo-mcp:", error);
  process.exit(1);
});
