import type { Meal } from "@/lib/mock";
import type {
  AiFeedbackItem,
  CompanionDailyRecord,
  DailyMoodMap,
  JourneyEntry,
  MilestoneItem,
  ReleaseSessionRecord,
  TriggerLogEntry,
} from "@/lib/store";
import { toDateKey } from "@/lib/store";
import {
  inferExperienceFromHungerAndNote,
  inferTimeOfDayFromClock,
  normalizeEmotionToken,
  type EatingExperienceType,
  type TimeOfDayType,
} from "@/shared/eating-map-taxonomy";

export interface UnifiedDataSnapshot {
  meals: Meal[];
  dailyMoods: DailyMoodMap;
  triggerLogs: TriggerLogEntry[];
  releaseSessions: Record<string, ReleaseSessionRecord[]>;
  companionDaily: Record<string, CompanionDailyRecord>;
  journeyEntries: JourneyEntry[];
  milestones: MilestoneItem[];
  feedbacks: AiFeedbackItem[];
}

export interface UnifiedTimelineItem {
  uid: string;
  sourceStore: "meal" | "trigger" | "journey" | "release" | "milestone" | "mood";
  sourceId: string;
  dateKey: string;
  displayDate: string;
  timestamp: number;
  title: string;
  subtitle?: string;
  note?: string;
  emotions: string[];
  eatingExperience?: EatingExperienceType | "none";
  situations: string[];
  timeOfDay: TimeOfDayType;
  copingMethods: string[];
  copingHelpful?: boolean | null;
  editable: boolean;
  deletable: boolean;
  rawMeal?: Meal;
  rawTrigger?: TriggerLogEntry;
  rawJourney?: JourneyEntry;
  rawMilestone?: MilestoneItem;
}

export interface RankedMetric {
  id: string;
  count: number;
  share: number;
}

export interface UrgeTriggerPair {
  emotion: string;
  situation: string;
  count: number;
}

export interface CopingStat {
  id: string;
  count: number;
  helpfulCount: number;
  unhelpfulCount: number;
  unratedCount: number;
  helpfulRate: number | null;
}

export interface TimeOfDayStat {
  timeOfDay: TimeOfDayType;
  totalCount: number;
  urgeCount: number;
}

export interface EmotionalEatingMapStats {
  startDateKey: string;
  endDateKey: string;
  totalMapRecords: number;
  mealCount: number;
  triggerLogCount: number;
  releaseCount: number;
  reflectionCount: number;
  daysWithRecords: number;
  hasSufficientData: boolean;
  topEmotions: RankedMetric[];
  urgeTriggers: UrgeTriggerPair[];
  frequentSituations: RankedMetric[];
  timeOfDayPatterns: TimeOfDayStat[];
  copingStats: CopingStat[];
  experienceCounts: Record<EatingExperienceType, number>;
  matchingEntries: UnifiedTimelineItem[];
  dataFingerprint: string;
}

export interface SevenVsThirtyComparison {
  hasEnoughForComparison: boolean;
  sevenDayCount: number;
  thirtyDayCount: number;
  priorWindowCount: number;
  newlyObservedEmotions: string[];
  softenedEmotions: string[];
  newlyObservedTriggers: UrgeTriggerPair[];
  helpfulCopingStrategies: CopingStat[];
  selfAwarenessMoments7d: number;
  selfAwarenessMoments30d: number;
}

export interface GrowthPeriodSummaryStats {
  period: "weekly" | "monthly";
  startDateKey: string;
  endDateKey: string;
  totalRecords: number;
  daysWithCheckIns: number;
  moodDaysCount: number;
  mealCount: number;
  triggerLogCount: number;
  releaseCount: number;
  reflectionCount: number;
  milestoneCount: number;
  hasSufficientData: boolean;
  topEmotions: RankedMetric[];
  topTriggers: UrgeTriggerPair[];
  copingExplored: CopingStat[];
  moodDistribution: RankedMetric[];
  recentReflections: Array<{ dateKey: string; text: string }>;
  milestonesInPeriod: MilestoneItem[];
  helpfulFeedbackSummary: { helpful: number; unhelpful: number; notes: string[] };
  dataFingerprint: string;
}

