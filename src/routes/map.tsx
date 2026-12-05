import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Compass,
  Plus,
  RefreshCw,
  Sparkles,
  Pencil,
  Trash2,
  ThumbsUp,
  ThumbsDown,
  Clock,
  HeartHandshake,
  ShieldCheck,
  Sprout,
  Calendar,
  X,
} from "lucide-react";
import { AppShell, PageHeader } from "@/components/mellow/AppShell";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/language";
import { type Meal } from "@/lib/mock";
import {
  AI_FEEDBACK_KEY,
  COMPANION_DAILY_KEY,
  DAILY_MOODS_KEY,
  EATING_MAP_CACHE_KEY,
  JOURNEY_KEY,
  MEALS_KEY,
  MILESTONES_KEY,
  RELEASE_SESSIONS_KEY,
  TRIGGER_LOGS_KEY,
  clearInsightCaches,
  newId,
  seedFeedbacks,
  seedJourney,
  seedMeals,
  seedMilestones,
  seedTriggerLogs,
  toDateKey,
  todayLabel,
  usePersistentState,
  type AiFeedbackItem,
  type CompanionDailyRecord,
  type DailyMoodMap,
  type JourneyEntry,
  type MilestoneItem,
  type ReleaseSessionRecord,
  type TriggerLogEntry,
} from "@/lib/store";
import {
  analyzeEmotionalEatingMap,
  compareSevenVsThirtyDays,
  shiftDateKey,
  type UnifiedTimelineItem,
} from "@/shared/analytics";
import {
  COPING_OPTIONS,
  EATING_EXPERIENCE_OPTIONS,
  EMOTION_OPTIONS,
  SITUATION_OPTIONS,
  TIME_OF_DAY_OPTIONS,
  getOptionLabel,
  inferTimeOfDayFromClock,
  type EatingExperienceType,
  type TimeOfDayType,
} from "@/shared/eating-map-taxonomy";
import { computeEatingMapFallback, readCachedAiJson, writeCachedAiJson } from "@/shared/fallback";
import type { EatingMapInsightResponse } from "@/shared/response-types";

export const Route = createFileRoute("/map")({
  head: () => ({
    meta: [
      { title: "情绪饮食地图 · Mellow" },
      {
        name: "description",
        content: "温和看见情绪、场景、时段与饮食体验之间的关联，不评判、不打分。",
      },
    ],
  }),
  component: EmotionalEatingMapPage,
});

