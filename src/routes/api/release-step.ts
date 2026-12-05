import { createFileRoute } from "@tanstack/react-router";
import type { AppLanguage } from "@/lib/language";
import { resolveServerLanguage } from "@/prompts/bilingual";
import { getReleaseStepSystemPrompt } from "@/prompts/releaseStep";
import { getReleaseStageFallbackText } from "@/shared/fallback";
import type {
  AiErrorType,
  AiResponseSource,
  ReleaseStepStreamEvent,
} from "@/shared/response-types";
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

const MAX_INPUT_CHARS = 1000;
const RATE_LIMIT_PER_MINUTE = 10;

const CRISIS_KEYWORDS = [
  "自杀",
  "不想活",
  "想死",
  "伤害自己",
  "自残",
  "催吐",
  "绝食",
  "感觉不真实",
  "脱离身体",
  "解离",
  "suicide",
  "kill myself",
  "self-harm",
  "self harm",
  "purge",
  "starve",
  "dissociat",
];

function isCrisis(text: string): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  return CRISIS_KEYWORDS.some((k) => lower.includes(k.toLowerCase()));
}

const rateLimitMap = new Map<string, number[]>();

function checkRateLimit(ipOrId: string): boolean {
  const now = Date.now();
  const timestamps = (rateLimitMap.get(ipOrId) ?? []).filter((t) => now - t < 60_000);
  if (timestamps.length >= RATE_LIMIT_PER_MINUTE) return false;
  timestamps.push(now);
  rateLimitMap.set(ipOrId, timestamps);
  return true;
}

function sse(frame: ReleaseStepStreamEvent): string {
  return `data: ${JSON.stringify(frame)}\n\n`;
}

interface ReleaseStepRequestBody {
  stage?: number;
  round?: number;
  feelingName?: string;
  bodyLocation?: string;
  startIntensity?: number | null;
  currentIntensity?: number | null;
  lastUserInput?: string;
  language?: AppLanguage | string;
}

