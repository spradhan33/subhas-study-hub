"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  Star,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StudyTimerWidget } from "@/components/StudyTimerWidget";
import { useStudyHub } from "@/context/StudyHubContext";
import { getTasksForDay } from "@/lib/analytics";
import { classifyTaskRevisionEligibility, DEFAULT_REVISION_SETTINGS } from "@/lib/revision";
import { ALL_DAYS, ALL_PHASES, getDayByNumber } from "@/lib/roadmap";
import {
  EXAM_BREAK_LABEL,
  formatReadableDate,
  getSharpenerPlannedForDate,
  recommendRecoveryDay,
} from "@/lib/schedule";
import type { TaskStatus, TaskType } from "@/types";

const TASK_GROUPS: { type: TaskType; heading: string }[] = [
  { type: "video_lesson", heading: "Sigma 9.0 and concept videos" },
  { type: "coding_practice", heading: "Coding practice (LeetCode, Apna and Striver)" },
  { type: "nqt_program", heading: "TCS NQT full-program exercises" },
  { type: "revision", heading: "Revision and error log" },
];

function TodayWorkspaceContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const {
    state,
    analytics,
    updateTaskStatus,
    rescheduleTask,
    toggleProblemStar,
    saveDailyNote,
  } = useStudyHub();

  const paramDay = Number(searchParams.get("day"));
  const initialDay =
    Number.isFinite(paramDay) && paramDay >= 1 && paramDay <= 75
      ? paramDay
      : analytics.currentDayNumber;

  const [selectedDay, setSelectedDay] = useState<number>(initialDay);
  const [rescheduleModalTaskId, setRescheduleModalTaskId] = useState<string | null>(null);
  const [rescheduleTargetDay, setRescheduleTargetDay] = useState<number>(
    Math.min(75, initialDay + 1)
  );
  const [rescheduleReason, setRescheduleReason] = useState<string>("");
  const [copiedReport, setCopiedReport] = useState(false);

  useEffect(() => {
    if (Number.isFinite(paramDay) && paramDay >= 1 && paramDay <= 75) {
      setSelectedDay(paramDay);
    }
  }, [paramDay]);

  useEffect(() => {
    if (!rescheduleModalTaskId) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setRescheduleModalTaskId(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rescheduleModalTaskId]);

  const day = getDayByNumber(selectedDay) ?? ALL_DAYS[0];
  const phase = ALL_PHASES.find((p) => p.phaseNumber === day.phase);
  const daySummary = analytics.daySummaries.find((d) => d.dayNumber === day.dayNumber);
  const tasks = useMemo(() => getTasksForDay(state, day.dayNumber), [state, day.dayNumber]);
  const sharpenerSlot = useMemo(
    () =>
      getSharpenerPlannedForDate(
        day.date,
        state.settings.sharpenerSchedule,
        tasks.length
      ),
    [day.date, state.settings.sharpenerSchedule, tasks.length]
  );

  const noteRecord = state.dailyNotes[day.dayNumber];
  const [noteText, setNoteText] = useState(noteRecord?.content ?? "");
  const [errorLogText, setErrorLogText] = useState(noteRecord?.errorLog ?? "");

  useEffect(() => {
    setNoteText(state.dailyNotes[day.dayNumber]?.content ?? "");
    setErrorLogText(state.dailyNotes[day.dayNumber]?.errorLog ?? "");
  }, [day.dayNumber, state.dailyNotes]);

  const recoverySuggestion = useMemo(
    () =>
      recommendRecoveryDay(
        day.dayNumber,
        analytics.logicalTodayIso,
        analytics.daySummaries.map((d) => ({
          dayNumber: d.dayNumber,
          date: d.date,
          activeCount: d.totalTasks,
          title: d.title,
        }))
      ),
    [analytics.daySummaries, analytics.logicalTodayIso, day.dayNumber]
  );

  function goToDay(n: number) {
    const clamped = Math.max(1, Math.min(75, n));
    setSelectedDay(clamped);
    router.replace(`/today?day=${clamped}`, { scroll: false });
  }

  function openReschedule(taskId: string) {
    setRescheduleModalTaskId(taskId);
    setRescheduleTargetDay(
      recoverySuggestion?.dayNumber ?? Math.min(75, day.dayNumber + 1)
    );
    setRescheduleReason(recoverySuggestion?.reason ?? "");
  }

  function confirmReschedule() {
    if (!rescheduleModalTaskId) return;
    rescheduleTask(rescheduleModalTaskId, rescheduleTargetDay, rescheduleReason);
    setRescheduleModalTaskId(null);
  }

  function buildNightReport(): string {
    const done = tasks
      .filter((t) => t.state.status === "completed")
      .map((t) => `- ${t.seed.title}`);
    const pending = tasks
      .filter((t) => t.state.status !== "completed")
      .map((t) => `- ${t.seed.title}`);
    return [
      `Day ${day.dayNumber} Report — ${formatReadableDate(day.date)} — ${day.title}`,
      `Progress: ${daySummary?.completedTasks ?? 0}/${tasks.length} tasks (${daySummary?.completionPct ?? 0}%)`,
      `Actual study time: ${daySummary?.actualMinutes ?? 0} min (planned: ${daySummary?.plannedMinutes ?? 0} min)`,
      "",
      "Completed:",
      done.join("\n") || "- none",
      "",
      "Pending:",
      pending.join("\n") || "- none",
      "",
      `Notes: ${noteText || "-"}`,
      `Error log: ${errorLogText || "-"}`,
    ].join("\n");
  }

  async function copyNightReport() {
    try {
      await navigator.clipboard.writeText(buildNightReport());
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2000);
    } catch {
      setCopiedReport(false);
    }
  }

  return (
    <AppShell
      title={`Day ${day.dayNumber} — ${day.title}`}
      subtitle={`${formatReadableDate(day.date)} · Phase ${day.phase}: ${phase?.objective ?? ""}`}
    >
      <div className="space-y-6">
        {/* Clean Day Switcher Bar */}
        <div className="logbook-card p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="font-mono-num text-xs font-medium text-desk-ink">
                Day {day.dayNumber}{" "}
                <span className="text-desk-amber">
                  · {daySummary?.completedTasks ?? 0}/{tasks.length} done ({daySummary?.completionPct ?? 0}%)
                </span>
              </div>
              <div className="mt-1 font-mono-num text-xs text-desk-mute">
                Est. {((daySummary?.plannedMinutes ?? 0) / 60).toFixed(1)}h · Logged {daySummary?.actualMinutes ?? 0}m
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={day.dayNumber <= 1}
                onClick={() => goToDay(day.dayNumber - 1)}
                className="btn-press inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-xs font-medium text-desk-ink disabled:opacity-40 hover:border-desk-border-strong sm:flex-initial"
              >
                <ChevronLeft className="h-4 w-4 text-desk-mute" strokeWidth={1.5} />
                <span>Previous day</span>
              </button>
              <button
                type="button"
                disabled={day.dayNumber >= 75}
                onClick={() => goToDay(day.dayNumber + 1)}
                className="btn-press inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-xs font-medium text-desk-ink disabled:opacity-40 hover:border-desk-border-strong sm:flex-initial"
              >
                <span>Next day</span>
                <ChevronRight className="h-4 w-4 text-desk-mute" strokeWidth={1.5} />
              </button>
            </div>
          </div>
          <div className="mt-3 h-0.5 w-full overflow-hidden rounded-full bg-desk-border">
            <div
              className="h-full bg-desk-amber transition-all duration-200"
              style={{ width: `${daySummary?.completionPct ?? 0}%` }}
            />
          </div>
        </div>

        {(day.dayNumber === 5 || day.dayNumber === 6) && (
          <div className="logbook-card border-desk-amber/40 bg-exam-hatch px-4 py-3 text-xs">
            <span className="font-mono-num font-medium text-desk-amber">
              {EXAM_BREAK_LABEL}
            </span>{" "}
            <span className="text-desk-secondary">
              · 3–9 Dec 2026 sits between Day 5 (2 Dec) and Day 6 (10 Dec).
            </span>
          </div>
        )}

        {day.workloadNote && (
          <div className="border-l-2 border-desk-amber bg-desk-surface px-4 py-2.5 text-xs text-desk-secondary">
            {day.workloadNote}
          </div>
        )}

        {analytics.isTodayExamBreak && day.dayNumber === analytics.currentDayNumber && (
          <div className="logbook-card px-4 py-3 text-xs text-desk-secondary">
            Today&apos;s date falls inside the 3–9 Dec examination break. Showing upcoming Day {day.dayNumber} ({formatReadableDate(day.date)}).
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
          {/* Left Column: Task Groups */}
          <div className="min-w-0 space-y-5">
            {TASK_GROUPS.map((group) => {
              const items = tasks.filter((t) => t.seed.taskType === group.type);
              if (items.length === 0) return null;
              const doneCount = items.filter((x) => x.state.status === "completed").length;

              return (
                <section key={group.type} className="logbook-card p-5">
                  <div className="flex items-center justify-between border-b border-desk-border pb-3">
                    <h2 className="text-sm font-medium text-desk-ink">
                      {group.heading}
                    </h2>
                    <span className="font-mono-num text-xs text-desk-mute">
                      {doneCount}/{items.length}
                    </span>
                  </div>

                  <div className="divide-y divide-desk-border">
                    {items.map(({ seed, state: tState }) => {
                      const primaryLc = seed.leetcodeNumbers[0];
                      const probState = primaryLc
                        ? state.problemStates[primaryLc]
                        : undefined;
                      const revSettings = state.settings.revision ?? DEFAULT_REVISION_SETTINGS;
                      const eligibility = classifyTaskRevisionEligibility(
                        seed,
                        revSettings.includeConceptRecall
                      );
                      const nextRev = (state.revisionEvents ?? [])
                        .filter(
                          (e) =>
                            e.status === "pending" &&
                            (e.taskId === seed.id || e.sourceKey === eligibility.sourceKey)
                        )
                        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
                      const isOverdue =
                        (tState.status === "pending" ||
                          tState.status === "in_progress") &&
                        tState.assignedDate < analytics.logicalTodayIso;
                      const wasMoved =
                        tState.assignedDayNumber !== seed.originalDayNumber ||
                        seed.isRescheduled;

                      const lcColor =
                        probState?.status === "independently_mastered" ||
                        probState?.status === "accepted_independently"
                          ? "text-desk-emerald"
                          : probState?.status === "needs_revision"
                            ? "text-desk-amber"
                            : "text-desk-secondary";
                      const isRevDueNow = nextRev
                        ? nextRev.dueDate <= analytics.logicalTodayIso
                        : false;

                      return (
                        <div
                          key={seed.id}
                          className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-start sm:justify-between"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <input
                              type="checkbox"
                              aria-label={`Mark ${seed.title} complete`}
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
                              <div
                                className={`text-sm leading-snug ${
                                  tState.status === "completed"
                                    ? "text-desk-mute line-through"
                                    : "text-desk-ink"
                                }`}
                              >
                                {seed.title}
                              </div>

                              <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono-num text-xs text-desk-mute">
                                <span>~{seed.estimatedMinutes}m</span>
                                {seed.difficulty && (
                                  <span className="text-desk-secondary">· {seed.difficulty}</span>
                                )}
                                {seed.sourceRef && (
                                  <span>· {seed.sourceRef}</span>
                                )}
                                {wasMoved && (
                                  <span className="text-desk-amber">
                                    · Moved from Day {tState.originalDayNumber}
                                  </span>
                                )}
                                {isOverdue && (
                                  <span className="text-desk-danger">· Overdue</span>
                                )}
                                {primaryLc && probState && (
                                  <Link
                                    href={`/leetcode?q=${primaryLc}`}
                                    className={`${lcColor} hover:underline`}
                                  >
                                    · LC #{primaryLc} ({probState.status.replace(/_/g, " ")})
                                  </Link>
                                )}
                                {nextRev ? (
                                  <Link
                                    href="/revision"
                                    className={`${
                                      isRevDueNow ? "text-desk-amber" : "text-desk-secondary"
                                    } hover:underline`}
                                  >
                                    · R{nextRev.revisionNumber} due {nextRev.dueDate}
                                  </Link>
                                ) : (
                                  eligibility.eligible &&
                                  revSettings.autoRevisionEnabled &&
                                  !revSettings.pauseGeneration && (
                                    <span className="text-desk-mute">· Auto R1–R5</span>
                                  )
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Controls sit cleanly inline on desktop and aligned under title on mobile */}
                          <div className="flex shrink-0 items-center gap-1.5 pl-7 sm:pl-0">
                            {primaryLc && (
                              <button
                                type="button"
                                aria-label={`Star LC #${primaryLc} for revision`}
                                title="Star for revision center"
                                onClick={() => toggleProblemStar(primaryLc)}
                                className={`btn-press flex h-8 w-8 items-center justify-center rounded-[8px] border border-desk-border ${
                                  probState?.starred
                                    ? "text-desk-amber"
                                    : "text-desk-mute hover:text-desk-ink"
                                }`}
                              >
                                <Star
                                  className="h-4 w-4"
                                  strokeWidth={1.5}
                                  fill={probState?.starred ? "currentColor" : "none"}
                                />
                              </button>
                            )}

                            <select
                              aria-label={`Task status for ${seed.title}`}
                              value={tState.status}
                              onChange={(e) => {
                                const next = e.target.value as TaskStatus;
                                if (next === "rescheduled") {
                                  openReschedule(seed.id);
                                } else {
                                  updateTaskStatus(seed.id, next);
                                }
                              }}
                              className="h-8 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-xs text-desk-ink"
                            >
                              <option value="pending">Pending</option>
                              <option value="in_progress">In progress</option>
                              <option value="completed">Completed</option>
                              <option value="skipped">Skipped</option>
                              <option value="rescheduled">Reschedule…</option>
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}

            {/* Sharpener DS Session */}
            <section className="logbook-card p-5 space-y-2">
              <div className="flex items-center justify-between border-b border-desk-border pb-3">
                <h2 className="text-sm font-medium text-desk-ink">
                  Sharpener Data Science session
                </h2>
                <Link
                  href="/sharpener"
                  className="font-mono-num text-xs text-desk-secondary hover:text-desk-amber"
                >
                  Manage modules &rarr;
                </Link>
              </div>
              {sharpenerSlot.plannedMinutes > 0 ? (
                <div className="pt-1 text-xs text-desk-secondary space-y-1">
                  <p className="font-medium text-desk-ink">
                    {sharpenerSlot.label} — {(sharpenerSlot.plannedMinutes / 60).toFixed(1)}h planned
                  </p>
                  {sharpenerSlot.isAdjustedForDsa && (
                    <p>
                      Scaled down automatically because today&apos;s DSA workload has {tasks.length} tasks.
                    </p>
                  )}
                </div>
              ) : (
                <p className="pt-1 text-xs text-desk-mute">
                  {sharpenerSlot.label} — No Sharpener target today.
                </p>
              )}
            </section>
          </div>

          {/* Right Column: Timer + Daily Notes & Error Log */}
          <div className="min-w-0 space-y-6">
            <StudyTimerWidget defaultDayNumber={day.dayNumber} />

            <section className="logbook-card p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-desk-border pb-3">
                <h2 className="text-sm font-medium text-desk-ink">
                  Daily notes and DSA error log
                </h2>
                <span className="font-mono-num text-xs text-desk-mute">
                  Day {day.dayNumber}
                </span>
              </div>

              <div>
                <label htmlFor="daily-note" className="mb-1.5 block text-xs text-desk-secondary">
                  Study notes
                </label>
                <textarea
                  id="daily-note"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  onBlur={() => saveDailyNote(day.dayNumber, noteText, errorLogText)}
                  placeholder="Key patterns or insights from today"
                  rows={3}
                  className="w-full rounded-[8px] border border-desk-border bg-desk-elevated p-2.5 text-xs text-desk-ink"
                />
              </div>

              <div>
                <label htmlFor="daily-error-log" className="mb-1.5 block text-xs text-desk-secondary">
                  DSA error log
                </label>
                <textarea
                  id="daily-error-log"
                  value={errorLogText}
                  onChange={(e) => setErrorLogText(e.target.value)}
                  onBlur={() => saveDailyNote(day.dayNumber, noteText, errorLogText)}
                  placeholder="Edge cases or mistakes to revisit"
                  rows={3}
                  className="w-full rounded-[8px] border border-desk-border bg-desk-elevated p-2.5 text-xs text-desk-ink"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => saveDailyNote(day.dayNumber, noteText, errorLogText)}
                  className="btn-press h-9 rounded-[8px] bg-desk-btn-primary px-4 text-xs font-medium text-desk-btn-primary-ink"
                >
                  Save notes
                </button>
                <button
                  type="button"
                  onClick={copyNightReport}
                  className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-xs text-desk-ink hover:border-desk-border-strong"
                >
                  {copiedReport ? (
                    <Check className="h-4 w-4 text-desk-emerald" strokeWidth={1.5} />
                  ) : (
                    <Copy className="h-4 w-4 text-desk-mute" strokeWidth={1.5} />
                  )}
                  <span>{copiedReport ? "Copied" : "Copy night report"}</span>
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Missed-Task Recovery Modal */}
      {rescheduleModalTaskId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Reschedule missed task"
        >
          <div className="logbook-panel w-full max-w-md p-6 space-y-4">
            <h3 className="text-base font-medium text-desk-ink">
              Reschedule missed task
            </h3>
            <p className="text-xs leading-relaxed text-desk-secondary">
              Move this task to a future productive day without shifting subsequent days. Examination break dates (3–9 Dec) are excluded.
            </p>

            {recoverySuggestion && (
              <div className="rounded-[8px] border border-desk-amber/40 bg-desk-amber-soft p-3 text-xs">
                <div className="font-medium text-desk-amber">
                  Recommended: Day {recoverySuggestion.dayNumber} (
                  {formatReadableDate(recoverySuggestion.date, {
                    day: "numeric",
                    month: "short",
                  })}
                  )
                </div>
                <div className="mt-0.5 text-desk-ink">{recoverySuggestion.reason}</div>
              </div>
            )}

            <div>
              <label htmlFor="resched-day" className="mb-1.5 block text-xs text-desk-secondary">
                Target productive day
              </label>
              <select
                id="resched-day"
                value={rescheduleTargetDay}
                onChange={(e) => setRescheduleTargetDay(Number(e.target.value))}
                className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-xs text-desk-ink"
              >
                {ALL_DAYS.map((d) => (
                  <option key={d.dayNumber} value={d.dayNumber}>
                    Day {d.dayNumber} ({d.date}) — {d.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="resched-reason" className="mb-1.5 block text-xs text-desk-secondary">
                Reason
              </label>
              <input
                id="resched-reason"
                type="text"
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
                placeholder="Reason for moving task"
                className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-xs text-desk-ink"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRescheduleModalTaskId(null)}
                className="h-9 rounded-[8px] border border-desk-border px-3.5 text-xs text-desk-secondary hover:text-desk-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmReschedule}
                className="h-9 rounded-[8px] bg-desk-btn-primary px-4 text-xs font-medium text-desk-btn-primary-ink"
              >
                Confirm reschedule
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function TodayPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1320px] px-4 py-8 sm:px-8">
          <div className="logbook-card p-5 font-mono-num text-xs text-desk-mute">
            Loading Day workspace…
          </div>
        </div>
      }
    >
      <TodayWorkspaceContent />
    </Suspense>
  );
}