function EmotionalEatingMapPage() {
  const { language, isEn } = useLanguage();
  const todayKey = useMemo(() => toDateKey(), []);

  // Shared persistent stores (integrated across pages)
  const [meals, setMeals] = usePersistentState<Meal[]>(MEALS_KEY, seedMeals);
  const [triggerLogs, setTriggerLogs] = usePersistentState<TriggerLogEntry[]>(
    TRIGGER_LOGS_KEY,
    seedTriggerLogs,
  );
  const [journeyEntries] = usePersistentState<JourneyEntry[]>(JOURNEY_KEY, seedJourney);
  const [milestones] = usePersistentState<MilestoneItem[]>(MILESTONES_KEY, seedMilestones);
  const [feedbacks, setFeedbacks] = usePersistentState<AiFeedbackItem[]>(
    AI_FEEDBACK_KEY,
    seedFeedbacks,
  );

  const [dailyMoods, setDailyMoods] = useState<DailyMoodMap>({});
  const [releaseSessions, setReleaseSessions] = useState<Record<string, ReleaseSessionRecord[]>>(
    {},
  );
  const [companionDaily, setCompanionDaily] = useState<Record<string, CompanionDailyRecord>>({});

  useEffect(() => {
    try {
      const m = localStorage.getItem(DAILY_MOODS_KEY);
      if (m) setDailyMoods(JSON.parse(m) as DailyMoodMap);
      const r = localStorage.getItem(RELEASE_SESSIONS_KEY);
      if (r) setReleaseSessions(JSON.parse(r) as Record<string, ReleaseSessionRecord[]>);
      const c = localStorage.getItem(COMPANION_DAILY_KEY);
      if (c) setCompanionDaily(JSON.parse(c) as Record<string, CompanionDailyRecord>);
    } catch {
      // ignore malformed localStorage
    }
  }, []);

  // Date window controls
  const [rangeMode, setRangeMode] = useState<7 | 30 | "custom">(30);
  const [customStart, setCustomStart] = useState(() => shiftDateKey(todayKey, -13));
  const [customEnd, setCustomEnd] = useState(() => todayKey);

  // Trigger / Emotional moment form
  const [formOpen, setFormOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<{
    store: "trigger" | "meal";
    id: string;
  } | null>(null);
  const [formDateKey, setFormDateKey] = useState(todayKey);
  const [formEmotions, setFormEmotions] = useState<string[]>([]);
  const [formExperience, setFormExperience] = useState<EatingExperienceType>("emotional_urge");
  const [formSituations, setFormSituations] = useState<string[]>([]);
  const [formTimeOfDay, setFormTimeOfDay] = useState<TimeOfDayType>(() =>
    inferTimeOfDayFromClock(undefined, Date.now()),
  );
  const [formCoping, setFormCoping] = useState<string[]>([]);
  const [formCopingHelpful, setFormCopingHelpful] = useState<boolean | null>(null);
  const [formNote, setFormNote] = useState("");
  const [viewingItem, setViewingItem] = useState<UnifiedTimelineItem | null>(null);

  // AI / Fallback insight state
  const [insight, setInsight] = useState<EatingMapInsightResponse | null>(null);
  const [isInsightLoading, setIsInsightLoading] = useState(false);
  const [feedbackNote, setFeedbackNote] = useState("");
  const [feedbackSaved, setFeedbackSaved] = useState<boolean | null>(null);

  const snapshot = useMemo(
    () => ({
      meals,
      dailyMoods,
      triggerLogs,
      releaseSessions,
      companionDaily,
      journeyEntries,
      milestones,
      feedbacks,
    }),
    [
      meals,
      dailyMoods,
      triggerLogs,
      releaseSessions,
      companionDaily,
      journeyEntries,
      milestones,
      feedbacks,
    ],
  );

  const mapStats = useMemo(
    () =>
      analyzeEmotionalEatingMap(snapshot, {
        rangeDays: rangeMode,
        startDate: customStart,
        endDate: customEnd,
      }),
    [snapshot, rangeMode, customStart, customEnd],
  );

  const comparison = useMemo(() => compareSevenVsThirtyDays(snapshot), [snapshot]);

  const loadInsights = useCallback(
    async (forceRefresh = false) => {
      const localFallback: EatingMapInsightResponse = {
        ...computeEatingMapFallback(mapStats, language),
        source: "fallback",
        fallback: true,
      };

      if (!mapStats.hasSufficientData) {
        setInsight(localFallback);
        return;
      }

      const cacheKey = `${rangeMode}_${mapStats.startDateKey}_${mapStats.endDateKey}_${language}`;
      if (!forceRefresh) {
        const cached = readCachedAiJson<EatingMapInsightResponse>(
          localStorage,
          EATING_MAP_CACHE_KEY,
          cacheKey,
          mapStats.dataFingerprint,
        );
        if (cached) {
          setInsight(cached);
          return;
        }
      }

      setIsInsightLoading(true);
      try {
        const res = await fetch("/api/eating-map-insights", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            stats: {
              hasSufficientData: mapStats.hasSufficientData,
              totalMapRecords: mapStats.totalMapRecords,
              topEmotions: mapStats.topEmotions,
              urgeTriggers: mapStats.urgeTriggers,
              frequentSituations: mapStats.frequentSituations,
              timeOfDayPatterns: mapStats.timeOfDayPatterns,
              copingStats: mapStats.copingStats,
            },
            feedbackNotes: feedbacks
              .filter((f) => f.scope === "map" && f.note)
              .map((f) => `${f.helpful ? "Helpful" : "Not helpful"}: ${f.note}`),
            language,
          }),
        });

        if (res.ok) {
          const data = (await res.json()) as EatingMapInsightResponse;
          setInsight(data);
          if (data.source === "ai" && data.fallback === false) {
            writeCachedAiJson(
              localStorage,
              EATING_MAP_CACHE_KEY,
              cacheKey,
              mapStats.dataFingerprint,
              data,
            );
          }
        } else {
          setInsight(localFallback);
        }
      } catch {
        setInsight(localFallback);
      } finally {
        setIsInsightLoading(false);
      }
    },
    [mapStats, rangeMode, language, feedbacks],
  );

  useEffect(() => {
    void loadInsights(false);
  }, [loadInsights]);

  const resetForm = () => {
    setFormOpen(false);
    setEditingTarget(null);
    setFormDateKey(todayKey);
    setFormEmotions([]);
    setFormExperience("emotional_urge");
    setFormSituations([]);
    setFormTimeOfDay(inferTimeOfDayFromClock(undefined, Date.now()));
    setFormCoping([]);
    setFormCopingHelpful(null);
    setFormNote("");
  };

  const toggleItem = (list: string[], setter: (v: string[]) => void, id: string) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleSaveMoment = () => {
    const now = Date.now();
    const parts = formDateKey.split("-").map(Number);
    const labelDate = new Date(parts[0] ?? 2026, (parts[1] ?? 1) - 1, parts[2] ?? 1);

    if (editingTarget?.store === "meal") {
      setMeals((prev) =>
        prev.map((m) =>
          m.id === editingTarget.id
            ? {
                ...m,
                dateKey: formDateKey,
                emotions: formEmotions,
                eatingExperience: formExperience,
                situations: formSituations,
                timeOfDay: formTimeOfDay,
                copingMethods: formCoping,
                copingHelpful: formCopingHelpful,
                note: formNote.trim(),
                updatedAt: now,
              }
            : m,
        ),
      );
    } else if (editingTarget?.store === "trigger") {
      setTriggerLogs((prev) =>
        prev.map((t) =>
          t.id === editingTarget.id
            ? {
                ...t,
                dateKey: formDateKey,
                date: todayLabel(labelDate),
                emotions: formEmotions,
                eatingExperience: formExperience,
                situations: formSituations,
                timeOfDay: formTimeOfDay,
                copingMethods: formCoping,
                copingHelpful: formCopingHelpful,
                note: formNote.trim(),
                updatedAt: now,
              }
            : t,
        ),
      );
    } else {
      const entry: TriggerLogEntry = {
        id: newId(),
        dateKey: formDateKey,
        date: todayLabel(labelDate),
        timestamp: now,
        emotions: formEmotions,
        eatingExperience: formExperience,
        situations: formSituations,
        timeOfDay: formTimeOfDay,
        copingMethods: formCoping,
        copingHelpful: formCopingHelpful,
        note: formNote.trim(),
      };
      setTriggerLogs((prev) => [entry, ...prev]);
    }
    clearInsightCaches();
    resetForm();
  };

  const handleEditEntry = (item: UnifiedTimelineItem) => {
    if (item.sourceStore === "trigger" && item.rawTrigger) {
      const t = item.rawTrigger;
      setEditingTarget({ store: "trigger", id: t.id });
      setFormDateKey(t.dateKey);
      setFormEmotions(t.emotions);
      setFormExperience(t.eatingExperience);
      setFormSituations(t.situations);
      setFormTimeOfDay(t.timeOfDay);
      setFormCoping(t.copingMethods);
      setFormCopingHelpful(t.copingHelpful);
      setFormNote(t.note);
      setFormOpen(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (item.sourceStore === "meal" && item.rawMeal) {
      const m = item.rawMeal;
      setEditingTarget({ store: "meal", id: m.id });
      setFormDateKey(item.dateKey);
      setFormEmotions(item.emotions);
      setFormExperience(
        item.eatingExperience && item.eatingExperience !== "none"
          ? item.eatingExperience
          : "mindful_meal",
      );
      setFormSituations(item.situations);
      setFormTimeOfDay(item.timeOfDay);
      setFormCoping(item.copingMethods);
      setFormCopingHelpful(item.copingHelpful ?? null);
      setFormNote(m.note);
      setFormOpen(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleDeleteEntry = (item: UnifiedTimelineItem) => {
    if (
      !confirm(
        isEn
          ? "Remove this entry from your records?"
          : "确定删除这条记录吗？删除后地图统计也会同步更新。",
      )
    ) {
      return;
    }
    if (item.sourceStore === "trigger") {
      setTriggerLogs((prev) => prev.filter((t) => t.id !== item.sourceId));
    } else if (item.sourceStore === "meal") {
      setMeals((prev) => prev.filter((m) => m.id !== item.sourceId));
    }
    clearInsightCaches();
  };

  const handleSubmitInsightFeedback = (helpful: boolean) => {
    const newFb: AiFeedbackItem = {
      id: newId(),
      scope: "map",
      helpful,
      ...(feedbackNote.trim() ? { note: feedbackNote.trim() } : {}),
      timestamp: Date.now(),
    };
    setFeedbacks((prev) => [...prev, newFb]);
    setFeedbackSaved(helpful);
    setFeedbackNote("");
  };

  const maxEmotionCount = Math.max(1, ...mapStats.topEmotions.map((e) => e.count));
  const maxSituationCount = Math.max(1, ...mapStats.frequentSituations.map((s) => s.count));
  const maxTimeCount = Math.max(1, ...mapStats.timeOfDayPatterns.map((t) => t.totalCount));

  return (
    <AppShell>
      <PageHeader
        eyebrow="Emotional Eating Map"
        title={isEn ? "Emotional Eating Map" : "情绪饮食地图"}
        sub={
          isEn
            ? "Notice gentle patterns between feelings, situations, and eating—never to judge."
            : "温和地看见情绪、场景、时段与饮食之间的关联，没有对错与评判。"
        }
      />

      <div className="fade-up space-y-5 px-6 pb-28">
        {/* Seamless Switcher between Growth Journey & Emotional Eating Map */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-border bg-card p-1 shadow-soft">
          <Link
            to="/journey"
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs text-muted-foreground transition-colors hover:text-cocoa"
          >
            <Sprout className="h-3.5 w-3.5" />
            <span>{isEn ? "Growth Journey" : "成长之旅"}</span>
          </Link>
          <span className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-accent text-xs font-medium text-accent-foreground">
            <Compass className="h-3.5 w-3.5" />
            <span>{isEn ? "Eating Map" : "情绪饮食地图"}</span>
          </span>
        </div>

        {/* Quick Check-in Trigger Button or Drawer */}
        {!formOpen ? (
          <Button
            onClick={() => {
              resetForm();
              setFormOpen(true);
            }}
            className="h-12 w-full rounded-2xl bg-primary text-xs font-normal text-primary-foreground shadow-soft hover:bg-primary/90"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            {isEn ? "Log an Emotional / Eating Moment" : "记录一次情绪与饮食时刻"}
          </Button>
        ) : (
          <section className="rounded-3xl border border-border bg-card p-5 shadow-soft space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif text-base text-cocoa">
                {editingTarget
                  ? isEn
                    ? "Edit Saved Moment"
                    : "编辑这条记录"
                  : isEn
                    ? "Log Emotional & Trigger Moment"
                    : "记录此刻的情绪与进食感受"}
              </h2>
              <button
                type="button"
                aria-label={isEn ? "Close" : "关闭"}
                onClick={resetForm}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-muted-foreground">
                  {isEn ? "Date" : "日期"}
                </label>
                <input
                  type="date"
                  max={todayKey}
                  value={formDateKey}
                  onChange={(e) => setFormDateKey(e.target.value || todayKey)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-xs text-cocoa"
                />
              </div>
              <div>
                <label className="text-[11px] text-muted-foreground">
                  {isEn ? "Time of day" : "时段"}
                </label>
                <select
                  value={formTimeOfDay}
                  onChange={(e) => setFormTimeOfDay(e.target.value as TimeOfDayType)}
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-border bg-background px-3 text-xs text-cocoa"
                >
                  {TIME_OF_DAY_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {isEn ? t.en : t.zh}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <p className="text-xs text-muted-foreground">
                {isEn ? "1. Emotional states (multi-select)" : "1. 此刻的情绪感受（可多选）"}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {EMOTION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleItem(formEmotions, setFormEmotions, opt.id)}
                    className={`min-h-[38px] rounded-full px-3 py-1.5 text-xs transition ${
                      formEmotions.includes(opt.id)
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-secondary-foreground"
                    }`}
                  >
                    {isEn ? opt.en : opt.zh}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs text-muted-foreground">
                {isEn ? "2. Eating experience" : "2. 当时的进食体验"}
              </p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {EATING_EXPERIENCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormExperience(opt.id)}
                    className={`min-h-[44px] rounded-2xl border px-3.5 py-2 text-left text-xs transition ${
                      formExperience === opt.id
                        ? "border-primary bg-sage-soft text-accent-foreground font-medium"
                        : "border-border bg-background text-cocoa"
                    }`}
                  >
                    {isEn ? opt.en : opt.zh}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs text-muted-foreground">
                {isEn ? "3. Environmental situation (multi-select)" : "3. 所处场景或触发环境"}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {SITUATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleItem(formSituations, setFormSituations, opt.id)}
                    className={`min-h-[38px] rounded-full px-3 py-1.5 text-xs transition ${
                      formSituations.includes(opt.id)
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-secondary-foreground"
                    }`}
                  >
                    {isEn ? opt.en : opt.zh}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs text-muted-foreground">
                {isEn ? "4. Coping method tried (optional)" : "4. 尝试过的温柔应对方式（可选）"}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {COPING_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleItem(formCoping, setFormCoping, opt.id)}
                    className={`min-h-[38px] rounded-full px-3 py-1.5 text-xs transition ${
                      formCoping.includes(opt.id)
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-secondary-foreground"
                    }`}
                  >
                    {isEn ? opt.en : opt.zh}
                  </button>
                ))}
              </div>
              {formCoping.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-muted-foreground">
                    {isEn ? "Did it help ease things?" : "这种方式有帮到你吗？"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFormCopingHelpful((p) => (p === true ? null : true))}
                    className={`min-h-[36px] rounded-full px-3 text-xs ${
                      formCopingHelpful === true
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-secondary-foreground"
                    }`}
                  >
                    {isEn ? "Yes, helpful" : "有帮助"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormCopingHelpful((p) => (p === false ? null : false))}
                    className={`min-h-[36px] rounded-full px-3 text-xs ${
                      formCopingHelpful === false
                        ? "bg-cocoa text-white"
                        : "bg-secondary text-secondary-foreground"
                    }`}
                  >
                    {isEn ? "Not much" : "帮助不大"}
                  </button>
                </div>
              )}
            </div>

            <div>
              <p className="text-xs text-muted-foreground">
                {isEn ? "5. Optional note" : "5. 补充笔记（可选）"}
              </p>
              <textarea
                value={formNote}
                onChange={(e) => setFormNote(e.target.value)}
                rows={2}
                placeholder={
                  isEn
                    ? "What was happening right before, or what did you need?"
                    : "当时发生了什么？或是心里真正需要什么？"
                }
                className="mt-1.5 w-full resize-none rounded-2xl border border-border bg-background px-3.5 py-2.5 text-xs text-cocoa placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={resetForm} className="h-11 flex-1 rounded-2xl">
                {isEn ? "Cancel" : "取消"}
              </Button>
              <Button onClick={handleSaveMoment} className="h-11 flex-1 rounded-2xl">
                {editingTarget
                  ? isEn
                    ? "Save changes"
                    : "保存修改"
                  : isEn
                    ? "Save to Map"
                    : "存进情绪饮食地图"}
              </Button>
            </div>
          </section>
        )}

        {/* Date Range Filter Bar */}
        <section className="rounded-3xl border border-border bg-card p-4 shadow-soft space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-cocoa">
              <Calendar className="h-3.5 w-3.5 text-sage" />
              <span>{isEn ? "Date Window" : "查看范围"}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadInsights(true)}
              disabled={isInsightLoading}
              className="flex min-h-[38px] items-center gap-1.5 rounded-full border border-border bg-background px-3 text-[11px] text-cocoa hover:bg-sage-soft disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${isInsightLoading ? "animate-spin" : ""}`} />
              <span>{isEn ? "Refresh Insights" : "刷新观察"}</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { key: 7, zh: "最近 7 天", en: "7 Days" },
                { key: 30, zh: "最近 30 天", en: "30 Days" },
                { key: "custom", zh: "自定义", en: "Custom" },
              ] as const
            ).map((opt) => (
              <button
                key={String(opt.key)}
                type="button"
                onClick={() => setRangeMode(opt.key)}
                className={`min-h-[40px] rounded-xl text-xs transition ${
                  rangeMode === opt.key
                    ? "bg-primary text-primary-foreground font-medium"
                    : "bg-secondary text-secondary-foreground"
                }`}
              >
                {isEn ? opt.en : opt.zh}
              </button>
            ))}
          </div>

          {rangeMode === "custom" && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <input
                type="date"
                value={customStart}
                max={todayKey}
                onChange={(e) => setCustomStart(e.target.value)}
                className="min-h-[40px] rounded-xl border border-border bg-background px-2.5 text-xs text-cocoa"
              />
              <input
                type="date"
                value={customEnd}
                max={todayKey}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="min-h-[40px] rounded-xl border border-border bg-background px-2.5 text-xs text-cocoa"
              />
            </div>
          )}

          <p className="text-[11px] text-muted-foreground tabular-nums">
            {isEn
              ? `${mapStats.startDateKey} to ${mapStats.endDateKey} · ${mapStats.totalMapRecords} integrated records across ${mapStats.daysWithRecords} days`
              : `${mapStats.startDateKey} 至 ${mapStats.endDateKey} · 整合自 ${mapStats.daysWithRecords} 天的 ${mapStats.totalMapRecords} 条真实记录`}
          </p>
        </section>

        {/* Honest Empty / Insufficient Data Banner */}
        {!mapStats.hasSufficientData && (
          <section className="rounded-3xl border border-border bg-card p-5 shadow-soft">
            <p className="font-serif text-sm font-medium text-cocoa">
              {isEn ? "Your map is just getting started" : "你的情绪饮食地图正在慢慢长出轮廓"}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {isEn
                ? `There are currently ${mapStats.totalMapRecords} record(s) in this window. Log at least 3 meals, emotional moments, or release practices so we can surface honest observations—never guessed or fabricated data.`
                : `当前范围共有 ${mapStats.totalMapRecords} 条真实记录。累计记录 3 条或以上饮食、情绪时刻或释放练习后，这里才会整理出图案线索——我们不会为你编造任何空白记录。`}
            </p>
          </section>
        )}

        {/* Observational Insight Card (Strictly separates User Facts vs AI / Fallback) */}
        <section className="rounded-3xl border border-primary/25 bg-card p-5 shadow-soft space-y-3.5">
          <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2.5">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-primary" />
              <span className="font-serif text-sm font-medium text-cocoa">
                {isEn ? "Pattern Observation" : "温柔观察与线索"}
              </span>
            </div>
            <span className="text-[11px] text-muted-foreground">
              {isInsightLoading
                ? isEn
                  ? "Updating…"
                  : "整理中…"
                : insight?.source === "ai" && !insight.fallback
                  ? isEn
                    ? "AI Observation · Non-medical"
                    : "AI 观察整理 · 非医疗诊断"
                  : isEn
                    ? "Local Rule Summary (AI Unavailable)"
                    : "本地规则整理 · 非 AI 生成"}
            </span>
          </div>

          {insight && (
            <>
              <div>
                <p className="text-[11px] font-medium text-muted-foreground">
                  {isEn ? "Based on your recorded facts:" : "来自你记录的客观事实："}
                </p>
                <ul className="mt-1.5 space-y-1 text-xs text-cocoa">
                  {insight.factsSummary.map((fact, idx) => (
                    <li key={idx} className="leading-relaxed">
                      · {fact}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl bg-background/70 p-3.5 border border-border/50 space-y-2">
                <p className="text-[11px] font-medium text-primary">
                  {insight.fallback
                    ? isEn
                      ? "Observational summary (rule-based):"
                      : "观察提示（本地规则）："
                    : isEn
                      ? "Gentle AI observation (possibilities only):"
                      : "AI 温柔观察（仅供参考，非结论）："}
                </p>
                <p className="font-serif text-xs leading-relaxed text-cocoa">
                  {insight.observation}
                </p>
                {insight.gentlePossibilities.map((p, idx) => (
                  <p key={idx} className="text-xs leading-relaxed text-muted-foreground">
                    {p}
                  </p>
                ))}
              </div>

              <p className="text-xs leading-relaxed text-cocoa">
                <span className="font-medium text-primary">
                  {isEn ? "What helped: " : "关于应对方式："}
                </span>
                {insight.copingHighlight}
              </p>

              <p className="rounded-2xl bg-sage-soft/50 px-3.5 py-2.5 text-xs leading-relaxed text-cocoa">
                {insight.nextGentleIdea}
              </p>

              {/* Feedback loop to adapt future AI observations */}
              {mapStats.hasSufficientData && (
                <div className="border-t border-border/60 pt-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-muted-foreground">
                      {isEn
                        ? "Did this observation feel accurate & helpful?"
                        : "这份观察贴合你的真实感受吗？"}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSubmitInsightFeedback(true)}
                        className={`flex min-h-[36px] items-center gap-1 rounded-full px-3 text-[11px] transition ${
                          feedbackSaved === true
                            ? "bg-primary text-primary-foreground"
                            : "bg-secondary text-secondary-foreground"
                        }`}
                      >
                        <ThumbsUp className="h-3 w-3" />
                        <span>{isEn ? "Helpful" : "贴合"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSubmitInsightFeedback(false)}
                        className={`flex min-h-[36px] items-center gap-1 rounded-full px-3 text-[11px] transition ${
                          feedbackSaved === false
                            ? "bg-cocoa text-white"
                            : "bg-secondary text-secondary-foreground"
                        }`}
                      >
                        <ThumbsDown className="h-3 w-3" />
                        <span>{isEn ? "Not quite" : "不太贴合"}</span>
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    value={feedbackNote}
                    onChange={(e) => setFeedbackNote(e.target.value)}
                    placeholder={
                      isEn
                        ? "Optional note so future suggestions fit you better…"
                        : "可选：写一句反馈，让下次整理更贴合你的节奏…"
                    }
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-[11px] text-cocoa placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              )}
            </>
          )}
        </section>

        {/* 5 Dashboard Sections */}
        {/* Section 1: Most Frequently Reported Emotions */}
        <section className="rounded-3xl border border-border bg-card p-5 shadow-soft space-y-3">
          <h2 className="font-serif text-sm font-medium text-cocoa">
            {isEn ? "1. Most Frequently Reported Emotions" : "1. 最常记录的情绪状态"}
          </h2>
          {mapStats.topEmotions.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {isEn ? "No emotion entries in this window yet." : "这个时间段内暂无情绪记录。"}
            </p>
          ) : (
            <div className="space-y-2.5">
              {mapStats.topEmotions.map((item) => (
                <div key={item.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-cocoa">
                      {getOptionLabel(EMOTION_OPTIONS, item.id, language)}
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {item.count} {isEn ? "entries" : "次"} ({item.share}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${Math.max(8, (item.count / maxEmotionCount) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Section 2: Common Eating Urge Triggers */}
        <section className="rounded-3xl border border-border bg-card p-5 shadow-soft space-y-3">
          <div>
            <h2 className="font-serif text-sm font-medium text-cocoa">
              {isEn ? "2. Common Eating Urge Triggers" : "2. 饮食冲动常伴随的触发线索"}
            </h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {isEn
                ? "Co-occurrences noticed during urges or overeating—observations, never fixed causes."
                : "仅呈现情绪与场景在冲动时刻的同时出现，而非绝对因果。"}
            </p>
          </div>
          {mapStats.urgeTriggers.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {isEn
                ? "No urge-linked triggers logged in this window yet."
                : "这段时间尚未记录到冲动触发线索。"}
            </p>
          ) : (
            <div className="space-y-2">
              {mapStats.urgeTriggers.map((t, i) => (
                <div
                  key={`${t.emotion}-${t.situation}-${i}`}
                  className="flex items-center justify-between rounded-2xl border border-border/70 bg-background/70 px-3.5 py-2.5 text-xs"
                >
                  <span className="text-cocoa">
                    {t.emotion === "unspecified"
                      ? isEn
                        ? "Mixed mood"
                        : "混合感受"
                      : getOptionLabel(EMOTION_OPTIONS, t.emotion, language)}
                    {" · "}
                    {t.situation === "unspecified"
                      ? isEn
                        ? "Everyday setting"
                        : "日常场景"
                      : getOptionLabel(SITUATION_OPTIONS, t.situation, language)}
                  </span>
                  <span className="tabular-nums font-medium text-primary">
                    {t.count} {isEn ? "x" : "次"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Section 3: Frequently Reported Situations */}
        <section className="rounded-3xl border border-border bg-card p-5 shadow-soft space-y-3">
          <h2 className="font-serif text-sm font-medium text-cocoa">
            {isEn ? "3. Frequently Reported Situations" : "3. 常出现的环境与场景"}
          </h2>
          {mapStats.frequentSituations.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {isEn
                ? "No situations tagged yet—add situation tags when logging a meal or moment."
                : "暂无场景标签，记录一餐或情绪时刻时可顺手点选场景。"}
            </p>
          ) : (
            <div className="space-y-2.5">
              {mapStats.frequentSituations.map((s) => (
                <div key={s.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-cocoa">
                      {getOptionLabel(SITUATION_OPTIONS, s.id, language)}
                    </span>
                    <span className="tabular-nums text-muted-foreground">
                      {s.count} {isEn ? "entries" : "次"}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-cocoa/60 transition-all"
                      style={{ width: `${Math.max(8, (s.count / maxSituationCount) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Section 4: Time-of-Day Patterns */}
        <section className="rounded-3xl border border-border bg-card p-5 shadow-soft space-y-3">
          <div className="flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-sage" />
            <h2 className="font-serif text-sm font-medium text-cocoa">
              {isEn ? "4. Time-of-Day Patterns" : "4. 时段节律分布"}
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {mapStats.timeOfDayPatterns.map((bucket) => (
              <div
                key={bucket.timeOfDay}
                className="rounded-2xl border border-border/70 bg-background/70 p-3"
              >
                <p className="text-xs font-medium text-cocoa">
                  {getOptionLabel(TIME_OF_DAY_OPTIONS, bucket.timeOfDay, language)}
                </p>
                <p className="mt-1 text-lg font-serif text-cocoa tabular-nums">
                  {bucket.totalCount}
                  <span className="ml-1 text-[11px] font-sans text-muted-foreground">
                    {isEn ? "logs" : "条"}
                  </span>
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{
                      width: `${bucket.totalCount > 0 ? Math.max(12, (bucket.totalCount / maxTimeCount) * 100) : 0}%`,
                    }}
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-muted-foreground tabular-nums">
                  {isEn
                    ? `Urges/overeating: ${bucket.urgeCount}`
                    : `冲动/吃多：${bucket.urgeCount} 次`}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Section 5: Coping Strategies Users Report as Helpful */}
        <section className="rounded-3xl border border-border bg-card p-5 shadow-soft space-y-3">
          <div className="flex items-center gap-1.5">
            <HeartHandshake className="h-4 w-4 text-sage" />
            <h2 className="font-serif text-sm font-medium text-cocoa">
              {isEn ? "5. Coping Strategies Reported as Helpful" : "5. 对你有帮助的照顾方式"}
            </h2>
          </div>
          {mapStats.copingStats.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {isEn
                ? "No coping strategies recorded in this range yet."
                : "这段时间还没有记录尝试过的应对方法。"}
            </p>
          ) : (
            <div className="space-y-2">
              {mapStats.copingStats.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-2xl border border-border/70 bg-background/70 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <p className="font-medium text-cocoa">
                      {getOptionLabel(COPING_OPTIONS, c.id, language)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                      {isEn
                        ? `Tried ${c.count}x · Helpful ${c.helpfulCount}x`
                        : `尝试 ${c.count} 次 · 有帮助 ${c.helpfulCount} 次`}
                    </p>
                  </div>
                  <span className="tabular-nums text-xs font-medium text-primary">
                    {c.helpfulRate !== null ? `${c.helpfulRate}%` : isEn ? "Unrated" : "待反馈"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 7-Day vs 30-Day Comparison Card */}
        <section className="rounded-3xl border border-border bg-card p-5 shadow-soft space-y-3">
          <h2 className="font-serif text-sm font-medium text-cocoa">
            {isEn ? "7-Day vs 30-Day View" : "7 天与 30 天对比观察"}
          </h2>

          {!comparison.hasEnoughForComparison ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {isEn
                ? `Not enough history yet for a 7-day vs 30-day comparison (${comparison.sevenDayCount} in last 7 days, ${comparison.thirtyDayCount} in last 30 days). Keep logging gently at your own pace.`
                : `目前记录还不足以做 7 天与 30 天对比（近 7 天 ${comparison.sevenDayCount} 条，近 30 天 ${comparison.thirtyDayCount} 条）。按自己的节奏慢慢记录就好。`}
            </p>
          ) : (
            <div className="space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-background/80 p-3 border border-border/60">
                  <p className="text-[11px] text-muted-foreground">
                    {isEn ? "Last 7 Days" : "近 7 天"}
                  </p>
                  <p className="mt-1 font-serif text-base text-cocoa tabular-nums">
                    {comparison.sevenDayCount} {isEn ? "records" : "条记录"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-primary tabular-nums">
                    {isEn
                      ? `${comparison.selfAwarenessMoments7d} mindful moments`
                      : `${comparison.selfAwarenessMoments7d} 次温柔觉察`}
                  </p>
                </div>
                <div className="rounded-2xl bg-background/80 p-3 border border-border/60">
                  <p className="text-[11px] text-muted-foreground">
                    {isEn ? "Last 30 Days" : "近 30 天"}
                  </p>
                  <p className="mt-1 font-serif text-base text-cocoa tabular-nums">
                    {comparison.thirtyDayCount} {isEn ? "records" : "条记录"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-primary tabular-nums">
                    {isEn
                      ? `${comparison.selfAwarenessMoments30d} mindful moments`
                      : `${comparison.selfAwarenessMoments30d} 次温柔觉察`}
                  </p>
                </div>
              </div>

              {comparison.newlyObservedEmotions.length > 0 && (
                <p className="text-muted-foreground leading-relaxed">
                  <span className="font-medium text-cocoa">
                    {isEn ? "Newer feelings noticed this week: " : "近 7 天新出现的情绪："}
                  </span>
                  {comparison.newlyObservedEmotions
                    .map((id) => getOptionLabel(EMOTION_OPTIONS, id, language))
                    .join(isEn ? ", " : "、")}
                </p>
              )}

              {comparison.softenedEmotions.length > 0 && (
                <p className="text-muted-foreground leading-relaxed">
                  <span className="font-medium text-cocoa">
                    {isEn ? "Feelings appearing less often lately: " : "相比前几周减少出现的情绪："}
                  </span>
                  {comparison.softenedEmotions
                    .map((id) => getOptionLabel(EMOTION_OPTIONS, id, language))
                    .join(isEn ? ", " : "、")}
                </p>
              )}

              {comparison.newlyObservedTriggers.length > 0 && (
                <p className="text-muted-foreground leading-relaxed">
                  <span className="font-medium text-cocoa">
                    {isEn ? "Newly observed urge context: " : "近 7 天新观察到的触发线索："}
                  </span>
                  {comparison.newlyObservedTriggers
                    .slice(0, 2)
                    .map(
                      (t) =>
                        `${getOptionLabel(EMOTION_OPTIONS, t.emotion, language)} · ${t.situation === "unspecified" ? (isEn ? "general" : "日常") : getOptionLabel(SITUATION_OPTIONS, t.situation, language)}`,
                    )
                    .join(isEn ? "; " : "；")}
                </p>
              )}

              {comparison.helpfulCopingStrategies.length > 0 && (
                <p className="text-muted-foreground leading-relaxed">
                  <span className="font-medium text-cocoa">
                    {isEn ? "Helpful coping noted: " : "记录中对你有帮助的方法："}
                  </span>
                  {comparison.helpfulCopingStrategies
                    .slice(0, 3)
                    .map((c) => getOptionLabel(COPING_OPTIONS, c.id, language))
                    .join(isEn ? ", " : "、")}
                </p>
              )}
            </div>
          )}
        </section>

        {/* Underlying Journal & Trigger Entries (View / Edit / Delete) */}
        <section className="rounded-3xl border border-border bg-card p-5 shadow-soft space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-sm font-medium text-cocoa">
              {isEn ? "Entries in This Range" : "这段时间的真实记录"}
            </h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {mapStats.matchingEntries.length}
            </span>
          </div>

          {mapStats.matchingEntries.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {isEn
                ? "No meal or trigger entries in this selected window."
                : "当前选择的日期范围内还没有饮食或情绪触发记录。"}
            </p>
          ) : (
            <div className="space-y-2.5">
              {mapStats.matchingEntries.map((item) => (
                <article
                  key={item.uid}
                  className="rounded-2xl border border-border/70 bg-background/70 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setViewingItem(item)}
                      className="flex-1 text-left"
                    >
                      <p className="text-[11px] text-muted-foreground">
                        {item.dateKey} ·{" "}
                        {getOptionLabel(TIME_OF_DAY_OPTIONS, item.timeOfDay, language)}
                      </p>
                      <p className="mt-0.5 font-serif text-xs font-medium text-cocoa">
                        {item.sourceStore === "trigger" && item.eatingExperience
                          ? getOptionLabel(
                              EATING_EXPERIENCE_OPTIONS,
                              item.eatingExperience,
                              language,
                            )
                          : item.title}
                      </p>
                      {item.emotions.length > 0 && (
                        <p className="mt-1 text-[11px] text-primary">
                          {item.emotions
                            .map((e) => getOptionLabel(EMOTION_OPTIONS, e, language))
                            .join(" · ")}
                        </p>
                      )}
                      {item.note && (
                        <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                          {item.note}
                        </p>
                      )}
                    </button>

                    {(item.editable || item.deletable) && (
                      <div className="flex shrink-0 items-center">
                        {(item.sourceStore === "trigger" || item.sourceStore === "meal") && (
                          <>
                            <button
                              type="button"
                              aria-label={isEn ? "Edit entry" : "编辑记录"}
                              onClick={() => handleEditEntry(item)}
                              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={isEn ? "Delete entry" : "删除记录"}
                              onClick={() => handleDeleteEntry(item)}
                              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Privacy Notice Footer */}
        <footer className="flex items-center justify-between rounded-2xl border border-border/70 bg-card/60 px-4 py-3 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-sage" />
            <span>
              {isEn
                ? "Stored privately on your device. Manage or delete anytime."
                : "记录仅保存在你的设备中，可随时查看、编辑或删除。"}
            </span>
          </div>
          <Link to="/profile" className="shrink-0 font-medium text-primary underline">
            {isEn ? "Privacy" : "隐私设置"}
          </Link>
        </footer>
      </div>

      {/* Entry Detail Modal */}
      {viewingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <span className="text-xs text-muted-foreground">
                {viewingItem.dateKey} ·{" "}
                {getOptionLabel(TIME_OF_DAY_OPTIONS, viewingItem.timeOfDay, language)}
              </span>
              <button
                type="button"
                aria-label={isEn ? "Close" : "关闭"}
                onClick={() => setViewingItem(null)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <h3 className="font-serif text-base text-cocoa">
              {viewingItem.sourceStore === "trigger" && viewingItem.eatingExperience
                ? getOptionLabel(EATING_EXPERIENCE_OPTIONS, viewingItem.eatingExperience, language)
                : viewingItem.title}
            </h3>
            {viewingItem.emotions.length > 0 && (
              <p className="text-xs text-cocoa">
                <span className="text-muted-foreground">{isEn ? "Emotions: " : "情绪："}</span>
                {viewingItem.emotions
                  .map((e) => getOptionLabel(EMOTION_OPTIONS, e, language))
                  .join(isEn ? ", " : "、")}
              </p>
            )}
            {viewingItem.situations.length > 0 && (
              <p className="text-xs text-cocoa">
                <span className="text-muted-foreground">{isEn ? "Situations: " : "场景："}</span>
                {viewingItem.situations
                  .map((s) => getOptionLabel(SITUATION_OPTIONS, s, language))
                  .join(isEn ? ", " : "、")}
              </p>
            )}
            {viewingItem.copingMethods.length > 0 && (
              <p className="text-xs text-cocoa">
                <span className="text-muted-foreground">
                  {isEn ? "Coping tried: " : "尝试应对："}
                </span>
                {viewingItem.copingMethods
                  .map((c) => getOptionLabel(COPING_OPTIONS, c, language))
                  .join(isEn ? ", " : "、")}
              </p>
            )}
            {viewingItem.note && (
              <p className="rounded-2xl bg-background p-3 text-xs leading-relaxed text-cocoa">
                {viewingItem.note}
              </p>
            )}
            <Button
              onClick={() => setViewingItem(null)}
              className="mt-2 h-11 w-full rounded-2xl text-xs"
            >
              {isEn ? "Close" : "关闭"}
            </Button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
