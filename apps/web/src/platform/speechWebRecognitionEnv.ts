import type {
  RecognitionLike,
  RecognitionResultLike,
  WebRecognitionEnvironment,
} from "./speechWebRecognition";

/**
 * Discover window.SpeechRecognition / webkitSpeechRecognition without
 * casts: the constructor and instance are validated from `unknown`
 * field by field, so a lookalike global fails closed to unavailable.
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readResults(event: unknown): readonly RecognitionResultLike[] {
  if (!isRecord(event)) return [];
  const results: unknown = event["results"];
  const resultIndex: unknown = event["resultIndex"];
  if (!isRecord(results) || typeof results["length"] !== "number") return [];
  const from = typeof resultIndex === "number" ? resultIndex : 0;
  const parsed: RecognitionResultLike[] = [];
  for (let index = from; index < results["length"]; index += 1) {
    const result: unknown = results[index];
    if (!isRecord(result)) continue;
    const alternative: unknown = result[0];
    if (!isRecord(alternative) || typeof alternative["transcript"] !== "string") continue;
    parsed.push({ transcript: alternative["transcript"], isFinal: result["isFinal"] === true });
  }
  return parsed;
}

function wrapInstance(instance: Record<string, unknown>): RecognitionLike | null {
  const start: unknown = instance["start"];
  const stop: unknown = instance["stop"];
  if (typeof start !== "function" || typeof stop !== "function") return null;
  const wrapper: RecognitionLike = {
    lang: "",
    continuous: false,
    interimResults: false,
    onresult: null,
    onerror: null,
    onend: null,
    start: () => {
      instance["lang"] = wrapper.lang;
      instance["continuous"] = wrapper.continuous;
      instance["interimResults"] = wrapper.interimResults;
      instance["onresult"] = (event: unknown) => wrapper.onresult?.(readResults(event));
      instance["onerror"] = (event: unknown) => {
        const code =
          isRecord(event) && typeof event["error"] === "string" ? event["error"] : "unknown";
        wrapper.onerror?.(code);
      };
      instance["onend"] = () => wrapper.onend?.();
      Reflect.apply(start, instance, []);
    },
    stop: () => {
      Reflect.apply(stop, instance, []);
    },
  };
  return wrapper;
}

export function browserWebRecognitionEnvironment(root: unknown): WebRecognitionEnvironment {
  return {
    createRecognition: () => {
      if (!isRecord(root)) return null;
      const ctor: unknown = root["SpeechRecognition"] ?? root["webkitSpeechRecognition"];
      if (typeof ctor !== "function") return null;
      try {
        const instance: unknown = Reflect.construct(ctor, []);
        return isRecord(instance) ? wrapInstance(instance) : null;
      } catch {
        return null;
      }
    },
  };
}
