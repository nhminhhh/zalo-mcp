import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ZaloClient } from "../client/zalo-client.js";
import type { ZaloOaInfo } from "../types/zalo.js";
import { executeTool } from "./helpers.js";

export function registerOaTools(server: McpServer, client: ZaloClient): void {
  server.registerTool(
    "zalo_get_oa_info",
    {
      description:
        "Retrieve profile information for the authenticated Zalo Official Account (OA), including OA ID, name, verification status, category, and follower count.",
      inputSchema: z.object({}),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async () =>
      executeTool(async () => {
        return client.request<ZaloOaInfo>("/v2.0/oa/getoa", { method: "GET" });
      })
  );

  server.registerTool(
    "zalo_refresh_token",
    {
      description:
        "Refresh the Zalo OA access token using OAuth v4. Uses ZALO_OA_REFRESH_TOKEN by default or an optional refresh_token override.",
      inputSchema: {
        refresh_token: z
          .string()
          .min(1)
          .optional()
          .describe("Optional OAuth v4 refresh token override. Defaults to ZALO_OA_REFRESH_TOKEN."),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async ({ refresh_token }) =>
      executeTool(async () => {
        const result = await client.refreshAccessToken(refresh_token);
        return {
          expires_in: result.expires_in,
          access_token_preview: `${result.access_token.slice(0, 8)}...`,
          refresh_token_rotated: Boolean(result.refresh_token),
        };
      })
  );
}
