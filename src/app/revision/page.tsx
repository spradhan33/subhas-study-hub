"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Calendar as CalendarIcon,
  Check,
  Clock,
  HelpCircle,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useStudyHub } from "@/context/StudyHubContext";
import { evaluateProblemMastery, getStatusLabel } from "@/lib/mastery";
import { DEFAULT_REVISION_INTERVALS, DEFAULT_REVISION_SETTINGS } from "@/lib/revision";
import { ALL_PROBLEMS, PROBLEM_BY_NUMBER, TASK_BY_ID } from "@/lib/roadmap";
import {
  EXAM_BREAK_LABEL,
  formatReadableDate,
  isExamBreakDate,
  nextValidProductiveDate,
} from "@/lib/schedule";
import type { AssistanceLevel, RevisionEventRecord, RevisionResult } from "@/types";

type RevisionTab =
  | "due_today"
  | "overdue"
  | "upcoming"
  | "all_pending"
  | "completed"
  | "calendar"
  | "mastered"
  | "settings";

function formatAssistanceLabel(level: AssistanceLevel): string {
  switch (level) {
    case "none":
      return "Independent";
    case "hint":
      return "Hint used";
    case "ai_assisted":
      return "AI-assisted";
    case "solution_viewed":
      return "Solution viewed";
  }
}

function formatOutcomeLabel(outcome: RevisionResult | null): string {
  switch (outcome) {
    case "solved_independently":
      return "Solved independently";
    case "needed_hint":
      return "Needed a hint";
    case "needed_ai":
      return "Needed AI/help";
    case "could_not_solve":
      return "Could not solve";
    default:
      return "Pending";
  }
}

