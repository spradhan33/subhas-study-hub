"use client";

import React, { useState } from "react";
import { Download, Upload, AlertTriangle, CheckCircle2, Database } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useStudyHub } from "@/context/StudyHubContext";
import { StudyHubStateSchema } from "@/lib/validation";
import type { StudyHubState } from "@/types";

export default function SettingsPage() {
  const {
    state,
    storageMode,
    userEmail,
    isHydrated,
    updateSettings,
    exportFullJson,
    importFullJson,
    importLegacyNqt26Json,
    resetAllProgress,
  } = useStudyHub();

  const [pendingImportObj, setPendingImportObj] = useState<unknown | null>(null);
  const [legacyText, setLegacyText] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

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

  return (
    <AppShell
      title="Settings and data management"
      subtitle="Study preferences, persistence mode, JSON backup/restore, and legacy nqt26 migration"
    >
      <div className="max-w-4xl space-y-6">
        {statusMsg && (
          <div className="logbook-card flex items-center gap-2 border-desk-emerald/40 bg-desk-emerald-soft px-4 py-3 text-xs text-desk-emerald">
            <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="logbook-card flex items-center gap-2 border-desk-danger/40 bg-desk-danger-soft px-4 py-3 text-xs text-desk-danger">
            <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Persistence & Cloud Sync */}
        <section className="logbook-card p-5 space-y-2 text-xs">
          <div className="flex items-center gap-2 text-sm font-medium text-desk-ink">
            <Database className="h-4 w-4 text-desk-mute" strokeWidth={1.5} />
            <span>Persistence and cloud sync mode</span>
          </div>
          <p className="text-desk-secondary">
            Active backend:{" "}
            <span className="font-mono-num font-medium text-desk-ink">
              {storageMode === "supabase"
                ? `Supabase PostgreSQL + Auth (${userEmail ?? "Owner"})`
                : "Local persistent server file (.data/study-hub-db.json) + browser cache"}
            </span>
          </p>
          {storageMode === "local_file" && (
            <p className="leading-relaxed text-desk-mute">
              Supabase environment credentials are not active in this process, so progress persists locally on this machine rather than syncing across devices. Configure{" "}
              <code className="rounded bg-desk-elevated px-1.5 py-0.5 font-mono-num text-desk-ink">
                NEXT_PUBLIC_SUPABASE_URL
              </code>
              ,{" "}
              <code className="rounded bg-desk-elevated px-1.5 py-0.5 font-mono-num text-desk-ink">
                NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
              </code>
              , and{" "}
              <code className="rounded bg-desk-elevated px-1.5 py-0.5 font-mono-num text-desk-ink">
                OWNER_EMAIL
              </code>{" "}
              for cloud persistence.
            </p>
          )}
        </section>

        {/* Personal Study Preferences */}
        <section className="logbook-panel p-5 sm:p-6 space-y-5 text-xs">
          <h2 className="border-b border-desk-border pb-3 text-sm font-medium text-desk-ink">
            Personal study preferences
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
                Day rollover hour (0–8 AM)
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

        {/* JSON Backup & Restore */}
        <section className="logbook-card p-5 space-y-4 text-xs">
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
              <Download className="h-4 w-4" strokeWidth={1.5} />
              <span>Export all data as JSON</span>
            </button>

            <label className="btn-press inline-flex h-9 cursor-pointer items-center gap-2 rounded-[8px] border border-desk-border-strong bg-desk-elevated px-4 font-medium text-desk-ink hover:border-desk-amber">
              <Upload className="h-4 w-4 text-desk-mute" strokeWidth={1.5} />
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
            <div className="rounded-[8px] border border-desk-amber/40 bg-desk-amber-soft p-4 space-y-2.5">
              <p className="font-medium text-desk-amber">
                Confirm overwrite of existing records
              </p>
              <p className="text-desk-ink">
                Importing this JSON backup will replace your current task statuses, LeetCode attempt history, Sharpener modules, and study sessions.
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
        <section className="logbook-card p-5 space-y-3 text-xs">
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

        {/* Danger Zone */}
        <section className="logbook-card border-desk-danger/30 p-5 space-y-3 text-xs">
          <h2 className="text-sm font-medium text-desk-danger">Reset progress</h2>
          <p className="text-desk-secondary">
            Resets tasks, study sessions, and custom Sharpener modules back to the clean initial seed while keeping the 11 pre-seeded AI-assisted LeetCode problems.
          </p>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="btn-press h-9 rounded-[8px] border border-desk-danger/40 px-3.5 text-desk-danger hover:bg-desk-danger-soft"
            >
              Reset all progress
            </button>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  resetAllProgress();
                  setConfirmReset(false);
                  setStatusMsg("Reset completed cleanly.");
                }}
                className="h-9 rounded-[8px] bg-desk-danger px-4 font-medium text-white"
              >
                Confirm reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="h-9 rounded-[8px] border border-desk-border px-3.5 text-desk-ink"
              >
                Cancel
              </button>
            </div>
          )}
        </section>

        <footer className="pb-4 text-xs text-desk-mute">
          Design system refined with{" "}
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
    </AppShell>
  );
}
