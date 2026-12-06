import type { AppLanguage } from "@/lib/language";

export type CompanionMode = "daily" | "emotional" | "eating_urge" | "self_reflection";

export type CompanionTopicHint =
  | "daily_rest"
  | "daily_weather"
  | "daily_food"
  | "daily_question"
  | "daily_general"
  | "emotional"
  | "eating_urge"
  | "self_reflection"
  | "crisis";

export interface ChatTurnInput {
  id?: string;
  role: "user" | "assistant";
  content: string;
  fallback?: boolean;
  source?: string;
  crisis?: boolean;
}

export interface GeminiContentPart {
  role: "user" | "model";
  parts: Array<{ text: string }>;
}

const CRISIS_PATTERNS = [
  "自杀",
  "不想活",
  "想死",
  "轻生",
  "结束生命",
  "伤害自己",
  "自残",
  "割腕",
  "跳楼",
  "催吐",
  "绝食",
  "suicide",
  "kill myself",
  "end my life",
  "want to die",
  "self-harm",
  "self harm",
  "hurt myself",
  "purge",
];

const EATING_URGE_PATTERNS = [
  "想吃",
  "吃饱",
  "暴食",
  "暴饮暴食",
  "停不下来",
  "控制不住吃",
  "嘴馋",
  "食欲",
  "吃太多",
  "撑",
  "内疚",
  "自责",
  "愧疚",
  "零食",
  "夜宵",
  "binge",
  "overeating",
  "overeat",
  "craving",
  "urge to eat",
  "keep eating",
  "already full",
  "stuffed",
  "guilty after eating",
  "food guilt",
  "emotional eating",
];

const SELF_REFLECTION_PATTERNS = [
  "每次",
  "总是",
  "我发现",
  "规律",
  "为什么我",
  "原因",
  "觉察",
  "触发",
  "昨天",
  "前几天",
  "也有这种感觉",
  "模式",
  "习惯",
  "怎么应对",
  "怎么办",
  "pattern",
  "trigger",
  "every time",
  "i noticed",
  "notice that",
  "why do i",
  "same feeling",
  "reflect",
  "awareness",
];

const EMOTIONAL_PATTERNS = [
  "压力",
  "焦虑",
  "烦",
  "累",
  "疲惫",
  "好累",
  "心累",
  "难过",
  "伤心",
  "委屈",
  "孤单",
  "孤独",
  "崩溃",
  "紧张",
  "害怕",
  "不安",
  "沮丧",
  "低落",
  "烦躁",
  "失眠",
  "难受",
  "压抑",
  "喘不过气",
  "stress",
  "stressed",
  "anxious",
  "anxiety",
  "overwhelmed",
  "lonely",
  "alone",
  "sad",
  "tired",
  "exhausted",
  "frustrated",
  "upset",
  "worried",
  "depressed",
  "tense",
];

const DAILY_REST_PATTERNS = [
  "休息一下",
  "歇一会",
  "歇会儿",
  "休息一会儿",
  "发呆",
  "摸鱼",
  "躺平",
  "小睡",
  "take a break",
  "rest a bit",
  "take a rest",
  "have a rest",
  "nap",
];

const DAILY_WEATHER_PATTERNS = [
  "天气",
  "晴天",
  "阳光",
  "下雨",
  "下雪",
  "刮风",
  "好冷",
  "好热",
  "微风",
  "阴天",
  "weather",
  "sunny",
  "rainy",
  "rain",
  "warm today",
  "nice day",
];

const CONTEXTUAL_QUESTION_PATTERNS = [
  "应该做什么",
  "该做什么",
  "做点什么好",
  "有什么建议",
  "what should i do",
  "what can i do",
];

const KNOWN_STATIC_ERROR_TEXTS = new Set<string>([
  "刚才我走神了，可以再说一次吗？",
  "Sorry, my mind wandered for a moment—could you say that again?",
  "我听到了，谢谢你愿意告诉我。此刻就先让自己慢慢呼吸，不用急着做任何决定，我一直在这里陪着你。",
  "I hear you, and thank you for sharing that with me. Let yourself take a slow breath right now—there's no rush to figure anything out. I'm right here with you.",
]);

export function isCrisisMessage(text: string): boolean {
  const lower = text.toLowerCase();
  return CRISIS_PATTERNS.some((k) => lower.includes(k.toLowerCase()));
}

