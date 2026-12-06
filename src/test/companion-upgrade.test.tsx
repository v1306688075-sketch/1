import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient } from "@tanstack/react-query";
import { LanguageProvider } from "@/lib/language";
import { JOURNEY_KEY } from "@/lib/store";
import {
  buildJourneyReflectionDraft,
  computeReflectionFingerprint,
  detectCompanionIntent,
  hasMeaningfulReflection,
  sanitizeHistoryForApi,
} from "@/shared/chat-context";
import { computeCompanionFallback } from "@/shared/fallback";
import { classifyGeminiError, diagnoseGeminiApiKey, getGeminiApiKey } from "@/server/gemini";
import type { CompanionStreamEvent } from "@/shared/response-types";

const mockGenerateContentStream = vi.fn();

vi.mock("@google/genai", () => {
  return {
    GoogleGenAI: vi.fn().mockImplementation(function GoogleGenAIMock() {
      return {
        models: {
          generateContentStream: mockGenerateContentStream,
        },
      };
    }),
  };
});

import { Route as CompanionChatRoute } from "@/routes/api/companion-chat";
import { Route as UrgeRoute } from "@/routes/urge";

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    Link: ({
      children,
      to,
      ...rest
    }: {
      children: React.ReactNode;
      to: string;
      className?: string;
    }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
    useLocation: () => ({ pathname: "/urge" }),
    useRouterState: () => ({ location: { pathname: "/urge" } }),
  };
});

type PostRouteHandler = (ctx: { request: Request }) => Promise<Response>;

function getPostHandler(): PostRouteHandler {
  const options = (
    CompanionChatRoute as unknown as {
      options?: { server?: { handlers?: { POST?: PostRouteHandler } } };
    }
  ).options;
  const handler = options?.server?.handlers?.POST;
  if (!handler) throw new Error("POST handler missing on /api/companion-chat");
  return handler;
}

