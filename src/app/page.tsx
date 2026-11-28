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
import { getDayByNumber } from "@/lib/roadmap";
import { EXAM_BREAK_LABEL, formatReadableDate } from "@/lib/schedule";

export default function PersonalHomePage() {
  const { state, analytics, syncStatus, updateSettings } = useStudyHub();
  const currentDay = getDayByNumber(analytics.currentDayNumber);
  const currentSummary = analytics.daySummaries.find(
    (d) => d.dayNumber === analytics.currentDayNumber
  );

  const daysAfterToday = analytics.daysRemainingToEnd;
  const calendarDatesInclusive = daysAfterToday + 1;
  const moduleCount = analytics.sharpener.totalModules;
  const moduleLabel = `${moduleCount} ${moduleCount === 1 ? "module" : "modules"}`;

  const workspaces = [
    {
      href: "/today",
      icon: BookOpen,
      title: "Today's workspace",
      detail: "Sigma 9.0 lessons, Apna/Striver practice, NQT full programs, and timer",
      meta: `Day ${analytics.currentDayNumber}`,
    },
    {
      href: "/leetcode",
      icon: Code2,
      title: "LeetCode tracker",
      detail: "263 roadmap problems with attempt history and 2-solve, 3-day mastery rules",
      meta: `${analytics.leetcode.totalCatalog} problems`,
    },
    {
      href: "/revision",
      icon: RotateCcw,
      title: "Revision center",
      detail: "Spaced repetition (1, 3, 7, 14, 30d), AI-assisted queue, and 2-solve mastery",
      meta: `${analytics.revision.activeQueueCount} scheduled`,
    },
    {
      href: "/sharpener",
      icon: GraduationCap,
      title: "Sharpener Data Science",
      detail: "Editable course modules, lesson links, assignments, and weekly cadence",
      meta: moduleLabel,
    },
    {
      href: "/calendar",
      icon: Calendar,
      title: "Study calendar",
      detail: "28 Nov 2026 – 17 Feb 2027 schedule with 3–9 Dec exam break isolated",
      meta: "75 days",
    },
    {
      href: "/analytics",
      icon: BarChart3,
      title: "Preparation telemetry",
      detail: "Weekly task velocity, study hours, LeetCode mastery, and consistency heatmap",
      meta: `${(analytics.studyTime.totalMinutes / 60).toFixed(1)}h logged`,
    },
  ];

  return (
    <div className="min-h-screen bg-desk-bg text-desk-ink">
      {/* Quiet 56px Top Header */}
      <header className="border-b border-desk-border bg-desk-bg">
        <div className="mx-auto flex h-14 max-w-[1320px] items-center justify-between gap-4 px-4 sm:px-8">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-desk-border-strong bg-desk-surface font-mono-num text-xs font-medium text-desk-amber">
              S
            </span>
            <span className="truncate text-base font-medium text-desk-ink">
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
              aria-label="Toggle color theme"
              className="btn-press inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-xs text-desk-secondary hover:text-desk-ink"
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
            <InstallAppButton compact />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] space-y-12 px-4 py-10 sm:px-8 sm:py-16">
        {/* Asymmetric Hero: Editorial Left + Live 75-Day Logbook Matrix Right */}
        <section className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div className="min-w-0 space-y-6">
            <div className="flex flex-wrap items-center gap-2 font-mono-num text-xs text-desk-secondary">
              <span className="text-desk-amber">
                {analytics.isTodayExamBreak
                  ? EXAM_BREAK_LABEL
                  : `Productive day ${analytics.currentDayNumber} of 75`}
              </span>
              <span className="text-desk-mute">·</span>
              <span>{formatReadableDate(analytics.logicalTodayIso)}</span>
              <span className="text-desk-mute">·</span>
              <span className="text-desk-mute">
                {syncStatus === "synced_cloud" ? "Cloud synced" : "Local DB"}
              </span>
            </div>

            <h1 className="text-[36px] font-medium leading-[1.06] tracking-[-0.025em] text-desk-ink sm:text-[52px]">
              75 days of Java, DSA, and Data Science
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-desk-secondary sm:text-lg">
              Subha&apos;s personal placement-preparation logbook from 28 November 2026 to 17 February 2027, tracking daily assignments, independent LeetCode mastery, Sharpener modules, and real study hours.
            </p>

            {/* Exactly 1 Primary + 1 Secondary Action */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/dashboard"
                className="btn-press inline-flex h-11 items-center gap-2 rounded-[8px] bg-desk-btn-primary px-5 text-sm font-medium text-desk-btn-primary-ink hover:opacity-90"
              >
                <span>Open my dashboard</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </Link>
              <Link
                href="/today"
                className="btn-press inline-flex h-11 items-center gap-2 rounded-[8px] border border-desk-border-strong bg-desk-elevated px-5 text-sm font-medium text-desk-ink hover:border-desk-amber"
              >
                <span>Today&apos;s workspace</span>
              </Link>
            </div>
          </div>

          {/* Moment: Live Logbook Preview Panel */}
          <div className="logbook-panel min-w-0 p-6 space-y-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-desk-border pb-4">
              <div>
                <div className="text-xs text-desk-secondary">
                  Countdown to Day 75 (17 Feb 2027)
                </div>
                <div className="mt-1 font-mono-num text-[32px] font-medium leading-none text-desk-amber">
                  {daysAfterToday} days
                </div>
                <div className="mt-1.5 font-mono-num text-xs text-desk-mute">
                  {daysAfterToday} days remaining after today · {calendarDatesInclusive} calendar dates incl. today
                </div>
              </div>
              <Link
                href="/roadmap"
                className="font-mono-num text-xs text-desk-secondary hover:text-desk-amber"
              >
                Full roadmap &rarr;
              </Link>
            </div>

            {/* Clean Typographic Progress Strip (No nested boxes) */}
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
              <div>
                <div className="text-xs text-desk-mute">Java + DSA</div>
                <div className="mt-1 font-mono-num text-2xl font-medium text-desk-ink">
                  {analytics.overallDsa.completionPct}%
                </div>
                <div className="font-mono-num text-xs text-desk-mute">
                  {analytics.overallDsa.completedTasks}/{analytics.overallDsa.totalTasks}
                </div>
              </div>
              <div>
                <div className="text-xs text-desk-mute">Sharpener</div>
                <div className="mt-1 font-mono-num text-2xl font-medium text-desk-ink">
                  {analytics.sharpener.completionPct}%
                </div>
                <div className="font-mono-num text-xs text-desk-mute">
                  {analytics.sharpener.totalItems === 0
                    ? moduleLabel
                    : `${analytics.sharpener.completedItems}/${analytics.sharpener.totalItems}`}
                </div>
              </div>
              <div>
                <div className="text-xs text-desk-mute">Solved alone</div>
                <div className="mt-1 font-mono-num text-2xl font-medium text-desk-emerald">
                  {analytics.leetcode.independentSolved}
                </div>
                <div className="font-mono-num text-xs text-desk-mute">
                  {analytics.leetcode.independentlyMastered} mastered
                </div>
              </div>
              <div>
                <div className="text-xs text-desk-mute">Revision queue</div>
                <div className="mt-1 font-mono-num text-2xl font-medium text-desk-amber">
                  {analytics.revision.activeQueueCount}
                </div>
                <div className="font-mono-num text-xs text-desk-mute">
                  {analytics.revision.dueTodayCount + analytics.revision.overdueCount} due · {analytics.leetcode.aiAssisted} AI
                </div>
              </div>
            </div>

            {/* Signature: 75-Day Graph-Paper Matrix */}
            <div className="space-y-2.5 border-t border-desk-border pt-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-desk-secondary">75-day logbook matrix</span>
                <span className="font-mono-num text-desk-mute">
                  3–9 Dec exam break isolated
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {analytics.daySummaries.slice(0, 5).map((d) => (
                  <ProductiveDayCell
                    key={d.dayNumber}
                    dayNumber={d.dayNumber}
                    date={d.date}
                    completionPct={d.completionPct}
                    isToday={
                      d.dayNumber === analytics.currentDayNumber &&
                      !analytics.isTodayExamBreak
                    }
                    href={`/today?day=${d.dayNumber}`}
                    size="sm"
                  />
                ))}
                <ProductiveDayCell
                  dayNumber={null}
                  date="2026-12-03 to 2026-12-09"
                  completionPct={0}
                  isExamBreak
                  size="sm"
                  title="3–9 Dec 2026: College examination break — no study activities"
                />
                {analytics.daySummaries.slice(5).map((d) => (
                  <ProductiveDayCell
                    key={d.dayNumber}
                    dayNumber={d.dayNumber}
                    date={d.date}
                    completionPct={d.completionPct}
                    isToday={
                      d.dayNumber === analytics.currentDayNumber &&
                      !analytics.isTodayExamBreak
                    }
                    href={`/today?day=${d.dayNumber}`}
                    size="sm"
                  />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Below Fold: Today's Agenda Summary + Ruled Workspace Index */}
        <section className="grid gap-10 border-t border-desk-border pt-10 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-4">
            <h2 className="text-lg font-medium text-desk-ink">
              {analytics.isTodayExamBreak
                ? "Examination break window"
                : `Day ${analytics.currentDayNumber}: ${currentDay?.title ?? ""}`}
            </h2>
            {analytics.isTodayExamBreak ? (
              <p className="text-sm leading-relaxed text-desk-secondary">
                No Java + DSA or Sharpener targets are scheduled from 3 to 9 December 2026. Productive Day 6 resumes on 10 December 2026.
              </p>
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-desk-secondary">
                  Today allocates {(analytics.studyTime.todayPlannedDsaMinutes / 60).toFixed(1)}h for Java + DSA ({currentSummary?.completedTasks ?? 0}/{currentSummary?.totalTasks ?? 0} tasks done) and {(analytics.studyTime.todayPlannedSharpenerMinutes / 60).toFixed(1)}h for Sharpener Data Science.
                </p>
                {currentDay?.workloadNote && (
                  <p className="border-l-2 border-desk-amber pl-3 text-xs leading-relaxed text-desk-secondary">
                    {currentDay.workloadNote}
                  </p>
                )}
                <Link
                  href="/today"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-desk-amber hover:underline"
                >
                  <span>Open Day {analytics.currentDayNumber} checklist</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                </Link>
              </div>
            )}
          </div>

          <div className="divide-y divide-desk-border border-y border-desk-border">
            {workspaces.map((ws) => {
              const Icon = ws.icon;
              return (
                <Link
                  key={ws.href}
                  href={ws.href}
                  className="btn-press group flex items-center justify-between gap-4 py-3.5 hover:bg-desk-surface/60 sm:px-3"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center">
                      <Icon
                        className="h-4 w-4 text-desk-mute group-hover:text-desk-amber"
                        strokeWidth={1.5}
                      />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-desk-ink group-hover:text-desk-amber">
                        {ws.title}
                      </div>
                      <div className="text-xs text-desk-secondary">
                        {ws.detail}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono-num text-xs text-desk-mute">
                    {ws.meta}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </main>

      <footer className="border-t border-desk-border py-6">
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-2 px-4 text-xs text-desk-mute sm:px-8">
          <span>Subha&apos;s Study Hub · 28 Nov 2026 – 17 Feb 2027</span>
          <span>
            Redesigned with unslop by{" "}
            <a
              href="https://x.com/heydamir"
              target="_blank"
              rel="noreferrer"
              className="hover:text-desk-secondary"
            >
              @heydamir
            </a>{" "}
            (CC BY 4.0)
          </span>
        </div>
      </footer>
    </div>
  );
}
