import type { AppLanguage } from "@/lib/language";

export interface TaxonomyOption {
  id: string;
  zh: string;
  en: string;
}

export const EMOTION_OPTIONS: TaxonomyOption[] = [
  { id: "stress", zh: "压力", en: "Stress" },
  { id: "anxiety", zh: "焦虑", en: "Anxiety" },
  { id: "loneliness", zh: "孤独", en: "Loneliness" },
  { id: "boredom", zh: "无聊", en: "Boredom" },
  { id: "sadness", zh: "低落 / 难过", en: "Sadness / Low" },
  { id: "tiredness", zh: "疲惫", en: "Tiredness" },
  { id: "overwhelm", zh: "紧绷 / 烦躁", en: "Overwhelmed / Restless" },
  { id: "calm", zh: "平静 / 安定", en: "Calm / Grounded" },
  { id: "content", zh: "轻松 / 满足", en: "Light / Content" },
];

export type EatingExperienceType =
  "physical_hunger" | "emotional_urge" | "overeating" | "mindful_meal";

export const EATING_EXPERIENCE_OPTIONS: Array<TaxonomyOption & { id: EatingExperienceType }> = [
  { id: "physical_hunger", zh: "身体真的饿了", en: "Physical hunger" },
  { id: "emotional_urge", zh: "情绪性进食冲动", en: "Emotional eating urge" },
  { id: "overeating", zh: "吃得比预期多 / 撑了", en: "Overeating experience" },
  { id: "mindful_meal", zh: "平静地吃完一餐", en: "Mindful / steady meal" },
];

export const SITUATION_OPTIONS: TaxonomyOption[] = [
  { id: "studying", zh: "学习 / 备考时", en: "Studying" },
  { id: "working", zh: "工作 / 加班时", en: "Working" },
  { id: "alone", zh: "独自一人", en: "Being alone" },
  { id: "social", zh: "社交 / 聚会场景", en: "Social situations" },
  { id: "at_home", zh: "在家休息 / 刷手机", en: "At home / scrolling" },
  { id: "after_stress", zh: "忙碌或受委屈后", en: "After tension or hurt" },
  { id: "late_evening", zh: "夜深安静下来时", en: "Late quiet evening" },
];

export type TimeOfDayType = "morning" | "afternoon" | "evening" | "nighttime";

export const TIME_OF_DAY_OPTIONS: Array<TaxonomyOption & { id: TimeOfDayType }> = [
  { id: "morning", zh: "早晨 (05:00–11:59)", en: "Morning" },
  { id: "afternoon", zh: "午后 (12:00–16:59)", en: "Afternoon" },
  { id: "evening", zh: "傍晚 (17:00–20:59)", en: "Evening" },
  { id: "nighttime", zh: "夜晚 / 深夜 (21:00–04:59)", en: "Nighttime" },
];

export const COPING_OPTIONS: TaxonomyOption[] = [
  { id: "breathing", zh: "深呼吸 / 停一下", en: "Breathing pause" },
  { id: "walking", zh: "散步 / 换个环境", en: "Short walk" },
  { id: "journaling", zh: "写日记梳理感受", en: "Journaling" },
  { id: "resting", zh: "闭眼休息 / 早点睡", en: "Resting" },
  { id: "talking", zh: "和信任的人或 Mellow 聊聊", en: "Talking with someone" },
  { id: "warm_drink", zh: "喝一杯温水或热茶", en: "Warm drink" },
  { id: "gentle_kindness", zh: "没有自责地接纳自己", en: "Self-kindness" },
];

