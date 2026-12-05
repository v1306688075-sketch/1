import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type AppLanguage = "zh-CN" | "en";

export const LANGUAGE_STORAGE_KEY = "mellow-language";

export function normalizeLanguage(value: unknown): AppLanguage {
  if (typeof value !== "string") return "zh-CN";
  const lower = value.trim().toLowerCase();
  if (lower === "en" || lower.startsWith("en-")) return "en";
  return "zh-CN";
}

interface LanguageContextValue {
  language: AppLanguage;
  isEn: boolean;
  setLanguage: (lang: AppLanguage) => void;
  toggleLanguage: () => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: "zh-CN",
  isEn: false,
  setLanguage: () => {},
  toggleLanguage: () => {},
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>("zh-CN");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (saved) {
        const normalized = normalizeLanguage(saved);
        setLanguageState(normalized);
        document.documentElement.lang = normalized;
      } else {
        document.documentElement.lang = "zh-CN";
      }
    } catch {
      // ignore storage errors
    }

    const onStorage = (e: StorageEvent) => {
      if (e.key === LANGUAGE_STORAGE_KEY && e.newValue) {
        const normalized = normalizeLanguage(e.newValue);
        setLanguageState(normalized);
        document.documentElement.lang = normalized;
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setLanguage = useCallback((next: AppLanguage) => {
    const normalized = normalizeLanguage(next);
    setLanguageState(normalized);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, normalized);
      document.documentElement.lang = normalized;
    } catch {
      // ignore
    }
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguageState((prev) => {
      const next: AppLanguage = prev === "zh-CN" ? "en" : "zh-CN";
      try {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
        document.documentElement.lang = next;
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  return (
    <LanguageContext.Provider
      value={{
        language,
        isEn: language === "en",
        setLanguage,
        toggleLanguage,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
