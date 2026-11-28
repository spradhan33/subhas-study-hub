"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { ExternalLink, History, PlusCircle, Search, Star } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { useStudyHub } from "@/context/StudyHubContext";
import {
  evaluateProblemMastery,
  getShortStatusLabel,
  getStatusLabel,
  requiresRevision,
} from "@/lib/mastery";
import { ALL_PROBLEMS } from "@/lib/roadmap";
import type { AssistanceLevel, AttemptResult, Difficulty, LeetCodeStatus } from "@/types";

function LeetCodeContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";

  const { state, analytics, logProblemAttempt, toggleProblemStar } = useStudyHub();

  const [query, setQuery] = useState(initialQuery);
  const [topicFilter, setTopicFilter] = useState<string>("all");
  const [diffFilter, setDiffFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [phaseFilter, setPhaseFilter] = useState<string>("all");
  const [revisionOnly, setRevisionOnly] = useState(false);

  const [activeLc, setActiveLc] = useState<number | null>(null);
  const [attemptDate, setAttemptDate] = useState<string>(analytics.logicalTodayIso);
  const [result, setResult] = useState<AttemptResult>("accepted");
  const [assistanceLevel, setAssistanceLevel] = useState<AssistanceLevel>("none");
  const [timeSpent, setTimeSpent] = useState<number>(25);
  const [notes, setNotes] = useState<string>("");

  useEffect(() => {
    if (activeLc === null) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setActiveLc(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeLc]);

  const topics = useMemo(
    () => Array.from(new Set(ALL_PROBLEMS.map((p) => p.topic))).sort(),
    []
  );

  const filteredProblems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_PROBLEMS.filter((p) => {
      const pState = state.problemStates[p.leetcodeNumber];
      const status: LeetCodeStatus = pState?.status ?? "not_started";
      if (q) {
        const numMatch = String(p.leetcodeNumber).includes(q.replace(/^#/, ""));
        const titleMatch = p.title.toLowerCase().includes(q);
        const topicMatch = p.topic.toLowerCase().includes(q);
        if (!numMatch && !titleMatch && !topicMatch) return false;
      }
      if (topicFilter !== "all" && p.topic !== topicFilter) return false;
      if (diffFilter !== "all" && p.difficulty !== (diffFilter as Difficulty)) return false;
      if (statusFilter !== "all" && status !== (statusFilter as LeetCodeStatus)) return false;
      if (phaseFilter !== "all" && p.phase !== Number(phaseFilter)) return false;
      if (revisionOnly && (!pState || !requiresRevision(pState))) return false;
      return true;
    });
  }, [query, topicFilter, diffFilter, statusFilter, phaseFilter, revisionOnly, state.problemStates]);

  function openAttemptModal(lcNum: number) {
    setActiveLc(lcNum);
    setAttemptDate(analytics.logicalTodayIso);
    setResult("accepted");
    setAssistanceLevel("none");
    setTimeSpent(25);
    setNotes("");
  }

  function handleSaveAttempt(e: React.FormEvent) {
    e.preventDefault();
    if (!activeLc) return;
    logProblemAttempt({
      leetcodeNumber: activeLc,
      attemptDate,
      result,
      assistanceLevel,
      timeSpentMinutes: timeSpent,
      notes,
    });
    setActiveLc(null);
  }

  const activeProblem = activeLc
    ? ALL_PROBLEMS.find((p) => p.leetcodeNumber === activeLc)
    : null;
  const activeProblemState = activeLc ? state.problemStates[activeLc] : null;
  const activeEval = activeProblem
    ? evaluateProblemMastery(
        activeProblemState?.attempts ?? [],
        activeProblem.isPreseededAiAssisted
      )
    : null;

  function statusPillClass(status: LeetCodeStatus): string {
    if (status === "independently_mastered") {
      return "border-desk-emerald/40 bg-desk-emerald-soft text-desk-emerald";
    }
    if (status === "ai_assisted") {
      return "border-desk-amber/40 bg-desk-amber-soft text-desk-amber";
    }
    if (status === "needs_revision") {
      return "border-desk-danger/40 bg-desk-danger-soft text-desk-danger";
    }
    if (status === "accepted_independently") {
      return "border-desk-emerald/30 text-desk-emerald";
    }
    return "border-desk-border text-desk-mute";
  }

  return (
    <AppShell
      title="LeetCode tracker"
      subtitle={`${ALL_PROBLEMS.length} roadmap problems · Independently Mastered requires 2 independent solves ≥ 3 calendar days apart`}
    >
      <div className="space-y-6">
        {/* Clean Ledger Summary Strip */}
        <section className="logbook-card grid grid-cols-2 gap-4 p-5 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["Catalog", analytics.leetcode.totalCatalog, "text-desk-ink"],
            ["AI-assisted", analytics.leetcode.aiAssisted, "text-desk-amber"],
            ["Accepted (1x)", analytics.leetcode.byStatus.accepted_independently, "text-desk-ink"],
            ["Mastered", analytics.leetcode.independentlyMastered, "text-desk-emerald"],
            ["Needs revision", analytics.leetcode.byStatus.needs_revision, "text-desk-danger"],
            ["Not started", analytics.leetcode.byStatus.not_started, "text-desk-secondary"],
          ].map(([label, val, color]) => (
            <div key={String(label)}>
              <div className="text-xs text-desk-mute">{label}</div>
              <div className={`mt-1 font-mono-num text-2xl font-medium ${color}`}>
                {val}
              </div>
            </div>
          ))}
        </section>

        {/* Quiet Mastery Policy Note */}
        <p className="border-l-2 border-desk-amber pl-3 text-xs leading-relaxed text-desk-secondary">
          The 11 pre-seeded problems (#7, #9, #1281, #2520, #412, #509, #326, #118, #119, #1572, #1295) start as{" "}
          <span className="font-medium text-desk-ink">AI-Assisted — Requires Independent Revision</span>. Log 2 accepted independent solves at least 3 calendar days apart to reach Independently Mastered.
        </p>

        {/* Search & Filters */}
        <section className="logbook-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search
              className="absolute left-3 top-2.5 h-4 w-4 text-desk-mute"
              strokeWidth={1.5}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by # or problem"
              aria-label="Search problems by number, title, or topic"
              className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated pl-9 pr-3 text-xs text-desk-ink"
            />
          </div>

          <select
            aria-label="Filter by topic"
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
            aria-label="Filter by difficulty"
            value={diffFilter}
            onChange={(e) => setDiffFilter(e.target.value)}
            className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-xs text-desk-ink"
          >
            <option value="all">All difficulties</option>
            <option value="E">Easy (E)</option>
            <option value="M">Medium (M)</option>
            <option value="H">Hard (H)</option>
          </select>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-xs text-desk-ink"
          >
            <option value="all">All statuses</option>
            <option value="ai_assisted">AI-Assisted</option>
            <option value="needs_revision">Needs revision</option>
            <option value="accepted_independently">Accepted independently</option>
            <option value="independently_mastered">Independently mastered</option>
            <option value="attempted">Attempted</option>
            <option value="not_started">Not started</option>
          </select>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by phase"
              value={phaseFilter}
              onChange={(e) => setPhaseFilter(e.target.value)}
              className="h-9 flex-1 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-xs text-desk-ink"
            >
              <option value="all">All phases</option>
              {[1, 2, 3, 4, 5, 6].map((ph) => (
                <option key={ph} value={ph}>
                  Phase {ph}
                </option>
              ))}
            </select>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-desk-secondary">
              <input
                type="checkbox"
                checked={revisionOnly}
                onChange={(e) => setRevisionOnly(e.target.checked)}
                className="h-4 w-4 accent-[#e5a038]"
              />
              <span>Rev</span>
            </label>
          </div>
        </section>

        {/* Dedicated Mobile Problem Cards (< md) */}
        <section className="space-y-3 md:hidden">
          {filteredProblems.map((prob) => {
            const pState = state.problemStates[prob.leetcodeNumber];
            const status = pState?.status ?? "not_started";
            return (
              <article key={prob.leetcodeNumber} className="logbook-card p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-mono-num text-xs text-desk-secondary">
                      <span>#{prob.leetcodeNumber}</span>
                      <span>·</span>
                      <span>{prob.difficulty}</span>
                      <span>·</span>
                      <span>Phase {prob.phase}</span>
                    </div>
                    <a
                      href={prob.url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-desk-ink hover:text-desk-amber"
                    >
                      <span>{prob.title}</span>
                      <ExternalLink className="h-3.5 w-3.5 text-desk-mute shrink-0" strokeWidth={1.5} />
                    </a>
                    <div className="mt-0.5 text-xs text-desk-mute">
                      {prob.topic} · {prob.sourceRef} · Day {prob.firstSeenDay}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Star LC #${prob.leetcodeNumber}`}
                    onClick={() => toggleProblemStar(prob.leetcodeNumber)}
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-desk-border ${
                      pState?.starred ? "text-desk-amber" : "text-desk-mute"
                    }`}
                  >
                    <Star
                      className="h-4 w-4"
                      strokeWidth={1.5}
                      fill={pState?.starred ? "currentColor" : "none"}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-desk-border pt-3">
                  <span
                    className={`inline-block rounded-[4px] border px-2 py-0.5 font-mono-num text-xs ${statusPillClass(status)}`}
                  >
                    {getShortStatusLabel(status)}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num text-xs text-desk-mute">
                      {pState?.attempts.length ?? 0} tries
                    </span>
                    <button
                      type="button"
                      onClick={() => openAttemptModal(prob.leetcodeNumber)}
                      className="btn-press inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-desk-border-strong bg-desk-elevated px-3 text-xs font-medium text-desk-ink"
                    >
                      <PlusCircle className="h-3.5 w-3.5 text-desk-mute" strokeWidth={1.5} />
                      <span>Log attempt</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
          {filteredProblems.length === 0 && (
            <div className="logbook-card p-8 text-center text-xs text-desk-mute">
              No matching LeetCode problems found.
            </div>
          )}
        </section>

        {/* Desktop Table (>= md) */}
        <section className="logbook-card hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-desk-border bg-desk-elevated text-xs font-medium text-desk-secondary">
              <tr>
                <th className="px-4 py-3 font-medium">ID</th>
                <th className="px-4 py-3 font-medium">Problem</th>
                <th className="px-4 py-3 font-medium">Topic and phase</th>
                <th className="px-4 py-3 font-medium">Diff</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium text-right">Attempts</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-desk-border">
              {filteredProblems.map((prob) => {
                const pState = state.problemStates[prob.leetcodeNumber];
                const status = pState?.status ?? "not_started";
                return (
                  <tr key={prob.leetcodeNumber} className="hover:bg-desk-elevated/40">
                    <td className="px-4 py-3 font-mono-num text-desk-secondary">
                      #{prob.leetcodeNumber}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-medium text-desk-ink">
                          {prob.title}
                        </span>
                        <a
                          href={prob.url}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Open LC #${prob.leetcodeNumber}`}
                          className="text-desk-mute hover:text-desk-amber"
                        >
                          <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </a>
                      </div>
                      <div className="text-xs text-desk-mute">
                        {prob.sourceRef} · Day {prob.firstSeenDay}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-desk-secondary">
                      <div>{prob.topic}</div>
                      <div className="font-mono-num text-xs text-desk-mute">
                        Phase {prob.phase}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono-num text-desk-secondary">
                      {prob.difficulty}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        title={getStatusLabel(status)}
                        className={`inline-block rounded-[4px] border px-2 py-0.5 font-mono-num text-xs ${statusPillClass(status)}`}
                      >
                        {getShortStatusLabel(status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num text-desk-mute">
                      {pState?.attempts.length ?? 0}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleProblemStar(prob.leetcodeNumber)}
                          aria-label={`Star LC #${prob.leetcodeNumber}`}
                          title="Star for revision center"
                          className={`btn-press flex h-8 w-8 items-center justify-center rounded-[8px] border border-desk-border ${
                            pState?.starred ? "text-desk-amber" : "text-desk-mute hover:text-desk-ink"
                          }`}
                        >
                          <Star
                            className="h-4 w-4"
                            strokeWidth={1.5}
                            fill={pState?.starred ? "currentColor" : "none"}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => openAttemptModal(prob.leetcodeNumber)}
                          className="btn-press inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-xs font-medium text-desk-ink hover:border-desk-border-strong"
                        >
                          <PlusCircle className="h-3.5 w-3.5 text-desk-mute" strokeWidth={1.5} />
                          <span>Log attempt</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredProblems.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-desk-mute">
                    No matching LeetCode problems found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </div>

      {/* Attempt Logger & History Modal */}
      {activeProblem && activeEval && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Log attempt for LC #${activeProblem.leetcodeNumber}`}
        >
          <div className="logbook-panel max-h-[90vh] w-full max-w-lg overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-desk-border pb-3">
              <div>
                <div className="font-mono-num text-xs text-desk-amber">
                  LC #{activeProblem.leetcodeNumber} · {activeProblem.topic}
                </div>
                <h3 className="mt-0.5 text-base font-medium text-desk-ink">
                  {activeProblem.title}
                </h3>
                <p className="mt-1 text-xs text-desk-secondary">
                  {activeEval.nextMilestoneText}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveLc(null)}
                className="text-xs text-desk-mute hover:text-desk-ink"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSaveAttempt} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="att-date" className="mb-1.5 block text-desk-secondary">
                    Attempt date
                  </label>
                  <input
                    id="att-date"
                    type="date"
                    required
                    value={attemptDate}
                    onChange={(e) => setAttemptDate(e.target.value)}
                    className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 font-mono-num text-desk-ink"
                  />
                </div>
                <div>
                  <label htmlFor="att-time" className="mb-1.5 block text-desk-secondary">
                    Time spent (min)
                  </label>
                  <input
                    id="att-time"
                    type="number"
                    min={1}
                    max={300}
                    required
                    value={timeSpent}
                    onChange={(e) => setTimeSpent(Number(e.target.value) || 20)}
                    className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 font-mono-num text-desk-ink"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="att-result" className="mb-1.5 block text-desk-secondary">
                    Result
                  </label>
                  <select
                    id="att-result"
                    value={result}
                    onChange={(e) => setResult(e.target.value as AttemptResult)}
                    className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-desk-ink"
                  >
                    <option value="accepted">Accepted (all tests passed)</option>
                    <option value="partial">Partial / TLE / WA</option>
                    <option value="failed">Could not solve</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="att-assist" className="mb-1.5 block text-desk-secondary">
                    Assistance level
                  </label>
                  <select
                    id="att-assist"
                    value={assistanceLevel}
                    onChange={(e) => setAssistanceLevel(e.target.value as AssistanceLevel)}
                    className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-desk-ink"
                  >
                    <option value="none">None (100% independent)</option>
                    <option value="hint">Hint used</option>
                    <option value="ai_assisted">AI-assisted</option>
                    <option value="solution_viewed">Viewed solution</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="att-notes" className="mb-1.5 block text-desk-secondary">
                  Attempt notes
                </label>
                <textarea
                  id="att-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Complexity, edge cases, or mistakes"
                  className="w-full rounded-[8px] border border-desk-border bg-desk-elevated p-2.5 text-desk-ink"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveLc(null)}
                  className="h-9 rounded-[8px] border border-desk-border px-3.5 text-desk-secondary hover:text-desk-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 rounded-[8px] bg-desk-btn-primary px-4 font-medium text-desk-btn-primary-ink"
                >
                  Save attempt
                </button>
              </div>
            </form>

            <div className="space-y-2 border-t border-desk-border pt-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-desk-ink">
                <History className="h-4 w-4 text-desk-mute" strokeWidth={1.5} />
                <span>Attempt history ({activeProblemState?.attempts.length ?? 0})</span>
              </div>
              {activeProblemState?.attempts.length ? (
                <ul className="divide-y divide-desk-border text-xs">
                  {activeProblemState.attempts.map((a) => (
                    <li
                      key={a.id}
                      className="flex items-center justify-between gap-2 py-2"
                    >
                      <div>
                        <span className="font-mono-num text-desk-ink">{a.attemptDate}</span>{" "}
                        <span className="text-desk-amber">· {a.result}</span>{" "}
                        <span className="text-desk-mute">· assist: {a.assistanceLevel}</span>
                        {a.notes && <div className="mt-0.5 text-desk-secondary">{a.notes}</div>}
                      </div>
                      <span className="font-mono-num text-desk-mute">{a.timeSpentMinutes}m</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-desk-mute">
                  {activeProblem.isPreseededAiAssisted
                    ? "Pre-seeded from prior AI-assisted practice. Log your independent solves here."
                    : "No attempts logged yet."}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function LeetCodePage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-desk-mute">Loading tracker…</div>}>
      <LeetCodeContent />
    </Suspense>
  );
}
