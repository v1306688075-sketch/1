import type { AppLanguage } from "@/lib/language";
import type { DailySummaryResponse, MoodNoteResponse, RootInsightResponse } from "./response-types";

export interface RecentMoodItem {
  daysAgo: number;
  mood: string | null;
}

export interface DailySummaryInput {
  moodName?: string | null;
  mealsCount?: number;
  mealFeelings?: string[];
  releaseCount?: number;
  intensityChange?: string | null;
  chatCount?: number;
  chatThemes?: string[];
  language?: AppLanguage | string;
}

export const STAGE_FALLBACK_TEXT_BY_LANG: Record<AppLanguage, Record<number, string>> = {
  "zh-CN": {
    1: "好，我们一起来。先吸一口气，停一下，再慢慢呼出来，重复三次。",
    2: "谢谢你陪我做完。如果给现在这股感觉打个分，0 是几乎没有，10 是最强，它大概在几？",
    3: "你能感觉到它在身体的哪个位置吗？比如胸口、喉咙、胃。",
    4: "我们不赶它走，只是让它在那儿待一会儿。能不能允许它在这里？",
    5: "如果可以的话，愿不愿意把对抗它的力气放下一点点？一点点就够了。",
    6: "我们再来看一次，现在它大概在几？",
    7: "我们先回到这个房间里。你看到的东西里，能说出三样给我听吗？",
    9: "你刚刚陪了自己好几分钟，这本身就很温柔。接下来你想做点什么？",
  },
  en: {
    1: "Let's take this slowly together. Breathe in gently, pause for a moment, and breathe out slowly three times.",
    2: "Thank you for taking those breaths with me. On a scale from 0 to 10, how strong does this feeling feel right now?",
    3: "Can you notice where it sits in your body—maybe your chest, throat, stomach, or somewhere else?",
    4: "We don't have to push it away. Just for a moment, could you let this feeling simply be here?",
    5: "If it feels okay, would you be willing to soften your grip against it just a tiny bit?",
    6: "Let's check in again gently. Where does the intensity feel like it is now, from 0 to 10?",
    7: "Let's come back to the room around you. What are three things you can see right where you are?",
    9: "You spent a few quiet minutes caring for yourself just now, and that matters. What small gentle thing feels good next?",
  },
};

export function getReleaseStageFallbackText(stage: number, language: AppLanguage): string {
  const stageFallbacks = STAGE_FALLBACK_TEXT_BY_LANG[language];
  const defaultFallback =
    language === "en"
      ? "Let's take this slowly. Allow the feeling to be here for now, at your own pace."
      : "好，我们慢慢来。允许当下的感觉在这里，跟随你的节奏就好。";
  return stageFallbacks[stage] ?? defaultFallback;
}

const KNOWN_MOOD_FALLBACK_LIST = [
  // en
  "Things have felt heavy lately. If this stays with you, talking to someone you trust or a professional is a kind way to care for yourself.",
  "You've felt tired for a few days—maybe give yourself permission to turn in a little earlier tonight.",
  "Things have felt tight inside lately—would you like to leave ten quiet minutes just to breathe tonight?",
  "These past few days have carried a steady ease—it's lovely to simply notice and savor that rhythm.",
  "Today feels a little lighter than the last couple of days—thank you for taking gentle care of yourself.",
  "Today feels a bit different from the past few days, and that's completely okay—I'm right here.",
  "However today feels, pausing just to check in with yourself is already a gentle thing to do.",
  // zh-CN
  "最近好像有些沉重。如果这种感觉持续很久，和身边信任的人或专业的人聊聊，也是照顾自己的一种方式。",
  "这几天你有点疲惫，今晚要不要早一点休息？",
  "这几天心里一直有点紧，今晚给自己留十分钟慢慢呼吸，好吗？",
  "这几天你都过得挺安稳，这份节奏值得好好记住。",
  "比前几天轻松了一些，谢谢你一直照顾着自己。",
  "今天和前几天不太一样，没关系，我在这儿。",
  "不管今天怎样，你能停下来看看自己，就已经很温柔了。",
] as const;

const KNOWN_MOOD_FALLBACKS = new Set<string>(KNOWN_MOOD_FALLBACK_LIST);

export function isKnownMoodFallbackText(text: string | null | undefined): boolean {
  if (!text) return false;
  return KNOWN_MOOD_FALLBACKS.has(text.trim());
}

