import { describe, expect, it } from "vitest";
import { containsSecret, redactSecrets } from "./redact";
import { createLogStore } from "./store";
import { exportLogsJsonText } from "./transfer";
import { createMemoryBackend } from "../storage/backends";

const SECRETS = [
  "sk-proj-1234567890abcdef1234567890",
  "sk-ant-api03-1234567890abcdef",
  "sk-or-v1-1234567890abcdef1234567890abcdef",
  "ghp_1234567890abcdefghijklmnopqrstuv",
  "AIza1234567890abcdefghijklmnopqrstu",
  "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signaturepart123",
];

describe("redactSecrets", () => {
  it("scrubs provider key shapes", () => {
    for (const secret of SECRETS) {
      const redacted = redactSecrets(`failed with key ${secret} oops`);
      expect(redacted).not.toContain(secret);
      expect(redacted).toContain("[redacted]");
      expect(containsSecret(redacted)).toBe(false);
    }
  });

  it("scrubs Bearer headers, api-key pairs, and credential URL params", () => {
    const text = [
      "Authorization: Bearer abcdef1234567890.token",
      "x-api-key: hunter2hunter2",
      'apiKey="abcdef123456"',
      "POST https://example.com/v1?api_key=abcdef123456&model=x",
      "password: correcthorsebatterystaple",
    ].join("\n");
    const redacted = redactSecrets(text);
    for (const leaked of ["abcdef1234567890", "hunter2hunter2", "abcdef123456", "correcthorse"]) {
      expect(redacted).not.toContain(leaked);
    }
    expect(redacted).toContain("model=x");
    expect(containsSecret(redacted)).toBe(false);
  });

  it("leaves ordinary provider/model text alone", () => {
    const text = "DeepSeek · deepseek-v4.1-flash failed after 4 attempts (28k tokens)";
    expect(redactSecrets(text)).toBe(text);
    expect(containsSecret(text)).toBe(false);
  });
});

describe("secret scan over stored + exported logs", () => {
  it("never persists or exports key material from any field", () => {
    const backend = createMemoryBackend();
    const store = createLogStore({ backend });
    store.append({
      kind: "error",
      message: `401 from provider, key ${SECRETS[0]}`,
      provider: `Bearer abcdef1234567890.token`,
      model: SECRETS[1] ?? "",
      validationErrors: [`x-api-key: ${SECRETS[2]}`],
      autoFixes: [`retried https://x.test/?key=${SECRETS[3]}`],
      degradation: `secret=${SECRETS[4]}`,
    });
    const exported = exportLogsJsonText(store.entries());
    const persisted = backend.getItem("manimize.logs.v1") ?? "";
    for (const secret of SECRETS) {
      expect(exported).not.toContain(secret);
      expect(persisted).not.toContain(secret);
    }
    expect(containsSecret(exported)).toBe(false);
    expect(containsSecret(persisted)).toBe(false);
  });
});
