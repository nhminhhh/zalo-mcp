import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ZaloClient } from "../client/zalo-client.js";

export function registerResources(server: McpServer, client: ZaloClient): void {
  server.resource(
    "oa-profile",
    "zalo://oa/profile",
    {
      description: "Live profile metadata for the authenticated Zalo Official Account.",
      mimeType: "application/json",
    },
    async (uri) => {
      const data = await client.request("/v2.0/oa/getoa", { method: "GET" });
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(data, null, 2),
          },
        ],
      };
    }
  );

  server.resource(
    "oa-tags",
    "zalo://oa/tags",
    {
      description: "All follower segmentation tags configured on the Zalo Official Account.",
      mimeType: "application/json",
    },
    async (uri) => {
      const data = await client.request("/v2.0/oa/tag/gettagsofoa", { method: "GET" });
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(data, null, 2),
          },
        ],
      };
    }
  );

  server.resource(
    "zns-templates",
    "zalo://zns/templates",
    {
      description: "Catalog of Zalo Notification Service (ZNS) templates.",
      mimeType: "application/json",
    },
    async (uri) => {
      const data = await client.request("/template/all", {
        method: "GET",
        baseUrl: "business",
        query: { offset: 0, limit: 50 },
      });
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(data, null, 2),
          },
        ],
      };
    }
  );
}