export function detectCompanionIntent(
  latestMessage: string,
  history: readonly ChatTurnInput[] = [],
): { mode: CompanionMode; topic: CompanionTopicHint } {
  const lower = latestMessage.trim().toLowerCase();

  if (isCrisisMessage(lower)) {
    return { mode: "emotional", topic: "crisis" };
  }

  const hasEatingSignal = EATING_URGE_PATTERNS.some((p) => lower.includes(p));
  const hasReflectionSignal = SELF_REFLECTION_PATTERNS.some((p) => lower.includes(p));
  const hasEmotionalSignal = EMOTIONAL_PATTERNS.some((p) => lower.includes(p));

  const recentUserText = history
    .filter((m) => m.role === "user")
    .slice(-4)
    .map((m) => m.content.toLowerCase())
    .join(" ");

  const historyHadEating = EATING_URGE_PATTERNS.some((p) => recentUserText.includes(p));
  const historyHadEmotion = EMOTIONAL_PATTERNS.some((p) => recentUserText.includes(p));

  if (hasEatingSignal && hasReflectionSignal) {
    return { mode: "self_reflection", topic: "self_reflection" };
  }
  if (hasEatingSignal) {
    return { mode: "eating_urge", topic: "eating_urge" };
  }
  if (hasReflectionSignal && (historyHadEating || historyHadEmotion)) {
    return { mode: "self_reflection", topic: "self_reflection" };
  }
  if (hasEmotionalSignal) {
    return { mode: "emotional", topic: "emotional" };
  }
  if (hasReflectionSignal) {
    return { mode: "self_reflection", topic: "self_reflection" };
  }
  if (DAILY_REST_PATTERNS.some((p) => lower.includes(p))) {
    return { mode: "daily", topic: "daily_rest" };
  }
  if (DAILY_WEATHER_PATTERNS.some((p) => lower.includes(p))) {
    return { mode: "daily", topic: "daily_weather" };
  }
  if (CONTEXTUAL_QUESTION_PATTERNS.some((p) => lower.includes(p))) {
    if (historyHadEating) {
      return { mode: "eating_urge", topic: "daily_question" };
    }
    if (historyHadEmotion) {
      return { mode: "emotional", topic: "daily_question" };
    }
    return { mode: "daily", topic: "daily_question" };
  }

  return { mode: "daily", topic: "daily_general" };
}

export function isTransientOrFallbackTurn(turn: ChatTurnInput): boolean {
  if (turn.id === "init") return true;
  if (turn.fallback === true) return true;
  if (turn.source === "fallback" || turn.source === "error") return true;
  const trimmed = turn.content.trim();
  if (!trimmed) return true;
  if (turn.role === "assistant" && KNOWN_STATIC_ERROR_TEXTS.has(trimmed)) return true;
  return false;
}

/**
 * Normalizes prior turns so Gemini receives:
 * - Only real conversational turns (no static init greeting, no fallback/error messages)
 * - No duplicate of the latest user message at the tail
 * - Strictly alternating user -> model roles starting with "user"
 * - Bounded turn count & character budget, preserving a brief anchor summary if long history is trimmed
 */
export function sanitizeHistoryForApi(
  rawHistory: readonly ChatTurnInput[],
  latestUserMessage: string,
  options: { maxTurns?: number; maxChars?: number } = {},
): GeminiContentPart[] {
  const maxTurns = options.maxTurns ?? 20;
  const maxChars = options.maxChars ?? 8000;
  const normalizedLatest = latestUserMessage.trim();

  // 1. Filter out synthetic greeting, empty turns, and fallback/error placeholders
  const clean: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const item of rawHistory) {
    if (!item || (item.role !== "user" && item.role !== "assistant")) continue;
    if (isTransientOrFallbackTurn(item)) continue;
    const text = item.content.trim();
    if (!text) continue;
    clean.push({ role: item.role, content: text });
  }

  // 2. Remove trailing duplicate if caller already appended the latest user message to history
  while (clean.length > 0) {
    const tail = clean[clean.length - 1];
    if (tail && tail.role === "user" && tail.content === normalizedLatest) {
      clean.pop();
    } else {
      break;
    }
  }

  // 3. Enforce leading "user" role (Gemini requires conversation history to start with user)
  while (clean.length > 0 && clean[0]?.role === "assistant") {
    clean.shift();
  }

  if (clean.length === 0) {
    return [];
  }

  // 4. Coalesce consecutive same-role turns so user/model strictly alternate
  const alternating: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const turn of clean) {
    const prev = alternating[alternating.length - 1];
    if (prev && prev.role === turn.role) {
      if (prev.content !== turn.content) {
        prev.content = `${prev.content}\n${turn.content}`;
      }
    } else {
      alternating.push({ ...turn });
    }
  }

  // Ensure the history ends on an assistant turn before we append the new user turn
  // (If it ends on user because a prior assistant turn failed, keep it merged/separated cleanly)
  // Note: If history ends on `user`, appending `user` again would create user->user.
  // So if the last history item is `user`, fold it into an earlier note or keep clean alternation.
  let droppedTurns: Array<{ role: "user" | "assistant"; content: string }> = [];
  let kept = alternating;

  if (kept.length > maxTurns) {
    const splitAt = kept.length - maxTurns;
    droppedTurns = kept.slice(0, splitAt);
    kept = kept.slice(splitAt);
  }

  // Respect char budget from newest backwards
  let totalChars = 0;
  let startIndex = kept.length;
  for (let i = kept.length - 1; i >= 0; i--) {
    const len = kept[i]?.content.length ?? 0;
    if (totalChars + len > maxChars && startIndex < kept.length) {
      break;
    }
    totalChars += len;
    startIndex = i;
  }

  if (startIndex > 0) {
    droppedTurns = [...droppedTurns, ...kept.slice(0, startIndex)];
    kept = kept.slice(startIndex);
  }

  // Kept must start with a "user" turn
  while (kept.length > 0 && kept[0]?.role === "assistant") {
    const shifted = kept.shift();
    if (shifted) droppedTurns.push(shifted);
  }

  // If kept ends on "user", append a brief placeholder model acknowledgement? Better: fold dangling unanswered user message into dropped context so user->user never happens
  if (kept.length > 0 && kept[kept.length - 1]?.role === "user") {
    const dangling = kept.pop();
    if (dangling) droppedTurns.push(dangling);
  }

  // If older user turns were dropped due to length, preserve a concise factual recap on the first kept user turn
  if (droppedTurns.length > 0 && kept.length > 0 && kept[0]?.role === "user") {
    const earlierUserSnippets = droppedTurns
      .filter((t) => t.role === "user")
      .slice(-3)
      .map((t) => t.content.slice(0, 60))
      .join(" / ");
    if (earlierUserSnippets) {
      kept[0] = {
        role: "user",
        content: `[Earlier in this conversation user mentioned: ${earlierUserSnippets}]\n${kept[0].content}`,
      };
    }
  }

  return kept.map((t) => ({
    role: t.role === "assistant" ? "model" : "user",
    parts: [{ text: t.content }],
  }));
}