export function computeRuleFallback(
  today: string,
  recent: RecentMoodItem[] = [],
  language: AppLanguage = "zh-CN",
): string {
  const yesterdayMood = recent.find((r) => r.daysAgo === 1)?.mood;
  const day2Mood = recent.find((r) => r.daysAgo === 2)?.mood;

  const heavyMoods = ["疲惫", "低落", "焦躁"];
  const lightMoods = ["轻松", "平静"];

  if (language === "en") {
    if (today === "低落" && yesterdayMood === "低落" && day2Mood === "低落") {
      return "Things have felt heavy lately. If this stays with you, talking to someone you trust or a professional is a kind way to care for yourself.";
    }
    if (today === "疲惫" && (yesterdayMood === "疲惫" || day2Mood === "疲惫")) {
      return "You've felt tired for a few days—maybe give yourself permission to turn in a little earlier tonight.";
    }
    if (today === "焦躁" && (yesterdayMood === "焦躁" || day2Mood === "焦躁")) {
      return "Things have felt tight inside lately—would you like to leave ten quiet minutes just to breathe tonight?";
    }
    if ((today === "轻松" || today === "平静") && (yesterdayMood === today || day2Mood === today)) {
      return "These past few days have carried a steady ease—it's lovely to simply notice and savor that rhythm.";
    }
    if (
      lightMoods.includes(today) &&
      (heavyMoods.includes(yesterdayMood ?? "") || heavyMoods.includes(day2Mood ?? ""))
    ) {
      return "Today feels a little lighter than the last couple of days—thank you for taking gentle care of yourself.";
    }
    if (
      heavyMoods.includes(today) &&
      (lightMoods.includes(yesterdayMood ?? "") || lightMoods.includes(day2Mood ?? ""))
    ) {
      return "Today feels a bit different from the past few days, and that's completely okay—I'm right here.";
    }
    return "However today feels, pausing just to check in with yourself is already a gentle thing to do.";
  }

  if (today === "低落" && yesterdayMood === "低落" && day2Mood === "低落") {
    return "最近好像有些沉重。如果这种感觉持续很久，和身边信任的人或专业的人聊聊，也是照顾自己的一种方式。";
  }

  if (today === "疲惫" && (yesterdayMood === "疲惫" || day2Mood === "疲惫")) {
    return "这几天你有点疲惫，今晚要不要早一点休息？";
  }

  if (today === "焦躁" && (yesterdayMood === "焦躁" || day2Mood === "焦躁")) {
    return "这几天心里一直有点紧，今晚给自己留十分钟慢慢呼吸，好吗？";
  }

  if ((today === "轻松" || today === "平静") && (yesterdayMood === today || day2Mood === today)) {
    return "这几天你都过得挺安稳，这份节奏值得好好记住。";
  }

  if (
    lightMoods.includes(today) &&
    (heavyMoods.includes(yesterdayMood ?? "") || heavyMoods.includes(day2Mood ?? ""))
  ) {
    return "比前几天轻松了一些，谢谢你一直照顾着自己。";
  }

  if (
    heavyMoods.includes(today) &&
    (lightMoods.includes(yesterdayMood ?? "") || lightMoods.includes(day2Mood ?? ""))
  ) {
    return "今天和前几天不太一样，没关系，我在这儿。";
  }

  return "不管今天怎样，你能停下来看看自己，就已经很温柔了。";
}

const KNOWN_SUMMARY_FALLBACK_LIST = [
  // en
  "Taking a moment today to pause and check in with yourself carries quiet strength.",
  "Thank you for gently noticing your meals and how you felt today.",
  "Nothing logged for today yet, and that's completely okay—we're here whenever you'd like.",
  // zh-CN
  "今天你愿意停下来看看自己，这份温柔很有力量。",
  "谢谢你今天认真看着自己的每一餐。",
  "今天还没有记录，没关系，我们随时欢迎你回来。",
] as const;

const KNOWN_SUMMARY_FALLBACKS = new Set<string>(KNOWN_SUMMARY_FALLBACK_LIST);

export function isKnownSummaryFallbackText(text: string | null | undefined): boolean {
  if (!text) return false;
  return KNOWN_SUMMARY_FALLBACKS.has(text.trim());
}

export function computeSummaryFallback(
  b: DailySummaryInput,
  language: AppLanguage = "zh-CN",
): string {
  const hasRelease = (b.releaseCount ?? 0) > 0;
  const hasChat = (b.chatCount ?? 0) > 0;
  const hasMood = Boolean(b.moodName);
  const hasMeals = (b.mealsCount ?? 0) > 0;

  if (language === "en") {
    if (hasRelease || hasChat || hasMood) {
      return "Taking a moment today to pause and check in with yourself carries quiet strength.";
    }
    if (hasMeals) {
      return "Thank you for gently noticing your meals and how you felt today.";
    }
    return "Nothing logged for today yet, and that's completely okay—we're here whenever you'd like.";
  }

  if (hasRelease || hasChat || hasMood) {
    return "今天你愿意停下来看看自己，这份温柔很有力量。";
  }
  if (hasMeals) {
    return "谢谢你今天认真看着自己的每一餐。";
  }
  return "今天还没有记录，没关系，我们随时欢迎你回来。";
}