export default function RevisionPage() {
  const {
    state,
    analytics,
    submitRevisionReview,
    rescheduleRevisionEvent,
    updateRevisionSettings,
    toggleProblemStar,
  } = useStudyHub();

  const revSettings = state.settings.revision ?? DEFAULT_REVISION_SETTINGS;
  const todayIso = analytics.logicalTodayIso;

  const [tab, setTab] = useState<RevisionTab>(() =>
    analytics.revision.overdueCount > 0 ? "overdue" : "all_pending"
  );
  const [reviewDate, setReviewDate] = useState<string>(todayIso);
  const [searchQuery, setSearchQuery] = useState("");
  const [topicFilter, setTopicFilter] = useState("all");
  const [diffFilter, setDiffFilter] = useState("all");
  const [trackFilter, setTrackFilter] = useState("all");
  const [noteOpenId, setNoteOpenId] = useState<string | null>(null);
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [intervalInput, setIntervalInput] = useState(revSettings.intervals.join(", "));
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [calendarMonth, setCalendarMonth] = useState<string>("2026-12");

  const allEvents = useMemo(() => state.revisionEvents ?? [], [state.revisionEvents]);

  const previousOutcomesBySource = useMemo(() => {
    const map = new Map<string, RevisionEventRecord[]>();
    for (const ev of allEvents) {
      if (ev.status !== "completed") continue;
      const arr = map.get(ev.sourceKey) ?? [];
      arr.push(ev);
      map.set(ev.sourceKey, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => a.revisionNumber - b.revisionNumber);
    }
    return map;
  }, [allEvents]);

  const topics = useMemo(
    () => Array.from(new Set(allEvents.map((e) => e.topic))).sort(),
    [allEvents]
  );

  const categorized = useMemo(() => {
    const dueToday: RevisionEventRecord[] = [];
    const overdue: RevisionEventRecord[] = [];
    const upcoming: RevisionEventRecord[] = [];
    const completed: RevisionEventRecord[] = [];

    for (const ev of allEvents) {
      if (ev.status === "completed") {
        completed.push(ev);
        continue;
      }
      if (ev.status !== "pending") continue;
      if (ev.dueDate < todayIso) overdue.push(ev);
      else if (ev.dueDate === todayIso) dueToday.push(ev);
      else upcoming.push(ev);
    }

    dueToday.sort((a, b) => a.revisionNumber - b.revisionNumber || a.title.localeCompare(b.title));
    overdue.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.revisionNumber - b.revisionNumber);
    upcoming.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.revisionNumber - b.revisionNumber);
    completed.sort(
      (a, b) =>
        (b.completedDate ?? b.updatedAt).localeCompare(a.completedDate ?? a.updatedAt) ||
        b.revisionNumber - a.revisionNumber
    );

    return {
      dueToday,
      overdue,
      upcoming,
      allPending: [...overdue, ...dueToday, ...upcoming],
      completed,
    };
  }, [allEvents, todayIso]);

  const masteredProblems = useMemo(
    () =>
      ALL_PROBLEMS.filter(
        (p) => state.problemStates[p.leetcodeNumber]?.status === "independently_mastered"
      ),
    [state.problemStates]
  );

  const visibleEvents = useMemo(() => {
    let sourceList: RevisionEventRecord[] = [];
    if (tab === "due_today") sourceList = categorized.dueToday;
    else if (tab === "overdue") sourceList = categorized.overdue;
    else if (tab === "upcoming") sourceList = categorized.upcoming;
    else if (tab === "all_pending") sourceList = categorized.allPending;
    else if (tab === "completed") sourceList = categorized.completed;

    const q = searchQuery.trim().toLowerCase();
    return sourceList.filter((ev) => {
      if (q) {
        const numMatch = ev.leetcodeNumber && String(ev.leetcodeNumber).includes(q.replace(/^#/, ""));
        const titleMatch = ev.title.toLowerCase().includes(q);
        const topicMatch = ev.topic.toLowerCase().includes(q);
        if (!numMatch && !titleMatch && !topicMatch) return false;
      }
      if (topicFilter !== "all" && ev.topic !== topicFilter) return false;
      if (diffFilter !== "all") {
        if (diffFilter === "concept") {
          if (ev.difficulty !== null) return false;
        } else if (ev.difficulty !== diffFilter) {
          return false;
        }
      }
      if (trackFilter !== "all" && ev.learningTrack !== trackFilter) return false;
      return true;
    });
  }, [categorized, diffFilter, searchQuery, tab, topicFilter, trackFilter]);

  function handleGrade(ev: RevisionEventRecord, outcome: RevisionResult) {
    const safeDate = nextValidProductiveDate(reviewDate || todayIso);
    submitRevisionReview({
      eventId: ev.id,
      outcome,
      reviewDate: safeDate,
      notes: draftNotes[ev.id] ?? "",
    });
    setNoteOpenId(null);
  }

  function handleSaveIntervals(e: React.FormEvent) {
    e.preventDefault();
    const nums = intervalInput
      .split(/[,\s]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 1 && n <= 365);
    if (nums.length === 0) {
      setSettingsMsg("Enter at least one positive day interval (e.g. 1, 3, 7, 14, 30).");
      return;
    }
    updateRevisionSettings({ intervals: nums });
    setIntervalInput(Array.from(new Set(nums.map((n) => Math.round(n)))).sort((a, b) => a - b).join(", "));
    setSettingsMsg("Spaced repetition intervals saved. Existing revision history was preserved.");
  }

  const calendarCells = useMemo(() => {
    const [yr, mo] = calendarMonth.split("-").map(Number);
    const first = new Date(Date.UTC(yr, mo - 1, 1));
    const startDow = first.getUTCDay();
    const daysInMonth = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
    const cells: (string | null)[] = Array(startDow).fill(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${yr}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [calendarMonth]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, { pending: RevisionEventRecord[]; completed: RevisionEventRecord[] }>();
    for (const ev of allEvents) {
      if (ev.status === "cancelled") continue;
      const dt = ev.status === "completed" ? ev.completedDate ?? ev.dueDate : ev.dueDate;
      const entry = map.get(dt) ?? { pending: [], completed: [] };
      if (ev.status === "pending") entry.pending.push(ev);
      else entry.completed.push(ev);
      map.set(dt, entry);
    }
    return map;
  }, [allEvents]);

  const maxWorkload = Math.max(1, ...analytics.revision.next7DaysWorkload.map((w) => w.count));

  return (
    <AppShell
      title="Revision"
      subtitle={`Intervals: ${revSettings.intervals.join("·")}d · Mastery requires 2 independent solves ≥ 3d apart`}
    >
      <div className="space-y-6">
        {/* KPI Strip */}
        <section className="glass-card grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
          <div>
            <div className="text-xs text-desk-secondary">Due</div>
            <div className="mt-1.5 font-mono-num text-2xl font-semibold text-desk-amber">
              {analytics.revision.dueTodayCount}
            </div>
            <div className="mt-0.5 font-mono-num text-[11px] text-desk-mute">
              {formatReadableDate(todayIso, { day: "numeric", month: "short" })}
            </div>
          </div>
          <div>
            <div className="text-xs text-desk-secondary">Overdue</div>
            <div
              className={`mt-1.5 font-mono-num text-2xl font-semibold ${
                analytics.revision.overdueCount > 0 ? "text-desk-danger" : "text-desk-ink"
              }`}
            >
              {analytics.revision.overdueCount}
            </div>
            <div className="mt-0.5 font-mono-num text-[11px] text-desk-mute">
              Priority
            </div>
          </div>
          <div>
            <div className="text-xs text-desk-secondary">Upcoming</div>
            <div className="mt-1.5 font-mono-num text-2xl font-semibold text-desk-ink">
              {analytics.revision.upcomingCount}
            </div>
            <div className="mt-0.5 font-mono-num text-[11px] text-desk-mute">
              {revSettings.pauseGeneration || !revSettings.autoRevisionEnabled
                ? "Paused"
                : `${revSettings.intervals.join("·")}d`}
            </div>
          </div>
          <div>
            <div className="text-xs text-desk-secondary">Completed</div>
            <div className="mt-1.5 font-mono-num text-2xl font-semibold text-desk-emerald">
              {analytics.revision.completedCount}
            </div>
            <div className="mt-0.5 font-mono-num text-[11px] text-desk-mute">
              {masteredProblems.length} mastered
            </div>
          </div>
        </section>

        {/* Primary View Tabs & Review Date */}
        <div className="glass-card flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Revision views">
            {(
              [
                ["due_today", `Due (${categorized.dueToday.length})`],
                ["overdue", `Overdue (${categorized.overdue.length})`],
                ["upcoming", `Upcoming (${categorized.upcoming.length})`],
                ["all_pending", `All (${categorized.allPending.length})`],
                ["completed", `Completed (${categorized.completed.length})`],
                ["calendar", "Calendar"],
                ["mastered", `Mastered (${masteredProblems.length})`],
                ["settings", "Settings"],
              ] as [RevisionTab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`btn-press h-9 rounded-[8px] border px-3 text-xs font-medium ${
                  tab === key
                    ? "border-desk-amber bg-desk-amber-soft text-desk-amber"
                    : "border-desk-border bg-desk-elevated text-desk-secondary hover:text-desk-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
            <label htmlFor="rev-solve-date" className="text-desk-secondary">
              Date
            </label>
            <input
              id="rev-solve-date"
              type="date"
              value={reviewDate}
              onChange={(e) => setReviewDate(e.target.value)}
              className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 font-mono-num text-xs text-desk-ink"
            />
          </div>
        </div>

        {isExamBreakDate(reviewDate) && (
          <div className="glass-card border-desk-amber/40 bg-exam-hatch px-4 py-3 text-xs">
            <span className="font-mono-num font-medium text-desk-amber">{EXAM_BREAK_LABEL}</span>
            <span className="text-desk-secondary"> · Shifts to 10 Dec 2026</span>
          </div>
        )}

        {/* Search & Filters (for queue / completed views) */}
        {(tab === "due_today" ||
          tab === "overdue" ||
          tab === "upcoming" ||
          tab === "all_pending" ||
          tab === "completed") && (
          <section className="glass-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-desk-mute"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by #, problem, or topic"
                aria-label="Search revisions"
                className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated pl-9 pr-3 text-xs text-desk-ink"
              />
            </div>

            <select
              aria-label="Filter revisions by topic"
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-xs text-desk-ink"
            >
              <option value="all">All topics</option>
              {topics.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter revisions by difficulty"
              value={diffFilter}
              onChange={(e) => setDiffFilter(e.target.value)}
              className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-xs text-desk-ink"
            >
              <option value="all">All difficulties</option>
              <option value="E">Easy (E)</option>
              <option value="M">Medium (M)</option>
              <option value="H">Hard (H)</option>
              <option value="concept">Concept / NQT</option>
            </select>

            <select
              aria-label="Filter revisions by track"
              value={trackFilter}
              onChange={(e) => setTrackFilter(e.target.value)}
              className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-xs text-desk-ink"
            >
              <option value="all">All tracks</option>
              <option value="java_dsa">Java + DSA</option>
              <option value="sharpener_ds">Sharpener DS</option>
            </select>
          </section>
        )}

        {/* Active / Completed Revision List */}
        {(tab === "due_today" ||
          tab === "overdue" ||
          tab === "upcoming" ||
          tab === "all_pending" ||
          tab === "completed") && (
          <section className="glass-panel divide-y divide-desk-border px-4 sm:px-6">
            {visibleEvents.map((ev) => {
              const prob = ev.leetcodeNumber ? PROBLEM_BY_NUMBER[ev.leetcodeNumber] : null;
              const probState = ev.leetcodeNumber
                ? state.problemStates[ev.leetcodeNumber]
                : null;
              const evalRes = prob
                ? evaluateProblemMastery(probState?.attempts ?? [], prob.isPreseededAiAssisted)
                : null;
              const taskSeed = ev.taskId ? TASK_BY_ID[ev.taskId] : null;
              const prevHistory = previousOutcomesBySource.get(ev.sourceKey) ?? [];
              const isOverdue = ev.status === "pending" && ev.dueDate < todayIso;
              const isDueToday = ev.status === "pending" && ev.dueDate === todayIso;

              const statusTag =
                ev.status === "completed"
                  ? `Completed · ${formatOutcomeLabel(ev.outcome)}`
                  : isOverdue
                    ? "Overdue"
                    : isDueToday
                      ? "Due today"
                      : "Upcoming";

              return (
                <article key={ev.id} className="space-y-3 py-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="rounded-[4px] border border-desk-border-strong bg-desk-elevated px-1.5 py-0.5 font-mono-num text-[11px] font-medium text-desk-amber">
                          R{ev.revisionNumber}
                        </span>
                        {ev.leetcodeNumber && (
                          <span className="font-mono-num text-xs text-desk-secondary">
                            #{ev.leetcodeNumber}
                          </span>
                        )}
                        {ev.leetcodeNumber ? (
                          <Link
                            href={`/leetcode?q=${ev.leetcodeNumber}`}
                            className="text-sm font-medium text-desk-ink hover:text-desk-amber"
                          >
                            {ev.title}
                          </Link>
                        ) : taskSeed ? (
                          <Link
                            href={`/today?day=${taskSeed.currentDayNumber}`}
                            className="text-sm font-medium text-desk-ink hover:text-desk-amber"
                          >
                            {ev.title}
                          </Link>
                        ) : (
                          <span className="text-sm font-medium text-desk-ink">{ev.title}</span>
                        )}
                        <span className="font-mono-num text-xs text-desk-mute">
                          · {ev.difficulty ?? "Concept"} · {ev.topic}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num text-xs">
                        <span
                          className={
                            ev.status === "completed"
                              ? "text-desk-emerald"
                              : isOverdue
                                ? "text-desk-danger"
                                : isDueToday
                                  ? "text-desk-amber"
                                  : "text-desk-secondary"
                          }
                        >
                          {statusTag}
                        </span>
                        <span className="text-desk-mute">Due {ev.dueDate}</span>
                        <span className="text-desk-mute">
                          Completed {ev.originalCompletionDate}
                        </span>
                        <span className="text-desk-mute">
                          Origin: {formatAssistanceLabel(ev.originalAssistanceLevel)}
                        </span>
                      </div>

                      {evalRes && (
                        <div className="text-xs text-desk-secondary">
                          <span className="text-desk-amber">{getStatusLabel(evalRes.status)}</span>
                          {" · "}
                          <span className="text-desk-mute">{evalRes.nextMilestoneText}</span>
                        </div>
                      )}

                      {prevHistory.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="text-[11px] text-desk-mute">Previous reviews:</span>
                          {prevHistory.map((h) => (
                            <span
                              key={h.id}
                              className="rounded-[4px] border border-desk-border bg-desk-elevated px-2 py-0.5 font-mono-num text-[11px] text-desk-secondary"
                            >
                              R{h.revisionNumber}: {formatOutcomeLabel(h.outcome)} ({h.completedDate ?? h.dueDate})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Due date reschedule + star */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {ev.status === "pending" && (
                        <input
                          type="date"
                          aria-label={`Reschedule due date for ${ev.title} R${ev.revisionNumber}`}
                          value={ev.dueDate}
                          onChange={(e) => {
                            if (e.target.value) rescheduleRevisionEvent(ev.id, e.target.value);
                          }}
                          className="h-8 rounded-[8px] border border-desk-border bg-desk-elevated px-2 font-mono-num text-xs text-desk-ink"
                          title="Adjust revision due date (3–9 Dec blocked)"
                        />
                      )}
                      {ev.leetcodeNumber && (
                        <button
                          type="button"
                          aria-label={`Toggle star for LC #${ev.leetcodeNumber}`}
                          onClick={() => toggleProblemStar(ev.leetcodeNumber!)}
                          className={`btn-press flex h-8 w-8 items-center justify-center rounded-[8px] border border-desk-border ${
                            probState?.starred ? "text-desk-amber" : "text-desk-mute"
                          }`}
                        >
                          <Star
                            className="h-4 w-4"
                            strokeWidth={1.5}
                            fill={probState?.starred ? "currentColor" : "none"}
                          />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 4 Revision Feedback Actions */}
                  {ev.status === "pending" && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleGrade(ev, "solved_independently")}
                          className="btn-press inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-desk-emerald/40 bg-desk-emerald-soft px-3 text-xs font-medium text-desk-emerald hover:border-desk-emerald"
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                          <span>Solved independently</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleGrade(ev, "needed_hint")}
                          className="btn-press inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-desk-amber/40 bg-desk-amber-soft px-3 text-xs font-medium text-desk-amber"
                        >
                          <HelpCircle className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                          <span>Needed a hint</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleGrade(ev, "needed_ai")}
                          className="btn-press inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-desk-border-strong bg-desk-elevated px-3 text-xs text-desk-ink hover:border-desk-amber"
                        >
                          <Sparkles className="h-3.5 w-3.5 text-desk-amber" strokeWidth={1.5} aria-hidden="true" />
                          <span>Needed AI/help</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleGrade(ev, "could_not_solve")}
                          className="btn-press inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-desk-danger/40 bg-desk-danger-soft px-3 text-xs font-medium text-desk-danger"
                        >
                          <XCircle className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                          <span>Could not solve</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setNoteOpenId(noteOpenId === ev.id ? null : ev.id)}
                        className="text-xs text-desk-mute hover:text-desk-ink"
                      >
                        {noteOpenId === ev.id ? "Hide note" : "Add review note"}
                      </button>
                    </div>
                  )}

                  {noteOpenId === ev.id && ev.status === "pending" && (
                    <div className="pt-1">
                      <input
                        type="text"
                        aria-label={`Review note for ${ev.title}`}
                        value={draftNotes[ev.id] ?? ""}
                        onChange={(e) =>
                          setDraftNotes((prev) => ({ ...prev, [ev.id]: e.target.value }))
                        }
                        placeholder="Optional mistake note or edge case to remember before grading..."
                        className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-xs text-desk-ink"
                      />
                    </div>
                  )}
                </article>
              );
            })}

            {visibleEvents.length === 0 && (
              <div className="py-12 text-center text-xs text-desk-mute">
                No revision entries match this view or filter combination. Complete eligible coding tasks or reset filters to populate upcoming cycles.
              </div>
            )}
          </section>
        )}

        {/* Revision Calendar Tab */}
        {tab === "calendar" && (
          <section className="glass-panel p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-desk-border pb-4">
              <div className="flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-desk-amber" strokeWidth={1.5} aria-hidden="true" />
                <h2 className="text-sm font-semibold text-desk-ink">
                  Calendar
                </h2>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  ["2026-11", "Nov 26"],
                  ["2026-12", "Dec 26"],
                  ["2027-01", "Jan 27"],
                  ["2027-02", "Feb 27"],
                  ["2027-03", "Mar 27"],
                  ["2027-04", "Apr 27"],
                ].map(([ym, lbl]) => (
                  <button
                    key={ym}
                    type="button"
                    onClick={() => setCalendarMonth(ym)}
                    className={`btn-press h-8 rounded-[8px] border px-2.5 font-mono-num text-xs ${
                      calendarMonth === ym
                        ? "border-desk-amber bg-desk-amber-soft text-desk-amber"
                        : "border-desk-border bg-desk-elevated text-desk-secondary"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center font-mono-num text-[11px] text-desk-mute">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((w) => (
                <div key={w} className="py-1">
                  {w}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((iso, idx) => {
                if (!iso) return <div key={idx} className="h-14" />;
                const isBreak = isExamBreakDate(iso);
                const isMissed = (state.missedDays ?? []).some((m) => m.date === iso);
                const bucket = eventsByDate.get(iso);
                const pendCount = bucket?.pending.length ?? 0;
                const doneCount = bucket?.completed.length ?? 0;
                const isTodayCell = iso === todayIso;
                return (
                  <div
                    key={iso}
                    title={
                      isBreak
                        ? `${iso}: Exam break`
                        : isMissed
                          ? `${iso}: Missed day`
                          : `${iso}: ${pendCount} pending, ${doneCount} completed`
                    }
                    className={`flex min-h-[58px] flex-col justify-between rounded-[8px] border p-1.5 font-mono-num text-[11px] ${
                      isBreak
                        ? "border-desk-border-strong bg-exam-hatch"
                        : isMissed
                          ? "border-desk-danger/35 bg-desk-danger-soft"
                          : isTodayCell
                            ? "border-desk-amber bg-desk-amber-soft"
                            : "border-desk-border bg-desk-elevated/45"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-desk-ink">{Number(iso.slice(8, 10))}</span>
                      {isBreak && <span className="text-[10px] text-desk-amber">EX</span>}
                      {!isBreak && isMissed && <span className="text-[10px] text-desk-danger">MS</span>}
                    </div>
                    <div className="flex items-center justify-between text-[10px]">
                      {pendCount > 0 ? (
                        <span className="text-desk-amber">{pendCount} due</span>
                      ) : (
                        <span />
                      )}
                      {doneCount > 0 && <span className="text-desk-emerald">{doneCount}✓</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Mastered Archive Tab */}
        {tab === "mastered" && (
          <section className="glass-panel divide-y divide-desk-border px-4 sm:px-6">
            {masteredProblems.map((prob) => {
              const pState = state.problemStates[prob.leetcodeNumber];
              const evalRes = evaluateProblemMastery(
                pState?.attempts ?? [],
                prob.isPreseededAiAssisted
              );
              return (
                <div
                  key={prob.leetcodeNumber}
                  className="flex flex-wrap items-center justify-between gap-2 py-4 text-xs"
                >
                  <div>
                    <Link
                      href={`/leetcode?q=${prob.leetcodeNumber}`}
                      className="font-medium text-desk-ink hover:text-desk-amber"
                    >
                      #{prob.leetcodeNumber} · {prob.title}
                    </Link>
                    <div className="mt-0.5 text-desk-mute">
                      {prob.topic} · {evalRes.nextMilestoneText}
                    </div>
                  </div>
                  <span className="rounded-[4px] border border-desk-emerald/40 bg-desk-emerald-soft px-2 py-0.5 font-mono-num text-desk-emerald">
                    Mastered
                  </span>
                </div>
              );
            })}
            {masteredProblems.length === 0 && (
              <div className="py-12 text-center text-xs text-desk-mute">
                No problems have reached Independently Mastered yet (requires 2 independent solves ≥ 3 calendar days apart).
              </div>
            )}
          </section>
        )}

        {/* Revision Settings Tab */}
        {tab === "settings" && (
          <section className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
            <div className="glass-panel p-5 sm:p-6 space-y-5 text-xs">
              <div className="flex items-center gap-2 border-b border-desk-border pb-3">
                <SlidersHorizontal className="h-4 w-4 text-desk-amber" strokeWidth={1.5} aria-hidden="true" />
                <h2 className="text-sm font-semibold text-desk-ink">
                  Settings
                </h2>
              </div>

              {settingsMsg && (
                <div className="rounded-[8px] border border-desk-emerald/40 bg-desk-emerald-soft px-3 py-2 text-desk-emerald">
                  {settingsMsg}
                </div>
              )}

              <div className="space-y-3">
                <label className="flex cursor-pointer items-start justify-between gap-3 rounded-[8px] border border-desk-border bg-desk-elevated p-3">
                  <div>
                    <div className="font-medium text-desk-ink">
                      Automatic spaced-repetition generation
                    </div>
                    <div className="mt-0.5 text-desk-secondary">
                      Automatically schedules R1..R5 reviews whenever you complete an eligible coding task, LeetCode problem, or NQT program.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={revSettings.autoRevisionEnabled}
                    onChange={(e) => {
                      updateRevisionSettings({ autoRevisionEnabled: e.target.checked });
                      setSettingsMsg("Updated automatic revision setting. Existing history kept intact.");
                    }}
                    className="mt-1 h-4 w-4 accent-[#e5a038]"
                  />
                </label>

                <label className="flex cursor-pointer items-start justify-between gap-3 rounded-[8px] border border-desk-border bg-desk-elevated p-3">
                  <div>
                    <div className="font-medium text-desk-ink">
                      Temporarily pause new revision generation
                    </div>
                    <div className="mt-0.5 text-desk-secondary">
                      Pause generating new cycles during heavy mock weeks without altering existing pending or completed reviews.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={revSettings.pauseGeneration}
                    onChange={(e) => {
                      updateRevisionSettings({ pauseGeneration: e.target.checked });
                      setSettingsMsg("Updated generation pause state. Existing history kept intact.");
                    }}
                    className="mt-1 h-4 w-4 accent-[#e5a038]"
                  />
                </label>

                <label className="flex cursor-pointer items-start justify-between gap-3 rounded-[8px] border border-desk-border bg-desk-elevated p-3">
                  <div>
                    <div className="font-medium text-desk-ink">
                      Include DSA concept-recall reviews
                    </div>
                    <div className="mt-0.5 text-desk-secondary">
                      Schedule spaced concept-recall reviews when Sigma 9.0 or Striver A2Z lecture lessons are completed.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={revSettings.includeConceptRecall}
                    onChange={(e) => {
                      updateRevisionSettings({ includeConceptRecall: e.target.checked });
                      setSettingsMsg("Updated concept-recall setting. Existing history kept intact.");
                    }}
                    className="mt-1 h-4 w-4 accent-[#e5a038]"
                  />
                </label>
              </div>

              <form onSubmit={handleSaveIntervals} className="space-y-2.5 border-t border-desk-border pt-4">
                <label htmlFor="rev-intervals" className="block font-medium text-desk-ink">
                  Productive-day review intervals (comma-separated)
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="rev-intervals"
                    type="text"
                    value={intervalInput}
                    onChange={(e) => setIntervalInput(e.target.value)}
                    placeholder="1, 3, 7, 14, 30"
                    className="h-9 flex-1 rounded-[8px] border border-desk-border bg-desk-elevated px-3 font-mono-num text-desk-ink"
                  />
                  <button
                    type="submit"
                    className="btn-press h-9 rounded-[8px] bg-desk-btn-primary px-4 font-medium text-desk-btn-primary-ink"
                  >
                    Save intervals
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIntervalInput(DEFAULT_REVISION_INTERVALS.join(", "));
                      updateRevisionSettings({ intervals: [...DEFAULT_REVISION_INTERVALS] });
                      setSettingsMsg("Restored default intervals (1, 3, 7, 14, 30 productive days).");
                    }}
                    className="btn-press h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-desk-secondary hover:text-desk-ink"
                  >
                    Reset defaults
                  </button>
                </div>
                <p className="text-desk-mute">
                  Changing intervals applies to newly completed tasks only and never erases or mutates historical revision logs.
                </p>
              </form>
            </div>

            <div className="space-y-5 text-xs">
              <div className="logbook-card p-5 space-y-4">
                <div className="flex items-center gap-2 border-b border-desk-border pb-3">
                  <Clock className="h-4 w-4 text-desk-amber" strokeWidth={1.5} aria-hidden="true" />
                  <h3 className="text-sm font-medium text-desk-ink">
                    Upcoming 7 productive days workload
                  </h3>
                </div>
                <div className="space-y-2.5">
                  {analytics.revision.next7DaysWorkload.map((w) => (
                    <div key={w.date} className="space-y-1">
                      <div className="flex items-center justify-between font-mono-num">
                        <span className="text-desk-secondary">
                          {formatReadableDate(w.date, { weekday: "short", day: "numeric", month: "short" })}
                        </span>
                        <span className={w.count > 0 ? "text-desk-amber font-medium" : "text-desk-mute"}>
                          {w.count} due
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-desk-elevated">
                        <div
                          className="h-full bg-desk-amber"
                          style={{ width: `${Math.round((w.count / maxWorkload) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="logbook-card p-5 space-y-2.5">
                <div className="flex items-center gap-2 font-medium text-desk-ink">
                  <AlertCircle className="h-4 w-4 text-desk-mute" strokeWidth={1.5} aria-hidden="true" />
                  <span>Reset options moved to Settings</span>
                </div>
                <p className="leading-relaxed text-desk-secondary">
                  To clear only generated revision queues or perform a full progress reset with a backup safety check, use the separate reset controls in Settings.
                </p>
                <Link
                  href="/settings#reset-controls"
                  className="inline-flex items-center gap-1.5 font-medium text-desk-amber hover:underline"
                >
                  <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  <span>Open reset controls &rarr;</span>
                </Link>
              </div>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
