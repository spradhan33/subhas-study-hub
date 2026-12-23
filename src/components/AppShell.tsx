"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Home,
  LayoutDashboard,
  CheckSquare,
  Map,
  Code2,
  RotateCcw,
  GraduationCap,
  Calendar,
  BarChart3,
  Settings,
  Menu,
  X,
  Sun,
  Moon,
  Clock,
  LogOut,
  RefreshCw,
} from "lucide-react";
import { useStudyHub } from "@/context/StudyHubContext";
import { InstallAppButton } from "@/components/InstallAppButton";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/today", label: "Today", icon: CheckSquare },
  { href: "/roadmap", label: "Roadmap", icon: Map },
  { href: "/leetcode", label: "LeetCode", icon: Code2 },
  { href: "/revision", label: "Revision", icon: RotateCcw },
  { href: "/sharpener", label: "Sharpener", icon: GraduationCap },
  { href: "/calendar", label: "Calendar", icon: Calendar },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({
  title,
  subtitle,
  headerAction,
  children,
}: {
  title: string;
  subtitle?: string;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    state,
    analytics,
    syncStatus,
    syncError,
    storageMode,
    timer,
    retrySync,
    updateSettings,
  } = useStudyHub();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [mobileOpen]);

  const syncLabel =
    syncStatus === "synced_cloud"
      ? "Cloud synced"
      : syncStatus === "synced_local"
        ? "Local DB saved"
        : syncStatus === "saving"
          ? "Saving"
          : syncStatus === "offline_cached"
            ? "Offline cache"
            : syncStatus === "error"
              ? "Sync error"
              : "Loading";

  async function handleSignOut() {
    try {
      localStorage.removeItem("subha-study-hub-local-cache");
    } catch {
      // ignore storage errors
    }
    const supabase = createBrowserSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
      router.replace("/login");
      router.refresh();
    }
  }

  const timerMin = Math.floor(timer.elapsedActiveSeconds / 60);
  const timerSec = timer.elapsedActiveSeconds % 60;

  return (
    <div className="flex min-h-screen bg-desk-bg text-desk-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[8px] focus:bg-desk-btn-primary focus:px-3.5 focus:py-2 focus:text-xs focus:font-medium focus:text-desk-btn-primary-ink"
      >
        Skip to main content
      </a>
      {/* Desktop Sidebar (248px, frosted glass rail) */}
      <aside className="glass-sidebar hidden h-screen w-[248px] shrink-0 flex-col border-r border-desk-border lg:sticky lg:top-0 lg:flex">
        <div className="border-b border-desk-border px-4 py-4">
          <Link href="/" prefetch={false} className="flex items-center gap-2.5 rounded-[8px]">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-desk-amber text-xs font-semibold text-white shadow-sm">
              S
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-desk-ink">
                Study Hub
              </div>
              <div className="font-mono-num text-xs text-desk-mute">
                Day {analytics.currentDayNumber}/75 · {analytics.overallDsa.completionPct}%
              </div>
            </div>
          </Link>
        </div>

        <nav
          className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4"
          aria-label="Primary navigation"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                aria-current={active ? "page" : undefined}
                className={`btn-press flex h-[36px] items-center gap-2.5 rounded-[10px] px-2.5 text-sm ${active
                  ? "glass-pill font-medium text-desk-ink"
                  : "text-desk-secondary hover:bg-desk-surface/60 hover:text-desk-ink"
                  }`}
              >
                <span className="flex h-4 w-4 shrink-0 items-center justify-center">
                  <Icon
                    className={`h-4 w-4 ${active ? "text-desk-amber" : "text-desk-mute"}`}
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                </span>
                <span className="truncate">{item.label}</span>
                {item.href === "/revision" && analytics.revision.activeQueueCount > 0 && (
                  <span
                    className={`ml-auto font-mono-num text-xs ${analytics.revision.overdueCount + analytics.revision.dueTodayCount > 0
                      ? "text-desk-amber font-medium"
                      : "text-desk-mute"
                      }`}
                  >
                    {analytics.revision.activeQueueCount}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-desk-border p-4 text-xs">
          <div className="flex items-center justify-between text-desk-mute">
            <span>Storage</span>
            <span className="font-mono-num text-desk-secondary">{syncLabel}</span>
          </div>
          <div className="flex items-center justify-between text-desk-mute">
            <span>Theme</span>
            <button
              type="button"
              onClick={() =>
                updateSettings({
                  theme: state.settings.theme === "dark" ? "light" : "dark",
                })
              }
              className="btn-press inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-surface px-2.5 text-xs text-desk-ink hover:border-desk-border-strong"
            >
              {state.settings.theme === "dark" ? (
                <>
                  <Sun className="h-4 w-4 text-desk-mute" strokeWidth={1.5} />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-desk-mute" strokeWidth={1.5} />
                  <span>Dark</span>
                </>
              )}
            </button>
          </div>
          {storageMode === "supabase" && (
            <button
              type="button"
              onClick={handleSignOut}
              className="btn-press flex h-8 w-full items-center justify-center gap-1.5 rounded-[8px] border border-desk-border text-xs text-desk-secondary hover:border-desk-danger hover:text-desk-danger"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.5} />
              <span>Sign out</span>
            </button>
          )}
          <div className="pt-1 text-[11px] text-desk-mute">
            unslop by @heydamir · CC BY 4.0
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="glass-sidebar relative z-10 flex w-72 flex-col border-r border-desk-border">
            <div className="flex h-14 items-center justify-between border-b border-desk-border px-4">
              <span className="text-sm font-semibold text-desk-ink">
                Study Hub
              </span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-[8px] text-desk-secondary hover:text-desk-ink"
              >
                <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3" aria-label="Mobile navigation">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch={false}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`flex h-11 items-center gap-3 rounded-[10px] px-3 text-sm ${active
                      ? "glass-pill font-medium text-desk-ink"
                      : "text-desk-secondary hover:bg-desk-surface/60 hover:text-desk-ink"
                      }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${active ? "text-desk-amber" : "text-desk-mute"}`}
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                    {item.href === "/revision" && analytics.revision.activeQueueCount > 0 && (
                      <span className="ml-auto font-mono-num text-xs text-desk-amber">
                        {analytics.revision.activeQueueCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
            <div className="space-y-3 border-t border-desk-border p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono-num text-xs text-desk-mute">{syncLabel}</span>
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({
                      theme: state.settings.theme === "dark" ? "light" : "dark",
                    })
                  }
                  className="h-9 rounded-[8px] border border-desk-border bg-desk-surface px-3 text-xs text-desk-ink"
                >
                  {state.settings.theme === "dark" ? "Light" : "Dark"}
                </button>
              </div>
              {storageMode === "supabase" && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    void handleSignOut();
                  }}
                  className="btn-press flex h-9 w-full items-center justify-center gap-1.5 rounded-[8px] border border-desk-border text-xs text-desk-secondary hover:border-desk-danger hover:text-desk-danger"
                >
                  <LogOut className="h-4 w-4" strokeWidth={1.5} />
                  <span>Sign out</span>
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass-sidebar sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-desk-border px-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-desk-border bg-desk-elevated text-desk-ink lg:hidden"
            >
              <Menu className="h-4 w-4" strokeWidth={1.5} />
            </button>
            <span className="truncate font-mono-num text-xs text-desk-mute">
              Day {analytics.currentDayNumber}/75 ·{" "}
              <span className="sm:hidden">{analytics.daysRemainingToEnd}d left</span>
              <span className="hidden sm:inline">
                {analytics.daysRemainingToEnd} days left · ends {analytics.effectiveEndDate}
              </span>
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {timer.status !== "idle" && (
              <Link
                href="/today"
                prefetch={false}
                className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-desk-amber/40 bg-desk-amber-soft px-2.5 font-mono-num text-xs text-desk-amber"
              >
                <Clock className="h-4 w-4" strokeWidth={1.5} />
                {String(timerMin).padStart(2, "0")}:{String(timerSec).padStart(2, "0")}
                {timer.status === "paused" ? " · paused" : ""}
              </Link>
            )}
            <InstallAppButton compact />
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 outline-none sm:px-8 sm:py-8"
        >
          {syncError && (
            <div className="glass-pill mb-5 flex flex-wrap items-center justify-between gap-2 border-desk-amber/40 bg-desk-amber-soft px-4 py-2.5 text-xs">
              <span className="text-desk-ink">{syncError}</span>
              <div className="flex items-center gap-2">
                {syncError.toLowerCase().includes("session") && (
                  <Link
                    href={`/login?next=${encodeURIComponent(pathname || "/today")}&reason=session_expired`}
                    className="btn-press inline-flex h-7 items-center rounded-[8px] bg-desk-btn-primary px-2.5 font-medium text-desk-btn-primary-ink"
                  >
                    Sign in
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => void retrySync()}
                  className="btn-press inline-flex h-7 items-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 font-medium text-desk-ink"
                >
                  <RefreshCw className="h-3 w-3" strokeWidth={1.5} />
                  <span>Retry</span>
                </button>
              </div>
            </div>
          )}

          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <h1 className="text-2xl font-semibold tracking-[-0.02em] text-desk-ink sm:text-[28px] sm:leading-[1.15]">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs text-desk-secondary">{subtitle}</p>
              )}
            </div>
            {headerAction && <div className="shrink-0">{headerAction}</div>}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
