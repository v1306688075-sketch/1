import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  Camera,
  Plus,
  Eye,
  EyeOff,
  Sparkles,
  Pencil,
  Trash2,
  Compass,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { AppShell, PageHeader } from "@/components/mellow/AppShell";
import { Button } from "@/components/ui/button";
import { type Meal } from "@/lib/mock";
import {
  usePersistentState,
  MEALS_KEY,
  seedMeals,
  newId,
  todayLabel,
  toDateKey,
  clearInsightCaches,
} from "@/lib/store";
import { useLanguage, type AppLanguage } from "@/lib/language";
import {
  COPING_OPTIONS,
  EATING_EXPERIENCE_OPTIONS,
  EMOTION_OPTIONS,
  SITUATION_OPTIONS,
  getOptionLabel,
  inferTimeOfDayFromClock,
  normalizeEmotionToken,
  type EatingExperienceType,
} from "@/shared/eating-map-taxonomy";

export const Route = createFileRoute("/journal")({
  head: () => ({
    meta: [
      { title: "饮食记录 · Mellow" },
      { name: "description", content: "用照片或文字温柔记录每一餐，营养仅以可选的大致范围呈现。" },
      { property: "og:title", content: "饮食记录 · Mellow" },
      { property: "og:description", content: "记录一餐，和当下的感受。" },
    ],
  }),
  component: Journal,
});

const FEELING_OPTIONS: Record<AppLanguage, string[]> = {
  "zh-CN": ["安定", "愉悦", "匆忙", "疲惫", "焦虑", "满足"],
  en: ["Grounded", "Pleasant", "Rushed", "Tired", "Anxious", "Satisfied"],
};

const HUNGER_OPTIONS: Record<AppLanguage, string[]> = {
  "zh-CN": ["不太饿", "有点饿", "很饿", "说不清"],
  en: ["Not hungry", "A bit hungry", "Very hungry", "Hard to tell"],
};

const MEAL_TYPE_OPTIONS: Record<AppLanguage, string[]> = {
  "zh-CN": ["早餐", "午餐", "晚餐", "加餐"],
  en: ["Breakfast", "Lunch", "Dinner", "Snack"],
};

const MOCK_RANGES_BY_LANG: Record<AppLanguage, Array<Array<{ label: string; value: string }>>> = {
  "zh-CN": [
    [
      { label: "能量", value: "约 400–600 千卡" },
      { label: "蛋白质", value: "约 12–20 克" },
      { label: "膳食纤维", value: "约 4–7 克" },
    ],
    [
      { label: "能量", value: "约 250–400 千卡" },
      { label: "蛋白质", value: "约 8–14 克" },
    ],
    [
      { label: "能量", value: "约 500–700 千卡" },
      { label: "蛋白质", value: "约 20–30 克" },
      { label: "碳水", value: "约 50–80 克" },
    ],
  ],
  en: [
    [
      { label: "Energy", value: "~400–600 kcal" },
      { label: "Protein", value: "~12–20 g" },
      { label: "Fiber", value: "~4–7 g" },
    ],
    [
      { label: "Energy", value: "~250–400 kcal" },
      { label: "Protein", value: "~8–14 g" },
    ],
    [
      { label: "Energy", value: "~500–700 kcal" },
      { label: "Protein", value: "~20–30 g" },
      { label: "Carbs", value: "~50–80 g" },
    ],
  ],
};

