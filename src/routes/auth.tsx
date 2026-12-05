import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell, PageHeader } from "@/components/mellow/AppShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "登录 · Mellow" },
      { name: "description", content: "登录或创建 Mellow 账号，你的对话只保存在你自己的账号下。" },
      { property: "og:title", content: "登录 · Mellow" },
      { property: "og:description", content: "登录或创建 Mellow 账号。" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [error, setError] = useState<string>();

  const submit = async () => {
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    try {
      if (mode === "signin") {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
        navigate({ to: "/urge" });
      } else {
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (err) throw err;
        if (!data.session) {
          setNotice("验证邮件已经发出去了。点开邮件里的链接确认后，再回来登录。");
        } else {
          navigate({ to: "/urge" });
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "出了点问题，请再试一次。");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell>
      <PageHeader
        eyebrow="Welcome"
        title="登录 Mellow"
        sub="你的对话和记录，只保存在你自己的账号下。"
      />
      <div className="px-6">
        <div className="card-soft fade-up space-y-4 p-6">
          <div>
            <label className="text-xs text-muted-foreground" htmlFor="email">
              邮箱
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-border bg-background px-4 py-3 text-sm text-cocoa outline-none focus:border-sage"
              placeholder="you@example.com"
              autoComplete="email"
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground" htmlFor="password">
              密码
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-border bg-background px-4 py-3 text-sm text-cocoa outline-none focus:border-sage"
              placeholder="至少 6 位"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
            />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          {notice && <p className="text-sm leading-6 text-sage">{notice}</p>}
          <Button
            className="h-12 w-full rounded-full"
            disabled={busy || !email || password.length < 6}
            onClick={submit}
          >
            {busy ? "请稍等…" : mode === "signin" ? "登录" : "创建账号"}
          </Button>
          <button
            className="w-full text-center text-xs text-muted-foreground"
            onClick={() => {
              setMode(mode === "signin" ? "signup" : "signin");
              setError(undefined);
              setNotice(undefined);
            }}
          >
            {mode === "signin" ? "还没有账号？创建一个" : "已有账号？直接登录"}
          </button>
          <div className="relative my-2 flex items-center justify-center">
            <div className="w-full border-t border-border" />
            <span className="absolute bg-card px-3 text-xs text-muted-foreground">或者</span>
          </div>
          <Button
            variant="outline"
            className="h-12 w-full rounded-full border-border text-cocoa hover:bg-secondary"
            onClick={async () => {
              await supabase.auth.signInWithPassword({
                email: "guest@mellow.local",
                password: "guest",
              });
              navigate({ to: "/urge" });
            }}
          >
            以本地私密模式直接体验
          </Button>
        </div>
      </div>
    </AppShell>
  );
}
