import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Check,
  HeartHandshake,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Sprout,
  X,
} from "lucide-react";
import { AppShell } from "@/components/mellow/AppShell";
import { Button } from "@/components/ui/button";
import { addJourneyEntry, newId, recordCompanionChatDay } from "@/lib/store";
import { useLanguage, type AppLanguage } from "@/lib/language";
import {
  CHAT_STORAGE_KEY,
  FALLBACK_ERROR_BY_LANG,
  FOOTER_NOTE_BY_LANG,
  OPENING_MESSAGE_BY_LANG,
  QUICK_CHIPS_BY_LANG,
  SAVED_REFLECTIONS_KEY,
  getOrCreateChatSessionId,
  resetChatSessionId,
  type CompanionMessage,
  type CompanionStreamEvent,
} from "@/lib/companion-shared";
import {
  buildJourneyReflectionDraft,
  computeReflectionFingerprint,
  hasMeaningfulReflection,
} from "@/shared/chat-context";
import type { AiErrorType, AiResponseSource } from "@/shared/response-types";

export const Route = createFileRoute("/urge")({
  head: () => ({
    meta: [
      { title: "情绪陪伴 · Mellow" },
      {
        name: "description",
        content: "想吃东西或情绪涌上来时，温柔陪伴与倾听，不评判、不限制。",
      },
      { property: "og:title", content: "情绪陪伴 · Mellow" },
      { property: "og:description", content: "我在这儿。此刻你想聊聊吗？" },
    ],
  }),
  component: UrgeChatPage,
});

function createDefaultMessages(lang: AppLanguage): CompanionMessage[] {
  return [
    {
      id: "init",
      role: "assistant",
      content: OPENING_MESSAGE_BY_LANG[lang],
      crisis: false,
    },
  ];
}

function getFallbackBadgeLabel(errorType: AiErrorType | undefined, isEn: boolean): string {
  if (isEn) {
    switch (errorType) {
      case "missing_api_key":
        return "AI API key not configured · Basic local fallback (not model-generated)";
      case "invalid_api_key":
        return "Invalid AI API key · Basic local fallback (check GEMINI_API_KEY)";
      case "auth_failed":
        return "AI authentication failed · Basic local fallback (check API key permissions)";
      case "quota_exhausted":
        return "AI quota reached · Basic local fallback (not personalized)";
      case "rate_limited":
        return "Sending too quickly · Please wait a moment and retry";
      case "timeout":
        return "AI request timed out · Basic local fallback";
      case "invalid_response":
        return "Invalid AI response · Basic local fallback";
      default:
        return "AI service unavailable · Basic local fallback (not model-generated)";
    }
  }
  switch (errorType) {
    case "missing_api_key":
      return "AI 服务未配置密钥 · 当前为本地基础回应（非模型生成）";
    case "invalid_api_key":
      return "AI 密钥无效 · 当前为本地基础回应（请检查 GEMINI_API_KEY）";
    case "auth_failed":
      return "AI 服务鉴权失败 · 当前为本地基础回应（请检查密钥权限）";
    case "quota_exhausted":
      return "AI 额度暂时耗尽 · 当前为本地基础回应（未做个性化分析）";
    case "rate_limited":
      return "发送频率过快 · 请稍等片刻后点击重试";
    case "timeout":
      return "AI 网络请求超时 · 当前为本地基础回应";
    case "invalid_response":
      return "AI 返回内容异常 · 当前为本地基础回应";
    default:
      return "AI 服务暂不可用 · 当前为本地基础回应（非模型生成）";
  }
}

function normalizeLoadedMessages(rawList: unknown[]): CompanionMessage[] {
  const out: CompanionMessage[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const role = rec["role"] === "user" || rec["role"] === "assistant" ? rec["role"] : null;
    const content =
      typeof rec["content"] === "string"
        ? rec["content"]
        : typeof rec["text"] === "string"
          ? rec["text"]
          : "";
    if (!role) continue;
    out.push({
      id: typeof rec["id"] === "string" ? rec["id"] : newId(),
      role,
      content,
      crisis: Boolean(rec["crisis"]),
      ...(typeof rec["replyToId"] === "string" ? { replyToId: rec["replyToId"] } : {}),
      ...(rec["source"] === "ai" || rec["source"] === "fallback" || rec["source"] === "error"
        ? { source: rec["source"] as AiResponseSource }
        : {}),
      ...(typeof rec["fallback"] === "boolean" ? { fallback: rec["fallback"] } : {}),
      ...(typeof rec["errorType"] === "string"
        ? { errorType: rec["errorType"] as AiErrorType }
        : {}),
      ...(typeof rec["failedUserText"] === "string"
        ? { failedUserText: rec["failedUserText"] }
        : {}),
      ...(typeof rec["timestamp"] === "number" ? { timestamp: rec["timestamp"] } : {}),
    });
  }
  return out;
}

