import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import {
  UserRound,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/mellow/AppShell";
import { AmbientBackdrop, LeafLine } from "@/components/mellow/Decor";
import { Button } from "@/components/ui/button";
import { moods } from "@/lib/mock";
import { computeRuleFallback, readMoodNoteCache, writeMoodNoteCache } from "@/shared/fallback";
import type { MoodNoteResponse } from "@/shared/response-types";
import { MoodCat } from "@/components/mellow/MoodCat";
import { useLanguage, type AppLanguage } from "@/lib/language";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Mellow · 温柔的正念饮食与情绪陪伴" },
      {
        name: "description",
        content: "Mellow 陪你温柔地觉察饮食与情绪，不评判、不节食、不计分。",
      },
      { property: "og:title", content: "Mellow · 温柔的正念饮食与情绪陪伴" },
      {
        property: "og:description",
        content: "这里没有需要完成的减肥任务，你可以慢慢地学会照顾自己。",
      },
    ],
  }),
  component: Index,
});

const ONBOARDING_STEPS: Record<AppLanguage, Array<{ title: string; body: string[] }>> = {
  "zh-CN": [
    {
      title: "欢迎来到 Mellow",
      body: [
        "这里没有卡路里目标，也没有对错。",
        "我们只陪你慢慢地，看见自己与食物、与情绪的关系。",
      ],
    },
    {
      title: "温柔地记录",
      body: ["写下一餐，或留下一张照片。", "营养信息只以大致范围呈现，随时可以隐藏。"],
    },
    {
      title: "在需要时停一停",
      body: ["当冲动或情绪涌上来，", "我们陪你听听：是身体饿了，还是心需要被照顾。"],
    },
  ],
  en: [
    {
      title: "Welcome to Mellow",
      body: [
        "No calorie targets, no right or wrong.",
        "We're here to help you gently understand your relationship with food and emotions.",
      ],
    },
    {
      title: "Gentle Logging",
      body: [
        "Jot down a meal or keep a photo.",
        "Nutrition appears only as rough estimates, and you can hide it anytime.",
      ],
    },
    {
      title: "Pause When You Need",
      body: [
        "When urges or strong feelings rise,",
        "we help you listen: is your body hungry, or does your heart need care?",
      ],
    },
  ],
};

