import { describe, expect, it, beforeEach } from "vitest";
import { render, act } from "@testing-library/react";
import { LanguageProvider, useLanguage, LANGUAGE_STORAGE_KEY } from "@/lib/language";
import {
  resolveServerLanguage,
  buildLanguageRule,
  translateMoodForPrompt,
} from "@/prompts/bilingual";
import { getMoodNoteSystemPrompt } from "@/prompts/moodNote";
import { getReleaseStepSystemPrompt, STAGE_FALLBACK_TEXT_BY_LANG } from "@/prompts/releaseStep";
import { getDailySummarySystemPrompt } from "@/prompts/dailySummary";
import { getRootInsightSystemPrompt } from "@/prompts/rootInsight";
import {
  computeRuleFallback,
  computeSummaryFallback,
  computeInsightFallback,
} from "@/shared/fallback";
import { MEALS_KEY, JOURNEY_KEY } from "@/lib/store";

describe("Bilingual AI language synchronization & prompts", () => {
  it("normalizes server language safely", () => {
    expect(resolveServerLanguage("en")).toBe("en");
    expect(resolveServerLanguage("en-US")).toBe("en");
    expect(resolveServerLanguage("zh-CN")).toBe("zh-CN");
    expect(resolveServerLanguage(undefined)).toBe("zh-CN");
  });

  it("generates language rules preserving override & mixed-language stability", () => {
    const zhRule = buildLanguageRule("zh-CN");
    expect(zhRule).toContain("Simplified Chinese (zh-CN)");
    expect(zhRule).toContain("Explicit User Override");
    expect(zhRule).toContain("Mixed-Language & Proper Noun Stability");

    const enRule = buildLanguageRule("en");
    expect(enRule).toContain("English (en)");
    expect(enRule).toContain("Explicit User Override");
    expect(enRule).toContain("Mixed-Language & Proper Noun Stability");
  });

  it("translates mood keys appropriately for prompts", () => {
    expect(translateMoodForPrompt("疲惫", "en")).toBe("Tired");
    expect(translateMoodForPrompt("疲惫", "zh-CN")).toBe("疲惫");
  });

  it("generates distinct zh-CN and en system prompts across all AI modules", () => {
    expect(getMoodNoteSystemPrompt("en")).toContain("English (en)");
    expect(getMoodNoteSystemPrompt("zh-CN")).toContain("Simplified Chinese (zh-CN)");

    expect(getReleaseStepSystemPrompt("en")).toContain("everyday English");
    expect(getReleaseStepSystemPrompt("zh-CN")).toContain("Simplified Chinese");

    expect(getDailySummarySystemPrompt("en")).toContain("English (en)");
    expect(getDailySummarySystemPrompt("zh-CN")).toContain("Simplified Chinese (zh-CN)");

    expect(getRootInsightSystemPrompt("en")).toContain("English (en)");
    expect(getRootInsightSystemPrompt("zh-CN")).toContain("Simplified Chinese (zh-CN)");
  });

  it("provides localized fallbacks in both languages for all AI endpoints", () => {
    expect(computeRuleFallback("疲惫", [{ daysAgo: 1, mood: "疲惫" }], "en")).toMatch(
      /tired|permission|tonight/i,
    );
    expect(computeRuleFallback("疲惫", [{ daysAgo: 1, mood: "疲惫" }], "zh-CN")).toContain("疲惫");

    expect(STAGE_FALLBACK_TEXT_BY_LANG.en[1]).toMatch(/breathe/i);
    expect(STAGE_FALLBACK_TEXT_BY_LANG["zh-CN"][1]).toContain("吸一口气");

    expect(computeSummaryFallback({ moodName: "平静", releaseCount: 1 }, "en")).toMatch(
      /pause|strength/i,
    );
    expect(computeSummaryFallback({ moodName: "平静", releaseCount: 1 }, "zh-CN")).toContain(
      "力量",
    );

    const insightEn = computeInsightFallback(["孤独"], "en");
    expect(insightEn.heard).toMatch(/alone|comfort/i);
    expect(insightEn.exits.length).toBe(3);

    const insightZh = computeInsightFallback(["孤独"], "zh-CN");
    expect(insightZh.heard).toContain("孤单");
    expect(insightZh.exits.length).toBe(3);
  });
});

describe("Test 6: Language switching preserves existing user data", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("switching zh-CN <-> en does not overwrite, translate, or delete saved meals, diary entries, or chat history", () => {
    const sampleMeals = [{ id: "m-keep", time: "11月11日 · 午餐 12:15", name: "番茄牛腩面" }];
    const sampleJourney = [
      {
        id: "j-keep",
        date: "11月11日",
        mood: "🌿",
        moodLabel: "平静",
        type: "随笔",
        text: "今天慢慢吃饭了",
      },
    ];
    const sampleChat = [{ id: "c-keep", role: "user", text: "今天心情不好，特别想吃甜食。" }];

    localStorage.setItem(MEALS_KEY, JSON.stringify(sampleMeals));
    localStorage.setItem(JOURNEY_KEY, JSON.stringify(sampleJourney));
    localStorage.setItem("mellow-companion-chat", JSON.stringify(sampleChat));

    let currentLang = "";
    let switchFn: ((lang: "zh-CN" | "en") => void) | null = null;

    function Probe() {
      const { language, setLanguage } = useLanguage();
      currentLang = language;
      switchFn = setLanguage;
      return null;
    }

    render(
      <LanguageProvider>
        <Probe />
      </LanguageProvider>,
    );

    expect(currentLang).toBe("zh-CN");

    act(() => {
      switchFn?.("en");
    });
    expect(currentLang).toBe("en");
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("en");
    expect(JSON.parse(localStorage.getItem(MEALS_KEY)!)).toEqual(sampleMeals);
    expect(JSON.parse(localStorage.getItem(JOURNEY_KEY)!)).toEqual(sampleJourney);
    expect(JSON.parse(localStorage.getItem("mellow-companion-chat")!)).toEqual(sampleChat);

    act(() => {
      switchFn?.("zh-CN");
    });
    expect(currentLang).toBe("zh-CN");
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("zh-CN");
    expect(JSON.parse(localStorage.getItem(MEALS_KEY)!)).toEqual(sampleMeals);
    expect(JSON.parse(localStorage.getItem(JOURNEY_KEY)!)).toEqual(sampleJourney);
    expect(JSON.parse(localStorage.getItem("mellow-companion-chat")!)).toEqual(sampleChat);
  });
});
