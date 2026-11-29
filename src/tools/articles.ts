import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ZaloClient } from "../client/zalo-client.js";
import type { ZaloArticleSummary } from "../types/zalo.js";
import { executeTool } from "./helpers.js";

export function registerArticleTools(server: McpServer, client: ZaloClient): void {
  server.tool(
    "zalo_get_articles",
    "List articles published or drafted on the Zalo Official Account.",
    {
      offset: z.number().int().min(0).default(0).describe("Pagination offset (default 0)"),
      limit: z.number().int().min(1).max(10).default(10).describe("Number of articles (1-10)"),
      type: z.enum(["normal", "video"]).default("normal").describe("Article type"),
    },
    async ({ offset, limit, type }) =>
      executeTool(async () => {
        return client.request<{ medias: ZaloArticleSummary[]; total: number }>(
          "/v2.0/oa/article/getslice",
          {
            method: "GET",
            query: { offset, limit, type },
          }
        );
      })
  );

  server.tool(
    "zalo_get_article_detail",
    "Get full details of a Zalo OA article by its article ID.",
    {
      id: z.string().min(1).describe("Article ID"),
    },
    async ({ id }) =>
      executeTool(async () => {
        return client.request("/v2.0/oa/article/getdetail", {
          method: "GET",
          query: { id },
        });
      })
  );

  server.tool(
    "zalo_create_article",
    "Create a new normal article on the Zalo Official Account.",
    {
      title: z.string().min(1).max(150).describe("Article title (max 150 chars)"),
      author: z.string().min(1).max(50).describe("Author display name"),
      cover_photo_url: z.string().url().describe("Cover image URL"),
      description: z.string().min(1).max(300).describe("Short summary/description (max 300 chars)"),
      body_paragraphs: z
        .array(z.string().min(1))
        .min(1)
        .describe("List of text paragraphs for the article body"),
      status: z.enum(["show", "hide"]).default("show").describe("Visibility status"),
      comment: z.enum(["show", "hide"]).default("show").describe("Allow comments"),
    },
    async ({ title, author, cover_photo_url, description, body_paragraphs, status, comment }) =>
      executeTool(async () => {
        return client.request<{ id: string }>("/v2.0/oa/article/create", {
          method: "POST",
          body: {
            type: "normal",
            title,
            author,
            cover: {
              cover_type: "photo",
              photo_url: cover_photo_url,
              status: "show",
            },
            description,
            body: body_paragraphs.map((content) => ({
              type: "text",
              content,
            })),
            status,
            comment,
          },
        });
      })
  );

  server.tool(
    "zalo_remove_article",
    "Delete an article from the Zalo Official Account by ID.",
    {
      id: z.string().min(1).describe("Article ID to delete"),
    },
    async ({ id }) =>
      executeTool(async () => {
        return client.request("/v2.0/oa/article/remove", {
          method: "POST",
          body: { id },
        });
      })
  );
}
