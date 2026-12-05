import { createFileRoute } from "@tanstack/react-router";
import type { AppLanguage } from "@/lib/language";
import { resolveServerLanguage } from "@/prompts/bilingual";
import { getGrowthReflectionSystemPrompt } from "@/prompts/growthInsights";
import type { GrowthPeriodSummaryStats } from "@/shared/analytics";
import {
  COPING_OPTIONS,
  EMOTION_OPTIONS,
  SITUATION_OPTIONS,
  getOptionLabel,
} from "@/shared/eating-map-taxonomy";
import { computeGrowthReflectionFallback } from "@/shared/fallback";
import type { GrowthReflectionResponse } from "@/shared/response-types";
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

interface GrowthReflectionRequestBody {
  stats?: Partial<GrowthPeriodSummaryStats>;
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

function isValidGrowthReflectionShape(
  value: unknown,
): value is Omit<GrowthReflectionResponse, "period" | "source" | "fallback" | "errorType"> {
  if (!value || typeof value !== "object") return false;
  const obj = value as Record<string, unknown>;
  return (
    typeof obj["emotionalHighlights"] === "string" &&
    obj["emotionalHighlights"].trim() !== "" &&
    typeof obj["selfAwareness"] === "string" &&
    obj["selfAwareness"].trim() !== "" &&
    typeof obj["positiveMoments"] === "string" &&
    obj["positiveMoments"].trim() !== "" &&
    typeof obj["challenges"] === "string" &&
    obj["challenges"].trim() !== "" &&
    typeof obj["nextStep"] === "string" &&
    obj["nextStep"].trim() !== ""
  );
}

async function handlePost(request: Request): Promise<Response> {
  const clientId =
    request.headers.get("x-forwarded-for") ?? request.headers.get("user-agent") ?? "client";

  let body: GrowthReflectionRequestBody = {};
  try {
    body = (await request.json()) as GrowthReflectionRequestBody;
  } catch {
    return Response.json(
      {
        period: "weekly",
        insufficientData: true,
        emotionalHighlights: "",
        selfAwareness: "",
        positiveMoments: "",
        challenges: "",
        nextStep: "",
        source: "error",
        fallback: true,
        errorType: "invalid_request",
      } satisfies GrowthReflectionResponse,
      { status: 400 },
    );
  }

  const language = resolveServerLanguage(body.language);
  const raw = body.stats ?? {};
  const period: "weekly" | "monthly" = raw.period === "monthly" ? "monthly" : "weekly";

  const stats: GrowthPeriodSummaryStats = {
    period,
    startDateKey: typeof raw.startDateKey === "string" ? raw.startDateKey : "",
    endDateKey: typeof raw.endDateKey === "string" ? raw.endDateKey : "",
    totalRecords: typeof raw.totalRecords === "number" ? raw.totalRecords : 0,
    daysWithCheckIns: typeof raw.daysWithCheckIns === "number" ? raw.daysWithCheckIns : 0,
    moodDaysCount: typeof raw.moodDaysCount === "number" ? raw.moodDaysCount : 0,
    mealCount: typeof raw.mealCount === "number" ? raw.mealCount : 0,
    triggerLogCount: typeof raw.triggerLogCount === "number" ? raw.triggerLogCount : 0,
    releaseCount: typeof raw.releaseCount === "number" ? raw.releaseCount : 0,
    reflectionCount: typeof raw.reflectionCount === "number" ? raw.reflectionCount : 0,
    milestoneCount: typeof raw.milestoneCount === "number" ? raw.milestoneCount : 0,
    hasSufficientData: Boolean(raw.hasSufficientData),
    topEmotions: Array.isArray(raw.topEmotions) ? raw.topEmotions : [],
    topTriggers: Array.isArray(raw.topTriggers) ? raw.topTriggers : [],
    copingExplored: Array.isArray(raw.copingExplored) ? raw.copingExplored : [],
    moodDistribution: Array.isArray(raw.moodDistribution) ? raw.moodDistribution : [],
    recentReflections: Array.isArray(raw.recentReflections) ? raw.recentReflections : [],
    milestonesInPeriod: Array.isArray(raw.milestonesInPeriod) ? raw.milestonesInPeriod : [],
    helpfulFeedbackSummary: raw.helpfulFeedbackSummary ?? { helpful: 0, unhelpful: 0, notes: [] },
    dataFingerprint: typeof raw.dataFingerprint === "string" ? raw.dataFingerprint : "",
  };

  const fallback = computeGrowthReflectionFallback(stats, language);

  if (!stats.hasSufficientData || stats.totalRecords < 2) {
    return Response.json({
      ...fallback,
      source: "fallback",
      fallback: true,
    } satisfies GrowthReflectionResponse);
  }

  if (!checkRateLimit(clientId)) {
    return Response.json({
      ...fallback,
      source: "fallback",
      fallback: true,
      errorType: "rate_limited",
    } satisfies GrowthReflectionResponse);
  }

  const apiKey = getGeminiApiKey(request);
  if (!apiKey) {
    logMissingApiKey("growth-reflection");
    return Response.json({
      ...fallback,
      source: "fallback",
      fallback: true,
      errorType: "missing_api_key",
    } satisfies GrowthReflectionResponse);
  }

  try {
    const ai = createGeminiClient(apiKey);
    const timeoutMs = getGeminiTimeoutMs(request);

    const emotionsSummary = stats.topEmotions
      .slice(0, 5)
      .map((e) => `${getOptionLabel(EMOTION_OPTIONS, e.id, language)} (${e.count}x)`)
      .join(", ");

    const triggersSummary = stats.topTriggers
      .slice(0, 4)
      .map(
        (t) =>
          `${getOptionLabel(EMOTION_OPTIONS, t.emotion, language)} + ${t.situation === "unspecified" ? (language === "en" ? "general" : "日常") : getOptionLabel(SITUATION_OPTIONS, t.situation, language)} (${t.count}x)`,
      )
      .join(", ");

    const copingSummary = stats.copingExplored
      .slice(0, 5)
      .map(
        (c) =>
          `${getOptionLabel(COPING_OPTIONS, c.id, language)} (${c.count}x, helpful ${c.helpfulCount}x, unhelpful ${c.unhelpfulCount}x)`,
      )
      .join("; ");

    const reflectionSnippets = stats.recentReflections
      .slice(0, 4)
      .map((r) => `[${r.dateKey}] ${r.text.slice(0, 120)}`)
      .join(" | ");

    const milestoneTitles = stats.milestonesInPeriod
      .slice(0, 4)
      .map((m) => m.title)
      .join(" | ");

    const feedbackNotes = stats.helpfulFeedbackSummary.notes.slice(-3).join(" | ");

    const prompt =
      language === "en"
        ? [
            `Period: ${period === "weekly" ? "Weekly (7 days)" : "Monthly (30 days)"} (${stats.startDateKey} to ${stats.endDateKey})`,
            `Active check-in days: ${stats.daysWithCheckIns}; total records: ${stats.totalRecords}`,
            `Meals: ${stats.mealCount}, Trigger logs: ${stats.triggerLogCount}, Release sessions: ${stats.releaseCount}, Diary reflections: ${stats.reflectionCount}, Milestones: ${stats.milestoneCount}`,
            `Top emotions: ${emotionsSummary || "None"}`,
            `Frequent triggers: ${triggersSummary || "None"}`,
            `Coping methods tried: ${copingSummary || "None"}`,
            reflectionSnippets ? `Reflection snippets: ${reflectionSnippets}` : "",
            milestoneTitles ? `Milestones saved: ${milestoneTitles}` : "",
            feedbackNotes ? `User feedback on past suggestions: ${feedbackNotes}` : "",
            "Return ONLY a valid JSON object matching this schema:",
            JSON.stringify({
              emotionalHighlights: "1-2 observational sentences on emotional shifts & highlights",
              selfAwareness:
                "1-2 sentences appreciating what the user noticed about triggers/feelings",
              positiveMoments: "1-2 sentences celebrating gentle acts of care or milestones",
              challenges: "1-2 non-judgmental sentences reflecting hard moments honestly",
              nextStep:
                "ONE gentle, realistic, non-pressuring small experiment for next week/month",
              progressSummary:
                "1-2 sentences summarizing self-reported growth without weight/calories/streaks",
            }),
            "Strict valid JSON only—no markdown fences.",
          ]
            .filter(Boolean)
            .join("\n")
        : [
            `总结周期：${period === "weekly" ? "每周回顾（7天）" : "每月回顾（30天）"}（${stats.startDateKey} 至 ${stats.endDateKey}）`,
            `活跃记录天数：${stats.daysWithCheckIns} 天；总记录数：${stats.totalRecords} 条`,
            `包含：饮食 ${stats.mealCount} 条、触发记录 ${stats.triggerLogCount} 条、释放练习 ${stats.releaseCount} 次、日记反思 ${stats.reflectionCount} 条、里程碑 ${stats.milestoneCount} 个`,
            `常见情绪：${emotionsSummary || "暂无"}`,
            `常见冲动关联：${triggersSummary || "暂无"}`,
            `尝试过的应对方法：${copingSummary || "暂无"}`,
            reflectionSnippets ? `近期日记摘录：${reflectionSnippets}` : "",
            milestoneTitles ? `个人里程碑：${milestoneTitles}` : "",
            feedbackNotes ? `用户对以往建议的反馈：${feedbackNotes}` : "",
            "请返回严格合法的 JSON 对象，格式如下：",
            JSON.stringify({
              emotionalHighlights: "1-2句客观温柔的情绪重点与变化回顾",
              selfAwareness: "1-2句看见用户在觉察自我与触发模式上的点滴",
              positiveMoments: "1-2句肯定用户照顾自己的积极时刻与里程碑",
              challenges: "1-2句不评判地描述仍感吃力或忙碌的挑战时刻",
              nextStep: "给出【一条】温柔、现实、无压迫感的下一步小尝试",
              progressSummary: "1-2句基于用户真实记录的成长小结（绝不涉及体重、卡路里、连续天数）",
            }),
            "必须输出严格 JSON，无 Markdown 代码块。",
          ]
            .filter(Boolean)
            .join("\n");

    const response = await runWithTimeout(timeoutMs, (abortSignal) =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          systemInstruction: getGrowthReflectionSystemPrompt(language),
          temperature: 0.7,
          thinkingConfig: { thinkingBudget: 0 },
          maxOutputTokens: 750,
          abortSignal,
        },
      }),
    );

    const rawText = response.text?.trim() ?? "";
    const cleanJson = rawText
      .replace(/^```json\s*/i, "")
      .replace(/```$/i, "")
      .trim();

    try {
      const parsed: unknown = JSON.parse(cleanJson);
      if (isValidGrowthReflectionShape(parsed)) {
        return Response.json({
          period,
          insufficientData: false,
          emotionalHighlights: parsed.emotionalHighlights,
          selfAwareness: parsed.selfAwareness,
          positiveMoments: parsed.positiveMoments,
          challenges: parsed.challenges,
          nextStep: parsed.nextStep,
          ...(typeof parsed.progressSummary === "string" && parsed.progressSummary.trim()
            ? { progressSummary: parsed.progressSummary }
            : {}),
          source: "ai",
          fallback: false,
        } satisfies GrowthReflectionResponse);
      }
      console.error("[mellow-ai:growth-reflection] Invalid JSON shape from model", {
        rawLength: cleanJson.length,
      });
    } catch (parseErr) {
      console.error("[mellow-ai:growth-reflection] JSON.parse failed", {
        name: parseErr instanceof Error ? parseErr.name : "SyntaxError",
        rawLength: cleanJson.length,
      });
    }

    return Response.json({
      ...fallback,
      source: "fallback",
      fallback: true,
      errorType: "invalid_response",
    } satisfies GrowthReflectionResponse);
  } catch (err) {
    const classified = classifyGeminiError(err);
    logAiError("growth-reflection", classified);
    return Response.json({
      ...fallback,
      source: "fallback",
      fallback: true,
      errorType: classified.errorType,
    } satisfies GrowthReflectionResponse);
  }
}

export const Route = createFileRoute("/api/growth-reflection")({
  server: {
    handlers: {
      POST: ({ request }) => handlePost(request),
    },
  },
});
