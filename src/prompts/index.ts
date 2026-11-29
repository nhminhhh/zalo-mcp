import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

export function registerPrompts(server: McpServer): void {
  server.prompt(
    "zalo_draft_customer_reply",
    "Draft a polite, context-aware customer support response for a Zalo OA conversation.",
    {
      user_id: z.string().describe("Zalo user_id of the customer"),
      tone: z
        .enum(["friendly", "professional", "concise"])
        .default("professional")
        .describe("Desired response tone"),
      goal: z.string().describe("What the reply should accomplish or resolve"),
    },
    ({ user_id, tone, goal }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              `Please inspect the recent conversation with Zalo user "${user_id}" using \`zalo_get_conversation\` and their profile via \`zalo_get_follower_profile\`.`,
              `Then draft a ${tone} customer support reply in Vietnamese (under 2000 characters) that achieves the following goal:`,
              goal,
              `Wait for my confirmation before calling \`zalo_send_text_message\`.`,
            ].join("\n\n"),
          },
        },
      ],
    })
  );

  server.prompt(
    "zalo_zns_campaign_check",
    "Inspect ZNS templates and prepare a parameter-validated ZNS notification payload.",
    {
      purpose: z.string().describe("Notification purpose (e.g. order confirmation, OTP, reminder)"),
    },
    ({ purpose }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: [
              `List available ZNS templates using \`zalo_zns_list_templates\`, pick the best match for "${purpose}", and inspect its required parameters with \`zalo_zns_get_template_info\`.`,
              `Present the required \`template_data\` fields and ask for recipient phone number (84xxxxxxxxx) and values before sending.`,
            ].join("\n\n"),
          },
        },
      ],
    })
  );
}
