import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { AppLanguage } from "@/lib/language";
import { resolveServerLanguage } from "@/prompts/bilingual";
import { buildCompanionSystemPrompt } from "@/prompts/companionChat";
import {
  detectCompanionIntent,
  isCrisisMessage,
  isTransientOrFallbackTurn,
  sanitizeHistoryForApi,
  type ChatTurnInput,
} from "@/shared/chat-context";
import { computeCompanionFallback } from "@/shared/fallback";
import type { AiErrorType, AiResponseSource, CompanionStreamEvent } from "@/shared/response-types";
import {
  COMPANION_GEMINI_MODEL,
  classifyGeminiError,
  createGeminiClient,
  diagnoseGeminiApiKey,
  getGeminiTimeoutMs,
  logAiError,
  logMissingApiKey,
  resolveRuntimeEnvVar,
  runWithTimeout,
} from "@/server/gemini";

const MAX_MESSAGE_CHARS = 1000;
const RATE_LIMIT_PER_MINUTE = 15;
const HISTORY_TURNS = 20;

const CRISIS_MESSAGES: Record<AppLanguage, string> = {
  "zh-CN":
    "听到你现在这么痛苦，我很担心你的安全。此刻请先停下来，联系身边你信任的家人或朋友，或立即拨打当地心理援助热线（如中国大陆心理援助热线 400-161-9995 / 希望24热线 400-161-9995，或急救电话 120 / 110）。我只是 AI 陪伴，不能替代专业救助，但请一定向身边的人或专业人员求助。",
  en: "Hearing how much pain you are in right now, your safety matters above everything else. Please reach out right now to a trusted friend or family member, or contact your local crisis hotline or emergency services (such as 988 in the US/Canada or your local emergency number). I am an AI companion and cannot replace professional care, so please connect with real-world support right away.",
};

const RATE_LIMIT_MESSAGES: Record<AppLanguage, string> = {
  "zh-CN": "消息发送得有点快，当前触发了频率限制，请稍等片刻再点击重试。",
  en: "You're sending messages a little quickly and hit a temporary rate limit. Please wait a moment and tap Retry.",
};

function sse(frame: CompanionStreamEvent): string {
  return `data: ${JSON.stringify(frame)}\n\n`;
}

const inMemoryRateLimits = new Map<string, number[]>();

function checkRateLimit(id: string): boolean {
  const now = Date.now();
  const timestamps = (inMemoryRateLimits.get(id) ?? []).filter((t) => now - t < 60_000);
  if (timestamps.length >= RATE_LIMIT_PER_MINUTE) return false;
  timestamps.push(now);
  inMemoryRateLimits.set(id, timestamps);
  return true;
}

function userClient(token: string, request: Request) {
  const url = resolveRuntimeEnvVar("SUPABASE_URL", request);
  const key = resolveRuntimeEnvVar("SUPABASE_PUBLISHABLE_KEY", request);
  if (!url || !key) return null;
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: { Authorization: `Bearer ${token}` },
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) {
          h.delete("Authorization");
        }
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

async function ignoreRejection(promiseLike: PromiseLike<unknown>): Promise<void> {
  try {
    await promiseLike;
  } catch {
    // ignore background persistence failure
  }
}