function Journal() {
  const { language, isEn } = useLanguage();
  const [meals, setMeals] = usePersistentState<Meal[]>(MEALS_KEY, seedMeals);
  const [editing, setEditing] = useState<string | null>(null);
  const [mealType, setMealType] = useState(isEn ? "Lunch" : "午餐");
  const [clock, setClock] = useState("12:00");
  const [showNutrition, setShowNutrition] = useState(false);
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState<string | undefined>();
  const [name, setName] = useState("");
  const [feeling, setFeeling] = useState(isEn ? "Grounded" : "安定");
  const [hunger, setHunger] = useState(isEn ? "A bit hungry" : "有点饿");
  const [note, setNote] = useState("");
  const [analyzing, setAnalyzing] = useState(false);

  // Optional Emotional Eating Map integration fields
  const [showMapContext, setShowMapContext] = useState(false);
  const [eatingExperience, setEatingExperience] = useState<EatingExperienceType | undefined>(
    undefined,
  );
  const [selectedEmotions, setSelectedEmotions] = useState<string[]>([]);
  const [selectedSituations, setSelectedSituations] = useState<string[]>([]);
  const [selectedCoping, setSelectedCoping] = useState<string[]>([]);
  const [copingHelpful, setCopingHelpful] = useState<boolean | null>(null);

  const onPhoto = (f?: File) => {
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setPhoto(String(reader.result));
    reader.readAsDataURL(f);
    setAnalyzing(true);
    setTimeout(() => {
      setAnalyzing(false);
      if (!name) {
        setName(
          isEn ? "Looks like a bowl of rice with seasonal veggies" : "看起来像是一份米饭配时蔬",
        );
      }
    }, 1400);
  };

  const resetForm = () => {
    setOpen(false);
    setEditing(null);
    setPhoto(undefined);
    setName("");
    setNote("");
    setFeeling(isEn ? "Grounded" : "安定");
    setHunger(isEn ? "A bit hungry" : "有点饿");
    setShowMapContext(false);
    setEatingExperience(undefined);
    setSelectedEmotions([]);
    setSelectedSituations([]);
    setSelectedCoping([]);
    setCopingHelpful(null);
  };

  const startNew = () => {
    resetForm();
    const d = new Date();
    const h = d.getHours();
    if (isEn) {
      setMealType(h < 10 ? "Breakfast" : h < 15 ? "Lunch" : h < 21 ? "Dinner" : "Snack");
    } else {
      setMealType(h < 10 ? "早餐" : h < 15 ? "午餐" : h < 21 ? "晚餐" : "加餐");
    }
    setClock(`${String(h).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
    setOpen(true);
  };

  const startEdit = (m: Meal) => {
    setEditing(m.id);
    setName(m.name);
    setFeeling(m.feeling);
    setHunger(m.hunger);
    setNote(m.note);
    setPhoto(m.photo);
    setMealType(m.mealType ?? (isEn ? "Lunch" : "午餐"));
    setClock(m.clock ?? "12:00");
    setEatingExperience(m.eatingExperience);
    setSelectedEmotions(m.emotions ?? []);
    setSelectedSituations(m.situations ?? []);
    setSelectedCoping(m.copingMethods ?? []);
    setCopingHelpful(m.copingHelpful ?? null);
    setShowMapContext(
      Boolean(
        m.eatingExperience ||
        (m.emotions && m.emotions.length > 0) ||
        (m.situations && m.situations.length > 0) ||
        (m.copingMethods && m.copingMethods.length > 0),
      ),
    );
    setOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleMulti = (list: string[], setter: (v: string[]) => void, id: string) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const save = () => {
    const existingMeal = editing ? meals.find((x) => x.id === editing) : undefined;
    const time = `${existingMeal ? (existingMeal.time.split(" · ")[0] ?? todayLabel()) : todayLabel()} · ${mealType} ${clock}`;
    const defaultMealName = isEn ? "A mindful meal" : "好好吃的一餐";
    const rangesList = MOCK_RANGES_BY_LANG[language];

    const normalizedFromFeeling = normalizeEmotionToken(feeling);
    const emotionsToSave =
      selectedEmotions.length > 0
        ? selectedEmotions
        : normalizedFromFeeling
          ? [normalizedFromFeeling]
          : [];

    const computedDateKey = existingMeal?.dateKey ?? toDateKey();
    const computedTimeOfDay = inferTimeOfDayFromClock(clock);
    const nowMs = Date.now();

    if (editing) {
      setMeals(
        meals.map((m) =>
          m.id === editing
            ? {
                ...m,
                time,
                mealType,
                clock,
                name: name.trim() || defaultMealName,
                feeling,
                hunger,
                note,
                photo,
                dateKey: computedDateKey,
                timeOfDay: computedTimeOfDay,
                emotions: emotionsToSave,
                ...(eatingExperience ? { eatingExperience } : {}),
                ...(selectedSituations.length > 0 ? { situations: selectedSituations } : {}),
                ...(selectedCoping.length > 0
                  ? { copingMethods: selectedCoping, copingHelpful }
                  : {}),
                updatedAt: nowMs,
              }
            : m,
        ),
      );
    } else {
      const meal: Meal = {
        id: newId(),
        time,
        mealType,
        clock,
        name: name.trim() || defaultMealName,
        feeling,
        hunger,
        note,
        photo,
        ranges: rangesList[meals.length % rangesList.length]!,
        dateKey: computedDateKey,
        timeOfDay: computedTimeOfDay,
        emotions: emotionsToSave,
        ...(eatingExperience ? { eatingExperience } : {}),
        ...(selectedSituations.length > 0 ? { situations: selectedSituations } : {}),
        ...(selectedCoping.length > 0 ? { copingMethods: selectedCoping, copingHelpful } : {}),
        updatedAt: nowMs,
      };
      setMeals([meal, ...meals]);
    }
    clearInsightCaches();
    resetForm();
  };

  const remove = (id: string) => {
    if (confirm(isEn ? "Delete this meal entry?" : "确定删除这条记录吗？")) {
      setMeals(meals.filter((m) => m.id !== id));
      clearInsightCaches();
    }
  };

  return (
    <AppShell>
      <PageHeader
        eyebrow="Food Journal"
        title={isEn ? "Food Journal" : "饮食记录"}
        sub={
          isEn
            ? "Not to count or judge, just to remember—what you ate and how it felt."
            : "不是为了计算，而是为了记得——你吃了什么，那时感觉如何。"
        }
      />
      <div className="space-y-4 px-6 pb-28">
        {/* Seamless Link to Emotional Eating Map */}
        <Link
          to="/map"
          className="flex min-h-[48px] items-center justify-between rounded-2xl border border-border bg-card/90 px-4 py-3 shadow-soft transition-colors hover:border-primary/40"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sage-soft text-accent-foreground">
              <Compass className="h-4 w-4" strokeWidth={1.6} />
            </span>
            <div>
              <p className="font-serif text-xs font-medium text-cocoa">
                {isEn ? "My Emotional Eating Map" : "情绪饮食地图"}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {isEn
                  ? "See gentle links between moods, situations & eating"
                  : "看见情绪、场景与饮食体验之间的温柔关联"}
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Link>

        {!open ? (
          <div className="grid grid-cols-2 gap-3">
            <label className="card-soft flex min-h-[96px] cursor-pointer flex-col items-center justify-center gap-2 py-6 text-sm text-cocoa">
              <Camera className="h-6 w-6 text-sage" strokeWidth={1.5} />
              {isEn ? "Photo entry" : "拍照记录"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  startNew();
                  onPhoto(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
            <button
              type="button"
              onClick={startNew}
              className="card-soft flex min-h-[96px] flex-col items-center justify-center gap-2 py-6 text-sm text-cocoa"
            >
              <Plus className="h-6 w-6 text-sage" strokeWidth={1.5} />
              {isEn ? "Write entry" : "手动记录"}
            </button>
          </div>
        ) : (
          <div className="card-soft fade-up space-y-5 p-5">
            {photo && (
              <div className="relative overflow-hidden rounded-2xl">
                <img
                  src={photo}
                  alt={isEn ? "Meal photo" : "餐食照片"}
                  className="h-44 w-full object-cover"
                />
                {analyzing && (
                  <div className="absolute inset-0 flex items-center justify-center gap-2 bg-background/70 text-sm text-cocoa">
                    <Sparkles className="h-4 w-4 animate-pulse text-sage" />
                    {isEn ? "Looking gently…" : "正在温柔地辨认…"}
                  </div>
                )}
              </div>
            )}
            <div>
              <p className="text-xs text-muted-foreground">
                {isEn ? "What did you have?" : "吃了什么"}
              </p>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isEn ? "e.g., A warm bowl of noodle soup" : "例如：一碗热汤面"}
                className="mt-2 w-full rounded-xl border bg-background px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <Chips
              label={isEn ? "Which meal" : "哪一餐"}
              options={MEAL_TYPE_OPTIONS[language]}
              value={mealType}
              onChange={setMealType}
            />
            <div>
              <p className="text-xs text-muted-foreground">{isEn ? "Time" : "时间"}</p>
              <input
                type="time"
                value={clock}
                onChange={(e) => setClock(e.target.value)}
                className="mt-2 w-full rounded-xl border bg-background px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            {!photo && (
              <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed py-3 text-xs text-muted-foreground">
                <Camera className="h-4 w-4 text-sage" />
                {isEn ? "Add photo (optional)" : "添加照片（可选）"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => onPhoto(e.target.files?.[0])}
                />
              </label>
            )}
            {photo && !analyzing && (
              <button
                type="button"
                onClick={() => setPhoto(undefined)}
                className="min-h-[44px] text-xs text-muted-foreground underline"
              >
                {isEn ? "Remove photo" : "移除照片"}
              </button>
            )}
            <Chips
              label={isEn ? "Hunger before eating" : "吃之前的饥饿感"}
              options={HUNGER_OPTIONS[language]}
              value={hunger}
              onChange={setHunger}
            />
            <Chips
              label={isEn ? "How it felt while eating" : "吃的时候的感受"}
              options={FEELING_OPTIONS[language]}
              value={feeling}
              onChange={setFeeling}
            />

            {/* Optional Emotional Eating Context Drawer */}
            <div className="rounded-2xl border border-border/80 bg-background/60 p-3.5">
              <button
                type="button"
                onClick={() => setShowMapContext((v) => !v)}
                className="flex min-h-[44px] w-full items-center justify-between text-left text-xs font-medium text-cocoa"
              >
                <span>
                  {isEn
                    ? "Add emotional & situation context (optional · syncs to Map)"
                    : "补充情绪与场景线索（可选 · 同步到情绪饮食地图）"}
                </span>
                {showMapContext ? (
                  <ChevronUp className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-muted-foreground" />
                )}
              </button>

              {showMapContext && (
                <div className="mt-3 space-y-4 border-t border-border/60 pt-3">
                  <div>
                    <p className="text-[11px] text-muted-foreground">
                      {isEn ? "Eating experience" : "这次进食体验更接近"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {EATING_EXPERIENCE_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setEatingExperience((prev) => (prev === opt.id ? undefined : opt.id))
                          }
                          className={`min-h-[36px] rounded-full px-3 py-1.5 text-xs transition ${
                            eatingExperience === opt.id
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
                    <p className="text-[11px] text-muted-foreground">
                      {isEn ? "Emotions present (multi-select)" : "当时的情绪（可多选）"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {EMOTION_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleMulti(selectedEmotions, setSelectedEmotions, opt.id)}
                          className={`min-h-[36px] rounded-full px-3 py-1.5 text-xs transition ${
                            selectedEmotions.includes(opt.id)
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
                    <p className="text-[11px] text-muted-foreground">
                      {isEn ? "Situation / environment" : "所处场景（可多选）"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {SITUATION_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            toggleMulti(selectedSituations, setSelectedSituations, opt.id)
                          }
                          className={`min-h-[36px] rounded-full px-3 py-1.5 text-xs transition ${
                            selectedSituations.includes(opt.id)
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
                    <p className="text-[11px] text-muted-foreground">
                      {isEn ? "Coping or care tried" : "当时尝试的照顾方式"}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {COPING_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => toggleMulti(selectedCoping, setSelectedCoping, opt.id)}
                          className={`min-h-[36px] rounded-full px-3 py-1.5 text-xs transition ${
                            selectedCoping.includes(opt.id)
                              ? "bg-primary text-primary-foreground"
                              : "bg-secondary text-secondary-foreground"
                          }`}
                        >
                          {isEn ? opt.en : opt.zh}
                        </button>
                      ))}
                    </div>
                    {selectedCoping.length > 0 && (
                      <div className="mt-2.5 flex items-center gap-2 text-xs">
                        <span className="text-[11px] text-muted-foreground">
                          {isEn ? "Did it help?" : "有帮助吗？"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setCopingHelpful((prev) => (prev === true ? null : true))}
                          className={`min-h-[32px] rounded-full px-2.5 py-1 text-[11px] ${
                            copingHelpful === true
                              ? "bg-primary text-primary-foreground"
                              : "bg-secondary text-secondary-foreground"
                          }`}
                        >
                          {isEn ? "Helpful" : "有帮助"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCopingHelpful((prev) => (prev === false ? null : false))
                          }
                          className={`min-h-[32px] rounded-full px-2.5 py-1 text-[11px] ${
                            copingHelpful === false
                              ? "bg-cocoa text-white"
                              : "bg-secondary text-secondary-foreground"
                          }`}
                        >
                          {isEn ? "Not really" : "一般 / 没太缓解"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div>
              <p className="text-xs text-muted-foreground">
                {isEn ? "Anything to add? (optional)" : "想说点什么（可选）"}
              </p>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                placeholder={isEn ? "Taste, setting, who you were with…" : "味道、环境、身边的人…"}
                className="mt-2 w-full resize-none rounded-xl border bg-background px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" className="h-11 flex-1 rounded-full" onClick={resetForm}>
                {isEn ? "Cancel" : "取消"}
              </Button>
              <Button className="h-11 flex-1 rounded-full" onClick={save} disabled={analyzing}>
                {editing ? (isEn ? "Save changes" : "保存修改") : isEn ? "Save meal" : "保存这一餐"}
              </Button>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <h2 className="text-lg text-cocoa">{isEn ? "Recent Meals" : "最近的餐食"}</h2>
          <button
            type="button"
            onClick={() => setShowNutrition(!showNutrition)}
            className="flex min-h-[44px] items-center gap-1 rounded-full bg-secondary px-3.5 py-2 text-xs text-secondary-foreground"
          >
            {showNutrition ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
            {showNutrition
              ? isEn
                ? "Hide nutrition"
                : "隐藏营养参考"
              : isEn
                ? "Show estimates"
                : "显示营养参考"}
          </button>
        </div>

        {meals.length === 0 && (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {isEn
              ? "No meals logged yet—come back whenever you'd like."
              : "还没有记录，想记的时候再来。"}
          </p>
        )}
        {meals.map((m) => (
          <article key={m.id} className="card-soft fade-up overflow-hidden">
            {m.photo && <img src={m.photo} alt={m.name} className="h-40 w-full object-cover" />}
            <div className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">{m.time}</p>
                <div className="flex gap-1">
                  <button
                    type="button"
                    aria-label={isEn ? "Edit" : "编辑"}
                    onClick={() => startEdit(m)}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={isEn ? "Delete" : "删除"}
                    onClick={() => remove(m.id)}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <h3 className="mt-1 text-cocoa">{m.name}</h3>
              <p className="mt-2 text-xs text-muted-foreground">
                {m.hunger}
                {m.feeling ? ` · ${isEn ? "Felt" : "感受"}: ${m.feeling}` : ""}
                {m.eatingExperience
                  ? ` · ${getOptionLabel(EATING_EXPERIENCE_OPTIONS, m.eatingExperience, language)}`
                  : ""}
              </p>
              {m.emotions && m.emotions.length > 0 && (
                <p className="mt-1 text-[11px] text-primary">
                  {m.emotions.map((e) => getOptionLabel(EMOTION_OPTIONS, e, language)).join(" · ")}
                  {m.situations && m.situations.length > 0
                    ? ` · ${m.situations.map((s) => getOptionLabel(SITUATION_OPTIONS, s, language)).join(", ")}`
                    : ""}
                </p>
              )}
              {m.note && <p className="mt-3 text-sm leading-6 text-muted-foreground">{m.note}</p>}
              {showNutrition && (
                <div className="fade-up mt-4 rounded-2xl bg-muted p-4">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {m.ranges.map((r) => (
                      <div key={r.label}>
                        <span className="text-muted-foreground">{r.label}</span>
                        <p className="text-cocoa">{r.value}</p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-[11px] leading-5 text-muted-foreground">
                    {isEn
                      ? "Rough estimates only—numbers are never exact and you don't need to fixate on them. How your body feels matters far more."
                      : "仅为粗略估算，存在误差，不必在意数字。身体的感受比任何数字都更值得倾听。"}
                  </p>
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
    </AppShell>
  );
}

function Chips({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            onClick={() => onChange(o)}
            className={`min-h-[38px] rounded-full px-3.5 py-1.5 text-xs transition ${
              value === o
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground"
            }`}
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}
