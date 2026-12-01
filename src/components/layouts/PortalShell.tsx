"use client";

import { useState, type ReactNode } from "react";
import { Home, LogOut, Menu, X } from "lucide-react";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { LocaleSwitcher } from "./LocaleSwitcher";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/browser";

export interface NavItem {
  href: string;
  label: string;
  icon?: ReactNode;
}

export type PortalTone =
  | "student"
  | "parent"
  | "teacher"
  | "management"
  | "admin"
  | "super-admin";

const TONE_STYLES: Record<
  PortalTone,
  {
    canvas: string;
    activePill: string;
    mobileActive: string;
    sidebarBg: string;
    sidebarTitle: string;
    sidebarLink: string;
    accentBorder: string;
  }
> = {
  student: {
    canvas: "bg-indigo-50/40",
    activePill: "bg-indigo-50 text-indigo-700 font-semibold",
    mobileActive: "text-indigo-700 font-semibold",
    sidebarBg: "bg-white",
    sidebarTitle: "text-slate-900",
    sidebarLink: "text-slate-700 hover:bg-slate-100",
    accentBorder: "border-indigo-100",
  },
  parent: {
    canvas: "bg-emerald-50/30",
    activePill: "bg-emerald-50 text-emerald-800 font-semibold",
    mobileActive: "text-emerald-700 font-semibold",
    sidebarBg: "bg-white",
    sidebarTitle: "text-slate-900",
    sidebarLink: "text-slate-700 hover:bg-slate-100",
    accentBorder: "border-emerald-100",
  },
  teacher: {
    canvas: "bg-sky-50/30",
    activePill: "bg-sky-50 text-sky-800 font-semibold",
    mobileActive: "text-sky-700 font-semibold",
    sidebarBg: "bg-white",
    sidebarTitle: "text-slate-900",
    sidebarLink: "text-slate-700 hover:bg-slate-100",
    accentBorder: "border-sky-100",
  },
  management: {
    canvas: "bg-slate-50",
    activePill: "bg-blue-50 text-blue-700 font-semibold",
    mobileActive: "text-blue-700 font-semibold",
    sidebarBg: "bg-white",
    sidebarTitle: "text-slate-900",
    sidebarLink: "text-slate-700 hover:bg-slate-100",
    accentBorder: "border-slate-200",
  },
  admin: {
    canvas: "bg-slate-50",
    activePill: "bg-blue-50 text-blue-800 font-semibold",
    mobileActive: "text-blue-800 font-semibold",
    sidebarBg: "bg-white",
    sidebarTitle: "text-slate-900",
    sidebarLink: "text-slate-700 hover:bg-slate-100",
    accentBorder: "border-slate-200",
  },
  "super-admin": {
    canvas: "bg-slate-100",
    activePill: "bg-indigo-600 text-white font-semibold",
    mobileActive: "text-indigo-700 font-semibold",
    sidebarBg: "bg-slate-900 text-slate-100",
    sidebarTitle: "text-white",
    sidebarLink: "text-slate-300 hover:bg-slate-800 hover:text-white",
    accentBorder: "border-slate-800",
  },
};

interface PortalShellProps {
  portalTitle: string;
  portalSubtitle?: string;
  variant: "sidebar" | "bottom-nav";
  tone?: PortalTone;
  navItems: readonly NavItem[];
  children: ReactNode;
}

function isNavItemActive(pathname: string, href: string): boolean {
  const baseHref = href.split("#")[0] || "/";
  if (href.includes("#")) {
    return false;
  }
  return pathname === baseHref;
}

export function PortalShell({
  portalTitle,
  portalSubtitle,
  variant,
  tone = "admin",
  navItems,
  children,
}: PortalShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const styles = TONE_STYLES[tone];

  async function handleSignOut() {
    setSigningOut(true);
    try {
      if (isSupabaseConfigured()) {
        const supabase = createSupabaseBrowserClient();
        await supabase.auth.signOut();
      }
      router.push("/");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  if (variant === "bottom-nav") {
    const mobileTabs = navItems.slice(0, 4);
    return (
      <div className={`flex min-h-screen flex-col ${styles.canvas} pb-20 md:pb-0`}>
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900 sm:text-base">
                {portalTitle}
              </p>
              {portalSubtitle ? (
                <p className="truncate text-xs text-slate-500">
                  {portalSubtitle}
                </p>
              ) : null}
            </div>
            <nav className="hidden items-center gap-1 md:flex">
              {navItems.map((item) => {
                const active = isNavItemActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      active
                        ? styles.activePill
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="flex items-center gap-2">
              <LocaleSwitcher />
              <Link
                href="/"
                title="Institute Home"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              >
                <Home className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                title="Sign Out"
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 sm:px-6 sm:py-7">
          {children}
        </main>

        <nav
          aria-label="Mobile portal navigation"
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        >
          {mobileTabs.map((item) => {
            const active = isNavItemActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium ${
                  active ? styles.mobileActive : "text-slate-600"
                }`}
              >
                {item.icon}
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    );
  }

  return (
    <div className={`flex min-h-screen ${styles.canvas}`}>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden w-64 shrink-0 border-r ${styles.accentBorder} ${styles.sidebarBg} lg:flex lg:flex-col`}
      >
        <div className={`border-b ${styles.accentBorder} px-5 py-4`}>
          <p className={`text-base font-bold ${styles.sidebarTitle}`}>
            {portalTitle}
          </p>
          {portalSubtitle ? (
            <p className="mt-0.5 text-xs text-slate-400">{portalSubtitle}</p>
          ) : null}
        </div>
        <nav className="flex-1 space-y-1 p-3" aria-label={portalTitle}>
          {navItems.map((item) => {
            const active = isNavItemActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active ? styles.activePill : styles.sidebarLink
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className={`space-y-1 border-t ${styles.accentBorder} p-3`}>
          <Link
            href="/"
            className={`flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-xs font-medium ${styles.sidebarLink}`}
          >
            <Home className="h-4 w-4" />
            <span>Institute Public Website</span>
          </Link>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={signingOut}
            className={`flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-xs font-medium ${styles.sidebarLink}`}
          >
            <LogOut className="h-4 w-4" />
            <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <span className="font-bold text-slate-900">{portalTitle}</span>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setDrawerOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {navItems.map((item) => {
                const active = isNavItemActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                      active
                        ? "bg-blue-50 text-blue-700"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="space-y-1 border-t border-slate-200 p-3">
              <Link
                href="/"
                onClick={() => setDrawerOpen(false)}
                className="flex min-h-10 items-center gap-2 rounded-lg px-3 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Home className="h-4 w-4" /> Institute Home
              </Link>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-4 w-4" /> Sign Out
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setDrawerOpen(true)}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="truncate text-sm font-semibold text-slate-900 lg:hidden">
              {portalTitle}
            </span>
          </div>
          <LocaleSwitcher />
        </header>

        <main className="min-w-0 flex-1 p-3 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
