import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  Bell,
  EyeOff,
  Globe,
  Lock,
  RotateCcw,
  ChevronRight,
  Trash2,
  Download,
  Compass,
  Utensils,
  X,
  Check,
} from "lucide-react";
import { AppShell, PageHeader } from "@/components/mellow/AppShell";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useLanguage } from "@/lib/language";
import {
  COMPANION_CHAT_KEY,
  clearAllMellowUserData,
  clearDiaryAndJourneyData,
  clearMealData,
  clearTriggerMapData,
  exportAllMellowData,
  notifyStoreUpdated,
} from "@/lib/store";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "我的 · Mellow" },
      { name: "description", content: "Mellow 个人设置：提醒、语言、隐私与营养参考显示偏好。" },
      { property: "og:title", content: "我的 · Mellow" },
      { property: "og:description", content: "按你舒服的方式使用 Mellow。" },
    ],
  }),
  component: Profile,
});

function Profile() {
  const [remind, setRemind] = useState(true);
  const [hideNum, setHideNum] = useState(true);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<
    null | "chat" | "meals" | "map" | "diary" | "all"
  >(null);
  const { language, setLanguage, isEn } = useLanguage();

  const showStatus = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 3500);
  };

  const handleConfirmDelete = () => {
    if (!pendingAction) return;
    if (pendingAction === "chat") {
      localStorage.removeItem(COMPANION_CHAT_KEY);
      notifyStoreUpdated(COMPANION_CHAT_KEY);
      showStatus(isEn ? "Emotional Support chat history cleared." : "已清空情绪陪伴对话记录。");
    } else if (pendingAction === "meals") {
      clearMealData();
      showStatus(isEn ? "Food Journal entries cleared." : "已清空饮食记录。");
    } else if (pendingAction === "map") {
      clearTriggerMapData();
      showStatus(
        isEn ? "Emotional Eating Map trigger logs cleared." : "已清空情绪饮食地图的触发记录。",
      );
    } else if (pendingAction === "diary") {
      clearDiaryAndJourneyData();
      showStatus(
        isEn
          ? "Growth Diary, reflections, and milestones cleared."
          : "已清空成长日记、反思与里程碑记录。",
      );
    } else if (pendingAction === "all") {
      clearAllMellowUserData();
      showStatus(
        isEn
          ? "All personal Mellow data on this device has been deleted."
          : "已清空本设备上的所有 Mellow 个人数据。",
      );
    }
    setPendingAction(null);
  };

  const handleExportData = () => {
    const json = exportAllMellowData();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mellow-private-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showStatus(isEn ? "Downloaded your private JSON backup." : "已为你导出本机数据的私密备份。");
  };

  return (
    <AppShell>
      <PageHeader
        eyebrow="Settings"
        title={isEn ? "Profile & Settings" : "我的"}
        sub={
          isEn
            ? "Use Mellow in whatever way feels most comfortable to you."
            : "按你觉得舒服的方式，使用 Mellow。"
        }
      />
      <div className="space-y-6 px-6 pb-28">
        {statusMessage && (
          <div className="flex items-center gap-2 rounded-2xl border border-primary/30 bg-sage-soft px-4 py-3 text-xs text-accent-foreground">
            <Check className="h-4 w-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        <div className="flex items-center gap-4 rounded-3xl border border-border bg-card p-5 shadow-soft">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-beige font-brand text-2xl text-cocoa">
            M
          </span>
          <div>
            <p className="font-serif text-cocoa">{isEn ? "Mellow Friend" : "小满"}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {isEn ? "Private space · On-device storage" : "私密空间 · 仅保存在你的设备"}
            </p>
          </div>
        </div>

        {/* Inline Confirmation Card for Data Deletion */}
        {pendingAction && (
          <div className="rounded-3xl border border-destructive/40 bg-card p-5 shadow-soft space-y-3">
            <p className="font-serif text-sm font-medium text-cocoa">
              {isEn ? "Confirm data deletion?" : "确认删除这项本地数据吗？"}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {pendingAction === "all"
                ? isEn
                  ? "This will permanently remove all meals, moods, trigger logs, diary entries, milestones, and chats stored in this browser."
                  : "这将永久删除本浏览器内保存的所有饮食、心情、地图触发、日记、里程碑和对话记录，且无法撤销。"
                : isEn
                  ? "This action only deletes the selected category from this device and cannot be undone."
                  : "此操作仅从当前设备移除该分类下的个人记录，删除后无法恢复。"}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPendingAction(null)}
                className="h-10 flex-1 rounded-2xl text-xs"
              >
                {isEn ? "Cancel" : "先保留"}
              </Button>
              <Button
                type="button"
                onClick={handleConfirmDelete}
                className="h-10 flex-1 rounded-2xl bg-destructive text-xs text-destructive-foreground hover:bg-destructive/90"
              >
                {isEn ? "Delete permanently" : "确认删除"}
              </Button>
            </div>
          </div>
        )}

        <div className="divide-y divide-border rounded-3xl border border-border bg-card shadow-soft">
          {/* Language Switcher */}
          <Row
            icon={Globe}
            label={isEn ? "App & AI Language" : "界面与 AI 对话语言"}
            sub={isEn ? "Applies immediately without reloading" : "切换后 AI 回复立即同步"}
          >
            <div className="inline-flex rounded-full border border-border bg-background p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setLanguage("zh-CN")}
                className={`min-h-[36px] rounded-full px-3 py-1 transition-colors ${
                  language === "zh-CN"
                    ? "bg-primary text-primary-foreground font-medium"
                    : "text-muted-foreground hover:text-cocoa"
                }`}
              >
                中文
              </button>
              <button
                type="button"
                onClick={() => setLanguage("en")}
                className={`min-h-[36px] rounded-full px-3 py-1 transition-colors ${
                  language === "en"
                    ? "bg-primary text-primary-foreground font-medium"
                    : "text-muted-foreground hover:text-cocoa"
                }`}
              >
                EN
              </button>
            </div>
          </Row>

          <Row
            icon={Bell}
            label={isEn ? "Gentle Check-in" : "温柔提醒"}
            sub={isEn ? "One soft greeting each day" : "每天一次轻轻的问候"}
          >
            <Switch checked={remind} onCheckedChange={setRemind} />
          </Row>

          <Row
            icon={EyeOff}
            label={isEn ? "Hide Nutrition by Default" : "默认隐藏营养参考"}
            sub={isEn ? "Show only when you choose to view" : "只在你想看时才显示"}
          >
            <Switch checked={hideNum} onCheckedChange={setHideNum} />
          </Row>

          <button
            type="button"
            className="w-full text-left"
            onClick={() => setShowPrivacyModal(true)}
          >
            <Row
              icon={Lock}
              label={isEn ? "Privacy & How Data Is Processed" : "隐私说明与数据处理方式"}
              sub={
                isEn
                  ? "Stored locally on device · No ads or third-party sharing"
                  : "数据仅存本机 · 不用于广告或第三方共享"
              }
            >
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Row>
          </button>

          <button type="button" className="w-full text-left" onClick={handleExportData}>
            <Row
              icon={Download}
              label={isEn ? "Export My Data (JSON)" : "导出我的全部记录 (JSON)"}
              sub={isEn ? "Download a private copy to your device" : "保存一份只属于你的本地备份"}
            >
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Row>
          </button>

          <button
            type="button"
            className="w-full text-left"
            onClick={() => setPendingAction("chat")}
          >
            <Row
              icon={Trash2}
              label={isEn ? "Clear Conversations" : "清除所有对话"}
              sub={isEn ? "Remove saved Emotional Support messages" : "清空情绪陪伴的聊天记录"}
            >
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Row>
          </button>

          <button
            type="button"
            className="w-full text-left"
            onClick={() => setPendingAction("meals")}
          >
            <Row
              icon={Utensils}
              label={isEn ? "Clear Food Journal" : "清除所有饮食记录"}
              sub={isEn ? "Remove saved meal entries and photos" : "清空饮食记录与餐食照片"}
            >
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Row>
          </button>

          <button
            type="button"
            className="w-full text-left"
            onClick={() => setPendingAction("map")}
          >
            <Row
              icon={Compass}
              label={isEn ? "Clear Emotional Eating Map Logs" : "清除情绪饮食地图触发记录"}
              sub={
                isEn
                  ? "Remove standalone trigger & urge logs"
                  : "清空地图上的情绪触发与应对反馈记录"
              }
            >
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Row>
          </button>

          <button
            type="button"
            className="w-full text-left"
            onClick={() => setPendingAction("diary")}
          >
            <Row
              icon={Trash2}
              label={isEn ? "Clear Diary, Reflections & Milestones" : "清除日记、反思与里程碑"}
              sub={
                isEn
                  ? "Remove journal notes, insights, and milestones"
                  : "清空成长日记、小发现、释放练习与里程碑"
              }
            >
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Row>
          </button>

          <button
            type="button"
            className="w-full text-left"
            onClick={() => setPendingAction("all")}
          >
            <Row
              icon={Trash2}
              label={isEn ? "Delete All Personal Data" : "删除全部个人数据"}
              sub={
                isEn
                  ? "Erase all Mellow records stored on this device"
                  : "一键清空本设备上所有 Mellow 记录"
              }
            >
              <ChevronRight className="h-4 w-4 text-destructive" />
            </Row>
          </button>

          <button
            type="button"
            className="w-full text-left"
            onClick={() => {
              localStorage.removeItem("mellow-onboarded");
              location.href = "/";
            }}
          >
            <Row
              icon={RotateCcw}
              label={isEn ? "Replay Welcome" : "重新查看引导"}
              sub={isEn ? "See the gentle introduction again" : "再看一次欢迎页"}
            >
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Row>
          </button>
        </div>
      </div>

      {/* Transparent Privacy Explanation Modal */}
      {showPrivacyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
          <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-3xl border border-border bg-card p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <span className="font-serif text-base font-medium text-cocoa">
                {isEn ? "Your Privacy in Mellow" : "Mellow 隐私与数据说明"}
              </span>
              <button
                type="button"
                aria-label={isEn ? "Close" : "关闭"}
                onClick={() => setShowPrivacyModal(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-muted-foreground hover:bg-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs leading-relaxed text-muted-foreground">
              <div className="rounded-2xl bg-background/80 p-3.5 border border-border/60">
                <p className="font-medium text-cocoa">
                  {isEn ? "1. Stored privately on your device" : "1. 仅保存在你的本地设备"}
                </p>
                <p className="mt-1">
                  {isEn
                    ? "Your mood check-ins, food journal, Emotional Eating Map logs, reflections, and milestones are saved locally in this browser's storage. Mellow has no public feed, social sharing, or ad tracking."
                    : "你的心情打卡、饮食记录、情绪饮食地图、成长日记与里程碑都只存储在你当前浏览器的本地存储中。Mellow 没有公开主页、不展示给他人，也不接入广告追踪。"}
                </p>
              </div>

              <div className="rounded-2xl bg-background/80 p-3.5 border border-border/60">
                <p className="font-medium text-cocoa">
                  {isEn ? "2. How AI insights work" : "2. AI 整理是如何工作的"}
                </p>
                <p className="mt-1">
                  {isEn
                    ? "Only when you use chat, daily summaries, or tap to refresh insights, the relevant summary statistics or message you chose to send are forwarded through Mellow's server endpoint to Gemini to generate a gentle response. If AI is unavailable, Mellow shows a clearly labeled local rule summary instead."
                    : "只有当你在对话或点击整理小结/地图观察时，相应的统计摘要或你主动发送的内容才会通过服务端安全接口请求 Gemini 生成回应。当 AI 不可用时，界面会明确标注为『本地规则整理』，不会假冒 AI 回复。"}
                </p>
              </div>

              <div className="rounded-2xl bg-background/80 p-3.5 border border-border/60">
                <p className="font-medium text-cocoa">
                  {isEn ? "3. Full user control" : "3. 你可以随时控制或删除数据"}
                </p>
                <p className="mt-1">
                  {isEn
                    ? "You can edit or delete individual entries directly in Food Journal, Eating Map, and Growth Journey, export everything as JSON, or erase any category right here."
                    : "你可以在「饮食记录」「情绪饮食地图」和「成长日记」里随时修改或删除单条记录，也可以在此页导出 JSON 备份或分类清空所有数据。"}
                </p>
              </div>
            </div>

            <Button
              type="button"
              onClick={() => setShowPrivacyModal(false)}
              className="h-11 w-full rounded-2xl text-xs"
            >
              {isEn ? "Got it" : "我知道了"}
            </Button>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function Row({
  icon: Icon,
  label,
  sub,
  children,
}: {
  icon: typeof Bell;
  label: string;
  sub: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[60px] items-center gap-4 px-5 py-4">
      <Icon className="h-4 w-4 shrink-0 text-sage" strokeWidth={1.5} />
      <div className="flex-1">
        <p className="text-sm text-cocoa">{label}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>
      </div>
      {children}
    </div>
  );
}