export const MILESTONE_PRESETS: Array<{
  id: string;
  category: "awareness" | "self_kindness" | "coping";
  zh: string;
  en: string;
}> = [
  {
    id: "recognized_stress",
    category: "awareness",
    zh: "我觉察到自己其实是在承受压力，而不是身体真的饿了",
    en: "I recognized that I was stressed rather than physically hungry",
  },
  {
    id: "treated_with_kindness",
    category: "self_kindness",
    zh: "吃多之后，我试着用温柔而不是自责对待自己",
    en: "I treated myself with kindness after overeating",
  },
  {
    id: "found_coping_strategy",
    category: "coping",
    zh: "我找到了一种真正让我感到舒缓的应对方式",
    en: "I found a coping strategy that worked for me",
  },
];

export function getOptionLabel(
  options: ReadonlyArray<TaxonomyOption>,
  id: string,
  language: AppLanguage,
): string {
  const found = options.find((item) => item.id === id);
  if (!found) return id;
  return language === "en" ? found.en : found.zh;
}

const EMOTION_SYNONYMS: Record<string, string> = {
  stress: "stress",
  stressed: "stress",
  压力: "stress",
  压力大: "stress",
  匆忙: "stress",
  rushed: "stress",
  anxiety: "anxiety",
  anxious: "anxiety",
  焦虑: "anxiety",
  紧张: "anxiety",
  loneliness: "loneliness",
  lonely: "loneliness",
  alone: "loneliness",
  孤独: "loneliness",
  孤单: "loneliness",
  boredom: "boredom",
  bored: "boredom",
  无聊: "boredom",
  空虚: "boredom",
  sadness: "sadness",
  sad: "sadness",
  low: "sadness",
  低落: "sadness",
  难过: "sadness",
  委屈: "sadness",
  tiredness: "tiredness",
  tired: "tiredness",
  exhausted: "tiredness",
  疲惫: "tiredness",
  累: "tiredness",
  overwhelm: "overwhelm",
  overwhelmed: "overwhelm",
  restless: "overwhelm",
  焦躁: "overwhelm",
  烦躁: "overwhelm",
  calm: "calm",
  grounded: "calm",
  平静: "calm",
  安定: "calm",
  content: "content",
  light: "content",
  pleasant: "content",
  satisfied: "content",
  轻松: "content",
  愉悦: "content",
  满足: "content",
};

export function normalizeEmotionToken(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  if (EMOTION_SYNONYMS[trimmed]) return EMOTION_SYNONYMS[trimmed]!;
  for (const [key, canonical] of Object.entries(EMOTION_SYNONYMS)) {
    if (trimmed.includes(key)) return canonical;
  }
  return null;
}

export function inferTimeOfDayFromClock(
  clock?: string | null,
  timestamp?: number | null,
): TimeOfDayType {
  let hour: number | null = null;
  if (clock && /^\d{1,2}:\d{2}/.test(clock.trim())) {
    const h = Number(clock.trim().split(":")[0]);
    if (Number.isFinite(h) && h >= 0 && h <= 23) {
      hour = h;
    }
  }
  if (hour === null && typeof timestamp === "number" && Number.isFinite(timestamp)) {
    hour = new Date(timestamp).getHours();
  }
  if (hour === null) return "afternoon";
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 21) return "evening";
  return "nighttime";
}

export function inferExperienceFromHungerAndNote(
  hunger?: string,
  feeling?: string,
  note?: string,
): EatingExperienceType {
  const combined = `${hunger ?? ""} ${feeling ?? ""} ${note ?? ""}`.toLowerCase();
  if (
    combined.includes("吃撑") ||
    combined.includes("过量") ||
    combined.includes("吃多了") ||
    combined.includes("overeating") ||
    combined.includes("too much")
  ) {
    return "overeating";
  }
  if (
    combined.includes("不太饿") ||
    combined.includes("not hungry") ||
    combined.includes("冲动") ||
    combined.includes("urge") ||
    combined.includes("安慰") ||
    combined.includes("焦虑") ||
    combined.includes("anxious")
  ) {
    return "emotional_urge";
  }
  if (combined.includes("很饿") || combined.includes("有点饿") || combined.includes("hungry")) {
    return "physical_hunger";
  }
  return "mindful_meal";
}
