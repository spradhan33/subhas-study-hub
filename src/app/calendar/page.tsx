"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarX2, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ScheduleAssistantModal } from "@/components/ScheduleAssistantModal";
import { useStudyHub } from "@/context/StudyHubContext";
import { getTasksForDay } from "@/lib/analytics";
import { ALL_PROBLEMS } from "@/lib/roadmap";
import {
  EXAM_BREAK_LABEL,
  formatReadableDate,
  getSharpenerPlannedForDate,
  isExamBreakDate,
} from "@/lib/schedule";

function buildMonthsRange(startIso: string, endIso: string) {
  const startY = Number(startIso.slice(0, 4));
  const startM = Number(startIso.slice(5, 7)) - 1;
  const endY = Number(endIso.slice(0, 4));
  const endM = Number(endIso.slice(5, 7)) - 1;
  const out: { year: number; month: number; label: string }[] = [];
  let y = startY;
  let m = startM;
  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  while (y < endY || (y === endY && m <= endM)) {
    out.push({ year: y, month: m, label: `${monthNames[m]} ${y}` });
    m++;
    if (m > 11) {
      m = 0;
      y++;
    }
  }
  return out;
}

function buildMonthGrid(year: number, month: number): (string | null)[] {
  const first = new Date(Date.UTC(year, month, 1));
  const startDow = first.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array(startDow).fill(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    cells.push(iso);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export default function CalendarPage() {
  const { state, analytics, updateTaskStatus, addCalendarOverride, deleteCalendarOverride } =
    useStudyHub();
  const [selectedIso, setSelectedIso] = useState<string>(analytics.logicalTodayIso);
  const [eventTitle, setEventTitle] = useState("");
  const [eventTrack, setEventTrack] = useState<"java_dsa" | "sharpener_ds" | "review" | "note">("review");
  const [eventMinutes, setEventMinutes] = useState(30);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [missedModalOpen, setMissedModalOpen] = useState(false);
  const [scheduleMode, setScheduleMode] = useState<"dec24" | "missed">("missed");

  const months = useMemo(
    () => buildMonthsRange(analytics.effectiveStartDate, analytics.effectiveEndDate),
    [analytics.effectiveStartDate, analytics.effectiveEndDate]
  );

  const missedByDate = useMemo(
    () => new Map((state.missedDays ?? []).map((m) => [m.date, m])),
    [state.missedDays]
  );
  const missedSet = useMemo(() => new Set(missedByDate.keys()), [missedByDate]);

  const daySummaryByDate = useMemo(
    () => new Map(analytics.daySummaries.map((d) => [d.date, d])),
    [analytics.daySummaries]
  );

  const revisionDueByDate = useMemo(() => {
    const map = new Map<string, string[]>();
    const addLabel = (dt: string, label: string) => {
      const list = map.get(dt) ?? [];
      if (!list.includes(label)) list.push(label);
      map.set(dt, list);
    };
    for (const ev of state.revisionEvents ?? []) {
      if (ev.status !== "pending") continue;
      const lbl = ev.leetcodeNumber
        ? `LC #${ev.leetcodeNumber} (R${ev.revisionNumber})`
        : `${ev.title.slice(0, 26)} (R${ev.revisionNumber})`;
      addLabel(ev.dueDate, lbl);
    }
    for (const p of ALL_PROBLEMS) {
      const st = state.problemStates[p.leetcodeNumber];
      if (st?.scheduledRevisionDate) {
        const hasEvent = (state.revisionEvents ?? []).some(
          (e) =>
            e.status === "pending" &&
            e.leetcodeNumber === p.leetcodeNumber &&
            e.dueDate === st.scheduledRevisionDate
        );
        if (!hasEvent) addLabel(st.scheduledRevisionDate, `LC #${p.leetcodeNumber}`);
      }
    }
    return map;
  }, [state.problemStates, state.revisionEvents]);

  const selectedDaySummary = daySummaryByDate.get(selectedIso);
  const selectedDayTasks = useMemo(
    () => (selectedDaySummary ? getTasksForDay(state, selectedDaySummary.dayNumber) : []),
    [state, selectedDaySummary]
  );
  const selectedIsBreak = isExamBreakDate(selectedIso);
  const selectedSharpener = getSharpenerPlannedForDate(
    selectedIso,
    state.settings.sharpenerSchedule,
    selectedDaySummary?.totalTasks ?? 0,
    analytics.effectiveEndDate,
    missedSet
  );
  const selectedMissed = missedByDate.get(selectedIso);
  const selectedOverrides = state.calendarOverrides.filter((o) => o.date === selectedIso);
  const selectedRevs = revisionDueByDate.get(selectedIso) ?? [];

  function handleAddEvent(e: React.FormEvent) {
    e.preventDefault();
    if (selectedIsBreak) {
      setErrorMsg("Exam break: 3–9 Dec blocked.");
      return;
    }
    if (!eventTitle.trim()) return;
    setErrorMsg(null);
    addCalendarOverride({
      date: selectedIso,
      title: eventTitle.trim(),
      track: eventTrack,
      plannedMinutes: eventMinutes,
      notes: "",
    });
    setEventTitle("");
  }

  return (
    <AppShell
      title="Calendar"
      subtitle={`${analytics.effectiveStartDate} to ${analytics.effectiveEndDate} · Exam break 3–9 Dec · ${state.missedDays?.length ?? 0} missed`}
      headerAction={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setScheduleMode("dec24");
              setMissedModalOpen(true);
            }}
            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-desk-btn-primary px-3 text-xs font-medium text-desk-btn-primary-ink"
          >
            <span>24 Dec (+14d)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setScheduleMode("missed");
              setMissedModalOpen(true);
            }}
            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-desk-border-strong bg-desk-elevated px-3 text-xs font-medium text-desk-ink hover:border-desk-amber"
          >
            <CalendarX2 className="h-3.5 w-3.5 text-desk-amber" strokeWidth={1.5} />
            <span>Mark Missed</span>
          </button>
        </div>
      }
    >
      <div className="mb-5 glass-card flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-xs">
        <span className="font-medium text-desk-ink">Legend</span>
        <span className="inline-flex items-center gap-1.5 text-desk-secondary">
          <span className="h-3 w-3 rounded-[4px] border border-sky-500/50 water-fill-complete" />
          <span>100% Done</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-desk-secondary">
          <span className="relative h-3 w-3 overflow-hidden rounded-[4px] border border-sky-500/40 bg-desk-elevated">
            <span className="water-fill water-surface absolute inset-x-0 bottom-0 h-1/2" />
          </span>
          <span>Partial fill (%)</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-desk-secondary">
          <span className="h-3 w-3 rounded-[4px] border border-desk-border bg-desk-elevated/60" />
          <span>0% Scheduled / Future</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-desk-secondary">
          <span className="h-3 w-3 rounded-[4px] border border-desk-danger/45 bg-desk-danger-soft" />
          <span>Missed (MS)</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-desk-secondary">
          <span className="h-3 w-3 rounded-[4px] border border-desk-border-strong bg-exam-hatch" />
          <span>Exam Break (EX)</span>
        </span>
        <span className="inline-flex items-center gap-1.5 text-desk-secondary">
          <span className="h-3 w-3 rounded-[4px] border border-dashed border-desk-border bg-transparent" />
          <span>No scheduled tasks</span>
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <div className="min-w-0 space-y-6">
          {months.map((m) => {
            const cells = buildMonthGrid(m.year, m.month);
            return (
              <section key={m.label} className="glass-panel p-4 sm:p-5 space-y-3">
                <h2 className="text-sm font-semibold text-desk-ink">{m.label}</h2>
                <div className="grid grid-cols-7 gap-1 text-center font-mono-num text-[11px] text-desk-mute">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((w) => (
                    <div key={w} className="py-1">
                      {w}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {cells.map((iso, idx) => {
                    if (!iso) return <div key={idx} className="min-h-[76px] sm:min-h-[88px]" />;
                    const summary = daySummaryByDate.get(iso);
                    const isBreak = isExamBreakDate(iso);
                    const isMissed = missedSet.has(iso);
                    const sharp = getSharpenerPlannedForDate(
                      iso,
                      state.settings.sharpenerSchedule,
                      summary?.totalTasks ?? 0,
                      analytics.effectiveEndDate,
                      missedSet
                    );
                    const revCount = (revisionDueByDate.get(iso) ?? []).length;
                    const dateNum = Number(iso.slice(8, 10));
                    const isSelected = iso === selectedIso;
                    const isToday = iso === analytics.logicalTodayIso;
                    const isFuture = iso > analytics.logicalTodayIso;
                    const hasScheduled = Boolean(summary && summary.totalTasks > 0);
                    const pct = summary?.completionPct ?? 0;

                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => setSelectedIso(iso)}
                        aria-label={`${iso}${summary ? ` Day ${summary.dayNumber} ${pct}% (${summary.completedTasks}/${summary.totalTasks})` : ""}`}
                        className={`btn-press relative flex min-h-[76px] sm:min-h-[88px] flex-col justify-between overflow-hidden rounded-[10px] border p-1.5 sm:p-2 text-left ${
                          isBreak
                            ? "border-desk-border-strong bg-exam-hatch"
                            : isMissed
                              ? "border-desk-danger/45 bg-desk-danger-soft"
                              : !hasScheduled
                                ? isSelected
                                  ? "border-desk-amber border-dashed bg-desk-elevated/40"
                                  : "border-dashed border-desk-border bg-transparent hover:border-desk-border-strong"
                                : isSelected
                                  ? "border-sky-600 ring-1 ring-sky-500/40 bg-desk-elevated/70"
                                  : isToday
                                    ? "border-desk-amber bg-desk-elevated/75"
                                    : isFuture
                                      ? "border-desk-border bg-desk-elevated/35 hover:border-sky-500/40"
                                      : "border-desk-border bg-desk-elevated/60 hover:border-sky-500/40"
                        }`}
                      >
                        {/* Blue water-level fill layer driven strictly by scheduled task completionPct */}
                        {hasScheduled && !isBreak && !isMissed && pct > 0 && (
                          <div
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-x-0 bottom-0 ${
                              pct === 100
                                ? "water-fill-complete"
                                : "water-fill water-surface"
                            }`}
                            style={{ height: `${pct}%` }}
                          />
                        )}

                        <div className="relative z-10 flex w-full items-center justify-between gap-1">
                          <span className="font-mono-num text-xs font-semibold text-desk-ink">
                            {dateNum}
                          </span>
                          {summary && (
                            <span className="font-mono-num text-[10px] font-medium text-desk-secondary">
                              D{summary.dayNumber}
                            </span>
                          )}
                          {isBreak && (
                            <span className="font-mono-num text-[10px] font-medium text-desk-amber">
                              EX
                            </span>
                          )}
                          {!isBreak && isMissed && (
                            <span className="font-mono-num text-[10px] font-medium text-desk-danger">
                              MS
                            </span>
                          )}
                        </div>

                        <div className="relative z-10 space-y-0.5 font-mono-num">
                          {hasScheduled && !isBreak ? (
                            <>
                              <div
                                className={`text-[11px] font-semibold leading-tight ${
                                  pct === 100
                                    ? "text-sky-800 dark:text-sky-200"
                                    : pct > 0
                                      ? "text-sky-700 dark:text-sky-300"
                                      : isMissed
                                        ? "text-desk-danger"
                                        : "text-desk-secondary"
                                }`}
                              >
                                {pct}%
                              </div>
                              <div className="text-[10px] leading-tight text-desk-ink/80">
                                {summary!.completedTasks}/{summary!.totalTasks}
                              </div>
                            </>
                          ) : !isBreak && !isMissed ? (
                            <div className="text-[10px] text-desk-mute">—</div>
                          ) : null}

                          {(sharp.plannedMinutes > 0 || revCount > 0) && !isBreak && (
                            <div className="flex items-center justify-between text-[9px] text-desk-mute">
                              {sharp.plannedMinutes > 0 ? (
                                <span className="hidden sm:inline">
                                  DS {(sharp.plannedMinutes / 60).toFixed(1)}h
                                </span>
                              ) : (
                                <span />
                              )}
                              {revCount > 0 && (
                                <span className="font-medium text-desk-amber">R{revCount}</span>
                              )}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        {/* Selected Day Inspector */}
        <div className="min-w-0">
          <section className="glass-panel p-5 space-y-4 lg:sticky lg:top-20">
            <div className="flex items-start justify-between gap-2 border-b border-desk-border pb-3">
              <div>
                <div className="font-mono-num text-xs text-desk-amber">{selectedIso}</div>
                <h3 className="mt-1 text-base font-semibold text-desk-ink">
                  {formatReadableDate(selectedIso, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </h3>
              </div>
              {!selectedIsBreak && (
                <button
                  type="button"
                  onClick={() => setMissedModalOpen(true)}
                  className="btn-press rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 py-1 text-[11px] font-medium text-desk-ink hover:border-desk-amber"
                >
                  Mark missed
                </button>
              )}
            </div>

            {selectedMissed && (
              <div className="rounded-[10px] border border-desk-danger/35 bg-desk-danger-soft p-3 text-xs">
                <div className="font-medium text-desk-danger">Missed day</div>
                <div className="mt-0.5 text-desk-ink">{selectedMissed.reason}</div>
              </div>
            )}

            {selectedIsBreak ? (
              <div className="rounded-[8px] border border-desk-border-strong bg-exam-hatch p-4 text-xs">
                <div className="font-mono-num font-medium text-desk-amber">
                  {EXAM_BREAK_LABEL}
                </div>
                <p className="mt-1 leading-relaxed text-desk-secondary">
                  No Java + DSA tasks, Sharpener DS sessions, mock tests, or revision targets are scheduled on 3–9 December 2026.
                </p>
              </div>
            ) : (
              <div className="space-y-4 text-xs">
                {selectedDaySummary ? (
                  <div className="space-y-3 border-b border-desk-border pb-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-num font-medium text-sky-700 dark:text-sky-300">
                        Day {selectedDaySummary.dayNumber} · {selectedDaySummary.completionPct}%
                      </span>
                      <span className="font-mono-num text-desk-ink">
                        {selectedDaySummary.completedTasks}/{selectedDaySummary.totalTasks} tasks
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-desk-border">
                      <div
                        className="h-full bg-sky-500 transition-all duration-300"
                        style={{ width: `${selectedDaySummary.completionPct}%` }}
                      />
                    </div>
                    <div className="text-sm font-medium text-desk-ink">
                      {selectedDaySummary.title}
                    </div>
                    {selectedDayTasks.length > 0 && (
                      <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                        {selectedDayTasks.map(({ seed, state: tState }) => (
                          <label
                            key={seed.id}
                            className="flex cursor-pointer items-start gap-2 rounded-[8px] border border-desk-border bg-desk-elevated/55 px-2.5 py-2 hover:border-sky-500/40"
                          >
                            <input
                              type="checkbox"
                              checked={tState.status === "completed"}
                              onChange={(e) =>
                                updateTaskStatus(
                                  seed.id,
                                  e.target.checked ? "completed" : "pending",
                                  selectedIso
                                )
                              }
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-sky-600"
                            />
                            <span
                              className={`flex-1 leading-snug ${
                                tState.status === "completed"
                                  ? "text-desk-mute line-through"
                                  : "text-desk-ink"
                              }`}
                            >
                              {seed.title}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                    <Link
                      href={`/today?day=${selectedDaySummary.dayNumber}`}
                      className="inline-block font-medium text-sky-700 hover:underline dark:text-sky-300"
                    >
                      Open Day {selectedDaySummary.dayNumber} workspace &rarr;
                    </Link>
                  </div>
                ) : (
                  <p className="text-desk-mute">Outside the 75-day productive study window.</p>
                )}

                {selectedSharpener.plannedMinutes > 0 && (
                  <div className="border-b border-desk-border pb-3">
                    <div className="font-medium text-desk-ink">
                      Sharpener Data Science
                    </div>
                    <div className="mt-0.5 text-desk-secondary">
                      {selectedSharpener.label} ({(selectedSharpener.plannedMinutes / 60).toFixed(1)}h)
                    </div>
                  </div>
                )}

                {selectedRevs.length > 0 && (
                  <div className="border-b border-desk-border pb-3">
                    <div className="flex items-center justify-between">
                      <div className="font-medium text-desk-amber">
                        Scheduled revisions ({selectedRevs.length})
                      </div>
                      <Link href="/revision" className="text-desk-secondary hover:text-desk-amber">
                        Open Revision Center &rarr;
                      </Link>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 font-mono-num text-[11px] text-desk-ink">
                      {selectedRevs.map((lbl) => (
                        <span
                          key={lbl}
                          className="rounded-[4px] border border-desk-amber/30 bg-desk-amber-soft px-2 py-0.5 text-desk-amber"
                        >
                          {lbl}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {selectedOverrides.length > 0 && (
                  <div className="space-y-2 border-b border-desk-border pb-3">
                    <div className="font-medium text-desk-ink">Personal notes</div>
                    {selectedOverrides.map((ov) => (
                      <div
                        key={ov.id}
                        className="flex items-center justify-between rounded-[8px] border border-desk-border bg-desk-elevated px-3 py-2"
                      >
                        <div>
                          <span className="font-medium text-desk-ink">{ov.title}</span>
                          <span className="ml-2 font-mono-num text-desk-mute">
                            {ov.plannedMinutes}m
                          </span>
                        </div>
                        <button
                          type="button"
                          aria-label={`Delete ${ov.title}`}
                          onClick={() => deleteCalendarOverride(ov.id)}
                          className="text-desk-mute hover:text-desk-danger"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleAddEvent} className="space-y-2.5">
                  <div className="font-medium text-desk-ink">Add internal study event</div>
                  <input
                    type="text"
                    placeholder="Event or revision reminder"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-desk-ink"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={eventTrack}
                      onChange={(e) =>
                        setEventTrack(
                          e.target.value as "java_dsa" | "sharpener_ds" | "review" | "note"
                        )
                      }
                      className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-desk-ink"
                    >
                      <option value="review">Weekly review</option>
                      <option value="java_dsa">Java + DSA</option>
                      <option value="sharpener_ds">Sharpener DS</option>
                      <option value="note">Milestone note</option>
                    </select>
                    <input
                      type="number"
                      min={10}
                      max={360}
                      aria-label="Planned minutes"
                      value={eventMinutes}
                      onChange={(e) => setEventMinutes(Number(e.target.value) || 30)}
                      className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 font-mono-num text-desk-ink"
                    />
                  </div>
                  {errorMsg && <p className="text-desk-danger">{errorMsg}</p>}
                  <button
                    type="submit"
                    className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-desk-btn-primary px-4 font-medium text-desk-btn-primary-ink"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.5} />
                    <span>Add to calendar</span>
                  </button>
                </form>
              </div>
            )}
          </section>
        </div>
      </div>
      <ScheduleAssistantModal
        open={missedModalOpen}
        initialMode={scheduleMode}
        defaultDate={selectedIso}
        onClose={() => setMissedModalOpen(false)}
      />
    </AppShell>
  );
}
