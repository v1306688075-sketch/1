import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  MOOD_NOTE_CACHE_KEY,
  readDailySummaryCache,
  readMoodNoteCache,
  writeDailySummaryCache,
  writeMoodNoteCache,
} from "@/shared/fallback";
import type {
  CompanionStreamEvent,
  DailySummaryResponse,
  MoodNoteResponse,
  ReleaseStepStreamEvent,
  RootInsightApiResponse,
} from "@/shared/response-types";
import {
  classifyGeminiError,
  getGeminiApiKey,
  isValidGeminiApiKey,
  scrubSecrets,
} from "@/server/gemini";

const mockGenerateContent = vi.fn();
const mockGenerateContentStream = vi.fn();

vi.mock("@google/genai", () => {
  return {
    GoogleGenAI: vi.fn().mockImplementation(function GoogleGenAIMock() {
      return {
        models: {
          generateContent: mockGenerateContent,
          generateContentStream: mockGenerateContentStream,
        },
      };
    }),
  };
});

import { Route as MoodNoteRoute } from "@/routes/api/mood-note";
import { Route as DailySummaryRoute } from "@/routes/api/daily-summary";
import { Route as RootInsightRoute } from "@/routes/api/root-insight";
import { Route as ReleaseStepRoute } from "@/routes/api/release-step";
import { Route as CompanionChatRoute } from "@/routes/api/companion-chat";

type PostRouteHandler = (ctx: { request: Request }) => Promise<Response>;

function getPostHandler(route: unknown): PostRouteHandler {
  const options = (
    route as {
      options?: { server?: { handlers?: { POST?: PostRouteHandler } } };
    }
  ).options;
  const handler = options?.server?.handlers?.POST;
  if (!handler) {
    throw new Error("POST handler missing on route");
  }
  return handler;
}

function makeJsonRequest(
  url: string,
  body: unknown,
  cfEnv?: Record<string, unknown>,
  extraHeaders?: Record<string, string>,
): Request {
  const req = new Request(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(extraHeaders ?? {}),
    },
    body: JSON.stringify(body),
  });
  if (cfEnv) {
    (
      req as Request & {
        runtime?: { name: string; cloudflare: { env: Record<string, unknown> } };
      }
    ).runtime = {
      name: "cloudflare",
      cloudflare: { env: cfEnv },
    };
  }
  return req;
}

async function readSseEvents<T>(res: Response): Promise<T[]> {
  const text = await res.text();
  return text
    .split("\n\n")
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.startsWith("data:"))
    .map((chunk) => JSON.parse(chunk.replace(/^data:\s*/, "")) as T);
}

