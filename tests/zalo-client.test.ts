import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ZaloApiError, ZaloClient } from "../src/client/zalo-client.js";
import { loadConfig } from "../src/config.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("loadConfig", () => {
  it("loads defaults and trims environment values", () => {
    const cfg = loadConfig({
      ZALO_OA_ACCESS_TOKEN: "  tok_123  ",
      ZALO_REQUEST_TIMEOUT_MS: "5000",
    });
    expect(cfg.accessToken).toBe("tok_123");
    expect(cfg.apiBaseUrl).toBe("https://openapi.zalo.me");
    expect(cfg.businessApiBaseUrl).toBe("https://business.openapi.zalo.me");
    expect(cfg.oauthBaseUrl).toBe("https://oauth.zaloapp.com");
    expect(cfg.requestTimeoutMs).toBe(5000);
  });

  it("falls back to default timeout when invalid", () => {
    const cfg = loadConfig({ ZALO_REQUEST_TIMEOUT_MS: "not-a-number" });
    expect(cfg.requestTimeoutMs).toBe(15_000);
  });
});

describe("ZaloClient", () => {
  it("sends authenticated GET requests with query parameters", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        error: 0,
        message: "Success",
        data: { oa_id: "12345", name: "Test OA" },
      })
    );

    const client = new ZaloClient(
      loadConfig({ ZALO_OA_ACCESS_TOKEN: "test_token" }),
      fetchMock
    );

    const info = await client.request<{ oa_id: string; name: string }>("/v2.0/oa/getoa", {
      method: "GET",
      query: { offset: 0, limit: 10 },
    });

    expect(info).toEqual({ oa_id: "12345", name: "Test OA" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe("https://openapi.zalo.me/v2.0/oa/getoa?offset=0&limit=10");
    expect((calledInit.headers as Record<string, string>).access_token).toBe("test_token");
  });

  it("targets business API base URL for ZNS requests", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      jsonResponse({
        error: 0,
        message: "Success",
        data: { msg_id: "zns_1", sent_time: "1700000000" },
      })
    );

    const client = new ZaloClient(
      loadConfig({ ZALO_OA_ACCESS_TOKEN: "test_token" }),
      fetchMock
    );

    const res = await client.request("/message/template", {
      method: "POST",
      baseUrl: "business",
      body: { phone: "84912345678", template_id: "123", template_data: { name: "Minh" } },
    });

    expect(res).toEqual({ msg_id: "zns_1", sent_time: "1700000000" });
    const [calledUrl] = fetchMock.mock.calls[0] as [string];
    expect(calledUrl).toBe("https://business.openapi.zalo.me/message/template");
  });

  it("automatically refreshes expired token (-216) once and retries", async () => {
    const fetchMock = vi
      .fn()
      // Initial request fails with -216 (expired token)
      .mockResolvedValueOnce(jsonResponse({ error: -216, message: "Access token expired" }))
      // OAuth v4 refresh succeeds
      .mockResolvedValueOnce(
        jsonResponse({
          access_token: "fresh_token_abc",
          refresh_token: "fresh_refresh_xyz",
          expires_in: "90000",
        })
      )
      // Retried request succeeds with fresh token
      .mockResolvedValueOnce(
        jsonResponse({
          error: 0,
          message: "Success",
          data: { oa_id: "999", name: "Refreshed OA" },
        })
      );

    const client = new ZaloClient(
      loadConfig({
        ZALO_OA_ACCESS_TOKEN: "stale_token",
        ZALO_OA_REFRESH_TOKEN: "old_refresh",
        ZALO_APP_ID: "app_1",
        ZALO_APP_SECRET: "sec_1",
      }),
      fetchMock
    );

    const data = await client.request("/v2.0/oa/getoa");
    expect(data).toEqual({ oa_id: "999", name: "Refreshed OA" });
    expect(client.getAccessTokenSnapshot()).toBe("fresh_token_abc");
    expect(fetchMock).toHaveBeenCalledTimes(3);

    const [retryUrl, retryInit] = fetchMock.mock.calls[2] as [string, RequestInit];
    expect(retryUrl).toBe("https://openapi.zalo.me/v2.0/oa/getoa");
    expect((retryInit.headers as Record<string, string>).access_token).toBe("fresh_token_abc");
  });

  it("deduplicates concurrent token refreshes (single-flight)", async () => {
    let resolveRefresh!: (res: Response) => void;
    const refreshPromise = new Promise<Response>((resolve) => {
      resolveRefresh = resolve;
    });

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/v4/oa/access_token")) {
        return refreshPromise;
      }
      return Promise.resolve(jsonResponse({ error: 0, message: "ok", data: {} }));
    });

    const client = new ZaloClient(
      loadConfig({
        ZALO_OA_REFRESH_TOKEN: "r1",
        ZALO_APP_ID: "app_1",
        ZALO_APP_SECRET: "sec_1",
      }),
      fetchMock
    );

    const p1 = client.refreshAccessToken();
    const p2 = client.refreshAccessToken();

    resolveRefresh(
      jsonResponse({
        access_token: "shared_new_token",
        refresh_token: "shared_new_refresh",
        expires_in: "90000",
      })
    );

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.access_token).toBe("shared_new_token");
    expect(r2.access_token).toBe("shared_new_token");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("retries once on HTTP 5xx errors", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: 500, message: "Internal error" }, 502))
      .mockResolvedValueOnce(jsonResponse({ error: 0, message: "Success", data: { ok: true } }));

    const client = new ZaloClient(loadConfig({ ZALO_OA_ACCESS_TOKEN: "tok" }), fetchMock);
    const res = await client.request("/v2.0/oa/getoa");
    expect(res).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("throws ZaloApiError when credentials are missing", async () => {
    const client = new ZaloClient(loadConfig({}));
    await expect(client.request("/v2.0/oa/getoa")).rejects.toThrow(ZaloApiError);
  });

  it("uploads local files via multipart/form-data", async () => {
    const tempDir = mkdtempSync(join(tmpdir(), "zalo-mcp-test-"));
    const filePath = join(tempDir, "sample.txt");
    writeFileSync(filePath, "hello zalo");

    try {
      const fetchMock = vi.fn().mockResolvedValueOnce(
        jsonResponse({
          error: 0,
          message: "Success",
          data: { token: "file_tok_123" },
        })
      );

      const client = new ZaloClient(loadConfig({ ZALO_OA_ACCESS_TOKEN: "tok" }), fetchMock);
      const res = await client.uploadFile("/v2.0/oa/upload/file", filePath);
      expect(res).toEqual({ token: "file_tok_123" });

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(init.body).toBeInstanceOf(FormData);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
