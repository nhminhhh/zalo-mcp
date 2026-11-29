import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ZaloClient } from "../client/zalo-client.js";
import type { ZaloUploadResult } from "../types/zalo.js";
import { executeTool } from "./helpers.js";

export function registerMediaTools(server: McpServer, client: ZaloClient): void {
  server.tool(
    "zalo_upload_image",
    "Upload a local image file (JPG/PNG, max 1MB) to Zalo OA and receive an attachment_id.",
    {
      file_path: z.string().min(1).describe("Absolute or relative path to the local image file"),
    },
    async ({ file_path }) =>
      executeTool(async () => {
        return client.uploadFile<ZaloUploadResult>("/v2.0/oa/upload/image", file_path);
      })
  );

  server.tool(
    "zalo_upload_file",
    "Upload a local document/file (PDF, DOC, DOCX, max 5MB) to Zalo OA and receive a file token.",
    {
      file_path: z.string().min(1).describe("Absolute or relative path to the local file"),
    },
    async ({ file_path }) =>
      executeTool(async () => {
        return client.uploadFile<ZaloUploadResult>("/v2.0/oa/upload/file", file_path);
      })
  );

  server.tool(
    "zalo_upload_gif",
    "Upload a local GIF file (max 5MB) to Zalo OA and receive an attachment_id.",
    {
      file_path: z.string().min(1).describe("Absolute or relative path to the local GIF file"),
    },
    async ({ file_path }) =>
      executeTool(async () => {
        return client.uploadFile<ZaloUploadResult>("/v2.0/oa/upload/gif", file_path);
      })
  );
}
