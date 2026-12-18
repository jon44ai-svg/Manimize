import { describe, expect, it } from "vitest";
import { LlmError } from "../types.js";
import { createLlmClient } from "./client.js";
import {
  genericProvider400,
  jsonResponse,
  mockFetch,
  providerWith,
  requestWith,
  responseFormatTypes,
  sceneOkResponse,
} from "./test-support.js";

/** Learned degradation + detailed final errors (docs/PROVIDERS.md). */

describe("learned degradation", () => {
  it("later turns on the same client skip the failing mode", async () => {
    const client = createLlmClient();
    const first = mockFetch((_call, index) =>
      index === 0 ? genericProvider400() : sceneOkResponse(),
    );
    await client.complete(requestWith(providerWith({}), first.fetchFn, []));
    const second = mockFetch(() => sceneOkResponse());
    await client.complete(requestWith(providerWith({}), second.fetchFn, []));
    expect(responseFormatTypes(second.calls)).toEqual(["json_object"]);
    // A different model has learned nothing; neither has a fresh client.
    const otherModel = mockFetch(() => sceneOkResponse());
    await client.complete(requestWith(providerWith({ model: "other" }), otherModel.fetchFn, []));
    expect(responseFormatTypes(otherModel.calls)).toEqual(["json_schema"]);
    const fresh = mockFetch(() => sceneOkResponse());
    await createLlmClient().complete(requestWith(providerWith({}), fresh.fetchFn, []));
    expect(responseFormatTypes(fresh.calls)).toEqual(["json_schema"]);
  });

  it("exhausted ladder surfaces metadata detail with the key redacted", async () => {
    const raw = JSON.stringify({
      error: {
        message:
          "response_format json_schema unsupported for key sk-test-secret " +
          "(Authorization: Bearer other-token-123)",
      },
    });
    const body = {
      error: {
        message: "Provider returned error",
        code: 400,
        metadata: { provider_name: "UpstreamCo", raw },
      },
    };
    const { fetchFn, calls } = mockFetch(() => jsonResponse(body, 400));
    const failure = await createLlmClient()
      .complete(requestWith(providerWith({ name: "OpenRouter" }), fetchFn, []))
      .catch((error: unknown) => error);
    expect(calls).toHaveLength(3);
    expect(failure).toBeInstanceOf(LlmError);
    if (failure instanceof LlmError) {
      expect(failure.message).toContain("OpenRouter returned HTTP 400");
      expect(failure.message).toContain("via UpstreamCo");
      expect(failure.message).toContain("response_format json_schema unsupported");
      expect(failure.message).not.toContain("sk-test-secret");
      expect(failure.message).not.toContain("other-token-123");
      expect(failure.message).toContain("[redacted]");
    }
  });

  it("final failure keeps the most detailed rejection, not the last generic one", async () => {
    const detailed = () =>
      jsonResponse(
        {
          error: {
            message: "Provider returned error",
            metadata: { raw: "upstream: structured outputs are disabled for this model" },
          },
        },
        400,
      );
    const { fetchFn } = mockFetch((_call, index) =>
      index === 0 ? detailed() : genericProvider400(),
    );
    const failure = await createLlmClient()
      .complete(requestWith(providerWith({}), fetchFn, []))
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(LlmError);
    if (failure instanceof LlmError) {
      expect(failure.message).toContain("structured outputs are disabled");
    }
  });
});
