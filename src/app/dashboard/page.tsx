"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ProductiveDayCell } from "@/components/ProductiveDayCell";
import { StudyTimerWidget } from "@/components/StudyTimerWidget";
import { useStudyHub } from "@/context/StudyHubContext";
import { getTasksForDay } from "@/lib/analytics";
import { getDayByNumber } from "@/lib/roadmap";
import { EXAM_BREAK_LABEL, formatReadableDate, getSharpenerPlannedForDate } from "@/lib/schedule";

export default function DashboardPage() {
  const { state, analytics, updateTaskStatus } = useStudyHub();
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

  const upcomingEvents = useMemo(() => {
    const startIdx = Math.max(0, analytics.currentDayNumber - 1);
    return analytics.daySummaries.slice(startIdx, startIdx + 5).map((d) => {
      const sharp = getSharpenerPlannedForDate(
        d.date,
        state.settings.sharpenerSchedule,
        d.totalTasks
      );
      return {
        ...d,
        sharpenerMinutes: sharp.plannedMinutes,
      };
    });
  }, [analytics.currentDayNumber, analytics.daySummaries, state.settings.sharpenerSchedule]);

  const currentWeek = useMemo(() => {
    return (
      analytics.weeklyBuckets.find(
        (w) =>
          analytics.currentDayNumber >= w.startDay &&
          analytics.currentDayNumber <= w.endDay
      ) ?? analytics.weeklyBuckets[0]
    );
  }, [analytics.currentDayNumber, analytics.weeklyBuckets]);

  const totalTodayActual =
    analytics.studyTime.todayActualDsaMinutes +
    analytics.studyTime.todayActualSharpenerMinutes;
  const totalTodayPlanned =
    analytics.studyTime.todayPlannedDsaMinutes +
    analytics.studyTime.todayPlannedSharpenerMinutes;

  return (
    <AppShell
      title="Overview"
      subtitle={`Productive day ${analytics.currentDayNumber} of 75 · ${formatReadableDate(analytics.logicalTodayIso)} · ${analytics.daysRemainingToEnd} days remaining after today (${analytics.daysRemainingToEnd + 1} calendar dates incl. today)`}
    >
      <div className="space-y-8">
        {analytics.isTodayExamBreak && (
          <div className="logbook-card border-desk-amber/40 bg-exam-hatch p-4">
            <p className="font-mono-num text-xs font-medium text-desk-amber">
              {EXAM_BREAK_LABEL}
            </p>
            <p className="mt-1 text-sm text-desk-ink">
              No Java + DSA or Sharpener targets scheduled from 3 to 9 Dec 2026. Productive Day 6 resumes on 10 December 2026.
            </p>
          </div>
        )}

        {/* 4 Clean Numeric Stat Cards (Uncluttered: Label + Figure + Comparison) */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="logbook-card p-5">
            <div className="text-xs text-desk-secondary">75-day DSA progress</div>
            <div className="mt-2 font-mono-num text-[30px] font-medium leading-none text-desk-amber">
              {analytics.overallDsa.completionPct}%
            </div>
            <div className="mt-2 font-mono-num text-xs text-desk-mute">
              {analytics.overallDsa.completedTasks} of {analytics.overallDsa.totalTasks} tasks done
            </div>
          </div>

          <div className="logbook-card p-5">
            <div className="text-xs text-desk-secondary">Sharpener Data Science</div>
            <div className="mt-2 font-mono-num text-[30px] font-medium leading-none text-desk-ink">
              {analytics.sharpener.completionPct}%
            </div>
            <div className="mt-2 font-mono-num text-xs text-desk-mute">
              {analytics.sharpener.completedItems} of {analytics.sharpener.totalItems} items done
            </div>
          </div>

          <div className="logbook-card p-5">
            <div className="text-xs text-desk-secondary">Solved independently</div>
            <div className="mt-2 font-mono-num text-[30px] font-medium leading-none text-desk-emerald">
              {analytics.leetcode.independentSolved}
            </div>
            <div className="mt-2 font-mono-num text-xs text-desk-mute">
              {analytics.leetcode.independentlyMastered} mastered · {analytics.leetcode.aiAssisted} AI-assisted
            </div>
          </div>

          <div className="logbook-card p-5">
            <div className="text-xs text-desk-secondary">Spaced revisions</div>
            <div className="mt-2 font-mono-num text-[30px] font-medium leading-none text-desk-ink">
              {analytics.revision.dueTodayCount + analytics.revision.overdueCount}
              <span className="ml-1.5 text-sm font-normal text-desk-mute">due</span>
            </div>
            <div className="mt-2 font-mono-num text-xs text-desk-mute">
              {analytics.revision.activeQueueCount} scheduled · {(analytics.studyTime.totalMinutes / 60).toFixed(1)}h logged
            </div>
          </div>
        </section>

        {/* Moment: 75-Day Productive Logbook Matrix */}
        <section className="logbook-panel p-6">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-medium text-desk-ink">
                75-day productive logbook matrix
              </h2>
              <p className="mt-0.5 text-xs text-desk-secondary">
                Day 1 (28 Nov) &rarr; Day 5 (2 Dec) &rarr; Exam break (3–9 Dec) &rarr; Day 6 (10 Dec) &rarr; Day 75 (17 Feb)
              </p>
            </div>
            <Link
              href="/roadmap"
              className="font-mono-num text-xs text-desk-secondary hover:text-desk-amber"
            >
              View phases &rarr;
            </Link>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {analytics.daySummaries.slice(0, 5).map((d) => (
              <ProductiveDayCell
                key={d.dayNumber}
                dayNumber={d.dayNumber}
                date={d.date}
                completionPct={d.completionPct}
                isToday={d.dayNumber === analytics.currentDayNumber && !analytics.isTodayExamBreak}
                href={`/today?day=${d.dayNumber}`}
              />
            ))}
            <ProductiveDayCell
              dayNumber={null}
              date="2026-12-03..09"
              completionPct={0}
              isExamBreak
              title="3–9 Dec 2026: College examination break — no study activities"
            />
            {analytics.daySummaries.slice(5).map((d) => (
              <ProductiveDayCell
                key={d.dayNumber}
                dayNumber={d.dayNumber}
                date={d.date}
                completionPct={d.completionPct}
                isToday={d.dayNumber === analytics.currentDayNumber && !analytics.isTodayExamBreak}
                href={`/today?day=${d.dayNumber}`}
              />
            ))}
          </div>
        </section>

        {/* Asymmetric 2-Column Workspace: Today's Learning Plan + Timer & Ruled Summaries */}
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <section className="logbook-card min-w-0 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-desk-border pb-4">
              <div>
                <h2 className="text-base font-medium text-desk-ink">
                  Today&apos;s learning plan — Day {analytics.currentDayNumber}
                </h2>
                <p className="mt-0.5 text-xs text-desk-secondary">
                  {currentDay?.title} ({formatReadableDate(currentDay?.date ?? analytics.logicalTodayIso)}) · {totalTodayActual}/{totalTodayPlanned}m today
                </p>
              </div>
              <Link
                href="/today"
                className="btn-press inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-desk-border-strong bg-desk-elevated px-3 text-xs font-medium text-desk-ink hover:border-desk-amber"
              >
                <span>Full workspace</span>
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
                    className="mt-1 h-4 w-4 shrink-0 accent-[#e5a038]"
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
                    <div className="mt-1 flex flex-wrap items-center gap-2 font-mono-num text-xs text-desk-mute">
                      <span>{seed.taskType.replace(/_/g, " ")}</span>
                      <span>· ~{seed.estimatedMinutes}m</span>
                      {seed.difficulty && (
                        <span className="text-desk-secondary">· {seed.difficulty}</span>
                      )}
                    </div>
                  </div>
                </label>
              ))}
              {todayTasks.length > 7 && (
                <div className="pt-3 text-xs text-desk-secondary">
                  +{todayTasks.length - 7} more tasks on{" "}
                  <Link href="/today" className="text-desk-amber hover:underline">
                    Today&apos;s workspace
                  </Link>
                </div>
              )}
            </div>

            {/* Quiet Category Breakdown Strip (No nested boxes) */}
            <div className="mt-4 grid grid-cols-2 gap-4 border-t border-desk-border pt-4 text-xs sm:grid-cols-4">
              {(
                [
                  ["Videos", analytics.overallDsa.byType.video_lesson],
                  ["Coding", analytics.overallDsa.byType.coding_practice],
                  ["NQT full", analytics.overallDsa.byType.nqt_program],
                  ["Revision", analytics.overallDsa.byType.revision],
                ] as const
              ).map(([label, bucket]) => (
                <div key={label}>
                  <div className="text-desk-mute">{label}</div>
                  <div className="mt-0.5 font-mono-num font-medium text-desk-ink">
                    {bucket.completed}/{bucket.total} ({bucket.pct}%)
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="min-w-0 space-y-6">
            <StudyTimerWidget compact />

            {/* Spaced Repetition Quick Queue */}
            <section className="logbook-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium text-desk-ink">
                  Spaced-repetition queue
                </h2>
                <Link
                  href="/revision"
                  className="font-mono-num text-xs text-desk-secondary hover:text-desk-amber"
                >
                  Open workspace &rarr;
                </Link>
              </div>
              {(state.revisionEvents ?? []).filter((e) => e.status === "pending").length === 0 ? (
                <p className="text-xs leading-relaxed text-desk-secondary">
                  No active spaced revisions queued right now. Completing coding problems or NQT exercises automatically schedules R1–R5 reviews.
                </p>
              ) : (
                <ul className="divide-y divide-desk-border text-xs">
                  {(state.revisionEvents ?? [])
                    .filter((e) => e.status === "pending")
                    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
                    .slice(0, 4)
                    .map((ev) => (
                      <li key={ev.id} className="flex items-center justify-between gap-2 py-2">
                        <div className="min-w-0 truncate text-desk-ink">
                          <span className="mr-1.5 font-mono-num text-desk-amber">R{ev.revisionNumber}</span>
                          {ev.leetcodeNumber ? `#${ev.leetcodeNumber} ` : ""}
                          {ev.title}
                        </div>
                        <span
                          className={`shrink-0 font-mono-num ${
                            ev.dueDate <= analytics.logicalTodayIso
                              ? "text-desk-amber"
                              : "text-desk-mute"
                          }`}
                        >
                          {ev.dueDate}
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </section>

            {/* Weekly Summary (Quiet ruled card) */}
            <section className="logbook-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium text-desk-ink">
                  Weekly summary ({currentWeek?.weekLabel})
                </h2>
                <Link
                  href="/analytics"
                  className="font-mono-num text-xs text-desk-secondary hover:text-desk-amber"
                >
                  Charts &rarr;
                </Link>
              </div>
              <div className="grid grid-cols-3 gap-4 border-t border-desk-border pt-3 text-xs">
                <div>
                  <div className="text-desk-mute">Tasks</div>
                  <div className="mt-0.5 font-mono-num text-base font-medium text-desk-ink">
                    {currentWeek?.completedTasks}/{currentWeek?.assignedTasks}
                  </div>
                </div>
                <div>
                  <div className="text-desk-mute">DSA hours</div>
                  <div className="mt-0.5 font-mono-num text-base font-medium text-desk-ink">
                    {currentWeek?.actualDsaHours}h
                  </div>
                </div>
                <div>
                  <div className="text-desk-mute">Sharpener</div>
                  <div className="mt-0.5 font-mono-num text-base font-medium text-desk-ink">
                    {currentWeek?.actualSharpenerHours}h
                  </div>
                </div>
              </div>
            </section>

            {/* Pending & Overdue Recovery */}
            <section className="logbook-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium text-desk-ink">
                  Overdue recovery
                </h2>
                <Link
                  href="/today"
                  className="font-mono-num text-xs text-desk-secondary hover:text-desk-amber"
                >
                  Manage &rarr;
                </Link>
              </div>

              {overdueTasks.length === 0 ? (
                <p className="text-xs leading-relaxed text-desk-secondary">
                  No overdue tasks. Missed tasks queue here with safe rescheduling that preserves the 75-day sequence.
                </p>
              ) : (
                <ul className="divide-y divide-desk-border text-xs">
                  {overdueTasks.map(({ seed, state: tState }) => (
                    <li
                      key={seed.id}
                      className="flex items-center justify-between gap-2 py-2"
                    >
                      <span className="truncate text-desk-ink">{seed.title}</span>
                      <Link
                        href={`/today?day=${tState.assignedDayNumber}`}
                        className="shrink-0 font-mono-num text-desk-amber hover:underline"
                      >
                        Day {tState.assignedDayNumber}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Upcoming Schedule */}
            <section className="logbook-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium text-desk-ink">
                  Upcoming schedule
                </h2>
                <Link
                  href="/calendar"
                  className="font-mono-num text-xs text-desk-secondary hover:text-desk-amber"
                >
                  Calendar &rarr;
                </Link>
              </div>
              <ul className="divide-y divide-desk-border text-xs">
                {upcomingEvents.map((ev) => (
                  <li key={ev.dayNumber} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-desk-ink">
                        Day {ev.dayNumber}: {ev.title}
                      </div>
                      <div className="font-mono-num text-desk-mute">
                        {formatReadableDate(ev.date, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })}
                        {ev.sharpenerMinutes > 0
                          ? ` · Sharpener ${(ev.sharpenerMinutes / 60).toFixed(1)}h`
                          : ""}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono-num text-desk-mute">
                      {ev.completedTasks}/{ev.totalTasks}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
