import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Sparkles,
  RefreshCw,
  ThumbsUp,
  ThumbsDown,
  Award,
  Plus,
  Trash2,
  Check,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/lib/language";
import type { Meal } from "@/lib/mock";
import {
  AI_FEEDBACK_KEY,
  GROWTH_REFLECTION_CACHE_KEY,
  MILESTONES_KEY,
  TRIGGER_LOGS_KEY,
  clearInsightCaches,
  newId,
  seedFeedbacks,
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
import { analyzeGrowthPeriod } from "@/shared/analytics";
import {
  COPING_OPTIONS,
  EMOTION_OPTIONS,
  MILESTONE_PRESETS,
  getOptionLabel,
} from "@/shared/eating-map-taxonomy";
import {
  computeGrowthReflectionFallback,
  readCachedAiJson,
  writeCachedAiJson,
} from "@/shared/fallback";
import type { GrowthReflectionResponse } from "@/shared/response-types";

interface GrowthJourneyUpgradeProps {
  selectedDate: Date;
  entries: JourneyEntry[];
  onAddGuidedReflection: (entry: JourneyEntry) => void;
  meals: Meal[];
  dailyMoods: DailyMoodMap;
  releaseSessions: Record<string, ReleaseSessionRecord[]>;
  companionDaily: Record<string, CompanionDailyRecord>;
}

export function GrowthJourneyUpgrade({
  selectedDate,
  entries,
  onAddGuidedReflection,
  meals,
  dailyMoods,
  releaseSessions,
  companionDaily,
}: GrowthJourneyUpgradeProps) {
  const { language, isEn } = useLanguage();
  const selectedDateKey = useMemo(() => toDateKey(selectedDate), [selectedDate]);
  const selectedDateLabel = useMemo(() => todayLabel(selectedDate), [selectedDate]);

  const [triggerLogs] = usePersistentState<TriggerLogEntry[]>(TRIGGER_LOGS_KEY, seedTriggerLogs);
  const [milestones, setMilestones] = usePersistentState<MilestoneItem[]>(
    MILESTONES_KEY,
    seedMilestones,
  );
  const [feedbacks, setFeedbacks] = usePersistentState<AiFeedbackItem[]>(
    AI_FEEDBACK_KEY,
    seedFeedbacks,
  );

  // A. Guided 6-Question Daily Reflection state
  const [guidedOpen, setGuidedOpen] = useState(false);
  const [qHowFeeling, setQHowFeeling] = useState("");
  const [qEmotions, setQEmotions] = useState<string[]>([]);
  const [qUrge, setQUrge] = useState<"yes" | "a_little" | "no">("no");
  const [qResponse, setQResponse] = useState("");
  const [qCoping, setQCoping] = useState<string[]>([]);
  const [qHelpedText, setQHelpedText] = useState("");
  const [qSelfMessage, setQSelfMessage] = useState("");
  const [guidedSavedNotice, setGuidedSavedNotice] = useState(false);

  // C & D. Weekly / Monthly Growth Reflection state
  const [reviewPeriod, setReviewPeriod] = useState<"weekly" | "monthly">("weekly");
  const [reviewData, setReviewData] = useState<GrowthReflectionResponse | null>(null);
  const [isReviewLoading, setIsReviewLoading] = useState(false);
  const [reviewFeedbackNote, setReviewFeedbackNote] = useState("");
  const [reviewFeedbackChoice, setReviewFeedbackChoice] = useState<boolean | null>(null);

  // E. Milestones state
  const [customMilestone, setCustomMilestone] = useState("");
  const [milestoneCelebrated, setMilestoneCelebrated] = useState<string | null>(null);

  const snapshot = useMemo(
    () => ({
      meals,
      dailyMoods,
      triggerLogs,
      releaseSessions,
      companionDaily,
      journeyEntries: entries,
      milestones,
      feedbacks,
    }),
    [
      meals,
      dailyMoods,
      triggerLogs,
      releaseSessions,
      companionDaily,
      entries,
      milestones,
      feedbacks,
    ],
  );

  const periodStats = useMemo(
    () => analyzeGrowthPeriod(snapshot, reviewPeriod),
    [snapshot, reviewPeriod],
  );

  const loadGrowthReflection = useCallback(
    async (forceRefresh = false) => {
      const localFallback: GrowthReflectionResponse = {
        ...computeGrowthReflectionFallback(periodStats, language),
        source: "fallback",
        fallback: true,
      };

      if (!periodStats.hasSufficientData) {
        setReviewData(localFallback);
        return;
      }

      const cacheKey = `${reviewPeriod}_${periodStats.startDateKey}_${periodStats.endDateKey}_${language}`;
      if (!forceRefresh) {
        const cached = readCachedAiJson<GrowthReflectionResponse>(
          localStorage,
          GROWTH_REFLECTION_CACHE_KEY,
          cacheKey,
          periodStats.dataFingerprint,
        );
        if (cached) {
          setReviewData(cached);
          return;
        }
      }

      setIsReviewLoading(true);
      try {
        const res = await fetch("/api/growth-reflection", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            stats: periodStats,
            language,
          }),
        });

        if (res.ok) {
          const data = (await res.json()) as GrowthReflectionResponse;
          setReviewData(data);
          if (data.source === "ai" && data.fallback === false) {
            writeCachedAiJson(
              localStorage,
              GROWTH_REFLECTION_CACHE_KEY,
              cacheKey,
              periodStats.dataFingerprint,
              data,
            );
          }
        } else {
          setReviewData(localFallback);
        }
      } catch {
        setReviewData(localFallback);
      } finally {
        setIsReviewLoading(false);
      }
    },
    [periodStats, reviewPeriod, language],
  );

  useEffect(() => {
    void loadGrowthReflection(false);
  }, [loadGrowthReflection]);

  const toggleMulti = (list: string[], setter: (v: string[]) => void, id: string) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleSaveGuidedReflection = () => {
    const parts: string[] = [];
    if (qHowFeeling.trim()) {
      parts.push(`${isEn ? "Today I feel" : "今天的状态"}：${qHowFeeling.trim()}`);
    }
    if (qEmotions.length > 0) {
      parts.push(
        `${isEn ? "Emotions" : "情绪"}：${qEmotions.map((id) => getOptionLabel(EMOTION_OPTIONS, id, language)).join(isEn ? ", " : "、")}`,
      );
    }
    parts.push(
      `${isEn ? "Eating urges" : "饮食冲动"}：${
        qUrge === "yes"
          ? isEn
            ? "Yes"
            : "有明显冲动"
          : qUrge === "a_little"
            ? isEn
              ? "A little"
              : "有一点"
            : isEn
              ? "None"
              : "没有"
      }`,
    );
    if (qResponse.trim()) {
      parts.push(`${isEn ? "How I responded" : "我的回应"}：${qResponse.trim()}`);
    }
    if (qCoping.length > 0 || qHelpedText.trim()) {
      const copingLabels = qCoping
        .map((id) => getOptionLabel(COPING_OPTIONS, id, language))
        .join(isEn ? ", " : "、");
      const combinedHelped = [copingLabels, qHelpedText.trim()].filter(Boolean).join(" · ");
      parts.push(`${isEn ? "What helped" : "有帮助的事"}：${combinedHelped}`);
    }
    if (qSelfMessage.trim()) {
      parts.push(`${isEn ? "To myself" : "想对自己说"}：${qSelfMessage.trim()}`);
    }

    if (parts.length <= 1 && !qHowFeeling.trim() && !qResponse.trim() && !qSelfMessage.trim()) {
      return;
    }

    const entry: JourneyEntry = {
      id: newId(),
      date: selectedDateLabel,
      dateKey: selectedDateKey,
      timestamp: Date.now(),
      mood: qEmotions.includes("calm") || qEmotions.includes("content") ? "🌿" : "☀️",
      moodLabel:
        qEmotions.length > 0
          ? getOptionLabel(EMOTION_OPTIONS, qEmotions[0]!, language)
          : isEn
            ? "Daily Reflection"
            : "每日觉察",
      type: isEn ? "Note" : "随笔",
      text: parts.join("\n"),
      emotions: qEmotions,
      hadEatingUrge: qUrge,
      ...(qResponse.trim() ? { responseToFeelings: qResponse.trim() } : {}),
      ...(qHelpedText.trim() ? { whatHelped: qHelpedText.trim() } : {}),
      ...(qSelfMessage.trim() ? { noteToSelf: qSelfMessage.trim() } : {}),
      ...(qCoping.length > 0 ? { copingMethods: qCoping, copingHelpful: true } : {}),
      reflectionAnswers: {
        ...(qHowFeeling.trim() ? { howFeeling: qHowFeeling.trim() } : {}),
        ...(qEmotions.length > 0 ? { emotionsText: qEmotions.join(",") } : {}),
        eatingUrges: qUrge,
        ...(qResponse.trim() ? { howResponded: qResponse.trim() } : {}),
        ...(qHelpedText.trim() ? { whatHelped: qHelpedText.trim() } : {}),
        ...(qSelfMessage.trim() ? { messageToSelf: qSelfMessage.trim() } : {}),
      },
    };

    onAddGuidedReflection(entry);
    clearInsightCaches();

    setQHowFeeling("");
    setQEmotions([]);
    setQUrge("no");
    setQResponse("");
    setQCoping([]);
    setQHelpedText("");
    setQSelfMessage("");
    setGuidedSavedNotice(true);
    setTimeout(() => setGuidedSavedNotice(false), 3000);
  };

  const handleAddMilestone = (
    title: string,
    category: "awareness" | "self_kindness" | "coping" | "custom",
  ) => {
    const clean = title.trim();
    if (!clean) return;
    const item: MilestoneItem = {
      id: newId(),
      dateKey: selectedDateKey,
      date: selectedDateLabel,
      timestamp: Date.now(),
      title: clean,
      category,
    };
    setMilestones((prev) => [item, ...prev]);
    clearInsightCaches();
    setMilestoneCelebrated(clean);
    if (category === "custom") setCustomMilestone("");
    setTimeout(() => setMilestoneCelebrated(null), 3200);
  };

  const handleDeleteMilestone = (id: string) => {
    setMilestones((prev) => prev.filter((m) => m.id !== id));
    clearInsightCaches();
  };

  const handleSaveReviewFeedback = (helpful: boolean) => {
    const fb: AiFeedbackItem = {
      id: newId(),
      scope: reviewPeriod,
      helpful,
      ...(reviewFeedbackNote.trim() ? { note: reviewFeedbackNote.trim() } : {}),
      timestamp: Date.now(),
    };
    setFeedbacks((prev) => [...prev, fb]);
    setReviewFeedbackChoice(helpful);
    setReviewFeedbackNote("");
  };

  return (
    <div className="space-y-5 mt-5">
      {/* A. Guided 6-Question Daily Reflection */}
      <section className="rounded-3xl border border-border bg-card/90 p-5 shadow-soft">
        <button
          type="button"
          onClick={() => setGuidedOpen((v) => !v)}
          className="flex min-h-[44px] w-full items-center justify-between text-left"
        >
          <div>
            <p className="text-xs font-medium text-primary">
              {isEn ? "Daily Guided Reflection" : "每日温柔六问"}
            </p>
            <p className="mt-0.5 font-serif text-sm text-cocoa">
              {isEn
                ? "6 gentle questions to check in with feelings & urges"
                : "用六个温和的问题，慢慢梳理今天的心情与食欲"}
            </p>
          </div>
          {guidedOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
        </button>

        {guidedSavedNotice && (
          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-sage-soft px-3.5 py-2.5 text-xs text-accent-foreground">
            <Check className="h-4 w-4 shrink-0" />
            <span>
              {isEn
                ? "Saved privately to your timeline & synced with your map."
                : "已私密保存到成长时间线，并同步到情绪饮食地图。"}
            </span>
          </div>
        )}

        {guidedOpen && (
          <div className="mt-4 space-y-4 border-t border-border/60 pt-4">
            <div>
              <label className="text-xs text-cocoa font-medium">
                {isEn ? "1. How are you feeling today?" : "1. 今天整体感觉怎么样？"}
              </label>
              <input
                type="text"
                value={qHowFeeling}
                onChange={(e) => setQHowFeeling(e.target.value)}
                placeholder={
                  isEn
                    ? "e.g., A little tired, trying to take it easy…"
                    : "例如：有点累，但想慢慢照顾好自己…"
                }
                className="mt-1.5 w-full rounded-2xl border border-border bg-background px-3.5 py-2.5 text-xs text-cocoa focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <p className="text-xs text-cocoa font-medium">
                {isEn ? "2. What emotions did you experience today?" : "2. 今天经历了哪些情绪？"}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {EMOTION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleMulti(qEmotions, setQEmotions, opt.id)}
                    className={`min-h-[36px] rounded-full px-3 py-1 text-xs transition ${
                      qEmotions.includes(opt.id)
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
              <p className="text-xs text-cocoa font-medium">
                {isEn
                  ? "3. Did you experience any eating urges?"
                  : "3. 今天有出现情绪性想吃的冲动吗？"}
              </p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "yes", zh: "有冲动", en: "Yes" },
                    { id: "a_little", zh: "有一点", en: "A little" },
                    { id: "no", zh: "没有", en: "No" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setQUrge(opt.id)}
                    className={`min-h-[40px] rounded-xl text-xs transition ${
                      qUrge === opt.id
                        ? "bg-primary text-primary-foreground font-medium"
                        : "bg-secondary text-secondary-foreground"
                    }`}
                  >
                    {isEn ? opt.en : opt.zh}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs text-cocoa font-medium">
                {isEn
                  ? "4. How did you respond to those feelings?"
                  : "4. 当这些感觉来时，你是怎么回应的？"}
              </label>
              <textarea
                rows={2}
                value={qResponse}
                onChange={(e) => setQResponse(e.target.value)}
                placeholder={
                  isEn
                    ? "Whatever happened—whether you paused or ate—no judgment here…"
                    : "无论停下来了还是吃了东西，都可以不带评判地写下来…"
                }
                className="mt-1.5 w-full resize-none rounded-2xl border border-border bg-background px-3.5 py-2.5 text-xs text-cocoa focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <p className="text-xs text-cocoa font-medium">
                {isEn ? "5. What helped you feel better?" : "5. 有什么让你感觉舒服一点的事？"}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {COPING_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleMulti(qCoping, setQCoping, opt.id)}
                    className={`min-h-[36px] rounded-full px-3 py-1 text-xs transition ${
                      qCoping.includes(opt.id)
                        ? "bg-primary text-primary-foreground"
                        : "bg-secondary text-secondary-foreground"
                    }`}
                  >
                    {isEn ? opt.en : opt.zh}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={qHelpedText}
                onChange={(e) => setQHelpedText(e.target.value)}
                placeholder={
                  isEn ? "Anything else that soothed you (optional)…" : "其他帮到你的小事（选填）…"
                }
                className="mt-2 w-full rounded-2xl border border-border bg-background px-3.5 py-2 text-xs text-cocoa focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label className="text-xs text-cocoa font-medium">
                {isEn
                  ? "6. What would you like to tell yourself today?"
                  : "6. 今天想温柔对自己说的一句话？"}
              </label>
              <input
                type="text"
                value={qSelfMessage}
                onChange={(e) => setQSelfMessage(e.target.value)}
                placeholder={
                  isEn
                    ? "e.g., You did your best today, and that's enough."
                    : "例如：今天已经尽力照顾自己了，这就很好。"
                }
                className="mt-1.5 w-full rounded-2xl border border-border bg-background px-3.5 py-2.5 text-xs text-cocoa focus:border-primary focus:outline-none"
              />
            </div>

            <Button
              onClick={handleSaveGuidedReflection}
              className="h-11 w-full rounded-2xl bg-primary text-xs font-normal text-primary-foreground shadow-soft hover:bg-primary/90"
            >
              {isEn ? "Save Daily Reflection Privately" : "私密保存今天的反思"}
            </Button>
          </div>
        )}
      </section>

      {/* C & D. Weekly Growth Summary & Monthly Growth Review */}
      <section className="rounded-3xl border border-border bg-card/90 p-5 shadow-soft space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-primary" />
            <h2 className="font-serif text-base font-medium text-cocoa">
              {reviewPeriod === "weekly"
                ? isEn
                  ? "Weekly Growth Summary"
                  : "本周成长小结"
                : isEn
                  ? "Monthly Growth Review"
                  : "本月成长回顾"}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void loadGrowthReflection(true)}
            disabled={isReviewLoading}
            className="flex min-h-[38px] items-center gap-1 rounded-full border border-border bg-background px-3 text-[11px] text-cocoa hover:bg-sage-soft disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${isReviewLoading ? "animate-spin" : ""}`} />
            <span>{isEn ? "Refresh" : "刷新"}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { key: "weekly", zh: "每周回顾 (7天)", en: "Weekly (7 Days)" },
              { key: "monthly", zh: "每月回顾 (30天)", en: "Monthly (30 Days)" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setReviewPeriod(tab.key)}
              className={`min-h-[42px] rounded-2xl text-xs transition ${
                reviewPeriod === tab.key
                  ? "bg-primary text-primary-foreground font-medium"
                  : "bg-secondary text-secondary-foreground"
              }`}
            >
              {isEn ? tab.en : tab.zh}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground border-b border-border/60 pb-2.5 tabular-nums">
          <span>
            {periodStats.startDateKey} → {periodStats.endDateKey} · {periodStats.daysWithCheckIns}{" "}
            {isEn ? "days with entries" : "天有记录"}
          </span>
          <span>
            {isReviewLoading
              ? isEn
                ? "Generating…"
                : "整理中…"
              : reviewData?.source === "ai" && !reviewData.fallback
                ? isEn
                  ? "AI Reflection · Observational"
                  : "AI 个性化总结 · 非医疗建议"
                : isEn
                  ? "Local Summary (AI Unavailable)"
                  : "本地规则整理 · 非 AI 生成"}
          </span>
        </div>

        {reviewData && (
          <div className="space-y-3 text-xs">
            <div className="rounded-2xl bg-background/70 p-3.5 border border-border/50">
              <p className="font-medium text-primary">
                {isEn ? "Emotional Highlights" : "1. 情绪状态重点"}
              </p>
              <p className="mt-1 font-serif leading-relaxed text-cocoa">
                {reviewData.emotionalHighlights}
              </p>
            </div>

            <div className="rounded-2xl bg-background/70 p-3.5 border border-border/50">
              <p className="font-medium text-primary">
                {isEn ? "Self-awareness" : "2. 自我觉察与触发看见"}
              </p>
              <p className="mt-1 font-serif leading-relaxed text-cocoa">
                {reviewData.selfAwareness}
              </p>
            </div>

            <div className="rounded-2xl bg-background/70 p-3.5 border border-border/50">
              <p className="font-medium text-primary">
                {isEn ? "Positive Moments" : "3. 温柔与积极的时刻"}
              </p>
              <p className="mt-1 font-serif leading-relaxed text-cocoa">
                {reviewData.positiveMoments}
              </p>
            </div>

            <div className="rounded-2xl bg-background/70 p-3.5 border border-border/50">
              <p className="font-medium text-cocoa">{isEn ? "Challenges" : "4. 仍感挑战的时刻"}</p>
              <p className="mt-1 font-serif leading-relaxed text-muted-foreground">
                {reviewData.challenges}
              </p>
            </div>

            <div className="rounded-2xl bg-sage-soft/60 p-3.5">
              <p className="font-medium text-accent-foreground">
                {isEn ? "Gentle Next Step" : "5. 下一步小小尝试"}
              </p>
              <p className="mt-1 font-serif leading-relaxed text-cocoa">{reviewData.nextStep}</p>
            </div>

            {reviewPeriod === "monthly" && reviewData.progressSummary && (
              <div className="rounded-2xl border border-border/70 bg-background/80 p-3.5 space-y-2">
                <p className="font-medium text-cocoa">
                  {isEn ? "Monthly Progress Summary" : "本月自我觉察进展"}
                </p>
                <p className="leading-relaxed text-muted-foreground">
                  {reviewData.progressSummary}
                </p>
                {periodStats.copingExplored.length > 0 && (
                  <p className="text-[11px] text-primary">
                    {isEn ? "Coping methods explored: " : "本月尝试过的应对方法："}
                    {periodStats.copingExplored
                      .slice(0, 4)
                      .map((c) => getOptionLabel(COPING_OPTIONS, c.id, language))
                      .join(isEn ? ", " : "、")}
                  </p>
                )}
              </div>
            )}

            {/* User helpfulness feedback */}
            {periodStats.hasSufficientData && (
              <div className="border-t border-border/60 pt-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-muted-foreground">
                    {isEn ? "Was this reflection helpful?" : "这份回顾对你有帮助吗？"}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSaveReviewFeedback(true)}
                      className={`flex min-h-[36px] items-center gap-1 rounded-full px-3 text-[11px] ${
                        reviewFeedbackChoice === true
                          ? "bg-primary text-primary-foreground"
                          : "bg-secondary text-secondary-foreground"
                      }`}
                    >
                      <ThumbsUp className="h-3 w-3" />
                      <span>{isEn ? "Helpful" : "有帮助"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveReviewFeedback(false)}
                      className={`flex min-h-[36px] items-center gap-1 rounded-full px-3 text-[11px] ${
                        reviewFeedbackChoice === false
                          ? "bg-cocoa text-white"
                          : "bg-secondary text-secondary-foreground"
                      }`}
                    >
                      <ThumbsDown className="h-3 w-3" />
                      <span>{isEn ? "Adjust" : "希望更贴合"}</span>
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={reviewFeedbackNote}
                  onChange={(e) => setReviewFeedbackNote(e.target.value)}
                  placeholder={
                    isEn
                      ? "Tell Mellow what felt right or what to adapt…"
                      : "可选：写一句你的想法，帮助下次调整建议…"
                  }
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-[11px] text-cocoa placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />
              </div>
            )}
          </div>
        )}
      </section>

      {/* E. Personal Milestones */}
      <section className="rounded-3xl border border-border bg-card/90 p-5 shadow-soft space-y-3.5">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-primary" />
          <div>
            <h2 className="font-serif text-base font-medium text-cocoa">
              {isEn ? "Personal Milestones" : "温柔里程碑"}
            </h2>
            <p className="text-[11px] text-muted-foreground">
              {isEn
                ? "Save moments of kindness and awareness—never streaks or scores."
                : "记下每一个值得为自己欣喜的觉察瞬间，没有连续打卡压力。"}
            </p>
          </div>
        </div>

        {milestoneCelebrated && (
          <div className="rounded-2xl bg-sage-soft p-3 text-xs text-accent-foreground animate-in fade-in">
            🌿{" "}
            {isEn
              ? `Celebrated gently: “${milestoneCelebrated}”`
              : `已为你温柔收下这个里程碑：「${milestoneCelebrated}」`}
          </div>
        )}

        <div className="space-y-2">
          <p className="text-[11px] text-muted-foreground">
            {isEn ? "Tap to save a milestone:" : "点击快速记下一个瞬间："}
          </p>
          {MILESTONE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleAddMilestone(isEn ? preset.en : preset.zh, preset.category)}
              className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-2xl border border-border/80 bg-background/70 px-3.5 py-2.5 text-left text-xs text-cocoa hover:bg-sage-soft/50 transition"
            >
              <span>{isEn ? preset.en : preset.zh}</span>
              <Plus className="h-3.5 w-3.5 shrink-0 text-primary" />
            </button>
          ))}
        </div>

        <div className="flex gap-2 pt-1">
          <input
            type="text"
            value={customMilestone}
            onChange={(e) => setCustomMilestone(e.target.value)}
            placeholder={
              isEn ? "Or write your own meaningful moment…" : "或写下你自己的一个成长瞬间…"
            }
            className="flex-1 rounded-2xl border border-border bg-background px-3.5 py-2.5 text-xs text-cocoa placeholder:text-muted-foreground focus:border-primary focus:outline-none"
          />
          <Button
            type="button"
            onClick={() => handleAddMilestone(customMilestone, "custom")}
            disabled={!customMilestone.trim()}
            className="h-11 rounded-2xl px-4 text-xs"
          >
            {isEn ? "Save" : "记录"}
          </Button>
        </div>

        {milestones.length > 0 && (
          <div className="space-y-2 border-t border-border/60 pt-3">
            {milestones.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-2 rounded-2xl bg-sage-soft/35 px-3.5 py-2.5"
              >
                <div>
                  <p className="text-[11px] text-muted-foreground">{m.date}</p>
                  <p className="font-serif text-xs text-cocoa">{m.title}</p>
                </div>
                <button
                  type="button"
                  aria-label={isEn ? "Remove milestone" : "删除里程碑"}
                  onClick={() => handleDeleteMilestone(m.id)}
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