/**
 * Safely resolve a YYYY-MM-DD dateKey from explicit dateKey, timestamp, or "M月D日" label
 * relative to referenceDate (never placing parsed month/day labels into the future).
 */
export function resolveEntryDateKey(
  rawDateKey?: string | null,
  rawLabel?: string | null,
  timestamp?: number | null,
  referenceDate: Date = new Date(),
): string {
  if (rawDateKey && /^\d{4}-\d{2}-\d{2}$/.test(rawDateKey.trim())) {
    return rawDateKey.trim();
  }
  if (typeof timestamp === "number" && Number.isFinite(timestamp) && timestamp > 0) {
    return toDateKey(new Date(timestamp));
  }
  if (rawLabel) {
    const isoMatch = rawLabel.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    if (isoMatch?.[1]) return isoMatch[1];

    const zhMatch = rawLabel.match(/(\d{1,2})月(\d{1,2})日/);
    if (zhMatch?.[1] && zhMatch?.[2]) {
      const month = Number(zhMatch[1]);
      const day = Number(zhMatch[2]);
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        const refMid = new Date(
          referenceDate.getFullYear(),
          referenceDate.getMonth(),
          referenceDate.getDate(),
        );
        let year = referenceDate.getFullYear();
        const candidate = new Date(year, month - 1, day);
        if (candidate.getTime() > refMid.getTime()) {
          year -= 1;
        }
        return toDateKey(new Date(year, month - 1, day));
      }
    }
  }
  return toDateKey(referenceDate);
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const parts = dateKey.split("-").map(Number);
  const y = parts[0] ?? 2026;
  const m = (parts[1] ?? 1) - 1;
  const d = parts[2] ?? 1;
  const date = new Date(y, m, d);
  date.setDate(date.getDate() + deltaDays);
  return toDateKey(date);
}

function dateKeyToNoonMs(dateKey: string): number {
  const parts = dateKey.split("-").map(Number);
  const y = parts[0] ?? 2026;
  const m = (parts[1] ?? 1) - 1;
  const d = parts[2] ?? 1;
  return new Date(y, m, d, 12, 0, 0).getTime();
}

function isWithinDateRange(dateKey: string, startKey: string, endKey: string): boolean {
  return dateKey >= startKey && dateKey <= endKey;
}

function extractMealEmotions(meal: Meal): string[] {
  const result = new Set<string>();
  if (Array.isArray(meal.emotions)) {
    for (const e of meal.emotions) {
      const norm = normalizeEmotionToken(e) ?? e;
      if (norm) result.add(norm);
    }
  }
  const fromFeeling = normalizeEmotionToken(meal.feeling);
  if (fromFeeling) result.add(fromFeeling);
  return Array.from(result);
}

function extractJourneyEmotions(entry: JourneyEntry): string[] {
  const result = new Set<string>();
  if (Array.isArray(entry.emotions)) {
    for (const e of entry.emotions) {
      const norm = normalizeEmotionToken(e) ?? e;
      if (norm) result.add(norm);
    }
  }
  const fromLabel = normalizeEmotionToken(entry.moodLabel);
  if (fromLabel) result.add(fromLabel);
  return Array.from(result);
}

