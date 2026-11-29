export interface ZaloConfig {
  accessToken?: string;
  refreshToken?: string;
  appId?: string;
  appSecret?: string;
  apiBaseUrl: string;
  businessApiBaseUrl: string;
  oauthBaseUrl: string;
  requestTimeoutMs: number;
}

/**
 * Loads Zalo MCP configuration from environment variables.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): ZaloConfig {
  const timeoutRaw = env.ZALO_REQUEST_TIMEOUT_MS;
  const parsedTimeout = timeoutRaw ? Number.parseInt(timeoutRaw, 10) : 15_000;
  const requestTimeoutMs =
    Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 15_000;

  return {
    accessToken: env.ZALO_OA_ACCESS_TOKEN?.trim() || undefined,
    refreshToken: env.ZALO_OA_REFRESH_TOKEN?.trim() || undefined,
    appId: env.ZALO_APP_ID?.trim() || undefined,
    appSecret: env.ZALO_APP_SECRET?.trim() || undefined,
    apiBaseUrl: (env.ZALO_API_BASE_URL?.trim() || "https://openapi.zalo.me").replace(/\/+$/, ""),
    businessApiBaseUrl: (
      env.ZALO_BUSINESS_API_BASE_URL?.trim() || "https://business.openapi.zalo.me"
    ).replace(/\/+$/, ""),
    oauthBaseUrl: (env.ZALO_OAUTH_BASE_URL?.trim() || "https://oauth.zaloapp.com").replace(
      /\/+$/,
      ""
    ),
    requestTimeoutMs,
  };
}
