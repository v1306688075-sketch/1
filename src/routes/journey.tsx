import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect, useMemo, useRef } from "react";
import {
  Lock,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ArrowRight,
  HeartHandshake,
  Utensils,
  Feather,
  Smile,
  X,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Sprout,
  Pencil,
  Trash2,
} from "lucide-react";
import { AppShell, PageHeader } from "@/components/mellow/AppShell";
import { Button } from "@/components/ui/button";
import { MoodCat, JournalCat } from "@/components/mellow/MoodCat";
import { GrowthJourneyUpgrade } from "@/components/mellow/GrowthJourneyUpgrade";
import { moods, type Meal } from "@/lib/mock";
import {
  usePersistentState,
  JOURNEY_KEY,
  MEALS_KEY,
  DAILY_MOODS_KEY,
  RELEASE_SESSIONS_KEY,
  COMPANION_DAILY_KEY,
  ROOT_INSIGHTS_KEY,
  SUPPORT_SUBMISSIONS_KEY,
  SUPPORT_LAST_SHOWN_KEY,
  seedJourney,
  seedMeals,
  newId,
  todayLabel,
  toDateKey,
  clearInsightCaches,
  type JourneyEntry,
  type ReleaseSessionRecord,
  type CompanionDailyRecord,
} from "@/lib/store";
import { resolveEntryDateKey } from "@/shared/analytics";
import {
  computeSummaryFallback,
  computeInsightFallback,
  readDailySummaryCache,
  writeDailySummaryCache,
} from "@/shared/fallback";
import type {
  DailySummaryResponse,
  RootInsightApiResponse,
  RootInsightResponse,
} from "@/shared/response-types";
import { useLanguage, type AppLanguage } from "@/lib/language";

export const Route = createFileRoute("/journey")({
  head: () => ({
    meta: [
      { title: "成长日记 · Mellow" },
      {
        name: "description",
        content: "这里的每一句话都只属于你。看见当下的努力，温暖接纳食欲。",
      },
      { property: "og:title", content: "成长日记 · Mellow" },
      { property: "og:description", content: "私密 · 仅自己可见的成长与觉察整理。" },
    ],
  }),
  component: JourneyPage,
});

const DISCLAIMER_TEXT_BY_LANG: Record<AppLanguage, string> = {
  "zh-CN": "我是 AI 陪伴。如果你有更专业的需求，请及时联系身边信任的人，或当地的专业心理援助热线。",
  en: "I'm an AI companion. If you need deeper or professional care, please reach out to someone you trust or your local crisis support hotline.",
};

const WEEKDAYS_ZH = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const WEEKDAYS_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS_EN = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const WEEKDAY_SHORT_ZH = ["一", "二", "三", "四", "五", "六", "日"];
const WEEKDAY_SHORT_EN = ["M", "T", "W", "T", "F", "S", "S"];

const MOOD_EN_MAP: Record<string, string> = {
  轻松: "Light",
  平静: "Calm",
  疲惫: "Tired",
  低落: "Low",
  焦躁: "Restless",
};

const THEME_EN_MAP: Record<string, string> = {
  压力: "Stress",
  疲惫: "Tired",
  被安慰: "Seeking comfort",
  休息一下: "Need a break",
  孤独: "Loneliness",
  自我接纳: "Self-kindness",
  一点乐趣: "A little joy",
  心情倾诉: "Sharing feelings",
};

const ENTRY_TYPE_EN_MAP: Record<string, string> = {
  随笔: "Note",
  觉察练习: "Release",
  饮食: "Meal",
  冲动陪伴: "Support",
};

const FILTER_OPTIONS = [
  { key: "all", zh: "全部", en: "All", matchTypes: [] as string[] },
  { key: "note", zh: "随笔", en: "Note", matchTypes: ["随笔", "Note"] },
  { key: "release", zh: "觉察练习", en: "Release", matchTypes: ["觉察练习", "Release"] },
  { key: "meal", zh: "饮食", en: "Meal", matchTypes: ["饮食", "Meal"] },
  { key: "support", zh: "冲动陪伴", en: "Support", matchTypes: ["冲动陪伴", "Support"] },
] as const;

function formatDisplayDate(d: Date, language: AppLanguage): string {
  if (language === "en") {
    return `${WEEKDAYS_EN[d.getDay()]}, ${MONTHS_EN[d.getMonth()]} ${d.getDate()}`;
  }
  return `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS_ZH[d.getDay()]}`;
}

export type SavedInsightItem = {
  id: string;
  date: string;
  dateKey: string;
  timestamp: number;
  data: RootInsightResponse;
  selectedTags: string[];
};