export function buildUnifiedTimeline(
  snapshot: UnifiedDataSnapshot,
  referenceDate: Date = new Date(),
): UnifiedTimelineItem[] {
  const items: UnifiedTimelineItem[] = [];

  for (const meal of snapshot.meals) {
    const datePart = meal.time.split(" · ")[0] ?? meal.time;
    const dateKey = resolveEntryDateKey(meal.dateKey, datePart, meal.updatedAt, referenceDate);
    const emotions = extractMealEmotions(meal);
    const experience =
      meal.eatingExperience ??
      inferExperienceFromHungerAndNote(meal.hunger, meal.feeling, meal.note);
    const timeOfDay = meal.timeOfDay ?? inferTimeOfDayFromClock(meal.clock, meal.updatedAt);

    items.push({
      uid: `meal:${meal.id}`,
      sourceStore: "meal",
      sourceId: meal.id,
      dateKey,
      displayDate: meal.time,
      timestamp: meal.updatedAt ?? dateKeyToNoonMs(dateKey),
      title: meal.name,
      subtitle: `${meal.hunger}${meal.feeling ? ` · ${meal.feeling}` : ""}`,
      ...(meal.note ? { note: meal.note } : {}),
      emotions,
      eatingExperience: experience,
      situations: meal.situations ?? [],
      timeOfDay,
      copingMethods: meal.copingMethods ?? [],
      ...(meal.copingHelpful !== undefined ? { copingHelpful: meal.copingHelpful } : {}),
      editable: true,
      deletable: true,
      rawMeal: meal,
    });
  }

  for (const log of snapshot.triggerLogs) {
    const dateKey = resolveEntryDateKey(log.dateKey, log.date, log.timestamp, referenceDate);
    items.push({
      uid: `trigger:${log.id}`,
      sourceStore: "trigger",
      sourceId: log.id,
      dateKey,
      displayDate: log.date || dateKey,
      timestamp: log.updatedAt ?? log.timestamp ?? dateKeyToNoonMs(dateKey),
      title: log.note ? log.note.slice(0, 48) : log.eatingExperience,
      ...(log.note ? { note: log.note } : {}),
      emotions: log.emotions,
      eatingExperience: log.eatingExperience,
      situations: log.situations,
      timeOfDay: log.timeOfDay,
      copingMethods: log.copingMethods,
      copingHelpful: log.copingHelpful,
      editable: true,
      deletable: true,
      rawTrigger: log,
    });
  }

  for (const entry of snapshot.journeyEntries) {
    const dateKey = resolveEntryDateKey(entry.dateKey, entry.date, entry.timestamp, referenceDate);
    const emotions = extractJourneyEmotions(entry);
    const copingMethods = entry.copingMethods ?? [];
    const hadUrge =
      entry.hadEatingUrge === "yes" || entry.hadEatingUrge === "a_little"
        ? "emotional_urge"
        : undefined;

    items.push({
      uid: `journey:${entry.id}`,
      sourceStore: "journey",
      sourceId: entry.id,
      dateKey,
      displayDate: entry.date,
      timestamp: entry.updatedAt ?? entry.timestamp ?? dateKeyToNoonMs(dateKey),
      title: `${entry.moodLabel} · ${entry.type}`,
      note: entry.text,
      emotions,
      ...(hadUrge ? { eatingExperience: hadUrge } : {}),
      situations: [],
      timeOfDay: inferTimeOfDayFromClock(undefined, entry.timestamp),
      copingMethods,
      ...(entry.copingHelpful !== undefined ? { copingHelpful: entry.copingHelpful } : {}),
      editable: true,
      deletable: true,
      rawJourney: entry,
    });
  }

  for (const [k, sessions] of Object.entries(snapshot.releaseSessions)) {
    const dateKey = resolveEntryDateKey(k, null, null, referenceDate);
    for (const session of sessions) {
      const emotion = normalizeEmotionToken(session.feelingName);
      items.push({
        uid: `release:${session.id}`,
        sourceStore: "release",
        sourceId: session.id,
        dateKey,
        displayDate: dateKey,
        timestamp: session.timestamp,
        title: session.feelingName || "Release practice",
        ...(session.bodyLocation ? { subtitle: session.bodyLocation } : {}),
        ...(session.careChoice ? { note: session.careChoice } : {}),
        emotions: emotion ? [emotion] : [],
        situations: [],
        timeOfDay: inferTimeOfDayFromClock(undefined, session.timestamp),
        copingMethods: ["breathing"],
        copingHelpful:
          session.startIntensity !== null && session.currentIntensity !== null
            ? session.currentIntensity <= session.startIntensity
            : null,
        editable: false,
        deletable: false,
      });
    }
  }

  for (const milestone of snapshot.milestones) {
    const dateKey = resolveEntryDateKey(
      milestone.dateKey,
      milestone.date,
      milestone.timestamp,
      referenceDate,
    );
    items.push({
      uid: `milestone:${milestone.id}`,
      sourceStore: "milestone",
      sourceId: milestone.id,
      dateKey,
      displayDate: milestone.date || dateKey,
      timestamp: milestone.timestamp,
      title: milestone.title,
      ...(milestone.note ? { note: milestone.note } : {}),
      emotions: [],
      situations: [],
      timeOfDay: inferTimeOfDayFromClock(undefined, milestone.timestamp),
      copingMethods: milestone.category === "coping" ? ["gentle_kindness"] : [],
      editable: false,
      deletable: true,
      rawMilestone: milestone,
    });
  }

  return items.sort((a, b) => b.timestamp - a.timestamp);
}

