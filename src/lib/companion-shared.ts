import type { AppLanguage } from "./language";
import type { AiErrorType, AiResponseSource, CompanionStreamEvent } from "@/shared/response-types";

// Shared between the companion chat page, the dev test page and settings.

export const HOTLINES_KEY = "mellow-hotlines";
export const CHAT_STORAGE_KEY = "mellow-companion-chat";
export const CHAT_SESSION_KEY = "mellow-companion-session-id";
export const SAVED_REFLECTIONS_KEY = "mellow-companion-saved-fingerprints";

export const QUICK_CHIPS = ["被安慰", "休息一下", "释放压力", "一点乐趣", "我也说不清"] as const;

export const QUICK_CHIPS_BY_LANG: Record<AppLanguage, readonly string[]> = {
  "zh-CN": ["被安慰", "休息一下", "释放压力", "一点乐趣", "我也说不清"],
  en: [
    "Being comforted",
    "Take a break",
    "Release stress",
    "A little joy",
    "Not sure how to say it",
  ],
};

export const OPENING_MESSAGE = "我在这儿。此刻你想聊聊吗？";

export const OPENING_MESSAGE_BY_LANG: Record<AppLanguage, string> = {
  "zh-CN": "我在这儿。此刻你想聊聊吗？",
  en: "I'm right here. Would you like to talk about what's on your mind?",
};

export const FOOTER_NOTE =
  "如果你正经历强烈的痛苦或有伤害自己的念头，请及时联系身边信任的人或当地专业心理援助热线。";

export const FOOTER_NOTE_BY_LANG: Record<AppLanguage, string> = {
  "zh-CN":
    "如果你正经历强烈的痛苦或有伤害自己的念头，请及时联系身边信任的人或当地专业心理援助热线。",
  en: "If you're experiencing intense distress or thoughts of hurting yourself, please reach out to someone you trust or your local crisis support hotline.",
};

export const FALLBACK_ERROR_BY_LANG: Record<AppLanguage, string> = {
  "zh-CN": "AI 服务暂时连接不上，当前无法生成个性化回复。请稍后点击重试。",
  en: "The AI service is temporarily unavailable right now. Please tap Retry in a moment.",
};

export type CompanionMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  crisis?: boolean;
  replyToId?: string;
  source?: AiResponseSource;
  fallback?: boolean;
  errorType?: AiErrorType;
  failedUserText?: string;
  timestamp?: number;
};

// SSE frames emitted by /api/companion-chat
export type { CompanionStreamEvent };

export function readHotlines(): string {
  try {
    return localStorage.getItem(HOTLINES_KEY) ?? "";
  } catch {
    return "";
  }
}

export function createSessionId(): string {
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getOrCreateChatSessionId(): string {
  try {
    const existing = localStorage.getItem(CHAT_SESSION_KEY);
    if (existing && existing.trim()) return existing;
    const next = createSessionId();
    localStorage.setItem(CHAT_SESSION_KEY, next);
    return next;
  } catch {
    return createSessionId();
  }
}

export function resetChatSessionId(): string {
  const next = createSessionId();
  try {
    localStorage.setItem(CHAT_SESSION_KEY, next);
  } catch {
    // ignore
  }
  return next;
}
