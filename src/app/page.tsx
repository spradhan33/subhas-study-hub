"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Code2,
  GraduationCap,
  RotateCcw,
  Calendar,
  BarChart3,
  Sun,
  Moon,
} from "lucide-react";
import { useStudyHub } from "@/context/StudyHubContext";
import { InstallAppButton } from "@/components/InstallAppButton";
import { ProductiveDayCell } from "@/components/ProductiveDayCell";
import { SemiRadialGauge } from "@/components/StudyCharts";
import { getDayByNumber } from "@/lib/roadmap";
import { formatReadableDate } from "@/lib/schedule";

export default function PersonalHomePage() {
  const { state, analytics, syncStatus, updateSettings } = useStudyHub();
  const currentDay = getDayByNumber(analytics.currentDayNumber);
  const currentSummary = analytics.daySummaries.find(
    (d) => d.dayNumber === analytics.currentDayNumber
  );

  const workspaces = [
    {
      href: "/today",
      icon: BookOpen,
      title: "Today",
      detail: "Java, DSA, LeetCode, Sharpener & timer",
      meta: `Day ${analytics.currentDayNumber}`,
    },
    {
      href: "/leetcode",
      icon: Code2,
      title: "LeetCode",
      detail: "263 problems · 2-solve mastery",
      meta: `${analytics.leetcode.independentSolved} solved`,
    },
    {
      href: "/revision",
      icon: RotateCcw,
      title: "Revision",
      detail: "R1–R5 spaced repetition queue",
      meta: `${analytics.revision.activeQueueCount} active`,
    },
    {
      href: "/sharpener",
      icon: GraduationCap,
      title: "Sharpener",
      detail: "Data Science modules & assignments",
      meta: `${analytics.sharpener.totalModules} modules`,
    },
    {
      href: "/calendar",
      icon: Calendar,
      title: "Calendar",
      detail: "Exam break & missed-day shifts",
      meta: analytics.effectiveEndDate,
    },
    {
      href: "/analytics",
      icon: BarChart3,
      title: "Analytics",
      detail: "Streaks, velocity & telemetry",
      meta: `${(analytics.studyTime.totalMinutes / 60).toFixed(1)}h`,
    },
  ];

  return (
    <div className="min-h-screen bg-desk-bg text-desk-ink">
      <header className="glass-sidebar sticky top-0 z-30 border-b border-desk-border">
        <div className="mx-auto flex h-14 max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-8">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-desk-amber text-xs font-semibold text-white">
              S
            </span>
            <span className="truncate text-sm font-semibold text-desk-ink">
              Subha&apos;s Study Hub
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() =>
                updateSettings({
                  theme: state.settings.theme === "dark" ? "light" : "dark",
                })
              }
              aria-label="Toggle theme"
              className="btn-press flex h-9 w-9 items-center justify-center rounded-[10px] border border-desk-border bg-desk-elevated text-desk-secondary hover:text-desk-ink"
            >
              {state.settings.theme === "dark" ? (
                <Sun className="h-4 w-4" strokeWidth={1.5} />
              ) : (
                <Moon className="h-4 w-4" strokeWidth={1.5} />
              )}
            </button>
            <InstallAppButton compact />
            <Link
              href="/today"
              className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-desk-btn-primary px-3.5 text-xs font-medium text-desk-btn-primary-ink"
            >
              <span>Today</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] space-y-8 px-4 py-8 sm:px-8 sm:py-12">
        {/* Asymmetric Hero (60 / 40) */}
        <section className="grid gap-6 lg:grid-cols-[1.35fr_1fr] lg:items-center">
          <div className="space-y-5">
            <div className="glass-pill inline-flex items-center gap-2 px-3 py-1 font-mono-num text-xs text-desk-secondary">
              <span className="h-2 w-2 rounded-full bg-desk-emerald" />
              <span>Day {analytics.currentDayNumber}/75</span>
              <span>·</span>
              <span>{analytics.daysRemainingToEnd}d left</span>
            </div>

            <h1 className="text-3xl font-semibold tracking-[-0.025em] text-desk-ink sm:text-5xl sm:leading-[1.08]">
              Study workspace
            </h1>

            <p className="max-w-lg text-sm text-desk-secondary">
              75-day Java + DSA placement prep, LeetCode mastery, Sharpener Data Science, and spaced revisions.
            </p>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/today"
                className="btn-press inline-flex h-10 items-center gap-2 rounded-[10px] bg-desk-btn-primary px-5 text-xs font-medium text-desk-btn-primary-ink"
              >
                <span>Open Today</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </Link>
              <Link
                href="/dashboard"
                className="btn-press inline-flex h-10 items-center rounded-[10px] border border-desk-border-strong bg-desk-elevated px-5 text-xs font-medium text-desk-ink hover:border-desk-amber"
              >
                Overview
              </Link>
            </div>
          </div>

          <div className="glass-panel p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-desk-border pb-3">
              <span className="text-xs font-medium text-desk-secondary">Progress</span>
              <span className="font-mono-num text-xs text-desk-mute">
                {syncStatus === "synced_cloud" ? "Cloud synced" : "Saved"}
              </span>
            </div>

            <div className="grid grid-cols-[auto_1fr] items-center gap-6">
              <SemiRadialGauge
                pct={analytics.overallDsa.completionPct}
                label="Roadmap"
                sublabel={`${analytics.overallDsa.completedTasks}/${analytics.overallDsa.totalTasks}`}
                tone="emerald"
              />
              <div className="space-y-2.5 font-mono-num text-xs">
                <div className="flex justify-between">
                  <span className="text-desk-secondary">Day {analytics.currentDayNumber}</span>
                  <span className="text-desk-ink font-medium">{currentSummary?.completionPct ?? 0}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-desk-secondary">Streak</span>
                  <span className="text-desk-amber font-medium">{analytics.consistency.currentStreak}d</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-desk-secondary">Mastered</span>
                  <span className="text-desk-emerald font-medium">
                    {analytics.leetcode.independentlyMastered}/{analytics.leetcode.totalCatalog}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-desk-secondary">Revisions</span>
                  <span className="text-desk-ink">{analytics.revision.dueTodayCount + analytics.revision.overdueCount} due</span>
                </div>
              </div>
            </div>

            <div className="border-t border-desk-border pt-3 text-xs text-desk-secondary">
              <span className="font-medium text-desk-ink">Next:</span> {currentDay?.title} (
              {formatReadableDate(currentSummary?.date ?? analytics.logicalTodayIso, {
                day: "numeric",
                month: "short",
              })}
              )
            </div>
          </div>
        </section>

        {/* Compact 75-day Matrix Preview */}
        <section className="glass-panel p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-desk-ink">Consistency</h2>
            <Link href="/roadmap" className="font-mono-num text-xs text-desk-secondary hover:text-desk-amber">
              Roadmap &rarr;
            </Link>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {analytics.daySummaries.slice(0, 5).map((d) => (
              <ProductiveDayCell
                key={d.dayNumber}
                dayNumber={d.dayNumber}
                date={d.date}
                completionPct={d.completionPct}
                isMissed={d.isMissed}
                isToday={d.dayNumber === analytics.currentDayNumber && !analytics.isTodayExamBreak}
                href={`/today?day=${d.dayNumber}`}
                size="sm"
              />
            ))}
            <ProductiveDayCell
              dayNumber={null}
              date="2026-12-03..09"
              completionPct={0}
              isExamBreak
              size="sm"
            />
            {analytics.daySummaries.slice(5).map((d) => (
              <ProductiveDayCell
                key={d.dayNumber}
                dayNumber={d.dayNumber}
                date={d.date}
                completionPct={d.completionPct}
                isMissed={d.isMissed}
                isToday={d.dayNumber === analytics.currentDayNumber && !analytics.isTodayExamBreak}
                href={`/today?day=${d.dayNumber}`}
                size="sm"
              />
            ))}
          </div>
        </section>

        {/* Workspaces Grid */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-desk-ink">Sections</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {workspaces.map((w) => {
              const Icon = w.icon;
              return (
                <Link
                  key={w.href}
                  href={w.href}
                  className="glass-card btn-press flex items-start justify-between gap-3 p-5 hover:border-desk-amber/50"
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-desk-border bg-desk-elevated text-desk-amber">
                      <Icon className="h-4 w-4" strokeWidth={1.5} />
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-desk-ink">{w.title}</div>
                      <div className="mt-0.5 text-xs text-desk-secondary">{w.detail}</div>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono-num text-xs text-desk-mute">{w.meta}</span>
                </Link>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