function rankCounts(map: Map<string, number>): RankedMetric[] {
  const total = Array.from(map.values()).reduce((sum, n) => sum + n, 0);
  if (total === 0) return [];
  return Array.from(map.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => ({
      id,
      count,
      share: Math.round((count / total) * 100),
    }));
}

export function analyzeEmotionalEatingMap(
  snapshot: UnifiedDataSnapshot,
  options: {
    rangeDays?: 7 | 30 | "custom";
    startDate?: string;
    endDate?: string;
    referenceDate?: Date;
  } = {},
): EmotionalEatingMapStats {
  const referenceDate = options.referenceDate ?? new Date();
  const todayKey = toDateKey(referenceDate);

  let endDateKey = todayKey;
  let startDateKey = shiftDateKey(todayKey, -29);
  if (options.rangeDays === 7) {
    startDateKey = shiftDateKey(todayKey, -6);
  } else if (options.rangeDays === "custom" && options.startDate && options.endDate) {
    startDateKey = options.startDate <= options.endDate ? options.startDate : options.endDate;
    endDateKey = options.startDate <= options.endDate ? options.endDate : options.startDate;
  }

  const timeline = buildUnifiedTimeline(snapshot, referenceDate);

  // Include daily moods in emotion tallies only for days that do not already have a meal/trigger/release log with that same mood
  const windowItems = timeline.filter((item) =>
    isWithinDateRange(item.dateKey, startDateKey, endDateKey),
  );
  const mapItems = windowItems.filter(
    (item) =>
      item.sourceStore === "meal" ||
      item.sourceStore === "trigger" ||
      item.sourceStore === "release" ||
      (item.sourceStore === "journey" &&
        (item.emotions.length > 0 ||
          Boolean(item.eatingExperience) ||
          item.copingMethods.length > 0)),
  );

  const emotionCounts = new Map<string, number>();
  const situationCounts = new Map<string, number>();
  const triggerPairCounts = new Map<string, number>();
  const timeBuckets: Record<TimeOfDayType, { total: number; urge: number }> = {
    morning: { total: 0, urge: 0 },
    afternoon: { total: 0, urge: 0 },
    evening: { total: 0, urge: 0 },
    nighttime: { total: 0, urge: 0 },
  };
  const copingAccumulator = new Map<
    string,
    { count: number; helpfulCount: number; unhelpfulCount: number; unratedCount: number }
  >();
  const experienceCounts: Record<EatingExperienceType, number> = {
    physical_hunger: 0,
    emotional_urge: 0,
    overeating: 0,
    mindful_meal: 0,
  };
  const activeDays = new Set<string>();

  let mealCount = 0;
  let triggerLogCount = 0;
  let releaseCount = 0;
  let reflectionCount = 0;

  for (const item of mapItems) {
    activeDays.add(item.dateKey);
    if (item.sourceStore === "meal") mealCount++;
    else if (item.sourceStore === "trigger") triggerLogCount++;
    else if (item.sourceStore === "release") releaseCount++;
    else if (item.sourceStore === "journey") reflectionCount++;

    const isUrgeOrOvereating =
      item.eatingExperience === "emotional_urge" || item.eatingExperience === "overeating";

    if (item.eatingExperience && item.eatingExperience !== "none") {
      experienceCounts[item.eatingExperience] += 1;
    }

    timeBuckets[item.timeOfDay].total += 1;
    if (isUrgeOrOvereating) {
      timeBuckets[item.timeOfDay].urge += 1;
    }

    for (const emotion of item.emotions) {
      emotionCounts.set(emotion, (emotionCounts.get(emotion) ?? 0) + 1);
    }

    for (const situation of item.situations) {
      situationCounts.set(situation, (situationCounts.get(situation) ?? 0) + 1);
    }

    if (isUrgeOrOvereating) {
      const emList = item.emotions.length > 0 ? item.emotions : ["unspecified"];
      const sitList = item.situations.length > 0 ? item.situations : ["unspecified"];
      for (const em of emList) {
        for (const sit of sitList) {
          if (em === "unspecified" && sit === "unspecified") continue;
          const pairKey = `${em}__${sit}`;
          triggerPairCounts.set(pairKey, (triggerPairCounts.get(pairKey) ?? 0) + 1);
        }
      }
    }

    for (const coping of item.copingMethods) {
      const prev = copingAccumulator.get(coping) ?? {
        count: 0,
        helpfulCount: 0,
        unhelpfulCount: 0,
        unratedCount: 0,
      };
      prev.count += 1;
      if (item.copingHelpful === true) prev.helpfulCount += 1;
      else if (item.copingHelpful === false) prev.unhelpfulCount += 1;
      else prev.unratedCount += 1;
      copingAccumulator.set(coping, prev);
    }
  }

  // Also include standalone daily moods in the window if that day wasn't already represented with that emotion
  for (const [dateKey, rec] of Object.entries(snapshot.dailyMoods)) {
    if (!isWithinDateRange(dateKey, startDateKey, endDateKey)) continue;
    const norm = normalizeEmotionToken(rec.mood);
    if (!norm) continue;
    activeDays.add(dateKey);
    const alreadyCountedForDay = mapItems.some(
      (i) => i.dateKey === dateKey && i.emotions.includes(norm),
    );
    if (!alreadyCountedForDay) {
      emotionCounts.set(norm, (emotionCounts.get(norm) ?? 0) + 1);
    }
  }

  const urgeTriggers: UrgeTriggerPair[] = Array.from(triggerPairCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([pairKey, count]) => {
      const [emotion = "unspecified", situation = "unspecified"] = pairKey.split("__");
      return { emotion, situation, count };
    });

  const copingStats: CopingStat[] = Array.from(copingAccumulator.entries())
    .map(([id, stat]) => {
      const rated = stat.helpfulCount + stat.unhelpfulCount;
      return {
        id,
        count: stat.count,
        helpfulCount: stat.helpfulCount,
        unhelpfulCount: stat.unhelpfulCount,
        unratedCount: stat.unratedCount,
        helpfulRate: rated > 0 ? Math.round((stat.helpfulCount / rated) * 100) : null,
      };
    })
    .sort((a, b) => b.helpfulCount - a.helpfulCount || b.count - a.count);

  const timeOfDayPatterns: TimeOfDayStat[] = (
    ["morning", "afternoon", "evening", "nighttime"] as TimeOfDayType[]
  ).map((t) => ({
    timeOfDay: t,
    totalCount: timeBuckets[t].total,
    urgeCount: timeBuckets[t].urge,
  }));

  const totalMapRecords = mapItems.length;
  const hasSufficientData = totalMapRecords >= 3;

  const matchingEntries = mapItems.filter(
    (item) =>
      item.sourceStore === "meal" ||
      item.sourceStore === "trigger" ||
      item.sourceStore === "journey",
  );

  const dataFingerprint = [
    startDateKey,
    endDateKey,
    totalMapRecords,
    mealCount,
    triggerLogCount,
    releaseCount,
    mapItems.map((i) => `${i.uid}:${i.timestamp}`).join("|"),
  ].join("#");

  return {
    startDateKey,
    endDateKey,
    totalMapRecords,
    mealCount,
    triggerLogCount,
    releaseCount,
    reflectionCount,
    daysWithRecords: activeDays.size,
    hasSufficientData,
    topEmotions: rankCounts(emotionCounts).slice(0, 6),
    urgeTriggers,
    frequentSituations: rankCounts(situationCounts).slice(0, 6),
    timeOfDayPatterns,
    copingStats,
    experienceCounts,
    matchingEntries,
    dataFingerprint,
  };
}

