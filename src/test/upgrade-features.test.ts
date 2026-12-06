import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  analyzeEmotionalEatingMap,
  analyzeGrowthPeriod,
  buildUnifiedTimeline,
  compareSevenVsThirtyDays,
  resolveEntryDateKey,
  type UnifiedDataSnapshot,
} from "@/shared/analytics";
import {
  EATING_MAP_CACHE_KEY,
  GROWTH_REFLECTION_CACHE_KEY,
  JOURNEY_KEY,
  MEALS_KEY,
  MILESTONES_KEY,
  TRIGGER_LOGS_KEY,
  clearAllMellowUserData,
  clearDiaryAndJourneyData,
  clearMealData,
  clearTriggerMapData,
  exportAllMellowData,
  toDateKey,
} from "@/lib/store";
import {
  computeEatingMapFallback,
  computeGrowthReflectionFallback,
  readCachedAiJson,
  writeCachedAiJson,
} from "@/shared/fallback";
import type { EatingMapInsightResponse, GrowthReflectionResponse } from "@/shared/response-types";

const mockGenerateContent = vi.fn();

vi.mock("@google/genai", () => {
  return {
    GoogleGenAI: vi.fn().mockImplementation(function GoogleGenAIMock() {
      return {
        models: {
          generateContent: mockGenerateContent,
          generateContentStream: vi.fn(),
        },
      };
    }),
  };
});

import { Route as EatingMapRoute } from "@/routes/api/eating-map-insights";
import { Route as GrowthReflectionRoute } from "@/routes/api/growth-reflection";

type PostRouteHandler = (ctx: { request: Request }) => Promise<Response>;

function getPostHandler(route: unknown): PostRouteHandler {
  const options = (
    route as {
      options?: { server?: { handlers?: { POST?: PostRouteHandler } } };
    }
  ).options;
  const handler = options?.server?.handlers?.POST;
  if (!handler) {
    throw new Error("POST handler missing on route");
  }
  return handler;
}

function makeJsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function emptySnapshot(): UnifiedDataSnapshot {
  return {
    meals: [],
    dailyMoods: {},
    triggerLogs: [],
    releaseSessions: {},
    companionDaily: {},
    journeyEntries: [],
    milestones: [],
    feedbacks: [],
  };
}

