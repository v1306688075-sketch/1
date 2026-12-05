import { createFileRoute } from "@tanstack/react-router";
import type { AppLanguage } from "@/lib/language";
import { resolveServerLanguage } from "@/prompts/bilingual";
import { getEatingMapInsightSystemPrompt } from "@/prompts/growthInsights";
import type { EmotionalEatingMapStats } from "@/shared/analytics";
import {
  COPING_OPTIONS,
  EMOTION_OPTIONS,
  SITUATION_OPTIONS,
  TIME_OF_DAY_OPTIONS,
  getOptionLabel,
} from "@/shared/eating-map-taxonomy";
import { computeEatingMapFallback } from "@/shared/fallback";
import type { EatingMapInsightResponse } from "@/shared/response-types";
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

interface EatingMapRequestBody {
  stats?: Partial<EmotionalEatingMapStats>;
  feedbackNotes?: string[];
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

function isValidMapInsightShape(
  value: unknown,
): value is Omit<EatingMapInsightResponse, "source" | "fallback" | "errorType"> {
  if (!value || typeof value !== "object") return false;
  const obj = value as Record<string, unknown>;
  return (
    Array.isArray(obj["factsSummary"]) &&
    obj["factsSummary"].every((s) => typeof s === "string" && s.trim() !== "") &&
    typeof obj["observation"] === "string" &&
    obj["observation"].trim() !== "" &&
    Array.isArray(obj["gentlePossibilities"]) &&
    obj["gentlePossibilities"].every((s) => typeof s === "string" && s.trim() !== "") &&
    typeof obj["copingHighlight"] === "string" &&
    obj["copingHighlight"].trim() !== "" &&
    typeof obj["nextGentleIdea"] === "string" &&
    obj["nextGentleIdea"].trim() !== ""
  );
}

async function handlePost(request: Request): Promise<Response> {
  const clientId =
    request.headers.get("x-forwarded-for") ?? request.headers.get("user-agent") ?? "client";

  let body: EatingMapRequestBody = {};
  try {
    body = (await request.json()) as EatingMapRequestBody;
  } catch {
    return Response.json(
      {
        ...computeEatingMapFallback(
          {
            hasSufficientData: false,
            totalMapRecords: 0,
            topEmotions: [],
            urgeTriggers: [],
            frequentSituations: [],
            timeOfDayPatterns: [],
            copingStats: [],
          },
          "zh-CN",
        ),
        source: "error",
        fallback: true,
        errorType: "invalid_request",
      } satisfies EatingMapInsightResponse,
      { status: 400 },
    );
  }

  const language = resolveServerLanguage(body.language);
  const rawStats = body.stats ?? {};
  const normalizedStats: Pick<
    EmotionalEatingMapStats,
    | "hasSufficientData"
    | "totalMapRecords"
    | "topEmotions"
    | "urgeTriggers"
    | "frequentSituations"
    | "timeOfDayPatterns"
    | "copingStats"
  > = {
    hasSufficientData: Boolean(rawStats.hasSufficientData),
    totalMapRecords: typeof rawStats.totalMapRecords === "number" ? rawStats.totalMapRecords : 0,
    topEmotions: Array.isArray(rawStats.topEmotions) ? rawStats.topEmotions : [],
    urgeTriggers: Array.isArray(rawStats.urgeTriggers) ? rawStats.urgeTriggers : [],
    frequentSituations: Array.isArray(rawStats.frequentSituations)
      ? rawStats.frequentSituations
      : [],
    timeOfDayPatterns: Array.isArray(rawStats.timeOfDayPatterns) ? rawStats.timeOfDayPatterns : [],
    copingStats: Array.isArray(rawStats.copingStats) ? rawStats.copingStats : [],
  };

  const fallback = computeEatingMapFallback(normalizedStats, language);

  // Do not spend API calls when data is insufficient
  if (!normalizedStats.hasSufficientData || normalizedStats.totalMapRecords < 3) {
    return Response.json({
      ...fallback,
      source: "fallback",
      fallback: true,
    } satisfies EatingMapInsightResponse);
  }

  if (!checkRateLimit(clientId)) {
    return Response.json({
      ...fallback,
      source: "fallback",
      fallback: true,
      errorType: "rate_limited",
    } satisfies EatingMapInsightResponse);
  }

  const apiKey = getGeminiApiKey(request);
  if (!apiKey) {
    logMissingApiKey("eating-map-insights");
    return Response.json({
      ...fallback,
      source: "fallback",
      fallback: true,
      errorType: "missing_api_key",
    } satisfies EatingMapInsightResponse);
  }

  try {
    const ai = createGeminiClient(apiKey);
    const timeoutMs = getGeminiTimeoutMs(request);

    const emotionsSummary = normalizedStats.topEmotions
      .slice(0, 5)
      .map((e) => `${getOptionLabel(EMOTION_OPTIONS, e.id, language)} (${e.count}x)`)
      .join(", ");

    const triggersSummary = normalizedStats.urgeTriggers
      .slice(0, 4)
      .map(
        (t) =>
          `${getOptionLabel(EMOTION_OPTIONS, t.emotion, language)} + ${t.situation === "unspecified" ? (language === "en" ? "general" : "日常") : getOptionLabel(SITUATION_OPTIONS, t.situation, language)} (${t.count}x)`,
      )
      .join(", ");

    const situationsSummary = normalizedStats.frequentSituations
      .slice(0, 5)
      .map((s) => `${getOptionLabel(SITUATION_OPTIONS, s.id, language)} (${s.count}x)`)
      .join(", ");

    const timeSummary = normalizedStats.timeOfDayPatterns
      .filter((t) => t.totalCount > 0)
      .map(
        (t) =>
          `${getOptionLabel(TIME_OF_DAY_OPTIONS, t.timeOfDay, language)}: total ${t.totalCount}, urge ${t.urgeCount}`,
      )
      .join("; ");

    const copingSummary = normalizedStats.copingStats
      .slice(0, 5)
      .map(
        (c) =>
          `${getOptionLabel(COPING_OPTIONS, c.id, language)} (tried ${c.count}x, helpful ${c.helpfulCount}x, unhelpful ${c.unhelpfulCount}x)`,
      )
      .join("; ");

    const feedbackNotes = Array.isArray(body.feedbackNotes)
      ? body.feedbackNotes
          .filter((n): n is string => typeof n === "string" && n.trim() !== "")
          .slice(-3)
      : [];

    const prompt =
      language === "en"
        ? [
            `Total records in window: ${normalizedStats.totalMapRecords}`,
            `Top emotions: ${emotionsSummary || "None"}`,
            `Urge co-occurrences: ${triggersSummary || "None"}`,
            `Frequent situations: ${situationsSummary || "None"}`,
            `Time of day counts: ${timeSummary || "None"}`,
            `Coping strategies & user helpfulness ratings: ${copingSummary || "None"}`,
            feedbackNotes.length > 0
              ? `User feedback on earlier suggestions: ${feedbackNotes.join(" | ")}`
              : "",
            "Return ONLY a valid JSON object matching this schema:",
            JSON.stringify({
              factsSummary: [
                "2-3 short strictly factual bullet strings summarizing the user's reported counts",
              ],
              observation:
                "2 gentle observational sentences noting patterns without claiming medical conclusions or causation",
              gentlePossibilities: [
                "1-2 tentative 'perhaps / it may be' possibilities about emotional needs behind urges",
              ],
              copingHighlight:
                "1-2 sentences highlighting what coping strategies the user found supportive",
              nextGentleIdea: "One realistic, non-pressuring small idea tailored to their feedback",
            }),
            "Strict valid JSON only—no markdown fences, zero weight/calorie/streak language.",
          ]
            .filter(Boolean)
            .join("\n")
        : [
            `时间窗口内真实记录总数：${normalizedStats.totalMapRecords} 条`,
            `高频情绪：${emotionsSummary || "暂无"}`,
            `冲动共现情境：${triggersSummary || "暂无"}`,
            `常见场景：${situationsSummary || "暂无"}`,
            `时段分布：${timeSummary || "暂无"}`,
            `尝试过的应对方式与用户反馈：${copingSummary || "暂无"}`,
            feedbackNotes.length > 0 ? `用户对以往建议的反馈：${feedbackNotes.join(" | ")}` : "",
            "请返回严格合法的 JSON 对象，格式如下：",
            JSON.stringify({
              factsSummary: ["2-3条严格基于真实统计的简短客观事实陈述"],
              observation:
                "2句温和的观察性总结（使用“在你的记录中”“同时出现”，绝不做医疗诊断或绝对因果论断）",
              gentlePossibilities: ["1-2句用“也许/可能”引导的温柔探索，指向冲动背后未被照顾的需求"],
              copingHighlight: "1-2句话肯定用户尝试过的应对方法与感受反馈",
              nextGentleIdea: "1条温和、现实、结合用户反馈的小建议",
            }),
            "必须输出严格 JSON，不要 Markdown 代码块，绝不提体重、卡路里、节食或连续打卡。",
          ]
            .filter(Boolean)
            .join("\n");

    const response = await runWithTimeout(timeoutMs, (abortSignal) =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          systemInstruction: getEatingMapInsightSystemPrompt(language),
          temperature: 0.65,
          thinkingConfig: { thinkingBudget: 0 },
          maxOutputTokens: 700,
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
      if (isValidMapInsightShape(parsed)) {
        return Response.json({
          insufficientData: false,
          factsSummary: parsed.factsSummary.slice(0, 4),
          observation: parsed.observation,
          gentlePossibilities: parsed.gentlePossibilities.slice(0, 3),
          copingHighlight: parsed.copingHighlight,
          nextGentleIdea: parsed.nextGentleIdea,
          source: "ai",
          fallback: false,
        } satisfies EatingMapInsightResponse);
      }
      console.error("[mellow-ai:eating-map-insights] Invalid JSON shape from model", {
        rawLength: cleanJson.length,
      });
    } catch (parseErr) {
      console.error("[mellow-ai:eating-map-insights] JSON.parse failed", {
        name: parseErr instanceof Error ? parseErr.name : "SyntaxError",
        rawLength: cleanJson.length,
      });
    }

    return Response.json({
      ...fallback,
      source: "fallback",
      fallback: true,
      errorType: "invalid_response",
    } satisfies EatingMapInsightResponse);
  } catch (err) {
    const classified = classifyGeminiError(err);
    logAiError("eating-map-insights", classified);
    return Response.json({
      ...fallback,
      source: "fallback",
      fallback: true,
      errorType: classified.errorType,
    } satisfies EatingMapInsightResponse);
  }
}

export const Route = createFileRoute("/api/eating-map-insights")({
  server: {
    handlers: {
      POST: ({ request }) => handlePost(request),
    },
  },
});
