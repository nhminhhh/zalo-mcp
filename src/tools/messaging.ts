import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ZaloClient } from "../client/zalo-client.js";
import type { ZaloSendMessageResult } from "../types/zalo.js";
import { executeTool } from "./helpers.js";

const attachmentElementSchema = z.object({
  title: z.string().min(1).describe("Element title"),
  subtitle: z.string().optional().describe("Optional subtitle"),
  image_url: z.string().url().optional().describe("Optional image URL"),
  default_action: z
    .object({
      type: z.enum(["oa.open.url", "oa.query.show", "oa.query.hide", "oa.open.sms", "oa.open.phone"]),
      url: z.string().optional(),
      payload: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
});

const buttonSchema = z.object({
  title: z.string().min(1).describe("Button label"),
  type: z.enum(["oa.open.url", "oa.query.show", "oa.query.hide", "oa.open.sms", "oa.open.phone"]),
  payload: z.union([z.string(), z.record(z.string(), z.unknown())]).describe("Action payload or URL object"),
  image_icon: z.string().url().optional().describe("Optional button icon URL"),
});

export function registerMessagingTools(server: McpServer, client: ZaloClient): void {
  const sendAnnotations = {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: true,
  } as const;

  server.registerTool(
    "zalo_send_text_message",
    {
      description: "Send a customer service (CS) text message to a Zalo user via Official Account v3.0.",
      inputSchema: {
        user_id: z.string().min(1).describe("Recipient Zalo user_id"),
        text: z.string().min(1).max(2000).describe("Text message content (max 2000 chars)"),
        quote_message_id: z
          .string()
          .optional()
          .describe("Optional message_id to reply/quote"),
      },
      annotations: sendAnnotations,
    },
    async ({ user_id, text, quote_message_id }) =>
      executeTool(async () => {
        const message: Record<string, unknown> = { text };
        if (quote_message_id) {
          message.quote_message_id = quote_message_id;
        }
        return client.request<ZaloSendMessageResult>("/v3.0/oa/message/cs", {
          method: "POST",
          body: {
            recipient: { user_id },
            message,
          },
        });
      })
  );

  server.registerTool(
    "zalo_send_image_message",
    {
      description:
        "Send an image message to a Zalo user using either an uploaded attachment_id or a public image URL.",
      inputSchema: {
        user_id: z.string().min(1).describe("Recipient Zalo user_id"),
        text: z.string().max(2000).optional().describe("Optional caption text"),
        attachment_id: z.string().optional().describe("Zalo media attachment_id from zalo_upload_image"),
        image_url: z.string().url().optional().describe("Public image URL (used if attachment_id is omitted)"),
      },
      annotations: sendAnnotations,
    },
    async ({ user_id, text, attachment_id, image_url }) =>
      executeTool(async () => {
        if (!attachment_id && !image_url) {
          throw new Error("Either attachment_id or image_url must be provided.");
        }
        const element = attachment_id
          ? { media_type: "image", attachment_id }
          : { media_type: "image", url: image_url };

        return client.request<ZaloSendMessageResult>("/v3.0/oa/message/cs", {
          method: "POST",
          body: {
            recipient: { user_id },
            message: {
              ...(text ? { text } : {}),
              attachment: {
                type: "template",
                payload: {
                  template_type: "media",
                  elements: [element],
                },
              },
            },
          },
        });
      })
  );

  server.registerTool(
    "zalo_send_file_message",
    {
      description: "Send a file attachment message to a Zalo user using a file token from zalo_upload_file.",
      inputSchema: {
        user_id: z.string().min(1).describe("Recipient Zalo user_id"),
        file_token: z.string().min(1).describe("Zalo file token returned by zalo_upload_file"),
      },
      annotations: sendAnnotations,
    },
    async ({ user_id, file_token }) =>
      executeTool(async () => {
        return client.request<ZaloSendMessageResult>("/v3.0/oa/message/cs", {
          method: "POST",
          body: {
            recipient: { user_id },
            message: {
              attachment: {
                type: "file",
                payload: { token: file_token },
              },
            },
          },
        });
      })
  );

  server.registerTool(
    "zalo_send_template_message",
    {
      description: "Send a structured interactive list or button template message to a Zalo user.",
      inputSchema: {
        user_id: z.string().min(1).describe("Recipient Zalo user_id"),
        template_type: z.enum(["list", "button"]).describe("Interactive template type"),
        text: z.string().optional().describe("Header/body text (required for button template)"),
        elements: z.array(attachmentElementSchema).optional().describe("List elements (for list template)"),
        buttons: z.array(buttonSchema).optional().describe("Interactive buttons"),
      },
      annotations: sendAnnotations,
    },
    async ({ user_id, template_type, text, elements, buttons }) =>
      executeTool(async () => {
        const payload: Record<string, unknown> = { template_type };
        if (elements) payload.elements = elements;
        if (buttons) payload.buttons = buttons;

        return client.request<ZaloSendMessageResult>("/v3.0/oa/message/cs", {
          method: "POST",
          body: {
            recipient: { user_id },
            message: {
              ...(text ? { text } : {}),
              attachment: {
                type: "template",
                payload,
              },
            },
          },
        });
      })
  );

  server.registerTool(
    "zalo_send_transaction_message",
    {
      description: "Send an official transaction notification message (order, billing, shipping, etc.) via OA v3.0.",
      inputSchema: {
        user_id: z.string().min(1).describe("Recipient Zalo user_id"),
        template_type: z
          .enum([
            "transaction_billing",
            "transaction_order",
            "transaction_reward",
            "transaction_contract",
            "transaction_booking",
            "transaction_membership",
            "transaction_event",
            "transaction_account",
            "transaction_internal",
            "transaction_partnership",
            "transaction_education",
            "transaction_feedback",
          ])
          .describe("Zalo transaction template type"),
        language: z.enum(["VI", "EN"]).default("VI").describe("Template language"),
        elements: z.array(z.record(z.string(), z.unknown())).min(1).describe("Transaction template elements"),
        buttons: z.array(buttonSchema).optional().describe("Optional action buttons"),
      },
      annotations: sendAnnotations,
    },
    async ({ user_id, template_type, language, elements, buttons }) =>
      executeTool(async () => {
        return client.request<ZaloSendMessageResult>("/v3.0/oa/message/transaction", {
          method: "POST",
          body: {
            recipient: { user_id },
            message: {
              attachment: {
                type: "template",
                payload: {
                  template_type,
                  language,
                  elements,
                  ...(buttons ? { buttons } : {}),
                },
              },
            },
          },
        });
      })
  );

  server.registerTool(
    "zalo_send_promotion_message",
    {
      description: "Send a promotional message to a follower via OA v3.0.",
      inputSchema: {
        user_id: z.string().min(1).describe("Recipient Zalo user_id"),
        attachment_id: z.string().optional().describe("Optional banner attachment_id"),
        elements: z.array(z.record(z.string(), z.unknown())).min(1).describe("Promotion template elements"),
        buttons: z.array(buttonSchema).optional().describe("Optional action buttons"),
      },
      annotations: sendAnnotations,
    },
    async ({ user_id, attachment_id, elements, buttons }) =>
      executeTool(async () => {
        return client.request<ZaloSendMessageResult>("/v3.0/oa/message/promotion", {
          method: "POST",
          body: {
            recipient: { user_id },
            message: {
              attachment: {
                type: "template",
                payload: {
                  template_type: "promotion",
                  ...(attachment_id ? { attachment_id } : {}),
                  elements,
                  ...(buttons ? { buttons } : {}),
                },
              },
            },
          },
        });
      })
  );
}
