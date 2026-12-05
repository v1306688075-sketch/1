import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useEffect, useRef, useCallback } from "react";
import {
  Feather,
  Wind,
  Heart,
  RefreshCw,
  Sparkles,
  ShieldAlert,
  Check,
  Eye,
  Hand,
  Volume2,
  Coffee,
  Smile,
  Home,
} from "lucide-react";
import { AppShell } from "@/components/mellow/AppShell";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { addJourneyEntry, addReleaseSession } from "@/lib/store";
import { STAGE_FALLBACK_TEXT_BY_LANG } from "@/shared/fallback";
import type { ReleaseStepStreamEvent } from "@/shared/response-types";
import { useLanguage, type AppLanguage } from "@/lib/language";

export const Route = createFileRoute("/awareness")({
  head: () => ({
    meta: [
      { title: "情绪释放 · Mellow" },
      {
        name: "description",
        content: "两到三分钟温柔释放练习，跟随身体节奏，允许情绪存在并放下对抗。",
      },
      { property: "og:title", content: "情绪释放 · Mellow" },
      { property: "og:description", content: "两到三分钟温柔释放练习。" },
    ],
  }),
  component: ReleasePracticePage,
});

const FEELING_CHIPS_BY_LANG: Record<AppLanguage, string[]> = {
  "zh-CN": ["紧张", "空", "烦", "累", "委屈", "无聊", "说不清"],
  en: ["Tense", "Empty", "Irritated", "Tired", "Hurt", "Bored", "Hard to name"],
};

const BODY_LOCATION_CHIPS_BY_LANG: Record<AppLanguage, string[]> = {
  "zh-CN": ["胸口", "喉咙", "胃", "肩膀", "头", "别处", "感觉不到"],
  en: ["Chest", "Throat", "Stomach", "Shoulders", "Head", "Elsewhere", "Can't feel it"],
};

const BODY_TEXTURE_CHIPS_BY_LANG: Record<AppLanguage, string[]> = {
  "zh-CN": ["紧", "沉", "热", "空", "堵"],
  en: ["Tight", "Heavy", "Warm", "Hollow", "Blocked"],
};

const GROUNDING_SENSES_BY_LANG: Record<
  AppLanguage,
  Array<{ step: number; title: string; icon: typeof Eye; instruction: string; hint: string }>
> = {
  "zh-CN": [
    {
      step: 5,
      title: "看",
      icon: Eye,
      instruction: "环顾四周，找到 5 样你眼前能看到的东西。",
      hint: "例如：桌上的水杯、窗外的绿树、墙面的阴影、书本的一角、自己的手指。",
    },
    {
      step: 4,
      title: "触",
      icon: Hand,
      instruction: "摸摸身边，感受 4 样你能触碰到的物体质感。",
      hint: "例如：衣服的棉麻纹理、椅垫的柔软、桌面的凉意、手机屏幕的光滑。",
    },
    {
      step: 3,
      title: "听",
      icon: Volume2,
      instruction: "闭上眼睛听一听，分辨 3 种身边的声音。",
      hint: "例如：微弱的风声、远处的车流、电器的嗡嗡声，或是自己的呼吸声。",
    },
    {
      step: 2,
      title: "嗅",
      icon: Wind,
      instruction: "注意呼吸，闻一闻 2 种空气里的气味。",
      hint: "例如：淡淡的茶香、房间里熟悉的空气味道，或是纸张的清香。",
    },
    {
      step: 1,
      title: "尝",
      icon: Coffee,
      instruction: "体会口腔，感受 1 种味道或舌头的温热感。",
      hint: "例如：嘴里的余味、吞咽口水时的温润，或者抿一小口水。",
    },
  ],
  en: [
    {
      step: 5,
      title: "See",
      icon: Eye,
      instruction: "Look gently around you and notice 5 things you can see.",
      hint: "For example: a cup on the desk, light on the wall, a leaf outside, your own hands.",
    },
    {
      step: 4,
      title: "Touch",
      icon: Hand,
      instruction: "Reach out lightly and notice 4 textures you can feel.",
      hint: "For example: the fabric of your sleeve, a cool tabletop, a soft cushion, your phone.",
    },
    {
      step: 3,
      title: "Hear",
      icon: Volume2,
      instruction: "Rest your eyes for a moment and listen for 3 sounds nearby.",
      hint: "For example: gentle wind, distant traffic, a quiet hum, or your own breathing.",
    },
    {
      step: 2,
      title: "Smell",
      icon: Wind,
      instruction: "Take a soft breath in and notice 2 scents in the air.",
      hint: "For example: warm tea, fresh air, clean linen, or the familiar scent of the room.",
    },
    {
      step: 1,
      title: "Taste",
      icon: Coffee,
      instruction: "Notice 1 taste or gentle sensation inside your mouth.",
      hint: "For example: a lingering flavor, taking a slow sip of water, or simple warmth.",
    },
  ],
};

const CLOSE_CARE_OPTIONS_BY_LANG: Record<
  AppLanguage,
  Array<{ id: string; icon: string; label: string }>
> = {
  "zh-CN": [
    { id: "water", icon: "💧", label: "喝杯温水或站起来走走" },
    { id: "journal", icon: "✍️", label: "写下今天的感受" },
    { id: "music", icon: "🎵", label: "听一段安静的音乐" },
    { id: "rest", icon: "🛋️", label: "就在这里休息一会儿" },
  ],
  en: [
    { id: "water", icon: "💧", label: "Sip some warm water or take a slow stretch" },
    { id: "journal", icon: "✍️", label: "Jot down how today feels" },
    { id: "music", icon: "🎵", label: "Listen to something calm" },
    { id: "rest", icon: "🛋️", label: "Simply rest right here for a bit" },
  ],
};

interface ReleaseState {
  stage: number;
  round: number;
  feelingName: string;
  customFeeling: string;
  bodyLocation: string;
  bodyTexture: string;
  startIntensity: number | null;
  currentIntensity: number | null;
  history: Array<{ stage: number; message: string }>;
}

