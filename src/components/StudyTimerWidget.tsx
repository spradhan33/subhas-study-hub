"use client";

import React, { useMemo, useState } from "react";
import { Play, Pause, Square, RotateCcw } from "lucide-react";
import { useStudyHub } from "@/context/StudyHubContext";
import { getTasksForDay } from "@/lib/analytics";
import type { LearningTrack } from "@/types";

function formatClock(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) {
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function StudyTimerWidget({
  defaultDayNumber,
  compact = false,
}: {
  defaultDayNumber?: number;
  compact?: boolean;
}) {
  const {
    state,
    analytics,
    timer,
    startTimer,
    pauseTimer,
    resumeTimer,
    resetTimer,
    stopAndSaveTimer,
  } = useStudyHub();

  const activeDay = defaultDayNumber ?? analytics.currentDayNumber;
  const dayTasks = useMemo(() => getTasksForDay(state, activeDay), [state, activeDay]);

  const [selectedTrack, setSelectedTrack] = useState<LearningTrack>("java_dsa");
  const [selectedMode, setSelectedMode] = useState<"pomodoro" | "custom" | "stopwatch">("pomodoro");
  const [customMinutes, setCustomMinutes] = useState<number>(state.settings.pomodoroWorkMinutes || 50);
  const [selectedTaskId, setSelectedTaskId] = useState<string>("");
  const [sessionNotes, setSessionNotes] = useState<string>("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const taskOptions = useMemo(() => {
    if (selectedTrack === "java_dsa") {
      return dayTasks.map((t) => ({ id: t.seed.id, label: t.seed.title }));
    }
    return state.sharpenerModules.flatMap((m) => [
      ...m.lessons.map((l) => ({ id: l.id, label: `${m.title}: ${l.title}` })),
      ...m.assignments.map((a) => ({ id: a.id, label: `${m.title}: ${a.title}` })),
    ]);
  }, [selectedTrack, dayTasks, state.sharpenerModules]);

  const isRunningOrPaused = timer.status !== "idle";

  const displaySeconds =
    timer.status === "idle"
      ? selectedMode === "stopwatch"
        ? 0
        : customMinutes * 60
      : timer.mode === "stopwatch"
        ? timer.elapsedActiveSeconds
        : Math.max(0, timer.targetMinutes * 60 - timer.elapsedActiveSeconds);

  function handleStart() {
    setFeedback(null);
    const chosen = taskOptions.find((t) => t.id === selectedTaskId);
    startTimer({
      track: selectedTrack,
      mode: selectedMode,
      targetMinutes: selectedMode === "stopwatch" ? 0 : customMinutes,
      taskId: chosen?.id ?? null,
      taskTitle: chosen?.label ?? null,
      dayNumber: selectedTrack === "java_dsa" ? activeDay : null,
    });
  }

  function handleStopAndSave() {
    const saved = stopAndSaveTimer(sessionNotes);
    setSessionNotes("");
    if (saved) {
      setFeedback(`Saved ${saved.durationMinutes} min to ${saved.track === "java_dsa" ? "Java + DSA" : "Sharpener DS"}`);
    } else {
      setFeedback("Session under 5s was discarded");
    }
  }

  return (
    <div className="logbook-card p-5">
      <div className="flex items-center justify-between border-b border-desk-border pb-3">
        <h3 className="text-sm font-medium text-desk-ink">Study session timer</h3>
        <span className="font-mono-num text-xs text-desk-mute">
          {timer.status === "running"
            ? "Active"
            : timer.status === "paused"
              ? "Paused"
              : "Ready"}
        </span>
      </div>

      <div className="mt-4 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="font-mono-num text-[32px] font-medium leading-none text-desk-ink">
            {formatClock(displaySeconds)}
          </div>
          {isRunningOrPaused && (
            <div className="font-mono-num text-xs text-desk-secondary">
              Elapsed active: {formatClock(timer.elapsedActiveSeconds)}
            </div>
          )}
        </div>

        {!isRunningOrPaused && (
          <div className={`grid gap-3 ${compact ? "grid-cols-1" : "grid-cols-1 xl:grid-cols-2"}`}>
            <div className="min-w-0">
              <label
                htmlFor="timer-track"
                className="mb-1.5 block text-xs text-desk-secondary"
              >
                Learning track
              </label>
              <select
                id="timer-track"
                value={selectedTrack}
                onChange={(e) => {
                  setSelectedTrack(e.target.value as LearningTrack);
                  setSelectedTaskId("");
                }}
                className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-sm text-desk-ink"
              >
                <option value="java_dsa">Java + DSA</option>
                <option value="sharpener_ds">Sharpener Data Science</option>
              </select>
            </div>

            <div className="min-w-0">
              <label className="mb-1.5 block text-xs text-desk-secondary">
                Session preset
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "25m", mode: "pomodoro" as const, mins: 25 },
                  { label: "50m", mode: "pomodoro" as const, mins: 50 },
                  { label: "Free", mode: "stopwatch" as const, mins: 0 },
                ].map((preset) => {
                  const active =
                    selectedMode === preset.mode &&
                    (preset.mode === "stopwatch" || customMinutes === preset.mins);
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setSelectedMode(preset.mode);
                        if (preset.mins > 0) setCustomMinutes(preset.mins);
                      }}
                      className={`btn-press h-9 flex-1 rounded-[8px] border px-2 font-mono-num text-xs ${
                        active
                          ? "border-desk-amber bg-desk-amber-soft text-desk-amber"
                          : "border-desk-border bg-desk-elevated text-desk-secondary hover:text-desk-ink"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <input
                  type="number"
                  min={5}
                  max={240}
                  aria-label="Custom minutes"
                  value={customMinutes}
                  onChange={(e) => {
                    setSelectedMode("custom");
                    setCustomMinutes(Math.max(5, Math.min(240, Number(e.target.value) || 25)));
                  }}
                  className="h-9 w-14 rounded-[8px] border border-desk-border bg-desk-elevated px-2 text-center font-mono-num text-xs text-desk-ink"
                />
              </div>
            </div>

            <div className="min-w-0 xl:col-span-2">
              <label
                htmlFor="timer-task"
                className="mb-1.5 block text-xs text-desk-secondary"
              >
                Associate task (optional)
              </label>
              <select
                id="timer-task"
                value={selectedTaskId}
                onChange={(e) => setSelectedTaskId(e.target.value)}
                className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-sm text-desk-ink"
              >
                <option value="">
                  General {selectedTrack === "java_dsa" ? `Day ${activeDay} DSA` : "Sharpener DS"} study
                </option>
                {taskOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label.slice(0, 85)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {isRunningOrPaused && (
          <div className="space-y-2.5">
            <div className="rounded-[8px] border border-desk-border bg-desk-elevated px-3 py-2 text-xs text-desk-secondary">
              <span className="font-medium text-desk-ink">
                {timer.track === "java_dsa" ? "Java + DSA" : "Sharpener DS"}
              </span>
              {timer.taskTitle ? ` — ${timer.taskTitle}` : ""}
            </div>
            <input
              type="text"
              value={sessionNotes}
              onChange={(e) => setSessionNotes(e.target.value)}
              placeholder="Session note (optional)"
              className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-xs text-desk-ink"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {timer.status === "idle" && (
            <button
              type="button"
              onClick={handleStart}
              className="btn-press inline-flex h-9 items-center gap-2 rounded-[8px] bg-desk-btn-primary px-4 text-xs font-medium text-desk-btn-primary-ink hover:opacity-90"
            >
              <Play className="h-4 w-4" strokeWidth={1.5} />
              Start session
            </button>
          )}
          {timer.status === "running" && (
            <button
              type="button"
              onClick={pauseTimer}
              className="btn-press inline-flex h-9 items-center gap-2 rounded-[8px] border border-desk-border-strong bg-desk-elevated px-3.5 text-xs font-medium text-desk-ink hover:border-desk-amber"
            >
              <Pause className="h-4 w-4" strokeWidth={1.5} />
              Pause
            </button>
          )}
          {timer.status === "paused" && (
            <button
              type="button"
              onClick={resumeTimer}
              className="btn-press inline-flex h-9 items-center gap-2 rounded-[8px] bg-desk-btn-primary px-3.5 text-xs font-medium text-desk-btn-primary-ink"
            >
              <Play className="h-4 w-4" strokeWidth={1.5} />
              Resume
            </button>
          )}
          {isRunningOrPaused && (
            <>
              <button
                type="button"
                onClick={handleStopAndSave}
                className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-desk-emerald/50 bg-desk-emerald-soft px-3.5 text-xs font-medium text-desk-emerald"
              >
                <Square className="h-4 w-4" strokeWidth={1.5} />
                Stop and save
              </button>
              <button
                type="button"
                onClick={resetTimer}
                className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-xs text-desk-secondary hover:text-desk-ink"
              >
                <RotateCcw className="h-4 w-4" strokeWidth={1.5} />
                Reset
              </button>
            </>
          )}
        </div>

        {feedback && <p className="text-xs text-desk-emerald">{feedback}</p>}
      </div>
    </div>
  );
}
