import { useEffect, useRef, useState } from "react";
import { journeyEntries, sampleMeals, type Meal } from "./mock";
import type { EatingExperienceType, TimeOfDayType } from "@/shared/eating-map-taxonomy";

export type JourneyEntry = {
  id: string;
  date: string;
  mood: string;
  moodLabel: string;
  type: string;
  text: string;
  dateKey?: string;
  timestamp?: number;
  updatedAt?: number;
  emotions?: string[];
  hadEatingUrge?: "yes" | "a_little" | "no";
  responseToFeelings?: string;
  whatHelped?: string;
  noteToSelf?: string;
  copingMethods?: string[];
  copingHelpful?: boolean | null;
  reflectionAnswers?: {
    howFeeling?: string;
    emotionsText?: string;
    eatingUrges?: string;
    howResponded?: string;
    whatHelped?: string;
    messageToSelf?: string;
  };
};

export type TriggerLogEntry = {
  id: string;
  dateKey: string;
  date: string;
  timestamp: number;
  updatedAt?: number;
  emotions: string[];
  eatingExperience: EatingExperienceType;
  situations: string[];
  timeOfDay: TimeOfDayType;
  copingMethods: string[];
  copingHelpful: boolean | null;
  note: string;
};

export type MilestoneItem = {
  id: string;
  dateKey: string;
  date: string;
  timestamp: number;
  title: string;
  note?: string;
  category: "awareness" | "self_kindness" | "coping" | "custom";
};

export type AiFeedbackItem = {
  id: string;
  scope: "map" | "weekly" | "monthly";
  helpful: boolean;
  note?: string;
  timestamp: number;
};

export type DailyMoodMap = Record<string, { mood: string; timestamp: number }>;

export const STORE_SYNC_EVENT = "mellow-store-updated";

export function notifyStoreUpdated(key?: string) {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(STORE_SYNC_EVENT, { detail: { key } }));
  } catch {
    // ignore
  }
}

/** State mirrored to localStorage. Reads after mount to avoid hydration mismatch and syncs across hooks. */
export function usePersistentState<T>(key: string, initial: () => T) {
  const [value, setValue] = useState<T>(initial);
  const loaded = useRef(false);
  const skipNextWrite = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        skipNextWrite.current = true;
        setValue(JSON.parse(raw) as T);
      }
    } catch {
      /* ignore broken data */
    }
    loaded.current = true;

    const handleSync = (evt: Event) => {
      const custom = evt as CustomEvent<{ key?: string }>;
      if (custom.detail?.key && custom.detail.key !== key) return;
      try {
        const raw = localStorage.getItem(key);
        skipNextWrite.current = true;
        setValue(raw ? (JSON.parse(raw) as T) : initial());
      } catch {
        // ignore
      }
    };

    window.addEventListener(STORE_SYNC_EVENT, handleSync);
    return () => window.removeEventListener(STORE_SYNC_EVENT, handleSync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!loaded.current) return;
    if (skipNextWrite.current) {
      skipNextWrite.current = false;
      return;
    }
    try {
      localStorage.setItem(key, JSON.stringify(value));
      notifyStoreUpdated(key);
    } catch {
      /* storage full */
    }
  }, [key, value]);

  return [value, setValue] as const;
}

export const MEALS_KEY = "mellow-meals";
export const JOURNEY_KEY = "mellow-journey";
export const DAILY_MOODS_KEY = "mellow-daily-moods";
export const RELEASE_SESSIONS_KEY = "mellow-release-sessions";
export const COMPANION_DAILY_KEY = "mellow-companion-daily";
export const COMPANION_CHAT_KEY = "mellow-companion-chat";
export const ROOT_INSIGHTS_KEY = "mellow-root-insights";
export const SUPPORT_SUBMISSIONS_KEY = "mellow-support-submissions";
export const SUPPORT_LAST_SHOWN_KEY = "mellow-support-last-shown";
export const TRIGGER_LOGS_KEY = "mellow-trigger-logs";
export const MILESTONES_KEY = "mellow-milestones";
export const AI_FEEDBACK_KEY = "mellow-ai-feedback";
export const MOOD_NOTE_CACHE_KEY = "mellow-mood-note-cache";
export const EATING_MAP_CACHE_KEY = "mellow-eating-map-cache";
export const GROWTH_REFLECTION_CACHE_KEY = "mellow-growth-reflection-cache";

