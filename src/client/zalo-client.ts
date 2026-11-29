import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import type { ZaloConfig } from "../config.js";
import type { ZaloApiResponse, ZaloTokenResponse } from "../types/zalo.js";

/** Zalo API error code indicating an expired or invalid access token. */
const ZALO_TOKEN_EXPIRED_CODE = -216;

export class ZaloApiError extends Error {
  readonly code: number;
  readonly httpStatus?: number;
  readonly endpoint: string;

  constructor(message: string, code: number, endpoint: string, httpStatus?: number) {
    super(message);
    this.name = "ZaloApiError";
    this.code = code;
    this.endpoint = endpoint;
    this.httpStatus = httpStatus;
  }
}

export interface RequestOptions {
  method?: "GET" | "POST";
  baseUrl?: "oa" | "business";
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  formData?: FormData;
  /** Internal flag to avoid infinite refresh loops. */
  _retriedAfterRefresh?: boolean;
}

export type FetchLike = typeof fetch;

/**
 * HTTP client for Zalo Official Account (OA), Business (ZNS), and OAuth v4 APIs.
 * Supports automatic token refresh on error -216 with single-flight locking
 * and exponential backoff retries for transient 5xx/network failures.
 */
export class ZaloClient {
  private accessToken?: string;
  private refreshToken?: string;
  private readonly appId?: string;
  private readonly appSecret?: string;
  private readonly apiBaseUrl: string;
  private readonly businessApiBaseUrl: string;
  private readonly oauthBaseUrl: string;
  private readonly requestTimeoutMs: number;
  private readonly fetchImpl: FetchLike;
  private refreshInFlight: Promise<ZaloTokenResponse> | null = null;

  constructor(config: ZaloConfig, fetchImpl: FetchLike = fetch) {
    this.accessToken = config.accessToken;
    this.refreshToken = config.refreshToken;
    this.appId = config.appId;
    this.appSecret = config.appSecret;
    this.apiBaseUrl = config.apiBaseUrl;
    this.businessApiBaseUrl = config.businessApiBaseUrl;
    this.oauthBaseUrl = config.oauthBaseUrl;
    this.requestTimeoutMs = config.requestTimeoutMs;
    this.fetchImpl = fetchImpl;
  }

  hasCredentials(): boolean {
    return Boolean(this.accessToken || this.canRefreshToken());
  }

  canRefreshToken(): boolean {
    return Boolean(this.refreshToken && this.appId && this.appSecret);
  }

  getAccessTokenSnapshot(): string | undefined {
    return this.accessToken;
  }

  /**
   * Refreshes the OA access token using OAuth v4.
   * Concurrent callers share the same in-flight request.
   */
  async refreshAccessToken(overrideRefreshToken?: string): Promise<ZaloTokenResponse> {
    if (this.refreshInFlight && !overrideRefreshToken) {
      return this.refreshInFlight;
    }

    const tokenToUse = overrideRefreshToken ?? this.refreshToken;
    if (!tokenToUse || !this.appId || !this.appSecret) {
      throw new ZaloApiError(
        "Missing OAuth v4 credentials. Set ZALO_OA_REFRESH_TOKEN, ZALO_APP_ID, and ZALO_APP_SECRET.",
        -1,
        "/v4/oa/access_token"
      );
    }

    const run = async (): Promise<ZaloTokenResponse> => {
      const url = `${this.oauthBaseUrl}/v4/oa/access_token`;
      const params = new URLSearchParams({
        refresh_token: tokenToUse,
        app_id: this.appId!,
        grant_type: "refresh_token",
      });

      const response = await this.fetchWithTimeout(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          secret_key: this.appSecret!,
        },
        body: params.toString(),
      });

      const payload = (await response.json()) as ZaloTokenResponse;
      if (!response.ok || payload.error) {
        throw new ZaloApiError(
          payload.error_description || payload.error_name || `OAuth refresh failed (${response.status})`,
          payload.error ?? response.status,
          "/v4/oa/access_token",
          response.status
        );
      }

