import type { EatingExperienceType, TimeOfDayType } from "@/shared/eating-map-taxonomy";

export type Meal = {
  id: string;
  time: string;
  name: string;
  feeling: string;
  hunger: string;
  note: string;
  ranges: { label: string; value: string }[];
  photo?: string | undefined;
  mealType?: string;
  clock?: string;
  dateKey?: string;
  emotions?: string[];
  eatingExperience?: EatingExperienceType;
  situations?: string[];
  timeOfDay?: TimeOfDayType;
  copingMethods?: string[];
  copingHelpful?: boolean | null;
  updatedAt?: number;
};

export const sampleMeals: Meal[] = [
  {
    id: "m1",
    time: "10月31日 · 早餐 08:20",
    mealType: "早餐",
    clock: "08:20",
    name: "燕麦粥配无花果与坚果",
    feeling: "安定",
    hunger: "有点饿",
    note: "坐在窗边慢慢吃，阳光很好。",
    ranges: [
      { label: "能量", value: "约 350–450 千卡" },
      { label: "蛋白质", value: "约 10–15 克" },
      { label: "膳食纤维", value: "约 6–9 克" },
    ],
  },
  {
    id: "m2",
    time: "10月30日 · 晚餐 19:10",
    mealType: "晚餐",
    clock: "19:10",
    name: "番茄鸡蛋面",
    feeling: "疲惫",
    hunger: "很饿",
    note: "加班后回家，吃得有点快，但很暖胃。",
    ranges: [
      { label: "能量", value: "约 500–650 千卡" },
      { label: "蛋白质", value: "约 18–25 克" },
    ],
  },
];

export const journeyEntries = [
  {
    date: "10月31日",
    mood: "🌿",
    moodLabel: "平静",
    type: "饮食",
    text: "早餐吃得很慢，第一次注意到无花果的甜。",
  },
  {
    date: "10月30日",
    mood: "🌧",
    moodLabel: "低落",
    type: "冲动陪伴",
    text: "晚上想吃零食，停下来发现其实是想被安慰。给朋友打了电话。",
  },
  {
    date: "10月29日",
    mood: "☀️",
    moodLabel: "轻松",
    type: "觉察练习",
    text: "「此刻的感受」练习：我允许焦虑在那里，它慢慢变小了一些。",
  },
  {
    date: "10月27日",
    mood: "🍂",
    moodLabel: "疲惫",
    type: "饮食",
    text: "午饭在工位上吃完了，几乎没有尝到味道。没关系，明天再试试。",
  },
];

export const moods = [
  { emoji: "☀️", label: "轻松" },
  { emoji: "🌿", label: "平静" },
  { emoji: "🍂", label: "疲惫" },
  { emoji: "🌧", label: "低落" },
  { emoji: "🌪", label: "焦躁" },
];