describe("Phase 1-5 AI Security Hardening & Cache Reliability", () => {
  const originalKey = process.env["GEMINI_API_KEY"];
  const originalTimeout = process.env["GEMINI_TIMEOUT_MS"];

  beforeEach(() => {
    localStorage.clear();
    mockGenerateContent.mockReset();
    mockGenerateContentStream.mockReset();
    delete process.env["GEMINI_API_KEY"];
    delete process.env["GEMINI_TIMEOUT_MS"];
    delete (globalThis as { __env__?: unknown }).__env__;
  });

  afterEach(() => {
    if (originalKey !== undefined) process.env["GEMINI_API_KEY"] = originalKey;
    else delete process.env["GEMINI_API_KEY"];

    if (originalTimeout !== undefined) process.env["GEMINI_TIMEOUT_MS"] = originalTimeout;
    else delete process.env["GEMINI_TIMEOUT_MS"];

    delete (globalThis as { __env__?: unknown }).__env__;
    vi.restoreAllMocks();
  });

  describe("Environment key resolution (Cloudflare runtime bindings & local env)", () => {
    it("rejects empty and placeholder API keys", () => {
      expect(isValidGeminiApiKey(undefined)).toBe(false);
      expect(isValidGeminiApiKey("")).toBe(false);
      expect(isValidGeminiApiKey("MY_GEMINI_API_KEY")).toBe(false);
      expect(isValidGeminiApiKey("YOUR_API_KEY_HERE")).toBe(false);
      expect(isValidGeminiApiKey("some_placeholder_value")).toBe(false);
      expect(isValidGeminiApiKey("valid-test-key-123")).toBe(true);
    });

    it("reads GEMINI_API_KEY from Cloudflare request runtime env without fs or hardcoded fallback", () => {
      const reqWithoutKey = makeJsonRequest("http://localhost/api/mood-note", {});
      expect(getGeminiApiKey(reqWithoutKey)).toBeUndefined();

      const reqWithCfEnv = makeJsonRequest(
        "http://localhost/api/mood-note",
        {},
        { GEMINI_API_KEY: "cf-worker-binding-secret" },
      );
      expect(getGeminiApiKey(reqWithCfEnv)).toBe("cf-worker-binding-secret");

      (globalThis as { __env__?: Record<string, unknown> }).__env__ = {
        GEMINI_API_KEY: "nitro-global-env-secret",
      };
      expect(getGeminiApiKey(reqWithoutKey)).toBe("nitro-global-env-secret");
    });

    it("scrubs sensitive key tokens from logged strings", () => {
      const scrubbed = scrubSecrets(
        "Error with key=AIzaSyDummySecret1234567890 and AQ.Ab8DummyTokenXYZ12345 and Bearer secret-tok",
      );
      expect(scrubbed).not.toContain("AIzaSyDummySecret");
      expect(scrubbed).not.toContain("AQ.Ab8DummyToken");
      expect(scrubbed).not.toContain("secret-tok");
    });
  });

  describe("Test 1: Normal AI responses (mocked Gemini SDK)", () => {
    it("returns source='ai' and fallback=false for mood-note, daily-summary, root-insight, release-step, and companion-chat", async () => {
      process.env["GEMINI_API_KEY"] = "test-valid-key";

      mockGenerateContent.mockResolvedValueOnce({
        text: "Today feels a little softer; maybe pour yourself a cup of warm water.",
      });
      const moodRes = await getPostHandler(MoodNoteRoute)({
        request: makeJsonRequest("http://localhost/api/mood-note", {
          today: "平静",
          recent: [{ daysAgo: 1, mood: "疲惫" }],
          language: "en",
        }),
      });
      const moodJson = (await moodRes.json()) as MoodNoteResponse;
      expect(moodRes.status).toBe(200);
      expect(moodJson.source).toBe("ai");
      expect(moodJson.fallback).toBe(false);
      expect(moodJson.errorType).toBeUndefined();
      expect(moodJson.note).toContain("softer");

      mockGenerateContent.mockResolvedValueOnce({
        text: "You paused gently for yourself today, and every small breath counts.",
      });
      const summaryRes = await getPostHandler(DailySummaryRoute)({
        request: makeJsonRequest("http://localhost/api/daily-summary", {
          moodName: "平静",
          releaseCount: 1,
          language: "en",
        }),
      });
      const summaryJson = (await summaryRes.json()) as DailySummaryResponse;
      expect(summaryRes.status).toBe(200);
      expect(summaryJson.source).toBe("ai");
      expect(summaryJson.fallback).toBe(false);
      expect(summaryJson.summary).toContain("paused gently");

      mockGenerateContent.mockResolvedValueOnce({
        text: JSON.stringify({
          heard: "You carried a lot today.",
          maybe: "Perhaps you needed a quiet moment.",
          exits: [
            { title: "Breathe", text: "Take 3 slow breaths.", target: "release" },
            { title: "Talk", text: "Chat with Mellow.", target: "companion:Hi" },
            { title: "Write", text: "Write a line.", target: "future-letter" },
          ],
          closing: "Be gentle with yourself tonight.",
        }),
      });
      const insightRes = await getPostHandler(RootInsightRoute)({
        request: makeJsonRequest("http://localhost/api/root-insight", {
          selectedTags: ["疲惫"],
          userText: "Today was heavy",
          language: "en",
        }),
      });
      const insightJson = (await insightRes.json()) as RootInsightApiResponse;
      expect(insightRes.status).toBe(200);
      expect(insightJson.source).toBe("ai");
      expect(insightJson.fallback).toBe(false);
      expect(insightJson.heard).toBe("You carried a lot today.");

      mockGenerateContentStream.mockImplementationOnce(async function* () {
        yield { text: "Take one soft breath with me." };
      });
      const releaseRes = await getPostHandler(ReleaseStepRoute)({
        request: makeJsonRequest(
          "http://localhost/api/release-step",
          { stage: 1, language: "en" },
          undefined,
          { "x-forwarded-for": "test-normal-release" },
        ),
      });
      const releaseEvents = await readSseEvents<ReleaseStepStreamEvent>(releaseRes);
      const releaseDone = releaseEvents.find((e) => e.type === "done");
      expect(releaseDone).toEqual({
        type: "done",
        crisis: false,
        source: "ai",
        fallback: false,
      });

      mockGenerateContentStream.mockImplementationOnce(async function* () {
        yield { text: "I'm right here listening with you." };
      });
      const chatRes = await getPostHandler(CompanionChatRoute)({
        request: makeJsonRequest("http://localhost/api/companion-chat", {
          message: "I feel overwhelmed right now",
          language: "en",
          history: [],
        }),
      });
      const chatEvents = await readSseEvents<CompanionStreamEvent>(chatRes);
      const chatDone = chatEvents.find((e) => e.type === "done");
      expect(chatDone).toEqual({
        type: "done",
        crisis: false,
        source: "ai",
        fallback: false,
      });
    });
  });

  describe("Test 2: 402 Quota exhaustion handling & secret/PII-safe logging", () => {
    it("marks fallback=true with errorType='quota_exhausted', scrubs keys, and never logs user diary text", async () => {
      process.env["GEMINI_API_KEY"] = "AQ.SecretLeakCheck999999999";
      const secretDiaryText = "PRIVATE_DIARY_CONTENT_DO_NOT_LOG_12345";
      const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const quotaErr = Object.assign(
        new Error(
          "RESOURCE_EXHAUSTED: Your prepayment credits are depleted for key=AQ.SecretLeakCheck999999999",
        ),
        { status: 402 },
      );

      mockGenerateContent.mockRejectedValue(quotaErr);
      mockGenerateContentStream.mockRejectedValue(quotaErr);

      const moodRes = await getPostHandler(MoodNoteRoute)({
        request: makeJsonRequest("http://localhost/api/mood-note", {
          today: "疲惫",
          recent: [{ daysAgo: 1, mood: "疲惫" }],
          language: "zh-CN",
        }),
      });
      const moodJson = (await moodRes.json()) as MoodNoteResponse;
      expect(moodJson.fallback).toBe(true);
      expect(moodJson.source).toBe("fallback");
      expect(moodJson.errorType).toBe("quota_exhausted");

      const summaryRes = await getPostHandler(DailySummaryRoute)({
        request: makeJsonRequest("http://localhost/api/daily-summary", {
          moodName: "疲惫",
          language: "zh-CN",
        }),
      });
      const summaryJson = (await summaryRes.json()) as DailySummaryResponse;
      expect(summaryJson.fallback).toBe(true);
      expect(summaryJson.source).toBe("fallback");
      expect(summaryJson.errorType).toBe("quota_exhausted");

      const insightRes = await getPostHandler(RootInsightRoute)({
        request: makeJsonRequest("http://localhost/api/root-insight", {
          selectedTags: ["疲惫"],
          userText: secretDiaryText,
          language: "zh-CN",
        }),
      });
      const insightJson = (await insightRes.json()) as RootInsightApiResponse;
      expect(insightJson.fallback).toBe(true);
      expect(insightJson.source).toBe("fallback");
      expect(insightJson.errorType).toBe("quota_exhausted");

      const releaseRes = await getPostHandler(ReleaseStepRoute)({
        request: makeJsonRequest(
          "http://localhost/api/release-step",
          { stage: 2, lastUserInput: secretDiaryText, language: "zh-CN" },
          undefined,
          { "x-forwarded-for": "test-402-release" },
        ),
      });
      const releaseEvents = await readSseEvents<ReleaseStepStreamEvent>(releaseRes);
      expect(releaseEvents.find((e) => e.type === "done")).toMatchObject({
        type: "done",
        fallback: true,
        source: "fallback",
        errorType: "quota_exhausted",
      });

      const chatRes = await getPostHandler(CompanionChatRoute)({
        request: makeJsonRequest("http://localhost/api/companion-chat", {
          message: secretDiaryText,
          language: "zh-CN",
        }),
      });
      const chatEvents = await readSseEvents<CompanionStreamEvent>(chatRes);
      const chatError = chatEvents.find((e) => e.type === "error");
      expect(chatError).toMatchObject({
        type: "error",
        source: "error",
        fallback: true,
        errorType: "quota_exhausted",
      });

      // Verify logs never leak API keys or diary text
      const serializedLogs = JSON.stringify(errSpy.mock.calls);
      expect(serializedLogs).toContain("quota_exhausted");
      expect(serializedLogs).not.toContain("SecretLeakCheck999999999");
      expect(serializedLogs).not.toContain(secretDiaryText);
    });
  });

  describe("Test 3: Missing GEMINI_API_KEY handling", () => {
    it("logs 'missing GEMINI_API_KEY' and degrades safely across all 5 endpoints", async () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

      const moodRes = await getPostHandler(MoodNoteRoute)({
        request: makeJsonRequest("http://localhost/api/mood-note", {
          today: "平静",
          recent: [{ daysAgo: 1, mood: "平静" }],
          language: "en",
        }),
      });
      expect(await moodRes.json()).toMatchObject({
        source: "fallback",
        fallback: true,
        errorType: "missing_api_key",
      });

      const summaryRes = await getPostHandler(DailySummaryRoute)({
        request: makeJsonRequest("http://localhost/api/daily-summary", {
          moodName: "平静",
          language: "en",
        }),
      });
      expect(await summaryRes.json()).toMatchObject({
        source: "fallback",
        fallback: true,
        errorType: "missing_api_key",
      });

      const insightRes = await getPostHandler(RootInsightRoute)({
        request: makeJsonRequest("http://localhost/api/root-insight", {
          selectedTags: ["孤独"],
          language: "en",
        }),
      });
      expect(await insightRes.json()).toMatchObject({
        source: "fallback",
        fallback: true,
        errorType: "missing_api_key",
      });

      const releaseRes = await getPostHandler(ReleaseStepRoute)({
        request: makeJsonRequest(
          "http://localhost/api/release-step",
          { stage: 1, language: "en" },
          undefined,
          { "x-forwarded-for": "test-missing-key-release" },
        ),
      });
      const releaseEvents = await readSseEvents<ReleaseStepStreamEvent>(releaseRes);
      expect(releaseEvents.find((e) => e.type === "done")).toMatchObject({
        type: "done",
        source: "fallback",
        fallback: true,
        errorType: "missing_api_key",
      });

      const chatRes = await getPostHandler(CompanionChatRoute)({
        request: makeJsonRequest("http://localhost/api/companion-chat", {
          message: "Hello",
          language: "en",
        }),
      });
      const chatEvents = await readSseEvents<CompanionStreamEvent>(chatRes);
      expect(chatEvents.find((e) => e.type === "done")).toMatchObject({
        type: "done",
        source: "fallback",
        fallback: true,
        errorType: "missing_api_key",
      });

      const warnText = warnSpy.mock.calls.map((c) => String(c[0])).join("\n");
      expect(warnText).toContain("missing GEMINI_API_KEY");
    });
  });

  describe("Test 4: Timeout handling", () => {
    it("aborts slow Gemini requests and returns errorType='timeout'", async () => {
      process.env["GEMINI_API_KEY"] = "test-valid-key";
      process.env["GEMINI_TIMEOUT_MS"] = "25";
      vi.spyOn(console, "error").mockImplementation(() => {});

      mockGenerateContent.mockImplementation(
        () => new Promise(() => {}), // never resolves
      );

      const moodRes = await getPostHandler(MoodNoteRoute)({
        request: makeJsonRequest("http://localhost/api/mood-note", {
          today: "平静",
          recent: [{ daysAgo: 1, mood: "平静" }],
          language: "en",
        }),
      });
      const moodJson = (await moodRes.json()) as MoodNoteResponse;
      expect(moodJson.fallback).toBe(true);
      expect(moodJson.source).toBe("fallback");
      expect(moodJson.errorType).toBe("timeout");

      const errClassified = classifyGeminiError(new DOMException("Aborted", "AbortError"));
      expect(errClassified.errorType).toBe("timeout");
    });
  });

  describe("Test 5: root-insight.ts JSON parse & schema error logging", () => {
    it("logs JSON.parse failures cleanly without user diary text and returns invalid_response fallback", async () => {
      process.env["GEMINI_API_KEY"] = "test-valid-key";
      const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const privateText = "VERY_SENSITIVE_USER_DIARY_ENTRY";

      mockGenerateContent.mockResolvedValueOnce({
        text: "Here is some broken non-json { output",
      });

      const res1 = await getPostHandler(RootInsightRoute)({
        request: makeJsonRequest("http://localhost/api/root-insight", {
          selectedTags: ["压力"],
          userText: privateText,
          language: "zh-CN",
        }),
      });
      const json1 = (await res1.json()) as RootInsightApiResponse;
      expect(json1.fallback).toBe(true);
      expect(json1.source).toBe("fallback");
      expect(json1.errorType).toBe("invalid_response");
      expect(json1.exits.length).toBe(3);

      // Invalid JSON structure (missing exits)
      mockGenerateContent.mockResolvedValueOnce({
        text: JSON.stringify({ heard: "ok", maybe: "ok", exits: [], closing: "ok" }),
      });

      const res2 = await getPostHandler(RootInsightRoute)({
        request: makeJsonRequest("http://localhost/api/root-insight", {
          selectedTags: ["压力"],
          userText: privateText,
          language: "zh-CN",
        }),
      });
      const json2 = (await res2.json()) as RootInsightApiResponse;
      expect(json2.fallback).toBe(true);
      expect(json2.errorType).toBe("invalid_response");

      const logOutput = JSON.stringify(errSpy.mock.calls);
      expect(logOutput).toContain("JSON.parse failed");
      expect(logOutput).toContain("Invalid JSON structure");
      expect(logOutput).not.toContain(privateText);
    });
  });

  describe("Test 6: Frontend cache protection & legacy fallback eviction on quota recovery", () => {
    it("never caches fallback responses, evicts legacy fallback strings, and caches real AI responses once recovered", () => {
      // 1. Refuse to cache fallback responses
      expect(
        writeMoodNoteCache(localStorage, "2026-11-25_平静_zh-CN", {
          note: "不管今天怎样，你能停下来看看自己，就已经很温柔了。",
          source: "fallback",
          fallback: true,
          errorType: "quota_exhausted",
        }),
      ).toBe(false);
      expect(localStorage.getItem(MOOD_NOTE_CACHE_KEY)).toBeNull();

      expect(
        writeDailySummaryCache(localStorage, "mellow-summary-2026-11-25-zh-CN", {
          summary: "今天你愿意停下来看看自己，这份温柔很有力量。",
          source: "fallback",
          fallback: true,
          errorType: "quota_exhausted",
        }),
      ).toBe(false);
      expect(localStorage.getItem("mellow-summary-2026-11-25-zh-CN")).toBeNull();

      // 2. Evict legacy plain-string fallback caches left behind before the fix
      localStorage.setItem(
        MOOD_NOTE_CACHE_KEY,
        JSON.stringify({
          "2026-11-25_疲惫_zh-CN": "这几天你有点疲惫，今晚要不要早一点休息？",
        }),
      );
      expect(readMoodNoteCache(localStorage, "2026-11-25_疲惫_zh-CN")).toBeNull();

      localStorage.setItem(
        "mellow-summary-2026-11-25-zh-CN",
        "今天你愿意停下来看看自己，这份温柔很有力量。",
      );
      expect(readDailySummaryCache(localStorage, "mellow-summary-2026-11-25-zh-CN")).toBeNull();
      expect(localStorage.getItem("mellow-summary-2026-11-25-zh-CN")).toBeNull();

      // 3. After quota recovery, real AI output IS cached and returned on subsequent reads
      expect(
        writeMoodNoteCache(localStorage, "2026-11-25_疲惫_zh-CN", {
          note: "今天累了一整天，允许自己早点靠岸休息吧。",
          source: "ai",
          fallback: false,
        }),
      ).toBe(true);
      expect(readMoodNoteCache(localStorage, "2026-11-25_疲惫_zh-CN")).toBe(
        "今天累了一整天，允许自己早点靠岸休息吧。",
      );

      expect(
        writeDailySummaryCache(localStorage, "mellow-summary-2026-11-25-zh-CN", {
          summary: "谢谢你今天愿意在忙碌里给自己留出几分钟呼吸。",
          source: "ai",
          fallback: false,
        }),
      ).toBe(true);
      expect(readDailySummaryCache(localStorage, "mellow-summary-2026-11-25-zh-CN")).toBe(
        "谢谢你今天愿意在忙碌里给自己留出几分钟呼吸。",
      );
    });
  });
});
