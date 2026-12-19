/**
 * Deterministic mock LLM + decision server for dev, e2e and eval --mock.
 * OpenAI-chat (POST /v1/chat/completions, GET /v1/models), Anthropic
 * (POST /v1/messages) and Jev/System-One (POST /v1/systemone) dialects,
 * streaming SSE and non-streaming, CORS allow-all, no key required.
 * Prompt keywords select the envelope; see scripts/mock-scenes.ts.
 * Models mock-reject-json-schema / mock-reject-structured reproduce an
 * aggregator's generic structured-output 400 (docs/PROVIDERS.md);
 * mock-reasoning-only streams reasoning with no answer text and answers
 * non-streaming (empty-stream retry). OpenRouter-style usage.cost is
 * returned only for `"usage": {"include": true}` requests.
 * Run: bun scripts/mock-llm.ts   (MOCK_PORT, default 8799; MOCK_HOST)
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { anthropicMessages, systemOne } from "./mock-dialects.js";
import { openAiChat } from "./mock-openai.js";
import { isRecord, sendJson, type Json } from "./mock-shared.js";

async function readBody(req: IncomingMessage): Promise<Json> {
  const parts: Buffer[] = [];
  for await (const part of req)
    parts.push(Buffer.isBuffer(part) ? part : Buffer.from(String(part)));
  const parsed: unknown = JSON.parse(Buffer.concat(parts).toString("utf8") || "{}");
  return isRecord(parsed) ? parsed : {};
}

const MODELS = {
  object: "list",
  data: [
    { id: "mock-1", object: "model", owned_by: "manimize-mock" },
    { id: "mock-decision", object: "model", owned_by: "manimize-mock" },
    { id: "mock-reject-json-schema", object: "model", owned_by: "manimize-mock" },
    { id: "mock-reject-structured", object: "model", owned_by: "manimize-mock" },
    { id: "mock-reasoning-only", object: "model", owned_by: "manimize-mock" },
  ],
};

/** Aggregator-style generic 400 for structured-output rejection: the top
 * message names nothing, the detail hides in error.metadata.raw, exactly
 * like OpenRouter (2026-12-19). mock-reject-json-schema rejects only
 * json_schema (client should land on json_object); mock-reject-structured
 * rejects any response_format (client should land on prompt-only). */
function rejectsStructured(body: Json): boolean {
  const format = body["response_format"];
  if (!isRecord(format)) return false;
  if (body["model"] === "mock-reject-structured") return true;
  return body["model"] === "mock-reject-json-schema" && format["type"] === "json_schema";
}

const STRUCTURED_400 = {
  error: {
    message: "Provider returned error",
    code: 400,
    metadata: {
      provider_name: "MockUpstream",
      raw: JSON.stringify({
        error: { message: "response_format is not supported by this model" },
      }),
    },
  },
};

async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
  res.setHeader(
    "access-control-allow-headers",
    req.headers["access-control-request-headers"] ?? "*",
  );
  const path = new URL(req.url ?? "/", "http://mock.local").pathname;
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  if (req.method === "GET" && (path === "/healthz" || path === "/")) {
    sendJson(res, 200, { ok: true, service: "manimize-mock-llm" });
    return;
  }
  if (req.method === "GET" && path === "/v1/models") {
    sendJson(res, 200, MODELS);
    return;
  }
  if (req.method !== "POST") {
    sendJson(res, 404, { error: { message: `unknown route ${path}`, type: "not_found" } });
    return;
  }
  const body = await readBody(req);
  if (path === "/v1/chat/completions" && rejectsStructured(body)) {
    sendJson(res, 400, STRUCTURED_400);
  } else if (path === "/v1/chat/completions") await openAiChat(res, body);
  else if (path === "/v1/messages") await anthropicMessages(res, body);
  else if (path === "/v1/systemone") systemOne(res, body);
  else sendJson(res, 404, { error: { message: `unknown route ${path}`, type: "not_found" } });
}

export interface MockServer {
  readonly port: number;
  close(): Promise<void>;
}

export function startMockServer(port: number, host = "127.0.0.1"): Promise<MockServer> {
  const server = createServer((req, res) => {
    route(req, res).catch((error: unknown) => {
      if (!res.headersSent) {
        sendJson(res, 400, {
          error: {
            message: error instanceof Error ? error.message : "bad request",
            type: "invalid_request",
          },
        });
      } else {
        res.end();
      }
    });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      const address = server.address();
      resolve({
        port: address !== null && typeof address === "object" ? address.port : port,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

const invokedAs = process.argv[1] ?? "";
if (invokedAs.endsWith("mock-llm.ts") || invokedAs.endsWith("mock-llm.js")) {
  const server = await startMockServer(
    Number(process.env["MOCK_PORT"] ?? "8799"),
    process.env["MOCK_HOST"] ?? "127.0.0.1",
  );
  console.log(`mock-llm listening on http://127.0.0.1:${server.port}/v1 (no key required)`);
}
