import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { ZaloApiError } from "../client/zalo-client.js";

/**
 * Wraps a tool handler to return structured JSON content and uniform error reporting.
 */
export async function executeTool<T>(fn: () => Promise<T>): Promise<CallToolResult> {
  try {
    const result = await fn();
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(result, null, 2),
        },
      ],
    };
  } catch (error) {
    if (error instanceof ZaloApiError) {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                error: true,
                code: error.code,
                httpStatus: error.httpStatus,
                endpoint: error.endpoint,
                message: error.message,
              },
              null,
              2
            ),
          },
        ],
      };
    }

    const message = error instanceof Error ? error.message : String(error);
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: JSON.stringify({ error: true, message }, null, 2),
        },
      ],
    };
  }
}