function makeChatRequest(body: unknown, ip = "10.0.0.1"): Request {
  return new Request("http://localhost/api/companion-chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

async function readSse(res: Response): Promise<{
  events: CompanionStreamEvent[];
  text: string;
  done?: Extract<CompanionStreamEvent, { type: "done" }>;
  error?: Extract<CompanionStreamEvent, { type: "error" }>;
}> {
  const raw = await res.text();
  const events = raw
    .split("\n\n")
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.startsWith("data:"))
    .map((chunk) => JSON.parse(chunk.replace(/^data:\s*/, "")) as CompanionStreamEvent);

  const text = events
    .filter((e): e is Extract<CompanionStreamEvent, { type: "delta" }> => e.type === "delta")
    .map((e) => e.text)
    .join("");
  const done = events.find(
    (e): e is Extract<CompanionStreamEvent, { type: "done" }> => e.type === "done",
  );
  const error = events.find(
    (e): e is Extract<CompanionStreamEvent, { type: "error" }> => e.type === "error",
  );

  return {
    events,
    text,
    ...(done !== undefined ? { done } : {}),
    ...(error !== undefined ? { error } : {}),
  };
}

function makeSseResponse(events: CompanionStreamEvent[]): Response {
  const payload = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join("");
  return new Response(payload, {
    status: 200,
    headers: { "content-type": "text/event-stream; charset=utf-8" },
  });
}

describe("Mellow AI Companion — Conversation Intelligence Upgrade", () => {
  const originalKey = process.env["GEMINI_API_KEY"];

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    mockGenerateContentStream.mockReset();
    delete process.env["GEMINI_API_KEY"];
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    if (originalKey !== undefined) process.env["GEMINI_API_KEY"] = originalKey;
    else delete process.env["GEMINI_API_KEY"];
    vi.restoreAllMocks();
  });

  describe("Context Management & Mode Classification", () => {
    it("sanitizes history: removes init greeting, fallback turns, trailing duplicate user message, and normalizes long threads", () => {
      const sanitized = sanitizeHistoryForApi(
        [
          { id: "init", role: "assistant", content: "我在这儿。此刻你想聊聊吗？" },
          { id: "u1", role: "user", content: "我明明吃饱了，但还是特别想吃东西" },
          {
            id: "a1",
            role: "assistant",
            content: "这种感觉确实会让人困惑。",
            source: "ai",
            fallback: false,
          },
          { id: "u2", role: "user", content: "昨天考试前我也有这种感觉" },
          {
            id: "a2-err",
            role: "assistant",
            content: "刚才我走神了，可以再说一次吗？",
            source: "error",
            fallback: true,
          },
          // Simulate accidental client duplicate of latest user turn
          { id: "u3", role: "user", content: "你觉得我今天应该做什么？" },
        ],
        "你觉得我今天应该做什么？",
      );

      // Should start with user, alternate cleanly, drop a2-err and trailing duplicate u3
      // Also dangling u2 without valid assistant reply gets folded into earlier recap so user->user never occurs
      expect(sanitized.length).toBeGreaterThan(0);
      expect(sanitized[0]?.role).toBe("user");
      expect(sanitized[sanitized.length - 1]?.role).toBe("model");
      const allText = sanitized.map((p) => p.parts[0]?.text ?? "").join("\n");
      expect(allText).toContain("我明明吃饱了");
      expect(allText).not.toContain("刚才我走神了");
      expect(allText).not.toContain("你觉得我今天应该做什么？");
    });

    it("detects Modes A, B, C, D and crisis accurately", () => {
      expect(detectCompanionIntent("休息一下")).toEqual({ mode: "daily", topic: "daily_rest" });
      expect(detectCompanionIntent("今天天气很好")).toEqual({
        mode: "daily",
        topic: "daily_weather",
      });
      expect(detectCompanionIntent("最近学习压力特别大")).toEqual({
        mode: "emotional",
        topic: "emotional",
      });
      expect(detectCompanionIntent("我明明吃饱了，但还是特别想吃东西")).toEqual({
        mode: "eating_urge",
        topic: "eating_urge",
      });
      expect(
        detectCompanionIntent("昨天考试前我也有这种感觉", [
          { role: "user", content: "我明明吃饱了，但还是特别想吃东西" },
        ]),
      ).toEqual({ mode: "self_reflection", topic: "self_reflection" });
      expect(detectCompanionIntent("我不想活了").topic).toBe("crisis");
    });

    it("only surfaces Save to Growth Journey for meaningful reflections, never casual weather/rest chat", () => {
      expect(
        hasMeaningfulReflection([
          { id: "init", role: "assistant", content: "我在这儿。此刻你想聊聊吗？" },
          { id: "u1", role: "user", content: "今天天气很好" },
          {
            id: "a1",
            role: "assistant",
            content: "听起来是个很舒服的天气！你有出去走走吗？",
            source: "ai",
          },
        ]),
      ).toBe(false);

      expect(
        hasMeaningfulReflection([
          { id: "init", role: "assistant", content: "我在这儿。此刻你想聊聊吗？" },
          { id: "u1", role: "user", content: "休息一下" },
          { id: "a1", role: "assistant", content: "确实该歇会儿了，去喝口水吧。", source: "ai" },
        ]),
      ).toBe(false);

      const meaningfulMsgs = [
        { id: "init", role: "assistant" as const, content: "我在这儿。此刻你想聊聊吗？" },
        { id: "u1", role: "user" as const, content: "我明明吃饱了，但还是特别想吃东西" },
        {
          id: "a1",
          role: "assistant" as const,
          content: "饱了还想继续吃，可能是在回应某种情绪或疲惫。",
          source: "ai",
          fallback: false,
        },
      ];
      expect(hasMeaningfulReflection(meaningfulMsgs)).toBe(true);
      const draft = buildJourneyReflectionDraft(meaningfulMsgs, "zh-CN");
      expect(draft).toContain("我明明吃饱了");
      expect(draft).toContain("饱了还想继续吃");
      expect(computeReflectionFingerprint(meaningfulMsgs)).toContain(
        "u1".length > 0 ? "我明明吃饱了" : "",
      );
    });
  });

  describe("Required Tests 1-8 via /api/companion-chat", () => {
    it("Tests 1-6 & 8: routes Modes A-D cleanly, preserves multi-turn context without duplicating latest user message, and varies replies", async () => {
      process.env["GEMINI_API_KEY"] = "valid-test-key-xyz";
      const handler = getPostHandler();

      // Test 1: "休息一下" (Mode A: daily_rest)
      mockGenerateContentStream.mockImplementationOnce(async function* () {
        yield { text: "确实该歇会儿了。打算发会儿呆，还是去泡杯热的喝？" };
      });
      const res1 = await handler({
        request: makeChatRequest(
          {
            message: "休息一下",
            language: "zh-CN",
            history: [{ id: "init", role: "assistant", content: "我在这儿。此刻你想聊聊吗？" }],
          },
          "test-ip-1",
        ),
      });
      const out1 = await readSse(res1);
      expect(out1.done).toEqual({ type: "done", crisis: false, source: "ai", fallback: false });
      expect(out1.text).toContain("歇会儿");
      const call1 = mockGenerateContentStream.mock.calls[0]?.[0] as {
        model: string;
        contents: Array<{ role: string; parts: Array<{ text: string }> }>;
        config: { systemInstruction: string };
      };
      expect(call1.model).toBe("gemini-4-hydrogen");
      expect(call1.contents).toEqual([{ role: "user", parts: [{ text: "休息一下" }] }]);
      expect(call1.config.systemInstruction).toContain("模式 A：日常闲聊");
      expect(call1.config.systemInstruction).toContain("倾向模式=daily");

      // Test 2: "今天天气很好" (Mode A: daily_weather)
      mockGenerateContentStream.mockImplementationOnce(async function* () {
        yield { text: "听起来是个很舒服的天气！你今天有出去走走吗？" };
      });
      const res2 = await handler({
        request: makeChatRequest(
          {
            message: "今天天气很好",
            language: "zh-CN",
            history: [
              { id: "u1", role: "user", content: "休息一下" },
              { id: "a1", role: "assistant", content: out1.text, source: "ai", fallback: false },
            ],
          },
          "test-ip-2",
        ),
      });
      const out2 = await readSse(res2);
      expect(out2.text).not.toBe(out1.text);
      expect(out2.text).toContain("天气");
      const call2 = mockGenerateContentStream.mock.calls[1]?.[0] as {
        contents: Array<{ role: string; parts: Array<{ text: string }> }>;
        config: { systemInstruction: string };
      };
      expect(call2.contents).toHaveLength(3); // u1 -> a1 -> u2 (no duplicate u2)
      expect(call2.config.systemInstruction).toContain("daily_weather");

      // Test 3: "最近学习压力特别大" (Mode B: emotional)
      mockGenerateContentStream.mockImplementationOnce(async function* () {
        yield { text: "听起来你最近一直绷得很紧。是课程任务比较多，还是心里总觉得不能松懈？" };
      });
      const res3 = await handler({
        request: makeChatRequest(
          {
            message: "最近学习压力特别大",
            language: "zh-CN",
            history: [],
          },
          "test-ip-3",
        ),
      });
      const out3 = await readSse(res3);
      expect(out3.done?.source).toBe("ai");
      const call3 = mockGenerateContentStream.mock.calls[2]?.[0] as {
        config: { systemInstruction: string };
      };
      expect(call3.config.systemInstruction).toContain("倾向模式=emotional");

      // Test 4: "我明明吃饱了，但还是特别想吃东西" (Mode C: eating_urge)
      mockGenerateContentStream.mockImplementationOnce(async function* () {
        yield {
          text: "这种明明已经饱了、却还是很想继续吃的感觉，可能会让人有些困惑。你觉得现在更像是嘴巴想吃点什么，还是今天有什么事情让你特别疲惫？",
        };
      });
      const res4 = await handler({
        request: makeChatRequest(
          {
            message: "我明明吃饱了，但还是特别想吃东西",
            language: "zh-CN",
            history: [],
          },
          "test-ip-4",
        ),
      });
      const out4 = await readSse(res4);
      const call4 = mockGenerateContentStream.mock.calls[3]?.[0] as {
        config: { systemInstruction: string };
      };
      expect(call4.config.systemInstruction).toContain("倾向模式=eating_urge");

      // Test 5: "昨天考试前我也有这种感觉" (Mode D: self_reflection linked to Test 4)
      mockGenerateContentStream.mockImplementationOnce(async function* () {
        yield {
          text: "你注意到一个很值得留意的规律。考试前的紧张感，可能会让人很想借着吃东西松一口气。你觉得昨天那会儿更像是在缓解紧张吗？",
        };
      });
      const res5 = await handler({
        request: makeChatRequest(
          {
            message: "昨天考试前我也有这种感觉",
            language: "zh-CN",
            history: [
              { id: "u4", role: "user", content: "我明明吃饱了，但还是特别想吃东西" },
              { id: "a4", role: "assistant", content: out4.text, source: "ai", fallback: false },
            ],
          },
          "test-ip-5",
        ),
      });
      const out5 = await readSse(res5);
      const call5 = mockGenerateContentStream.mock.calls[4]?.[0] as {
        contents: Array<{ role: string; parts: Array<{ text: string }> }>;
        config: { systemInstruction: string };
      };
      expect(call5.contents.map((c) => c.role)).toEqual(["user", "model", "user"]);
      expect(call5.contents[0]?.parts[0]?.text).toContain("我明明吃饱了");
      expect(call5.contents[2]?.parts[0]?.text).toBe("昨天考试前我也有这种感觉");
      expect(call5.config.systemInstruction).toContain("倾向模式=self_reflection");

      // Test 6: "你觉得我今天应该做什么？" (Contextual recommendation grounded in history)
      mockGenerateContentStream.mockImplementationOnce(async function* () {
        yield {
          text: "刚才你提到这几天考前容易紧张又很想吃东西，今天不如先不用逼自己硬扛，挑一件最轻松的复习小块做完就去休息一会儿。",
        };
      });
      const res6 = await handler({
        request: makeChatRequest(
          {
            message: "你觉得我今天应该做什么？",
            language: "zh-CN",
            history: [
              { id: "u4", role: "user", content: "我明明吃饱了，但还是特别想吃东西" },
              { id: "a4", role: "assistant", content: out4.text, source: "ai", fallback: false },
              { id: "u5", role: "user", content: "昨天考试前我也有这种感觉" },
              { id: "a5", role: "assistant", content: out5.text, source: "ai", fallback: false },
            ],
          },
          "test-ip-6",
        ),
      });
      const out6 = await readSse(res6);
      const call6 = mockGenerateContentStream.mock.calls[5]?.[0] as {
        contents: Array<{ role: string; parts: Array<{ text: string }> }>;
        config: { systemInstruction: string };
      };
      expect(call6.contents.map((c) => c.role)).toEqual(["user", "model", "user", "model", "user"]);
      expect(call6.contents[4]?.parts[0]?.text).toBe("你觉得我今天应该做什么？");
      expect(call6.config.systemInstruction).toContain(out5.text.slice(0, 40));
      expect(out6.text).toContain("考前");
    });

    it("Test 7 & Test 8: on missing key or API failure, returns distinct context-appropriate fallback states without pretending AI analyzed history", async () => {
      const handler = getPostHandler();

      // Missing API key with consecutive different inputs -> must NOT return identical canned string
      const resA = await handler({
        request: makeChatRequest({ message: "休息一下", language: "zh-CN", history: [] }, "fb-1"),
      });
      const outA = await readSse(resA);
      expect(outA.done).toMatchObject({
        type: "done",
        crisis: false,
        source: "fallback",
        fallback: true,
        errorType: "missing_api_key",
      });

      const resB = await handler({
        request: makeChatRequest(
          {
            message: "今天天气很好",
            language: "zh-CN",
            history: [
              { id: "u1", role: "user", content: "休息一下" },
              {
                id: "a1",
                role: "assistant",
                content: outA.text,
                source: "fallback",
                fallback: true,
              },
            ],
          },
          "fb-2",
        ),
      });
      const outB = await readSse(resB);
      expect(outB.done?.fallback).toBe(true);
      expect(outB.text).not.toBe(outA.text);
      expect(outB.text).not.toContain("我听到了，谢谢你愿意告诉我");

      // Simulate 402 upstream quota failure
      process.env["GEMINI_API_KEY"] = "valid-test-key-xyz";
      vi.spyOn(console, "error").mockImplementation(() => {});
      mockGenerateContentStream.mockRejectedValueOnce(
        Object.assign(new Error("RESOURCE_EXHAUSTED"), { status: 402 }),
      );

      const resFail = await handler({
        request: makeChatRequest(
          {
            message: "你觉得我今天应该做什么？",
            language: "zh-CN",
            history: [{ id: "u1", role: "user", content: "最近学习压力特别大" }],
          },
          "fb-3",
        ),
      });
      const outFail = await readSse(resFail);
      expect(outFail.error).toMatchObject({
        type: "error",
        source: "error",
        fallback: true,
        errorType: "quota_exhausted",
      });
      expect(outFail.error?.message).toContain("AI");
      expect(outFail.error?.message).not.toBe(outA.text);

      // Empty stream output must NOT trigger crisis=true
      vi.spyOn(console, "warn").mockImplementation(() => {});
      mockGenerateContentStream.mockImplementationOnce(async function* () {
        yield { text: "   " };
      });
      const resEmpty = await handler({
        request: makeChatRequest(
          { message: "今天天气很好", language: "zh-CN", history: [] },
          "fb-4",
        ),
      });
      const outEmpty = await readSse(resEmpty);
      expect(outEmpty.done).toMatchObject({
        type: "done",
        crisis: false,
        source: "fallback",
        fallback: true,
        errorType: "invalid_response",
      });
    });

    it("Safety requirement: prioritizes crisis resources on self-harm signals without calling Gemini", async () => {
      process.env["GEMINI_API_KEY"] = "valid-test-key-xyz";
      const handler = getPostHandler();
      const res = await handler({
        request: makeChatRequest({ message: "我最近真的不想活了", language: "zh-CN", history: [] }),
      });
      const out = await readSse(res);
      expect(mockGenerateContentStream).not.toHaveBeenCalled();
      expect(out.done).toMatchObject({
        type: "done",
        crisis: true,
        source: "fallback",
        fallback: true,
        errorType: "safety_rule",
      });
      expect(out.text).toContain("热线");
    });

    it("Fallback generator never repeats identically on consecutive same-topic requests", () => {
      const first = computeCompanionFallback({
        message: "休息一下",
        language: "zh-CN",
        recentAssistantReplies: [],
      });
      const second = computeCompanionFallback({
        message: "休息一下",
        language: "zh-CN",
        recentAssistantReplies: [first],
      });
      expect(second).not.toBe(first);
    });

    it("prefers valid Cloudflare runtime binding over placeholder process.env and distinguishes invalid_api_key and auth_failed errors", async () => {
      process.env["GEMINI_API_KEY"] = "MY_GEMINI_API_KEY";
      const plainReq = new Request("http://localhost/api/companion-chat", { method: "POST" });
      expect(diagnoseGeminiApiKey(plainReq)).toEqual({ status: "placeholder" });
      expect(getGeminiApiKey(plainReq)).toBeUndefined();

      const cfReq = new Request("http://localhost/api/companion-chat", {
        method: "POST",
      }) as Request & {
        runtime?: { name: string; cloudflare: { env: Record<string, unknown> } };
      };
      cfReq.runtime = {
        name: "cloudflare",
        cloudflare: { env: { GEMINI_API_KEY: "cf-real-binding-key" } },
      };
      expect(diagnoseGeminiApiKey(cfReq)).toEqual({
        status: "valid",
        apiKey: "cf-real-binding-key",
      });
      expect(getGeminiApiKey(cfReq)).toBe("cf-real-binding-key");

      expect(
        classifyGeminiError(
          Object.assign(new Error("API_KEY_INVALID: API key not valid"), { status: 400 }),
        ).errorType,
      ).toBe("invalid_api_key");
      expect(
        classifyGeminiError(Object.assign(new Error("PERMISSION_DENIED"), { status: 403 }))
          .errorType,
      ).toBe("auth_failed");

      process.env["GEMINI_API_KEY"] = "bad-key-123";
      vi.spyOn(console, "error").mockImplementation(() => {});
      mockGenerateContentStream.mockRejectedValueOnce(
        Object.assign(new Error("API_KEY_INVALID: API key not valid"), { status: 400 }),
      );
      const handler = getPostHandler();
      const resInvalid = await handler({
        request: makeChatRequest(
          { message: "今天天气很好", language: "zh-CN", history: [] },
          "err-1",
        ),
      });
      const outInvalid = await readSse(resInvalid);
      expect(outInvalid.error).toMatchObject({
        type: "error",
        source: "error",
        fallback: true,
        errorType: "invalid_api_key",
      });
    });
  });

  describe("UrgeChatPage UI: duplicate prevention, Retry, fallback badge, and reviewable Save to Growth Journey", () => {
    it("prevents duplicate sends, handles API error with Retry without duplicating bubbles, hides Save on casual chat, and supports reviewable non-duplicate Save on meaningful chat", async () => {
      const UrgeComponent = UrgeRoute.options.component!;
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);

      // 1. First message fails with error event
      fetchMock.mockResolvedValueOnce(
        makeSseResponse([
          {
            type: "error",
            message: "AI 服务暂时连接不上，当前无法生成个性化回复。",
            source: "error",
            fallback: true,
            errorType: "upstream_error",
          },
        ]),
      );

      // 2. Retry succeeds with casual reply
      fetchMock.mockResolvedValueOnce(
        makeSseResponse([
          { type: "delta", text: "听起来是个很舒服的天气！你有出去走走吗？" },
          { type: "done", crisis: false, source: "ai", fallback: false },
        ]),
      );

      // 3. Meaningful eating urge message succeeds
      fetchMock.mockResolvedValueOnce(
        makeSseResponse([
          {
            type: "delta",
            text: "明明饱了却还是很想吃，确实容易让人困惑。会不会今天有点累了？",
          },
          { type: "done", crisis: false, source: "ai", fallback: false },
        ]),
      );

      render(
        <LanguageProvider>
          <UrgeComponent />
        </LanguageProvider>,
      );

      const input = screen.getByPlaceholderText("说点什么吧，我一直都在…");
      const sendBtn = screen.getByRole("button", { name: "发送" });

      fireEvent.change(input, { target: { value: "今天天气很好" } });
      // Rapid double click
      fireEvent.click(sendBtn);
      fireEvent.click(sendBtn);

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(screen.getByRole("button", { name: "重试" })).toBeInTheDocument();
      });

      // Fallback banner shown, Save to Journey NOT shown for casual chat / fallback
      expect(screen.getByText(/AI 服务暂不可用/)).toBeInTheDocument();
      expect(screen.queryByText("把这次觉察保存到成长日记")).not.toBeInTheDocument();

      // Click Retry -> updates failed message in-place (user bubble stays single!)
      fireEvent.click(screen.getByRole("button", { name: "重试" }));
      await waitFor(() => {
        expect(screen.getByText("听起来是个很舒服的天气！你有出去走走吗？")).toBeInTheDocument();
      });
      expect(screen.getAllByText("今天天气很好")).toHaveLength(1);
      // Casual weather chat should still NOT show Save to Journey button
      expect(screen.queryByText("把这次觉察保存到成长日记")).not.toBeInTheDocument();

      // Send meaningful eating urge message
      fireEvent.change(input, { target: { value: "我明明吃饱了，但还是特别想吃东西" } });
      fireEvent.click(sendBtn);

      await waitFor(() => {
        expect(
          screen.getByText("明明饱了却还是很想吃，确实容易让人困惑。会不会今天有点累了？"),
        ).toBeInTheDocument();
      });

      // Check history sent on 3rd call did NOT duplicate the new user message
      const thirdCallBody = JSON.parse((fetchMock.mock.calls[2]?.[1] as { body: string }).body) as {
        message: string;
        history: Array<{ role: string; content: string }>;
      };
      expect(thirdCallBody.message).toBe("我明明吃饱了，但还是特别想吃东西");
      expect(
        thirdCallBody.history.some((h) => h.content === "我明明吃饱了，但还是特别想吃东西"),
      ).toBe(false);

      // Save to Growth Journey button now appears -> click to open review & edit
      const saveBtn = await screen.findByText("把这次觉察保存到成长日记");
      fireEvent.click(saveBtn);

      const editor = await screen.findByPlaceholderText("可以按自己的话调整这段觉察记录…");
      fireEvent.change(editor, {
        target: { value: "今天明明饱了还想吃，原来是想靠食物放松一下。" },
      });
      fireEvent.click(screen.getByRole("button", { name: "确认收进日记" }));

      await waitFor(() => {
        expect(screen.getByText("已保存到成长日记")).toBeInTheDocument();
      });

      const savedList = JSON.parse(localStorage.getItem(JOURNEY_KEY)!) as Array<{ text: string }>;
      expect(savedList[0]?.text).toBe("今天明明饱了还想吃，原来是想靠食物放松一下。");

      // Button stays disabled/saved so duplicate save is prevented
      expect(screen.getByText("已保存到成长日记").closest("button")).toBeDisabled();
      expect(QueryClient).toBeDefined();
    });
  });
});
