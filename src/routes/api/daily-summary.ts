import { createFileRoute } from "@tanstack/react-router";
import type { AppLanguage } from "@/lib/language";
import { resolveServerLanguage, translateMoodForPrompt } from "@/prompts/bilingual";
import { getDailySummarySystemPrompt } from "@/prompts/dailySummary";
import { computeSummaryFallback, type DailySummaryInput } from "@/shared/fallback";
import type { DailySummaryResponse } from "@/shared/response-types";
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

interface DailySummaryRequestBody extends DailySummaryInput {
  language?: AppLanguage | string;
}

const rateLimitMap = new Map<string, number[]>();
function checkRateLimit(id: string): boolean {
  const now = Date.now();
  const timestamps = (rateLimitMap.get(id) ?? []).filter((t) => now - t < 60_000);
  if (timestamps.length >= 10) return false;
  timestamps.push(now);
  rateLimitMap.set(id, timestamps);
  return true;
}

async function handlePost(request: Request): Promise<Response> {
  const clientId =
    request.headers.get("x-forwarded-for") ?? request.headers.get("user-agent") ?? "client";

  let body: DailySummaryRequestBody = {};
  try {
    body = (await request.json()) as DailySummaryRequestBody;
  } catch {
    return Response.json(
      {
        summary: "",
        source: "error",
        fallback: true,
        errorType: "invalid_request",
      } satisfies DailySummaryResponse,
      { status: 400 },
    );
  }

  const language = resolveServerLanguage(body.language);
  const fallback = computeSummaryFallback(body, language);

  if (!checkRateLimit(clientId)) {
    return Response.json({
      summary: fallback,
      source: "fallback",
      fallback: true,
      errorType: "rate_limited",
    } satisfies DailySummaryResponse);
  }

  const apiKey = getGeminiApiKey(request);
  if (!apiKey) {
    logMissingApiKey("daily-summary");
    return Response.json({
      summary: fallback,
      source: "fallback",
      fallback: true,
      errorType: "missing_api_key",
    } satisfies DailySummaryResponse);
  }

  try {
    const ai = createGeminiClient(apiKey);
    const timeoutMs = getGeminiTimeoutMs(request);
    const moodLabel = body.moodName ? translateMoodForPrompt(body.moodName, language) : null;

    const lines =
      language === "en"
        ? [
            moodLabel ? `Today's mood check-in: ${moodLabel}` : "No mood check-in logged today",
            `Meals logged today: ${body.mealsCount ?? 0}` +
              (body.mealFeelings && body.mealFeelings.length > 0
                ? ` (Feelings noticed: ${body.mealFeelings.join(", ")})`
                : ""),
            `Release practice sessions today: ${body.releaseCount ?? 0}` +
              (body.intensityChange ? ` (Shift noted: ${body.intensityChange})` : ""),
            `Emotional support check-ins today: ${body.chatCount ?? 0}` +
              (body.chatThemes && body.chatThemes.length > 0
                ? ` (Themes: ${body.chatThemes.join(", ")})`
                : ""),
            "Output ONLY ONE warm, hopeful English summary sentence (max 35 words). Appreciate every pause and moment of awareness. Never judge outcomes, never mention calories, weight, dieting, or lists/emojis.",
          ].join("\n")
        : [
            moodLabel ? `今日心情打卡: ${moodLabel}` : "今日未打卡心情",
            `今日记录餐数: ${body.mealsCount ?? 0} 餐` +
              (body.mealFeelings && body.mealFeelings.length > 0
                ? `（餐时感受: ${body.mealFeelings.join("、")}）`
                : ""),
            `今日情绪释放练习: ${body.releaseCount ?? 0} 次` +
              (body.intensityChange ? `（强度变化: ${body.intensityChange}）` : ""),
            `今日情绪陪伴对话: ${body.chatCount ?? 0} 次` +
              (body.chatThemes && body.chatThemes.length > 0
                ? `（涉及主题: ${body.chatThemes.join("、")}）`
                : ""),
            "请输出且仅输出一句积极温柔的简体中文今日小结（不超过60个汉字），看见并赞赏用户的每一次觉察与停顿，绝不评判结果，不提卡路里、体重或节食，不使用任何列表或emoji。",
          ].join("\n");

    const response = await runWithTimeout(timeoutMs, (abortSignal) =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: "user", parts: [{ text: lines }] }],
        config: {
          systemInstruction: getDailySummarySystemPrompt(language),
          temperature: 0.8,
          thinkingConfig: { thinkingBudget: 0 },
          maxOutputTokens: 140,
          abortSignal,
        },
      }),
    );

    let sentence = response.text?.trim() ?? "";
    sentence = sentence.replace(/^["'“”]+|["'“”]+$/g, "").trim();

    if (!sentence) {
      console.warn("[mellow-ai:daily-summary] empty model output; returning fallback");
      return Response.json({
        summary: fallback,
        source: "fallback",
        fallback: true,
        errorType: "invalid_response",
      } satisfies DailySummaryResponse);
    }

    const maxChars = language === "en" ? 220 : 65;
    if (sentence.length > maxChars) {
      sentence = sentence.slice(0, maxChars - 3).trim() + "…";
    }

    return Response.json({
      summary: sentence,
      source: "ai",
      fallback: false,
    } satisfies DailySummaryResponse);
  } catch (err) {
    const classified = classifyGeminiError(err);
    logAiError("daily-summary", classified);
    return Response.json({
      summary: fallback,
      source: "fallback",
      fallback: true,
      errorType: classified.errorType,
    } satisfies DailySummaryResponse);
  }
}

export const Route = createFileRoute("/api/daily-summary")({
  server: {
    handlers: {
      POST: ({ request }) => handlePost(request),
    },
  },
});