export function compareSevenVsThirtyDays(
  snapshot: UnifiedDataSnapshot,
  referenceDate: Date = new Date(),
): SevenVsThirtyComparison {
  const stats7 = analyzeEmotionalEatingMap(snapshot, { rangeDays: 7, referenceDate });
  const stats30 = analyzeEmotionalEatingMap(snapshot, { rangeDays: 30, referenceDate });

  const todayKey = toDateKey(referenceDate);
  const priorStart = shiftDateKey(todayKey, -29);
  const priorEnd = shiftDateKey(todayKey, -7);
  const priorStats = analyzeEmotionalEatingMap(snapshot, {
    rangeDays: "custom",
    startDate: priorStart,
    endDate: priorEnd,
    referenceDate,
  });

  const priorEmotionSet = new Set(priorStats.topEmotions.map((e) => e.id));
  const sevenEmotionSet = new Set(stats7.topEmotions.map((e) => e.id));

  const newlyObservedEmotions = stats7.topEmotions
    .map((e) => e.id)
    .filter((id) => !priorEmotionSet.has(id));

  const softenedEmotions = priorStats.topEmotions
    .map((e) => e.id)
    .filter((id) => !sevenEmotionSet.has(id));

  const priorTriggerKeys = new Set(
    priorStats.urgeTriggers.map((t) => `${t.emotion}__${t.situation}`),
  );
  const newlyObservedTriggers = stats7.urgeTriggers.filter(
    (t) => !priorTriggerKeys.has(`${t.emotion}__${t.situation}`),
  );

  const helpfulCopingStrategies = stats30.copingStats.filter((c) => c.helpfulCount > 0);

  const sevenStart = shiftDateKey(todayKey, -6);
  const milestones7d = snapshot.milestones.filter((m) =>
    isWithinDateRange(
      resolveEntryDateKey(m.dateKey, m.date, m.timestamp, referenceDate),
      sevenStart,
      todayKey,
    ),
  ).length;
  const milestones30d = snapshot.milestones.filter((m) =>
    isWithinDateRange(
      resolveEntryDateKey(m.dateKey, m.date, m.timestamp, referenceDate),
      priorStart,
      todayKey,
    ),
  ).length;

  const selfAwarenessMoments7d =
    stats7.releaseCount + stats7.experienceCounts.mindful_meal + milestones7d;
  const selfAwarenessMoments30d =
    stats30.releaseCount + stats30.experienceCounts.mindful_meal + milestones30d;

  return {
    hasEnoughForComparison: stats30.totalMapRecords >= 3 && stats7.totalMapRecords >= 1,
    sevenDayCount: stats7.totalMapRecords,
    thirtyDayCount: stats30.totalMapRecords,
    priorWindowCount: priorStats.totalMapRecords,
    newlyObservedEmotions,
    softenedEmotions,
    newlyObservedTriggers,
    helpfulCopingStrategies,
    selfAwarenessMoments7d,
    selfAwarenessMoments30d,
  };
}

