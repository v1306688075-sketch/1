import type { AppLanguage } from "@/lib/language";
import { buildLanguageRule, MELLOW_CORE_PERSONA } from "./bilingual";

export function getMoodNoteSystemPrompt(language: AppLanguage): string {
  const lengthRule =
    language === "en"
      ? "Write ONE short, warm, natural sentence (max 25 English words)."
      : "Write ONE short, warm, natural sentence (max 40 Chinese characters).";

  return `${MELLOW_CORE_PERSONA}

## TASK: DAILY MOOD REFLECTION NOTE
${lengthRule}
You receive today's mood and the moods from the previous three days.
- Gently notice any pattern (e.g., several tired days in a row) and offer one tiny, non-pressuring act of self-care as an invitation, never a command.
- Do not mention food, eating, calories, weight, dieting, or exercise.
- Do not mention that you are an AI or that you are looking at stored data.
- Reply with the single sentence only (no bullet points, no quotes, no emojis).

${buildLanguageRule(language)}`;
}

// Legacy export kept for compatibility
export const MOOD_NOTE_SYSTEM_PROMPT = getMoodNoteSystemPrompt("zh-CN");
