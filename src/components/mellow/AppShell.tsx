import { Link, useLocation } from "@tanstack/react-router";
import { Home, NotebookPen, Waves, Feather, Sprout } from "lucide-react";
import type { ReactNode } from "react";
import { AmbientBackdrop } from "./Decor";
import { useLanguage } from "@/lib/language";

const tabs = [
  { to: "/", labelZh: "首页", labelEn: "Home", icon: Home },
  { to: "/journal", labelZh: "饮食记录", labelEn: "Food", icon: NotebookPen },
  { to: "/urge", labelZh: "情绪陪伴", labelEn: "Support", icon: Waves },
  { to: "/awareness", labelZh: "情绪释放", labelEn: "Release", icon: Feather },
  { to: "/journey", labelZh: "成长日记", labelEn: "Journey", icon: Sprout },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { isEn } = useLanguage();
  return (
    <div className="ambient relative mx-auto min-h-screen max-w-md pb-28">
      <AmbientBackdrop />
      <div className="relative">{children}</div>
      <nav className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md px-4 pb-4">
        <div className="flex items-center justify-between rounded-full border border-border bg-card px-2 py-1.5 shadow-soft">
          {tabs.map(({ to, labelZh, labelEn, icon: Icon }) => {
            const active = to === "/" ? pathname === "/" : pathname.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                className={`flex flex-1 flex-col items-center gap-1 rounded-full py-2 text-[11px] transition-colors ${
                  active
                    ? "bg-accent text-accent-foreground font-medium"
                    : "text-muted-foreground hover:text-cocoa"
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 1.8 : 1.5} />
                {isEn ? labelEn : labelZh}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  sub,
}: {
  eyebrow: string;
  title: string;
  sub?: string;
}) {
  return (
    <header className="fade-up px-6 pt-10 pb-6">
      <p className="font-brand text-sm italic tracking-[0.2em] text-sage">{eyebrow}</p>
      <h1 className="mt-2 text-3xl text-cocoa">{title}</h1>
      {sub && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{sub}</p>}
    </header>
  );
}
