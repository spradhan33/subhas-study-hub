"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarX2,
  CheckCircle2,
  Database,
  Download,
  RotateCcw,
  ShieldAlert,
  Undo2,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ScheduleAssistantModal } from "@/components/ScheduleAssistantModal";
import { useStudyHub } from "@/context/StudyHubContext";
import { DEFAULT_REVISION_INTERVALS, DEFAULT_REVISION_SETTINGS } from "@/lib/revision";
import { StudyHubStateSchema } from "@/lib/validation";
import type { ResetReport, StudyHubState } from "@/types";

export default function SettingsPage() {
  const {
    state,
    analytics,
    storageMode,
    userEmail,
    isHydrated,
    updateSettings,
    updateRevisionSettings,
    undoScheduleAdjustment,
    exportFullJson,
    importFullJson,
    importLegacyNqt26Json,
    resetRevisionSystem,
    resetAllProgress,
  } = useStudyHub();

  const revSettings = state.settings.revision ?? DEFAULT_REVISION_SETTINGS;

  const [pendingImportObj, setPendingImportObj] = useState<unknown | null>(null);
  const [legacyText, setLegacyText] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [intervalDraft, setIntervalDraft] = useState(revSettings.intervals.join(", "));
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);

  // Two-tier Reset controls state
  const [confirmRevReset, setConfirmRevReset] = useState(false);
  const [confirmFullReset, setConfirmFullReset] = useState(false);
  const [fullResetTyped, setFullResetTyped] = useState("");
  const [isResetting, setIsResetting] = useState(false);
  const [resetReport, setResetReport] = useState<ResetReport | null>(null);

  const liveResetCounts = useMemo(() => {
    const completedTasks = Object.values(state.taskStates).filter(
      (t) => t.status === "completed" || t.actualMinutes > 0
    ).length;
    const revEvents = (state.revisionEvents ?? []).length;
    const revAttempts = Object.values(state.problemStates).reduce(
      (sum, p) => sum + p.attempts.filter((a) => a.isRevisionAttempt).length,
      0
    );
    const totalAttempts = Object.values(state.problemStates).reduce(
      (sum, p) => sum + p.attempts.length,
      0
    );
    const dailyNotesCount = Object.keys(state.dailyNotes).length;
    return {
      completedTasks,
      revEvents,
      revAttempts,
      totalAttempts,
      studySessions: state.studySessions.length,
      dailyNotesCount,
    };
  }, [state]);

  function handleDownloadBackup() {
    const json = exportFullJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `subha-study-hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg("Full JSON backup downloaded and timestamp updated.");
    setErrorMsg(null);
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const checked = StudyHubStateSchema.safeParse(parsed);
      if (!checked.success) {
        setErrorMsg(
          "Invalid backup file: JSON does not match Subha's Study Hub backup schema. Existing records were not modified."
        );
        setPendingImportObj(null);
        return;
      }
      setPendingImportObj(checked.data);
      setStatusMsg(null);
      setErrorMsg(null);
    } catch {
      setErrorMsg("Selected file is not valid JSON. Existing records were not modified.");
      setPendingImportObj(null);
    }
  }

  function confirmFullImport() {
    if (!pendingImportObj) return;
    try {
      importFullJson(pendingImportObj);
      setPendingImportObj(null);
      setStatusMsg("Full JSON backup imported and saved.");
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Imported JSON failed schema validation."
      );
    }
  }

  function handleImportLegacyNqt26(e: React.FormEvent) {
    e.preventDefault();
    try {
      const parsed = JSON.parse(legacyText);
      const res = importLegacyNqt26Json(parsed);
      setLegacyText("");
      setStatusMsg(
        `Migrated legacy nqt26: ${res.completedTasksImported} tasks completed, ${res.starredProblemsImported} starred, ${res.revisedProblemsImported} revision logs, ${res.notesImported} daily notes (${res.skippedArchivedAptitudeItems} archived aptitude items skipped).`
      );
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Invalid legacy nqt26 JSON format."
      );
    }
  }

  async function handleExecuteRevisionReset() {
    setIsResetting(true);
    setErrorMsg(null);
    try {
      const report = await resetRevisionSystem();
      setResetReport(report);
      setConfirmRevReset(false);
      setStatusMsg(report.summary);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Revision reset failed.");
    } finally {
      setIsResetting(false);
    }
  }

  async function handleExecuteFullReset() {
    if (fullResetTyped.trim() !== "RESET") {
      setErrorMsg('Please type "RESET" in uppercase to confirm resetting all learning progress.');
      return;
    }
    setIsResetting(true);
    setErrorMsg(null);
    try {
      const report = await resetAllProgress("RESET");
      setResetReport(report);
      setConfirmFullReset(false);
      setFullResetTyped("");
      setStatusMsg(report.summary);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Full progress reset failed.");
    } finally {
      setIsResetting(false);
    }
  }

  return (
    <AppShell
      title="Settings"
      subtitle="Preferences, schedule, revisions, backup & reset"
    >
      <div className="max-w-4xl space-y-6">
        {statusMsg && (
          <div className="glass-card flex items-center gap-2 border-desk-emerald/40 bg-desk-emerald-soft px-4 py-3 text-xs text-desk-emerald">
            <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="glass-card flex items-center gap-2 border-desk-danger/40 bg-desk-danger-soft px-4 py-3 text-xs text-desk-danger">
            <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Persistence & Cloud Sync */}
        <section className="glass-card space-y-2 p-5 text-xs">
          <div className="flex items-center gap-2 text-sm font-semibold text-desk-ink">
            <Database className="h-4 w-4 text-desk-mute" strokeWidth={1.5} aria-hidden="true" />
            <span>Sync</span>
          </div>
          <p className="text-desk-secondary">
            Backend:{" "}
            <span className="font-mono-num font-medium text-desk-ink">
              {storageMode === "supabase"
                ? `Supabase (${userEmail ?? "Owner"})`
                : "Local file (.data/study-hub-db.json)"}
            </span>
          </p>
        </section>

        {/* Schedule Adjustments & Missed Days */}
        <section className="glass-panel space-y-4 p-5 sm:p-6 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-desk-border pb-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-desk-ink">
              <CalendarX2 className="h-4 w-4 text-desk-amber" strokeWidth={1.5} aria-hidden="true" />
              <span>Schedule</span>
            </div>
            <span className="font-mono-num text-desk-mute">
              {analytics.effectiveStartDate} → {analytics.effectiveEndDate}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setScheduleModalOpen(true)}
              className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-desk-btn-primary px-4 font-medium text-desk-btn-primary-ink"
            >
              <CalendarX2 className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Restart / Mark Missed</span>
            </button>
            {(state.scheduleHistory ?? []).length > 0 && (
              <button
                type="button"
                onClick={undoScheduleAdjustment}
                className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-elevated px-3.5 text-desk-ink hover:border-desk-amber"
              >
                <Undo2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Undo latest shift</span>
              </button>
            )}
          </div>

          {(state.missedDays ?? []).length > 0 && (
            <div className="divide-y divide-desk-border rounded-[10px] border border-desk-border bg-desk-elevated/45 px-3">
              {(state.missedDays ?? []).map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="font-mono-num text-desk-danger">{m.date}</span>
                  <span className="truncate text-desk-secondary">{m.reason}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Personal Study Preferences */}
        <section className="glass-panel space-y-5 p-5 sm:p-6 text-xs">
          <h2 className="border-b border-desk-border pb-3 text-sm font-semibold text-desk-ink">
            Preferences
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pref-owner" className="mb-1.5 block text-desk-secondary">
                Owner name
              </label>
              <input
                id="pref-owner"
                type="text"
                value={state.settings.ownerName}
                onChange={(e) => updateSettings({ ownerName: e.target.value })}
                className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-desk-ink"
              />
            </div>

            <div>
              <label htmlFor="pref-theme" className="mb-1.5 block text-desk-secondary">
                Theme
              </label>
              <select
                id="pref-theme"
                value={state.settings.theme}
                onChange={(e) =>
                  updateSettings({ theme: e.target.value as StudyHubState["settings"]["theme"] })
                }
                className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-desk-ink"
              >
                <option value="dark">Late-night graphite (Dark)</option>
                <option value="light">Daylight notebook (Light)</option>
              </select>
            </div>

            <div>
              <label htmlFor="pref-rollover" className="mb-1.5 block text-desk-secondary">
                Day rollover hour (0–8 AM IST)
              </label>
              <input
                id="pref-rollover"
                type="number"
                min={0}
                max={8}
                value={state.settings.rolloverHour}
                onChange={(e) =>
                  updateSettings({
                    rolloverHour: Math.max(0, Math.min(8, Number(e.target.value) || 4)),
                  })
                }
                className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-3 font-mono-num text-desk-ink"
              />
            </div>

            <div>
              <label htmlFor="pref-dsa-hours" className="mb-1.5 block text-desk-secondary">
                Daily Java + DSA target (hours)
              </label>
              <input
                id="pref-dsa-hours"
                type="number"
                step="0.5"
                min={1}
                max={14}
                value={state.settings.dailyDsaHoursTarget}
                onChange={(e) =>
                  updateSettings({ dailyDsaHoursTarget: Number(e.target.value) || 5 })
                }
                className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-3 font-mono-num text-desk-ink"
              />
            </div>

            <div>
              <label htmlFor="pref-pomodoro" className="mb-1.5 block text-desk-secondary">
                Default Pomodoro work (min)
              </label>
              <input
                id="pref-pomodoro"
                type="number"
                min={10}
                max={120}
                value={state.settings.pomodoroWorkMinutes}
                onChange={(e) =>
                  updateSettings({ pomodoroWorkMinutes: Number(e.target.value) || 50 })
                }
                className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-3 font-mono-num text-desk-ink"
              />
            </div>

            <div className="flex items-center gap-2.5 sm:pt-5">
              <input
                id="backup-rem"
                type="checkbox"
                checked={state.settings.backupReminderEnabled}
                onChange={(e) => updateSettings({ backupReminderEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#e5a038]"
              />
              <label htmlFor="backup-rem" className="text-desk-ink">
                Show weekly JSON backup reminders
              </label>
            </div>
          </div>
        </section>

        {/* Automatic Revision Engine Preferences */}
        <section className="logbook-card space-y-4 p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-desk-border pb-3">
            <h2 className="text-sm font-medium text-desk-ink">
              Automatic spaced-repetition settings
            </h2>
            <span className="font-mono-num text-desk-mute">
              {analytics.revision.activeQueueCount} pending · {analytics.revision.completedCount} completed
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-[8px] border border-desk-border bg-desk-elevated p-3">
              <input
                type="checkbox"
                checked={revSettings.autoRevisionEnabled}
                onChange={(e) => updateRevisionSettings({ autoRevisionEnabled: e.target.checked })}
                className="h-4 w-4 accent-[#e5a038]"
              />
              <span className="text-desk-ink">Auto-schedule R1–R5</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-[8px] border border-desk-border bg-desk-elevated p-3">
              <input
                type="checkbox"
                checked={revSettings.includeConceptRecall}
                onChange={(e) => updateRevisionSettings({ includeConceptRecall: e.target.checked })}
                className="h-4 w-4 accent-[#e5a038]"
              />
              <span className="text-desk-ink">Concept-recall lessons</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-[8px] border border-desk-border bg-desk-elevated p-3">
              <input
                type="checkbox"
                checked={revSettings.pauseGeneration}
                onChange={(e) => updateRevisionSettings({ pauseGeneration: e.target.checked })}
                className="h-4 w-4 accent-[#e5a038]"
              />
              <span className="text-desk-ink">Pause new generation</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="settings-intervals" className="text-desk-secondary">
              Intervals (productive days):
            </label>
            <input
              id="settings-intervals"
              type="text"
              value={intervalDraft}
              onChange={(e) => setIntervalDraft(e.target.value)}
              className="h-9 min-w-[180px] flex-1 rounded-[8px] border border-desk-border bg-desk-elevated px-3 font-mono-num text-desk-ink"
            />
            <button
              type="button"
              onClick={() => {
                const nums = intervalDraft
                  .split(/[,\s]+/)
                  .map((s) => Number(s.trim()))
                  .filter((n) => Number.isFinite(n) && n >= 1 && n <= 365);
                if (nums.length > 0) {
                  updateRevisionSettings({ intervals: nums });
                  setStatusMsg("Revision intervals updated without touching existing revision history.");
                }
              }}
              className="btn-press h-9 rounded-[8px] border border-desk-border-strong bg-desk-elevated px-3.5 font-medium text-desk-ink hover:border-desk-amber"
            >
              Save intervals
            </button>
            <button
              type="button"
              onClick={() => {
                setIntervalDraft(DEFAULT_REVISION_INTERVALS.join(", "));
                updateRevisionSettings({ intervals: [...DEFAULT_REVISION_INTERVALS] });
              }}
              className="btn-press h-9 rounded-[8px] border border-desk-border px-3 text-desk-secondary hover:text-desk-ink"
            >
              Defaults
            </button>
          </div>
        </section>

        {/* JSON Backup & Restore */}
        <section className="logbook-card space-y-4 p-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-desk-border pb-3">
            <h2 className="text-sm font-medium text-desk-ink">
              JSON backup and restore
            </h2>
            <span className="font-mono-num text-desk-mute">
              Last export:{" "}
              {state.settings.lastBackupExportAt
                ? state.settings.lastBackupExportAt.slice(0, 10)
                : "Never"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!isHydrated}
              onClick={handleDownloadBackup}
              className="btn-press inline-flex h-9 items-center gap-2 rounded-[8px] bg-desk-btn-primary px-4 font-medium text-desk-btn-primary-ink disabled:opacity-50"
            >
              <Download className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span>Export all data as JSON</span>
            </button>

            <label className="btn-press inline-flex h-9 cursor-pointer items-center gap-2 rounded-[8px] border border-desk-border-strong bg-desk-elevated px-4 font-medium text-desk-ink hover:border-desk-amber">
              <Upload className="h-4 w-4 text-desk-mute" strokeWidth={1.5} aria-hidden="true" />
              <span>Import JSON backup</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleFileSelect}
                className="hidden"
              />
            </label>
          </div>

          {pendingImportObj !== null && (
            <div className="space-y-2.5 rounded-[8px] border border-desk-amber/40 bg-desk-amber-soft p-4">
              <p className="font-medium text-desk-amber">
                Confirm overwrite of existing records
              </p>
              <p className="text-desk-ink">
                Importing this JSON backup will replace your current task statuses, revision schedules, LeetCode attempt history, Sharpener modules, and study sessions.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={confirmFullImport}
                  className="h-8 rounded-[8px] bg-desk-btn-primary px-3.5 font-medium text-desk-btn-primary-ink"
                >
                  Confirm restore
                </button>
                <button
                  type="button"
                  onClick={() => setPendingImportObj(null)}
                  className="h-8 rounded-[8px] border border-desk-border px-3.5 text-desk-ink"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Legacy nqt26 HTML Migration */}
        <section className="logbook-card space-y-3 p-5 text-xs">
          <h2 className="border-b border-desk-border pb-3 text-sm font-medium text-desk-ink">
            Migrate legacy HTML tracker data (localStorage nqt26)
          </h2>
          <p className="leading-relaxed text-desk-secondary">
            Browsers isolate localStorage by origin. Open your original HTML file, run{" "}
            <code className="rounded bg-desk-elevated px-1.5 py-0.5 font-mono-num text-desk-amber">
              copy(localStorage.getItem(&apos;nqt26&apos;))
            </code>{" "}
            in DevTools Console, and paste the JSON below to import completed tasks, starred problems, notes, and revision history.
          </p>
          <form onSubmit={handleImportLegacyNqt26} className="space-y-3">
            <textarea
              rows={3}
              aria-label="Legacy nqt26 JSON payload"
              value={legacyText}
              onChange={(e) => setLegacyText(e.target.value)}
              placeholder='Paste JSON like {"c":{"0:5":1},"s":{"0:5":1},"n":{"0":"..."}}'
              className="w-full rounded-[8px] border border-desk-border bg-desk-elevated p-2.5 font-mono-num text-desk-ink"
            />
            <button
              type="submit"
              disabled={!legacyText.trim()}
              className="btn-press h-9 rounded-[8px] border border-desk-border-strong bg-desk-elevated px-4 font-medium text-desk-ink hover:border-desk-amber disabled:opacity-40"
            >
              Import legacy nqt26 state
            </button>
          </form>
        </section>

        {/* Two-Tier Reset Controls */}
        <section
          id="reset-controls"
          className="logbook-panel space-y-5 border-desk-danger/30 p-5 sm:p-6 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-desk-border pb-3">
            <div className="flex items-center gap-2 text-sm font-medium text-desk-danger">
              <ShieldAlert className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span>Reset controls</span>
            </div>
            <button
              type="button"
              disabled={!isHydrated}
              onClick={handleDownloadBackup}
              className="btn-press inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-desk-border-strong bg-desk-elevated px-3 font-medium text-desk-ink hover:border-desk-amber"
            >
              <Download className="h-3.5 w-3.5 text-desk-amber" strokeWidth={1.5} aria-hidden="true" />
              <span>Download safety JSON backup first</span>
            </button>
          </div>

          {resetReport && (
            <div className="rounded-[8px] border border-desk-emerald/40 bg-desk-emerald-soft p-4 space-y-1.5 text-desk-ink">
              <div className="font-medium text-desk-emerald">
                Reset verification report ({resetReport.mode === "revision_only" ? "Option A: Revision System Only" : "Option B: Full Learning Progress"})
              </div>
              <p className="text-xs text-desk-secondary">{resetReport.summary}</p>
              <div className="font-mono-num text-[11px] text-desk-mute">
                Backend: {resetReport.backendMode === "supabase" ? "Supabase PostgreSQL" : "Local file DB"} · Verified sync match: {resetReport.verifiedRemoteMatch ? "Yes" : "Pending"} · Executed: {resetReport.executedAt.slice(0, 19).replace("T", " ")}
              </div>
            </div>
          )}

          {/* Option A: Reset Revision System Only */}
          <div className="logbook-card-elevated space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-desk-ink">
                Option A — Reset revision system only
              </h3>
              <span className="font-mono-num text-[11px] text-desk-amber">
                {liveResetCounts.revEvents} events · {liveResetCounts.revAttempts} revision tries
              </span>
            </div>
            <p className="leading-relaxed text-desk-secondary">
              Clears generated pending/completed revision schedules, revision-specific attempt logs, due dates, stars, and orphaned revision records.{" "}
              <span className="font-medium text-desk-ink">
                Preserves all {liveResetCounts.completedTasks} task completions, genuine LeetCode mastery, and your Sharpener modules.
              </span>
            </p>
            {!confirmRevReset ? (
              <button
                type="button"
                disabled={isResetting}
                onClick={() => {
                  setConfirmRevReset(true);
                  setConfirmFullReset(false);
                }}
                className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-desk-amber/50 bg-desk-amber-soft px-3.5 font-medium text-desk-amber"
              >
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                <span>Reset revision system only</span>
              </button>
            ) : (
              <div className="space-y-3 rounded-[8px] border border-desk-amber/40 bg-desk-bg p-3.5">
                <p className="font-medium text-desk-ink">
                  Confirm clearing {liveResetCounts.revEvents} revision schedules and {liveResetCounts.revAttempts} revision-only attempts?
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isResetting}
                    onClick={handleExecuteRevisionReset}
                    className="btn-press h-8 rounded-[8px] bg-desk-amber px-3.5 font-medium text-black disabled:opacity-50"
                  >
                    {isResetting ? "Resetting..." : "Confirm revision reset"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRevReset(false)}
                    className="h-8 rounded-[8px] border border-desk-border px-3.5 text-desk-ink"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Option B: Reset All Learning Progress */}
          <div className="logbook-card-elevated space-y-3 border-desk-danger/30 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-desk-danger">
                Option B — Reset all learning progress
              </h3>
              <span className="font-mono-num text-[11px] text-desk-mute">
                {liveResetCounts.completedTasks} tasks · {liveResetCounts.totalAttempts} attempts · {liveResetCounts.studySessions} sessions
              </span>
            </div>
            <ul className="list-disc space-y-1 pl-4 text-desk-secondary">
              <li>
                Clears all completed DSA task states ({liveResetCounts.completedTasks}), automatic revision schedules ({liveResetCounts.revEvents}), LeetCode user attempts ({liveResetCounts.totalAttempts}), study timer sessions ({liveResetCounts.studySessions}), and personal daily notes / error logs ({liveResetCounts.dailyNotesCount}).
              </li>
              <li>
                Restores the 75-day curriculum, 6 phases, your Sharpener module/lesson definitions (with progress reset to pending), and all 11 baseline AI-assisted LeetCode records (#7, #9, #1281, #2520, #412, #509, #326, #118, #119, #1572, #1295).
              </li>
              <li>
                Does not delete your account, authentication credentials, or database tables.
              </li>
            </ul>

            {!confirmFullReset ? (
              <button
                type="button"
                disabled={isResetting}
                onClick={() => {
                  setConfirmFullReset(true);
                  setConfirmRevReset(false);
                  setFullResetTyped("");
                }}
                className="btn-press h-9 rounded-[8px] border border-desk-danger/40 px-3.5 font-medium text-desk-danger hover:bg-desk-danger-soft"
              >
                Reset all learning progress
              </button>
            ) : (
              <div className="space-y-3 rounded-[8px] border border-desk-danger/40 bg-desk-bg p-4">
                <label htmlFor="full-reset-confirm" className="block font-medium text-desk-ink">
                  Type <span className="font-mono-num text-desk-danger">RESET</span> to confirm atomic reset across app and backend:
                </label>
                <input
                  id="full-reset-confirm"
                  type="text"
                  value={fullResetTyped}
                  onChange={(e) => setFullResetTyped(e.target.value)}
                  placeholder="Type RESET"
                  className="h-9 w-full max-w-xs rounded-[8px] border border-desk-danger/50 bg-desk-elevated px-3 font-mono-num text-desk-ink"
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isResetting || fullResetTyped.trim() !== "RESET"}
                    onClick={handleExecuteFullReset}
                    className="btn-press h-9 rounded-[8px] bg-desk-danger px-4 font-medium text-white disabled:opacity-40"
                  >
                    {isResetting ? "Resetting & verifying..." : "Execute full reset"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmFullReset(false);
                      setFullResetTyped("");
                    }}
                    className="h-9 rounded-[8px] border border-desk-border px-3.5 text-desk-ink"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        <footer className="pb-4 text-xs text-desk-mute">
          Designed with premium-web-design, UI/UX Pro Max, Taste Skill, and{" "}
          <a
            href="https://github.com/heydamir/unslop"
            target="_blank"
            rel="noreferrer"
            className="hover:text-desk-secondary"
          >
            unslop by @heydamir
          </a>{" "}
          (CC BY 4.0).
        </footer>
      </div>
      <ScheduleAssistantModal
        open={scheduleModalOpen}
        initialMode="restart"
        onClose={() => setScheduleModalOpen(false)}
      />
    </AppShell>
  );
}