export const ALL_MELLOW_STORAGE_KEYS = [
  MEALS_KEY,
  JOURNEY_KEY,
  DAILY_MOODS_KEY,
  RELEASE_SESSIONS_KEY,
  COMPANION_DAILY_KEY,
  COMPANION_CHAT_KEY,
  ROOT_INSIGHTS_KEY,
  SUPPORT_SUBMISSIONS_KEY,
  SUPPORT_LAST_SHOWN_KEY,
  TRIGGER_LOGS_KEY,
  MILESTONES_KEY,
  AI_FEEDBACK_KEY,
  MOOD_NOTE_CACHE_KEY,
  EATING_MAP_CACHE_KEY,
  GROWTH_REFLECTION_CACHE_KEY,
] as const;

export const seedMeals = (): Meal[] => sampleMeals.map((m) => ({ ...m }));
export const seedJourney = (): JourneyEntry[] =>
  journeyEntries.map((e, i) => ({ ...e, id: `j${i}` }));
export const seedTriggerLogs = (): TriggerLogEntry[] => [];
export const seedMilestones = (): MilestoneItem[] => [];
export const seedFeedbacks = (): AiFeedbackItem[] => [];

export function todayLabel(d: Date = new Date()) {
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function toDateKey(d: Date = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Append an entry to the journey from other pages (outside the journey hook). */
export function addJourneyEntry(entry: Omit<JourneyEntry, "id" | "date">) {
  let list: JourneyEntry[];
  try {
    list = JSON.parse(localStorage.getItem(JOURNEY_KEY) ?? "null") ?? seedJourney();
  } catch {
    list = seedJourney();
  }
  const now = new Date();
  localStorage.setItem(
    JOURNEY_KEY,
    JSON.stringify([
      {
        ...entry,
        id: newId(),
        date: todayLabel(now),
        dateKey: entry.dateKey ?? toDateKey(now),
        timestamp: entry.timestamp ?? now.getTime(),
      },
      ...list,
    ]),
  );
  notifyStoreUpdated(JOURNEY_KEY);
}

export type ReleaseSessionRecord = {
  id: string;
  timestamp: number;
  feelingName: string;
  bodyLocation: string;
  startIntensity: number | null;
  currentIntensity: number | null;
  careChoice?: string;
};

/** Record a structured release practice session for the day */
export function addReleaseSession(session: Omit<ReleaseSessionRecord, "id" | "timestamp">) {
  try {
    const raw = localStorage.getItem(RELEASE_SESSIONS_KEY);
    const map: Record<string, ReleaseSessionRecord[]> = raw ? JSON.parse(raw) : {};
    const k = toDateKey();
    const existing = map[k] ?? [];
    existing.unshift({
      id: newId(),
      timestamp: Date.now(),
      ...session,
    });
    map[k] = existing;
    localStorage.setItem(RELEASE_SESSIONS_KEY, JSON.stringify(map));
    notifyStoreUpdated(RELEASE_SESSIONS_KEY);
  } catch {
    // ignore
  }
}

export type CompanionDailyRecord = {
  count: number;
  themes: string[];
  lastTimestamp: number;
};

/** Record a companion chat message for daily count & theme tracking */
export function recordCompanionChatDay(themeOrText?: string) {
  try {
    const raw = localStorage.getItem(COMPANION_DAILY_KEY);
    const map: Record<string, CompanionDailyRecord> = raw ? JSON.parse(raw) : {};
    const k = toDateKey();
    const current = map[k] ?? { count: 0, themes: [], lastTimestamp: Date.now() };

    let detectedTheme = "";
    if (themeOrText) {
      const lower = themeOrText.toLowerCase();
      if (themeOrText.includes("压力") || lower.includes("stress")) detectedTheme = "压力";
      else if (
        themeOrText.includes("累") ||
        themeOrText.includes("疲惫") ||
        lower.includes("tired")
      )
        detectedTheme = "疲惫";
      else if (themeOrText.includes("安慰") || lower.includes("comfort")) detectedTheme = "被安慰";
      else if (themeOrText.includes("休息") || lower.includes("rest") || lower.includes("break"))
        detectedTheme = "休息一下";
      else if (
        themeOrText.includes("孤独") ||
        themeOrText.includes("孤单") ||
        lower.includes("lonely") ||
        lower.includes("alone")
      )
        detectedTheme = "孤独";
      else if (themeOrText.includes("自责") || lower.includes("guilt")) detectedTheme = "自我接纳";
      else if (themeOrText.includes("乐趣") || lower.includes("joy")) detectedTheme = "一点乐趣";
      else detectedTheme = "心情倾诉";
    }

    const updatedThemes = Array.from(
      new Set([...current.themes, ...(detectedTheme ? [detectedTheme] : [])]),
    );

    map[k] = {
      count: current.count + 1,
      themes: updatedThemes,
      lastTimestamp: Date.now(),
    };
    localStorage.setItem(COMPANION_DAILY_KEY, JSON.stringify(map));
    notifyStoreUpdated(COMPANION_DAILY_KEY);
  } catch {
    // ignore
  }
}

export function clearInsightCaches(storage: Storage = localStorage) {
  try {
    storage.removeItem(EATING_MAP_CACHE_KEY);
    storage.removeItem(GROWTH_REFLECTION_CACHE_KEY);
    storage.removeItem(MOOD_NOTE_CACHE_KEY);
  } catch {
    // ignore
  }
}

export function clearTriggerMapData(storage: Storage = localStorage) {
  storage.removeItem(TRIGGER_LOGS_KEY);
  storage.removeItem(EATING_MAP_CACHE_KEY);
  notifyStoreUpdated(TRIGGER_LOGS_KEY);
}

export function clearMealData(storage: Storage = localStorage) {
  storage.setItem(MEALS_KEY, JSON.stringify([]));
  storage.removeItem(EATING_MAP_CACHE_KEY);
  storage.removeItem(GROWTH_REFLECTION_CACHE_KEY);
  notifyStoreUpdated(MEALS_KEY);
}

export function clearDiaryAndJourneyData(storage: Storage = localStorage) {
  storage.setItem(JOURNEY_KEY, JSON.stringify([]));
  storage.removeItem(ROOT_INSIGHTS_KEY);
  storage.removeItem(RELEASE_SESSIONS_KEY);
  storage.removeItem(COMPANION_DAILY_KEY);
  storage.removeItem(MILESTONES_KEY);
  storage.removeItem(AI_FEEDBACK_KEY);
  storage.removeItem(GROWTH_REFLECTION_CACHE_KEY);
  notifyStoreUpdated(JOURNEY_KEY);
}

export function clearAllMellowUserData(storage: Storage = localStorage) {
  for (const key of ALL_MELLOW_STORAGE_KEYS) {
    storage.removeItem(key);
  }
  // Remove dynamic per-day summary cache keys
  const keysToRemove: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k && k.startsWith("mellow-summary-")) {
      keysToRemove.push(k);
    }
  }
  for (const k of keysToRemove) {
    storage.removeItem(k);
  }
  // Set empty arrays for seeded collections so cleared state stays empty rather than re-seeding mock entries
  storage.setItem(MEALS_KEY, JSON.stringify([]));
  storage.setItem(JOURNEY_KEY, JSON.stringify([]));
  notifyStoreUpdated();
}

export function exportAllMellowData(storage: Storage = localStorage): string {
  const payload: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    app: "Mellow",
    note: "Private on-device export. Stored locally in your browser.",
    data: {},
  };
  const dataBag = payload["data"] as Record<string, unknown>;
  for (const key of ALL_MELLOW_STORAGE_KEYS) {
    const raw = storage.getItem(key);
    if (raw !== null) {
      try {
        dataBag[key] = JSON.parse(raw);
      } catch {
        dataBag[key] = raw;
      }
    }
  }
  return JSON.stringify(payload, null, 2);
}