async function handlePost(request: Request): Promise<Response> {
  const clientIdentifier =
    request.headers.get("x-forwarded-for") ?? request.headers.get("user-agent") ?? "client";

  let body: ReleaseStepRequestBody = {};
  try {
    body = (await request.json()) as ReleaseStepRequestBody;
  } catch {
    return Response.json(
      { error: "Invalid JSON body", source: "error", fallback: true, errorType: "invalid_request" },
      { status: 400 },
    );
  }

  const language = resolveServerLanguage(body.language);
  const stage = typeof body.stage === "number" ? body.stage : 1;
  const round = typeof body.round === "number" ? body.round : 1;
  const feelingName = typeof body.feelingName === "string" ? body.feelingName.slice(0, 100) : "";
  const bodyLocation = typeof body.bodyLocation === "string" ? body.bodyLocation.slice(0, 100) : "";
  const startIntensity = typeof body.startIntensity === "number" ? body.startIntensity : null;
  const currentIntensity = typeof body.currentIntensity === "number" ? body.currentIntensity : null;
  const rawInput = typeof body.lastUserInput === "string" ? body.lastUserInput : "";
  const lastUserInput = rawInput.slice(0, MAX_INPUT_CHARS);

  const fallbackText = getReleaseStageFallbackText(stage, language);

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (frame: ReleaseStepStreamEvent) =>
        controller.enqueue(encoder.encode(sse(frame)));
      const close = (
        crisis: boolean,
        source: AiResponseSource,
        fallback: boolean,
        errorType?: AiErrorType,
      ) => {
        send({
          type: "done",
          crisis,
          source,
          fallback,
          ...(errorType !== undefined ? { errorType } : {}),
        });
        controller.close();
      };

      try {
        // Crisis pre-check
        if (isCrisis(lastUserInput) || isCrisis(feelingName)) {
          send({ type: "crisis" });
          close(true, "fallback", true, "safety_rule");
          return;
        }

        // Rate limit check
        if (!checkRateLimit(clientIdentifier)) {
          send({ type: "delta", text: fallbackText });
          close(false, "fallback", true, "rate_limited");
          return;
        }

        const apiKey = getGeminiApiKey(request);
        if (!apiKey) {
          logMissingApiKey("release-step");
          send({ type: "delta", text: fallbackText });
          close(false, "fallback", true, "missing_api_key");
          return;
        }

        const ai = createGeminiClient(apiKey);
        const timeoutMs = getGeminiTimeoutMs(request);

        const promptContext =
          language === "en"
            ? [
                `[STAGE INSTRUCTION] Write a gentle, warm message for Stage ${stage}.`,
                `Current practice stage: Stage ${stage}`,
                `Current round: ${round}`,
                feelingName ? `Feeling name: ${feelingName}` : null,
                bodyLocation ? `Body location & texture: ${bodyLocation}` : null,
                startIntensity !== null ? `Starting intensity: ${startIntensity} / 10` : null,
                currentIntensity !== null ? `Current intensity: ${currentIntensity} / 10` : null,
                lastUserInput
                  ? `User's recent choice or words: "${lastUserInput}"`
                  : "User moved to this stage.",
                `Write 2-4 short sentences in natural everyday English following Stage ${stage}, with at most ONE gentle question, no headings and no bullet lists.`,
              ]
                .filter(Boolean)
                .join("\n")
            : [
                `【当前阶段指示】请针对 Stage ${stage} 给出温暖温和的回复。`,
                `当前练习阶段: Stage ${stage}`,
                `当前释放轮次: 第 ${round} 轮`,
                feelingName ? `情绪名称: ${feelingName}` : null,
                bodyLocation ? `身体部位与体感: ${bodyLocation}` : null,
                startIntensity !== null ? `初始强度: ${startIntensity} / 10` : null,
                currentIntensity !== null ? `当前强度: ${currentIntensity} / 10` : null,
                lastUserInput ? `用户刚才的选择或表达: "${lastUserInput}"` : "用户推进到了此阶段",
                `请严格按照 Stage ${stage} 的指南撰写一条 2-4 句的简体中文简短回复，最多提一个温和的问题，不带任何标题与列表。`,
              ]
                .filter(Boolean)
                .join("\n");

        let fullText = "";
        let streamErrorType: AiErrorType | undefined;

        try {
          await runWithTimeout(timeoutMs, async (abortSignal) => {
            const responseStream = await ai.models.generateContentStream({
              model: GEMINI_MODEL,
              contents: [{ role: "user", parts: [{ text: promptContext }] }],
              config: {
                systemInstruction: getReleaseStepSystemPrompt(language),
                temperature: 0.8,
                thinkingConfig: { thinkingBudget: 0 },
                maxOutputTokens: 260,
                abortSignal,
              },
            });

            for await (const chunk of responseStream) {
              const text = chunk.text;
              if (text) {
                fullText += text;
                send({ type: "delta", text });
              }
            }
          });
        } catch (streamErr) {
          const classified = classifyGeminiError(streamErr);
          logAiError("release-step", classified);
          streamErrorType = classified.errorType;
        }

        if (!fullText.trim()) {
          if (!streamErrorType) {
            console.warn("[mellow-ai:release-step] empty stream output; returning fallback");
            streamErrorType = "invalid_response";
          }
          send({ type: "delta", text: fallbackText });
          close(false, "fallback", true, streamErrorType);
          return;
        }

        if (streamErrorType) {
          close(false, "fallback", true, streamErrorType);
          return;
        }

        close(false, "ai", false);
      } catch (err) {
        const classified = classifyGeminiError(err);
        logAiError("release-step", classified);
        send({ type: "delta", text: fallbackText });
        close(false, "fallback", true, classified.errorType);
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export const Route = createFileRoute("/api/release-step")({
  server: {
    handlers: {
      POST: ({ request }) => handlePost(request),
    },
  },
});
