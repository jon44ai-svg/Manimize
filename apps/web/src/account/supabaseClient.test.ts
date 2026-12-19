import type { FetchFn } from "@manimize/llm";
import { describe, expect, it } from "vitest";
import { createSupabaseBackend } from "./supabaseClient";
import type { AccountSession } from "./types";

const CONFIG = { url: "https://demo.supabase.co", anonKey: "anon-public-key" };
const NOW = 1_700_000_000_000;

interface Captured {
  readonly url: string;
  readonly method: string;
  readonly headers: Record<string, string>;
  readonly body: unknown;
}

function mockFetch(handler: (call: Captured) => { status: number; body: unknown }): {
  fetchFn: FetchFn;
  calls: Captured[];
} {
  const calls: Captured[] = [];
  const fetchFn: FetchFn = (input, init) => {
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((value, name) => {
      headers[name] = value;
    });
    const call: Captured = {
      url: input,
      method: init.method ?? "GET",
      headers,
      body: typeof init.body === "string" ? JSON.parse(init.body) : null,
    };
    calls.push(call);
    const { status, body } = handler(call);
    return Promise.resolve(new Response(body === null ? null : JSON.stringify(body), { status }));
  };
  return { fetchFn, calls };
}

const sessionBody = {
  access_token: "access-1",
  refresh_token: "refresh-1",
  expires_in: 3600,
  user: { id: "user-1", email: "jo@example.com" },
};

const session: AccountSession = {
  accessToken: "access-1",
  refreshToken: "refresh-1",
  expiresAtMs: NOW + 3_600_000,
  userId: "user-1",
  email: "jo@example.com",
};

describe("Supabase backend (mocked fetch)", () => {
  it("sends a magic link via GoTrue OTP with redirect", async () => {
    const { fetchFn, calls } = mockFetch(() => ({ status: 200, body: {} }));
    const backend = createSupabaseBackend(CONFIG, fetchFn, () => NOW);
    await backend.sendMagicLink("jo@example.com", "https://app.example/chat");
    expect(calls[0]?.url).toBe(
      "https://demo.supabase.co/auth/v1/otp?redirect_to=https%3A%2F%2Fapp.example%2Fchat",
    );
    expect(calls[0]?.body).toEqual({ email: "jo@example.com", create_user: true });
    expect(calls[0]?.headers["apikey"]).toBe("anon-public-key");
  });

  it("verifies an email OTP code into a session", async () => {
    const { fetchFn, calls } = mockFetch(() => ({ status: 200, body: sessionBody }));
    const backend = createSupabaseBackend(CONFIG, fetchFn, () => NOW);
    const result = await backend.verifyOtp("jo@example.com", "123456");
    expect(calls[0]?.url).toContain("/auth/v1/verify");
    expect(calls[0]?.body).toEqual({ type: "email", email: "jo@example.com", token: "123456" });
    expect(result).toEqual(session);
  });

  it("completes a magic-link redirect hash via /auth/v1/user", async () => {
    const { fetchFn, calls } = mockFetch(() => ({
      status: 200,
      body: { id: "user-1", email: "jo@example.com" },
    }));
    const backend = createSupabaseBackend(CONFIG, fetchFn, () => NOW);
    const result = await backend.sessionFromRedirect(
      "#access_token=access-1&refresh_token=refresh-1&expires_in=3600&type=magiclink",
    );
    expect(calls[0]?.headers["authorization"]).toBe("Bearer access-1");
    expect(result).toEqual(session);
    expect(await backend.sessionFromRedirect("#/s/sharelink")).toBeNull();
  });

  it("pulls artifact rows and pushes upserts with merge-duplicates", async () => {
    const { fetchFn, calls } = mockFetch((call) =>
      call.method === "GET"
        ? {
            status: 200,
            body: [
              {
                artifact_id: "a",
                kind: "project",
                updated_at: "2026-12-19T01:00:00.000Z",
                deleted_at: "2026-12-19T02:00:00.000Z",
                payload: null,
              },
              {
                artifact_id: "junk",
                kind: "project",
                updated_at: "x",
                deleted_at: null,
                payload: { apiKey: "no" },
              },
            ],
          }
        : { status: 201, body: null },
    );
    const backend = createSupabaseBackend(CONFIG, fetchFn, () => NOW);
    const pulled = await backend.pullArtifacts(session);
    expect(pulled).toHaveLength(1);
    expect(pulled[0]?.deletedAt).toBe("2026-12-19T02:00:00.000Z");

    await backend.pushArtifacts(session, pulled);
    const push = calls[1];
    expect(push?.url).toBe("https://demo.supabase.co/rest/v1/artifacts");
    expect(push?.headers["prefer"]).toContain("merge-duplicates");
    expect(JSON.stringify(push?.body)).toContain('"user_id":"user-1"');
    expect(JSON.stringify(push?.body).toLowerCase()).not.toContain("apikey");
  });

  it("surfaces GoTrue errors honestly", async () => {
    const { fetchFn } = mockFetch(() => ({
      status: 422,
      body: { msg: "Token has expired or is invalid" },
    }));
    const backend = createSupabaseBackend(CONFIG, fetchFn, () => NOW);
    await expect(backend.verifyOtp("jo@example.com", "000000")).rejects.toThrow(/expired/);
  });
});
