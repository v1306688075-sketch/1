import type { AppLanguage } from "@/lib/language";
import { buildLanguageRule, MELLOW_CORE_PERSONA } from "./bilingual";

export function getDailySummarySystemPrompt(language: AppLanguage): string {
  const lengthRule =
    language === "en"
      ? "Write ONE warm, grounded, hopeful sentence (max 35 English words) summarizing the user's day."
      : "Write ONE warm, grounded, hopeful sentence (max 60 Chinese characters) summarizing the user's day.";

  return `${MELLOW_CORE_PERSONA}

## TASK: MY JOURNEY DAILY SUMMARY
${lengthRule}
- You receive only high-level labels and counts (never alter, translate, or fabricate user diary text).
- Appreciate the user's effort, pause, and self-awareness. Never judge outcomes.
- Never mention calories, weight, dieting, exercise, or food amounts.
- Reply with the single sentence only (no markdown, no lists, no emojis).

${buildLanguageRule(language)}`;
}

export const DAILY_SUMMARY_SYSTEM_PROMPT = getDailySummarySystemPrompt("zh-CN");
