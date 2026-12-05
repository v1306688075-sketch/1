import { createFileRoute } from "@tanstack/react-router";
import type { AppLanguage } from "@/lib/language";
import { resolveServerLanguage, translateMoodForPrompt } from "@/prompts/bilingual";
import { getRootInsightSystemPrompt } from "@/prompts/rootInsight";
import { computeInsightFallback } from "@/shared/fallback";
import type { RootInsightApiResponse, RootInsightResponse } from "@/shared/response-types";
import {
  GEMINI_MODEL,
  classifyGeminiError,
  createGeminiClient,
  getGeminiApiKey,
  getGeminiTimeoutMs,
  logAiError,
  logMissingApiKey,
  runWithTimeout,
} from "@/server/gemini";

const CRISIS_KEYWORDS = [
  "自杀",
  "不想活",
  "想死",
  "伤害自己",
  "自残",
  "催吐",
  "绝食",
  "suicide",
  "kill myself",
  "self-harm",
  "self harm",
  "purge",
  "starve",
];

function isCrisis(text: string): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  return CRISIS_KEYWORDS.some((k) => lower.includes(k.toLowerCase()));
}

function isValidRootInsightShape(value: unknown): value is RootInsightResponse {
  if (!value || typeof value !== "object") return false;
  const obj = value as Record<string, unknown>;
  if (typeof obj["heard"] !== "string" || obj["heard"].trim() === "") return false;
  if (typeof obj["maybe"] !== "string" || obj["maybe"].trim() === "") return false;
  if (typeof obj["closing"] !== "string" || obj["closing"].trim() === "") return false;
  if (!Array.isArray(obj["exits"]) || obj["exits"].length !== 3) return false;
  return obj["exits"].every((item) => {
    if (!item || typeof item !== "object") return false;
    const exit = item as Record<string, unknown>;
    return (
      typeof exit["title"] === "string" &&
      exit["title"].trim() !== "" &&
      typeof exit["text"] === "string" &&
      exit["text"].trim() !== "" &&
      typeof exit["target"] === "string" &&
      exit["target"].trim() !== ""
    );
  });
}