      if (!payload.access_token) {
        throw new ZaloApiError(
          "OAuth refresh response did not include access_token.",
          -1,
          "/v4/oa/access_token",
          response.status
        );
      }

      this.accessToken = payload.access_token;
      if (payload.refresh_token) {
        this.refreshToken = payload.refresh_token;
      }
      return payload;
    };

    const promise = run().finally(() => {
      if (!overrideRefreshToken) {
        this.refreshInFlight = null;
      }
    });

    if (!overrideRefreshToken) {
      this.refreshInFlight = promise;
    }

    return promise;
  }

  /**
   * Executes an authenticated request against Zalo OA or Business (ZNS) APIs.
   */
  async request<T = unknown>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    const token = await this.ensureAccessToken();
    const base =
      options.baseUrl === "business" ? this.businessApiBaseUrl : this.apiBaseUrl;
    const normalizedEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;

    const url = new URL(`${base}${normalizedEndpoint}`);
    if (options.query) {
      for (const [key, value] of Object.entries(options.query)) {
        if (value !== undefined && value !== null) {
          url.searchParams.set(key, String(value));
        }
      }
    }

    const headers: Record<string, string> = {
      access_token: token,
    };

    let body: BodyInit | undefined;
    if (options.formData) {
      body = options.formData;
    } else if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(options.body);
    }

    const response = await this.fetchWithRetry(url.toString(), {
      method: options.method ?? (options.body !== undefined || options.formData ? "POST" : "GET"),
      headers,
      body,
    });

    let payload: ZaloApiResponse<T>;
    try {
      payload = (await response.json()) as ZaloApiResponse<T>;
    } catch {
      throw new ZaloApiError(
        `Invalid JSON response from Zalo API (HTTP ${response.status})`,
        response.status,
        normalizedEndpoint,
        response.status
      );
    }

    if (
      payload.error === ZALO_TOKEN_EXPIRED_CODE &&
      !options._retriedAfterRefresh &&
      this.canRefreshToken()
    ) {
      await this.refreshAccessToken();
      return this.request<T>(endpoint, { ...options, _retriedAfterRefresh: true });
    }

    if (!response.ok || (typeof payload.error === "number" && payload.error !== 0)) {
      throw new ZaloApiError(
        payload.message || `Zalo API error ${payload.error}`,
        typeof payload.error === "number" ? payload.error : response.status,
        normalizedEndpoint,
        response.status
      );
    }

    return (payload.data !== undefined ? payload.data : payload) as T;
  }

  /**
   * Uploads a local file using multipart/form-data.
   */
  async uploadFile<T = unknown>(endpoint: string, filePath: string): Promise<T> {
    const fileBuffer = await readFile(filePath);
    const fileName = basename(filePath);
    const formData = new FormData();
    formData.append("file", new Blob([fileBuffer]), fileName);
    return this.request<T>(endpoint, {
      method: "POST",
      formData,
    });
  }

  private async ensureAccessToken(): Promise<string> {
    if (this.accessToken) {
      return this.accessToken;
    }
    if (this.canRefreshToken()) {
      const refreshed = await this.refreshAccessToken();
      return refreshed.access_token;
    }
    throw new ZaloApiError(
      "Missing ZALO_OA_ACCESS_TOKEN (or OAuth v4 refresh credentials). Configure your environment variables before calling Zalo tools.",
      -1,
      "auth"
    );
  }

  private async fetchWithRetry(url: string, init: RequestInit, maxAttempts = 2): Promise<Response> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const response = await this.fetchWithTimeout(url, init);
        if (response.status >= 500 && attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
          continue;
        }
        return response;
      } catch (err) {
        lastError = err;
        if (attempt < maxAttempts) {
          await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
          continue;
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }

  private async fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.requestTimeoutMs);
    try {
      return await this.fetchImpl(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timeout);
    }
  }
}
