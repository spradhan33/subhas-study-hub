"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CalendarX2, RotateCcw, Undo2, X } from "lucide-react";
import { useStudyHub } from "@/context/StudyHubContext";
import {
  getMissedCategoryLabel,
  previewDec24Continuation,
  previewMarkDaysAsMissed,
  previewRestartSchedule,
} from "@/lib/reschedule";
import { formatReadableDate, isExamBreakDate } from "@/lib/schedule";
import type { MissedDayCategory } from "@/types";

const CATEGORIES: { value: MissedDayCategory; label: string }[] = [
  { value: "college_exam", label: "College exams" },
  { value: "health_personal", label: "Health / personal" },
  { value: "college_assignment", label: "College assignments" },
  { value: "unexpected_work", label: "Unexpected work" },
  { value: "other", label: "Other" },
];

export function ScheduleAssistantModal({
  open,
  initialMode = "missed",
  defaultDate,
  onClose,
}: {
  open: boolean;
  initialMode?: "dec24" | "missed" | "restart";
  defaultDate?: string;
  onClose: () => void;
}) {
  const {
    state,
    analytics,
    markDaysMissedAndShift,
    restartRoadmapSchedule,
    applyDec24ContinuationPlan,
    undoScheduleAdjustment,
  } = useStudyHub();

  const [mode, setMode] = useState<"dec24" | "missed" | "restart">(initialMode);
  const [startDate, setStartDate] = useState<string>(defaultDate ?? analytics.logicalTodayIso);
  const [endDate, setEndDate] = useState<string>(defaultDate ?? analytics.logicalTodayIso);
  const [category, setCategory] = useState<MissedDayCategory>("college_exam");
  const [reason, setReason] = useState<string>("");
  const [restartDate, setRestartDate] = useState<string>("2026-12-24");
  const [includeWarmup, setIncludeWarmup] = useState(true);
  const [confirmStep, setConfirmStep] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setConfirmStep(false);
      if (defaultDate) {
        setStartDate(defaultDate);
        setEndDate(defaultDate);
      }
    }
  }, [open, initialMode, defaultDate]);

  const dec24Preview = useMemo(() => previewDec24Continuation(state), [state]);

  const missedPreview = useMemo(
    () =>
      previewMarkDaysAsMissed(state, {
        startDate,
        endDate: endDate >= startDate ? endDate : startDate,
        category,
        reason: reason.trim() || getMissedCategoryLabel(category),
      }),
    [state, startDate, endDate, category, reason]
  );

  const restartPreview = useMemo(
    () => previewRestartSchedule(state, restartDate),
    [state, restartDate]
  );

  if (!open) return null;

  const hasUndo = (state.scheduleHistory ?? []).length > 0;
  const latestHistory = (state.scheduleHistory ?? [])[(state.scheduleHistory ?? []).length - 1];

  function handleConfirmMissed() {
    if (missedPreview.missedDates.length === 0) return;
    markDaysMissedAndShift({
      startDate,
      endDate: endDate >= startDate ? endDate : startDate,
      category,
      reason: reason.trim() || getMissedCategoryLabel(category),
    });
    setConfirmStep(false);
    setReason("");
    onClose();
  }

  function handleConfirmRestart() {
    restartRoadmapSchedule({
      restartDate,
      reason: reason.trim() || "Extended college examination interruption",
      category,
    });
    setConfirmStep(false);
    onClose();
  }

  function handleConfirmDec24() {
    applyDec24ContinuationPlan({
      reason: reason.trim() || "College examinations (9–23 Dec 2026)",
      category,
      includeWarmup,
    });
    setConfirmStep(false);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Schedule adjustment"
    >
      <div className="glass-panel max-h-[90vh] w-full max-w-xl overflow-y-auto p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-desk-border pb-3">
          <div className="flex items-center gap-2">
            <CalendarX2 className="h-4 w-4 text-desk-amber" strokeWidth={1.5} />
            <h2 className="text-base font-medium text-desk-ink">Schedule</h2>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-desk-border text-desk-secondary hover:text-desk-ink"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex gap-1.5 rounded-[10px] border border-desk-border bg-desk-elevated/60 p-1 text-xs">
          <button
            type="button"
            onClick={() => {
              setMode("dec24");
              setConfirmStep(false);
            }}
            className={`flex-1 rounded-[8px] py-1.5 font-medium transition-colors ${
              mode === "dec24"
                ? "bg-desk-surface text-desk-ink shadow-sm"
                : "text-desk-secondary hover:text-desk-ink"
            }`}
          >
            24 Dec (+14d)
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("missed");
              setConfirmStep(false);
            }}
            className={`flex-1 rounded-[8px] py-1.5 font-medium transition-colors ${
              mode === "missed"
                ? "bg-desk-surface text-desk-ink shadow-sm"
                : "text-desk-secondary hover:text-desk-ink"
            }`}
          >
            Mark Missed
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("restart");
              setConfirmStep(false);
            }}
            className={`flex-1 rounded-[8px] py-1.5 font-medium transition-colors ${
              mode === "restart"
                ? "bg-desk-surface text-desk-ink shadow-sm"
                : "text-desk-secondary hover:text-desk-ink"
            }`}
          >
            Custom Restart
          </button>
        </div>

        {mode === "dec24" ? (
          <div className="space-y-3 text-xs">
            <div className="glass-pill space-y-1.5 p-3 font-mono-num">
              <div className="flex justify-between">
                <span className="text-desk-secondary">Missed window</span>
                <span className="text-desk-danger font-medium">{dec24Preview.missedWindowLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-desk-secondary">Completed preserved</span>
                <span className="text-desk-emerald font-medium">
                  {dec24Preview.completedDaysPreservedCount} days ({dec24Preview.completedTasksPreservedCount} tasks)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-desk-secondary">Shift rule</span>
                <span className="text-desk-ink">+14 calendar days (Days 6–75)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-desk-secondary">Continue date</span>
                <span className="text-desk-amber font-medium">24 Dec 2026 (Day 6)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-desk-secondary">New Day 75</span>
                <span className="text-desk-emerald font-medium">{dec24Preview.newEndDate}</span>
              </div>
            </div>

            <div className="rounded-[10px] border border-desk-border bg-desk-elevated/45 p-3 space-y-1.5">
              <div className="font-medium text-desk-ink">Date mapping preview</div>
              <div className="grid grid-cols-2 gap-1 font-mono-num text-[11px] text-desk-secondary sm:grid-cols-3">
                {dec24Preview.dayMappings.slice(0, 5).map((m) => (
                  <div key={m.dayNumber} className="rounded-[6px] bg-desk-surface px-2 py-1">
                    D{m.dayNumber}: {m.originalDate.slice(5)} &rarr; {m.newDate.slice(5)}
                  </div>
                ))}
                {dec24Preview.dayMappings.length > 5 && (
                  <div className="rounded-[6px] bg-desk-surface px-2 py-1 text-desk-ink">
                    D75: 02-17 &rarr; {dec24Preview.newEndDate.slice(5)}
                  </div>
                )}
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between gap-2 rounded-[10px] border border-desk-border bg-desk-elevated/45 p-3">
              <div>
                <div className="font-medium text-desk-ink">
                  Schedule Days 1–5 LeetCode Warmup ({dec24Preview.warmupItems.length} problems)
                </div>
                <div className="text-[11px] text-desk-secondary">
                  Runs on 24 Dec before Day 6 · Solve independently first
                </div>
              </div>
              <input
                type="checkbox"
                checked={includeWarmup}
                onChange={(e) => setIncludeWarmup(e.target.checked)}
                className="h-4 w-4 accent-[var(--amber)]"
              />
            </label>

            {includeWarmup && dec24Preview.warmupItems.length > 0 && (
              <div className="max-h-28 overflow-y-auto rounded-[10px] border border-desk-border bg-desk-elevated/35 p-2.5 font-mono-num text-[11px] text-desk-secondary">
                {dec24Preview.warmupItems.map((w) => (
                  <div key={w.leetcodeNumber} className="flex items-center justify-between py-0.5">
                    <span className="truncate text-desk-ink">
                      #{w.leetcodeNumber} {w.title}
                    </span>
                    <span className="shrink-0 text-desk-amber">
                      {w.currentStatus === "ai_assisted" ? "AI" : w.currentStatus}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {hasUndo ? (
                <button
                  type="button"
                  onClick={() => {
                    undoScheduleAdjustment();
                    onClose();
                  }}
                  className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-desk-secondary hover:text-desk-ink"
                >
                  <Undo2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Undo ({latestHistory?.label})</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 rounded-[8px] border border-desk-border px-3.5 text-desk-secondary hover:text-desk-ink"
                >
                  Cancel
                </button>
                {dec24Preview.isAlreadyApplied ? (
                  <span className="inline-flex h-9 items-center rounded-[8px] bg-desk-emerald-soft px-3.5 font-medium text-desk-emerald">
                    24 Dec plan active
                  </span>
                ) : !confirmStep ? (
                  <button
                    type="button"
                    onClick={() => setConfirmStep(true)}
                    className="btn-press h-9 rounded-[8px] bg-desk-btn-primary px-4 font-medium text-desk-btn-primary-ink"
                  >
                    Preview & apply
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleConfirmDec24}
                    className="btn-press h-9 rounded-[8px] bg-desk-emerald px-4 font-medium text-white"
                  >
                    Confirm 24 Dec shift
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : mode === "missed" ? (
          <div className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="miss-start" className="mb-1 block text-desk-secondary">
                  From
                </label>
                <input
                  id="miss-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (endDate < e.target.value) setEndDate(e.target.value);
                    setConfirmStep(false);
                  }}
                  className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 font-mono-num text-desk-ink"
                />
              </div>
              <div>
                <label htmlFor="miss-end" className="mb-1 block text-desk-secondary">
                  To (optional range)
                </label>
                <input
                  id="miss-end"
                  type="date"
                  min={startDate}
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setConfirmStep(false);
                  }}
                  className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 font-mono-num text-desk-ink"
                />
              </div>
            </div>

            <div>
              <label htmlFor="miss-cat" className="mb-1 block text-desk-secondary">
                Category
              </label>
              <select
                id="miss-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as MissedDayCategory)}
                className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-desk-ink"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="miss-reason" className="mb-1 block text-desk-secondary">
                Reason
              </label>
              <input
                id="miss-reason"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Semester exam / fever / lab submission"
                className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-desk-ink"
              />
            </div>

            {isExamBreakDate(startDate) && startDate === endDate ? (
              <div className="rounded-[10px] border border-desk-amber/40 bg-desk-amber-soft p-3 text-desk-amber">
                3–9 Dec 2026 is already isolated as exam break. Select a study date.
              </div>
            ) : (
              <div className="glass-pill space-y-1.5 p-3 font-mono-num">
                <div className="flex justify-between">
                  <span className="text-desk-secondary">Missed days</span>
                  <span className="text-desk-ink font-medium">{missedPreview.missedDates.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-desk-secondary">Reason</span>
                  <span className="truncate max-w-[220px] text-desk-ink">{missedPreview.reason}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-desk-secondary">Days shifted</span>
                  <span className="text-desk-amber font-medium">
                    +{missedPreview.shiftedDaysCount} productive day{missedPreview.shiftedDaysCount === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-desk-secondary">New Day 75</span>
                  <span className="text-desk-emerald font-medium">
                    {formatReadableDate(missedPreview.newEndDate, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {hasUndo ? (
                <button
                  type="button"
                  onClick={() => {
                    undoScheduleAdjustment();
                    onClose();
                  }}
                  className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-desk-secondary hover:text-desk-ink"
                >
                  <Undo2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Undo ({latestHistory?.label})</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 rounded-[8px] border border-desk-border px-3.5 text-desk-secondary hover:text-desk-ink"
                >
                  Cancel
                </button>
                {!confirmStep ? (
                  <button
                    type="button"
                    disabled={missedPreview.missedDates.length === 0}
                    onClick={() => setConfirmStep(true)}
                    className="btn-press h-9 rounded-[8px] bg-desk-btn-primary px-4 font-medium text-desk-btn-primary-ink disabled:opacity-40"
                  >
                    Review shift
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleConfirmMissed}
                    className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-desk-amber px-4 font-medium text-white"
                  >
                    <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>Confirm shift</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-xs">
            <div>
              <label htmlFor="restart-date" className="mb-1 block text-desk-secondary">
                Restart date
              </label>
              <input
                id="restart-date"
                type="date"
                value={restartDate}
                onChange={(e) => {
                  setRestartDate(e.target.value);
                  setConfirmStep(false);
                }}
                className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 font-mono-num text-desk-ink"
              />
            </div>

            <div>
              <label htmlFor="restart-reason" className="mb-1 block text-desk-secondary">
                Reason
              </label>
              <input
                id="restart-reason"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Extended college examinations (3–18 Dec 2026)"
                className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-desk-ink"
              />
            </div>

            <div className="glass-pill space-y-1.5 p-3 font-mono-num">
              <div className="flex justify-between">
                <span className="text-desk-secondary">Completed preserved</span>
                <span className="text-desk-emerald font-medium">
                  {restartPreview.completedDaysCount} days ({restartPreview.completedTasksPreservedCount} tasks)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-desk-secondary">Last completed day</span>
                <span className="text-desk-ink">
                  {restartPreview.lastCompletedDayNumber > 0
                    ? `Day ${restartPreview.lastCompletedDayNumber}`
                    : "None yet"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-desk-secondary">Resuming at</span>
                <span className="text-desk-amber font-medium">
                  Day {restartPreview.restartDayNumber} → {formatReadableDate(restartDate, { day: "numeric", month: "short" })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-desk-secondary">Missed dates marked</span>
                <span className="text-desk-ink">{restartPreview.missedDatesToRecord.length} days</span>
              </div>
              <div className="flex justify-between">
                <span className="text-desk-secondary">Unfinished tasks shifted</span>
                <span className="text-desk-ink">{restartPreview.shiftedTasksCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-desk-secondary">New Day 75</span>
                <span className="text-desk-emerald font-medium">
                  {formatReadableDate(restartPreview.newEndDate, {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {hasUndo ? (
                <button
                  type="button"
                  onClick={() => {
                    undoScheduleAdjustment();
                    onClose();
                  }}
                  className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-desk-secondary hover:text-desk-ink"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Undo latest</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 rounded-[8px] border border-desk-border px-3.5 text-desk-secondary hover:text-desk-ink"
                >
                  Cancel
                </button>
                {!confirmStep ? (
                  <button
                    type="button"
                    disabled={restartPreview.dayMappings.length === 0}
                    onClick={() => setConfirmStep(true)}
                    className="btn-press h-9 rounded-[8px] bg-desk-btn-primary px-4 font-medium text-desk-btn-primary-ink disabled:opacity-40"
                  >
                    Preview & apply
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleConfirmRestart}
                    className="btn-press h-9 rounded-[8px] bg-desk-emerald px-4 font-medium text-white"
                  >
                    Confirm restart
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