export function computeInsightFallback(
  selectedTags: string[] = [],
  language: AppLanguage = "zh-CN",
): RootInsightResponse {
  const tagsStr = selectedTags.join(" ").toLowerCase();

  if (language === "en") {
    if (tagsStr.includes("孤独") || tagsStr.includes("lonely") || tagsStr.includes("alone")) {
      return {
        heard:
          "In moments when you feel alone or carry things by yourself, food can easily become the closest comfort within reach. A part of you is simply longing for real warmth and connection.",
        maybe:
          "Perhaps in those moments your body isn't asking for food alone, but your heart is hoping to feel seen and kept company.",
        exits: [
          {
            title: "Talk with Mellow about feeling alone",
            text: "Put words to that quiet emptiness so you don't have to hold it all by yourself.",
            target: "companion:I've been feeling a bit lonely lately and wanted to talk...",
          },
          {
            title: "Write a gentle line to yourself",
            text: "Jot down how things actually feel right now in your journal without editing.",
            target: "future-letter",
          },
          {
            title: "A warm touch (2-minute small act)",
            text: "Hold a warm mug of water with both hands and take two slow sips, noticing the warmth.",
            target: "small-act",
          },
        ],
        closing:
          "Allowing yourself to feel vulnerable is already a brave and kind step toward understanding yourself.",
      };
    }

    if (
      tagsStr.includes("焦虑") ||
      tagsStr.includes("压力") ||
      tagsStr.includes("anx") ||
      tagsStr.includes("stress")
    ) {
      return {
        heard:
          "When stress builds up like a wave and things feel tight inside, eating can start carrying the weight for you. It makes sense that you'd reach for something steady.",
        maybe:
          "Perhaps food in those moments offered a quick pocket of breathing room and predictability when everything else felt overwhelming.",
        exits: [
          {
            title: "Try a 2-minute release practice",
            text: "Give that tightness a gentle pause and soften the effort of fighting it.",
            target: "release",
          },
          {
            title: "Come back to the room (2-minute act)",
            text: "Stand up, roll your shoulders gently, and feel your feet resting firmly on the floor.",
            target: "small-act",
          },
          {
            title: "Set your thoughts down in your journal",
            text: "Write out one or two things weighing on your mind so you don't have to carry them alone.",
            target: "future-letter",
          },
        ],
        closing:
          "You don't need to fix everything at once; letting yourself pause safely right now is enough.",
      };
    }

    if (
      tagsStr.includes("疲惫") ||
      tagsStr.includes("深夜") ||
      tagsStr.includes("tired") ||
      tagsStr.includes("late")
    ) {
      return {
        heard:
          "After a long, draining day, eating can feel like the one quiet corner that finally belongs only to you. Your exhaustion is very real.",
        maybe:
          "Could it be that your appetite is speaking up for a body and mind that deeply need unconditional rest?",
        exits: [
          {
            title: "Press pause for two quiet minutes",
            text: "Step away from bright screens, close your eyes, and let yourself do nothing at all.",
            target: "small-act",
          },
          {
            title: "Share how tired you feel",
            text: "Tell Mellow about the weight of your day without needing to hold it together.",
            target: "companion:Today really wore me out and I feel so tired...",
          },
          {
            title: "Take a slow guided breath",
            text: "Give your nervous system a soft signal that it's okay to unwind a little.",
            target: "release",
          },
        ],
        closing:
          "Rest isn't a reward you have to earn—you deserve care simply because you're tired.",
      };
    }

    return {
      heard:
        "You took a moment to look honestly at your relationship with food and emotions without running away from it. That willingness to notice is gentle and meaningful.",
      maybe:
        "Perhaps your appetite has never been the enemy—it may simply be your body and heart trying in their own way to look after you.",
      exits: [
        {
          title: "Try a short release practice",
          text: "Follow a slow, guided pause to sit with whatever feeling is here right now.",
          target: "release",
        },
        {
          title: "Talk with Mellow about what you noticed",
          text: "Open a calm, judgment-free conversation to explore what you might truly be needing.",
          target:
            "companion:I want to understand my relationship with food and feelings a bit better...",
        },
        {
          title: "Save a quiet thought in your journal",
          text: "Write down one honest line from today's reflection.",
          target: "future-letter",
        },
      ],
      closing:
        "Making peace with food takes time—going slowly means you're already caring for yourself along the way.",
    };
  }

  if (tagsStr.includes("孤独")) {
    return {
      heard:
        "在一个人面对生活或感到孤单的时刻，食物常常成了最触手可及的陪伴者。你心里渴望着真实的温暖与拥抱。",
      maybe: "也许在那些时刻，身体并不是真的饥饿，而是心渴望被看见、被陪伴。",
      exits: [
        {
          title: "与 Mellow 聊聊此刻的孤单",
          text: "把心里的空落落说出来，不用一个人默默承受。",
          target: "companion:此刻我感到有些孤单，想和你聊聊…",
        },
        {
          title: "写一封信给未来的自己",
          text: "在成长日记里写下现在的真实感受，抱抱那个努力的自己。",
          target: "future-letter",
        },
        {
          title: "温热的触碰（2分钟小事）",
          text: "双手捧一杯温热的水，慢慢喝两口，体会手心被包裹的暖意。",
          target: "small-act",
        },
      ],
      closing: "接纳自己的脆弱，本身就是走向和解最勇敢的第一步。",
    };
  }

  if (tagsStr.includes("焦虑") || tagsStr.includes("压力")) {
    return {
      heard: "当压力像浪潮一样涌来，或者心里紧绷得喘不过气时，你习惯了让咀嚼帮自己分担重量。",
      maybe: "也许食物在那一刻，是你在高压中唯一能快速找到的一点点掌控感与喘息空间。",
      exits: [
        {
          title: "做一次情绪释放练习",
          text: "给心里的紧绷两分钟，跟随呼吸慢慢放下对抗。",
          target: "release",
        },
        {
          title: "回到当下（2分钟小事）",
          text: "站起身活动一下肩膀，感受双脚稳稳踩在地面上的支撑感。",
          target: "small-act",
        },
        {
          title: "把纷乱的想法写在纸上",
          text: "在日记里把让你紧绷的事情逐一写出，清空大脑。",
          target: "future-letter",
        },
      ],
      closing: "你不需要立刻解决所有的事情，此刻先让自己安全地停一停就好。",
    };
  }

  if (tagsStr.includes("空虚") || tagsStr.includes("无聊")) {
    return {
      heard: "生活慢下来或者感到空虚的时候，舌尖的味道似乎能带来最直接的刺激与填充感。",
      maybe: "会不会那股感觉在提醒你：生活里有某些真正让你感到充实和愉悦的渴望，正在等待被点亮。",
      exits: [
        {
          title: "和 Mellow 聊聊内心的空",
          text: "聊聊是什么让你觉得空虚，探索内心真正渴望的滋养。",
          target: "companion:我常常觉得心里空空的，不知道该做些什么…",
        },
        {
          title: "2分钟感官小发现",
          text: "打开窗户看一眼天空，深呼吸三次新鲜空气，感受周遭环境的存在。",
          target: "small-act",
        },
        {
          title: "做一个温柔的觉察小练习",
          text: "允许这份空虚待一会儿，看看它停留在身体的哪个位置。",
          target: "release",
        },
      ],
      closing: "允许内心有一片安静的留白，那里正孕育着新的生机。",
    };
  }

  if (tagsStr.includes("疲惫") || tagsStr.includes("深夜")) {
    return {
      heard: "忙碌了一整天，身体和精力早已透支，唯有吃东西那一刻仿佛属于真正自由的自己。",
      maybe: "也许食欲是在替你大声呼喊：我真的太累了，我极度需要无条件的休息与犒劳。",
      exits: [
        {
          title: "给身心按下暂停键（小事）",
          text: "关掉刺眼的屏幕，闭上眼睛，允许自己什么都不做待上两分钟。",
          target: "small-act",
        },
        {
          title: "说出今天的劳累",
          text: "向陪伴者倾诉今天的辛苦，卸下沉重的包袱。",
          target: "companion:今天真的太累了，心力交瘁…",
        },
        {
          title: "完成一次温和的深呼吸",
          text: "通过缓慢的呼气让紧绷了一整天的神经彻底松弛下来。",
          target: "release",
        },
      ],
      closing: "辛苦了，疲惫不需要证明，你天然值得被好好照顾与休息。",
    };
  }

  if (tagsStr.includes("自责") || tagsStr.includes("失控感")) {
    return {
      heard: "每次吃完之后的自责与后悔，常常比暴食本身更让人痛苦。你总是对自己要求得太严苛了。",
      maybe: "也许你需要放下对‘绝对自控’的执念，试着把对抗的力气换成对自己的理解与温柔。",
      exits: [
        {
          title: "允许自己的练习",
          text: "做一次释放练习，把‘对抗’和‘自责’的力气轻轻放下一点点。",
          target: "release",
        },
        {
          title: "写一句原谅自己的话",
          text: "在成长日记里写下：一次进食绝不定义我，我依然是一个完整可爱的人。",
          target: "future-letter",
        },
        {
          title: "倾诉那些难过自责",
          text: "告诉我你心里的难受，我在这里听你说，没有任何评判。",
          target: "companion:吃完之后我总忍不住自责难过…",
        },
      ],
      closing: "每一次跌倒后的温柔接纳，都在为你构筑真正持久的内心安全感。",
    };
  }

  return {
    heard: "你愿意诚实面对自己和食物的关系，并停下来慢慢探索，这本身就是一份极其宝贵的温柔与觉察。",
    maybe: "也许食欲从来不是你的敌人，它只是身体和情绪在尝试用最原始的方式保护你、照顾你。",
    exits: [
      {
        title: "做一个释放小练习",
        text: "跟随温和的引导，体验与当下感觉和平共处。",
        target: "release",
      },
      {
        title: "和 Mellow 聊聊食欲背后的渴望",
        text: "开启一段不评判的倾听对话，理清心底的真实需要。",
        target: "companion:我想更多了解自己和食欲的关系…",
      },
      {
        title: "收进今天的日记感受",
        text: "记录今天探索到的一点点发现，留下温柔的足迹。",
        target: "future-letter",
      },
    ],
    closing: "和食欲和解是一段旅程，慢一点，你已经走在温暖的正确的路上了。",
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface StoredAiTextEntry {
  text?: unknown;
  source?: unknown;
  fallback?: unknown;
  cachedAt?: unknown;
}

export const MOOD_NOTE_CACHE_KEY = "mellow-mood-note-cache";

export function readMoodNoteCache(storage: StorageLike, cacheKey: string): string | null {
  try {
    const raw = storage.getItem(MOOD_NOTE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;

    const entry = parsed[cacheKey];
    if (entry === undefined || entry === null) return null;

    // Legacy plain string cache entry: evict if it matches known fallback strings
    if (typeof entry === "string") {
      if (isKnownMoodFallbackText(entry) || !entry.trim()) {
        delete parsed[cacheKey];
        storage.setItem(MOOD_NOTE_CACHE_KEY, JSON.stringify(parsed));
        return null;
      }
      return entry;
    }

    if (typeof entry === "object") {
      const obj = entry as StoredAiTextEntry;
      if (
        obj.source === "ai" &&
        obj.fallback !== true &&
        typeof obj.text === "string" &&
        obj.text.trim() !== "" &&
        !isKnownMoodFallbackText(obj.text)
      ) {
        return obj.text;
      }
      // Invalid or fallback entry accidentally written: evict it
      delete parsed[cacheKey];
      storage.setItem(MOOD_NOTE_CACHE_KEY, JSON.stringify(parsed));
    }
  } catch {
    // ignore corrupted cache
  }
  return null;
}

export function writeMoodNoteCache(
  storage: StorageLike,
  cacheKey: string,
  response: MoodNoteResponse,
): boolean {
  if (
    response.source !== "ai" ||
    response.fallback === true ||
    !response.note.trim() ||
    isKnownMoodFallbackText(response.note)
  ) {
    return false;
  }

  try {
    const raw = storage.getItem(MOOD_NOTE_CACHE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const cache = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    cache[cacheKey] = {
      text: response.note,
      source: "ai",
      fallback: false,
      cachedAt: Date.now(),
    };
    storage.setItem(MOOD_NOTE_CACHE_KEY, JSON.stringify(cache));
    return true;
  } catch {
    return false;
  }
}

export function readDailySummaryCache(storage: StorageLike, cacheKey: string): string | null {
  try {
    const raw = storage.getItem(cacheKey);
    if (!raw) return null;

    const trimmed = raw.trim();
    if (trimmed.startsWith("{")) {
      const parsed = JSON.parse(trimmed) as StoredAiTextEntry;
      if (
        parsed &&
        typeof parsed === "object" &&
        parsed.source === "ai" &&
        parsed.fallback !== true &&
        typeof parsed.text === "string" &&
        parsed.text.trim() !== "" &&
        !isKnownSummaryFallbackText(parsed.text)
      ) {
        return parsed.text;
      }
      storage.removeItem(cacheKey);
      return null;
    }

    // Legacy plain string cache entry: evict if it matches known fallback strings
    if (isKnownSummaryFallbackText(trimmed) || !trimmed) {
      storage.removeItem(cacheKey);
      return null;
    }

    return trimmed;
  } catch {
    return null;
  }
}

export function writeDailySummaryCache(
  storage: StorageLike,
  cacheKey: string,
  response: DailySummaryResponse,
): boolean {
  if (
    response.source !== "ai" ||
    response.fallback === true ||
    !response.summary.trim() ||
    isKnownSummaryFallbackText(response.summary)
  ) {
    return false;
  }

  try {
    storage.setItem(
      cacheKey,
      JSON.stringify({
        text: response.summary,
        source: "ai",
        fallback: false,
        cachedAt: Date.now(),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

import type { EmotionalEatingMapStats, GrowthPeriodSummaryStats } from "./analytics";
import {
  COPING_OPTIONS,
  EMOTION_OPTIONS,
  SITUATION_OPTIONS,
  TIME_OF_DAY_OPTIONS,
  getOptionLabel,
} from "./eating-map-taxonomy";
import type { EatingMapInsightResponse, GrowthReflectionResponse } from "./response-types";

export function computeEatingMapFallback(
  stats: Pick<
    EmotionalEatingMapStats,
    | "hasSufficientData"
    | "totalMapRecords"
    | "topEmotions"
    | "urgeTriggers"
    | "frequentSituations"
    | "timeOfDayPatterns"
    | "copingStats"
  >,
  language: AppLanguage = "zh-CN",
): Omit<EatingMapInsightResponse, "source" | "fallback" | "errorType"> {
  if (!stats.hasSufficientData) {
    if (language === "en") {
      return {
        insufficientData: true,
        factsSummary: [
          `There are currently ${stats.totalMapRecords} recorded entries in this date range.`,
        ],
        observation:
          "There aren't enough entries in this window yet to notice steady patterns. Adding 3 or more food or emotion check-ins will help your map take shape naturally.",
        gentlePossibilities: [
          "You can log a meal in Food Journal or tap 'Log a moment' above whenever an urge or strong feeling visits.",
        ],
        copingHighlight:
          "Once you rate whether a coping strategy felt helpful, your map will highlight what supported you most.",
        nextGentleIdea: "No rush at all—just one short check-in today is plenty.",
      };
    }
    return {
      insufficientData: true,
      factsSummary: [`当前所选时间范围内共有 ${stats.totalMapRecords} 条真实记录。`],
      observation:
        "这个时间段里的记录还不多，暂时不足以看出稳定的关联。等你慢慢记满 3 条或以上饮食、情绪或冲动时刻，地图会更清晰。",
      gentlePossibilities: [
        "随时在「饮食记录」记下一餐，或在上方点击「记录此刻」，都能自然补充到地图里。",
      ],
      copingHighlight: "当你尝试了某种舒缓方式并标记它是否有帮助后，这里会帮你留出最受用的小方法。",
      nextGentleIdea: "不用为了凑数而记录，当下想记时留下一句就很好。",
    };
  }

  const topEmotion = stats.topEmotions[0];
  const topSituation = stats.frequentSituations[0];
  const topTrigger = stats.urgeTriggers[0];
  const peakTime = [...stats.timeOfDayPatterns].sort((a, b) => b.urgeCount - a.urgeCount)[0];
  const bestCoping = stats.copingStats.find((c) => c.helpfulCount > 0) ?? stats.copingStats[0];

  if (language === "en") {
    const factsSummary: string[] = [];
    if (topEmotion) {
      factsSummary.push(
        `Most frequently noted feeling: ${getOptionLabel(EMOTION_OPTIONS, topEmotion.id, "en")} (${topEmotion.count}x).`,
      );
    }
    if (topSituation) {
      factsSummary.push(
        `Most frequent situation: ${getOptionLabel(SITUATION_OPTIONS, topSituation.id, "en")} (${topSituation.count}x).`,
      );
    }
    if (peakTime && peakTime.totalCount > 0) {
      factsSummary.push(
        `Most active time of day in your logs: ${getOptionLabel(TIME_OF_DAY_OPTIONS, peakTime.timeOfDay, "en")} (${peakTime.totalCount}x).`,
      );
    }

    const triggerText = topTrigger
      ? `In your saved entries, eating urges often appeared alongside ${getOptionLabel(EMOTION_OPTIONS, topTrigger.emotion, "en").toLowerCase()}${topTrigger.situation !== "unspecified" ? ` during ${getOptionLabel(SITUATION_OPTIONS, topTrigger.situation, "en").toLowerCase()}` : ""}.`
      : "Your records show a mix of everyday meals and emotional check-ins without a single dominant trigger.";

    return {
      insufficientData: false,
      factsSummary,
      observation: `${triggerText} These are patterns you observed in your own notes rather than fixed rules.`,
      gentlePossibilities: [
        topEmotion
          ? `When ${getOptionLabel(EMOTION_OPTIONS, topEmotion.id, "en").toLowerCase()} shows up, your body may simply be looking for relief, pacing, or quiet company.`
          : "Pausing to notice what happened right before eating can gently separate physical hunger from emotional needs.",
      ],
      copingHighlight: bestCoping
        ? `You tried ${getOptionLabel(COPING_OPTIONS, bestCoping.id, "en").toLowerCase()} (${bestCoping.count}x${bestCoping.helpfulCount > 0 ? `, rated helpful ${bestCoping.helpfulCount}x` : ""}).`
        : "You haven't logged coping strategies in this range yet—trying one small 2-minute pause next time can offer useful feedback.",
      nextGentleIdea:
        "Notice one familiar moment this week with gentle curiosity, before deciding what you need next.",
    };
  }

  const factsSummary: string[] = [];
  if (topEmotion) {
    factsSummary.push(
      `最常出现的情绪感受：${getOptionLabel(EMOTION_OPTIONS, topEmotion.id, "zh-CN")}（${topEmotion.count} 次）。`,
    );
  }
  if (topSituation) {
    factsSummary.push(
      `最常记录的情境：${getOptionLabel(SITUATION_OPTIONS, topSituation.id, "zh-CN")}（${topSituation.count} 次）。`,
    );
  }
  if (peakTime && peakTime.totalCount > 0) {
    factsSummary.push(
      `记录较集中的时段：${getOptionLabel(TIME_OF_DAY_OPTIONS, peakTime.timeOfDay, "zh-CN")}（${peakTime.totalCount} 次）。`,
    );
  }

  const triggerTextZh = topTrigger
    ? `在你记录的时刻里，想吃东西的冲动较多和「${getOptionLabel(EMOTION_OPTIONS, topTrigger.emotion, "zh-CN")}」${topTrigger.situation !== "unspecified" ? `以及「${getOptionLabel(SITUATION_OPTIONS, topTrigger.situation, "zh-CN")}」` : ""}同时出现。`
    : "你的记录里既有日常餐食，也有情绪觉察，目前还没有单一固定的诱因。";

  return {
    insufficientData: false,
    factsSummary,
    observation: `${triggerTextZh}这些只是你目前记录中呈现的共现线索，并不是对你的定性。`,
    gentlePossibilities: [
      topEmotion
        ? `也许当「${getOptionLabel(EMOTION_OPTIONS, topEmotion.id, "zh-CN")}」升起时，身心只是在寻找一点喘息、安抚或被照顾的空间。`
        : "试着在进食前后轻轻看一眼当时的场景，就能更清楚分辨身体的饥饿与情绪的需要。",
    ],
    copingHighlight: bestCoping
      ? `你尝试过「${getOptionLabel(COPING_OPTIONS, bestCoping.id, "zh-CN")}」（共 ${bestCoping.count} 次${bestCoping.helpfulCount > 0 ? `，其中 ${bestCoping.helpfulCount} 次觉得有帮助` : ""}）。`
      : "这段时间里还没有标记过应对方式，下次冲动来临时，可以试试做一次 2 分钟深呼吸并记录感受。",
    nextGentleIdea:
      "下一次熟悉的情境出现时，先不急着评判，只是好奇地对自己说一句：『我注意到了。』",
  };
}

export function computeGrowthReflectionFallback(
  stats: GrowthPeriodSummaryStats,
  language: AppLanguage = "zh-CN",
): Omit<GrowthReflectionResponse, "source" | "fallback" | "errorType"> {
  const isWeekly = stats.period === "weekly";

  if (!stats.hasSufficientData) {
    if (language === "en") {
      return {
        period: stats.period,
        insufficientData: true,
        emotionalHighlights: `You have ${stats.totalRecords} saved entry${stats.totalRecords === 1 ? "" : " entries"} in this ${isWeekly ? "7-day" : "30-day"} window so far.`,
        selfAwareness:
          "There isn't enough data in this window yet to form a full pattern summary. Each small check-in you add stays privately on your device.",
        positiveMoments:
          "Opening this space to check in with yourself—even briefly—is already a kind pause.",
        challenges: "Not enough entries yet to observe recurring challenges honestly.",
        nextStep: "Whenever feels natural, record one daily reflection or meal feeling this week.",
        progressSummary: "We only summarize real saved entries and never fill gaps with guesses.",
      };
    }
    return {
      period: stats.period,
      insufficientData: true,
      emotionalHighlights: `在这个${isWeekly ? "7天" : "30天"}窗口内，目前共有 ${stats.totalRecords} 条真实记录。`,
      selfAwareness:
        "目前的数据还比较少，暂不足以拼出完整的阶段变化。你留下的每一条记录都会安全保存在本机。",
      positiveMoments: "愿意打开这页看一看自己，本身就是一次温柔的停留。",
      challenges: "记录还不够充分，暂时无法客观观察反复出现的困扰。",
      nextStep: "这周在想写的时候，写下一句今天的感受或记一次情绪瞬间就好。",
      progressSummary: "我们只根据你真实记录过的内容整理，不会凭空补写空白日期。",
    };
  }

  const topEmotion = stats.topEmotions[0];
  const secondEmotion = stats.topEmotions[1];
  const topTrigger = stats.topTriggers[0];
  const helpfulCoping =
    stats.copingExplored.find((c) => c.helpfulCount > 0) ?? stats.copingExplored[0];

  if (language === "en") {
    const emo1 = topEmotion ? getOptionLabel(EMOTION_OPTIONS, topEmotion.id, "en") : null;
    const emo2 = secondEmotion ? getOptionLabel(EMOTION_OPTIONS, secondEmotion.id, "en") : null;
    const copingName = helpfulCoping
      ? getOptionLabel(COPING_OPTIONS, helpfulCoping.id, "en")
      : null;

    return {
      period: stats.period,
      insufficientData: false,
      emotionalHighlights: emo1
        ? `Across ${stats.daysWithCheckIns} active days, ${emo1.toLowerCase()}${emo2 ? ` and ${emo2.toLowerCase()}` : ""} appeared most often in your notes.`
        : `You checked in across ${stats.daysWithCheckIns} days in this ${isWeekly ? "week" : "month"}.`,
      selfAwareness: `You recorded ${stats.reflectionCount} reflection${stats.reflectionCount === 1 ? "" : "s"}, ${stats.releaseCount} release practice${stats.releaseCount === 1 ? "" : "s"}, and ${stats.mealCount + stats.triggerLogCount} eating/trigger moment${stats.mealCount + stats.triggerLogCount === 1 ? "" : "s"}.`,
      positiveMoments:
        stats.milestoneCount > 0
          ? `You celebrated ${stats.milestoneCount} personal milestone${stats.milestoneCount === 1 ? "" : "s"} and gave yourself room to pause.`
          : copingName
            ? `Trying ${copingName.toLowerCase()} showed genuine care for what you needed.`
            : "You stayed willing to look at your feelings without harshness.",
      challenges: topTrigger
        ? `Urges appeared most noticeably alongside ${getOptionLabel(EMOTION_OPTIONS, topTrigger.emotion, "en").toLowerCase()}${topTrigger.situation !== "unspecified" ? ` (${getOptionLabel(SITUATION_OPTIONS, topTrigger.situation, "en").toLowerCase()})` : ""}.`
        : "Some moments still felt rushed or emotionally heavy, which is completely human.",
      nextStep: copingName
        ? `Keep ${copingName.toLowerCase()} handy as a gentle 2-minute option when a familiar feeling returns.`
        : "Try pausing for three slow breaths once this week before deciding how to respond to an urge.",
      progressSummary: `Over these ${isWeekly ? "7" : "30"} days, you practiced noticing your feelings across ${stats.daysWithCheckIns} days without judgment.`,
    };
  }

  const emo1Zh = topEmotion ? getOptionLabel(EMOTION_OPTIONS, topEmotion.id, "zh-CN") : null;
  const emo2Zh = secondEmotion ? getOptionLabel(EMOTION_OPTIONS, secondEmotion.id, "zh-CN") : null;
  const copingZh = helpfulCoping ? getOptionLabel(COPING_OPTIONS, helpfulCoping.id, "zh-CN") : null;

  return {
    period: stats.period,
    insufficientData: false,
    emotionalHighlights: emo1Zh
      ? `在这段记录中，你活跃记录了 ${stats.daysWithCheckIns} 天，「${emo1Zh}」${emo2Zh ? `与「${emo2Zh}」` : ""}是你最常留下的情绪底色。`
      : `在这段时间里，你共有 ${stats.daysWithCheckIns} 天停下来关心自己的状态。`,
    selfAwareness: `你一共留下了 ${stats.reflectionCount} 条日记反思、${stats.releaseCount} 次情绪释放练习，以及 ${stats.mealCount + stats.triggerLogCount} 次饮食或触发时刻的观察。`,
    positiveMoments:
      stats.milestoneCount > 0
        ? `你为自己存下了 ${stats.milestoneCount} 个成长小里程碑，温柔肯定了每一次觉察。`
        : copingZh
          ? `你愿意主动尝试「${copingZh}」来照顾自己，这本身就是很有力量的改变。`
          : "你愿意用不评判的眼光面对每一次情绪与进食体验。",
    challenges: topTrigger
      ? `在你的记录中，饮食冲动较多发生在「${getOptionLabel(EMOTION_OPTIONS, topTrigger.emotion, "zh-CN")}」${topTrigger.situation !== "unspecified" ? `（${getOptionLabel(SITUATION_OPTIONS, topTrigger.situation, "zh-CN")}）` : ""}的时候。`
      : "忙碌或疲惫时，仍会有想靠食物快速喘息的时刻，这非常正常。",
    nextStep: copingZh
      ? `下一次熟悉的情绪来临时，可以优先试试「${copingZh}」两分钟，看身体是否舒服一点。`
      : "接下来几天，不妨只在一次想吃东西前，给自己留出三次慢慢呼吸的小停顿。",
    progressSummary: `这 ${isWeekly ? "7" : "30"} 天里，你用 ${stats.daysWithCheckIns} 天的真实记录，练习了更温柔地看见自己，而不是苛责自己。`,
  };
}

interface StoredJsonEntry<T> {
  fingerprint?: unknown;
  source?: unknown;
  fallback?: unknown;
  data?: T;
  cachedAt?: unknown;
}

export function readCachedAiJson<T>(
  storage: StorageLike,
  storageKey: string,
  cacheKey: string,
  fingerprint: string,
): T | null {
  try {
    const raw = storage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const entry = parsed[cacheKey] as StoredJsonEntry<T> | undefined;
    if (!entry || typeof entry !== "object") return null;

    if (
      entry.source === "ai" &&
      entry.fallback !== true &&
      entry.fingerprint === fingerprint &&
      entry.data !== undefined
    ) {
      return entry.data;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeCachedAiJson<T extends { source: string; fallback: boolean }>(
  storage: StorageLike,
  storageKey: string,
  cacheKey: string,
  fingerprint: string,
  response: T,
): boolean {
  if (response.source !== "ai" || response.fallback === true) {
    return false;
  }
  try {
    const raw = storage.getItem(storageKey);
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const cache = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    cache[cacheKey] = {
      fingerprint,
      source: "ai",
      fallback: false,
      data: response,
      cachedAt: Date.now(),
    };
    storage.setItem(storageKey, JSON.stringify(cache));
    return true;
  } catch {
    return false;
  }
}

import { detectCompanionIntent, type ChatTurnInput, type CompanionTopicHint } from "./chat-context";

export interface CompanionFallbackOptions {
  message: string;
  history?: readonly ChatTurnInput[];
  language?: AppLanguage;
  recentAssistantReplies?: readonly string[];
}

const COMPANION_FALLBACK_VARIANTS: Record<
  AppLanguage,
  Record<Exclude<CompanionTopicHint, "crisis" | "daily_food">, readonly string[]>
> = {
  "zh-CN": {
    daily_rest: [
      "当前 AI 服务暂时连不上，不过先把节奏放慢、让自己歇一会儿挺好的，不用急着继续回复。",
      "AI 服务暂时不可用，我先陪你停一停：去喝口水、伸个懒腰，或者单纯发会儿呆都可以。",
    ],
    daily_weather: [
      "当前 AI 服务暂时不可用，没法接着细聊，不过听起来今天天气不错，适合按自己舒服的节奏走走或晒会儿太阳。",
      "AI 连接暂时中断，先简短回你一句：好天气挺难得的，希望这份清爽能让你今天自在一点。",
    ],
    daily_question: [
      "当前 AI 服务暂时不可用，我没法结合你前面的完整对话来给出具体判断。你可以先选一件眼下最轻松、最不费力的小事做起，等网络恢复后我们再接着聊。",
      "AI 暂时离线了，这里无法读取和分析你的对话上下文；如果拿不准今天做什么，不如先照顾好喝水、吃饭和休息这几件眼前的小事。",
    ],
    daily_general: [
      "当前 AI 服务暂时不可用，还无法生成针对这句话的完整回复。你可以稍后点一下重试，或者先写下你想记录的想法。",
      "AI 连接暂时有点不稳定，这次先由本地基础回应顶上——等恢复连接后点「重试」，我就能结合刚才的话继续和你聊。",
    ],
    emotional: [
      "当前 AI 服务暂时不可用，没法细致回应你刚提到的感受；不过如果此刻觉得有点沉或累，先允许自己放慢脚步，等会儿可以再点击重试。",
      "AI 暂时连不上，先给你一个简短的本地回应：带着压力或难受继续撑着并不容易，你不用马上想通所有事，稍后也可以再回来和我细说。",
    ],
    eating_urge: [
      "当前 AI 服务暂时不可用，无法展开个性化的对话；但不管有没有吃东西、吃了多少，都不用责备自己。你可以先停下来喝口温水，或者等会儿点重试继续聊。",
      "AI 暂时离线，先由本地基础提示陪你：想吃东西的冲动有时只是身体或情绪在发信号，不代表你做错了什么，按自己舒服的方式照顾自己就好。",
    ],
    self_reflection: [
      "当前 AI 服务暂时不可用，无法帮你在模型里串联前后记录；不过你已经注意到了自己的变化，等服务恢复后点「重试」，我们可以一起顺着这条线索往下聊。",
      "AI 暂时连接失败，目前只显示本地基础回应，并未分析你的历史对话。你可以先把刚才注意到的这个小发现留在这里或写进日记，稍后再重试。",
    ],
  },
  en: {
    daily_rest: [
      "The AI service is temporarily unavailable right now, though taking a genuine pause to rest is a good call—no rush to reply.",
      "AI is currently offline, so here is a brief local note: stepping away for a quiet sip of water or a short break sounds completely reasonable.",
    ],
    daily_weather: [
      "The AI service is temporarily unavailable, so I can't chat in full right now—still, nice weather is always welcome if you feel like getting a breath of fresh air.",
      "AI connection is down at the moment; hope you get to enjoy a calm bit of that good weather at your own pace.",
    ],
    daily_question: [
      "The AI service is temporarily unavailable, so I can't review your earlier messages to tailor a suggestion right now. Picking one low-pressure task or resting first is plenty until you retry.",
      "AI is offline right now and hasn't analyzed your conversation history. If you're unsure what to do next, start with whatever feels simplest and kindest right now.",
    ],
    daily_general: [
      "The AI service is temporarily unavailable, so this is a basic local fallback rather than a personalized reply. Feel free to tap Retry in a moment.",
      "AI connection is currently unavailable. Your message is safe here—tap Retry shortly to continue the real conversation.",
    ],
    emotional: [
      "The AI service is temporarily unavailable, so I can't offer a full personalized reply right now—still, carrying heavy stress or tiredness is a lot, and you don't have to rush through it.",
      "AI is offline at the moment; here is a brief local note rather than model analysis: it makes sense to feel worn out when things pile up. Try tapping Retry soon.",
    ],
    eating_urge: [
      "The AI service is temporarily unavailable, so this is only a basic local note: whatever you ate or feel like eating, you don't need to judge yourself. Sipping some water or pausing gently is always optional.",
      "AI is offline right now. Eating urges aren't a personal failure—give yourself kindness first and tap Retry when the connection returns.",
    ],
    self_reflection: [
      "The AI service is temporarily unavailable and hasn't analyzed your conversation history yet. Still, noticing that pattern on your own is meaningful—tap Retry shortly to explore it together.",
      "AI connection failed, so this is a basic fallback without history analysis. You can hold onto that observation and tap Retry in a moment.",
    ],
  },
};

export function computeCompanionFallback({
  message,
  history = [],
  language = "zh-CN",
  recentAssistantReplies = [],
}: CompanionFallbackOptions): string {
  const { topic } = detectCompanionIntent(message, history);
  const bucketKey: Exclude<CompanionTopicHint, "crisis" | "daily_food"> =
    topic === "crisis" || topic === "daily_food" ? "daily_general" : topic;

  const variants = COMPANION_FALLBACK_VARIANTS[language][bucketKey];
  const recentSet = new Set(recentAssistantReplies.map((r) => r.trim()));
  const fresh = variants.find((v) => !recentSet.has(v.trim()));
  return fresh ?? variants[0] ?? COMPANION_FALLBACK_VARIANTS[language].daily_general[0]!;
}