function JourneyPage() {
  const navigate = useNavigate();
  const { language, isEn } = useLanguage();

  // Date selection state (default is today)
  const today = useMemo(() => new Date(), []);
  const [selectedDate, setSelectedDate] = useState<Date>(today);

  const selectedDateKey = useMemo(() => toDateKey(selectedDate), [selectedDate]);
  const isSelectedToday = useMemo(
    () => toDateKey(today) === selectedDateKey,
    [today, selectedDateKey],
  );
  const selectedDateLabel = useMemo(() => todayLabel(selectedDate), [selectedDate]);

  // Existing Journey entries
  const [entries, setEntries] = usePersistentState<JourneyEntry[]>(JOURNEY_KEY, seedJourney);
  const [meals] = usePersistentState<Meal[]>(MEALS_KEY, seedMeals);

  // Daily records from other features
  const [dailyMoods, setDailyMoods] = useState<Record<string, { mood: string; timestamp: number }>>(
    {},
  );
  const [releaseSessions, setReleaseSessions] = useState<Record<string, ReleaseSessionRecord[]>>(
    {},
  );
  const [companionDaily, setCompanionDaily] = useState<Record<string, CompanionDailyRecord>>({});
  const [savedInsights, setSavedInsights] = useState<SavedInsightItem[]>([]);

  // Daily summary text for selected date
  const [dailySummaryText, setDailySummaryText] = useState<string>("");
  const [isSummaryLoading, setIsSummaryLoading] = useState<boolean>(false);

  // Diary note input & timeline editing
  const [noteText, setNoteText] = useState("");
  const [noteMood, setNoteMood] = useState(moods[1]!);
  const [filter, setFilter] = useState<(typeof FILTER_OPTIONS)[number]["key"]>("all");
  const [timelineDateOnly, setTimelineDateOnly] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editingEntryText, setEditingEntryText] = useState("");
  const diaryInputRef = useRef<HTMLTextAreaElement>(null);

  // Deep reflection modal state
  const [showReflectionModal, setShowReflectionModal] = useState(false);
  const [reflectionStep, setReflectionStep] = useState(1);
  const [step1Choices, setStep1Choices] = useState<string[]>([]);
  const [step1Other, setStep1Other] = useState("");
  const [step2Choices, setStep2Choices] = useState<string[]>([]);
  const [step3Choice, setStep3Choice] = useState("");
  const [step3Other, setStep3Other] = useState("");
  const [step4Text, setStep4Text] = useState("");
  const [step5Text, setStep5Text] = useState("");

  // Reflection result & support modal
  const [activeInsight, setActiveInsight] = useState<RootInsightResponse | null>(null);
  const [isInsightGenerating, setIsInsightGenerating] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [showSmallActModal, setShowSmallActModal] = useState(false);
  const [smallActContent, setSmallActContent] = useState("");
  const [supportChoice, setSupportChoice] = useState<string>("deep-report");
  const [supportContact, setSupportContact] = useState("");
  const [supportConsent, setSupportConsent] = useState(false);
  const [supportSubmitted, setSupportSubmitted] = useState(false);
  const [showInsightsList, setShowInsightsList] = useState(false);

  // Load localStorage data
  useEffect(() => {
    try {
      const rawMoods = localStorage.getItem(DAILY_MOODS_KEY);
      if (rawMoods) setDailyMoods(JSON.parse(rawMoods));

      const rawRelease = localStorage.getItem(RELEASE_SESSIONS_KEY);
      if (rawRelease) setReleaseSessions(JSON.parse(rawRelease));

      const rawCompanion = localStorage.getItem(COMPANION_DAILY_KEY);
      if (rawCompanion) setCompanionDaily(JSON.parse(rawCompanion));

      const rawInsights = localStorage.getItem(ROOT_INSIGHTS_KEY);
      if (rawInsights) setSavedInsights(JSON.parse(rawInsights));
    } catch {
      // ignore
    }
  }, []);

  // Compute stats for selected date
  const dayMoodRecord = dailyMoods[selectedDateKey];
  const dayMeals = useMemo(() => {
    return meals.filter(
      (m) =>
        m.dateKey === selectedDateKey ||
        m.time.includes(selectedDateLabel) ||
        (m.time && m.time.startsWith(selectedDateLabel)),
    );
  }, [meals, selectedDateKey, selectedDateLabel]);

  const dayReleaseSessions = useMemo(() => {
    return releaseSessions[selectedDateKey] ?? [];
  }, [releaseSessions, selectedDateKey]);
  const dayReleaseCount = dayReleaseSessions.length;
  const dayReleaseChange = useMemo(() => {
    if (dayReleaseSessions.length === 0) return null;
    const latest = dayReleaseSessions[0];
    if (latest.startIntensity !== null && latest.currentIntensity !== null) {
      if (latest.currentIntensity < latest.startIntensity) {
        return isEn
          ? `Eased gently from ${latest.startIntensity} to ${latest.currentIntensity}`
          : `从 ${latest.startIntensity} 到 ${latest.currentIntensity}，松了一点点`;
      }
      return isEn
        ? `Held steady at ${latest.currentIntensity}—simply pausing for yourself takes care`
        : `强度维持在 ${latest.currentIntensity}，愿意停下来陪自己已经很不容易`;
    }
    return isEn ? "Completed a release practice" : "完成了释放小练习";
  }, [dayReleaseSessions, isEn]);

  const dayCompanionRecord = companionDaily[selectedDateKey];
  const dayCompanionCount = dayCompanionRecord?.count ?? 0;
  const dayCompanionThemes = useMemo(() => {
    return dayCompanionRecord?.themes ?? [];
  }, [dayCompanionRecord]);

  // Fetch or compute daily summary for selected date in the active language
  useEffect(() => {
    const cacheKey = `mellow-summary-${selectedDateKey}-${language}`;
    const cached = readDailySummaryCache(localStorage, cacheKey);
    if (cached) {
      setDailySummaryText(cached);
      return;
    }

    const payload = {
      moodName: dayMoodRecord?.mood ?? null,
      mealsCount: dayMeals.length,
      mealFeelings: Array.from(new Set(dayMeals.map((m) => m.feeling).filter(Boolean))),
      releaseCount: dayReleaseCount,
      intensityChange: dayReleaseChange,
      chatCount: dayCompanionCount,
      chatThemes: dayCompanionThemes,
      language,
    };

    const fallback = computeSummaryFallback(payload, language);
    const controller = new AbortController();
    let cancelled = false;
    setIsSummaryLoading(true);

    fetch("/api/daily-summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify(payload),
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data: Partial<DailySummaryResponse>) => {
        if (cancelled) return;
        const text = data.summary || fallback;
        setDailySummaryText(text);
        if (data.source === "ai" && data.fallback === false && data.summary) {
          writeDailySummaryCache(localStorage, cacheKey, {
            summary: data.summary,
            source: "ai",
            fallback: false,
          });
        }
      })
      .catch((err: unknown) => {
        if (cancelled || (err as Error)?.name === "AbortError") return;
        setDailySummaryText(fallback);
      })
      .finally(() => {
        if (!cancelled) {
          setIsSummaryLoading(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    selectedDateKey,
    dayMoodRecord,
    dayMeals,
    dayReleaseCount,
    dayReleaseChange,
    dayCompanionCount,
    dayCompanionThemes,
    language,
  ]);

  // Step dates
  const handlePrevDay = () => {
    setSelectedDate((d) => {
      const next = new Date(d);
      next.setDate(d.getDate() - 1);
      return next;
    });
  };

  const handleNextDay = () => {
    setSelectedDate((d) => {
      const next = new Date(d);
      next.setDate(d.getDate() + 1);
      return next;
    });
  };

  // Weekly mini strip calculation (Monday to Sunday of selected date)
  const weekDays = useMemo(() => {
    const current = new Date(selectedDate);
    const dayOfWeek = (current.getDay() + 6) % 7; // Mon = 0, Sun = 6
    const monday = new Date(current);
    monday.setDate(current.getDate() - dayOfWeek);

    const list: Array<{
      date: Date;
      dateKey: string;
      label: string;
      dayNumber: number;
      mood?: string;
    }> = [];

    const labels = isEn ? WEEKDAY_SHORT_EN : WEEKDAY_SHORT_ZH;
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      const k = toDateKey(d);
      list.push({
        date: d,
        dateKey: k,
        label: labels[i]!,
        dayNumber: d.getDate(),
        mood: dailyMoods[k]?.mood,
      });
    }
    return list;
  }, [selectedDate, dailyMoods, isEn]);

  // Strengths-based weekly pattern line
  const weeklyPatternLine = useMemo(() => {
    const recordedCount = weekDays.filter((d) => Boolean(d.mood)).length;
    if (isEn) {
      if (recordedCount >= 4) {
        return `You checked in with yourself on ${recordedCount} days this week—a steady, gentle habit of care.`;
      }
      if (recordedCount >= 2) {
        return `You paused to notice yourself on ${recordedCount} days this week. Every pause is a small step toward ease with food.`;
      }
      if (recordedCount === 1) {
        return "Even pausing just once this week to notice how you feel brings quiet nourishment.";
      }
      return "Every day is a fresh beginning. Rest whenever you need—you're always welcome back here.";
    }
    if (recordedCount >= 4) {
      return `这周你有 ${recordedCount} 天选择停下来看看自己，这份对内心的关怀很踏实。`;
    }
    if (recordedCount >= 2) {
      return `这周有 ${recordedCount} 天温柔地留出了关注自己的片刻。每一次停留，都是和食欲和解的一步。`;
    }
    if (recordedCount === 1) {
      return "哪怕一周里只有一次停下来的觉察，也足以给身心带来小小的滋养。";
    }
    return "每一天都是新的可能，累了就歇会儿，随时欢迎回到这里陪伴自己。";
  }, [weekDays, isEn]);

  // Add diary note
  const handleAddNote = () => {
    if (!noteText.trim()) return;
    const newEntry: JourneyEntry = {
      id: newId(),
      date: selectedDateLabel,
      dateKey: selectedDateKey,
      timestamp: Date.now(),
      mood: noteMood.emoji,
      moodLabel: isEn ? (MOOD_EN_MAP[noteMood.label] ?? noteMood.label) : noteMood.label,
      type: isEn ? "Note" : "随笔",
      text: noteText.trim(),
    };
    const updated = [newEntry, ...entries];
    setEntries(updated);
    clearInsightCaches();
    setNoteText("");
  };

  const handleStartEditEntry = (entry: JourneyEntry) => {
    setEditingEntryId(entry.id);
    setEditingEntryText(entry.text);
  };

  const handleSaveEditEntry = (id: string) => {
    if (!editingEntryText.trim()) return;
    setEntries((prev) =>
      prev.map((e) =>
        e.id === id ? { ...e, text: editingEntryText.trim(), updatedAt: Date.now() } : e,
      ),
    );
    clearInsightCaches();
    setEditingEntryId(null);
    setEditingEntryText("");
  };

  const handleDeleteEntry = (id: string) => {
    if (!confirm(isEn ? "Delete this reflection entry?" : "确定删除这条日记记录吗？")) {
      return;
    }
    setEntries((prev) => prev.filter((e) => e.id !== id));
    clearInsightCaches();
  };

  // Deep reflection triggers
  const handleStartReflection = () => {
    setReflectionStep(1);
    setStep1Choices([]);
    setStep1Other("");
    setStep2Choices([]);
    setStep3Choice("");
    setStep3Other("");
    setStep4Text("");
    setStep5Text("");
    setActiveInsight(null);
    setShowReflectionModal(true);
  };

  // Submit reflection to /api/root-insight
  const handleSubmitReflection = async (includeText: boolean) => {
    const allTags = [
      ...step1Choices,
      ...(step1Other.trim() ? [step1Other.trim()] : []),
      ...step2Choices,
      ...(step3Choice ? [step3Choice] : []),
      ...(step3Other.trim() ? [step3Other.trim()] : []),
    ];

    const freeText = includeText
      ? [step4Text.trim(), step5Text.trim()].filter(Boolean).join(isEn ? "; " : "；")
      : "";

    setIsInsightGenerating(true);
    setShowReflectionModal(false);

    const recentMoodsList = weekDays.map((d) => d.mood).filter((m): m is string => Boolean(m));

    try {
      const res = await fetch("/api/root-insight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          selectedTags: allTags,
          userText: freeText,
          recentMoods: recentMoodsList,
          releaseCount: dayReleaseCount,
          language,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as RootInsightApiResponse;
        setActiveInsight({
          ...(data.crisis !== undefined ? { crisis: data.crisis } : {}),
          heard: data.heard,
          maybe: data.maybe,
          exits: data.exits,
          closing: data.closing,
        });
      } else {
        setActiveInsight(computeInsightFallback(allTags, language));
      }
    } catch {
      setActiveInsight(computeInsightFallback(allTags, language));
    } finally {
      setIsInsightGenerating(false);
    }
  };

  // Save insight to "我的小发现" / "My Insights"
  const handleSaveInsight = () => {
    if (!activeInsight) return;
    const newItem: SavedInsightItem = {
      id: newId(),
      date: selectedDateLabel,
      dateKey: selectedDateKey,
      timestamp: Date.now(),
      data: activeInsight,
      selectedTags: [...step1Choices, ...step2Choices],
    };
    const updated = [newItem, ...savedInsights];
    setSavedInsights(updated);
    try {
      localStorage.setItem(ROOT_INSIGHTS_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }

    const insightEntry: JourneyEntry = {
      id: newId(),
      date: selectedDateLabel,
      dateKey: selectedDateKey,
      timestamp: Date.now(),
      mood: "🌿",
      moodLabel: isEn ? "Appetite Reflection" : "食欲和解小发现",
      type: isEn ? "Release" : "觉察练习",
      text: isEn
        ? `[Appetite Reflection]\n${activeInsight.heard}\n${activeInsight.maybe}\nNote: ${activeInsight.closing}`
        : `【食欲探索小发现】\n${activeInsight.heard}\n${activeInsight.maybe}\n寄语：${activeInsight.closing}`,
    };
    setEntries((prev) => [insightEntry, ...prev]);
    clearInsightCaches();
  };

  // Check if Gentle Support entry is allowed
  const canShowSupportLink = useMemo(() => {
    if (!activeInsight || activeInsight.crisis) return false;
    // Rule: never show when user selected 自责 + 失控感 together
    const hasSelfBlame = step2Choices.includes("自责") || step2Choices.includes("Self-blame");
    const hasOutOfControl =
      step2Choices.includes("失控感") || step2Choices.includes("Out of control");
    if (hasSelfBlame && hasOutOfControl) return false;

    // Rule: at most once per week
    try {
      const last = localStorage.getItem(SUPPORT_LAST_SHOWN_KEY);
      if (last) {
        const diff = Date.now() - parseInt(last, 10);
        if (diff < 7 * 24 * 3600 * 1000) return false;
      }
    } catch {
      // ignore
    }
    return true;
  }, [activeInsight, step2Choices]);

  // Handle support form submission
  const handleSubmitSupportForm = () => {
    if (!supportConsent) return;
    const optionTitleMap: Record<string, string> = isEn
      ? {
          "deep-report": "In-depth Weekly Reflection",
          counseling: "1-on-1 Support or Counseling",
          course: "Guided Companionship Program",
        }
      : {
          "deep-report": "深度周报",
          counseling: "一对一陪伴或专业咨询预约",
          course: "系统化的陪伴课程",
        };

    try {
      const raw = localStorage.getItem(SUPPORT_SUBMISSIONS_KEY);
      const list = raw ? JSON.parse(raw) : [];
      list.unshift({
        id: newId(),
        timestamp: Date.now(),
        date: toDateKey(),
        optionTitle: optionTitleMap[supportChoice] ?? supportChoice,
        contact: supportContact.trim(),
        consent: true,
      });
      localStorage.setItem(SUPPORT_SUBMISSIONS_KEY, JSON.stringify(list));
      localStorage.setItem(SUPPORT_LAST_SHOWN_KEY, String(Date.now()));
    } catch {
      // ignore
    }
    setSupportSubmitted(true);
  };

  // Filtered journey entries for the list (matches both ZH and EN types, optionally scoped to selected date)
  const filteredEntries = useMemo(() => {
    let list = entries;
    if (timelineDateOnly) {
      list = list.filter((e) => {
        const resolved = resolveEntryDateKey(e.dateKey, e.date, e.timestamp);
        return resolved === selectedDateKey || e.date === selectedDateLabel;
      });
    }
    if (filter === "all") return list;
    const opt = FILTER_OPTIONS.find((f) => f.key === filter);
    if (!opt || opt.matchTypes.length === 0) return list;
    return list.filter((e) => opt.matchTypes.includes(e.type));
  }, [entries, filter, timelineDateOnly, selectedDateKey, selectedDateLabel]);

  const translatedMoodName = dayMoodRecord?.mood
    ? isEn
      ? (MOOD_EN_MAP[dayMoodRecord.mood] ?? dayMoodRecord.mood)
      : dayMoodRecord.mood
    : null;

  const translatedThemes = dayCompanionThemes.map((t) => (isEn ? (THEME_EN_MAP[t] ?? t) : t));

  return (
    <AppShell>
      {/* 1. Page Header */}
      <PageHeader
        eyebrow="My Journey"
        title={isEn ? "Growth Journal" : "成长日记"}
        sub={isEn ? "Every word here belongs only to you." : "这里的每一句话都只属于你。"}
      />

      <div className="fade-up px-6 pb-28">
        {/* Privacy Lock Banner */}
        <div className="flex items-center gap-1.5 text-xs text-[#8C827A]">
          <Lock className="h-3.5 w-3.5 text-sage" />
          <span>{isEn ? "Private · Only visible to you" : "私密 · 仅自己可见"}</span>
        </div>

        {/* Seamless Switcher between Growth Journey & Emotional Eating Map */}
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-border bg-card p-1 shadow-soft">
          <span className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-accent text-xs font-medium text-accent-foreground">
            <Sprout className="h-3.5 w-3.5" />
            <span>{isEn ? "Growth Journey" : "成长之旅"}</span>
          </span>
          <Link
            to="/map"
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs text-muted-foreground transition-colors hover:text-cocoa"
          >
            <Compass className="h-3.5 w-3.5" />
            <span>{isEn ? "Eating Map" : "情绪饮食地图"}</span>
          </Link>
        </div>

        {/* 2. Date Strip with Navigation Arrows */}
        <div className="mt-4 flex items-center justify-between rounded-2xl border border-border/70 bg-card/70 px-4 py-3 shadow-soft">
          <button
            type="button"
            onClick={handlePrevDay}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-border/60 text-muted-foreground hover:bg-sage-soft active:scale-95"
            aria-label={isEn ? "Previous day" : "前一天"}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2">
            <span className="font-serif text-sm font-medium text-cocoa">
              {formatDisplayDate(selectedDate, language)}
            </span>
            {!isSelectedToday && (
              <button
                type="button"
                onClick={() => setSelectedDate(today)}
                className="rounded-full bg-sage-soft px-2 py-0.5 text-[11px] text-accent-foreground hover:opacity-80"
              >
                {isEn ? "Today" : "回到今天"}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleNextDay}
            className="flex h-7 w-7 items-center justify-center rounded-full border border-border/60 text-muted-foreground hover:bg-sage-soft active:scale-95"
            aria-label={isEn ? "Next day" : "后一天"}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* 3. "今日小结" Hero Card */}
        <section className="mt-5 rounded-3xl border border-primary/20 bg-card/90 p-5 shadow-soft text-center backdrop-blur-sm">
          <div className="flex flex-col items-center">
            <div className="flex h-16 w-16 items-center justify-center">
              <MoodCat mood={dayMoodRecord?.mood ?? ""} />
            </div>

            <p className="mt-2 text-xs font-medium text-muted-foreground">
              {translatedMoodName
                ? isEn
                  ? `${isSelectedToday ? "Today" : "That day"}'s mood: ${translatedMoodName}`
                  : `${isSelectedToday ? "今天" : "那天"}的心情是「${translatedMoodName}」`
                : isEn
                  ? `${isSelectedToday ? "No mood logged today yet" : "No mood logged that day"}—check in whenever you feel like it.`
                  : `${isSelectedToday ? "今天" : "那天"}还没有记录心情，想的时候再来也可以。`}
            </p>

            {/* AI / Rule-based Positive Summary */}
            <div className="mt-3 w-full rounded-2xl bg-background/60 p-3.5 border border-border/40">
              {isSummaryLoading ? (
                <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                  <span className="inline-block h-1.5 w-1.5 animate-ping rounded-full bg-primary" />
                  <span>
                    {isEn
                      ? "Putting together a gentle summary for today…"
                      : "正在整理今天的温柔小结…"}
                  </span>
                </div>
              ) : (
                <p className="font-serif text-xs leading-relaxed text-cocoa sm:text-sm">
                  {dailySummaryText ||
                    (isEn
                      ? "Taking a moment today to pause and check in with yourself carries quiet strength."
                      : "今天你愿意停下来看看自己，这份温柔很有力量。")}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* 4. Four Summary Cards (2x2 Grid) */}
        <section className="mt-5 grid grid-cols-2 gap-3">
          {/* Card 1: Mood Check-in */}
          <div
            onClick={() => navigate({ to: "/" })}
            className="press cursor-pointer flex flex-col justify-between rounded-3xl border border-border bg-card/80 p-4 shadow-soft transition-all hover:border-primary/40"
          >
            <div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="flex items-center gap-1 font-medium text-cocoa">
                  <Smile className="h-3.5 w-3.5 text-sage" />
                  {isEn ? "Mood" : "情绪引导"}
                </span>
                <ArrowRight className="h-3 w-3" />
              </div>

              {translatedMoodName ? (
                <div className="mt-2.5">
                  <p className="font-serif text-xs text-cocoa">
                    {isEn ? `Mood: ${translatedMoodName}` : `心情：${translatedMoodName}`}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {isEn
                      ? `Today's weather: ${translatedMoodName}`
                      : `今天的天气：${translatedMoodName}`}
                  </p>
                </div>
              ) : (
                <div className="mt-2.5">
                  <p className="text-[11px] text-muted-foreground">
                    {isEn ? "No mood logged today" : "今天还没打卡心情"}
                  </p>
                  <span className="mt-2 inline-block rounded-full border border-border px-2 py-0.5 text-[10px] text-primary">
                    {isEn ? "Check in" : "去记录"}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Card 2: Meal Log */}
          <div
            onClick={() => navigate({ to: "/journal" })}
            className="press cursor-pointer flex flex-col justify-between rounded-3xl border border-border bg-card/80 p-4 shadow-soft transition-all hover:border-primary/40"
          >
            <div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="flex items-center gap-1 font-medium text-cocoa">
                  <Utensils className="h-3.5 w-3.5 text-sage" />
                  {isEn ? "Food Log" : "饮食记录"}
                </span>
                <ArrowRight className="h-3 w-3" />
              </div>

              {dayMeals.length > 0 ? (
                <div className="mt-2.5">
                  <p className="font-serif text-xs text-cocoa">
                    {isEn
                      ? `${dayMeals.length} meal${dayMeals.length > 1 ? "s" : ""} logged`
                      : `记录了 ${dayMeals.length} 餐`}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground line-clamp-2">
                    {isEn ? "Felt: " : "感受："}
                    {Array.from(new Set(dayMeals.map((m) => m.feeling))).join(isEn ? ", " : "、")}
                  </p>
                </div>
              ) : (
                <div className="mt-2.5">
                  <p className="text-[11px] text-muted-foreground">
                    {isEn ? "No meals logged today" : "今天还没记录饮食"}
                  </p>
                  <span className="mt-2 inline-block rounded-full border border-border px-2 py-0.5 text-[10px] text-primary">
                    {isEn ? "Log a meal" : "记一餐"}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Card 3: Release Practice */}
          <div
            onClick={() => navigate({ to: "/awareness" })}
            className="press cursor-pointer flex flex-col justify-between rounded-3xl border border-border bg-card/80 p-4 shadow-soft transition-all hover:border-primary/40"
          >
            <div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="flex items-center gap-1 font-medium text-cocoa">
                  <Feather className="h-3.5 w-3.5 text-sage" />
                  {isEn ? "Release" : "情绪释放"}
                </span>
                <ArrowRight className="h-3 w-3" />
              </div>

              {dayReleaseCount > 0 ? (
                <div className="mt-2.5">
                  <p className="font-serif text-xs text-cocoa">
                    {isEn
                      ? `${dayReleaseCount} session${dayReleaseCount > 1 ? "s" : ""}`
                      : `练习 ${dayReleaseCount} 次`}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground line-clamp-2">
                    {dayReleaseChange}
                  </p>
                </div>
              ) : (
                <div className="mt-2.5">
                  <p className="text-[11px] text-muted-foreground">
                    {isEn ? "Gentle breath & awareness" : "温柔呼吸与觉察"}
                  </p>
                  <span className="mt-2 inline-block rounded-full border border-border px-2 py-0.5 text-[10px] text-primary">
                    {isEn ? "Practice" : "去释放"}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Card 4: Companion Support */}
          <div
            onClick={() => navigate({ to: "/urge" })}
            className="press cursor-pointer flex flex-col justify-between rounded-3xl border border-border bg-card/80 p-4 shadow-soft transition-all hover:border-primary/40"
          >
            <div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="flex items-center gap-1 font-medium text-cocoa">
                  <HeartHandshake className="h-3.5 w-3.5 text-sage" />
                  {isEn ? "Support" : "情绪陪伴"}
                </span>
                <ArrowRight className="h-3 w-3" />
              </div>

              {dayCompanionCount > 0 ? (
                <div className="mt-2.5">
                  <p className="font-serif text-xs text-cocoa">
                    {isEn
                      ? `${dayCompanionCount} check-in${dayCompanionCount > 1 ? "s" : ""}`
                      : `对话 ${dayCompanionCount} 次`}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground line-clamp-2">
                    {isEn ? "Themes: " : "主题："}
                    {translatedThemes.join(isEn ? ", " : "、") ||
                      (isEn ? "Sharing feelings" : "身心倾诉")}
                  </p>
                </div>
              ) : (
                <div className="mt-2.5">
                  <p className="text-[11px] text-muted-foreground">
                    {isEn ? "Here whenever you want to talk" : "随时有我在这里陪你"}
                  </p>
                  <span className="mt-2 inline-block rounded-full border border-border px-2 py-0.5 text-[10px] text-primary">
                    {isEn ? "Chat" : "去聊天"}
                  </span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 5. "这一周的我" Mini Weekly Strip */}
        <section className="mt-5 rounded-3xl border border-border bg-card/80 p-5 shadow-soft">
          <p className="font-serif text-sm font-medium text-cocoa">
            {isEn ? "My Week" : "这一周的我"}
          </p>

          <div className="mt-4 grid grid-cols-7 gap-1 text-center">
            {weekDays.map((d) => {
              const isSelected = d.dateKey === selectedDateKey;
              return (
                <div
                  key={d.dateKey}
                  onClick={() => setSelectedDate(d.date)}
                  className={`cursor-pointer flex flex-col items-center rounded-2xl py-1.5 transition-all ${
                    isSelected ? "bg-accent/80 font-medium" : "hover:bg-sage-soft/30"
                  }`}
                >
                  <span className="text-[11px] text-muted-foreground">{d.label}</span>
                  <span className="text-xs text-cocoa">{d.dayNumber}</span>
                  <div className="mt-1.5 flex h-8 w-8 items-center justify-center">
                    {d.mood ? (
                      <MoodCat mood={d.mood} className="w-7 h-7" />
                    ) : (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full border border-dashed border-border/80 text-[10px] text-muted-foreground/30">
                        ·
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Weekly Strengths-based Line */}
          <p className="mt-4 border-t border-border/60 pt-3 text-xs leading-relaxed text-muted-foreground">
            🌿 {weeklyPatternLine}
          </p>
        </section>

        {/* 6. Deep-Reflection Entry Card */}
        <section className="mt-5 rounded-3xl border border-primary/20 bg-card/90 p-5 shadow-soft backdrop-blur-sm">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-primary">
                {isEn ? "Gentle Self-Exploration" : "自我觉察探索"}
              </p>
              <h2 className="mt-1 font-serif text-base font-medium text-cocoa">
                {isEn
                  ? "What makes my relationship with food feel heavy right now?"
                  : "想一想：是什么让我和食欲难以和解？"}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {isEn
                  ? "No right answers, and no rush to figure it all out at once."
                  : "没有标准答案，也不用一次想清楚。"}
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sage-soft text-primary">
              <Sparkles className="h-5 w-5" />
            </span>
          </div>

          <div className="mt-4">
            <Button
              onClick={handleStartReflection}
              className="h-10 w-full rounded-2xl bg-primary text-xs font-normal text-primary-foreground shadow-soft hover:bg-primary/90"
            >
              {isEn ? "Explore gently" : "慢慢探索"}
              <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
            </Button>
          </div>

          {/* Active Generated Insight Result Card */}
          {isInsightGenerating && (
            <div className="mt-4 rounded-2xl border border-primary/20 bg-background/80 p-4 text-center">
              <span className="inline-block h-2 w-2 animate-ping rounded-full bg-primary" />
              <p className="mt-2 text-xs text-muted-foreground">
                {isEn
                  ? "Putting together a gentle reflection for you…"
                  : "正在为你整理专属的小发现，请稍候片刻…"}
              </p>
            </div>
          )}

          {activeInsight && !isInsightGenerating && (
            <div className="mt-4 rounded-2xl border border-primary/30 bg-background/90 p-4 text-left shadow-soft animate-in fade-in">
              <div className="flex items-center justify-between border-b border-border/60 pb-2">
                <span className="font-serif text-sm font-medium text-primary">
                  {isEn ? "A Gentle Insight" : "我的一份小发现"}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {isEn ? "Supportive reflection · Not a diagnosis" : "陪伴式整理 · 非诊断"}
                </span>
              </div>

              {/* 1. What I heard */}
              <div className="mt-3">
                <p className="text-xs font-medium text-cocoa">
                  {isEn ? "What I heard:" : "我听到的："}
                </p>
                <p className="mt-1 font-serif text-xs leading-relaxed text-muted-foreground">
                  {activeInsight.heard}
                </p>
              </div>

              {/* 2. Perhaps this means */}
              <div className="mt-3">
                <p className="text-xs font-medium text-cocoa">
                  {isEn ? "Perhaps this means:" : "也许这是在说："}
                </p>
                <p className="mt-1 font-serif text-xs leading-relaxed text-muted-foreground">
                  {activeInsight.maybe}
                </p>
              </div>

              {/* 3. Three gentle next steps */}
              <div className="mt-4 border-t border-border/60 pt-3">
                <p className="text-xs font-medium text-cocoa">
                  {isEn ? "Three gentle next steps:" : "给你的三个小出口："}
                </p>
                <div className="mt-2 space-y-2">
                  {activeInsight.exits.map((exit, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-xl border border-border/60 bg-card/60 p-2.5 text-xs"
                    >
                      <div className="pr-2">
                        <p className="font-medium text-cocoa">{exit.title}</p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">{exit.text}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (exit.target === "release") {
                            navigate({ to: "/awareness" });
                          } else if (exit.target.startsWith("companion")) {
                            const prefill = exit.target.replace(/^companion:/, "");
                            sessionStorage.setItem("mellow-chat-prefill", prefill);
                            navigate({ to: "/urge" });
                          } else if (exit.target === "future-letter") {
                            diaryInputRef.current?.focus();
                            diaryInputRef.current?.scrollIntoView({ behavior: "smooth" });
                          } else if (exit.target === "small-act") {
                            setSmallActContent(exit.text);
                            setShowSmallActModal(true);
                          } else if (exit.target === "crisis") {
                            navigate({ to: "/urge" });
                          }
                        }}
                        className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-primary hover:text-white transition-colors"
                      >
                        {isEn ? "Go" : "前往"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4. Closing line */}
              <div className="mt-4 rounded-xl bg-sage-soft/40 p-3 text-center">
                <p className="font-serif text-xs font-medium text-cocoa">
                  “{activeInsight.closing}”
                </p>
              </div>

              {/* Action Buttons */}
              <div className="mt-4 flex gap-2">
                <Button
                  onClick={handleSaveInsight}
                  className="h-9 flex-1 rounded-xl bg-primary text-xs font-normal text-primary-foreground"
                >
                  <Bookmark className="mr-1 h-3.5 w-3.5" />
                  {isEn ? "Save to My Insights" : "保存到我的小发现"}
                </Button>
                <Button
                  variant="outline"
                  onClick={handleStartReflection}
                  className="h-9 rounded-xl border-border text-xs text-muted-foreground"
                >
                  {isEn ? "Reflect again" : "重新想一想"}
                </Button>
              </div>

              {/* Gentle Support Entry (Conditional) */}
              {canShowSupportLink && (
                <div className="mt-4 border-t border-border/40 pt-3 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSupportModal(true);
                      setSupportSubmitted(false);
                    }}
                    className="text-xs text-[#8C827A] underline hover:text-cocoa transition-colors"
                  >
                    {isEn
                      ? "Want deeper support? Explore more options"
                      : "想要更深入的陪伴？了解更多支持方式"}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Saved insights accordion */}
          {savedInsights.length > 0 && (
            <div className="mt-4 border-t border-border/60 pt-3">
              <button
                type="button"
                onClick={() => setShowInsightsList((v) => !v)}
                className="flex w-full items-center justify-between text-xs text-muted-foreground hover:text-cocoa"
              >
                <span>
                  {isEn
                    ? `Saved insights (${savedInsights.length})`
                    : `已存下的觉察小发现 (${savedInsights.length})`}
                </span>
                {showInsightsList ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              {showInsightsList && (
                <div className="mt-2 space-y-2">
                  {savedInsights.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-border/60 bg-background/70 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>{item.date}</span>
                        <span className="text-primary font-medium">
                          {item.selectedTags.slice(0, 3).join(" · ")}
                        </span>
                      </div>
                      <p className="mt-1 font-serif text-cocoa leading-relaxed">
                        {item.data.heard}
                      </p>
                      <p className="mt-1 text-[11px] text-sage">
                        {isEn ? "Note: " : "寄语："}
                        {item.data.closing}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* 6.5 Growth Journey Upgrade: Guided Daily Reflection, Weekly/Monthly Review, Personal Milestones */}
        <GrowthJourneyUpgrade
          selectedDate={selectedDate}
          entries={entries}
          onAddGuidedReflection={(entry) => setEntries((prev) => [entry, ...prev])}
          meals={meals}
          dailyMoods={dailyMoods}
          releaseSessions={releaseSessions}
          companionDaily={companionDaily}
        />

        {/* 7. "写一句今天的感受" Collapsed Rounded Card */}
        <section className="mt-5 rounded-3xl border border-border bg-card/80 p-5 shadow-soft">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center">
              <JournalCat className="w-12 h-12 sm:w-14 sm:h-14" />
            </div>
            <div>
              <p className="font-serif text-sm font-medium text-cocoa">
                {isEn ? "Write a line about today" : "写一句今天的感受"}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {isEn
                  ? "No judgment, no rules—save what's on your heart."
                  : "不评判、不限制，把心里的声音温柔存下。"}
              </p>
            </div>
          </div>

          <div className="mt-3 flex gap-2">
            {moods.map((m) => (
              <button
                key={m.label}
                type="button"
                onClick={() => setNoteMood(m)}
                title={isEn ? (MOOD_EN_MAP[m.label] ?? m.label) : m.label}
                className={`min-h-[40px] min-w-[40px] rounded-full px-2 py-1 text-base transition-all ${
                  noteMood.label === m.label
                    ? "bg-accent shadow-sm scale-105"
                    : "opacity-60 hover:opacity-100"
                }`}
              >
                {m.emoji}
              </button>
            ))}
          </div>

          <textarea
            ref={diaryInputRef}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            rows={3}
            placeholder={
              isEn
                ? "Today, I noticed… just write freely, no need to polish."
                : "今天，我注意到……写下来就好，不用修饰。"
            }
            className="mt-3 w-full resize-none rounded-2xl border border-border bg-background px-4 py-3 text-xs text-cocoa placeholder:text-muted-foreground focus:border-primary focus:outline-none"
          />

          <Button
            className="mt-3 h-11 w-full rounded-2xl bg-primary text-xs font-normal text-primary-foreground shadow-soft hover:bg-primary/90"
            onClick={handleAddNote}
          >
            {isEn ? "Save to Journal" : "收进日记"}
          </Button>
        </section>

        {/* Diary Filter Tabs + Date Scope Toggle */}
        <div className="mt-6 flex items-center justify-between gap-2">
          <p className="font-serif text-sm text-cocoa">
            {isEn ? "Personal Growth Timeline" : "我的成长时间线"}
          </p>
          <button
            type="button"
            onClick={() => setTimelineDateOnly((v) => !v)}
            className={`min-h-[36px] rounded-full px-3 text-[11px] transition ${
              timelineDateOnly
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-card text-muted-foreground"
            }`}
          >
            {timelineDateOnly
              ? isEn
                ? `Showing ${selectedDateLabel}`
                : `仅看 ${selectedDateLabel}`
              : isEn
                ? "All dates"
                : "查看全部日期"}
          </button>
        </div>

        <div className="-mx-6 mt-3 flex gap-2 overflow-x-auto px-6 pb-1">
          {FILTER_OPTIONS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`min-h-[36px] shrink-0 rounded-full px-4 py-1.5 text-xs transition-colors ${
                filter === f.key
                  ? "bg-primary text-primary-foreground font-normal"
                  : "bg-secondary text-secondary-foreground"
              }`}
            >
              {isEn ? f.en : f.zh}
            </button>
          ))}
        </div>

        {/* Saved Diary Timeline */}
        <ol className="relative mt-6 space-y-4 border-l border-border pl-6">
          {filteredEntries.map((e, j) => {
            const displayMoodLabel = isEn ? (MOOD_EN_MAP[e.moodLabel] ?? e.moodLabel) : e.moodLabel;
            const displayType = isEn ? (ENTRY_TYPE_EN_MAP[e.type] ?? e.type) : e.type;
            const isEditingThis = editingEntryId === e.id;
            return (
              <li key={e.id || j} className="fade-up relative">
                <span className="absolute -left-[37px] flex h-6 w-6 items-center justify-center rounded-full bg-card text-xs shadow-soft border border-border/60">
                  {e.mood}
                </span>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    {e.date} · {displayMoodLabel} ·{" "}
                    <span className="text-primary font-medium">{displayType}</span>
                  </p>
                  <div className="flex items-center">
                    <button
                      type="button"
                      aria-label={isEn ? "Edit entry" : "编辑日记"}
                      onClick={() => handleStartEditEntry(e)}
                      className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={isEn ? "Delete entry" : "删除日记"}
                      onClick={() => handleDeleteEntry(e.id)}
                      className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {isEditingThis ? (
                  <div className="mt-2 space-y-2">
                    <textarea
                      rows={3}
                      value={editingEntryText}
                      onChange={(ev) => setEditingEntryText(ev.target.value)}
                      className="w-full resize-none rounded-2xl border border-border bg-background p-3 text-xs text-cocoa focus:border-primary focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setEditingEntryId(null);
                          setEditingEntryText("");
                        }}
                        className="h-9 rounded-xl text-xs"
                      >
                        {isEn ? "Cancel" : "取消"}
                      </Button>
                      <Button
                        type="button"
                        onClick={() => handleSaveEditEntry(e.id)}
                        className="h-9 rounded-xl text-xs"
                      >
                        {isEn ? "Save" : "保存修改"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1.5 font-serif text-xs leading-relaxed text-cocoa whitespace-pre-line">
                    {e.text}
                  </p>
                )}
              </li>
            );
          })}

          {filteredEntries.length === 0 && (
            <p className="text-xs text-muted-foreground">
              {isEn
                ? "Still quiet here—write whenever you're ready."
                : "这里还是空白，等你慢慢写下。"}
            </p>
          )}
        </ol>

        {/* 8. Footer */}
        <footer className="mt-12 text-center">
          <p className="mx-auto max-w-xs text-xs text-[#8C827A] leading-[1.7]">
            {DISCLAIMER_TEXT_BY_LANG[language]}
          </p>
        </footer>
      </div>

      {/* MODAL 1: Deep Reflection Flow (5 Steps) */}
      {showReflectionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="relative flex max-h-[90vh] w-full max-w-md flex-col overflow-y-auto rounded-3xl border border-border bg-[#FAF6F0] p-6 shadow-xl">
            {/* Modal Top Bar */}
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <span className="font-serif text-xs text-primary font-medium">
                {isEn
                  ? `Making peace with food · Step ${reflectionStep} of 5`
                  : `和食欲和解 · 第 ${reflectionStep} 步 / 共 5 步`}
              </span>
              <button
                type="button"
                onClick={() => setShowReflectionModal(false)}
                className="flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:bg-card"
              >
                <X className="h-3 w-3" />
                {isEn ? "Pause here" : "我想先停一下"}
              </button>
            </div>

            {/* Step 1 */}
            {reflectionStep === 1 && (
              <div className="mt-5 animate-in fade-in">
                <h3 className="font-serif text-base font-medium text-cocoa">
                  {isEn
                    ? "Lately, when does your relationship with food feel hardest?"
                    : "最近，和食欲相处最难的时刻是什么时候？"}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {isEn ? "Select all that fit:" : "可以多选："}
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  {(isEn
                    ? [
                        "When stressed",
                        "When I'm alone",
                        "Late at night",
                        "After feeling judged",
                        "Right after eating",
                        "When feelings are hard to name",
                      ]
                    : [
                        "压力大的时候",
                        "一个人的时候",
                        "深夜",
                        "被人评价之后",
                        "吃完之后",
                        "情绪说不清的时候",
                      ]
                  ).map((tag) => {
                    const isSelected = step1Choices.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setStep1Choices((prev) =>
                            isSelected ? prev.filter((t) => t !== tag) : [...prev, tag],
                          )
                        }
                        className={`rounded-full px-3.5 py-1.5 text-xs transition-all ${
                          isSelected
                            ? "bg-primary text-primary-foreground"
                            : "border border-border bg-card/80 text-cocoa hover:bg-sage-soft"
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3">
                  <input
                    type="text"
                    value={step1Other}
                    onChange={(e) => setStep1Other(e.target.value)}
                    placeholder={isEn ? "Other moments (optional)…" : "其他时刻（选填）…"}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-cocoa focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="mt-8">
                  <Button
                    onClick={() => setReflectionStep(2)}
                    className="h-11 w-full rounded-2xl bg-primary text-xs font-normal text-primary-foreground shadow-soft"
                  >
                    {isEn ? "Next" : "下一步"}
                  </Button>
                </div>
              </div>
            )}

            {/* Step 2 */}
            {reflectionStep === 2 && (
              <div className="mt-5 animate-in fade-in">
                <h3 className="font-serif text-base font-medium text-cocoa">
                  {isEn
                    ? "In those moments, what do you feel most often?"
                    : "那些时刻里，你最常有的感觉是？"}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {isEn ? "Select all that fit:" : "可以多选："}
                </p>

                <div className="mt-4 flex flex-wrap gap-2">
                  {(isEn
                    ? [
                        "Lonely",
                        "Anxious",
                        "Empty",
                        "Hurt",
                        "Exhausted",
                        "Self-blame",
                        "Out of control",
                        "Bored",
                        "Hard to name",
                      ]
                    : ["孤独", "焦虑", "空虚", "委屈", "疲惫", "自责", "失控感", "无聊", "说不清"]
                  ).map((tag) => {
                    const isSelected = step2Choices.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setStep2Choices((prev) =>
                            isSelected ? prev.filter((t) => t !== tag) : [...prev, tag],
                          )
                        }
                        className={`rounded-full px-3.5 py-1.5 text-xs transition-all ${
                          isSelected
                            ? "bg-primary text-primary-foreground"
                            : "border border-border bg-card/80 text-cocoa hover:bg-sage-soft"
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-8 flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setReflectionStep(1)}
                    className="h-11 rounded-2xl border-border text-xs"
                  >
                    {isEn ? "Back" : "上一步"}
                  </Button>
                  <Button
                    onClick={() => setReflectionStep(3)}
                    className="h-11 flex-1 rounded-2xl bg-primary text-xs font-normal text-primary-foreground shadow-soft"
                  >
                    {isEn ? "Next" : "下一步"}
                  </Button>
                </div>
              </div>
            )}

            {/* Step 3 */}
            {reflectionStep === 3 && (
              <div className="mt-5 animate-in fade-in">
                <h3 className="font-serif text-base font-medium text-cocoa">
                  {isEn
                    ? "What do you feel food was doing for you in that moment?"
                    : "你觉得，食物在那一刻帮你做了什么？"}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {isEn ? "Choose one:" : "单选："}
                </p>

                <div className="mt-4 space-y-2">
                  {(isEn
                    ? [
                        "Comforting me",
                        "Helping me pause from thinking",
                        "Giving a sense of control",
                        "Rewarding myself",
                        "Keeping me company",
                        "I'm not sure",
                      ]
                    : [
                        "安慰我",
                        "让我暂时不用想事情",
                        "给我一点掌控感",
                        "奖励我",
                        "陪伴我",
                        "我也不知道",
                      ]
                  ).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setStep3Choice(opt)}
                      className={`flex w-full items-center justify-between rounded-2xl p-3 text-xs transition-all ${
                        step3Choice === opt
                          ? "border border-primary bg-primary/10 text-cocoa font-medium"
                          : "border border-border/80 bg-card/80 text-muted-foreground hover:bg-sage-soft"
                      }`}
                    >
                      <span>{opt}</span>
                      {step3Choice === opt && <Check className="h-3.5 w-3.5 text-primary" />}
                    </button>
                  ))}
                </div>

                <div className="mt-3">
                  <input
                    type="text"
                    value={step3Other}
                    onChange={(e) => setStep3Other(e.target.value)}
                    placeholder={
                      isEn
                        ? "Or put it in your own words (optional)…"
                        : "或者用自己的话简单写写（选填）…"
                    }
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-cocoa focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="mt-8 flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setReflectionStep(2)}
                    className="h-11 rounded-2xl border-border text-xs"
                  >
                    {isEn ? "Back" : "上一步"}
                  </Button>
                  <Button
                    onClick={() => setReflectionStep(4)}
                    className="h-11 flex-1 rounded-2xl bg-primary text-xs font-normal text-primary-foreground shadow-soft"
                  >
                    {isEn ? "Next" : "下一步"}
                  </Button>
                </div>
              </div>
            )}

            {/* Step 4 */}
            {reflectionStep === 4 && (
              <div className="mt-5 animate-in fade-in">
                <h3 className="font-serif text-base font-medium text-cocoa">
                  {isEn
                    ? "What is the deepest honest sentence inside you about yourself and food?"
                    : "你心里，对自己和食欲的关系，最深的一句话是什么？"}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {isEn ? "Optional—leave space for yourself:" : "选填，给自己留个空白："}
                </p>

                <textarea
                  value={step4Text}
                  onChange={(e) => setStep4Text(e.target.value)}
                  rows={4}
                  placeholder={
                    isEn
                      ? "For example: I feel like I have no willpower… just write freely, no need to edit."
                      : "比如：我觉得自己没有意志力……写下来就好，不用修饰。"
                  }
                  className="mt-4 w-full resize-none rounded-2xl border border-border bg-background p-3 text-xs text-cocoa placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />

                <div className="mt-8 flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setReflectionStep(3)}
                    className="h-11 rounded-2xl border-border text-xs"
                  >
                    {isEn ? "Back" : "上一步"}
                  </Button>
                  <Button
                    onClick={() => setReflectionStep(5)}
                    className="h-11 flex-1 rounded-2xl bg-primary text-xs font-normal text-primary-foreground shadow-soft"
                  >
                    {isEn ? "Next" : "下一步"}
                  </Button>
                </div>
              </div>
            )}

            {/* Step 5 with Consent check */}
            {reflectionStep === 5 && (
              <div className="mt-5 animate-in fade-in">
                <h3 className="font-serif text-base font-medium text-cocoa">
                  {isEn
                    ? "If you made peace with food, what would daily life feel like for you?"
                    : "如果和食欲和解了，你最想拥有的生活是什么样？"}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {isEn ? "Optional:" : "选填："}
                </p>

                <textarea
                  value={step5Text}
                  onChange={(e) => setStep5Text(e.target.value)}
                  rows={3}
                  placeholder={
                    isEn ? "Describe the lightness you long for…" : "写下你心里向往的轻松模样…"
                  }
                  className="mt-4 w-full resize-none rounded-2xl border border-border bg-background p-3 text-xs text-cocoa placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />

                {/* Consent line */}
                <div className="mt-5 rounded-2xl border border-border/80 bg-sage-soft/30 p-3.5 text-xs text-muted-foreground leading-relaxed">
                  {isEn
                    ? "To offer a response that feels close to you, your selected tags and any words you chose to share will be sent to the AI. You can choose to share tags only."
                    : "为了给你一份更贴近你的回应，会把你选择的标签和你愿意分享的文字发给 AI 帮助整理。你可以选择只发送标签。"}
                </div>

                <div className="mt-6 flex flex-col gap-2.5">
                  <Button
                    onClick={() => handleSubmitReflection(true)}
                    className="h-11 w-full rounded-2xl bg-primary text-xs font-normal text-primary-foreground shadow-soft hover:bg-primary/90"
                  >
                    {isEn ? "Share tags & words for insight" : "连同文字一起发送并生成发现"}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleSubmitReflection(false)}
                    className="h-11 w-full rounded-2xl border-border bg-background text-xs font-normal text-cocoa hover:bg-sage-soft"
                  >
                    {isEn ? "Share tags only" : "只发送标签"}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL 2: Gentle Support Modal ("更多支持") */}
      {showSupportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="relative flex max-h-[90vh] w-full max-w-md flex-col overflow-y-auto rounded-3xl border border-border bg-[#FAF6F0] p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <span className="font-serif text-sm font-medium text-cocoa">
                {isEn ? "More Support" : "更多支持"}
              </span>
              <button
                type="button"
                onClick={() => setShowSupportModal(false)}
                className="text-muted-foreground hover:text-cocoa"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!supportSubmitted ? (
              <div className="mt-4 space-y-3">
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {isEn
                    ? "If you'd like steadier support on your journey with food and emotions, here are options we're preparing:"
                    : "如果你希望在食欲与情绪和解的路上走得更踏实，可以选择以下陪伴方式："}
                </p>

                {[
                  {
                    key: "deep-report",
                    title: isEn ? "In-depth Weekly Reflection" : "深度周报",
                    desc: isEn
                      ? "A calmer, fuller weekly look at your emotional and eating rhythms."
                      : "每周一期更系统的情绪与饮食模式回顾，梳理身心节奏。",
                  },
                  {
                    key: "counseling",
                    title: isEn ? "1-on-1 Support or Counseling" : "一对一陪伴或专业咨询预约",
                    desc: isEn
                      ? "Individual sessions with vetted mental health professionals."
                      : "由经过筛选的专业心理咨询师提供深入的一对一支持。",
                  },
                  {
                    key: "course",
                    title: isEn ? "Guided Companionship Program" : "系统化的陪伴课程",
                    desc: isEn
                      ? "Step-by-step mindful audio guides and gentle daily check-ins."
                      : "循序渐进的觉察音频与打卡引导，学着温柔照顾自己。",
                  },
                ].map((opt) => (
                  <div
                    key={opt.key}
                    onClick={() => setSupportChoice(opt.key)}
                    className={`cursor-pointer rounded-2xl border p-3.5 transition-all ${
                      supportChoice === opt.key
                        ? "border-primary bg-primary/10 shadow-sm"
                        : "border-border/80 bg-card/80 hover:bg-sage-soft/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-serif text-xs font-medium text-cocoa">{opt.title}</p>
                      {supportChoice === opt.key && <Check className="h-3.5 w-3.5 text-primary" />}
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground leading-relaxed">
                      {opt.desc}
                    </p>
                  </div>
                ))}

                {/* Form input */}
                <div className="mt-4 border-t border-border/60 pt-3 space-y-3">
                  <p className="text-xs font-medium text-cocoa">
                    {isEn ? "Contact info (completely optional):" : "留下联系方式（完全选填）："}
                  </p>
                  <input
                    type="text"
                    value={supportContact}
                    onChange={(e) => setSupportContact(e.target.value)}
                    placeholder={isEn ? "Email or phone (optional)" : "邮箱或微信号/手机号（选填）"}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-cocoa placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                  />

                  <label className="flex items-start gap-2 cursor-pointer text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={supportConsent}
                      onChange={(e) => setSupportConsent(e.target.checked)}
                      className="mt-0.5 rounded border-border text-primary focus:ring-primary"
                    />
                    <span>
                      {isEn
                        ? "I agree to be contacted (only for updates on the support option I chose)"
                        : "我同意被联系（仅用于提供所选陪伴支持的更新）"}
                    </span>
                  </label>

                  <p className="text-[11px] text-muted-foreground/80 leading-relaxed">
                    {isEn
                      ? "🌿 Your choice stays only on your device unless you choose to leave contact info."
                      : "🌿 你的选择只存在你自己的设备里，除非你主动留下联系方式。"}
                  </p>

                  <Button
                    disabled={!supportConsent}
                    onClick={handleSubmitSupportForm}
                    className="mt-3 h-11 w-full rounded-2xl bg-primary text-xs font-normal text-primary-foreground shadow-soft disabled:opacity-50"
                  >
                    {isEn ? "Save my interest" : "提交我的兴趣"}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-6 text-center animate-in fade-in">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-sage-soft text-primary">
                  <Check className="h-6 w-6" />
                </span>
                <p className="mt-4 font-serif text-sm font-medium text-cocoa">
                  {isEn ? "We've noted your interest" : "已收到你的关注"}
                </p>
                <p className="mt-2 text-xs text-muted-foreground leading-relaxed">
                  {isEn
                    ? "Thank you for reaching out for deeper support. We'll let you know as soon as it's ready."
                    : "谢谢你对深入陪伴的兴趣。我们会用心准备，未来有新进展时第一时间告知你。"}
                </p>
                <Button
                  onClick={() => setShowSupportModal(false)}
                  className="mt-6 h-10 w-full rounded-2xl bg-primary text-xs font-normal text-primary-foreground"
                >
                  {isEn ? "Back to Journal" : "好的，返回日记"}
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL 3: 2-minute Small Act of Care Modal */}
      {showSmallActModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
          <div className="relative flex w-full max-w-sm flex-col rounded-3xl border border-border bg-[#FAF6F0] p-6 text-center shadow-xl">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-sage-soft text-primary">
              <Sparkles className="h-6 w-6" />
            </span>
            <h3 className="mt-4 font-serif text-base font-medium text-cocoa">
              {isEn ? "A 2-Minute Gentle Act" : "2 分钟的温柔小事"}
            </h3>
            <p className="mt-3 text-xs leading-relaxed text-cocoa">
              {smallActContent ||
                (isEn
                  ? "Hold a warm mug of water with both hands, take two slow sips, and feel the warmth."
                  : "双手捧一杯温热的水，慢慢喝两口，体会手心被包裹的暖意。")}
            </p>
            <p className="mt-2 text-[11px] text-muted-foreground">
              {isEn
                ? "No timer, no pressure—move at whatever pace feels comfortable."
                : "没有倒计时压力，跟随身体舒服的节奏就好。"}
            </p>
            <Button
              onClick={() => setShowSmallActModal(false)}
              className="mt-6 h-10 w-full rounded-2xl bg-primary text-xs font-normal text-primary-foreground"
            >
              {isEn ? "Got it, I'll try" : "我知道了，去试试"}
            </Button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
