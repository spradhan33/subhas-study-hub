"use client";

import React, { useMemo } from "react";
import { AppShell } from "@/components/AppShell";
import { ProductiveDayCell } from "@/components/ProductiveDayCell";
import {
  ComparisonBarChart,
  DonutChart,
  SemiRadialGauge,
  TrendLineChart,
} from "@/components/StudyCharts";
import { useStudyHub } from "@/context/StudyHubContext";
import { formatReadableDate } from "@/lib/schedule";

export default function AnalyticsPage() {
  const { state, analytics } = useStudyHub();

  const weeklyBarData = useMemo(
    () =>
      analytics.weeklyBuckets.map((w) => ({
        label: w.weekLabel,
        primary: w.completedTasks,
        secondary: w.assignedTasks,
      })),
    [analytics.weeklyBuckets]
  );

  const weeklyHoursData = useMemo(
    () =>
      analytics.weeklyBuckets.map((w) => ({
        label: w.weekLabel,
        primary: Number((w.actualDsaHours + w.actualSharpenerHours).toFixed(1)),
        secondary: w.plannedHours,
      })),
    [analytics.weeklyBuckets]
  );

  const cumulativePoints = useMemo(() => {
    let runningCompleted = 0;
    const total = Math.max(1, analytics.overallDsa.totalTasks);
    return analytics.daySummaries.map((d) => {
      runningCompleted += d.completedTasks;
      return {
        label: `D${d.dayNumber}`,
        value: Math.round((100 * runningCompleted) / total),
      };
    });
  }, [analytics.daySummaries, analytics.overallDsa.totalTasks]);

  const lcSegments = [
    { label: "Mastered", value: analytics.leetcode.independentlyMastered, color: "#0f8b6d" },
    { label: "Accepted (1x)", value: analytics.leetcode.byStatus.accepted_independently, color: "#34c78d" },
    { label: "AI-assisted", value: analytics.leetcode.aiAssisted, color: "#d95b38" },
    { label: "Needs rev.", value: analytics.leetcode.byStatus.needs_revision, color: "#dc2626" },
    { label: "Pending", value: analytics.leetcode.byStatus.not_started, color: "rgba(120,124,134,0.28)" },
  ];

  return (
    <AppShell
      title="Analytics"
      subtitle={`${analytics.effectiveStartDate} to ${analytics.effectiveEndDate} · Real saved metrics`}
    >
      <div className="space-y-6">
        {/* Summary KPI Strip */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="glass-card p-5">
            <div className="text-xs text-desk-secondary">Java + DSA</div>
            <div className="mt-2 font-mono-num text-[28px] font-semibold leading-none text-desk-amber">
              {(analytics.studyTime.dsaMinutes / 60).toFixed(1)}h
            </div>
            <div className="mt-2 font-mono-num text-xs text-desk-mute">
              {analytics.overallDsa.completedTasks}/{analytics.overallDsa.totalTasks} tasks
            </div>
          </div>

          <div className="glass-card p-5">
            <div className="text-xs text-desk-secondary">Sharpener</div>
            <div className="mt-2 font-mono-num text-[28px] font-semibold leading-none text-desk-emerald">
              {(analytics.studyTime.sharpenerMinutes / 60).toFixed(1)}h
            </div>
            <div className="mt-2 font-mono-num text-xs text-desk-mute">
              {analytics.sharpener.completedItems}/{analytics.sharpener.totalItems} items
            </div>
          </div>

          <div className="glass-card p-5">
            <div className="text-xs text-desk-secondary">Streak</div>
            <div className="mt-2 font-mono-num text-[28px] font-semibold leading-none text-desk-ink">
              {analytics.consistency.currentStreak}d
            </div>
            <div className="mt-2 font-mono-num text-xs text-desk-mute">
              Best {analytics.consistency.longestStreak}d · {analytics.consistency.missedDays}d missed
            </div>
          </div>

          <div className="glass-card p-5">
            <div className="text-xs text-desk-secondary">Sessions</div>
            <div className="mt-2 font-mono-num text-[28px] font-semibold leading-none text-desk-ink">
              {(analytics.studyTime.totalMinutes / 60).toFixed(1)}h
            </div>
            <div className="mt-2 font-mono-num text-xs text-desk-mute">
              {analytics.studyTime.totalSessions} saved
            </div>
          </div>
        </section>

        {/* Primary Telemetry Split */}
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="glass-panel min-w-0 p-5 sm:p-6 space-y-4 lg:col-span-2">
            <div className="flex items-center justify-between border-b border-desk-border pb-3">
              <h2 className="text-sm font-semibold text-desk-ink">Velocity</h2>
              <span className="font-mono-num text-xs text-desk-mute">Completed vs Planned</span>
            </div>
            <ComparisonBarChart
              data={weeklyBarData}
              primaryLabel="Completed"
              secondaryLabel="Planned"
              height={210}
            />
          </section>

          <section className="glass-panel min-w-0 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-desk-border pb-3">
              <h2 className="text-sm font-semibold text-desk-ink">LeetCode</h2>
              <span className="font-mono-num text-xs text-desk-mute">
                {analytics.leetcode.totalCatalog} problems
              </span>
            </div>
            <DonutChart
              segments={lcSegments}
              centerValue={analytics.leetcode.independentSolved}
              centerLabel="Solved"
            />
          </section>
        </div>

        {/* Hours & Cumulative Curve */}
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="glass-panel min-w-0 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-desk-border pb-3">
              <h2 className="text-sm font-semibold text-desk-ink">Hours</h2>
              <span className="font-mono-num text-xs text-desk-mute">Logged vs Target</span>
            </div>
            <ComparisonBarChart
              data={weeklyHoursData}
              primaryLabel="Logged"
              secondaryLabel="Planned"
              unit="h"
              height={176}
            />
          </section>

          <section className="glass-panel min-w-0 p-5 sm:p-6 space-y-4 lg:col-span-2">
            <div className="flex items-center justify-between border-b border-desk-border pb-3">
              <h2 className="text-sm font-semibold text-desk-ink">Cumulative</h2>
              <span className="font-mono-num text-xs text-desk-amber">
                {analytics.overallDsa.completionPct}% done
              </span>
            </div>
            {analytics.overallDsa.completedTasks === 0 ? (
              <div className="flex h-40 items-center justify-center rounded-[12px] border border-desk-border bg-desk-elevated/40 text-xs text-desk-mute">
                No completed tasks recorded yet.
              </div>
            ) : (
              <TrendLineChart
                points={cumulativePoints}
                primaryLabel="Cumulative"
                unit="%"
                height={176}
              />
            )}
          </section>
        </div>

        {/* Consistency Heatmap + Radial Summary */}
        <section className="glass-panel p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-desk-border pb-3">
            <div>
              <h2 className="text-sm font-semibold text-desk-ink">Consistency</h2>
              <p className="mt-0.5 font-mono-num text-xs text-desk-mute">
                {analytics.effectiveStartDate} — {analytics.effectiveEndDate} · Done {analytics.consistency.completedDays}d · Missed {analytics.consistency.missedDays}d · Left {analytics.consistency.remainingDays}d
              </p>
            </div>
            <SemiRadialGauge
              pct={analytics.consistency.weeklyConsistencyPct}
              label="Weekly"
              tone="emerald"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {analytics.heatmapDays.map((cell) => (
              <ProductiveDayCell
                key={cell.date}
                dayNumber={cell.dayNumber}
                date={cell.date}
                completionPct={cell.completionPct}
                isExamBreak={cell.isExamBreak}
                isMissed={cell.isMissed}
                isToday={cell.date === analytics.logicalTodayIso}
                size="sm"
                href={cell.dayNumber ? `/today?day=${cell.dayNumber}` : undefined}
                title={
                  cell.isExamBreak
                    ? `${cell.date}: Exam break`
                    : cell.isMissed
                      ? `${cell.date}: Missed (${cell.missedReason ?? "shifted"})`
                      : `Day ${cell.dayNumber} (${cell.date}): ${cell.completionPct}% done, ${cell.studyMinutes}m`
                }
              />
            ))}
          </div>
        </section>

        {/* Phases & Topics */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="glass-panel min-w-0 p-5 space-y-4">
            <h2 className="border-b border-desk-border pb-3 text-sm font-semibold text-desk-ink">
              Phases
            </h2>
            <div className="space-y-3 text-xs">
              {analytics.phaseSummaries.map((ph) => (
                <div key={ph.phaseNumber} className="space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="truncate font-medium text-desk-ink">
                      P{ph.phaseNumber} · {ph.objective}
                    </span>
                    <span className="shrink-0 font-mono-num text-desk-mute">
                      {ph.completedTasks}/{ph.totalTasks} ({ph.pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-desk-border">
                    <div className="h-full bg-desk-amber" style={{ width: `${ph.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="glass-panel min-w-0 p-5 space-y-3">
            <h2 className="border-b border-desk-border pb-3 text-sm font-semibold text-desk-ink">
              Topics
            </h2>
            <div className="max-h-72 divide-y divide-desk-border overflow-y-auto text-xs">
              {analytics.topicSummaries.map((t) => (
                <div key={t.topic} className="flex items-center justify-between gap-2 py-2.5">
                  <span className="text-desk-ink">{t.topic}</span>
                  <div className="shrink-0 font-mono-num text-desk-mute">
                    {t.completedTasks}/{t.totalTasks} · LC {t.problemsMasteredOrAccepted}/{t.problemsTotal}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Sessions */}
        <section className="glass-panel p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-desk-border pb-3">
            <h2 className="text-sm font-semibold text-desk-ink">Sessions</h2>
            <span className="font-mono-num text-xs text-desk-mute">
              {state.studySessions.length}
            </span>
          </div>
          {state.studySessions.length === 0 ? (
            <p className="text-xs text-desk-mute">No timer sessions yet.</p>
          ) : (
            <div className="divide-y divide-desk-border text-xs">
              {state.studySessions.slice(0, 25).map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <span className="font-mono-num text-desk-amber">
                      {formatReadableDate(s.date, { day: "numeric", month: "short" })}
                    </span>{" "}
                    <span className="font-medium text-desk-ink">
                      {s.track === "java_dsa" ? "Java + DSA" : "Sharpener"}
                    </span>
                    {s.taskTitle && <span className="text-desk-secondary"> · {s.taskTitle}</span>}
                  </div>
                  <span className="font-mono-num text-desk-emerald">{s.durationMinutes}m</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