/**
 * Determines whether the active conversation contains genuine emotional expression,
 * eating-urge exploration, or personal reflection worth saving to Growth Journey.
 * Prevents the save button from appearing on casual weather/greeting/rest chats.
 */
export function hasMeaningfulReflection(messages: readonly ChatTurnInput[]): boolean {
  const realUserMsgs = messages.filter((m) => m.role === "user" && !isTransientOrFallbackTurn(m));
  if (realUserMsgs.length === 0) return false;

  const hasSubstantiveSignal = realUserMsgs.some((m) => {
    const intent = detectCompanionIntent(m.content, realUserMsgs);
    if (intent.mode !== "daily") return true;
    // Longer thoughtful personal sharing (>36 chars) even without exact keyword hits
    return m.content.trim().length >= 36;
  });

  if (!hasSubstantiveSignal) return false;

  // Require at least one non-empty genuine assistant reply or multi-turn reflection
  const hasRealAssistantReply = messages.some(
    (m) => m.role === "assistant" && !isTransientOrFallbackTurn(m),
  );
  return hasRealAssistantReply || realUserMsgs.length >= 2;
}

export function buildJourneyReflectionDraft(
  messages: readonly ChatTurnInput[],
  language: AppLanguage,
): string {
  const userMsgs = messages.filter((m) => m.role === "user" && !isTransientOrFallbackTurn(m));
  const aiMsgs = messages.filter((m) => m.role === "assistant" && !isTransientOrFallbackTurn(m));

  const meaningfulUserMsgs = userMsgs.filter((m) => {
    const intent = detectCompanionIntent(m.content, userMsgs);
    return intent.mode !== "daily" || m.content.trim().length >= 24;
  });
  const selectedUserMsgs = (meaningfulUserMsgs.length > 0 ? meaningfulUserMsgs : userMsgs).slice(
    -2,
  );
  const lastAi = aiMsgs[aiMsgs.length - 1]?.content.trim() ?? "";

  const userSummary = selectedUserMsgs.map((m) => m.content.trim()).join("；");

  if (language === "en") {
    const lines: string[] = [];
    if (userSummary) lines.push(`What I noticed: ${userSummary}`);
    if (lastAi) lines.push(`Companion perspective: ${lastAi}`);
    return lines.join("\n");
  }

  const lines: string[] = [];
  if (userSummary) lines.push(`此刻的感受与觉察：${userSummary}`);
  if (lastAi) lines.push(`对话里的温和启发：${lastAi}`);
  return lines.join("\n");
}

export function computeReflectionFingerprint(messages: readonly ChatTurnInput[]): string {
  return messages
    .filter((m) => !isTransientOrFallbackTurn(m))
    .map((m) => `${m.role}:${m.content.trim()}`)
    .join("|");
}