function UrgeChatPage() {
  const { language, setLanguage, isEn } = useLanguage();
  const [messages, setMessages] = useState<CompanionMessage[]>(() =>
    createDefaultMessages("zh-CN"),
  );
  const [sessionId, setSessionId] = useState<string>("init-session");
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [activeStreamId, setActiveStreamId] = useState<string | null>(null);
  const [savedFingerprints, setSavedFingerprints] = useState<string[]>([]);
  const [showReflectionEditor, setShowReflectionEditor] = useState(false);
  const [reflectionDraft, setReflectionDraft] = useState("");
  const [saveSuccessMsg, setSaveSuccessMsg] = useState("");

  const chatEndRef = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);
  const sendingRef = useRef(false);

  // Load chat history, session ID, and saved fingerprints from localStorage
  useEffect(() => {
    try {
      setSessionId(getOrCreateChatSessionId());
      const raw = localStorage.getItem(CHAT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed) && parsed.length > 0) {
          const normalized = normalizeLoadedMessages(parsed);
          if (normalized.length > 0) {
            setMessages(normalized);
          }
        }
      }
      const savedRaw = localStorage.getItem(SAVED_REFLECTIONS_KEY);
      if (savedRaw) {
        const parsedSaved = JSON.parse(savedRaw) as unknown;
        if (Array.isArray(parsedSaved)) {
          setSavedFingerprints(parsedSaved.filter((s): s is string => typeof s === "string"));
        }
      }
      const prefill = sessionStorage.getItem("mellow-chat-prefill");
      if (prefill) {
        setInput(prefill);
        sessionStorage.removeItem("mellow-chat-prefill");
      }
    } catch {
      // ignore parse errors
    }
    loaded.current = true;
  }, []);

  // Keep only the fresh unstarted greeting synced with UI language; preserve active conversation untouched
  useEffect(() => {
    if (!loaded.current) return;
    setMessages((prev) => {
      if (prev.length === 1 && prev[0]?.id === "init") {
        const nextContent = OPENING_MESSAGE_BY_LANG[language];
        if (prev[0].content !== nextContent) {
          return [{ ...prev[0], content: nextContent }];
        }
      }
      return prev;
    });
  }, [language]);

  // Save chat history to localStorage
  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // ignore storage full
    }
  }, [messages]);

  // Smooth scroll on new messages; avoid jitter while streaming tokens
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: streaming ? "auto" : "smooth",
      block: "end",
    });
  }, [messages.length, streaming, showReflectionEditor]);

  // Clear / reset conversation and start a fresh isolated session
  const handleReset = () => {
    if (sendingRef.current || streaming) return;
    const newSess = resetChatSessionId();
    setSessionId(newSess);
    setMessages(createDefaultMessages(language));
    setInput("");
    setShowReflectionEditor(false);
    setReflectionDraft("");
    setSaveSuccessMsg("");
    try {
      localStorage.removeItem(CHAT_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  // Send message (or retry a failed/fallback turn in-place without duplicating bubbles)
  const handleSend = async (overrideText?: string, retryAssistantId?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sendingRef.current || streaming) return;

    sendingRef.current = true;
    setStreaming(true);
    if (!overrideText && !retryAssistantId) {
      setInput("");
    }
    setShowReflectionEditor(false);
    setSaveSuccessMsg("");

    let historyBeforeTurn: CompanionMessage[] = [];
    let targetAssistantId = retryAssistantId ?? "";
    let targetUserId = "";

    if (retryAssistantId) {
      const idx = messages.findIndex((m) => m.id === retryAssistantId);
      const targetAssistant = idx >= 0 ? messages[idx] : undefined;
      targetUserId = targetAssistant?.replyToId ?? "";
      const userIdx = targetUserId
        ? messages.findIndex((m) => m.id === targetUserId)
        : Math.max(0, idx - 1);
      historyBeforeTurn = messages.slice(0, Math.max(0, userIdx));

      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id !== retryAssistantId) return msg;
          const { source: _s, fallback: _f, errorType: _e, failedUserText: _ft, ...rest } = msg;
          return {
            ...rest,
            content: "",
            crisis: false,
          };
        }),
      );
    } else {
      const userMessageId = newId();
      targetUserId = userMessageId;
      targetAssistantId = newId();

      const userMessage: CompanionMessage = {
        id: userMessageId,
        role: "user",
        content: text,
        crisis: false,
        timestamp: Date.now(),
      };

      const initialAssistantMessage: CompanionMessage = {
        id: targetAssistantId,
        role: "assistant",
        content: "",
        crisis: false,
        replyToId: userMessageId,
        timestamp: Date.now(),
      };

      historyBeforeTurn = messages;
      recordCompanionChatDay(text);

      setMessages((prev) => {
        // Guard against duplicate user+assistant append for the same replyToId
        const withoutDuplicate = prev.filter((m) => m.replyToId !== userMessageId);
        return [...withoutDuplicate, userMessage, initialAssistantMessage];
      });
    }

    setActiveStreamId(targetAssistantId);
    const fallbackErr = FALLBACK_ERROR_BY_LANG[language];

    try {
      const response = await fetch("/api/companion-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          message: text,
          language,
          // Strictly send messages PRIOR to the current user message so latest turn is never duplicated
          history: historyBeforeTurn.slice(-24).map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            ...(m.fallback !== undefined ? { fallback: m.fallback } : {}),
            ...(m.source !== undefined ? { source: m.source } : {}),
            ...(m.crisis !== undefined ? { crisis: m.crisis } : {}),
          })),
        }),
      });

      if (!response.ok || !response.body) {
        throw new Error(`HTTP ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let accumulated = "";
      let isCrisisResponse = false;
      let finalSource: AiResponseSource = "ai";
      let finalFallback = false;
      let finalErrorType: AiErrorType | undefined;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const event of events) {
          const line = event.split("\n").find((l) => l.startsWith("data: "));
          if (!line) continue;
          try {
            const data = JSON.parse(line.slice(6)) as CompanionStreamEvent;
            if (data.type === "delta" && data.text) {
              accumulated += data.text;
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === targetAssistantId ? { ...msg, content: accumulated } : msg,
                ),
              );
            } else if (data.type === "done") {
              isCrisisResponse = Boolean(data.crisis);
              finalSource = data.source;
              finalFallback = Boolean(data.fallback);
              finalErrorType = data.errorType;
            } else if (data.type === "error") {
              finalSource = data.source ?? "error";
              finalFallback = true;
              finalErrorType = data.errorType;
              accumulated = data.message || fallbackErr;
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === targetAssistantId
                    ? {
                        ...msg,
                        content: accumulated,
                        source: finalSource,
                        fallback: true,
                        ...(finalErrorType !== undefined ? { errorType: finalErrorType } : {}),
                        failedUserText: text,
                      }
                    : msg,
                ),
              );
            }
          } catch {
            // ignore malformed SSE frame
          }
        }
      }

      const finalText = accumulated.trim() || fallbackErr;
      if (!accumulated.trim()) {
        finalSource = "error";
        finalFallback = true;
        finalErrorType = finalErrorType ?? "invalid_response";
      }

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === targetAssistantId
            ? {
                ...msg,
                content: finalText,
                crisis: isCrisisResponse,
                source: finalSource,
                fallback: finalFallback,
                ...(finalErrorType !== undefined ? { errorType: finalErrorType } : {}),
                ...(finalFallback || finalSource === "error" ? { failedUserText: text } : {}),
              }
            : msg,
        ),
      );
    } catch (err) {
      console.error("[mellow-chat] send failed", err instanceof Error ? err.name : "Error");
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === targetAssistantId
            ? {
                ...msg,
                content: fallbackErr,
                source: "error",
                fallback: true,
                errorType: "upstream_error",
                failedUserText: text,
              }
            : msg,
        ),
      );
    } finally {
      sendingRef.current = false;
      setStreaming(false);
      setActiveStreamId(null);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleSend();
  };

  const reflectionFingerprint = useMemo(() => computeReflectionFingerprint(messages), [messages]);
  const canShowSaveButton = useMemo(
    () => !streaming && hasMeaningfulReflection(messages),
    [messages, streaming],
  );
  const isCurrentReflectionSaved =
    Boolean(reflectionFingerprint) && savedFingerprints.includes(reflectionFingerprint);

  const handleOpenReflectionEditor = () => {
    if (!canShowSaveButton || isCurrentReflectionSaved) return;
    setReflectionDraft(buildJourneyReflectionDraft(messages, language));
    setShowReflectionEditor(true);
  };

  const handleConfirmSaveToJourney = () => {
    const trimmed = reflectionDraft.trim();
    if (!trimmed || isCurrentReflectionSaved) return;

    addJourneyEntry({
      mood: "🌿",
      moodLabel: isEn ? "Emotional Support" : "冲动陪伴",
      type: "冲动陪伴",
      text: trimmed,
    });

    const nextFingerprints = Array.from(new Set([...savedFingerprints, reflectionFingerprint]));
    setSavedFingerprints(nextFingerprints);
    try {
      localStorage.setItem(SAVED_REFLECTIONS_KEY, JSON.stringify(nextFingerprints.slice(-40)));
    } catch {
      // ignore storage full
    }

    setShowReflectionEditor(false);
    setSaveSuccessMsg(
      isEn ? "Saved this reflection to My Journey 🌿" : "已把这次觉察收进成长日记 🌿",
    );
    setTimeout(() => {
      setSaveSuccessMsg("");
    }, 4500);
  };

  const hasUserSpoken = messages.some((m) => m.role === "user");
  const quickChips = QUICK_CHIPS_BY_LANG[language];

  return (
    <AppShell>
      {/* Header with Title, Quick Language Switch, and Reset action */}
      <header className="fade-up px-6 pt-8 pb-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-brand text-sm italic tracking-[0.2em] text-sage">Gentle Support</p>
            <h1 className="mt-1 text-2xl font-serif text-cocoa">
              {isEn ? "Emotional Support" : "情绪陪伴"}
            </h1>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="inline-flex rounded-full border border-border bg-card p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setLanguage("zh-CN")}
                className={`rounded-full px-2 py-1 transition-colors ${
                  language === "zh-CN"
                    ? "bg-primary text-primary-foreground font-medium"
                    : "text-muted-foreground hover:text-cocoa"
                }`}
              >
                中
              </button>
              <button
                type="button"
                onClick={() => setLanguage("en")}
                className={`rounded-full px-2 py-1 transition-colors ${
                  language === "en"
                    ? "bg-primary text-primary-foreground font-medium"
                    : "text-muted-foreground hover:text-cocoa"
                }`}
              >
                EN
              </button>
            </div>
            <button
              type="button"
              onClick={handleReset}
              disabled={streaming}
              className="press flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:text-cocoa disabled:opacity-50"
              title={isEn ? "Start a new conversation" : "清空并开启新对话"}
            >
              <RotateCcw className="h-3 w-3" />
              {isEn ? "Reset" : "重新开始"}
            </button>
          </div>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          {isEn
            ? "Appetite is never a mistake. Let's pause together and listen to what your body and heart are saying."
            : "食欲从来不是错误。我们只是一起停一停，听听身体和心在说什么。"}
        </p>
      </header>

      {/* Main Chat Stream Container */}
      <div className="space-y-4 px-6 pb-4">
        {messages.map((m) => {
          const isUser = m.role === "user";
          const isThisStreaming = streaming && activeStreamId === m.id;
          const showFallbackNotice =
            !isUser && !isThisStreaming && !m.crisis && (m.fallback || m.source === "error");

          return (
            <div
              key={m.id}
              className={`fade-up flex flex-col ${isUser ? "items-end" : "items-start"}`}
            >
              <div
                className={`flex max-w-[88%] items-start gap-2.5 ${
                  isUser ? "flex-row-reverse" : "flex-row"
                }`}
              >
                {!isUser && (
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sage-soft text-accent-foreground shadow-xs">
                    <HeartHandshake className="h-3.5 w-3.5 text-sage" />
                  </span>
                )}
                <div
                  className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    isUser
                      ? "rounded-tr-xs bg-sage text-white shadow-soft"
                      : m.crisis
                        ? "rounded-tl-xs border border-destructive/30 bg-destructive/10 text-cocoa shadow-soft"
                        : showFallbackNotice
                          ? "rounded-tl-xs border border-amber-300/60 bg-card text-cocoa shadow-soft"
                          : "rounded-tl-xs border border-border bg-card text-cocoa shadow-soft"
                  }`}
                >
                  {m.content ? (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  ) : (
                    <span
                      className="flex items-center gap-1.5 text-xs text-muted-foreground"
                      role="status"
                      aria-live="polite"
                    >
                      <Sparkles className="h-3.5 w-3.5 animate-pulse text-sage" />
                      {isEn ? "Thinking gently…" : "正在组织回复…"}
                    </span>
                  )}

                  {showFallbackNotice && (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <AlertCircle className="h-3 w-3 shrink-0 text-amber-600/80" />
                        <span>{getFallbackBadgeLabel(m.errorType, isEn)}</span>
                      </span>
                      {m.failedUserText && (
                        <button
                          type="button"
                          disabled={streaming}
                          onClick={() => void handleSend(m.failedUserText, m.id)}
                          className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-cocoa transition-colors hover:bg-sage-soft disabled:opacity-50"
                        >
                          <RefreshCw className="h-2.5 w-2.5" />
                          {isEn ? "Retry" : "重试"}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Quick Options Chips: shown before first user message */}
        {!hasUserSpoken && (
          <div className="fade-up pt-2">
            <p className="mb-2 text-xs text-muted-foreground">
              {isEn ? "Or start with what feels closest right now:" : "或者，此刻你最想对我说："}
            </p>
            <div className="flex flex-wrap gap-2">
              {quickChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={streaming}
                  onClick={() => void handleSend(chip)}
                  className="press rounded-full border border-border bg-card px-3.5 py-2 text-xs text-cocoa shadow-soft transition-all hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Review & Edit Reflection Card + Save to Journey Button (only when meaningful reflection exists) */}
        {(canShowSaveButton || saveSuccessMsg) && (
          <div className="fade-up flex flex-col items-center pt-3 pb-1">
            {showReflectionEditor && !isCurrentReflectionSaved && (
              <div className="mb-3 w-full rounded-2xl border border-border bg-card p-4 shadow-soft">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-cocoa">
                    {isEn
                      ? "Review & edit before saving to My Journey"
                      : "确认或修改后再收进成长日记"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowReflectionEditor(false)}
                    className="rounded-full p-1 text-muted-foreground hover:bg-background hover:text-cocoa"
                    aria-label={isEn ? "Close" : "关闭"}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <textarea
                  value={reflectionDraft}
                  onChange={(e) => setReflectionDraft(e.target.value)}
                  rows={4}
                  maxLength={1000}
                  className="w-full resize-none rounded-xl border border-border bg-background p-3 text-xs leading-relaxed text-cocoa outline-none focus:border-sage"
                  placeholder={
                    isEn ? "Write or adjust your reflection…" : "可以按自己的话调整这段觉察记录…"
                  }
                />
                <div className="mt-2.5 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowReflectionEditor(false)}
                    className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-cocoa"
                  >
                    {isEn ? "Cancel" : "取消"}
                  </button>
                  <button
                    type="button"
                    disabled={!reflectionDraft.trim()}
                    onClick={handleConfirmSaveToJourney}
                    className="rounded-full bg-sage px-3.5 py-1.5 text-xs font-medium text-white transition-opacity hover:bg-sage/90 disabled:opacity-40"
                  >
                    {isEn ? "Confirm Save" : "确认收进日记"}
                  </button>
                </div>
              </div>
            )}

            {canShowSaveButton && !showReflectionEditor && (
              <button
                type="button"
                onClick={handleOpenReflectionEditor}
                disabled={isCurrentReflectionSaved || streaming}
                className={`press flex items-center gap-2 rounded-full border px-4 py-2 text-xs transition-all ${
                  isCurrentReflectionSaved
                    ? "border-sage bg-sage/10 text-sage"
                    : "border-border bg-secondary/80 text-cocoa hover:bg-accent hover:text-accent-foreground"
                }`}
              >
                {isCurrentReflectionSaved ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-sage" />
                    {isEn ? "Saved to My Journey" : "已保存到成长日记"}
                  </>
                ) : (
                  <>
                    <Sprout className="h-3.5 w-3.5 text-sage" />
                    {isEn ? "Save this reflection to My Journey" : "把这次觉察保存到成长日记"}
                  </>
                )}
              </button>
            )}

            {saveSuccessMsg && (
              <p className="fade-up mt-2 text-[11px] text-sage">
                {saveSuccessMsg}{" "}
                <Link to="/journey" className="underline">
                  {isEn ? "View" : "去查看"}
                </Link>
              </p>
            )}
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* Floating Input Area (sits above bottom nav tabs) */}
      <div className="sticky bottom-20 z-40 px-4">
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 rounded-full border border-border bg-card p-1.5 shadow-soft transition-colors focus-within:border-sage"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={isEn ? "Share whatever is on your mind…" : "说点什么吧，我一直都在…"}
            maxLength={1000}
            disabled={streaming}
            className="flex-1 bg-transparent px-4 py-2 text-sm text-cocoa outline-none placeholder:text-muted-foreground"
          />
          <Button
            type="submit"
            size="icon"
            disabled={streaming || !input.trim()}
            className="h-9 w-9 shrink-0 rounded-full bg-sage text-white transition-opacity hover:bg-sage/90 disabled:opacity-30"
            aria-label={isEn ? "Send" : "发送"}
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>

      {/* Warm Crisis & Psychological Care Disclaimer */}
      <p className="mt-4 px-6 text-center text-[11px] leading-5 text-muted-foreground">
        {FOOTER_NOTE_BY_LANG[language]}
      </p>
    </AppShell>
  );
}
