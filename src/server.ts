import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ZaloClient } from "./client/zalo-client.js";
import { loadConfig } from "./config.js";
import { registerPrompts } from "./prompts/index.js";
import { registerResources } from "./resources/index.js";
import { registerArticleTools } from "./tools/articles.js";
import { registerConversationTools } from "./tools/conversations.js";
import { registerMediaTools } from "./tools/media.js";
import { registerMessagingTools } from "./tools/messaging.js";
import { registerOaTools } from "./tools/oa.js";
import { registerUserTools } from "./tools/users.js";
import { registerZnsTools } from "./tools/zns.js";

export const SERVER_NAME = "zalo-mcp";
export const SERVER_VERSION = "1.0.0";

/**
 * Creates and configures a Zalo MCP server instance with all tools, resources, and prompts.
 */
export function createZaloMcpServer(client?: ZaloClient): McpServer {
  const resolvedClient = client ?? new ZaloClient(loadConfig());

  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  });

  registerOaTools(server, resolvedClient);
  registerMessagingTools(server, resolvedClient);
  registerUserTools(server, resolvedClient);
  registerConversationTools(server, resolvedClient);
  registerMediaTools(server, resolvedClient);
  registerArticleTools(server, resolvedClient);
  registerZnsTools(server, resolvedClient);

  registerResources(server, resolvedClient);
  registerPrompts(server);

  return server;
}
