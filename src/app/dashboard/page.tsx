"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarX2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ProductiveDayCell } from "@/components/ProductiveDayCell";
import { ScheduleAssistantModal } from "@/components/ScheduleAssistantModal";
import {
  ComparisonBarChart,
  SemiRadialGauge,
  TrendLineChart,
} from "@/components/StudyCharts";
import { StudyTimerWidget } from "@/components/StudyTimerWidget";
import { useStudyHub } from "@/context/StudyHubContext";
import { getTasksForDay } from "@/lib/analytics";
import { previewDec24Continuation, previewRestartSchedule } from "@/lib/reschedule";
import { getDayByNumber } from "@/lib/roadmap";
import { EXAM_BREAK_LABEL, formatReadableDate, getSharpenerPlannedForDate } from "@/lib/schedule";

export default function DashboardPage() {
  const { state, analytics, updateTaskStatus } = useStudyHub();
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleModalMode, setScheduleModalMode] = useState<"dec24" | "missed" | "restart">("missed");

  const currentDay = getDayByNumber(analytics.currentDayNumber);
  const todayTasks = useMemo(
    () => getTasksForDay(state, analytics.currentDayNumber),
    [state, analytics.currentDayNumber]
  );

  const overdueTasks = useMemo(() => {
    const list: ReturnType<typeof getTasksForDay> = [];
    for (const d of analytics.daySummaries) {
      if (d.date < analytics.logicalTodayIso && d.overdueTasks > 0) {
        const tasks = getTasksForDay(state, d.dayNumber).filter(
          (t) => t.state.status === "pending" || t.state.status === "in_progress"
        );
        list.push(...tasks);
      }
    }
    return list.slice(0, 6);
  }, [analytics.daySummaries, analytics.logicalTodayIso, state]);

  const restartPreview = useMemo(
    () => previewRestartSchedule(state, "2026-12-19"),
    [state]
  );
  const dec24Preview = useMemo(
    () => previewDec24Continuation(state),
    [state]
  );
  const useDec24Action =
    !dec24Preview.isAlreadyApplied && analytics.logicalTodayIso >= "2026-12-19";

  const upcomingDays = useMemo(() => {
    const startIdx = Math.max(0, analytics.currentDayNumber - 1);
    const missedSet = new Set((state.missedDays ?? []).map((m) => m.date));
    return analytics.daySummaries.slice(startIdx, startIdx + 5).map((d) => {
      const sharp = getSharpenerPlannedForDate(
        d.date,
        state.settings.sharpenerSchedule,
        d.totalTasks,
        analytics.effectiveEndDate,
        missedSet
      );
      return {
        ...d,
        sharpenerMinutes: sharp.plannedMinutes,
      };
    });
  }, [analytics.currentDayNumber, analytics.daySummaries, analytics.effectiveEndDate, state.missedDays, state.settings.sharpenerSchedule]);

  // Daily completion trend points from scheduled days up to current day + 2 (real data only)
  const dailyTrendPoints = useMemo(() => {
    const slice = analytics.daySummaries.slice(
      0,
      Math.min(analytics.daySummaries.length, Math.max(10, analytics.currentDayNumber + 2))
    );
    return slice.map((d) => ({
      label: `D${d.dayNumber}`,
      value: d.completionPct,
    }));
  }, [analytics.daySummaries, analytics.currentDayNumber]);

  const weeklyBarData = useMemo(
    () =>
      analytics.weeklyBuckets.map((w) => ({
        label: w.weekLabel,
        primary: w.completedTasks,
        secondary: w.assignedTasks,
      })),
    [analytics.weeklyBuckets]
  );

  const totalTodayActual =
    analytics.studyTime.todayActualDsaMinutes +
    analytics.studyTime.todayActualSharpenerMinutes;
  const totalTodayPlanned =
    analytics.studyTime.todayPlannedDsaMinutes +
    analytics.studyTime.todayPlannedSharpenerMinutes;

  return (
    <AppShell
      title="Overview"
      subtitle={`Day ${analytics.currentDayNumber}/75 · ${formatReadableDate(analytics.logicalTodayIso)} · Ends ${formatReadableDate(analytics.effectiveEndDate, { day: "numeric", month: "short", year: "numeric" })}`}
      headerAction={
        <button
          type="button"
          onClick={() => {
            setScheduleModalMode(
              useDec24Action
                ? "dec24"
                : restartPreview.hasUnfinishedBehindSchedule
                  ? "restart"
                  : "missed"
            );
            setScheduleModalOpen(true);
          }}
          className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-desk-border-strong bg-desk-elevated px-3 text-xs font-medium text-desk-ink hover:border-desk-amber"
        >
          <CalendarX2 className="h-3.5 w-3.5 text-desk-amber" strokeWidth={1.5} />
          <span>
            {useDec24Action
              ? "24 Dec (+14d)"
              : restartPreview.hasUnfinishedBehindSchedule
                ? "Reschedule"
                : "Mark Missed"}
          </span>
        </button>
      }
    >
      <div className="space-y-6">
        {analytics.isTodayExamBreak && (
          <div className="glass-card border-desk-amber/40 bg-exam-hatch p-4 text-xs">
            <span className="font-mono-num font-semibold text-desk-amber">
              {EXAM_BREAK_LABEL}
            </span>
            <span className="ml-2 text-desk-secondary">3–9 Dec 2026</span>
          </div>
        )}

        {/* 4 Concise Stat Cards */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="glass-card p-5">
            <div className="text-xs text-desk-secondary">Progress</div>
            <div className="mt-2 font-mono-num text-[28px] font-semibold leading-none text-desk-amber">
              {analytics.overallDsa.completionPct}%
            </div>
            <div className="mt-2 font-mono-num text-xs text-desk-mute">
              {analytics.overallDsa.completedTasks}/{analytics.overallDsa.totalTasks} tasks
            </div>
          </div>

          <div className="glass-card p-5">
            <div className="text-xs text-desk-secondary">Streak</div>
            <div className="mt-2 font-mono-num text-[28px] font-semibold leading-none text-desk-emerald">
              {analytics.consistency.currentStreak}d
            </div>
            <div className="mt-2 font-mono-num text-xs text-desk-mute">
              Best {analytics.consistency.longestStreak}d · Missed {analytics.consistency.missedDays}d
            </div>
          </div>

          <div className="glass-card p-5">
            <div className="text-xs text-desk-secondary">LeetCode</div>
            <div className="mt-2 font-mono-num text-[28px] font-semibold leading-none text-desk-ink">
              {analytics.leetcode.independentSolved}
              <span className="ml-1 text-sm font-normal text-desk-mute">
                /{analytics.leetcode.totalCatalog}
              </span>
            </div>
            <div className="mt-2 font-mono-num text-xs text-desk-mute">
              {analytics.leetcode.independentlyMastered} mastered · {analytics.leetcode.aiAssisted} AI
            </div>
          </div>

          <div className="glass-card p-5">
            <div className="text-xs text-desk-secondary">Revisions</div>
            <div className="mt-2 font-mono-num text-[28px] font-semibold leading-none text-desk-ink">
              {analytics.revision.dueTodayCount + analytics.revision.overdueCount}
              <span className="ml-1 text-sm font-normal text-desk-mute">due</span>
            </div>
            <div className="mt-2 font-mono-num text-xs text-desk-mute">
              {analytics.revision.activeQueueCount} scheduled · {(analytics.studyTime.totalMinutes / 60).toFixed(1)}h logged
            </div>
          </div>
        </section>

        {/* Consistency & Progress Charts */}
        <section className="grid gap-6 lg:grid-cols-3">
          <div className="glass-panel min-w-0 p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-desk-border pb-3">
              <h2 className="text-sm font-semibold text-desk-ink">Completion</h2>
              <span className="font-mono-num text-xs text-desk-mute">Daily %</span>
            </div>
            <TrendLineChart
              points={dailyTrendPoints}
              primaryLabel="Completion"
              unit="%"
              height={176}
            />
          </div>

          <div className="glass-panel min-w-0 p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-desk-border pb-3">
              <h2 className="text-sm font-semibold text-desk-ink">Consistency</h2>
              <span className="font-mono-num text-xs text-desk-emerald">
                {analytics.consistency.weeklyConsistencyPct}% recent
              </span>
            </div>
            <ComparisonBarChart
              data={weeklyBarData}
              primaryLabel="Done"
              secondaryLabel="Planned"
              height={176}
            />
          </div>

          <div className="glass-panel flex flex-col justify-between p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-desk-border pb-3">
              <h2 className="text-sm font-semibold text-desk-ink">Roadmap</h2>
              <span className="font-mono-num text-xs text-desk-mute">
                {analytics.consistency.plannedDaysTotal}d plan
              </span>
            </div>
            <SemiRadialGauge
              pct={analytics.consistency.overallRoadmapPct}
              label="Completed"
              sublabel={`${analytics.consistency.completedDays} done · ${analytics.consistency.remainingDays} left`}
              tone="emerald"
            />
            <div className="grid grid-cols-3 gap-2 border-t border-desk-border pt-3 text-center font-mono-num text-xs">
              <div>
                <div className="text-desk-mute">Planned</div>
                <div className="font-semibold text-desk-ink">
                  {analytics.consistency.plannedDaysToDate}
                </div>
              </div>
              <div>
                <div className="text-desk-mute">Done</div>
                <div className="font-semibold text-desk-emerald">
                  {analytics.consistency.completedDays}
                </div>
              </div>
              <div>
                <div className="text-desk-mute">Missed</div>
                <div className="font-semibold text-desk-danger">
                  {analytics.consistency.missedDays}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 75-Day Matrix */}
        <section className="glass-panel p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-desk-ink">Matrix</h2>
            <Link
              href="/roadmap"
              className="font-mono-num text-xs text-desk-secondary hover:text-desk-amber"
            >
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
              />
            ))}
            <ProductiveDayCell
              dayNumber={null}
              date="2026-12-03..09"
              completionPct={0}
              isExamBreak
              title="3–9 Dec 2026: Exam break"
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
              />
            ))}
          </div>
        </section>

        {/* Bottom Workspace Split: Today & Right Summary */}
        <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
          <section className="glass-panel min-w-0 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-desk-border pb-3">
              <div>
                <h2 className="text-base font-semibold text-desk-ink">
                  Today · Day {analytics.currentDayNumber}
                </h2>
                <p className="mt-0.5 text-xs text-desk-secondary">
                  {currentDay?.title} · {totalTodayActual}/{totalTodayPlanned}m
                </p>
              </div>
              <Link
                href="/today"
                className="btn-press inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-desk-border-strong bg-desk-elevated px-3 text-xs font-medium text-desk-ink hover:border-desk-amber"
              >
                <span>Open</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
              </Link>
            </div>

            <div className="divide-y divide-desk-border">
              {todayTasks.slice(0, 7).map(({ seed, state: tState }) => (
                <label
                  key={seed.id}
                  className="flex cursor-pointer items-start gap-3 py-3 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={tState.status === "completed"}
                    onChange={(e) =>
                      updateTaskStatus(
                        seed.id,
                        e.target.checked ? "completed" : "pending"
                      )
                    }
                    className="mt-1 h-4 w-4 shrink-0 accent-[var(--amber)]"
                  />
                  <div className="min-w-0 flex-1">
                    <span
                      className={
                        tState.status === "completed"
                          ? "text-desk-mute line-through"
                          : "text-desk-ink"
                      }
                    >
                      {seed.title}
                    </span>
                    <div className="mt-0.5 font-mono-num text-[11px] text-desk-mute">
                      {seed.taskType.replace(/_/g, " ")} · ~{seed.estimatedMinutes}m
                    </div>
                  </div>
                </label>
              ))}
              {todayTasks.length > 7 && (
                <div className="pt-3 text-xs text-desk-secondary">
                  +{todayTasks.length - 7} more on{" "}
                  <Link href="/today" className="text-desk-amber hover:underline">
                    Today
                  </Link>
                </div>
              )}
            </div>
          </section>

          <div className="min-w-0 space-y-5">
            <StudyTimerWidget compact defaultDayNumber={analytics.currentDayNumber} />

            <section className="glass-panel p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-desk-border pb-3">
                <h2 className="text-sm font-semibold text-desk-ink">Upcoming</h2>
                <Link href="/calendar" className="font-mono-num text-xs text-desk-secondary hover:text-desk-amber">
                  Calendar &rarr;
                </Link>
              </div>
              <div className="divide-y divide-desk-border text-xs">
                {upcomingDays.map((d) => (
                  <Link
                    key={d.dayNumber}
                    href={`/today?day=${d.dayNumber}`}
                    className="flex items-center justify-between gap-2 py-2 hover:text-desk-amber"
                  >
                    <span className="truncate text-desk-ink">
                      Day {d.dayNumber} · {d.title}
                    </span>
                    <span className="shrink-0 font-mono-num text-desk-mute">{d.date.slice(5)}</span>
                  </Link>
                ))}
              </div>
            </section>

            {overdueTasks.length > 0 && (
              <section className="glass-panel p-5 space-y-2 border-desk-danger/30">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-desk-danger">Overdue</h2>
                  <span className="font-mono-num text-xs text-desk-danger">
                    {analytics.overallDsa.overdueTasks}
                  </span>
                </div>
                <div className="divide-y divide-desk-border text-xs">
                  {overdueTasks.slice(0, 4).map(({ seed, state: tState }) => (
                    <Link
                      key={seed.id}
                      href={`/today?day=${tState.assignedDayNumber}`}
                      className="flex items-center justify-between gap-2 py-2 hover:text-desk-amber"
                    >
                      <span className="truncate text-desk-ink">{seed.title}</span>
                      <span className="shrink-0 font-mono-num text-desk-danger">
                        Day {tState.assignedDayNumber}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      <ScheduleAssistantModal
        open={scheduleModalOpen}
        initialMode={scheduleModalMode}
        defaultDate={analytics.logicalTodayIso}
        onClose={() => setScheduleModalOpen(false)}
      />
    </AppShell>
  );
}
