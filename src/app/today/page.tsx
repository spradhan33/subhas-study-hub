"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CalendarX2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  RotateCcw,
  Star,
  Undo2,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ScheduleAssistantModal } from "@/components/ScheduleAssistantModal";
import { SemiRadialGauge } from "@/components/StudyCharts";
import { StudyTimerWidget } from "@/components/StudyTimerWidget";
import { useStudyHub } from "@/context/StudyHubContext";
import { getTasksForDay } from "@/lib/analytics";
import { getShortStatusLabel } from "@/lib/mastery";
import {
  getEffectiveDayDatesMap,
  previewDec24Continuation,
  previewRestartSchedule,
} from "@/lib/reschedule";
import {
  DEC24_WARMUP_DATE,
  DEC24_WARMUP_NOTE_TAG,
  DEFAULT_REVISION_SETTINGS,
} from "@/lib/revision";
import { ALL_DAYS, ALL_PHASES, getDayByNumber, PROBLEM_BY_NUMBER } from "@/lib/roadmap";
import {
  EXAM_BREAK_LABEL,
  formatReadableDate,
  getSharpenerPlannedForDate,
  recommendRecoveryDay,
} from "@/lib/schedule";
import type { TaskStatus } from "@/types";

function TodayWorkspaceContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const {
    state,
    analytics,
    updateTaskStatus,
    rescheduleTask,
    toggleProblemStar,
    toggleLeetCodeCompletion,
    submitRevisionReview,
    undoScheduleAdjustment,
    saveDailyNote,
  } = useStudyHub();

  const paramDay = Number(searchParams.get("day"));
  const initialDay =
    Number.isFinite(paramDay) && paramDay >= 1 && paramDay <= 75
      ? paramDay
      : analytics.currentDayNumber;

  const [selectedDay, setSelectedDay] = useState<number>(initialDay);
  const [javaExpanded, setJavaExpanded] = useState(true);
  const [rescheduleModalTaskId, setRescheduleModalTaskId] = useState<string | null>(null);
  const [rescheduleTargetDay, setRescheduleTargetDay] = useState<number>(
    Math.min(75, initialDay + 1)
  );
  const [rescheduleReason, setRescheduleReason] = useState<string>("");
  const [copiedReport, setCopiedReport] = useState(false);

  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleModalMode, setScheduleModalMode] = useState<"dec24" | "missed" | "restart">("missed");

  useEffect(() => {
    if (Number.isFinite(paramDay) && paramDay >= 1 && paramDay <= 75) {
      setSelectedDay(paramDay);
    } else {
      setSelectedDay(analytics.currentDayNumber);
    }
  }, [paramDay, analytics.currentDayNumber]);

  const day = getDayByNumber(selectedDay) ?? ALL_DAYS[0];
  const dayDates = useMemo(() => getEffectiveDayDatesMap(state), [state]);
  const effectiveDayDate = dayDates[day.dayNumber] ?? day.date;
  const phase = ALL_PHASES.find((p) => p.phaseNumber === day.phase);
  const tasks = useMemo(() => getTasksForDay(state, day.dayNumber), [state, day.dayNumber]);
  const daySummary = analytics.daySummaries.find((d) => d.dayNumber === day.dayNumber);

  const javaTasks = useMemo(
    () => tasks.filter((t) => t.seed.taskType === "video_lesson"),
    [tasks]
  );
  const dsaTasks = useMemo(
    () => tasks.filter((t) => t.seed.taskType !== "video_lesson"),
    [tasks]
  );
  const dsaDoneCount = dsaTasks.filter((t) => t.state.status === "completed").length;
  const dsaPct = dsaTasks.length ? Math.round((100 * dsaDoneCount) / dsaTasks.length) : 0;
  const javaDoneCount = javaTasks.filter((t) => t.state.status === "completed").length;

  // Consolidate all unique LeetCode problems linked to today's tasks into ONE card
  const todayProblems = useMemo(() => {
    const seen = new Set<number>();
    const list: number[] = [];
    for (const t of tasks) {
      for (const lcNum of t.seed.leetcodeNumbers) {
        if (!seen.has(lcNum)) {
          seen.add(lcNum);
          list.push(lcNum);
        }
      }
    }
    return list
      .map((num) => PROBLEM_BY_NUMBER[num])
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
  }, [tasks]);

  const upcomingRevisions = useMemo(() => {
    const events = (state.revisionEvents ?? []).filter((e) => e.status === "pending");
    return events
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 6);
  }, [state.revisionEvents]);

  const restartPreview = useMemo(
    () => previewRestartSchedule(state, "2026-12-19"),
    [state]
  );

  const dec24Preview = useMemo(
    () => previewDec24Continuation(state),
    [state]
  );

  const showDec24Banner =
    !dec24Preview.isAlreadyApplied && analytics.logicalTodayIso >= "2026-12-19";

  const dec24WarmupEvents = useMemo(() => {
    if (effectiveDayDate !== DEC24_WARMUP_DATE) return [];
    return (state.revisionEvents ?? [])
      .filter(
        (e) =>
          (e.dueDate === DEC24_WARMUP_DATE ||
            (e.notes.includes(DEC24_WARMUP_NOTE_TAG) &&
              (e.status === "pending" || e.completedDate === DEC24_WARMUP_DATE))) &&
          e.status !== "cancelled"
      )
      .sort((a, b) => (a.leetcodeNumber ?? 99999) - (b.leetcodeNumber ?? 99999));
  }, [effectiveDayDate, state.revisionEvents]);

  const isDayMissed = (state.missedDays ?? []).some((m) => m.date === effectiveDayDate);
  const missedRecord = (state.missedDays ?? []).find((m) => m.date === effectiveDayDate);

  const missedSet = useMemo(
    () => new Set((state.missedDays ?? []).map((m) => m.date)),
    [state.missedDays]
  );
  const sharpenerSlot = getSharpenerPlannedForDate(
    effectiveDayDate,
    state.settings.sharpenerSchedule,
    tasks.length,
    analytics.effectiveEndDate,
    missedSet
  );

  const existingNote = state.dailyNotes[day.dayNumber];
  const [noteText, setNoteText] = useState(existingNote?.content ?? "");
  const [errorLogText, setErrorLogText] = useState(existingNote?.errorLog ?? "");
  const [noteSavedFlash, setNoteSavedFlash] = useState(false);

  useEffect(() => {
    const saved = state.dailyNotes[day.dayNumber];
    setNoteText(saved?.content ?? "");
    setErrorLogText(saved?.errorLog ?? "");
  }, [day.dayNumber, state.dailyNotes]);

  function goToDay(target: number) {
    const bounded = Math.max(1, Math.min(75, target));
    setSelectedDay(bounded);
    router.replace(`/today?day=${bounded}`, { scroll: false });
  }

  function openReschedule(taskId: string) {
    setRescheduleModalTaskId(taskId);
    const rec = recommendRecoveryDay(
      day.dayNumber,
      analytics.logicalTodayIso,
      analytics.daySummaries.map((d) => ({
        dayNumber: d.dayNumber,
        date: d.date,
        activeCount: d.totalTasks,
        title: d.title,
      }))
    );
    setRescheduleTargetDay(rec?.dayNumber ?? Math.min(75, day.dayNumber + 1));
    setRescheduleReason("");
  }

  useEffect(() => {
    if (!rescheduleModalTaskId) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setRescheduleModalTaskId(null);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [rescheduleModalTaskId]);

  const recoverySuggestion = useMemo(() => {
    if (!rescheduleModalTaskId) return null;
    return recommendRecoveryDay(
      day.dayNumber,
      analytics.logicalTodayIso,
      analytics.daySummaries.map((d) => ({
        dayNumber: d.dayNumber,
        date: d.date,
        activeCount: d.totalTasks,
        title: d.title,
      }))
    );
  }, [rescheduleModalTaskId, day.dayNumber, analytics.logicalTodayIso, analytics.daySummaries]);

  function confirmReschedule() {
    if (!rescheduleModalTaskId) return;
    rescheduleTask(rescheduleModalTaskId, rescheduleTargetDay, rescheduleReason);
    setRescheduleModalTaskId(null);
  }

  function handleSaveNote() {
    saveDailyNote(day.dayNumber, noteText, errorLogText);
    setNoteSavedFlash(true);
    setTimeout(() => setNoteSavedFlash(false), 1800);
  }

  function buildNightReport(): string {
    const completed = tasks
      .filter((t) => t.state.status === "completed")
      .map((t) => `- [x] ${t.seed.title}`);
    const pending = tasks
      .filter((t) => t.state.status !== "completed")
      .map((t) => `- [ ] ${t.seed.title} (${t.state.status})`);
    return [
      `Subha's Study Hub — Day ${day.dayNumber} (${effectiveDayDate})`,
      `Topic: ${day.title}`,
      `Progress: ${daySummary?.completedTasks ?? 0}/${tasks.length} (${daySummary?.completionPct ?? 0}%)`,
      `Hours: ${((daySummary?.actualMinutes ?? 0) / 60).toFixed(1)}h`,
      "",
      "Completed:",
      completed.join("\n") || "- none",
      "",
      "Remaining:",
      pending.join("\n") || "- none",
      "",
      `Notes: ${noteText || "-"}`,
      `Errors: ${errorLogText || "-"}`,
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

  const hasUndo = (state.scheduleHistory ?? []).length > 0;
  const revSettings = state.settings.revision ?? DEFAULT_REVISION_SETTINGS;

  function renderTaskRow(t: (typeof tasks)[number]) {
    const { seed, state: tState } = t;
    const isOverdue =
      (tState.status === "pending" || tState.status === "in_progress") &&
      tState.assignedDate < analytics.logicalTodayIso;
    const wasMoved =
      tState.assignedDayNumber !== seed.originalDayNumber || seed.isRescheduled;

    return (
      <div
        key={seed.id}
        className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between"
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
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num text-[11px] text-desk-mute">
              <span>~{seed.estimatedMinutes}m</span>
              {seed.difficulty && <span className="text-desk-secondary">· {seed.difficulty}</span>}
              {seed.sourceRef && <span>· {seed.sourceRef}</span>}
              {wasMoved && (
                <span className="text-desk-amber">· Shifted</span>
              )}
              {isOverdue && <span className="text-desk-danger">· Overdue</span>}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 pl-7 sm:pl-0">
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
            <option value="in_progress">Active</option>
            <option value="completed">Done</option>
            <option value="skipped">Skipped</option>
            <option value="rescheduled">Move…</option>
          </select>
        </div>
      </div>
    );
  }

  return (
    <AppShell
      title="Today"
      subtitle={`Day ${day.dayNumber} · ${day.title} · ${formatReadableDate(effectiveDayDate)}`}
      headerAction={
        <div className="flex items-center gap-2">
          {hasUndo && (
            <button
              type="button"
              onClick={undoScheduleAdjustment}
              className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-desk-border bg-desk-elevated px-3 text-xs text-desk-secondary hover:text-desk-ink"
            >
              <Undo2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Undo shift</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setScheduleModalMode("missed");
              setScheduleModalOpen(true);
            }}
            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-desk-border-strong bg-desk-elevated px-3 text-xs font-medium text-desk-ink hover:border-desk-amber"
          >
            <CalendarX2 className="h-3.5 w-3.5 text-desk-amber" strokeWidth={1.5} />
            <span>Mark Missed</span>
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* 24 Dec (+14d) Continuation & Days 1-5 Warmup Banner */}
        {showDec24Banner ? (
          <div className="glass-card border-sky-500/40 bg-sky-500/10 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs">
                <div className="font-semibold text-desk-ink">
                  Continue 24 Dec (+14d) · Days 1–5 LeetCode Warmup
                </div>
                <div className="font-mono-num text-desk-secondary">
                  9–23 Dec missed · Day 6 moves 10 Dec &rarr; 24 Dec · Preserves {dec24Preview.completedTasksPreservedCount} done tasks · New Day 75: {dec24Preview.newEndDate}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setScheduleModalMode("dec24");
                  setScheduleModalOpen(true);
                }}
                className="btn-press h-8 rounded-[8px] bg-desk-btn-primary px-3.5 text-xs font-medium text-desk-btn-primary-ink"
              >
                Preview 24 Dec plan
              </button>
            </div>
          </div>
        ) : !dec24Preview.isAlreadyApplied && restartPreview.hasUnfinishedBehindSchedule ? (
          <div className="glass-card border-desk-amber/40 bg-desk-amber-soft p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 text-xs">
                <div className="font-semibold text-desk-ink">
                  Restart available · Resume Day {restartPreview.restartDayNumber} on 19 Dec 2026
                </div>
                <div className="font-mono-num text-desk-secondary">
                  Preserves {restartPreview.completedTasksPreservedCount} done tasks · New Day 75: {restartPreview.newEndDate}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setScheduleModalMode("restart");
                  setScheduleModalOpen(true);
                }}
                className="btn-press h-8 rounded-[8px] bg-desk-btn-primary px-3.5 text-xs font-medium text-desk-btn-primary-ink"
              >
                Preview restart
              </button>
            </div>
          </div>
        ) : null}

        {/* Overview Switcher Strip */}
        <section className="glass-card p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 font-mono-num text-xs font-medium text-desk-ink">
                <span>
                  Day {day.dayNumber} · {phase?.title ?? `Phase ${day.phase}`}
                </span>
                <span className="text-desk-amber">
                  {daySummary?.completedTasks ?? 0}/{tasks.length} ({daySummary?.completionPct ?? 0}%)
                </span>
                {isDayMissed && (
                  <span className="rounded-[6px] border border-desk-danger/35 bg-desk-danger-soft px-2 py-0.5 text-[11px] text-desk-danger">
                    Missed · {missedRecord?.reason}
                  </span>
                )}
              </div>
              <div className="mt-1 font-mono-num text-xs text-desk-mute">
                Est. {((daySummary?.plannedMinutes ?? 0) / 60).toFixed(1)}h · Logged {daySummary?.actualMinutes ?? 0}m · Streak {analytics.consistency.currentStreak}d
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                disabled={day.dayNumber <= 1}
                onClick={() => goToDay(day.dayNumber - 1)}
                className="btn-press inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-xs font-medium text-desk-ink disabled:opacity-40 sm:flex-initial"
              >
                <ChevronLeft className="h-4 w-4 text-desk-mute" strokeWidth={1.5} />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={day.dayNumber >= 75}
                onClick={() => goToDay(day.dayNumber + 1)}
                className="btn-press inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-xs font-medium text-desk-ink disabled:opacity-40 sm:flex-initial"
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4 text-desk-mute" strokeWidth={1.5} />
              </button>
            </div>
          </div>
          <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-desk-border">
            <div
              className="h-full bg-desk-amber transition-all duration-200"
              style={{ width: `${daySummary?.completionPct ?? 0}%` }}
            />
          </div>
        </section>

        {(day.dayNumber === 5 || day.dayNumber === 6) && (
          <div className="glass-card border-desk-amber/40 bg-exam-hatch px-4 py-2.5 text-xs">
            <span className="font-mono-num font-medium text-desk-amber">{EXAM_BREAK_LABEL}</span>
            <span className="ml-2 text-desk-secondary">3–9 Dec 2026</span>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
          {/* Left Workspace: 24 Dec Warmup (before normal tasks), Java, DSA, LeetCode, Sharpener */}
          <div className="min-w-0 space-y-5">
            {/* 0. LEETCODE DAYS 1-5 WARMUP SESSION (24 Dec 2026 BEFORE normal Day 6 tasks) */}
            {dec24WarmupEvents.length > 0 && (
              <section
                id="dec24-warmup-session"
                className="glass-panel border-sky-500/35 p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-desk-border pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-semibold text-desk-ink">
                        Warmup · Days 1–5 LeetCode
                      </h2>
                      <span className="rounded-[6px] bg-sky-500/15 px-2 py-0.5 font-mono-num text-[11px] font-medium text-sky-700 dark:text-sky-300">
                        Before Day {day.dayNumber}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-desk-secondary">
                      Solve independently first · R1–R5 spaced repetition continues automatically
                    </p>
                  </div>
                  <div className="font-mono-num text-xs text-desk-amber">
                    {dec24WarmupEvents.filter((e) => e.status === "completed").length}/
                    {dec24WarmupEvents.length} done
                  </div>
                </div>

                <div className="divide-y divide-desk-border">
                  {dec24WarmupEvents.map((ev) => {
                    const prob = ev.leetcodeNumber ? PROBLEM_BY_NUMBER[ev.leetcodeNumber] : null;
                    const pState = ev.leetcodeNumber
                      ? state.problemStates[ev.leetcodeNumber]
                      : undefined;
                    const pStatus = pState?.status ?? "ai_assisted";
                    const isDone = ev.status === "completed";

                    return (
                      <div
                        key={ev.id}
                        className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2">
                            {ev.leetcodeNumber && (
                              <span className="font-mono-num text-xs font-medium text-desk-mute">
                                #{ev.leetcodeNumber}
                              </span>
                            )}
                            {prob?.url ? (
                              <a
                                href={prob.url}
                                target="_blank"
                                rel="noreferrer"
                                className={`inline-flex items-center gap-1 truncate text-sm font-medium hover:text-desk-amber ${
                                  isDone ? "text-desk-mute line-through" : "text-desk-ink"
                                }`}
                              >
                                <span className="truncate">{ev.title}</span>
                                <ExternalLink className="h-3 w-3 shrink-0 text-desk-mute" strokeWidth={1.5} />
                              </a>
                            ) : (
                              <span className="truncate text-sm font-medium text-desk-ink">
                                {ev.title}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num text-[11px] text-desk-secondary">
                            {ev.difficulty && <span>{ev.difficulty}</span>}
                            <span>·</span>
                            <span>{ev.topic}</span>
                            <span>·</span>
                            <span className={pStatus === "ai_assisted" ? "text-desk-amber" : "text-desk-emerald"}>
                              {getShortStatusLabel(pStatus)}
                            </span>
                            <span>· R{ev.revisionNumber}</span>
                          </div>
                        </div>

                        {isDone ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-[8px] bg-desk-emerald-soft px-2.5 py-1 font-mono-num text-[11px] font-medium text-desk-emerald">
                            <Check className="h-3 w-3" strokeWidth={1.75} />
                            <span>
                              {ev.outcome === "solved_independently"
                                ? "Solved independently"
                                : ev.outcome === "needed_hint"
                                  ? "Needed hint"
                                  : ev.outcome === "needed_ai"
                                    ? "Needed AI"
                                    : "Reviewed"}
                            </span>
                          </span>
                        ) : (
                          <div className="flex flex-wrap shrink-0 gap-1">
                            {(
                              [
                                ["solved_independently", "Independent", "border-desk-emerald/45 text-desk-emerald hover:bg-desk-emerald-soft"],
                                ["needed_hint", "Hint", "border-desk-amber/45 text-desk-amber hover:bg-desk-amber-soft"],
                                ["needed_ai", "AI", "border-desk-border text-desk-secondary hover:border-desk-amber"],
                                ["could_not_solve", "Retry", "border-desk-danger/45 text-desk-danger hover:bg-desk-danger-soft"],
                              ] as const
                            ).map(([outcome, lbl, cls]) => (
                              <button
                                key={outcome}
                                type="button"
                                onClick={() =>
                                  submitRevisionReview({
                                    eventId: ev.id,
                                    outcome,
                                    reviewDate: DEC24_WARMUP_DATE,
                                    notes: "Days 1–5 24 Dec pre-study warmup",
                                  })
                                }
                                className={`btn-press h-7 rounded-[7px] border bg-desk-elevated px-2 font-mono-num text-[11px] font-medium ${cls}`}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* 1. JAVA (Video & Language Lessons) */}
            {javaTasks.length > 0 && (
              <section className="glass-panel p-5">
                <button
                  type="button"
                  onClick={() => setJavaExpanded((v) => !v)}
                  className="flex w-full items-center justify-between border-b border-desk-border pb-3 text-left"
                >
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-desk-ink">Java</h2>
                    <span className="font-mono-num text-xs text-desk-mute">
                      {javaDoneCount}/{javaTasks.length}
                    </span>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-desk-mute transition-transform ${
                      javaExpanded ? "rotate-180" : ""
                    }`}
                    strokeWidth={1.5}
                  />
                </button>

                {javaExpanded && (
                  <div className="divide-y divide-desk-border">
                    {javaTasks.map(renderTaskRow)}
                  </div>
                )}
              </section>
            )}

            {/* 2. DSA (Dedicated Topic, Progress, Tasks & Related Problems) */}
            <section className="glass-panel p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-desk-border pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-desk-ink">DSA</h2>
                  <p className="mt-0.5 text-xs text-desk-secondary">{day.title}</p>
                </div>
                <div className="text-right font-mono-num">
                  <span className="text-sm font-semibold text-desk-amber">{dsaPct}%</span>
                  <span className="ml-2 text-xs text-desk-mute">
                    {dsaDoneCount}/{dsaTasks.length}
                  </span>
                </div>
              </div>

              <div className="h-1 w-full overflow-hidden rounded-full bg-desk-border">
                <div
                  className="h-full bg-desk-emerald transition-all duration-200"
                  style={{ width: `${dsaPct}%` }}
                />
              </div>

              <div className="divide-y divide-desk-border">
                {dsaTasks.length === 0 ? (
                  <p className="py-4 text-xs text-desk-mute">No DSA items today.</p>
                ) : (
                  dsaTasks.map(renderTaskRow)
                )}
              </div>

              {todayProblems.length > 0 && (
                <div className="border-t border-desk-border pt-3">
                  <div className="mb-1.5 text-[11px] font-medium text-desk-mute">
                    Related problems
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {todayProblems.map((prob) => (
                      <Link
                        key={prob.leetcodeNumber}
                        href={`/leetcode?q=${prob.leetcodeNumber}`}
                        className="glass-pill px-2 py-0.5 font-mono-num text-[11px] text-desk-secondary hover:border-desk-amber hover:text-desk-ink"
                      >
                        LC #{prob.leetcodeNumber}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* 3. LEETCODE (ONE consolidated card for all today's LeetCode questions) */}
            <section className="glass-panel p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-desk-border pb-3">
                <h2 className="text-sm font-semibold text-desk-ink">LeetCode</h2>
                <Link
                  href="/leetcode"
                  className="font-mono-num text-xs text-desk-secondary hover:text-desk-amber"
                >
                  Tracker &rarr;
                </Link>
              </div>

              {todayProblems.length === 0 ? (
                <p className="py-2 text-xs text-desk-mute">No LeetCode questions today.</p>
              ) : (
                <div className="divide-y divide-desk-border">
                  {todayProblems.map((prob) => {
                    const pState = state.problemStates[prob.leetcodeNumber];
                    const status = pState?.status ?? "not_started";
                    const isCompleted =
                      status === "accepted_independently" ||
                      status === "independently_mastered";
                    const nextRev = (state.revisionEvents ?? [])
                      .filter(
                        (e) =>
                          e.status === "pending" &&
                          e.leetcodeNumber === prob.leetcodeNumber
                      )
                      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];

                    const revText = nextRev
                      ? `R${nextRev.revisionNumber} · ${nextRev.dueDate}`
                      : revSettings.autoRevisionEnabled
                        ? "Auto R1–R5"
                        : "Manual";

                    return (
                      <div
                        key={prob.leetcodeNumber}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <input
                            type="checkbox"
                            aria-label={`Complete LC #${prob.leetcodeNumber} ${prob.title}`}
                            checked={isCompleted}
                            onChange={(e) =>
                              toggleLeetCodeCompletion(prob.leetcodeNumber, e.target.checked)
                            }
                            className="mt-1 h-4 w-4 shrink-0 accent-[var(--amber)]"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono-num text-xs font-medium text-desk-mute">
                                #{prob.leetcodeNumber}
                              </span>
                              <a
                                href={prob.url}
                                target="_blank"
                                rel="noreferrer"
                                className={`inline-flex items-center gap-1 truncate text-sm font-medium hover:text-desk-amber ${
                                  isCompleted ? "text-desk-mute line-through" : "text-desk-ink"
                                }`}
                              >
                                <span className="truncate">{prob.title}</span>
                                <ExternalLink className="h-3 w-3 shrink-0 text-desk-mute" strokeWidth={1.5} />
                              </a>
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-num text-[11px] text-desk-secondary">
                              <span>{prob.difficulty}</span>
                              <span>·</span>
                              <span>{prob.topic}</span>
                              <span>·</span>
                              <span
                                className={
                                  status === "independently_mastered" ||
                                  status === "accepted_independently"
                                    ? "text-desk-emerald"
                                    : status === "needs_revision"
                                      ? "text-desk-danger"
                                      : status === "ai_assisted"
                                        ? "text-desk-amber"
                                        : "text-desk-mute"
                                }
                              >
                                {getShortStatusLabel(status)}
                              </span>
                              <span>·</span>
                              <Link href="/revision" className="text-desk-mute hover:underline">
                                {revText}
                              </Link>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          aria-label={`Star LC #${prob.leetcodeNumber}`}
                          onClick={() => toggleProblemStar(prob.leetcodeNumber)}
                          className={`btn-press flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-desk-border ${
                            pState?.starred
                              ? "text-desk-amber"
                              : "text-desk-mute hover:text-desk-ink"
                          }`}
                        >
                          <Star
                            className="h-4 w-4"
                            strokeWidth={1.5}
                            fill={pState?.starred ? "currentColor" : "none"}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 4. SHARPENER */}
            <section className="glass-panel p-5 space-y-2">
              <div className="flex items-center justify-between border-b border-desk-border pb-3">
                <h2 className="text-sm font-semibold text-desk-ink">Sharpener</h2>
                <Link
                  href="/sharpener"
                  className="font-mono-num text-xs text-desk-secondary hover:text-desk-amber"
                >
                  Modules &rarr;
                </Link>
              </div>
              {sharpenerSlot.plannedMinutes > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <span className="font-medium text-desk-ink">{sharpenerSlot.label}</span>
                  <span className="font-mono-num text-desk-amber">
                    {(sharpenerSlot.plannedMinutes / 60).toFixed(1)}h planned
                  </span>
                </div>
              ) : (
                <p className="pt-1 text-xs text-desk-mute">{sharpenerSlot.label}</p>
              )}
            </section>
          </div>

          {/* Right Rail: Progress, Upcoming Revisions, Timer, Notes */}
          <div className="min-w-0 space-y-5">
            {/* 5. PROGRESS */}
            <section className="glass-panel p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-desk-border pb-3">
                <h2 className="text-sm font-semibold text-desk-ink">Progress</h2>
                <Link href="/analytics" className="font-mono-num text-xs text-desk-secondary hover:text-desk-amber">
                  Charts &rarr;
                </Link>
              </div>

              <div className="grid grid-cols-[auto_1fr] items-center gap-4">
                <SemiRadialGauge
                  pct={daySummary?.completionPct ?? 0}
                  label={`Day ${day.dayNumber}`}
                  sublabel={`${daySummary?.completedTasks ?? 0}/${tasks.length}`}
                />
                <div className="space-y-2 font-mono-num text-xs">
                  <div className="flex justify-between">
                    <span className="text-desk-secondary">Streak</span>
                    <span className="text-desk-amber font-medium">{analytics.consistency.currentStreak}d</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-desk-secondary">Done days</span>
                    <span className="text-desk-emerald font-medium">{analytics.consistency.completedDays}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-desk-secondary">Missed</span>
                    <span className="text-desk-danger">{analytics.consistency.missedDays}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-desk-secondary">Remaining</span>
                    <span className="text-desk-ink">{analytics.consistency.remainingDays}d</span>
                  </div>
                </div>
              </div>
            </section>

            {/* 6. UPCOMING REVISIONS */}
            <section className="glass-panel p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-desk-border pb-3">
                <h2 className="text-sm font-semibold text-desk-ink">Upcoming</h2>
                <Link
                  href="/revision"
                  className="inline-flex items-center gap-1 font-mono-num text-xs text-desk-amber hover:underline"
                >
                  <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                  <span>{analytics.revision.activeQueueCount}</span>
                </Link>
              </div>

              {upcomingRevisions.length === 0 ? (
                <p className="text-xs text-desk-mute">No pending revisions.</p>
              ) : (
                <div className="divide-y divide-desk-border text-xs">
                  {upcomingRevisions.map((ev) => {
                    const overdue = ev.dueDate < analytics.logicalTodayIso;
                    const dueNow = ev.dueDate === analytics.logicalTodayIso;
                    return (
                      <div key={ev.id} className="flex items-center justify-between gap-2 py-2">
                        <div className="min-w-0">
                          <div className="truncate font-medium text-desk-ink">{ev.title}</div>
                          <div className="font-mono-num text-[11px] text-desk-mute">
                            R{ev.revisionNumber} · {ev.topic}
                          </div>
                        </div>
                        <Link
                          href="/revision"
                          className={`shrink-0 font-mono-num text-[11px] ${
                            overdue
                              ? "text-desk-danger"
                              : dueNow
                                ? "text-desk-amber"
                                : "text-desk-secondary"
                          }`}
                        >
                          {ev.dueDate}
                        </Link>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 7. TIMER */}
            <StudyTimerWidget defaultDayNumber={day.dayNumber} />

            {/* 8. NOTES */}
            <section className="glass-panel p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-desk-border pb-3">
                <h2 className="text-sm font-semibold text-desk-ink">Notes</h2>
                <span className="font-mono-num text-xs text-desk-mute">Day {day.dayNumber}</span>
              </div>

              <div className="space-y-2.5 text-xs">
                <div>
                  <label htmlFor="daily-note" className="mb-1 block text-desk-secondary">
                    Summary
                  </label>
                  <textarea
                    id="daily-note"
                    rows={2}
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Key takeaway"
                    className="w-full rounded-[8px] border border-desk-border bg-desk-elevated p-2.5 text-xs text-desk-ink"
                  />
                </div>

                <div>
                  <label htmlFor="daily-error-log" className="mb-1 block text-desk-secondary">
                    Errors
                  </label>
                  <textarea
                    id="daily-error-log"
                    rows={2}
                    value={errorLogText}
                    onChange={(e) => setErrorLogText(e.target.value)}
                    placeholder="Mistakes to revisit"
                    className="w-full rounded-[8px] border border-desk-border bg-desk-elevated p-2.5 text-xs text-desk-ink"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSaveNote}
                  className="btn-press h-8 rounded-[8px] bg-desk-btn-primary px-3.5 text-xs font-medium text-desk-btn-primary-ink"
                >
                  {noteSavedFlash ? "Saved" : "Save"}
                </button>
                <button
                  type="button"
                  onClick={copyNightReport}
                  className="btn-press inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-xs text-desk-ink"
                >
                  {copiedReport ? (
                    <Check className="h-3.5 w-3.5 text-desk-emerald" strokeWidth={1.5} />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-desk-mute" strokeWidth={1.5} />
                  )}
                  <span>{copiedReport ? "Copied" : "Copy report"}</span>
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Single-Task Recovery Modal */}
      {rescheduleModalTaskId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Move task"
        >
          <div className="glass-panel w-full max-w-md p-6 space-y-4 text-xs">
            <h3 className="text-base font-semibold text-desk-ink">Move task</h3>

            {recoverySuggestion && (
              <div className="rounded-[10px] border border-desk-amber/40 bg-desk-amber-soft p-3">
                <div className="font-medium text-desk-amber">
                  Suggested: Day {recoverySuggestion.dayNumber} (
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
              <label htmlFor="resched-day" className="mb-1 block text-desk-secondary">
                Target day
              </label>
              <select
                id="resched-day"
                value={rescheduleTargetDay}
                onChange={(e) => setRescheduleTargetDay(Number(e.target.value))}
                className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-desk-ink"
              >
                {ALL_DAYS.map((d) => {
                  const dt = dayDates[d.dayNumber] ?? d.date;
                  return (
                    <option key={d.dayNumber} value={d.dayNumber}>
                      Day {d.dayNumber} ({dt}) — {d.title}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label htmlFor="resched-reason" className="mb-1 block text-desk-secondary">
                Reason
              </label>
              <input
                id="resched-reason"
                type="text"
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
                placeholder="Reason"
                className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-desk-ink"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRescheduleModalTaskId(null)}
                className="h-9 rounded-[8px] border border-desk-border px-3.5 text-desk-secondary hover:text-desk-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmReschedule}
                className="h-9 rounded-[8px] bg-desk-btn-primary px-4 font-medium text-desk-btn-primary-ink"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Missed-Day Shift & Restart Preview Modal */}
      <ScheduleAssistantModal
        open={scheduleModalOpen}
        initialMode={scheduleModalMode}
        defaultDate={effectiveDayDate}
        onClose={() => setScheduleModalOpen(false)}
      />
    </AppShell>
  );
}

export default function TodayPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1320px] px-4 py-8 sm:px-8">
          <div className="glass-card p-5 font-mono-num text-xs text-desk-mute">
            Loading…
          </div>
        </div>
      }
    >
      <TodayWorkspaceContent />
    </Suspense>
  );
}