describe("Emotional Eating Map & Growth Journey Upgrade", () => {
  const refDate = new Date(2026, 10, 25, 14, 0, 0); // 2026-11-25
  const originalKey = process.env["GEMINI_API_KEY"];

  beforeEach(() => {
    localStorage.clear();
    mockGenerateContent.mockReset();
    delete process.env["GEMINI_API_KEY"];
  });

  afterEach(() => {
    if (originalKey !== undefined) process.env["GEMINI_API_KEY"] = originalKey;
    else delete process.env["GEMINI_API_KEY"];
    vi.restoreAllMocks();
  });

  describe("1. Empty-state & insufficient-data honesty", () => {
    it("never fabricates stats or comparisons when records are empty or sparse", () => {
      const empty = emptySnapshot();
      const mapEmpty = analyzeEmotionalEatingMap(empty, {
        rangeDays: 30,
        referenceDate: refDate,
      });
      expect(mapEmpty.totalMapRecords).toBe(0);
      expect(mapEmpty.hasSufficientData).toBe(false);
      expect(mapEmpty.topEmotions).toEqual([]);
      expect(mapEmpty.urgeTriggers).toEqual([]);

      const comparisonEmpty = compareSevenVsThirtyDays(empty, refDate);
      expect(comparisonEmpty.hasEnoughForComparison).toBe(false);
      expect(comparisonEmpty.sevenDayCount).toBe(0);
      expect(comparisonEmpty.thirtyDayCount).toBe(0);

      const fallback = computeEatingMapFallback(mapEmpty, "en");
      expect(fallback.insufficientData).toBe(true);
      expect(fallback.observation).toContain("aren't enough entries");

      const weeklyEmpty = analyzeGrowthPeriod(empty, "weekly", refDate);
      expect(weeklyEmpty.hasSufficientData).toBe(false);
      const weeklyFallback = computeGrowthReflectionFallback(weeklyEmpty, "zh-CN");
      expect(weeklyFallback.insufficientData).toBe(true);
      expect(weeklyFallback.progressSummary).toContain("不会凭空补写");
    });

    it("resolves M月D日 labels cleanly relative to reference date without placing past labels in the future", () => {
      expect(resolveEntryDateKey(undefined, "10月31日", undefined, refDate)).toBe("2026-10-31");
      expect(resolveEntryDateKey(undefined, "12月28日", undefined, refDate)).toBe("2025-12-28");
    });
  });

  describe("2. Unified data integration, edit/delete propagation & 7d vs 30d analytics", () => {
    it("integrates meals, moods, trigger logs, release sessions, reflections, and milestones without duplicate counting", () => {
      const todayKey = toDateKey(refDate); // 2026-11-25
      const snap: UnifiedDataSnapshot = {
        meals: [
          {
            id: "m-today",
            time: "11月25日 · 晚餐 21:30",
            dateKey: todayKey,
            clock: "21:30",
            name: "Noodles",
            feeling: "疲惫",
            hunger: "不太饿",
            note: "Late night after work",
            ranges: [],
            emotions: ["tiredness", "stress"],
            eatingExperience: "emotional_urge",
            situations: ["working", "late_evening"],
            timeOfDay: "nighttime",
            copingMethods: ["breathing"],
            copingHelpful: true,
          },
        ],
        dailyMoods: {
          [todayKey]: { mood: "疲惫", timestamp: refDate.getTime() },
        },
        triggerLogs: [
          {
            id: "t-1",
            dateKey: "2026-11-24",
            date: "11月24日",
            timestamp: new Date(2026, 10, 24, 15, 0).getTime(),
            emotions: ["anxiety"],
            eatingExperience: "overeating",
            situations: ["alone"],
            timeOfDay: "afternoon",
            copingMethods: ["journaling"],
            copingHelpful: true,
            note: "Felt anxious alone",
          },
          {
            id: "t-old",
            dateKey: "2026-11-05",
            date: "11月5日",
            timestamp: new Date(2026, 10, 5, 20, 0).getTime(),
            emotions: ["loneliness"],
            eatingExperience: "emotional_urge",
            situations: ["at_home"],
            timeOfDay: "evening",
            copingMethods: ["walking"],
            copingHelpful: false,
            note: "Evening boredom",
          },
        ],
        releaseSessions: {
          [todayKey]: [
            {
              id: "r-1",
              timestamp: refDate.getTime() - 1000,
              feelingName: "焦虑",
              bodyLocation: "胸口",
              startIntensity: 7,
              currentIntensity: 4,
            },
          ],
        },
        companionDaily: {},
        journeyEntries: [
          {
            id: "j-1",
            date: "11月25日",
            dateKey: todayKey,
            timestamp: refDate.getTime(),
            mood: "🌿",
            moodLabel: "平静",
            type: "随笔",
            text: "Noticed stress before eating",
            emotions: ["stress"],
            hadEatingUrge: "a_little",
            copingMethods: ["gentle_kindness"],
            copingHelpful: true,
          },
        ],
        milestones: [
          {
            id: "ms-1",
            dateKey: todayKey,
            date: "11月25日",
            timestamp: refDate.getTime(),
            title: "I recognized that I was stressed rather than hungry",
            category: "awareness",
          },
        ],
        feedbacks: [],
      };

      const timeline = buildUnifiedTimeline(snap, refDate);
      expect(timeline.length).toBe(6);

      const map30 = analyzeEmotionalEatingMap(snap, { rangeDays: 30, referenceDate: refDate });
      expect(map30.hasSufficientData).toBe(true);
      expect(map30.totalMapRecords).toBe(5); // 1 meal + 2 triggerLogs + 1 release + 1 journey with emotions/urge
      expect(map30.urgeTriggers.length).toBeGreaterThan(0);
      expect(map30.copingStats.find((c) => c.id === "journaling")?.helpfulRate).toBe(100);
      expect(map30.copingStats.find((c) => c.id === "walking")?.helpfulRate).toBe(0);

      // Verify dailyMood "疲惫" on todayKey is NOT double counted because meal m-today already carries "tiredness" on todayKey
      const tirednessMetric = map30.topEmotions.find((e) => e.id === "tiredness");
      expect(tirednessMetric?.count).toBe(1);

      const cmp = compareSevenVsThirtyDays(snap, refDate);
      expect(cmp.hasEnoughForComparison).toBe(true);
      expect(cmp.sevenDayCount).toBe(4);
      expect(cmp.thirtyDayCount).toBe(5);
      expect(cmp.softenedEmotions).toContain("loneliness");

      // Simulate deleting a trigger log -> stats update cleanly
      const afterDelete: UnifiedDataSnapshot = {
        ...snap,
        triggerLogs: snap.triggerLogs.filter((t) => t.id !== "t-1"),
      };
      const mapAfterDelete = analyzeEmotionalEatingMap(afterDelete, {
        rangeDays: 30,
        referenceDate: refDate,
      });
      expect(mapAfterDelete.totalMapRecords).toBe(4);
      expect(mapAfterDelete.experienceCounts.overeating).toBe(0);
    });
  });

  describe("3. AI endpoints, honest fallback labeling & AI-only cache protection", () => {
    it("skips Gemini call and returns fallback=true when data is insufficient", async () => {
      process.env["GEMINI_API_KEY"] = "valid-test-key";
      const res = await getPostHandler(EatingMapRoute)({
        request: makeJsonRequest("http://localhost/api/eating-map-insights", {
          stats: { hasSufficientData: false, totalMapRecords: 1 },
          language: "en",
        }),
      });
      const json = (await res.json()) as EatingMapInsightResponse;
      expect(res.status).toBe(200);
      expect(json.source).toBe("fallback");
      expect(json.fallback).toBe(true);
      expect(json.insufficientData).toBe(true);
      expect(mockGenerateContent).not.toHaveBeenCalled();
    });

    it("returns source='ai', fallback=false on valid Gemini output and caches only AI responses", async () => {
      process.env["GEMINI_API_KEY"] = "valid-test-key";
      mockGenerateContent.mockResolvedValueOnce({
        text: JSON.stringify({
          factsSummary: ["Stress appeared 3 times in your saved logs."],
          observation: "In your notes, late evening stress often appeared alongside urges.",
          gentlePossibilities: ["Perhaps your body was asking for decompression after work."],
          copingHighlight: "Breathing pauses were marked helpful twice.",
          nextGentleIdea: "Pause for two slow breaths before deciding what feels kind.",
        }),
      });

      const res = await getPostHandler(EatingMapRoute)({
        request: makeJsonRequest("http://localhost/api/eating-map-insights", {
          stats: {
            hasSufficientData: true,
            totalMapRecords: 4,
            topEmotions: [{ id: "stress", count: 3, share: 75 }],
            urgeTriggers: [{ emotion: "stress", situation: "working", count: 2 }],
            frequentSituations: [{ id: "working", count: 2, share: 50 }],
            timeOfDayPatterns: [{ timeOfDay: "nighttime", totalCount: 3, urgeCount: 2 }],
            copingStats: [
              {
                id: "breathing",
                count: 2,
                helpfulCount: 2,
                unhelpfulCount: 0,
                unratedCount: 0,
                helpfulRate: 100,
              },
            ],
          },
          language: "en",
        }),
      });
      const json = (await res.json()) as EatingMapInsightResponse;
      expect(json.source).toBe("ai");
      expect(json.fallback).toBe(false);
      expect(json.observation).toContain("late evening stress");

      // Refuses to cache fallback response, caches valid AI response by fingerprint
      expect(
        writeCachedAiJson(localStorage, EATING_MAP_CACHE_KEY, "k1", "fp1", {
          ...json,
          source: "fallback",
          fallback: true,
        }),
      ).toBe(false);

      expect(writeCachedAiJson(localStorage, EATING_MAP_CACHE_KEY, "k1", "fp1", json)).toBe(true);
      expect(readCachedAiJson(localStorage, EATING_MAP_CACHE_KEY, "k1", "fp1")).not.toBeNull();
      expect(readCachedAiJson(localStorage, EATING_MAP_CACHE_KEY, "k1", "fp2-changed")).toBeNull();
    });

    it("handles 402 quota exhaustion cleanly on /api/growth-reflection without leaking diary text", async () => {
      process.env["GEMINI_API_KEY"] = "AQ.SecretKeyShouldNotLeak12345";
      const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      mockGenerateContent.mockRejectedValueOnce(
        Object.assign(new Error("RESOURCE_EXHAUSTED"), { status: 402 }),
      );

      const res = await getPostHandler(GrowthReflectionRoute)({
        request: makeJsonRequest("http://localhost/api/growth-reflection", {
          stats: {
            period: "weekly",
            startDateKey: "2026-11-19",
            endDateKey: "2026-11-25",
            totalRecords: 4,
            daysWithCheckIns: 3,
            hasSufficientData: true,
            topEmotions: [{ id: "tiredness", count: 2, share: 50 }],
            recentReflections: [{ dateKey: "2026-11-25", text: "PRIVATE_REFLECTION_DO_NOT_LOG" }],
          },
          language: "zh-CN",
        }),
      });
      const json = (await res.json()) as GrowthReflectionResponse;
      expect(res.status).toBe(200);
      expect(json.source).toBe("fallback");
      expect(json.fallback).toBe(true);
      expect(json.errorType).toBe("quota_exhausted");
      expect(json.nextStep).toBeTruthy();

      const logged = JSON.stringify(errSpy.mock.calls);
      expect(logged).not.toContain("SecretKeyShouldNotLeak12345");
      expect(logged).not.toContain("PRIVATE_REFLECTION_DO_NOT_LOG");
    });
  });

  describe("4. Privacy controls: export & granular/full data deletion", () => {
    it("exports JSON backup and clears granular or all storage keys cleanly", () => {
      localStorage.setItem(MEALS_KEY, JSON.stringify([{ id: "m1" }]));
      localStorage.setItem(TRIGGER_LOGS_KEY, JSON.stringify([{ id: "t1" }]));
      localStorage.setItem(JOURNEY_KEY, JSON.stringify([{ id: "j1" }]));
      localStorage.setItem(MILESTONES_KEY, JSON.stringify([{ id: "ms1" }]));
      localStorage.setItem(GROWTH_REFLECTION_CACHE_KEY, JSON.stringify({ test: 1 }));

      const exported = JSON.parse(exportAllMellowData(localStorage)) as {
        app: string;
        data: Record<string, unknown>;
      };
      expect(exported.app).toBe("Mellow");
      expect(exported.data[MEALS_KEY]).toEqual([{ id: "m1" }]);
      expect(exported.data[MILESTONES_KEY]).toEqual([{ id: "ms1" }]);

      clearTriggerMapData(localStorage);
      expect(localStorage.getItem(TRIGGER_LOGS_KEY)).toBeNull();
      expect(localStorage.getItem(MEALS_KEY)).not.toBeNull();

      clearMealData(localStorage);
      expect(JSON.parse(localStorage.getItem(MEALS_KEY) ?? "null")).toEqual([]);

      clearDiaryAndJourneyData(localStorage);
      expect(JSON.parse(localStorage.getItem(JOURNEY_KEY) ?? "null")).toEqual([]);
      expect(localStorage.getItem(MILESTONES_KEY)).toBeNull();
      expect(localStorage.getItem(GROWTH_REFLECTION_CACHE_KEY)).toBeNull();

      clearAllMellowUserData(localStorage);
      expect(JSON.parse(localStorage.getItem(MEALS_KEY) ?? "null")).toEqual([]);
      expect(JSON.parse(localStorage.getItem(JOURNEY_KEY) ?? "null")).toEqual([]);
    });
  });
});
