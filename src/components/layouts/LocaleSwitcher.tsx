"use client";

import { useLocale } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/types/domain";

const LOCALE_LABELS: Record<AppLocale, string> = {
  en: "EN",
  hi: "हिं",
  mr: "मरा",
};

export function LocaleSwitcher() {
  const locale = useLocale() as AppLocale;
  const pathname = usePathname();
  const router = useRouter();

  return (
    <div
      className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5"
      role="group"
      aria-label="Language selector"
    >
      {(Object.keys(LOCALE_LABELS) as AppLocale[]).map((loc) => {
        const active = loc === locale;
        return (
          <button
            key={loc}
            type="button"
            onClick={() => router.replace(pathname, { locale: loc })}
            className={`min-h-9 min-w-9 rounded-md px-2 text-xs font-semibold transition-colors ${
              active
                ? "bg-blue-700 text-white"
                : "text-slate-700 hover:bg-slate-100"
            }`}
            aria-pressed={active}
          >
            {LOCALE_LABELS[loc]}
          </button>
        );
      })}
    </div>
  );
}
