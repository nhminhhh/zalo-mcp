import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ZaloClient } from "../client/zalo-client.js";
import type { ZaloConversationMessage } from "../types/zalo.js";
import { executeTool } from "./helpers.js";

export function registerConversationTools(server: McpServer, client: ZaloClient): void {
  const readOnlyAnnotations = {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true,
  } as const;

  server.registerTool(
    "zalo_list_recent_chats",
    {
      description: "List recent conversations on the Zalo Official Account.",
      inputSchema: {
        offset: z.number().int().min(0).default(0).describe("Pagination offset (default 0)"),
        count: z.number().int().min(1).max(10).default(10).describe("Number of recent chats (1-10)"),
      },
      annotations: readOnlyAnnotations,
    },
    async ({ offset, count }) =>
      executeTool(async () => {
        return client.request<ZaloConversationMessage[]>("/v2.0/oa/listrecentchat", {
          method: "GET",
          query: { data: JSON.stringify({ offset, count }) },
        });
      })
  );

  server.registerTool(
    "zalo_get_conversation",
    {
      description: "Retrieve message history between the Zalo Official Account and a specific user.",
      inputSchema: {
        user_id: z.string().min(1).describe("Zalo user_id"),
        offset: z.number().int().min(0).default(0).describe("Pagination offset (default 0)"),
        count: z.number().int().min(1).max(10).default(10).describe("Number of messages (1-10)"),
      },
      annotations: readOnlyAnnotations,
    },
    async ({ user_id, offset, count }) =>
      executeTool(async () => {
        return client.request<ZaloConversationMessage[]>("/v2.0/oa/conversation", {
          method: "GET",
          query: { data: JSON.stringify({ user_id, offset, count }) },
        });
      })
  );
}
