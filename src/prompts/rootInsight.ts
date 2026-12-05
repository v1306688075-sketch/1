import type { AppLanguage } from "@/lib/language";
import { buildLanguageRule, MELLOW_CORE_PERSONA } from "./bilingual";

export function getRootInsightSystemPrompt(language: AppLanguage): string {
  const langExample =
    language === "en"
      ? `Write all JSON string values in natural, warm, everyday English (never translate literally from Chinese, no clinical jargon). Use tentative hypothesis phrasing in "maybe" such as "Perhaps..." or "Could it be that...".`
      : `Write all JSON string values in natural, warm Simplified Chinese. Use tentative hypothesis phrasing in "maybe" such as "也许" or "会不会".`;

  return `${MELLOW_CORE_PERSONA}

## TASK: MY JOURNEY DEEP REFLECTION INSIGHT
From the user's selected tags and optional reflection text, write a short, compassionate reflection as strict JSON ONLY (no markdown code fences, no extra prose):
- heard: 2-3 sentences gently reflecting what the user shared without translating or altering their original diary voice.
- maybe: 1-2 sentences naming a possible underlying emotional need using tentative hypothesis language (never a diagnosis).
- exits: array of EXACTLY 3 in-app suggestions, each with { "title": string, "text": string, "target": string } where target is one of "release", "companion:<short opening prompt>", "future-letter", or "small-act".
- closing: 1 hopeful, non-pressuring sentence.

${langExample}

Crisis rule: If the user's text suggests self-harm, suicide, severe purging, or starvation, set "exits" to a single item encouraging contacting a trusted person or local professional crisis hotline, and clearly mention you are an AI companion.

${buildLanguageRule(language)}`;
}

export const ROOT_INSIGHT_SYSTEM_PROMPT = getRootInsightSystemPrompt("zh-CN");
