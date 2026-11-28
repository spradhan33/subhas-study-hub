"use client";

import React from "react";
import { AppShell } from "@/components/AppShell";
import { ProductiveDayCell } from "@/components/ProductiveDayCell";
import { useStudyHub } from "@/context/StudyHubContext";
import { formatReadableDate } from "@/lib/schedule";

export default function AnalyticsPage() {
  const { state, analytics } = useStudyHub();

  const hasTaskActivity = analytics.overallDsa.completedTasks > 0;
  const hasStudyHours = analytics.studyTime.totalMinutes > 0;

  const lcSegments = [
    { label: "Mastered", value: analytics.leetcode.independentlyMastered, color: "#4cc38a" },
    { label: "Accepted (1x)", value: analytics.leetcode.byStatus.accepted_independently, color: "#7ad4aa" },
    { label: "AI-assisted", value: analytics.leetcode.aiAssisted, color: "#e5a038" },
    { label: "Needs revision", value: analytics.leetcode.byStatus.needs_revision, color: "#e5484d" },
    { label: "Pending", value: analytics.leetcode.byStatus.not_started, color: "#323236" },
  ];
  const lcTotal = Math.max(1, lcSegments.reduce((s, x) => s + x.value, 0));

  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;
  const arcs = lcSegments.map((seg) => {
    const length = (seg.value / lcTotal) * circumference;
    const arc = { ...seg, length, offset: cumulativeOffset };
    cumulativeOffset += length;
    return arc;
  });

  const maxWeeklyTasks = Math.max(
    10,
    ...analytics.weeklyBuckets.map((w) => w.assignedTasks)
  );
  const yTicksTasks = [0, Math.round(maxWeeklyTasks * 0.5), maxWeeklyTasks];

  const maxWeeklyHours = Math.max(
    1,
    ...analytics.weeklyBuckets.map((w) =>
      Math.max(w.plannedHours, w.actualDsaHours + w.actualSharpenerHours)
    )
  );

  const cumulativePoints = (() => {
    let runningCompleted = 0;
    const total = Math.max(1, analytics.overallDsa.totalTasks);
    return analytics.daySummaries.map((d, idx) => {
      runningCompleted += d.completedTasks;
      const x = (idx / Math.max(1, analytics.daySummaries.length - 1)) * 540 + 40;
      const y = 140 - (runningCompleted / total) * 116;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
  })();

  return (
    <AppShell
      title="Analytics and preparation telemetry"
      subtitle="All metrics derived from saved database records · Zero fabricated sample charts"
    >
      <div className="space-y-6">
        {/* Top Study-Time Distribution */}
        <section className="grid gap-4 sm:grid-cols-3">
          <div className="logbook-card p-5">
            <div className="text-xs text-desk-secondary">Java + DSA logged hours</div>
            <div className="mt-2 font-mono-num text-[30px] font-medium leading-none text-desk-amber">
              {(analytics.studyTime.dsaMinutes / 60).toFixed(1)}h
            </div>
          </div>
          <div className="logbook-card p-5">
            <div className="text-xs text-desk-secondary">Sharpener Data Science hours</div>
            <div className="mt-2 font-mono-num text-[30px] font-medium leading-none text-desk-emerald">
              {(analytics.studyTime.sharpenerMinutes / 60).toFixed(1)}h
            </div>
          </div>
          <div className="logbook-card p-5">
            <div className="text-xs text-desk-secondary">Combined recorded hours</div>
            <div className="mt-2 font-mono-num text-[30px] font-medium leading-none text-desk-ink">
              {(analytics.studyTime.totalMinutes / 60).toFixed(1)}h
            </div>
            <div className="mt-2 font-mono-num text-xs text-desk-mute">
              {analytics.studyTime.totalSessions} saved timer sessions
            </div>
          </div>
        </section>

        {/* Dominant 2/3 Primary Telemetry Chart + 1/3 LeetCode Breakdown */}
        <div className="grid gap-6 lg:grid-cols-3">
          <section className="logbook-panel min-w-0 p-6 space-y-4 lg:col-span-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-base font-medium text-desk-ink">
                  Weekly preparation telemetry: assigned vs completed tasks
                </h2>
                <p className="mt-0.5 text-xs text-desk-secondary">
                  75 productive study days grouped into 11 weekly sprints
                </p>
              </div>
              {!hasTaskActivity && (
                <span className="font-mono-num text-xs text-desk-mute">
                  0 tasks completed yet
                </span>
              )}
            </div>

            <svg
              viewBox="0 0 640 260"
              className="h-64 w-full max-w-full"
              role="img"
              aria-label="Weekly assigned vs completed tasks bar chart"
            >
              {/* Horizontal muted grid lines + Y-axis labels */}
              {yTicksTasks.map((val) => {
                const y = 220 - (val / maxWeeklyTasks) * 185;
                return (
                  <g key={val}>
                    <line
                      x1={40}
                      y1={y}
                      x2={620}
                      y2={y}
                      stroke="var(--border)"
                      strokeDasharray={val === 0 ? undefined : "3 3"}
                    />
                    <text
                      x={32}
                      y={y + 3}
                      textAnchor="end"
                      fill="var(--mute)"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {analytics.weeklyBuckets.map((w, idx) => {
                const slotW = 565 / analytics.weeklyBuckets.length;
                const x = 48 + idx * slotW;
                const assignedH = (w.assignedTasks / maxWeeklyTasks) * 185;
                const completedH = (w.completedTasks / maxWeeklyTasks) * 185;
                return (
                  <g key={w.weekLabel}>
                    <rect
                      x={x}
                      y={220 - assignedH}
                      width={16}
                      height={assignedH}
                      rx={2}
                      fill="var(--elevated)"
                      stroke="var(--border-strong)"
                    />
                    <rect
                      x={x + 18}
                      y={220 - completedH}
                      width={16}
                      height={Math.max(0, completedH)}
                      rx={2}
                      fill="var(--amber)"
                    />
                    <text
                      x={x + 17}
                      y={242}
                      textAnchor="middle"
                      fill="var(--mute)"
                      fontSize="11"
                      fontFamily="monospace"
                    >
                      {w.weekLabel}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="flex gap-5 font-mono-num text-xs text-desk-secondary">
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-[2px] border border-desk-border-strong bg-desk-elevated" />
                Assigned
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-desk-amber" />
                Completed
              </span>
            </div>
          </section>

          {/* Narrower 1/3 LeetCode Breakdown */}
          <section className="logbook-card min-w-0 p-6 space-y-5">
            <div>
              <h2 className="text-sm font-medium text-desk-ink">
                LeetCode mastery status
              </h2>
              <p className="mt-0.5 text-xs text-desk-secondary">
                {analytics.leetcode.totalCatalog} roadmap problems · {analytics.leetcode.pendingRevision} queued
              </p>
            </div>

            <div className="flex justify-center">
              <svg
                viewBox="0 0 130 130"
                className="h-32 w-32"
                role="img"
                aria-label="LeetCode status donut chart"
              >
                <g transform="rotate(-90 65 65)">
                  {arcs.map((arc) => (
                    <circle
                      key={arc.label}
                      cx={65}
                      cy={65}
                      r={radius}
                      fill="transparent"
                      stroke={arc.color}
                      strokeWidth={14}
                      strokeDasharray={`${arc.length} ${circumference}`}
                      strokeDashoffset={-arc.offset}
                    />
                  ))}
                </g>
                <text
                  x={65}
                  y={62}
                  textAnchor="middle"
                  fill="var(--ink)"
                  fontSize="16"
                  fontWeight="500"
                  fontFamily="monospace"
                >
                  {analytics.leetcode.totalAttemptedOrSeeded}
                </text>
                <text
                  x={65}
                  y={77}
                  textAnchor="middle"
                  fill="var(--mute)"
                  fontSize="9"
                >
                  active / seeded
                </text>
              </svg>
            </div>

            <ul className="divide-y divide-desk-border text-xs">
              {lcSegments.map((seg) => (
                <li key={seg.label} className="flex items-center justify-between py-2">
                  <span className="inline-flex items-center gap-2 text-desk-ink">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: seg.color }}
                    />
                    {seg.label}
                  </span>
                  <span className="font-mono-num text-desk-secondary">{seg.value}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* Row 2: Study Hours + Cumulative 75-Day Trend */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="logbook-card min-w-0 p-5 space-y-4">
            <div>
              <h2 className="text-sm font-medium text-desk-ink">
                Weekly study hours: planned vs actual
              </h2>
              <p className="mt-0.5 text-xs text-desk-secondary">
                Derived strictly from saved Pomodoro and stopwatch sessions
              </p>
            </div>

            {!hasStudyHours ? (
              <div className="rounded-[8px] border border-desk-border bg-desk-elevated/50 p-6 text-center text-xs text-desk-secondary">
                No study sessions recorded yet. Save a session with the Study Session Timer to populate actual vs planned hours.
              </div>
            ) : (
              <svg viewBox="0 0 600 180" className="h-44 w-full max-w-full">
                <line x1={30} y1={145} x2={580} y2={145} stroke="var(--border)" />
                {analytics.weeklyBuckets.map((w, idx) => {
                  const slotW = 540 / analytics.weeklyBuckets.length;
                  const x = 35 + idx * slotW;
                  const plannedH = (w.plannedHours / maxWeeklyHours) * 125;
                  const dsaH = (w.actualDsaHours / maxWeeklyHours) * 125;
                  const sharpH = (w.actualSharpenerHours / maxWeeklyHours) * 125;
                  return (
                    <g key={w.weekLabel}>
                      <rect
                        x={x}
                        y={145 - plannedH}
                        width={12}
                        height={plannedH}
                        fill="var(--elevated)"
                        stroke="var(--border-strong)"
                      />
                      <rect x={x + 14} y={145 - dsaH} width={12} height={dsaH} fill="var(--amber)" />
                      <rect
                        x={x + 14}
                        y={145 - dsaH - sharpH}
                        width={12}
                        height={sharpH}
                        fill="var(--emerald)"
                      />
                      <text
                        x={x + 13}
                        y={165}
                        textAnchor="middle"
                        fill="var(--mute)"
                        fontSize="10"
                        fontFamily="monospace"
                      >
                        {w.weekLabel}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </section>

          <section className="logbook-card min-w-0 p-5 space-y-4">
            <div>
              <h2 className="text-sm font-medium text-desk-ink">
                Cumulative 75-day completion trend
              </h2>
              <p className="mt-0.5 text-xs text-desk-secondary">
                {analytics.overallDsa.completedTasks} of {analytics.overallDsa.totalTasks} tasks completed ({analytics.overallDsa.completionPct}%)
              </p>
            </div>

            {!hasTaskActivity ? (
              <div className="rounded-[8px] border border-desk-border bg-desk-elevated/50 p-6 text-center text-xs text-desk-secondary">
                Complete your first task on Day 1 (28 Nov 2026) to start plotting your cumulative trajectory.
              </div>
            ) : (
              <svg viewBox="0 0 600 160" className="h-40 w-full max-w-full">
                <line x1={40} y1={24} x2={580} y2={24} stroke="var(--border)" strokeDasharray="3 3" />
                <line x1={40} y1={140} x2={580} y2={140} stroke="var(--border)" />
                <polyline
                  fill="none"
                  stroke="var(--amber)"
                  strokeWidth={2}
                  points={cumulativePoints.join(" ")}
                />
              </svg>
            )}
          </section>
        </div>

        {/* Study Consistency Heatmap */}
        <section className="logbook-panel p-5 sm:p-6 space-y-3">
          <div>
            <h2 className="text-sm font-medium text-desk-ink">
              Study consistency heatmap (28 Nov 2026 — 17 Feb 2027)
            </h2>
            <p className="mt-0.5 text-xs text-desk-secondary">
              Every calendar day across the roadmap window, with 3–9 Dec college exam break hatched
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {analytics.heatmapDays.map((cell) => (
              <ProductiveDayCell
                key={cell.date}
                dayNumber={cell.dayNumber}
                date={cell.date}
                completionPct={cell.completionPct}
                isExamBreak={cell.isExamBreak}
                isToday={cell.date === analytics.logicalTodayIso}
                size="sm"
                href={cell.dayNumber ? `/today?day=${cell.dayNumber}` : undefined}
                title={
                  cell.isExamBreak
                    ? `${cell.date}: College examination break`
                    : `Day ${cell.dayNumber} (${cell.date}): ${cell.completionPct}% done, ${cell.studyMinutes}m logged`
                }
              />
            ))}
          </div>
        </section>

        {/* Phase-wise & Topic-wise Performance */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="logbook-card min-w-0 p-5 space-y-4">
            <h2 className="text-sm font-medium text-desk-ink">Phase-wise completion</h2>
            <div className="space-y-3.5 text-xs">
              {analytics.phaseSummaries.map((ph) => (
                <div key={ph.phaseNumber} className="space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span className="truncate font-medium text-desk-ink">
                      P{ph.phaseNumber}: {ph.objective}
                    </span>
                    <span className="shrink-0 font-mono-num text-desk-mute">
                      {ph.completedTasks}/{ph.totalTasks} ({ph.pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-desk-elevated">
                    <div className="h-full bg-desk-amber" style={{ width: `${ph.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="logbook-card min-w-0 p-5 space-y-3">
            <h2 className="text-sm font-medium text-desk-ink">Topic-wise performance</h2>
            <div className="max-h-72 divide-y divide-desk-border overflow-y-auto text-xs">
              {analytics.topicSummaries.map((t) => (
                <div key={t.topic} className="flex items-center justify-between gap-2 py-2.5">
                  <span className="text-desk-ink">{t.topic}</span>
                  <div className="shrink-0 font-mono-num text-desk-mute">
                    Tasks {t.completedTasks}/{t.totalTasks} · LC {t.problemsMasteredOrAccepted}/{t.problemsTotal}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Study Session History */}
        <section className="logbook-card p-5 space-y-3">
          <h2 className="text-sm font-medium text-desk-ink">
            Study session history ({state.studySessions.length})
          </h2>
          {state.studySessions.length === 0 ? (
            <p className="text-xs text-desk-mute">No saved timer sessions yet.</p>
          ) : (
            <div className="divide-y divide-desk-border text-xs">
              {state.studySessions.slice(0, 25).map((s) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <span className="font-mono-num text-desk-amber">
                      {formatReadableDate(s.date, { day: "numeric", month: "short" })}
                    </span>{" "}
                    <span className="font-medium text-desk-ink">
                      {s.track === "java_dsa" ? "Java + DSA" : "Sharpener DS"}
                    </span>
                    {s.taskTitle && <span className="text-desk-secondary"> — {s.taskTitle}</span>}
                  </div>
                  <span className="font-mono-num text-desk-emerald">{s.durationMinutes} min</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