const INITIAL_STATE: ReleaseState = {
  stage: 0,
  round: 1,
  feelingName: "",
  customFeeling: "",
  bodyLocation: "",
  bodyTexture: "",
  startIntensity: null,
  currentIntensity: null,
  history: [],
};

const CRISIS_MESSAGES: Record<AppLanguage, string> = {
  "zh-CN":
    "我听到你现在很痛苦，谢谢你愿意停下来。你的安全比什么都重要。请现在联系身边你信任的人，或拨打当地心理援助热线或急救电话。我只是 AI 陪伴，不能替代专业帮助，但我会一直在这儿。",
  en: "I hear how heavy things feel right now, and thank you for pausing. Your safety matters most. Please reach out right now to someone you trust, or contact your local crisis hotline or emergency services. I'm an AI companion and can't replace professional care, but I'm right here.",
};

function ReleasePracticePage() {
  const navigate = useNavigate();
  const { language, isEn } = useLanguage();
  const [state, setState] = useState<ReleaseState>(INITIAL_STATE);
  const [geminiMessage, setGeminiMessage] = useState<string>("");
  const [isStreaming, setIsStreaming] = useState<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Stage 1 breathing cycle
  const [breathPhase, setBreathPhase] = useState<"inhale" | "hold" | "exhale">("inhale");
  const [breathCycle, setBreathCycle] = useState<number>(1);
  const [breathSeconds, setBreathSeconds] = useState<number>(4);

  // Stage 4 resistance sub-state
  const [showResistanceModal, setShowResistanceModal] = useState<boolean>(false);

  // Stage 5 sub-steps
  const [subStep5, setSubStep5] = useState<"5a" | "5b" | "5c" | "breath_pause">("5a");
  const [subStep5Choice, setSubStep5Choice] = useState<string>("");

  // Stage 7 grounding sub-index
  const [groundingIndex, setGroundingIndex] = useState<number>(0);

  // Stage 9 chosen care option
  const closeCareOptions = CLOSE_CARE_OPTIONS_BY_LANG[language];
  const [selectedCareId, setSelectedCareId] = useState<string>("water");
  const [savedToJourney, setSavedToJourney] = useState<boolean>(false);

  const selectedCareLabel =
    closeCareOptions.find((o) => o.id === selectedCareId)?.label ?? closeCareOptions[0]!.label;

  // Stream Gemini message for current stage using active language
  const fetchStageMessage = useCallback(
    async (
      targetStage: number,
      currentState: ReleaseState,
      lastUserInput = "",
      targetLang: AppLanguage = language,
    ) => {
      if (targetStage === 0 || targetStage === 8) {
        setGeminiMessage("");
        return;
      }

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsStreaming(true);
      setGeminiMessage("");

      const stageFallbacks = STAGE_FALLBACK_TEXT_BY_LANG[targetLang];
      const fallback =
        stageFallbacks[targetStage] ??
        (targetLang === "en"
          ? "Let's take this slowly. Allow the feeling to be here at your own pace."
          : "好，我们慢慢来。允许当下的感觉在这里，跟随你的节奏就好。");

      try {
        const res = await fetch("/api/release-step", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            stage: targetStage,
            round: currentState.round,
            feelingName: currentState.feelingName || currentState.customFeeling,
            bodyLocation: currentState.bodyLocation
              ? `${currentState.bodyLocation}${currentState.bodyTexture ? ` (${currentState.bodyTexture})` : ""}`
              : "",
            startIntensity: currentState.startIntensity,
            currentIntensity: currentState.currentIntensity,
            lastUserInput,
            language: targetLang,
          }),
        });

        if (!res.ok) {
          setGeminiMessage(fallback);
          setIsStreaming(false);
          return;
        }

        const reader = res.body?.getReader();
        if (!reader) {
          setGeminiMessage(fallback);
          setIsStreaming(false);
          return;
        }

        const decoder = new TextDecoder();
        let accumulated = "";
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const payloadStr = trimmed.replace(/^data:\s*/, "");
            try {
              const frame = JSON.parse(payloadStr) as ReleaseStepStreamEvent;
              if (frame.type === "crisis" || (frame.type === "done" && frame.crisis)) {
                setState((prev) => ({ ...prev, stage: 8 }));
                setIsStreaming(false);
                return;
              }
              if (frame.type === "delta" && frame.text) {
                accumulated += frame.text;
                setGeminiMessage(accumulated);
              }
            } catch {
              // ignore chunk parse errors
            }
          }
        }

        if (!accumulated.trim()) {
          setGeminiMessage(fallback);
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setGeminiMessage(fallback);
      } finally {
        setIsStreaming(false);
      }
    },
    [language],
  );

  const goToStage = useCallback(
    (newStage: number, lastAction = "") => {
      setState((prev) => {
        const next = { ...prev, stage: newStage };
        setTimeout(() => {
          void fetchStageMessage(newStage, next, lastAction, language);
        }, 50);
        return next;
      });
    },
    [fetchStageMessage, language],
  );

  // Re-fetch current stage prompt if user switches language mid-practice
  const prevLangRef = useRef<AppLanguage>(language);
  useEffect(() => {
    if (prevLangRef.current !== language) {
      prevLangRef.current = language;
      if (state.stage !== 0 && state.stage !== 8) {
        void fetchStageMessage(state.stage, state, "", language);
      }
    }
  }, [language, state, fetchStageMessage]);

  // Breathing animation timer for Stage 1
  useEffect(() => {
    if (state.stage !== 1) return;

    const interval = setInterval(() => {
      setBreathSeconds((prevSec) => {
        if (prevSec > 1) return prevSec - 1;

        if (breathPhase === "inhale") {
          setBreathPhase("hold");
          return 2;
        } else if (breathPhase === "hold") {
          setBreathPhase("exhale");
          return 6;
        } else {
          setBreathCycle((c) => Math.min(3, c + 1));
          setBreathPhase("inhale");
          return 4;
        }
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [state.stage, breathPhase]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleSaveJourney = () => {
    const feeling =
      state.feelingName || state.customFeeling || (isEn ? "an inner feeling" : "内心的感觉");
    const location = state.bodyLocation
      ? `${state.bodyLocation}${state.bodyTexture ? ` (${state.bodyTexture})` : ""}`
      : isEn
        ? "somewhere in the body"
        : "身体某个位置";
    const startNum =
      state.startIntensity !== null ? `${state.startIntensity}/10` : isEn ? "N/A" : "未测";
    const endNum =
      state.currentIntensity !== null ? `${state.currentIntensity}/10` : isEn ? "N/A" : "未测";

    addJourneyEntry({
      mood: "🌿",
      moodLabel: isEn ? "Release Practice" : "释放练习",
      type: "觉察练习",
      text: isEn
        ? `Noticed [${feeling}] in [${location}]. Intensity shifted from ${startNum} to ${endNum}. Next care choice: ${selectedCareLabel}.`
        : `觉察到了【${feeling}】，位于【${location}】。强度从 ${startNum} 变为 ${endNum}。接下来选择：${selectedCareLabel}。完成了温柔的自我陪伴，允许情绪在这里。`,
    });

    addReleaseSession({
      feelingName: feeling,
      bodyLocation: location,
      startIntensity: state.startIntensity,
      currentIntensity: state.currentIntensity,
      careChoice: selectedCareLabel,
    });

    setSavedToJourney(true);
    setTimeout(() => {
      navigate({ to: "/journey" });
    }, 800);
  };

  const getProgressLabel = () => {
    if (state.stage === 0) return null;
    if (state.stage >= 1 && state.stage <= 6) {
      return isEn ? `Step ${state.stage} of 6` : `第 ${state.stage} 步 / 共 6 步`;
    }
    if (state.stage === 7) return isEn ? "5-4-3-2-1 Grounding" : "五感着陆 · 回到当下";
    if (state.stage === 8) return isEn ? "Safety Care" : "安全守护";
    if (state.stage === 9) return isEn ? "Completed" : "练习完成";
    return null;
  };

  const progressLabel = getProgressLabel();
  const feelingChips = FEELING_CHIPS_BY_LANG[language];
  const bodyLocationChips = BODY_LOCATION_CHIPS_BY_LANG[language];
  const bodyTextureChips = BODY_TEXTURE_CHIPS_BY_LANG[language];
  const groundingSenses = GROUNDING_SENSES_BY_LANG[language];
  const cantFeelLabel = isEn ? "Can't feel it" : "感觉不到";

  return (
    <AppShell>
      <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-md flex-col justify-between px-5 py-6">
        <div>
          {/* Top Header */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sage-soft text-accent-foreground">
                <Feather className="h-4 w-4" />
              </span>
              <div>
                <h1 className="font-serif text-lg font-medium text-cocoa">
                  {isEn ? "Emotional Release" : "情绪释放"}
                </h1>
                {progressLabel && (
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                    <span>{progressLabel}</span>
                  </div>
                )}
              </div>
            </div>

            {state.stage !== 8 && (
              <button
                type="button"
                onClick={() => goToStage(8, isEn ? "User asked to pause" : "用户主动申请停下")}
                className="flex items-center gap-1 rounded-full border border-border/80 bg-card px-3 py-1.5 text-xs text-muted-foreground transition-all hover:bg-destructive/10 hover:text-destructive active:scale-95"
              >
                <ShieldAlert className="h-3.5 w-3.5 text-destructive/80" />
                <span>{isEn ? "I need to stop" : "我需要停下"}</span>
              </button>
            )}
          </div>

          {/* Gemini Warm Message Bubble */}
          {state.stage !== 0 && state.stage !== 8 && (
            <div className="mt-5 animate-in fade-in duration-300">
              <div className="relative rounded-3xl border border-primary/20 bg-card p-5 shadow-soft">
                <div className="mb-2 flex items-center justify-between text-xs text-primary/80">
                  <div className="flex items-center gap-1.5 font-medium">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{isEn ? "Mellow Companion" : "Mellow 陪伴者"}</span>
                  </div>
                  {isStreaming && (
                    <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <span className="inline-block h-1.5 w-1.5 animate-ping rounded-full bg-primary" />
                      {isEn ? "Listening gently…" : "轻声细语中…"}
                    </span>
                  )}
                </div>

                <p className="font-serif text-sm leading-relaxed text-cocoa sm:text-base">
                  {geminiMessage ||
                    STAGE_FALLBACK_TEXT_BY_LANG[language][state.stage] ||
                    (isEn ? "I'm right here, at your own pace." : "我在这儿，跟随你的节奏就好。")}
                </p>
              </div>
            </div>
          )}

          {/* Stage Controls */}
          <main className="mt-6 transition-all duration-300">
            {/* STAGE 0: Intro */}
            {state.stage === 0 && (
              <div className="animate-in fade-in duration-300">
                <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-soft">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-sage-soft text-accent-foreground">
                    <Feather className="h-8 w-8 text-primary" />
                  </div>

                  <h2 className="mt-4 font-serif text-xl font-medium text-cocoa">
                    {isEn ? "Release Practice" : "释放练习"}
                  </h2>

                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    {isEn
                      ? "Would you like to try a short two-to-three-minute practice? You can stop anytime if you'd prefer."
                      : "要不要一起做一个小练习？大概两三分钟，不想做随时可以停。"}
                  </p>

                  <div className="mt-8 flex flex-col gap-3">
                    <Button
                      onClick={() => {
                        setState((prev) => ({ ...prev, stage: 1 }));
                        setBreathCycle(1);
                        setBreathPhase("inhale");
                        setBreathSeconds(4);
                        void fetchStageMessage(
                          1,
                          { ...state, stage: 1 },
                          isEn ? "Start practice" : "开始练习",
                          language,
                        );
                      }}
                      className="h-12 w-full rounded-2xl bg-primary text-base font-normal text-primary-foreground shadow-soft transition-all hover:bg-primary/90 active:scale-98"
                    >
                      {isEn ? "Begin" : "开始练习"}
                    </Button>

                    <Button
                      variant="outline"
                      onClick={() => navigate({ to: "/urge" })}
                      className="h-12 w-full rounded-2xl border-border bg-background/50 text-base font-normal text-cocoa transition-all hover:bg-card active:scale-98"
                    >
                      {isEn ? "I just want to talk" : "我只想说说话"}
                    </Button>
                  </div>
                </div>

                <div className="mt-6 rounded-2xl border border-border/60 bg-card/70 p-4 text-xs text-muted-foreground">
                  <p className="leading-relaxed">
                    🌿{" "}
                    {isEn
                      ? "This practice isn't about forcing an urge away or stopping you from eating—it's about letting sensations sit with a little less struggle."
                      : "练习目标不是强迫冲动消失，也不是阻止你进食；而是学习温柔地与身体感觉共处，放下一点点对抗。"}
                  </p>
                </div>
              </div>
            )}

            {/* STAGE 1: Breathe */}
            {state.stage === 1 && (
              <div className="flex flex-col items-center text-center animate-in fade-in duration-300">
                <div className="mt-4 text-xs text-muted-foreground">
                  {isEn ? `Breath ${breathCycle} of 3` : `第 ${breathCycle} / 3 次循环呼吸`}
                </div>

                <div className="relative my-8 flex h-52 w-52 items-center justify-center">
                  <div
                    className={`absolute inset-0 rounded-full bg-primary/10 transition-transform duration-1000 ease-in-out ${
                      breathPhase === "inhale"
                        ? "scale-100 opacity-80"
                        : breathPhase === "hold"
                          ? "scale-95 opacity-90"
                          : "scale-75 opacity-40"
                    }`}
                  />

                  <div
                    className={`flex h-36 w-36 flex-col items-center justify-center rounded-full bg-card shadow-soft border border-primary/30 transition-transform duration-1000 ease-in-out ${
                      breathPhase === "inhale"
                        ? "scale-105"
                        : breathPhase === "hold"
                          ? "scale-100 ring-2 ring-primary/40"
                          : "scale-90"
                    }`}
                  >
                    <span className="font-serif text-lg font-medium text-cocoa">
                      {breathPhase === "inhale" && (isEn ? "Breathe in" : "慢慢吸气")}
                      {breathPhase === "hold" && (isEn ? "Hold gently" : "屏息感受")}
                      {breathPhase === "exhale" && (isEn ? "Breathe out" : "缓缓呼气")}
                    </span>
                    <span className="mt-1 font-mono text-2xl text-primary">{breathSeconds}s</span>
                  </div>
                </div>

                <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
                  {isEn
                    ? "Follow the circle at your own pace, noticing the air in your chest. You're doing great."
                    : "跟着圆圈的节奏，感受空气流过喉咙与胸口。你做得很棒。"}
                </p>

                <div className="mt-8 w-full">
                  <Button
                    onClick={() =>
                      goToStage(2, isEn ? "Finished three breaths" : "我做完了三次呼吸")
                    }
                    className="h-12 w-full rounded-2xl bg-primary text-base font-normal text-primary-foreground shadow-soft transition-all hover:bg-primary/90 active:scale-98"
                  >
                    {isEn ? "I'm done" : "我做完了"}
                  </Button>
                </div>
              </div>
            )}

            {/* STAGE 2: Name the feeling + Intensity */}
            {state.stage === 2 && (
              <div className="animate-in fade-in duration-300">
                <div className="rounded-3xl border border-border bg-card p-5 shadow-soft">
                  <label className="block font-serif text-sm font-medium text-cocoa">
                    {isEn
                      ? "1. What word feels closest to this feeling?"
                      : "1. 此刻这股感觉，叫什么名字？"}
                  </label>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {feelingChips.map((chip) => {
                      const isSelected = state.feelingName === chip;
                      return (
                        <button
                          key={chip}
                          type="button"
                          onClick={() =>
                            setState((prev) => ({
                              ...prev,
                              feelingName: isSelected ? "" : chip,
                              customFeeling: "",
                            }))
                          }
                          className={`rounded-full px-3.5 py-1.5 text-xs transition-all active:scale-95 ${
                            isSelected
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "border border-border bg-background/80 text-cocoa hover:bg-sage-soft"
                          }`}
                        >
                          {chip}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3">
                    <input
                      type="text"
                      placeholder={
                        isEn ? "Or describe it in your own words…" : "或者用你自己的词形容…"
                      }
                      value={state.customFeeling}
                      maxLength={40}
                      onChange={(e) =>
                        setState((prev) => ({
                          ...prev,
                          customFeeling: e.target.value,
                          feelingName: "",
                        }))
                      }
                      className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-cocoa placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                    />
                  </div>

                  <div className="mt-6 border-t border-border/60 pt-5">
                    <div className="flex items-center justify-between">
                      <label className="font-serif text-sm font-medium text-cocoa">
                        {isEn ? "2. How strong does it feel?" : "2. 强度大概在几分？"}
                      </label>
                      <span className="font-mono text-base font-medium text-primary">
                        {state.startIntensity ?? 5} / 10
                      </span>
                    </div>

                    <div className="mt-4 px-1">
                      <Slider
                        defaultValue={[state.startIntensity ?? 5]}
                        value={[state.startIntensity ?? 5]}
                        min={0}
                        max={10}
                        step={1}
                        onValueChange={(vals) => {
                          const val = vals[0];
                          setState((prev) => ({
                            ...prev,
                            startIntensity: val,
                            currentIntensity: val,
                          }));
                        }}
                      />
                    </div>

                    <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
                      <span>{isEn ? "0 (barely there)" : "0（几乎没有）"}</span>
                      <span>{isEn ? "5 (moderate)" : "5（中等）"}</span>
                      <span>{isEn ? "10 (very intense)" : "10（极其强烈）"}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-6">
                  <Button
                    onClick={() => {
                      const finalFeeling =
                        state.feelingName ||
                        state.customFeeling ||
                        (isEn ? "hard to describe" : "说不清的感觉");
                      const intensity = state.startIntensity ?? 5;
                      setState((prev) => ({
                        ...prev,
                        feelingName: finalFeeling,
                        startIntensity: intensity,
                        currentIntensity: intensity,
                      }));

                      if (intensity >= 9) {
                        setGroundingIndex(0);
                        goToStage(
                          7,
                          isEn
                            ? `Intensity is ${intensity}/10, switching to grounding`
                            : `感觉很强，打分为 ${intensity}，需要着陆`,
                        );
                      } else {
                        goToStage(
                          3,
                          isEn
                            ? `Feeling is ${finalFeeling}, intensity ${intensity}`
                            : `感觉是${finalFeeling}，强度为 ${intensity}`,
                        );
                      }
                    }}
                    className="h-12 w-full rounded-2xl bg-primary text-base font-normal text-primary-foreground shadow-soft transition-all hover:bg-primary/90 active:scale-98"
                  >
                    {isEn ? "Next" : "下一步"}
                  </Button>
                </div>
              </div>
            )}

            {/* STAGE 3: Body location */}
            {state.stage === 3 && (
              <div className="animate-in fade-in duration-300">
                <div className="rounded-3xl border border-border bg-card p-5 shadow-soft">
                  <label className="block font-serif text-sm font-medium text-cocoa">
                    {isEn
                      ? "Where in your body do you notice it?"
                      : "你能感觉到它在身体的哪个位置吗？"}
                  </label>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {bodyLocationChips.map((loc) => {
                      const isSelected = state.bodyLocation === loc;
                      return (
                        <button
                          key={loc}
                          type="button"
                          onClick={() => {
                            if (loc === cantFeelLabel) {
                              setState((prev) => ({
                                ...prev,
                                bodyLocation: cantFeelLabel,
                                bodyTexture: "",
                              }));
                            } else {
                              setState((prev) => ({
                                ...prev,
                                bodyLocation: isSelected ? "" : loc,
                              }));
                            }
                          }}
                          className={`rounded-full px-3.5 py-1.5 text-xs transition-all active:scale-95 ${
                            isSelected
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "border border-border bg-background/80 text-cocoa hover:bg-sage-soft"
                          }`}
                        >
                          {loc}
                        </button>
                      );
                    })}
                  </div>

                  {state.bodyLocation !== cantFeelLabel && (
                    <div className="mt-5 border-t border-border/60 pt-4">
                      <label className="block font-serif text-sm font-medium text-cocoa">
                        {isEn ? "What texture does it have?" : "那是一种什么样的质感？"}
                      </label>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {bodyTextureChips.map((tex) => {
                          const isSelected = state.bodyTexture === tex;
                          return (
                            <button
                              key={tex}
                              type="button"
                              onClick={() =>
                                setState((prev) => ({
                                  ...prev,
                                  bodyTexture: isSelected ? "" : tex,
                                }))
                              }
                              className={`rounded-full px-3.5 py-1.5 text-xs transition-all active:scale-95 ${
                                isSelected
                                  ? "bg-accent text-accent-foreground font-medium border border-primary/30"
                                  : "border border-border bg-background/80 text-cocoa hover:bg-sage-soft"
                              }`}
                            >
                              {tex}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {state.bodyLocation === cantFeelLabel && (
                    <div className="mt-4 rounded-xl bg-sage-soft/60 p-3 text-xs text-muted-foreground">
                      {isEn
                        ? "Not feeling it in your body is completely okay—we can move straight to the next step."
                        : "感觉不到也完全没有关系。有时身体还在自我保护中，我们直接进入下一步即可。"}
                    </div>
                  )}
                </div>

                <div className="mt-6">
                  <Button
                    onClick={() => {
                      const loc = state.bodyLocation || (isEn ? "my body" : "身体里");
                      const tex = state.bodyTexture ? ` (${state.bodyTexture})` : "";
                      goToStage(4, isEn ? `Located in ${loc}${tex}` : `位置在${loc}${tex}`);
                    }}
                    className="h-12 w-full rounded-2xl bg-primary text-base font-normal text-primary-foreground shadow-soft transition-all hover:bg-primary/90 active:scale-98"
                  >
                    {isEn ? "Next" : "下一步"}
                  </Button>
                </div>
              </div>
            )}

            {/* STAGE 4: Allow */}
            {state.stage === 4 && (
              <div className="animate-in fade-in duration-300">
                <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-soft">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-sage-soft text-primary">
                    <Heart className="h-6 w-6" />
                  </span>

                  <h3 className="mt-4 font-serif text-lg font-medium text-cocoa">
                    {isEn
                      ? "Could you let this feeling simply sit here for a moment?"
                      : "能不能允许它在这里待一会儿？"}
                  </h3>

                  <p className="mt-2 text-xs text-muted-foreground">
                    {isEn
                      ? "Not pushing it away or wrestling with it—like watching a cloud drift across the sky."
                      : "我们不赶它走，也不和它角力，就像看着一片浮云停在天空里。"}
                  </p>

                  {!showResistanceModal ? (
                    <div className="mt-6 flex flex-col gap-2.5">
                      <Button
                        onClick={() => {
                          setSubStep5("5a");
                          goToStage(5, isEn ? "Yes, I can allow it" : "我可以允许它在这儿待一会儿");
                        }}
                        className="h-11 w-full rounded-2xl bg-primary text-sm font-normal text-primary-foreground shadow-soft transition-all hover:bg-primary/90"
                      >
                        {isEn ? "Yes" : "可以"}
                      </Button>

                      <Button
                        variant="outline"
                        onClick={() => {
                          setSubStep5("5a");
                          goToStage(5, isEn ? "A little bit" : "可以允许一点点");
                        }}
                        className="h-11 w-full rounded-2xl border-border bg-background text-sm font-normal text-cocoa hover:bg-sage-soft"
                      >
                        {isEn ? "A little bit" : "一点点"}
                      </Button>

                      <button
                        type="button"
                        onClick={() => setShowResistanceModal(true)}
                        className="h-11 w-full rounded-2xl border border-border/80 bg-background/50 text-sm text-muted-foreground hover:bg-background"
                      >
                        {isEn ? "Not really" : "不能"}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-6 rounded-2xl border border-primary/20 bg-sage-soft/40 p-4 text-left animate-in fade-in">
                      <p className="text-xs leading-relaxed text-cocoa">
                        {isEn
                          ? "That's completely okay—resistance is very normal."
                          : "没关系，有抗拒也很正常。"}
                        <br />
                        <span className="font-medium text-primary">
                          {isEn
                            ? "Could you allow yourself to simply have that resistance?"
                            : "那能不能允许自己“有抗拒”这件事？"}
                        </span>
                      </p>

                      <div className="mt-4 flex flex-col gap-2">
                        <Button
                          onClick={() => {
                            setShowResistanceModal(false);
                            setSubStep5("5a");
                            goToStage(
                              5,
                              isEn ? "I'll allow having resistance" : "我试着允许自己有抗拒",
                            );
                          }}
                          className="h-10 w-full rounded-xl bg-primary text-xs font-normal text-primary-foreground"
                        >
                          {isEn ? "Okay, I can allow the resistance" : "好，我试试允许有抗拒"}
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => {
                            setShowResistanceModal(false);
                            setSubStep5("5a");
                            goToStage(
                              5,
                              isEn ? "Still feels hard, continuing" : "还是觉得难，但继续往前走",
                            );
                          }}
                          className="h-9 w-full rounded-xl text-xs text-muted-foreground"
                        >
                          {isEn ? "Still hard, let's continue" : "依然有些抗拒，我们继续"}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STAGE 5: Soften the grip */}
            {state.stage === 5 && (
              <div className="animate-in fade-in duration-300">
                <div className="rounded-3xl border border-border bg-card p-6 shadow-soft text-center">
                  <div className="mb-2 text-xs text-muted-foreground">
                    {isEn ? `Round ${state.round} of 3` : `释放轮回：第 ${state.round} / 3 轮`}
                  </div>

                  {subStep5 === "5a" && (
                    <div className="animate-in fade-in">
                      <h3 className="font-serif text-lg font-medium text-cocoa">
                        {isEn
                          ? "Could you let go of just a tiny bit of the effort spent fighting it?"
                          : "愿不愿意放下一点点对抗它的力气？"}
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {isEn
                          ? "Even a fraction is enough, no pressure."
                          : "哪怕只是一点点，不用勉强。"}
                      </p>

                      <div className="mt-6 flex flex-col gap-2.5">
                        <Button
                          onClick={() => {
                            setSubStep5Choice("yes");
                            setSubStep5("5b");
                          }}
                          className="h-11 w-full rounded-2xl bg-primary text-sm font-normal text-primary-foreground"
                        >
                          {isEn ? "Yes" : "愿意"}
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setSubStep5Choice("unsure");
                            setSubStep5("5b");
                          }}
                          className="h-11 w-full rounded-2xl border-border bg-background text-sm font-normal text-cocoa"
                        >
                          {isEn ? "Not sure" : "不确定"}
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => {
                            setSubStep5Choice("no");
                            setSubStep5("5b");
                          }}
                          className="h-11 w-full rounded-2xl border border-border/60 text-sm font-normal text-muted-foreground"
                        >
                          {isEn ? "No" : "不愿意"}
                        </Button>
                      </div>
                    </div>
                  )}

                  {subStep5 === "5b" && (
                    <div className="animate-in fade-in">
                      <h3 className="font-serif text-lg font-medium text-cocoa">
                        {isEn ? "Would you?" : "你愿意吗？"}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                        {subStep5Choice === "no" || subStep5Choice === "unsure"
                          ? isEn
                            ? "Saying no is completely okay too—we won't force anything. Being honest with yourself right now is already kind."
                            : "不愿意也可以，我们不勉强。此刻诚实面对自己，就已经非常温柔。"
                          : isEn
                            ? "Simply follow whatever small loosening feels genuine."
                            : "跟随内心最真实的松弛，哪怕只是一丝松动。"}
                      </p>

                      <div className="mt-6 flex flex-col gap-2.5">
                        <Button
                          onClick={() => setSubStep5("5c")}
                          className="h-11 w-full rounded-2xl bg-primary text-sm font-normal text-primary-foreground"
                        >
                          {subStep5Choice === "no"
                            ? isEn
                              ? "Okay, continue"
                              : "好的，继续"
                            : isEn
                              ? "Yes, I would"
                              : "是的，我愿意"}
                        </Button>
                      </div>
                    </div>
                  )}

                  {subStep5 === "5c" && (
                    <div className="animate-in fade-in">
                      <h3 className="font-serif text-lg font-medium text-cocoa">
                        {isEn ? "When?" : "什么时候？"}
                      </h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {isEn
                          ? "Now or later—either choice belongs completely to you."
                          : "不管是现在还是以后，每一个选择都是你的自由。"}
                      </p>

                      <div className="mt-6 flex flex-col gap-2.5">
                        <Button
                          onClick={() => setSubStep5("breath_pause")}
                          className="h-11 w-full rounded-2xl bg-primary text-sm font-normal text-primary-foreground"
                        >
                          {isEn ? "Now" : "现在"}
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => setSubStep5("breath_pause")}
                          className="h-11 w-full rounded-2xl border-border bg-background text-sm font-normal text-cocoa"
                        >
                          {isEn ? "Later" : "以后"}
                        </Button>
                      </div>
                    </div>
                  )}

                  {subStep5 === "breath_pause" && (
                    <div className="animate-in fade-in">
                      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-sage-soft text-primary animate-pulse">
                        <Wind className="h-6 w-6" />
                      </span>
                      <h3 className="mt-4 font-serif text-lg font-medium text-cocoa">
                        {isEn
                          ? "Take one slow breath and notice how that felt"
                          : "深呼吸一次，感觉一下刚才的答案"}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                        {isEn
                          ? "Breathe in… pause… and let it out slowly, softening any tight edges in your body."
                          : "吸一口气……停一下……慢慢呼出来。把身体里紧绷的力气再松开一分。"}
                      </p>

                      <div className="mt-6 flex flex-col gap-2.5">
                        {state.round < 3 && (
                          <Button
                            variant="outline"
                            onClick={() => {
                              setState((prev) => ({ ...prev, round: prev.round + 1 }));
                              setSubStep5("5a");
                              setSubStep5Choice("");
                            }}
                            className="h-11 w-full rounded-2xl border-border bg-background text-sm font-normal text-cocoa hover:bg-sage-soft"
                          >
                            {isEn
                              ? `One more round (${state.round + 1} / 3)`
                              : `再做一个轮回 (第 ${state.round + 1} / 3 轮)`}
                          </Button>
                        )}

                        <Button
                          onClick={() =>
                            goToStage(
                              6,
                              isEn
                                ? `Completed round ${state.round}`
                                : `完成释放练习第${state.round}轮`,
                            )
                          }
                          className="h-11 w-full rounded-2xl bg-primary text-sm font-normal text-primary-foreground"
                        >
                          {isEn ? "Check in again" : "进入下一步评估"}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STAGE 6: Check in */}
            {state.stage === 6 && (
              <div className="animate-in fade-in duration-300">
                <div className="rounded-3xl border border-border bg-card p-5 shadow-soft">
                  <div className="flex items-center justify-between">
                    <label className="font-serif text-sm font-medium text-cocoa">
                      {isEn
                        ? "Let's check in gently—where does it feel like it is now?"
                        : "我们再来看一次，现在这股感觉大概在几？"}
                    </label>
                    <span className="font-mono text-base font-medium text-primary">
                      {state.currentIntensity ?? 5} / 10
                    </span>
                  </div>

                  <div className="mt-4 px-1">
                    <Slider
                      defaultValue={[state.currentIntensity ?? 5]}
                      value={[state.currentIntensity ?? 5]}
                      min={0}
                      max={10}
                      step={1}
                      onValueChange={(vals) => {
                        setState((prev) => ({ ...prev, currentIntensity: vals[0] }));
                      }}
                    />
                  </div>

                  <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
                    <span>{isEn ? "0 (barely there)" : "0（几乎没有）"}</span>
                    <span>
                      {isEn
                        ? `Start: ${state.startIntensity ?? 5}`
                        : `初始: ${state.startIntensity ?? 5}`}
                    </span>
                    <span>{isEn ? "10 (strongest)" : "10（最强）"}</span>
                  </div>

                  <div className="mt-5 rounded-2xl border border-border/60 bg-background/60 p-4 text-xs leading-relaxed text-cocoa">
                    {state.startIntensity !== null && state.currentIntensity !== null && (
                      <>
                        {state.currentIntensity < state.startIntensity && (
                          <p className="text-primary font-medium">
                            🌿{" "}
                            {isEn
                              ? `It softened a little (from ${state.startIntensity} to ${state.currentIntensity}). Giving yourself that space takes quiet courage.`
                              : `它松了一点点（从 ${state.startIntensity} 降到了 ${state.currentIntensity}），你做到了这件很不容易的事。`}
                          </p>
                        )}
                        {state.currentIntensity === state.startIntensity && (
                          <p className="text-muted-foreground">
                            {isEn
                              ? "Staying the same is completely fine too—this isn't a test. Feelings sometimes just need a bit more time."
                              : "没变化也完全没关系，这不是考试。感觉有时需要多一点时间被接纳。"}
                          </p>
                        )}
                        {state.currentIntensity > state.startIntensity && (
                          <p className="text-muted-foreground">
                            {isEn
                              ? "Sometimes when we pause to really look at a feeling, it becomes clearer before it softens. You haven't done anything wrong."
                              : "有时候当我们停下来看它，它会先变得更清楚。这不代表你做错了，这说明你正在真正看见它。"}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-6 flex flex-col gap-3">
                  {(state.currentIntensity ?? 5) >= 9 ? (
                    <Button
                      onClick={() => {
                        setGroundingIndex(0);
                        goToStage(
                          7,
                          isEn
                            ? "Intensity still high, entering grounding"
                            : "强度仍较高，进入五感着陆",
                        );
                      }}
                      className="h-12 w-full rounded-2xl bg-primary text-base font-normal text-primary-foreground shadow-soft"
                    >
                      {isEn
                        ? "Still very strong — try 5-sense grounding"
                        : "感觉仍很强，做一次五感着陆"}
                    </Button>
                  ) : (
                    <>
                      <Button
                        onClick={() =>
                          goToStage(9, isEn ? "Closing practice" : "完成评估，进入收尾")
                        }
                        className="h-12 w-full rounded-2xl bg-primary text-base font-normal text-primary-foreground shadow-soft transition-all hover:bg-primary/90 active:scale-98"
                      >
                        {isEn ? "Wrap up gently" : "回到当下"}
                      </Button>

                      <Button
                        variant="outline"
                        onClick={() => {
                          setState((prev) => ({ ...prev, stage: 1 }));
                          setBreathCycle(1);
                          setBreathPhase("inhale");
                          setBreathSeconds(4);
                          void fetchStageMessage(
                            1,
                            { ...state, stage: 1 },
                            isEn ? "Take another breath" : "再呼吸一次",
                            language,
                          );
                        }}
                        className="h-11 w-full rounded-2xl border-border bg-background text-sm font-normal text-cocoa"
                      >
                        {isEn ? "Breathe one more time" : "再呼吸一次"}
                      </Button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* STAGE 7: Grounding */}
            {state.stage === 7 && (
              <div className="animate-in fade-in duration-300">
                <div className="rounded-3xl border border-border bg-card p-6 shadow-soft text-center">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{isEn ? "5-4-3-2-1 Grounding" : "五感着陆练习"}</span>
                    <span className="font-mono text-primary font-medium">
                      {groundingIndex + 1} / 5
                    </span>
                  </div>

                  {(() => {
                    const currentSense = groundingSenses[groundingIndex]!;
                    const Icon = currentSense.icon;
                    return (
                      <div className="mt-4">
                        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-sage-soft text-primary">
                          <Icon className="h-7 w-7" />
                        </span>

                        <div className="mt-4 inline-block rounded-full bg-primary/10 px-3 py-1 font-mono text-xs font-medium text-primary">
                          {isEn
                            ? `Step ${currentSense.step} · ${currentSense.title}`
                            : `倒数第 ${currentSense.step} 步 · ${currentSense.title}`}
                        </div>

                        <h3 className="mt-3 font-serif text-lg font-medium text-cocoa">
                          {currentSense.instruction}
                        </h3>

                        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                          {currentSense.hint}
                        </p>
                      </div>
                    );
                  })()}

                  <div className="mt-8 flex flex-col gap-2.5">
                    {groundingIndex < groundingSenses.length - 1 ? (
                      <Button
                        onClick={() => setGroundingIndex((i) => i + 1)}
                        className="h-11 w-full rounded-2xl bg-primary text-sm font-normal text-primary-foreground shadow-soft"
                      >
                        {isEn ? "Next sense" : "下一个感觉"}
                      </Button>
                    ) : (
                      <Button
                        onClick={() =>
                          goToStage(6, isEn ? "Finished grounding" : "完成了五感着陆，重回评分")
                        }
                        className="h-11 w-full rounded-2xl bg-primary text-sm font-normal text-primary-foreground shadow-soft"
                      >
                        {isEn ? "I feel a bit steadier" : "我好一点了"}
                      </Button>
                    )}

                    <Button
                      variant="ghost"
                      onClick={() => goToStage(6, isEn ? "Skipped grounding" : "跳过着陆练习")}
                      className="h-9 w-full rounded-xl text-xs text-muted-foreground"
                    >
                      {isEn ? "Skip grounding" : "跳过着陆，回到练习"}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* STAGE 8: Safety Exit */}
            {state.stage === 8 && (
              <div className="animate-in fade-in duration-300">
                <div className="rounded-3xl border border-destructive/20 bg-card p-6 shadow-soft">
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                    <ShieldAlert className="h-6 w-6" />
                  </span>

                  <h3 className="mt-4 font-serif text-lg font-medium text-cocoa">
                    {isEn
                      ? "Practice Paused · Your Safety Comes First"
                      : "练习已暂停 · 你的安全最重要"}
                  </h3>

                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                    {CRISIS_MESSAGES[language]}
                  </p>

                  <div className="mt-6 space-y-2 rounded-2xl bg-background/80 p-4 text-xs text-cocoa">
                    <p className="font-medium text-primary">
                      {isEn ? "Support resources:" : "你可以随时求助专业资源："}
                    </p>
                    {isEn ? (
                      <>
                        <div className="flex items-center justify-between border-b border-border/40 py-1.5">
                          <span>US / Canada Crisis Lifeline</span>
                          <span className="font-mono font-medium text-primary">988</span>
                        </div>
                        <div className="flex items-center justify-between border-b border-border/40 py-1.5">
                          <span>China Mental Health Hotline</span>
                          <span className="font-mono font-medium text-primary">
                            400-161-9995 / 12356
                          </span>
                        </div>
                        <div className="flex items-center justify-between py-1.5">
                          <span>Local Emergency Services</span>
                          <span className="font-mono font-medium text-primary">
                            911 / 120 / 999
                          </span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-between border-b border-border/40 py-1.5">
                          <span>全国免费心理危机干预热线</span>
                          <span className="font-mono font-medium text-primary">400-161-9995</span>
                        </div>
                        <div className="flex items-center justify-between border-b border-border/40 py-1.5">
                          <span>中国卫生健康心理援助热线</span>
                          <span className="font-mono font-medium text-primary">12356</span>
                        </div>
                        <div className="flex items-center justify-between py-1.5">
                          <span>全国紧急救援急救电话</span>
                          <span className="font-mono font-medium text-primary">120</span>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="mt-6 flex flex-col gap-2.5">
                    <Button
                      onClick={() => {
                        setState(INITIAL_STATE);
                        goToStage(0);
                      }}
                      className="h-11 w-full rounded-2xl bg-primary text-sm font-normal text-primary-foreground"
                    >
                      <RefreshCw className="mr-1.5 h-4 w-4" />
                      {isEn ? "Restart practice" : "重新开始练习"}
                    </Button>

                    <Button
                      variant="outline"
                      onClick={() => navigate({ to: "/" })}
                      className="h-11 w-full rounded-2xl border-border bg-background text-sm font-normal text-cocoa"
                    >
                      <Home className="mr-1.5 h-4 w-4" />
                      {isEn ? "Return Home to rest" : "返回首页休息"}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* STAGE 9: Close gently */}
            {state.stage === 9 && (
              <div className="animate-in fade-in duration-300">
                <div className="rounded-3xl border border-border bg-card p-6 shadow-soft">
                  <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-sage-soft text-primary">
                    <Smile className="h-6 w-6" />
                  </span>

                  <h3 className="mt-4 text-center font-serif text-lg font-medium text-cocoa">
                    {isEn ? "Practice Complete" : "练习完成"}
                  </h3>

                  <p className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">
                    {isEn
                      ? "You took a few quiet minutes to care for yourself. What small gentle thing would feel good next?"
                      : "你刚刚陪了自己好几分钟，这本身就很温柔。接下来，给自己一个小小的照顾："}
                  </p>

                  <div className="mt-5 space-y-2">
                    {closeCareOptions.map((opt) => {
                      const isSelected = selectedCareId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setSelectedCareId(opt.id)}
                          className={`flex w-full items-center justify-between rounded-2xl p-3 text-left text-xs transition-all active:scale-98 ${
                            isSelected
                              ? "border border-primary bg-primary/10 text-cocoa font-medium"
                              : "border border-border/80 bg-background/80 text-muted-foreground hover:bg-sage-soft"
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            <span>{opt.icon}</span>
                            <span>{opt.label}</span>
                          </span>
                          {isSelected && <Check className="h-4 w-4 text-primary" />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-6 flex flex-col gap-2.5">
                    <Button
                      onClick={handleSaveJourney}
                      disabled={savedToJourney}
                      className="h-12 w-full rounded-2xl bg-primary text-base font-normal text-primary-foreground shadow-soft transition-all hover:bg-primary/90 active:scale-98"
                    >
                      {savedToJourney
                        ? isEn
                          ? "Saved to My Journey!"
                          : "已存入成长日记！"
                        : isEn
                          ? "Save this moment to My Journey"
                          : "把这次的感受存进成长日记"}
                    </Button>

                    <Button
                      variant="ghost"
                      onClick={() => navigate({ to: "/" })}
                      className="h-10 w-full rounded-xl text-xs text-muted-foreground hover:text-cocoa"
                    >
                      {isEn ? "Skip saving & go Home" : "稍后再存，直接返回首页"}
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </main>
        </div>

        <footer className="mt-8 border-t border-border/40 pt-4 text-center">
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
