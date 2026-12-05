import { createFileRoute } from "@tanstack/react-router";
import type { AppLanguage } from "@/lib/language";
import { resolveServerLanguage, translateMoodForPrompt } from "@/prompts/bilingual";
import { getMoodNoteSystemPrompt } from "@/prompts/moodNote";
import { computeRuleFallback, type RecentMoodItem } from "@/shared/fallback";
import type { MoodNoteResponse } from "@/shared/response-types";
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

interface MoodNoteRequestBody {
  today?: string;
  recent?: RecentMoodItem[];
  language?: AppLanguage | string;
}

async function handlePost(request: Request): Promise<Response> {
  let body: MoodNoteRequestBody = {};
  try {
    body = (await request.json()) as MoodNoteRequestBody;
  } catch {
    return Response.json(
      {
        note: "",
        source: "error",
        fallback: true,
        errorType: "invalid_request",
      } satisfies MoodNoteResponse,
      { status: 400 },
    );
  }

  const language = resolveServerLanguage(body.language);
  const today = typeof body.today === "string" ? body.today.trim() : "";
  const recent = Array.isArray(body.recent) ? body.recent : [];

  if (!today) {
    return Response.json({
      note: "",
      source: "fallback",
      fallback: true,
      errorType: "invalid_request",
    } satisfies MoodNoteResponse);
  }

  const yesterdayMood = recent.find((r) => r.daysAgo === 1)?.mood;
  const day2Mood = recent.find((r) => r.daysAgo === 2)?.mood;

  // Safety: if 低落 was chosen on 3 consecutive days, do NOT call Gemini
  if (today === "低落" && yesterdayMood === "低落" && day2Mood === "低落") {
    return Response.json({
      note: computeRuleFallback(today, recent, language),
      source: "fallback",
      fallback: true,
      errorType: "safety_rule",
    } satisfies MoodNoteResponse);
  }

  // Must have at least ONE earlier mood in the last 3 days
  const hasEarlierMood = recent.some((r) => typeof r.mood === "string" && r.mood.trim() !== "");
  if (!hasEarlierMood) {
    return Response.json({
      note: "",
      source: "fallback",
      fallback: true,
      errorType: "invalid_request",
    } satisfies MoodNoteResponse);
  }

  const fallbackNote = computeRuleFallback(today, recent, language);

  const apiKey = getGeminiApiKey(request);
  if (!apiKey) {
    logMissingApiKey("mood-note");
    return Response.json({
      note: fallbackNote,
      source: "fallback",
      fallback: true,
      errorType: "missing_api_key",
    } satisfies MoodNoteResponse);
  }

  try {
    const ai = createGeminiClient(apiKey);
    const timeoutMs = getGeminiTimeoutMs(request);

    const todayLabel = translateMoodForPrompt(today, language);
    const recentSummary = recent
      .map((r) => {
        const dayText =
          language === "en"
            ? r.daysAgo === 1
              ? "Yesterday"
              : `${r.daysAgo} days ago`
            : r.daysAgo === 1
              ? "昨天"
              : `${r.daysAgo}天前`;
        return `${dayText}: ${translateMoodForPrompt(r.mood, language)}`;
      })
      .join(language === "en" ? ", " : "，");

    const prompt =
      language === "en"
        ? `Today's mood: ${todayLabel}\nPrevious 3 days: ${recentSummary}\nWrite ONE gentle, natural English sentence (max 25 words) with an optional tiny invitation for self-care. No lists, no quotes, no emojis.`
        : `今天心情: ${todayLabel}\n前三天心情记录: ${recentSummary}\n请给出唯一一句温柔的简体中文一句话（不超过40个汉字），可以包含一个微小的自我照顾邀请，绝不使用列表、引号或emoji。`;

    const response = await runWithTimeout(timeoutMs, (abortSignal) =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          systemInstruction: getMoodNoteSystemPrompt(language),
          temperature: 0.8,
          thinkingConfig: { thinkingBudget: 0 },
          maxOutputTokens: 120,
          abortSignal,
        },
      }),
    );

    let sentence = response.text?.trim() ?? "";
    sentence = sentence.replace(/^["'“”]+|["'“”]+$/g, "").trim();

    if (!sentence) {
      console.warn("[mellow-ai:mood-note] empty model output; returning fallback");
      return Response.json({
        note: fallbackNote,
        source: "fallback",
        fallback: true,
        errorType: "invalid_response",
      } satisfies MoodNoteResponse);
    }

    const maxChars = language === "en" ? 160 : 45;
    if (sentence.length > maxChars) {
      sentence = sentence.slice(0, maxChars - 3).trim() + "…";
    }

    return Response.json({
      note: sentence,
      source: "ai",
      fallback: false,
    } satisfies MoodNoteResponse);
  } catch (err) {
    const classified = classifyGeminiError(err);
    logAiError("mood-note", classified);
    return Response.json({
      note: fallbackNote,
      source: "fallback",
      fallback: true,
      errorType: classified.errorType,
    } satisfies MoodNoteResponse);
  }
}

export const Route = createFileRoute("/api/mood-note")({
  server: {
    handlers: {
      POST: ({ request }) => handlePost(request),
    },
  },
});