async function handlePost(request: Request): Promise<Response> {
  let body: {
    selectedTags?: unknown;
    userText?: unknown;
    recentMoods?: unknown;
    releaseCount?: unknown;
    language?: AppLanguage | string;
  } = {};

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json(
      {
        ...computeInsightFallback([], "zh-CN"),
        source: "error",
        fallback: true,
        errorType: "invalid_request",
      } satisfies RootInsightApiResponse,
      { status: 400 },
    );
  }

  const language = resolveServerLanguage(body.language);
  const selectedTags = Array.isArray(body.selectedTags)
    ? body.selectedTags.filter((t): t is string => typeof t === "string")
    : [];
  const userText = typeof body.userText === "string" ? body.userText.trim().slice(0, 1000) : "";
  const recentMoods = Array.isArray(body.recentMoods)
    ? body.recentMoods.filter((m): m is string => typeof m === "string")
    : [];
  const releaseCount = typeof body.releaseCount === "number" ? body.releaseCount : 0;

  // Crisis check
  if (isCrisis(userText) || selectedTags.some(isCrisis)) {
    if (language === "en") {
      return Response.json({
        crisis: true,
        heard:
          "I hear how much pain and heaviness you are carrying right now, and thank you for letting yourself pause and share.",
        maybe:
          "When distress feels this intense, your life and safety matter more than anything else.",
        exits: [
          {
            title: "Reach out to someone you trust or a local crisis hotline",
            text: "I'm an AI companion and cannot replace professional care. Please contact a trusted person or your local crisis line (such as 988 in the US/Canada, or emergency services).",
            target: "crisis",
          },
        ],
        closing:
          "Please remember you don't have to walk through this dark moment alone—real people are ready to support you.",
        source: "fallback",
        fallback: true,
        errorType: "safety_rule",
      } satisfies RootInsightApiResponse);
    }

    return Response.json({
      crisis: true,
      heard: "我听到你现在承受着极大的痛苦与沉重，谢谢你愿意停下来倾诉。",
      maybe: "在强烈的绝望或冲动面前，你的生命与安全比任何事情都更为重要。",
      exits: [
        {
          title: "联系身边信任的人或专业危机援助热线",
          text: "我只是 AI 陪伴，无法替代专业帮助。请立刻联系身边信任的人，或拨打 400-161-9995。",
          target: "crisis",
        },
      ],
      closing: "请记住，你不是一个人，有许多专业的人随时愿意伸出双手陪伴你度过黑暗。",
      source: "fallback",
      fallback: true,
      errorType: "safety_rule",
    } satisfies RootInsightApiResponse);
  }

  const fallback = computeInsightFallback(selectedTags, language);

  const apiKey = getGeminiApiKey(request);
  if (!apiKey) {
    logMissingApiKey("root-insight");
    return Response.json({
      ...fallback,
      source: "fallback",
      fallback: true,
      errorType: "missing_api_key",
    } satisfies RootInsightApiResponse);
  }

  try {
    const ai = createGeminiClient(apiKey);
    const timeoutMs = getGeminiTimeoutMs(request);
    const translatedMoods = recentMoods.map((m) => translateMoodForPrompt(m, language));

    const prompt =
      language === "en"
        ? [
            `User's selected appetite-related tags: ${selectedTags.length > 0 ? selectedTags.join(", ") : "None"}`,
            userText
              ? `User's own reflection text: "${userText}"`
              : "User chose to share tags only",
            `Recent moods this week: ${translatedMoods.length > 0 ? translatedMoods.join(", ") : "None"}`,
            `Release practice sessions completed: ${releaseCount}`,
            "Return ONLY a valid JSON object matching this schema:",
            JSON.stringify({
              heard: "2-3 warm, non-judgmental sentences reflecting what the user shared",
              maybe:
                "1-2 tentative sentences ('Perhaps...', 'Could it be...') exploring a possible unmet emotional need—never a diagnosis",
              exits: [
                { title: "Suggestion title 1", text: "One short sentence", target: "release" },
                {
                  title: "Suggestion title 2",
                  text: "One short sentence",
                  target: "companion:Suggested gentle opening line",
                },
                {
                  title: "Suggestion title 3",
                  text: "One short sentence",
                  target: "future-letter",
                },
              ],
              closing: "One warm, hopeful sentence",
            }),
            "Strict valid JSON only—no markdown fences, no extra prose, never mention calories, weight, dieting, or judge eating.",
          ].join("\n")
        : [
            `用户选择的食欲困扰标签: ${selectedTags.length > 0 ? selectedTags.join("、") : "未选"}`,
            userText ? `用户分享的真实心声: "${userText}"` : "用户选择仅发送标签",
            `最近一周的心情状态: ${translatedMoods.length > 0 ? translatedMoods.join("、") : "暂无"}`,
            `累计觉察练习次数: ${releaseCount} 次`,
            "请输出严格合法的 JSON 对象，格式如下：",
            JSON.stringify({
              heard: "2-3句话，用温暖不评判的口吻复述与看见用户的感受",
              maybe:
                "1-2句话，用也许/会不会等假设口吻指引背后可能未被满足的情绪需求（如被安慰、被看见、掌控感、休息、连接等），绝非诊断",
              exits: [
                { title: "出口标题1", text: "一句话说明", target: "release" },
                { title: "出口标题2", text: "一句话说明", target: "companion:建议开场白" },
                { title: "出口标题3", text: "一句话说明", target: "future-letter" },
              ],
              closing: "一句积极充满希望的送给TA的话",
            }),
            "必须严格符合 JSON 语法，无 Markdown 标记或代码块，绝不提卡路里、体重或减肥，不评判饮食。",
          ].join("\n");

    const response = await runWithTimeout(timeoutMs, (abortSignal) =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          systemInstruction: getRootInsightSystemPrompt(language),
          temperature: 0.7,
          thinkingConfig: { thinkingBudget: 0 },
          maxOutputTokens: 800,
          abortSignal,
        },
      }),
    );

    const raw = response.text?.trim() ?? "";
    const cleanJson = raw
      .replace(/^```json\s*/i, "")
      .replace(/```$/i, "")
      .trim();

    try {
      const parsed: unknown = JSON.parse(cleanJson);
      if (isValidRootInsightShape(parsed)) {
        return Response.json({
          heard: parsed.heard,
          maybe: parsed.maybe,
          exits: parsed.exits,
          closing: parsed.closing,
          source: "ai",
          fallback: false,
        } satisfies RootInsightApiResponse);
      }

      console.error("[mellow-ai:root-insight] Invalid JSON structure from model", {
        rawLength: cleanJson.length,
        hasHeard: Boolean(
          parsed &&
          typeof parsed === "object" &&
          typeof (parsed as Record<string, unknown>)["heard"] === "string",
        ),
        exitsCount:
          parsed &&
          typeof parsed === "object" &&
          Array.isArray((parsed as Record<string, unknown>)["exits"])
            ? ((parsed as Record<string, unknown>)["exits"] as unknown[]).length
            : -1,
      });
    } catch (parseErr) {
      console.error("[mellow-ai:root-insight] JSON.parse failed", {
        name: parseErr instanceof Error ? parseErr.name : "SyntaxError",
        message: parseErr instanceof Error ? parseErr.message : String(parseErr),
        rawLength: cleanJson.length,
      });
    }

    return Response.json({
      ...fallback,
      source: "fallback",
      fallback: true,
      errorType: "invalid_response",
    } satisfies RootInsightApiResponse);
  } catch (err) {
    const classified = classifyGeminiError(err);
    logAiError("root-insight", classified);
    return Response.json({
      ...fallback,
      source: "fallback",
      fallback: true,
      errorType: classified.errorType,
    } satisfies RootInsightApiResponse);
  }
}

export const Route = createFileRoute("/api/root-insight")({
  server: {
    handlers: {
      POST: ({ request }) => handlePost(request),
    },
  },
});