export function analyzeGrowthPeriod(
  snapshot: UnifiedDataSnapshot,
  period: "weekly" | "monthly",
  referenceDate: Date = new Date(),
): GrowthPeriodSummaryStats {
  const days = period === "weekly" ? 7 : 30;
  const todayKey = toDateKey(referenceDate);
  const startDateKey = shiftDateKey(todayKey, -(days - 1));
  const endDateKey = todayKey;

  const mapStats = analyzeEmotionalEatingMap(snapshot, {
    rangeDays: period === "weekly" ? 7 : 30,
    referenceDate,
  });

  const moodCounts = new Map<string, number>();
  let moodDaysCount = 0;
  const checkInDays = new Set<string>();

  for (const [dateKey, rec] of Object.entries(snapshot.dailyMoods)) {
    if (!isWithinDateRange(dateKey, startDateKey, endDateKey)) continue;
    moodDaysCount += 1;
    checkInDays.add(dateKey);
    moodCounts.set(rec.mood, (moodCounts.get(rec.mood) ?? 0) + 1);
  }

  const timeline = buildUnifiedTimeline(snapshot, referenceDate).filter((item) =>
    isWithinDateRange(item.dateKey, startDateKey, endDateKey),
  );

  const recentReflections: Array<{ dateKey: string; text: string }> = [];
  let reflectionCount = 0;
  for (const item of timeline) {
    checkInDays.add(item.dateKey);
    if (item.sourceStore === "journey") {
      reflectionCount += 1;
      if (item.note && recentReflections.length < 5) {
        recentReflections.push({ dateKey: item.dateKey, text: item.note.slice(0, 180) });
      }
    }
  }

  const milestonesInPeriod = snapshot.milestones.filter((m) =>
    isWithinDateRange(
      resolveEntryDateKey(m.dateKey, m.date, m.timestamp, referenceDate),
      startDateKey,
      endDateKey,
    ),
  );

  const relevantFeedback = snapshot.feedbacks.filter(
    (f) => f.scope === period || f.scope === "map",
  );
  const helpfulFeedbackSummary = {
    helpful: relevantFeedback.filter((f) => f.helpful).length,
    unhelpful: relevantFeedback.filter((f) => !f.helpful).length,
    notes: relevantFeedback
      .map((f) => f.note?.trim() ?? "")
      .filter(Boolean)
      .slice(-4),
  };

  const totalRecords =
    moodDaysCount +
    mapStats.mealCount +
    mapStats.triggerLogCount +
    mapStats.releaseCount +
    reflectionCount +
    milestonesInPeriod.length;

  const dataFingerprint = [
    period,
    startDateKey,
    endDateKey,
    totalRecords,
    mapStats.dataFingerprint,
    milestonesInPeriod.map((m) => m.id).join(","),
    relevantFeedback.map((f) => `${f.id}:${f.helpful}`).join(","),
  ].join("#");

  return {
    period,
    startDateKey,
    endDateKey,
    totalRecords,
    daysWithCheckIns: checkInDays.size,
    moodDaysCount,
    mealCount: mapStats.mealCount,
    triggerLogCount: mapStats.triggerLogCount,
    releaseCount: mapStats.releaseCount,
    reflectionCount,
    milestoneCount: milestonesInPeriod.length,
    hasSufficientData: totalRecords >= 2,
    topEmotions: mapStats.topEmotions,
    topTriggers: mapStats.urgeTriggers,
    copingExplored: mapStats.copingStats,
    moodDistribution: rankCounts(moodCounts),
    recentReflections,
    milestonesInPeriod,
    helpfulFeedbackSummary,
    dataFingerprint,
  };
}