function Onboarding({ onDone }: { onDone: () => void }) {
  const { language, isEn } = useLanguage();
  const [i, setI] = useState(0);
  const steps = ONBOARDING_STEPS[language];
  const s = steps[i]!;
  return (
    <div className="ambient fixed inset-0 z-[60] overflow-hidden">
      <AmbientBackdrop />
      <div className="relative mx-auto flex h-full max-w-md flex-col px-8 pt-24 pb-12">
        <div className="flex flex-col items-center">
          <p className="font-brand text-5xl tracking-wide text-cocoa">Mellow</p>
          <LeafLine className="mt-3 w-24 text-sage" />
        </div>
        <div
          key={i}
          className="fade-up flex flex-1 flex-col items-center justify-center text-center"
        >
          <h1 className="text-2xl text-cocoa">{s.title}</h1>
          <div className="mt-6 space-y-2 text-sm leading-8 text-muted-foreground">
            {s.body.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </div>
        </div>
        <div className="mb-8 flex justify-center gap-2.5">
          {steps.map((_, j) => (
            <span
              key={j}
              className={`h-2 w-2 rounded-full transition-colors ${
                j === i ? "bg-sage" : "bg-beige"
              }`}
            />
          ))}
        </div>
        <Button
          size="lg"
          className="press h-13 rounded-full py-6 text-base font-normal tracking-widest shadow-soft hover:bg-primary/90"
          onClick={() => (i < steps.length - 1 ? setI(i + 1) : onDone())}
        >
          {i < steps.length - 1 ? (isEn ? "Continue" : "继续") : isEn ? "Get Started" : "开始"}
        </Button>
        <button
          onClick={onDone}
          className="mt-5 text-sm tracking-widest text-muted-foreground transition-opacity hover:opacity-70"
        >
          {isEn ? "Skip" : "跳过"}
        </button>
      </div>
    </div>
  );
}

const MOOD_EN_LABELS: Record<string, string> = {
  轻松: "Light",
  平静: "Calm",
  疲惫: "Tired",
  低落: "Low",
  焦躁: "Restless",
};

const FIXED_MESSAGES_BY_LANG: Record<AppLanguage, Record<string, string[]>> = {
  "zh-CN": {
    轻松: [
      "谢谢你告诉我。轻松的时刻值得好好停一停，感受它。",
      "听起来今天的天空很晴朗。不用急着做什么，就让这份轻快多待一会儿。",
      "能感到轻松，真好。它不需要理由，也不需要被证明。",
    ],
    平静: [
      "平静像一片安静的湖面。谢谢你停下来看见它。",
      "此刻很安稳，这就够了。你可以慢慢呼吸，不用做任何事。",
      "有这样的平静，是你给自己的一份礼物。",
    ],
    疲惫: [
      "辛苦了。疲惫是身体在说话，它值得被听见，而不是被催促。",
      "今天好像走了很长的路。你现在不用再证明什么，可以先停一停。",
      "累了就是累了，没有对错。要不要和我说说，是什么让你这么累？",
    ],
    低落: [
      "我听到了。低落的时候，不需要强迫自己振作，我陪你坐一会儿。",
      "下雨的日子也是日子的一部分。你不用一个人撑着。",
      "谢谢你愿意说出来。这份沉重不是你的错，我们可以慢慢来。",
    ],
    焦躁: [
      "感觉心里像有风在转，很不舒服吧。你不需要立刻平静下来，我在这儿。",
      "焦躁来的时候，身体常常也跟着紧绷。要不要试试慢慢呼吸几次？",
      "谢谢你看见它。焦躁不是你的敌人，它只是在提醒你，有什么需要被照顾。",
    ],
  },
  en: {
    轻松: [
      "Thank you for sharing that. Light moments are worth pausing just to soak in.",
      "It sounds like there's a bit of ease in the air today. No need to rush—let it linger.",
      "Feeling light is lovely, and it doesn't need a reason or proof.",
    ],
    平静: [
      "Calm feels like a still lake. Thank you for pausing to notice it.",
      "Steady and quiet right now is enough. You can simply breathe and be.",
      "A moment of calm like this is a gentle gift you've given yourself.",
    ],
    疲惫: [
      "You've been carrying a lot. Tiredness is your body speaking—it deserves care, not pressure.",
      "It sounds like today has been a long stretch. You don't have to prove anything; it's okay to pause.",
      "Feeling tired is simply feeling tired—no right or wrong. Would you like to share what's weighing on you?",
    ],
    低落: [
      "I hear you. When things feel low, you don't have to force yourself to cheer up—I'll sit with you.",
      "Rainy days are part of life too. You don't have to hold everything alone.",
      "Thank you for letting me know. This heaviness isn't your fault; we can take it one small step at a time.",
    ],
    焦躁: [
      "It can feel unsettled inside when restlessness spins up. You don't have to calm down instantly—I'm here.",
      "When restlessness arrives, the body often tightens too. Would you like to try a few slow breaths?",
      "Thank you for noticing it. Restlessness isn't your enemy; it's just signaling that something wants care.",
    ],
  },
};

const MOOD_COLORS: Record<string, string> = {
  轻松: "#F4C7A8",
  平静: "#A8B89A",
  疲惫: "#D9C2E0",
  低落: "#B7C4D6",
  焦躁: "#E8A27C",
};

const PHRASES_BY_LANG: Record<AppLanguage, string[]> = {
  "zh-CN": [
    "先吸一口气，再慢慢呼出来。你已经在照顾自己了。",
    "不赶它走，只是让这份感觉在这里待一会儿。",
    "它在身体的哪个位置？只是看看它，不用改变它。",
    "感觉像天气，会来，也会走。你不是天气本身。",
    "给这份感觉取个名字吧。被叫出名字的感觉，常常会松一点。",
    "允许自己有这个感觉。允许，不等于喜欢，也不等于认输。",
    "愿不愿意把对抗它的力气，放下一点点？一点点就够了。",
    "你不需要现在就弄明白一切。先停一停，就很好。",
    "有抗拒也没关系。可以先允许自己有抗拒。",
    "身体在说话，你只需要听，不需要评判。",
    "这个冲动像一朵浪。它升起来，也会慢慢退下去。",
    "把手放在胸口，感受一次呼吸。这就是一次小小的回家。",
    "今天的你不需要完美。在这里，慢慢来就好。",
    "感觉再强，也只是感觉。你可以和它坐在一起。",
    "什么时候愿意放下，都可以。现在，或者以后。",
    "看看四周，说出三样你看得见的东西。回到这一刻。",
    "没有哪种感觉是错的。每一种都在告诉你，有什么需要被照顾。",
    "一次进食，不定义你是谁。",
    "松一松肩膀，松一松下巴。身体先柔软，心也会柔软一点。",
    "不需要把感觉推开，也不需要抓紧它。就让它流过。",
    "写下几句话，把心里的重量放到纸上一会儿。",
    "你愿意停下来看看自己，这本身就是一件很温柔的事。",
    "疲惫的时候，休息不是奖励，是你本来就值得的。",
    "如果今天很难，那就只做一件小事：喝一口温水。",
    "感觉没变化也没关系。这不是考试，没有分数。",
    "你不是在和自己战斗。你是在学着陪伴自己。",
    "慢一点，再慢一点。你不需要赶上任何人。",
    "此刻，你的脚踩在哪里？感受一下它的重量。",
    "让这份感觉在这里，再待三次呼吸。",
    "今天不论发生什么，你都值得被温柔对待。",
    "谢谢你来到这里。我们明天再慢慢看。",
  ],
  en: [
    "Breathe in gently, then breathe out slowly. You are already caring for yourself.",
    "We don't have to push it away—just let this feeling sit here for a moment.",
    "Where do you notice it in your body? Simply look without trying to fix it.",
    "Feelings move like weather. You are the sky, not the storm.",
    "Try giving this feeling a simple name. What we name often softens a little.",
    "Allowing a feeling doesn't mean liking it or giving in—it just means stopping the fight.",
    "Would you be willing to loosen your grip on fighting this feeling, just a tiny bit?",
    "You don't need to figure everything out right now. Pausing here is enough.",
    "Having resistance is completely human too. Can you allow the resistance first?",
    "Your body is speaking—you only need to listen, not judge.",
    "An urge rises like a wave, and like a wave, it also settles in its own time.",
    "Rest a hand on your chest and notice one breath. That's a quiet way home.",
    "You don't have to be perfect today. Here, going slowly is welcome.",
    "Even a strong feeling is still just a feeling. You can sit beside it safely.",
    "Whenever you're ready to let go is fine—now, or later.",
    "Look around and name three things you see right now. Come back to this room.",
    "No feeling is wrong. Each one points gently toward something wanting care.",
    "One meal never defines who you are.",
    "Soften your shoulders and unclench your jaw. When the body eases, the mind follows.",
    "You don't have to push a feeling away or cling to it—just let it pass through.",
    "Put a few honest words on paper so your heart doesn't have to carry it all.",
    "Choosing to pause and check in with yourself is already an act of kindness.",
    "When you're tired, rest isn't a reward you earn—you simply deserve it.",
    "If today feels heavy, just one tiny act is enough: take a sip of warm water.",
    "If nothing shifts right away, that's okay. This isn't a test with a score.",
    "You're not at war with yourself—you're learning how to keep yourself company.",
    "Slower, a little slower. You don't need to race anyone.",
    "Feel where your feet meet the floor right now and let it hold you.",
    "Let this feeling stay here for three quiet breaths.",
    "No matter how today goes, you deserve gentleness.",
    "Thank you for showing up here. We'll take tomorrow gently too.",
  ],
};

const WEEKDAY_HEADERS_ZH = ["一", "二", "三", "四", "五", "六", "日"];
const WEEKDAY_HEADERS_EN = ["M", "T", "W", "T", "F", "S", "S"];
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

function getGreeting(language: AppLanguage) {
  const h = new Date().getHours();
  if (language === "en") {
    return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  }
  return h < 11 ? "早上好" : h < 14 ? "中午好" : h < 18 ? "下午好" : "晚上好";
}

function toDateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDayOfYear(d: Date): number {
  const start = new Date(d.getFullYear(), 0, 0);
  const diff = d.getTime() - start.getTime();
  const oneDay = 1000 * 60 * 60 * 24;
  return Math.floor(diff / oneDay);
}

function formatDisplayDate(d: Date, language: AppLanguage): string {
  if (language === "en") {
    return `${WEEKDAYS_EN[d.getDay()]}, ${MONTHS_EN[d.getMonth()]} ${d.getDate()}`;
  }
  return `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS_ZH[d.getDay()]}`;
}

type DailyMoodRecord = {
  mood: string;
  timestamp: number;
};

const DAILY_MOODS_KEY = "mellow-daily-moods";

function Index() {
  const navigate = useNavigate();
  const { language, setLanguage, isEn } = useLanguage();
  const [onboard, setOnboard] = useState(false);

  // Today's date object & key
  const todayObj = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toDateKey(todayObj), [todayObj]);

  // Calendar month view (year, month: 0-indexed)
  const [viewYear, setViewYear] = useState(() => todayObj.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => todayObj.getMonth());

  // Selected date on calendar (defaults to today)
  const [selectedDate, setSelectedDate] = useState<Date>(todayObj);

  // Stored daily moods map
  const [dailyMoods, setDailyMoods] = useState<Record<string, DailyMoodRecord>>({});

  // Mood check-in state
  const [todayMood, setTodayMood] = useState<string | null>(null);
  const [fixedMessage, setFixedMessage] = useState<string>("");
  const lastMessageIndicesRef = useRef<Record<string, number>>({});

  // Gemini personalized note
  const [geminiNote, setGeminiNote] = useState<string>("");
  const [isNoteLoading, setIsNoteLoading] = useState<boolean>(false);

  // Phrase offset for "换一句"
  const [phraseOffset, setPhraseOffset] = useState<number>(0);

  // Load from localStorage on mount
  useEffect(() => {
    if (!localStorage.getItem("mellow-onboarded")) setOnboard(true);

    try {
      const raw = localStorage.getItem(DAILY_MOODS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, DailyMoodRecord>;
        setDailyMoods(parsed);
        const todayRecord = parsed[todayKey];
        if (todayRecord?.mood) {
          setTodayMood(todayRecord.mood);
        }
      }
    } catch {
      // ignore
    }
  }, [todayKey]);

  // Update fixed message whenever mood or language changes
  useEffect(() => {
    if (!todayMood) return;
    const list = FIXED_MESSAGES_BY_LANG[language][todayMood] ?? [];
    if (list.length > 0) {
      const idx = lastMessageIndicesRef.current[todayMood] ?? 0;
      setFixedMessage(list[idx % list.length]!);
    }
  }, [todayMood, language]);

  // Handle onboarding completion
  const doneOnboarding = () => {
    localStorage.setItem("mellow-onboarded", "1");
    setOnboard(false);
  };

  // Helper to fetch personalized mood note in the active language
  const fetchMoodNote = useCallback(
    async (
      targetMood: string,
      historyMap: Record<string, DailyMoodRecord>,
      targetLanguage: AppLanguage,
    ) => {
      const recent: Array<{ daysAgo: number; mood: string | null }> = [];
      for (let i = 1; i <= 3; i++) {
        const pastDate = new Date(todayObj);
        pastDate.setDate(todayObj.getDate() - i);
        const pastKey = toDateKey(pastDate);
        const found = historyMap[pastKey]?.mood ?? null;
        recent.push({ daysAgo: i, mood: found });
      }

      // Safety: if 低落 was chosen on 3 consecutive days
      const day1Mood = recent.find((r) => r.daysAgo === 1)?.mood;
      const day2Mood = recent.find((r) => r.daysAgo === 2)?.mood;
      if (targetMood === "低落" && day1Mood === "低落" && day2Mood === "低落") {
        setGeminiNote(computeRuleFallback(targetMood, recent, targetLanguage));
        return;
      }

      const hasEarlier = recent.some((r) => Boolean(r.mood));
      if (!hasEarlier) {
        setGeminiNote("");
        return;
      }

      // Cache key includes language so switching language never returns stale cached text
      const cacheKey = `${todayKey}_${targetMood}_${targetLanguage}`;
      const cachedNote = readMoodNoteCache(localStorage, cacheKey);
      if (cachedNote) {
        setGeminiNote(cachedNote);
        return;
      }

      setIsNoteLoading(true);
      try {
        const res = await fetch("/api/mood-note", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ today: targetMood, recent, language: targetLanguage }),
        });
        if (res.ok) {
          const data = (await res.json()) as Partial<MoodNoteResponse>;
          const finalNote = data.note || computeRuleFallback(targetMood, recent, targetLanguage);
          setGeminiNote(finalNote);

          if (data.source === "ai" && data.fallback === false && data.note) {
            writeMoodNoteCache(localStorage, cacheKey, {
              note: data.note,
              source: "ai",
              fallback: false,
            });
          }
        } else {
          setGeminiNote(computeRuleFallback(targetMood, recent, targetLanguage));
        }
      } catch {
        setGeminiNote(computeRuleFallback(targetMood, recent, targetLanguage));
      } finally {
        setIsNoteLoading(false);
      }
    },
    [todayObj, todayKey],
  );

  // When user selects a mood
  const handleSelectMood = (label: string) => {
    setTodayMood(label);

    const list = FIXED_MESSAGES_BY_LANG[language][label] ?? [];
    if (list.length > 0) {
      const prevIdx = lastMessageIndicesRef.current[label];
      let newIdx = Math.floor(Math.random() * list.length);
      if (prevIdx !== undefined && list.length > 1 && newIdx === prevIdx) {
        newIdx = (newIdx + 1) % list.length;
      }
      lastMessageIndicesRef.current[label] = newIdx;
      setFixedMessage(list[newIdx]!);
    }

    const newRecord: DailyMoodRecord = {
      mood: label,
      timestamp: Date.now(),
    };
    const updatedMap = {
      ...dailyMoods,
      [todayKey]: newRecord,
    };
    setDailyMoods(updatedMap);
    try {
      localStorage.setItem(DAILY_MOODS_KEY, JSON.stringify(updatedMap));
    } catch {
      // ignore
    }

    void fetchMoodNote(label, updatedMap, language);
  };

  // Fetch / update mood note when mood exists or language changes
  useEffect(() => {
    if (todayMood) {
      void fetchMoodNote(todayMood, dailyMoods, language);
    }
  }, [todayMood, language, dailyMoods, fetchMoodNote]);

  // Calendar month days calculation
  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const lastDayOfMonth = new Date(viewYear, viewMonth + 1, 0);
    const daysInMonth = lastDayOfMonth.getDate();
    const startDayIndex = (firstDayOfMonth.getDay() + 6) % 7;

    const days: Array<{
      date: Date;
      dateKey: string;
      isCurrentMonth: boolean;
      isToday: boolean;
      isFuture: boolean;
      moodRecord?: DailyMoodRecord;
    }> = [];

    for (let i = 0; i < startDayIndex; i++) {
      const prevDate = new Date(viewYear, viewMonth, -startDayIndex + i + 1);
      const k = toDateKey(prevDate);
      days.push({
        date: prevDate,
        dateKey: k,
        isCurrentMonth: false,
        isToday: k === todayKey,
        isFuture: prevDate > todayObj,
        moodRecord: dailyMoods[k],
      });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const curDate = new Date(viewYear, viewMonth, day);
      const k = toDateKey(curDate);
      days.push({
        date: curDate,
        dateKey: k,
        isCurrentMonth: true,
        isToday: k === todayKey,
        isFuture: curDate > todayObj,
        moodRecord: dailyMoods[k],
      });
    }

    const totalCells = Math.ceil(days.length / 7) * 7;
    const remaining = totalCells - days.length;
    for (let i = 1; i <= remaining; i++) {
      const nextDate = new Date(viewYear, viewMonth + 1, i);
      const k = toDateKey(nextDate);
      days.push({
        date: nextDate,
        dateKey: k,
        isCurrentMonth: false,
        isToday: k === todayKey,
        isFuture: nextDate > todayObj,
        moodRecord: dailyMoods[k],
      });
    }

    return days;
  }, [viewYear, viewMonth, todayKey, todayObj, dailyMoods]);

  // Selected day details
  const selectedDayKey = useMemo(() => toDateKey(selectedDate), [selectedDate]);
  const isSelectedToday = selectedDayKey === todayKey;
  const selectedDayMood = dailyMoods[selectedDayKey]?.mood;

  const phrases = PHRASES_BY_LANG[language];
  const basePhraseIndex = useMemo(() => {
    return getDayOfYear(selectedDate) % phrases.length;
  }, [selectedDate, phrases.length]);
  const displayedPhraseIndex = (basePhraseIndex + phraseOffset) % phrases.length;
  const currentPhrase = phrases[displayedPhraseIndex];

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const renderMoodActionButton = () => {
    if (!todayMood) return null;
    if (todayMood === "疲惫") {
      return (
        <Button
          variant="outline"
          onClick={() => navigate({ to: "/urge" })}
          className="mt-4 h-10 w-full rounded-2xl border-border bg-background/80 text-xs font-normal text-cocoa transition-all hover:bg-sage-soft active:scale-98"
        >
          {isEn ? "Give yourself a moment to rest" : "给自己一点休息的时间"}
          <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
        </Button>
      );
    }
    if (todayMood === "低落") {
      return (
        <Button
          variant="outline"
          onClick={() => navigate({ to: "/urge" })}
          className="mt-4 h-10 w-full rounded-2xl border-border bg-background/80 text-xs font-normal text-cocoa transition-all hover:bg-sage-soft active:scale-98"
        >
          {isEn ? "Talk with me" : "和我聊聊"}
          <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
        </Button>
      );
    }
    if (todayMood === "焦躁") {
      return (
        <Button
          variant="outline"
          onClick={() => navigate({ to: "/awareness" })}
          className="mt-4 h-10 w-full rounded-2xl border-border bg-background/80 text-xs font-normal text-cocoa transition-all hover:bg-sage-soft active:scale-98"
        >
          {isEn ? "Try a short release practice" : "做一个小练习"}
          <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
        </Button>
      );
    }
    return null;
  };

  const weekdayHeaders = isEn ? WEEKDAY_HEADERS_EN : WEEKDAY_HEADERS_ZH;

  return (
    <AppShell>
      {onboard && <Onboarding onDone={doneOnboarding} />}

      {/* Top Header */}
      <header className="flex items-center justify-between px-6 pt-8">
        <div>
          <p className="font-brand text-2xl text-cocoa">Mellow</p>
          <LeafLine className="w-14 text-sage" />
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-full border border-border bg-card p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setLanguage("zh-CN")}
              className={`rounded-full px-2 py-1 transition-colors ${
                language === "zh-CN"
                  ? "bg-primary text-primary-foreground font-medium"
                  : "text-muted-foreground hover:text-cocoa"
              }`}
            >
              中
            </button>
            <button
              type="button"
              onClick={() => setLanguage("en")}
              className={`rounded-full px-2 py-1 transition-colors ${
                language === "en"
                  ? "bg-primary text-primary-foreground font-medium"
                  : "text-muted-foreground hover:text-cocoa"
              }`}
            >
              EN
            </button>
          </div>
          <Link
            to="/profile"
            aria-label={isEn ? "Settings" : "我的"}
            className="press flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-all hover:border-primary/40 active:scale-95"
          >
            <UserRound className="h-4 w-4" strokeWidth={1.5} />
          </Link>
        </div>
      </header>

      {/* Main Body with bottom padding for navigation bar */}
      <div className="fade-up px-6 pt-10 pb-28">
        {/* 1. Greeting & Mood Check-in Card */}
        <p className="text-sm tracking-[0.2em] text-muted-foreground">{getGreeting(language)}</p>
        <h1 className="mt-2 font-serif text-[1.65rem] leading-[1.5] text-cocoa">
          {isEn ? (
            <>
              How would you like
              <br />
              to care for yourself today?
            </>
          ) : (
            <>
              今天，你想
              <br />
              怎样照顾自己？
            </>
          )}
        </h1>

        <section className="mt-8 rounded-3xl border border-border bg-card p-6 shadow-soft">
          <p className="font-serif text-sm font-medium text-cocoa">
            {isEn ? "Right now, I feel…" : "此刻的心情是…"}
          </p>

          <div className="mt-5 flex justify-between items-end gap-1">
            {moods.map((m) => {
              const isSelected = todayMood === m.label;
              const displayLabel = isEn ? (MOOD_EN_LABELS[m.label] ?? m.label) : m.label;
              return (
                <button
                  key={m.label}
                  type="button"
                  onClick={() => handleSelectMood(m.label)}
                  className={`press flex flex-1 flex-col items-center gap-1.5 rounded-2xl py-2 px-0.5 text-xs transition-all ${
                    isSelected
                      ? "bg-accent text-accent-foreground font-medium shadow-sm ring-1 ring-primary/30"
                      : "text-muted-foreground hover:bg-sage-soft/50 hover:text-cocoa"
                  }`}
                >
                  <MoodCat mood={m.label} isSelected={isSelected} />
                  <span>{displayLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Fixed Message and Personalized Note */}
          {todayMood && (
            <div className="mt-5 border-t border-border/70 pt-4 transition-opacity duration-300 animate-in fade-in">
              <p className="font-serif text-xs leading-relaxed text-cocoa">{fixedMessage}</p>

              {isNoteLoading ? (
                <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-muted-foreground/70">
                  <span className="inline-block h-1.5 w-1.5 animate-ping rounded-full bg-primary" />
                  <span>{isEn ? "Preparing a gentle note for you…" : "正在为你准备轻柔小语…"}</span>
                </div>
              ) : geminiNote ? (
                <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground transition-opacity duration-300 animate-in fade-in">
                  <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-primary/70" />
                  <span>{geminiNote}</span>
                </p>
              ) : null}

              {renderMoodActionButton()}
            </div>
          )}
        </section>

        {/* 2. Daily Calendar */}
        <section className="mt-6 rounded-3xl border border-border bg-card p-5 shadow-soft">
          <div className="flex items-center justify-between px-1">
            <span className="font-serif text-base font-medium text-cocoa">
              {isEn ? `${MONTHS_EN[viewMonth]} ${viewYear}` : `${viewYear}年 ${viewMonth + 1}月`}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label={isEn ? "Previous month" : "上个月"}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-border/70 text-muted-foreground transition-all hover:bg-sage-soft active:scale-95"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label={isEn ? "Next month" : "下个月"}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-border/70 text-muted-foreground transition-all hover:bg-sage-soft active:scale-95"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-7 text-center text-xs text-muted-foreground/80">
            {weekdayHeaders.map((dayLabel, idx) => (
              <span key={`${dayLabel}-${idx}`} className="py-1">
                {dayLabel}
              </span>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-y-1 text-center text-xs">
            {calendarDays.map((cell) => {
              const isSelected = selectedDayKey === cell.dateKey;
              const hasMood = Boolean(cell.moodRecord?.mood);
              const dotColor = cell.moodRecord?.mood
                ? (MOOD_COLORS[cell.moodRecord.mood] ?? "#A8B89A")
                : undefined;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => {
                    setSelectedDate(cell.date);
                    setPhraseOffset(0);
                  }}
                  className={`relative flex flex-col items-center justify-center rounded-xl py-1.5 transition-all ${
                    !cell.isCurrentMonth
                      ? "text-muted-foreground/30"
                      : cell.isFuture
                        ? "text-muted-foreground/60"
                        : "text-cocoa"
                  } ${cell.isToday ? "ring-1 ring-primary/80 font-medium" : ""} ${
                    isSelected
                      ? "bg-accent text-accent-foreground font-semibold"
                      : "hover:bg-sage-soft/40"
                  }`}
                >
                  <span className="leading-tight">{cell.date.getDate()}</span>
                  <span className="mt-0.5 h-1.5 w-1.5 flex items-center justify-center">
                    {hasMood && dotColor && (
                      <span
                        className="inline-block h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: dotColor }}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-3 border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
            {Object.entries(MOOD_COLORS).map(([label, color]) => (
              <span key={label} className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span>{isEn ? (MOOD_EN_LABELS[label] ?? label) : label}</span>
              </span>
            ))}
          </div>
        </section>

        {/* 3. "今日释放小语" card for the selected day */}
        <section className="mt-6 rounded-3xl border border-border bg-card p-5 shadow-soft">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-serif text-sm font-medium text-cocoa">
                {formatDisplayDate(selectedDate, language)}
              </span>
              {selectedDayMood && (
                <span className="rounded-full bg-sage-soft px-2 py-0.5 text-[11px] text-accent-foreground">
                  {isEn
                    ? `${isSelectedToday ? "Today" : "That day"}: ${MOOD_EN_LABELS[selectedDayMood] ?? selectedDayMood}`
                    : `${isSelectedToday ? "今天" : "那天"}的心情：${selectedDayMood}`}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setPhraseOffset((prev) => prev + 1)}
              className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-cocoa transition-colors"
            >
              <RefreshCw className="h-3 w-3" />
              <span>{isEn ? "Another note" : "换一句"}</span>
            </button>
          </div>

          <div className="mt-4 rounded-2xl bg-background/60 p-4 border border-border/40 transition-opacity duration-300">
            <p className="font-serif text-sm leading-relaxed text-cocoa">
              {isEn ? `“${currentPhrase}”` : `“${currentPhrase}”`}
            </p>
          </div>

          <Button
            variant="outline"
            onClick={() => navigate({ to: "/awareness" })}
            className="mt-4 h-11 w-full rounded-2xl border-border bg-background/80 text-xs font-normal text-cocoa hover:bg-sage-soft active:scale-98 transition-all"
          >
            {isEn ? "Try a short release practice" : "做一个小练习"}
            <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Button>
        </section>

        {/* Footer Line */}
        <footer className="mt-10 text-center">
          <p className="mx-auto max-w-xs text-xs text-muted-foreground leading-[1.7]">
            {isEn
              ? "I'm an AI companion. If you need deeper or professional care, please reach out to someone you trust or your local crisis support hotline."
              : "我是 AI 陪伴。如果你有更专业的需求，请及时联系身边信任的人，或当地的专业心理援助热线。"}
          </p>
        </footer>
      </div>
    </AppShell>
  );
}
