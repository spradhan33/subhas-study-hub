"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CalendarX2, ChevronDown, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ProductiveDayCell } from "@/components/ProductiveDayCell";
import { ScheduleAssistantModal } from "@/components/ScheduleAssistantModal";
import { useStudyHub } from "@/context/StudyHubContext";
import { ARCHIVED_APTITUDE, ROADMAP_DATA } from "@/lib/roadmap";
import { EXAM_BREAK_LABEL, formatReadableDate } from "@/lib/schedule";

export default function RoadmapPage() {
  const { analytics } = useStudyHub();
  const [showArchivedApt, setShowArchivedApt] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);

  return (
    <AppShell
      title="Roadmap"
      subtitle={`75 days · ${analytics.effectiveStartDate} to ${analytics.effectiveEndDate} · 3–9 Dec exam break`}
      headerAction={
        <button
          type="button"
          onClick={() => setScheduleOpen(true)}
          className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-desk-border-strong bg-desk-elevated px-3 text-xs font-medium text-desk-ink hover:border-desk-amber"
        >
          <CalendarX2 className="h-3.5 w-3.5 text-desk-amber" strokeWidth={1.5} />
          <span>Reschedule</span>
        </button>
      }
    >
      <div className="space-y-6">
        {analytics.phaseSummaries.map((phase) => {
          const daysInPhase = analytics.daySummaries.filter(
            (d) => d.phase === phase.phaseNumber
          );
          return (
            <section key={phase.phaseNumber} className="glass-panel p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-desk-border pb-4">
                <div className="min-w-0 space-y-1">
                  <div className="font-mono-num text-xs text-desk-amber">
                    Phase {phase.phaseNumber} · Days {phase.dayRange[0]}–{phase.dayRange[1]}
                  </div>
                  <h2 className="text-base font-medium text-desk-ink">
                    {phase.objective}
                  </h2>
                  <p className="text-xs text-desk-secondary">
                    Done criteria: {phase.doneCriteria}
                  </p>
                </div>
                <div className="shrink-0 text-right font-mono-num">
                  <div className="text-xl font-medium text-desk-ink">{phase.pct}%</div>
                  <div className="text-xs text-desk-mute">
                    {phase.completedTasks}/{phase.totalTasks} tasks
                  </div>
                </div>
              </div>

              <div className="divide-y divide-desk-border">
                {daysInPhase.map((day) => {
                  const isToday =
                    day.dayNumber === analytics.currentDayNumber &&
                    !analytics.isTodayExamBreak;
                  const isComplete = day.completionPct === 100;

                  return (
                    <React.Fragment key={day.dayNumber}>
                      <Link
                        href={`/today?day=${day.dayNumber}`}
                        className={`btn-press flex items-center justify-between gap-3 py-3 transition-colors sm:px-3 ${
                          isToday
                            ? "bg-desk-elevated/90 rounded-[8px]"
                            : "hover:bg-desk-elevated/40"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <ProductiveDayCell
                            dayNumber={day.dayNumber}
                            date={day.date}
                            completionPct={day.completionPct}
                            isMissed={day.isMissed}
                            isToday={isToday}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span
                                className={`font-mono-num text-xs font-medium ${
                                  isToday
                                    ? "text-desk-amber"
                                    : isComplete
                                      ? "text-desk-emerald"
                                      : "text-desk-secondary"
                                }`}
                              >
                                Day {day.dayNumber}
                              </span>
                              <span className="font-mono-num text-xs text-desk-mute">
                                {formatReadableDate(day.date, {
                                  weekday: "short",
                                  day: "numeric",
                                  month: "short",
                                })}
                              </span>
                              {day.workloadNote && (
                                <span className="font-mono-num text-[11px] text-desk-amber">
                                  · Balanced
                                </span>
                              )}
                            </div>
                            <div className="truncate text-sm font-medium text-desk-ink">
                              {day.title}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right font-mono-num text-xs">
                          <div className="text-desk-ink">
                            {day.completedTasks}/{day.totalTasks}
                          </div>
                          <div className="text-desk-mute">{day.completionPct}%</div>
                        </div>
                      </Link>

                      {day.dayNumber === 5 && (
                        <div className="my-3 rounded-[8px] border border-desk-border-strong bg-exam-hatch px-4 py-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="font-mono-num text-xs font-medium text-desk-amber">
                                {EXAM_BREAK_LABEL}
                              </div>
                              <div className="mt-1 text-xs text-desk-secondary">
                                3–9 December 2026 — 7 days reserved for college examinations with zero study targets.
                              </div>
                            </div>
                            <span className="font-mono-num text-xs text-desk-ink">
                              Resumes Day 6 · 10 Dec 2026
                            </span>
                          </div>
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </section>
          );
        })}

        {/* Archived Aptitude Vault */}
        <section className="glass-card p-5">
          <button
            type="button"
            onClick={() => setShowArchivedApt((v) => !v)}
            className="flex w-full items-center justify-between gap-4 text-left"
          >
            <div>
              <h2 className="text-sm font-semibold text-desk-ink">Archive</h2>
              <p className="mt-0.5 text-xs text-desk-secondary">
                {ROADMAP_DATA.meta.totalArchivedAptitudeTasks} archived aptitude items
              </p>
            </div>
            {showArchivedApt ? (
              <ChevronDown className="h-4 w-4 shrink-0 text-desk-mute" strokeWidth={1.5} />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0 text-desk-mute" strokeWidth={1.5} />
            )}
          </button>

          {showArchivedApt && (
            <div className="mt-4 max-h-96 divide-y divide-desk-border overflow-y-auto border-t border-desk-border pt-2 text-xs">
              {ARCHIVED_APTITUDE.map((entry) => (
                <div key={entry.originalDayNumber} className="py-3">
                  <div className="font-mono-num font-medium text-desk-secondary">
                    Day {entry.originalDayNumber} · {entry.aptTopic || "Mock"}
                  </div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-desk-mute">
                    {entry.items.map((it, idx) => (
                      <li key={idx}>{it.text}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      <ScheduleAssistantModal
        open={scheduleOpen}
        initialMode="restart"
        onClose={() => setScheduleOpen(false)}
      />
    </AppShell>
  );
}
