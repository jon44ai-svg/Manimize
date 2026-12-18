import { describe, expect, it } from "vitest";
import { providerErrorMessage, sanitize } from "./provider-error.js";

const KEY = "sk-test-secret";

describe("providerErrorMessage", () => {
  it("keeps OpenAI code/type/param tags next to the message", () => {
    const body = JSON.stringify({
      error: {
        message: "Invalid schema",
        type: "invalid_request_error",
        param: "response_format",
        code: "invalid_json_schema",
      },
    });
    const message = providerErrorMessage(body, KEY);
    expect(message).toContain("Invalid schema");
    expect(message).toContain("code: invalid_json_schema");
    expect(message).toContain("type: invalid_request_error");
    expect(message).toContain("param: response_format");
  });

  it("unwraps OpenRouter metadata.raw JSON and provider_name", () => {
    const body = JSON.stringify({
      error: {
        message: "Provider returned error",
        code: 400,
        metadata: {
          provider_name: "UpstreamCo",
          raw: JSON.stringify({ error: { message: "Unknown name response_format" } }),
        },
      },
    });
    const message = providerErrorMessage(body, KEY);
    expect(message).toContain("Provider returned error");
    expect(message).toContain("via UpstreamCo: Unknown name response_format");
  });

  it("shows prose raw detail and redacts key, Bearer and x-api-key values", () => {
    const body = JSON.stringify({
      error: {
        message: "Provider returned error",
        metadata: {
          raw: `bad key ${KEY}; Authorization: Bearer tok-1; "x-api-key": "tok-2"`,
        },
      },
    });
    const message = providerErrorMessage(body, KEY);
    expect(message).toContain("bad key [redacted]");
    expect(message).not.toContain(KEY);
    expect(message).not.toContain("tok-1");
    expect(message).not.toContain("tok-2");
  });

  it("handles Gemini status, Anthropic type, string error and bare bodies", () => {
    const gemini = JSON.stringify({
      error: { code: 400, message: "bad payload", status: "INVALID_ARGUMENT" },
    });
    expect(providerErrorMessage(gemini, KEY)).toContain("status: INVALID_ARGUMENT");
    const anthropic = JSON.stringify({
      type: "error",
      error: { type: "invalid_request_error", message: "tools: bad" },
    });
    expect(providerErrorMessage(anthropic, KEY)).toContain("type: invalid_request_error");
    expect(providerErrorMessage(JSON.stringify({ error: "plain string" }), KEY)).toBe(
      "plain string",
    );
    expect(providerErrorMessage("gateway exploded", KEY)).toBe("gateway exploded");
    expect(providerErrorMessage("", KEY)).toBe("no error detail from provider");
    expect(providerErrorMessage(JSON.stringify({ error: { message: "x" } }), null)).toBe("x");
  });

  it("caps composed detail at a sane length", () => {
    const body = JSON.stringify({
      error: { message: "Provider returned error", metadata: { raw: "y".repeat(5000) } },
    });
    expect(providerErrorMessage(body, KEY).length).toBeLessThanOrEqual(600);
    expect(sanitize("z".repeat(5000), null)).toHaveLength(600);
  });
});
