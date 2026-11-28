"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Check, RotateCcw, Star } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useStudyHub } from "@/context/StudyHubContext";
import { evaluateProblemMastery, getStatusLabel, requiresRevision } from "@/lib/mastery";
import { ALL_PROBLEMS } from "@/lib/roadmap";
import { isExamBreakDate } from "@/lib/schedule";

export default function RevisionPage() {
  const {
    state,
    analytics,
    logProblemAttempt,
    scheduleProblemRevision,
    toggleProblemStar,
  } = useStudyHub();

  const [tab, setTab] = useState<"queue" | "mastered">("queue");
  const [customDate, setCustomDate] = useState<string>(analytics.logicalTodayIso);

  const queued = useMemo(() => {
    return ALL_PROBLEMS.filter((p) => {
      const st = state.problemStates[p.leetcodeNumber];
      return st && requiresRevision(st);
    });
  }, [state.problemStates]);

  const mastered = useMemo(() => {
    return ALL_PROBLEMS.filter((p) => {
      const st = state.problemStates[p.leetcodeNumber];
      return st?.status === "independently_mastered";
    });
  }, [state.problemStates]);

  function quickIndependentSolve(lcNumber: number) {
    const safeDate = isExamBreakDate(customDate) ? "2026-12-10" : customDate;
    logProblemAttempt({
      leetcodeNumber: lcNumber,
      attemptDate: safeDate,
      result: "accepted",
      assistanceLevel: "none",
      timeSpentMinutes: 25,
      notes: "Independent re-solve from Revision Center",
    });
  }

  function quickFailedRevision(lcNumber: number) {
    const safeDate = isExamBreakDate(customDate) ? "2026-12-10" : customDate;
    logProblemAttempt({
      leetcodeNumber: lcNumber,
      attemptDate: safeDate,
      result: "failed",
      assistanceLevel: "hint",
      timeSpentMinutes: 25,
      notes: "Failed independent re-solve — kept in revision queue",
    });
  }

  const list = tab === "queue" ? queued : mastered;

  return (
    <AppShell
      title="Revision center"
      subtitle="AI-assisted, starred, and failed problems · 2 independent solves ≥ 3 calendar days apart for Mastery"
    >
      <div className="space-y-6">
        <div className="logbook-card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTab("queue")}
              className={`btn-press h-9 rounded-[8px] border px-3.5 text-xs font-medium ${
                tab === "queue"
                  ? "border-desk-amber bg-desk-amber-soft text-desk-amber"
                  : "border-desk-border bg-desk-elevated text-desk-secondary hover:text-desk-ink"
              }`}
            >
              Revision queue ({queued.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("mastered")}
              className={`btn-press h-9 rounded-[8px] border px-3.5 text-xs font-medium ${
                tab === "mastered"
                  ? "border-desk-emerald/50 bg-desk-emerald-soft text-desk-emerald"
                  : "border-desk-border bg-desk-elevated text-desk-secondary hover:text-desk-ink"
              }`}
            >
              Mastered archive ({mastered.length})
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="rev-solve-date" className="text-desk-secondary">
              Log solve date
            </label>
            <input
              id="rev-solve-date"
              type="date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 font-mono-num text-xs text-desk-ink"
            />
          </div>
        </div>

        <section className="logbook-panel divide-y divide-desk-border px-4 sm:px-6">
          {list.map((prob) => {
            const pState = state.problemStates[prob.leetcodeNumber];
            const evalRes = evaluateProblemMastery(
              pState?.attempts ?? [],
              prob.isPreseededAiAssisted
            );
            return (
              <div
                key={prob.leetcodeNumber}
                className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-mono-num text-xs text-desk-secondary">
                      #{prob.leetcodeNumber}
                    </span>
                    <Link
                      href={`/leetcode?q=${prob.leetcodeNumber}`}
                      className="text-sm font-medium text-desk-ink hover:text-desk-amber"
                    >
                      {prob.title}
                    </Link>
                    <span className="font-mono-num text-xs text-desk-mute">
                      · {prob.difficulty} · {prob.topic}
                    </span>
                  </div>

                  <div className="text-xs text-desk-secondary">
                    <span className="text-desk-amber">{getStatusLabel(evalRes.status)}</span>
                    {" · "}
                    <span className="text-desk-mute">{evalRes.nextMilestoneText}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <input
                    type="date"
                    aria-label={`Schedule revision date for LC #${prob.leetcodeNumber}`}
                    value={pState?.scheduledRevisionDate ?? ""}
                    onChange={(e) =>
                      scheduleProblemRevision(
                        prob.leetcodeNumber,
                        e.target.value || null
                      )
                    }
                    className="h-8 rounded-[8px] border border-desk-border bg-desk-elevated px-2 font-mono-num text-xs text-desk-ink"
                    title="Scheduled revision date (3–9 Dec blocked)"
                  />

                  <button
                    type="button"
                    aria-label={`Toggle star for LC #${prob.leetcodeNumber}`}
                    onClick={() => toggleProblemStar(prob.leetcodeNumber)}
                    className={`btn-press flex h-8 w-8 items-center justify-center rounded-[8px] border border-desk-border ${
                      pState?.starred ? "text-desk-amber" : "text-desk-mute"
                    }`}
                    title="Toggle star"
                  >
                    <Star
                      className="h-4 w-4"
                      strokeWidth={1.5}
                      fill={pState?.starred ? "currentColor" : "none"}
                    />
                  </button>

                  {tab === "queue" && (
                    <>
                      <button
                        type="button"
                        onClick={() => quickIndependentSolve(prob.leetcodeNumber)}
                        className="btn-press inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-desk-border-strong bg-desk-elevated px-3 text-xs font-medium text-desk-ink hover:border-desk-emerald"
                      >
                        <Check className="h-3.5 w-3.5 text-desk-emerald" strokeWidth={1.5} />
                        <span>Solved alone</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => quickFailedRevision(prob.leetcodeNumber)}
                        className="btn-press inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-surface px-3 text-xs text-desk-secondary hover:border-desk-danger hover:text-desk-danger"
                      >
                        <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>Needed help</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {list.length === 0 && (
            <div className="py-10 text-center text-xs text-desk-mute">
              {tab === "queue"
                ? "Your revision queue is clear."
                : "No problems have passed the 2-solve, 3-day mastery rule yet."}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