async function handlePost(request: Request): Promise<Response> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const supabase = userClient(token, request);
  let userId = "guest";
  if (supabase && token && token !== "local-token") {
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (userData?.user) userId = userData.user.id;
    } catch {
      // fallback to guest
    }
  }

  let message = "";
  let hasExplicitHistory = false;
  let bodyHistory: ChatTurnInput[] = [];
  let language: AppLanguage = "zh-CN";
  try {
    const body = (await request.json()) as {
      message?: unknown;
      history?: unknown;
      language?: unknown;
    };
    if (typeof body.message === "string") message = body.message.trim();
    language = resolveServerLanguage(body.language);
    if (Array.isArray(body.history)) {
      hasExplicitHistory = true;
      bodyHistory = body.history
        .filter(
          (m): m is ChatTurnInput =>
            Boolean(m) &&
            typeof (m as { content?: unknown }).content === "string" &&
            ((m as { role?: unknown }).role === "user" ||
              (m as { role?: unknown }).role === "assistant"),
        )
        .map((m) => ({
          ...(typeof m.id === "string" ? { id: m.id } : {}),
          role: m.role,
          content: m.content,
          ...(typeof m.fallback === "boolean" ? { fallback: m.fallback } : {}),
          ...(typeof m.source === "string" ? { source: m.source } : {}),
          ...(typeof m.crisis === "boolean" ? { crisis: m.crisis } : {}),
        }));
    }
  } catch {
    return Response.json(
      { error: "invalid body", source: "error", fallback: true, errorType: "invalid_request" },
      { status: 400 },
    );
  }
  if (!message || message.length > MAX_MESSAGE_CHARS) {
    return Response.json(
      {
        error: "message too long or empty",
        source: "error",
        fallback: true,
        errorType: "invalid_request",
      },
      { status: 400 },
    );
  }

  const crisisMessage = CRISIS_MESSAGES[language];
  const rateLimitMessage = RATE_LIMIT_MESSAGES[language];

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (frame: CompanionStreamEvent) => controller.enqueue(encoder.encode(sse(frame)));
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

      // Resolve history before potential fallback so context-appropriate fallback avoids repetition
      let rawHistory: ChatTurnInput[] = bodyHistory;
      if (!hasExplicitHistory && supabase && userId !== "guest") {
        try {
          const { data: historyRows } = await supabase
            .from("companion_messages")
            .select("role, content")
            .order("created_at", { ascending: false })
            .limit(HISTORY_TURNS);
          rawHistory = (historyRows ?? []).reverse() as ChatTurnInput[];
        } catch {
          // ignore
        }
      }

      const recentAssistantReplies = rawHistory
        .filter((m) => m.role === "assistant" && m.id !== "init" && m.content.trim().length > 0)
        .map((m) => m.content)
        .slice(-4);

      const recentGenuineReplies = rawHistory
        .filter((m) => m.role === "assistant" && !isTransientOrFallbackTurn(m))
        .map((m) => m.content)
        .slice(-3);

      const contextualFallback = computeCompanionFallback({
        message,
        history: rawHistory,
        language,
        recentAssistantReplies,
      });

      try {
        // 1. Crisis pre-check (never blocked by rate limit or delegated to ordinary fallback)
        if (isCrisisMessage(message)) {
          if (supabase && userId !== "guest") {
            await ignoreRejection(
              supabase.from("companion_messages").insert([
                { user_id: userId, role: "user", content: message, crisis: true },
                { user_id: userId, role: "assistant", content: crisisMessage, crisis: true },
              ]),
            );
          }
          send({ type: "delta", text: crisisMessage });
          close(true, "fallback", true, "safety_rule");
          return;
        }

        // 2. Rate limit check
        const rateKey =
          userId !== "guest" ? userId : (request.headers.get("x-forwarded-for") ?? "guest");
        if (!checkRateLimit(rateKey)) {
          send({ type: "delta", text: rateLimitMessage });
          close(false, "fallback", true, "rate_limited");
          return;
        }

        if (supabase && userId !== "guest") {
          await ignoreRejection(
            supabase
              .from("companion_messages")
              .insert({ user_id: userId, role: "user", content: message }),
          );
        }

        const keyDiag = diagnoseGeminiApiKey(request);
        if (!keyDiag.apiKey) {
          logMissingApiKey(
            "companion-chat",
            keyDiag.status === "placeholder" ? "placeholder" : "missing",
          );
          send({ type: "delta", text: contextualFallback });
          close(false, "fallback", true, "missing_api_key");
          return;
        }
        const apiKey = keyDiag.apiKey;

        const ai = createGeminiClient(apiKey);
        const timeoutMs = getGeminiTimeoutMs(request);

        const priorContents = sanitizeHistoryForApi(rawHistory, message, {
          maxTurns: HISTORY_TURNS,
        });
        const intent = detectCompanionIntent(message, rawHistory);
        const systemInstruction = buildCompanionSystemPrompt(language, {
          suggestedMode: intent.mode,
          topicHint: intent.topic,
          recentAssistantReplies: recentGenuineReplies,
        });

        const contents = [...priorContents, { role: "user" as const, parts: [{ text: message }] }];

        let fullText = "";
        let blocked = false;

        try {
          await runWithTimeout(timeoutMs, async (abortSignal) => {
            const responseStream = await ai.models.generateContentStream({
              model: COMPANION_GEMINI_MODEL,
              contents,
              config: {
                systemInstruction,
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
          const errString = String(streamErr);
          if (errString.toLowerCase().includes("safety")) {
            blocked = true;
          } else {
            throw streamErr;
          }
        }

        if (blocked) {
          if (supabase && userId !== "guest") {
            await ignoreRejection(
              supabase.from("companion_messages").insert({
                user_id: userId,
                role: "assistant",
                content: crisisMessage,
                crisis: true,
              }),
            );
          }
          send({ type: "delta", text: crisisMessage });
          close(true, "fallback", true, "safety_rule");
          return;
        }

        // Empty non-safety stream response: never pretend it's a crisis or real AI reply
        if (!fullText.trim()) {
          console.warn(
            "[mellow-ai:companion-chat] empty stream output; returning contextual fallback",
          );
          send({ type: "delta", text: contextualFallback });
          close(false, "fallback", true, "invalid_response");
          return;
        }

        if (supabase && userId !== "guest") {
          await ignoreRejection(
            supabase.from("companion_messages").insert({
              user_id: userId,
              role: "assistant",
              content: fullText,
            }),
          );
        }
        close(false, "ai", false);
      } catch (error) {
        // Real error stays server-side (sanitized, never logging private messages or keys)
        const classified = classifyGeminiError(error);
        logAiError("companion-chat", classified);
        send({
          type: "error",
          message: contextualFallback,
          source: "error",
          fallback: true,
          errorType: classified.errorType,
        });
        controller.close();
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

export const Route = createFileRoute("/api/companion-chat")({
  server: {
    handlers: {
      POST: ({ request }) => handlePost(request),
    },
  },
});
