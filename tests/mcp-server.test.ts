import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ZaloClient } from "../src/client/zalo-client.js";
import { loadConfig } from "../src/config.js";
import { createZaloMcpServer } from "../src/server.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Zalo MCP Server integration", () => {
  let mcpClient: Client | undefined;

  afterEach(async () => {
    if (mcpClient) {
      await mcpClient.close();
      mcpClient = undefined;
    }
  });

  async function setupConnectedPair(fetchMock: typeof fetch) {
    const zaloClient = new ZaloClient(
      loadConfig({
        ZALO_OA_ACCESS_TOKEN: "test_oa_token",
        ZALO_OA_REFRESH_TOKEN: "test_refresh",
        ZALO_APP_ID: "test_app",
        ZALO_APP_SECRET: "test_secret",
      }),
      fetchMock
    );
    const server = createZaloMcpServer(zaloClient);
    mcpClient = new Client({ name: "test-client", version: "1.0.0" });

    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverTransport), mcpClient.connect(clientTransport)]);

    return { server, client: mcpClient };
  }

  it("lists all expected Zalo OA & ZNS tools, resources, and prompts", async () => {
    const fetchMock = vi.fn();
    const { client } = await setupConnectedPair(fetchMock);

    const toolsRes = await client.listTools();
    const toolNames = toolsRes.tools.map((t) => t.name);

    expect(toolNames).toContain("zalo_get_oa_info");
    expect(toolNames).toContain("zalo_refresh_token");
    expect(toolNames).toContain("zalo_send_text_message");
    expect(toolNames).toContain("zalo_send_image_message");
    expect(toolNames).toContain("zalo_send_file_message");
    expect(toolNames).toContain("zalo_send_template_message");
    expect(toolNames).toContain("zalo_send_transaction_message");
    expect(toolNames).toContain("zalo_send_promotion_message");
    expect(toolNames).toContain("zalo_get_followers");
    expect(toolNames).toContain("zalo_get_follower_profile");
    expect(toolNames).toContain("zalo_update_follower_info");
    expect(toolNames).toContain("zalo_list_tags");
    expect(toolNames).toContain("zalo_tag_follower");
    expect(toolNames).toContain("zalo_untag_follower");
    expect(toolNames).toContain("zalo_remove_tag");
    expect(toolNames).toContain("zalo_list_recent_chats");
    expect(toolNames).toContain("zalo_get_conversation");
    expect(toolNames).toContain("zalo_upload_image");
    expect(toolNames).toContain("zalo_upload_file");
    expect(toolNames).toContain("zalo_upload_gif");
    expect(toolNames).toContain("zalo_get_articles");
    expect(toolNames).toContain("zalo_get_article_detail");
    expect(toolNames).toContain("zalo_create_article");
    expect(toolNames).toContain("zalo_remove_article");
    expect(toolNames).toContain("zalo_zns_send_message");
    expect(toolNames).toContain("zalo_zns_list_templates");
    expect(toolNames).toContain("zalo_zns_get_template_info");
    expect(toolNames).toContain("zalo_zns_get_message_status");
    expect(toolNames.length).toBe(28);

    const resourcesRes = await client.listResources();
    expect(resourcesRes.resources.map((r) => r.uri)).toEqual([
      "zalo://oa/profile",
      "zalo://oa/tags",
      "zalo://zns/templates",
    ]);

    const promptsRes = await client.listPrompts();
    expect(promptsRes.prompts.map((p) => p.name)).toEqual([
      "zalo_draft_customer_reply",
      "zalo_zns_campaign_check",
    ]);
  });

  it("executes zalo_send_text_message and returns message_id", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        error: 0,
        message: "Success",
        data: { message_id: "msg_987", user_id: "user_111" },
      })
    );

    const { client } = await setupConnectedPair(fetchMock);
    const result = await client.callTool({
      name: "zalo_send_text_message",
      arguments: {
        user_id: "user_111",
        text: "Xin chào từ Zalo MCP!",
      },
    });

    expect(result.isError).toBeFalsy();
    const text = (result.content[0] as { type: "text"; text: string }).text;
    expect(JSON.parse(text)).toEqual({ message_id: "msg_987", user_id: "user_111" });
  });

  it("executes zalo_zns_send_message against business API", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        error: 0,
        message: "Success",
        data: { msg_id: "zns_msg_1", sent_time: "1732900000" },
      })
    );

    const { client } = await setupConnectedPair(fetchMock);
    const result = await client.callTool({
      name: "zalo_zns_send_message",
      arguments: {
        phone: "84912345678",
        template_id: "300001",
        template_data: { customer_name: "Minh", order_id: "ORD-42" },
        mode: "development",
      },
    });

    expect(result.isError).toBeFalsy();
    const [calledUrl, calledInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe("https://business.openapi.zalo.me/message/template");
    expect(JSON.parse(calledInit.body as string)).toMatchObject({
      phone: "84912345678",
      template_id: "300001",
      mode: "development",
    });
  });

  it("returns structured isError response when Zalo API returns an error", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        error: -201,
        message: "Invalid parameter",
      })
    );

    const { client } = await setupConnectedPair(fetchMock);
    const result = await client.callTool({
      name: "zalo_get_follower_profile",
      arguments: { user_id: "bad_id" },
    });

    expect(result.isError).toBe(true);
    const parsed = JSON.parse((result.content[0] as { type: "text"; text: string }).text);
    expect(parsed.code).toBe(-201);
    expect(parsed.message).toBe("Invalid parameter");
  });

  it("reads zalo://oa/profile resource and retrieves prompt", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        error: 0,
        message: "Success",
        data: { oa_id: "oa_1", name: "Demo OA" },
      })
    );

    const { client } = await setupConnectedPair(fetchMock);
    const resource = await client.readResource({ uri: "zalo://oa/profile" });
    expect(resource.contents[0].text).toContain("Demo OA");

    const prompt = await client.getPrompt({
      name: "zalo_draft_customer_reply",
      arguments: {
        user_id: "u_123",
        tone: "friendly",
        goal: "Confirm shipping ETA",
      },
    });
    expect(prompt.messages[0].content.type).toBe("text");
    expect((prompt.messages[0].content as { text: string }).text).toContain("u_123");
  });
});
