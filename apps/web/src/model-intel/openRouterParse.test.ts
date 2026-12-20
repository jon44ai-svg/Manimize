import { describe, expect, it } from "vitest";
import { parseCatalog, parseEndpoints } from "./openRouterParse";

describe("OpenRouter parsing fixtures", () => {
  it("converts per-token string pricing to per-1M", () => {
    const catalog = parseCatalog({
      data: [
        {
          id: "a/b",
          name: "A B",
          context_length: 128_000,
          pricing: {
            prompt: "0.000001",
            completion: "0.000002",
            input_cache_read: "0.0000001",
            internal_reasoning: "0.000003",
          },
          supported_parameters: ["response_format", "temperature"],
          top_provider: { max_completion_tokens: 8_192 },
        },
        { id: "c/d", pricing: {} },
      ],
    });
    expect(catalog[0]?.pricing).toEqual({
      input: 1,
      output: 2,
      cacheRead: 0.1,
      cacheWrite: null,
      reasoning: 3,
    });
    expect(catalog[0]?.structuredSupport).toBe(true);
    expect(catalog[1]?.pricing.input).toBeNull();
    expect(catalog[1]?.structuredSupport).toBeNull();
  });

  it("parses endpoints with tag slug and percentile stats; missing stays null", () => {
    const endpoints = parseEndpoints({
      data: {
        endpoints: [
          {
            name: "DeepInfra | a/b",
            provider_name: "DeepInfra",
            tag: "deepinfra/turbo",
            pricing: { prompt: "0.0000005", completion: "0.000001" },
            quantization: "fp8",
            status: 0,
            uptime_last_30m: 99.5,
            latency_last_30m: { p50: 250, p75: 350, p90: 480, p99: 850 },
            throughput_last_30m: { p50: 45.2, p75: 38.5, p90: 28.3, p99: 15.1 },
          },
          { provider_name: "Novita", pricing: {} },
        ],
      },
    });
    expect(endpoints[0]?.slug).toBe("deepinfra/turbo");
    expect(endpoints[0]?.latencyMs?.p50).toBe(250);
    expect(endpoints[0]?.throughputTokPerSec?.p50).toBe(45.2);
    expect(endpoints[1]?.slug).toBe("novita");
    expect(endpoints[1]?.latencyMs).toBeNull();
    expect(endpoints[1]?.uptimeLast30m).toBeNull();
  });
});
