import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ZaloClient } from "../client/zalo-client.js";
import type {
  ZaloZnsMessageStatus,
  ZaloZnsSendResult,
  ZaloZnsTemplateDetail,
  ZaloZnsTemplateSummary,
} from "../types/zalo.js";
import { executeTool } from "./helpers.js";

export function registerZnsTools(server: McpServer, client: ZaloClient): void {
  const readOnlyAnnotations = {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true,
  } as const;

  server.registerTool(
    "zalo_zns_send_message",
    {
      description:
        "Send a Zalo Notification Service (ZNS) template message to a recipient phone number (format: 84xxxxxxxxx).",
      inputSchema: {
        phone: z
          .string()
          .regex(/^84\d{8,10}$/, "Phone number must start with 84 followed by 8-10 digits")
          .describe("Recipient phone number in international format without + (e.g. 84912345678)"),
        template_id: z.string().min(1).describe("Approved ZNS template ID"),
        template_data: z
          .record(z.string(), z.union([z.string(), z.number()]))
          .describe("Key-value parameters required by the ZNS template"),
        tracking_id: z
          .string()
          .max(48)
          .optional()
          .describe("Optional client tracking ID for reconciliation"),
        mode: z
          .enum(["development", "production"])
          .optional()
          .describe("Set to 'development' to test without charging quota (only works for OA admins)"),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async ({ phone, template_id, template_data, tracking_id, mode }) =>
      executeTool(async () => {
        const body: Record<string, unknown> = {
          phone,
          template_id,
          template_data,
        };
        if (tracking_id) body.tracking_id = tracking_id;
        if (mode === "development") body.mode = "development";

        return client.request<ZaloZnsSendResult>("/message/template", {
          method: "POST",
          baseUrl: "business",
          body,
        });
      })
  );

  server.registerTool(
    "zalo_zns_list_templates",
    {
      description:
        "List available Zalo Notification Service (ZNS) templates with pagination and status filtering.",
      inputSchema: {
        offset: z.number().int().min(0).default(0).describe("Pagination offset (default 0)"),
        limit: z.number().int().min(1).max(100).default(20).describe("Number of templates (1-100)"),
        status: z
          .number()
          .int()
          .optional()
          .describe("Optional template status filter (1=ENABLE, 2=PENDING_REVIEW, 3=REJECT, 4=DISABLE)"),
      },
      annotations: readOnlyAnnotations,
    },
    async ({ offset, limit, status }) =>
      executeTool(async () => {
        return client.request<ZaloZnsTemplateSummary[]>("/template/all", {
          method: "GET",
          baseUrl: "business",
          query: { offset, limit, status },
        });
      })
  );

  server.registerTool(
    "zalo_zns_get_template_info",
    {
      description: "Get detailed schema, required parameters, and pricing for a specific ZNS template.",
      inputSchema: {
        template_id: z.string().min(1).describe("ZNS template ID"),
      },
      annotations: readOnlyAnnotations,
    },
    async ({ template_id }) =>
      executeTool(async () => {
        return client.request<ZaloZnsTemplateDetail>("/template/info", {
          method: "GET",
          baseUrl: "business",
          query: { template_id },
        });
      })
  );

  server.registerTool(
    "zalo_zns_get_message_status",
    {
      description: "Check delivery status of a previously sent ZNS message.",
      inputSchema: {
        message_id: z.string().min(1).describe("ZNS msg_id returned from zalo_zns_send_message"),
        phone: z
          .string()
          .regex(/^84\d{8,10}$/, "Phone number must start with 84 followed by 8-10 digits")
          .describe("Recipient phone number (e.g. 84912345678)"),
      },
      annotations: readOnlyAnnotations,
    },
    async ({ message_id, phone }) =>
      executeTool(async () => {
        return client.request<ZaloZnsMessageStatus>("/message/status", {
          method: "GET",
          baseUrl: "business",
          query: { message_id, phone },
        });
      })
  );
}
