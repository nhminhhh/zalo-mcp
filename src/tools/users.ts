import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ZaloClient } from "../client/zalo-client.js";
import type { ZaloFollowerProfile, ZaloFollowersData, ZaloTag } from "../types/zalo.js";
import { executeTool } from "./helpers.js";

export function registerUserTools(server: McpServer, client: ZaloClient): void {
  const readOnlyAnnotations = {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true,
  } as const;

  const idempotentWriteAnnotations = {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true,
  } as const;

  const destructiveAnnotations = {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
    openWorldHint: true,
  } as const;

  server.registerTool(
    "zalo_get_followers",
    {
      description: "List followers of the Zalo Official Account with pagination and optional tag filtering.",
      inputSchema: {
        offset: z.number().int().min(0).default(0).describe("Pagination offset (default 0)"),
        count: z.number().int().min(1).max(50).default(20).describe("Number of followers to return (1-50)"),
        tag_name: z.string().optional().describe("Optional tag name to filter followers"),
      },
      annotations: readOnlyAnnotations,
    },
    async ({ offset, count, tag_name }) =>
      executeTool(async () => {
        const data: Record<string, unknown> = { offset, count };
        if (tag_name) data.tag_name = tag_name;
        return client.request<ZaloFollowersData>("/v2.0/oa/getfollowers", {
          method: "GET",
          query: { data: JSON.stringify(data) },
        });
      })
  );

  server.registerTool(
    "zalo_get_follower_profile",
    {
      description: "Get detailed profile information for a Zalo OA follower by user_id.",
      inputSchema: {
        user_id: z.string().min(1).describe("Follower Zalo user_id"),
      },
      annotations: readOnlyAnnotations,
    },
    async ({ user_id }) =>
      executeTool(async () => {
        return client.request<ZaloFollowerProfile>("/v2.0/oa/getprofile", {
          method: "GET",
          query: { data: JSON.stringify({ user_id }) },
        });
      })
  );

  server.registerTool(
    "zalo_update_follower_info",
    {
      description: "Update CRM/contact metadata for a Zalo OA follower (name, phone, address, city, district).",
      inputSchema: {
        user_id: z.string().min(1).describe("Follower Zalo user_id"),
        name: z.string().optional().describe("Follower full name"),
        phone: z.number().int().optional().describe("Follower phone number"),
        address: z.string().optional().describe("Street address"),
        city_id: z.number().int().optional().describe("City ID"),
        district_id: z.number().int().optional().describe("District ID"),
      },
      annotations: idempotentWriteAnnotations,
    },
    async ({ user_id, name, phone, address, city_id, district_id }) =>
      executeTool(async () => {
        const body: Record<string, unknown> = { user_id };
        if (name !== undefined) body.name = name;
        if (phone !== undefined) body.phone = phone;
        if (address !== undefined) body.address = address;
        if (city_id !== undefined) body.city_id = city_id;
        if (district_id !== undefined) body.district_id = district_id;

        return client.request("/v2.0/oa/updatefollowerinfo", {
          method: "POST",
          body,
        });
      })
  );

  server.registerTool(
    "zalo_list_tags",
    {
      description: "List all follower tags configured in the Zalo Official Account.",
      inputSchema: z.object({}),
      annotations: readOnlyAnnotations,
    },
    async () =>
      executeTool(async () => {
        return client.request<ZaloTag[]>("/v2.0/oa/tag/gettagsofoa", {
          method: "GET",
        });
      })
  );

  server.registerTool(
    "zalo_tag_follower",
    {
      description: "Assign a tag to a Zalo OA follower.",
      inputSchema: {
        user_id: z.string().min(1).describe("Follower Zalo user_id"),
        tag_name: z.string().min(1).describe("Tag name to assign"),
      },
      annotations: idempotentWriteAnnotations,
    },
    async ({ user_id, tag_name }) =>
      executeTool(async () => {
        return client.request("/v2.0/oa/tag/tagfollower", {
          method: "POST",
          body: { user_id, tag_name },
        });
      })
  );

  server.registerTool(
    "zalo_untag_follower",
    {
      description: "Remove a tag from a Zalo OA follower.",
      inputSchema: {
        user_id: z.string().min(1).describe("Follower Zalo user_id"),
        tag_name: z.string().min(1).describe("Tag name to remove"),
      },
      annotations: destructiveAnnotations,
    },
    async ({ user_id, tag_name }) =>
      executeTool(async () => {
        return client.request("/v2.0/oa/tag/rmfollowerfromtag", {
          method: "POST",
          body: { user_id, tag_name },
        });
      })
  );

  server.registerTool(
    "zalo_remove_tag",
    {
      description: "Delete a tag completely from the Zalo Official Account.",
      inputSchema: {
        tag_name: z.string().min(1).describe("Tag name to delete"),
      },
      annotations: destructiveAnnotations,
    },
    async ({ tag_name }) =>
      executeTool(async () => {
        return client.request("/v2.0/oa/tag/rmtag", {
          method: "POST",
          body: { tag_name },
        });
      })
  );
}
