"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { ExternalLink, History, PlusCircle, Search, Star } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { DonutChart, TrendLineChart } from "@/components/StudyCharts";
import { useStudyHub } from "@/context/StudyHubContext";
import {
  evaluateProblemMastery,
  getShortStatusLabel,
  requiresRevision,
} from "@/lib/mastery";
import { ALL_PROBLEMS } from "@/lib/roadmap";
import type { AssistanceLevel, AttemptResult, Difficulty, LeetCodeStatus } from "@/types";

function LeetCodeContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";

  const {
    state,
    analytics,
    logProblemAttempt,
    toggleProblemStar,
    toggleLeetCodeCompletion,
  } = useStudyHub();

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

  const donutSegments = [
    { label: "Mastered", value: analytics.leetcode.independentlyMastered, color: "#0f8b6d" },
    { label: "Accepted (1x)", value: analytics.leetcode.byStatus.accepted_independently, color: "#34c78d" },
    { label: "AI-assisted", value: analytics.leetcode.aiAssisted, color: "#d95b38" },
    { label: "Needs rev.", value: analytics.leetcode.byStatus.needs_revision, color: "#dc2626" },
    { label: "Remaining", value: analytics.leetcode.byStatus.not_started, color: "rgba(120,124,134,0.28)" },
  ];

  const solveTrendPoints = analytics.leetcode.dailySolveTrend.map((d) => ({
    label: d.date.slice(5),
    value: d.count,
  }));

  return (
    <AppShell
      title="LeetCode"
      subtitle={`${ALL_PROBLEMS.length} problems · Mastered requires 2 independent solves ≥ 3 days apart`}
    >
      <div className="space-y-6">
        {/* Summary Strip */}
        <section className="glass-card grid grid-cols-2 gap-4 p-5 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["Catalog", analytics.leetcode.totalCatalog, "text-desk-ink"],
            ["AI-assisted", analytics.leetcode.aiAssisted, "text-desk-amber"],
            ["Accepted", analytics.leetcode.byStatus.accepted_independently, "text-desk-ink"],
            ["Mastered", analytics.leetcode.independentlyMastered, "text-desk-emerald"],
            ["Revision", analytics.leetcode.byStatus.needs_revision, "text-desk-danger"],
            ["Pending", analytics.leetcode.byStatus.not_started, "text-desk-secondary"],
          ].map(([label, val, color]) => (
            <div key={String(label)}>
              <div className="text-xs text-desk-mute">{label}</div>
              <div className={`mt-1 font-mono-num text-2xl font-semibold ${color}`}>
                {val}
              </div>
            </div>
          ))}
        </section>

        {/* Responsive 2-Column Split: Tracker (left) + Graphs (right desktop / below mobile) */}
        <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
          {/* Left: Search, Filters & Problem List */}
          <div className="min-w-0 space-y-4">
            <section className="glass-card grid gap-2.5 p-4 sm:grid-cols-2 lg:grid-cols-[1.8fr_1.15fr_0.95fr_0.95fr_0.95fr_auto]">
              <div className="relative sm:col-span-2 lg:col-span-1">
                <Search
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-desk-mute"
                  strokeWidth={1.5}
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search # or title"
                  aria-label="Search problems by number, title, or topic"
                  className="h-9 w-full min-w-0 rounded-[8px] border border-desk-border bg-desk-elevated pl-9 pr-3 text-xs text-desk-ink"
                />
              </div>

              <select
                aria-label="Filter by topic"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                className="h-9 w-full min-w-0 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-xs text-desk-ink"
              >
                <option value="all">Topic</option>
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
                className="h-9 w-full min-w-0 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-xs text-desk-ink"
              >
                <option value="all">Difficulty</option>
                <option value="E">Easy</option>
                <option value="M">Medium</option>
                <option value="H">Hard</option>
              </select>

              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-9 w-full min-w-0 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-xs text-desk-ink"
              >
                <option value="all">Status</option>
                <option value="ai_assisted">AI-Assisted</option>
                <option value="needs_revision">Revision</option>
                <option value="accepted_independently">Accepted</option>
                <option value="independently_mastered">Mastered</option>
                <option value="attempted">Attempted</option>
                <option value="not_started">Pending</option>
              </select>

              <select
                aria-label="Filter by phase"
                value={phaseFilter}
                onChange={(e) => setPhaseFilter(e.target.value)}
                className="h-9 w-full min-w-0 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-xs text-desk-ink"
              >
                <option value="all">Phase</option>
                {[1, 2, 3, 4, 5, 6].map((ph) => (
                  <option key={ph} value={ph}>
                    P{ph}
                  </option>
                ))}
              </select>

              <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-xs text-desk-secondary">
                <input
                  type="checkbox"
                  checked={revisionOnly}
                  onChange={(e) => setRevisionOnly(e.target.checked)}
                  className="h-4 w-4 accent-[var(--amber)]"
                />
                <span>Rev</span>
              </label>
            </section>

            {/* Mobile Cards (< md) */}
            <section className="space-y-3 md:hidden">
              {filteredProblems.map((prob) => {
                const pState = state.problemStates[prob.leetcodeNumber];
                const status = pState?.status ?? "not_started";
                const isSolved =
                  status === "accepted_independently" || status === "independently_mastered";

                return (
                  <article key={prob.leetcodeNumber} className="glass-card p-4 space-y-2.5">
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        aria-label={`Complete LC #${prob.leetcodeNumber}`}
                        checked={isSolved}
                        onChange={(e) =>
                          toggleLeetCodeCompletion(prob.leetcodeNumber, e.target.checked)
                        }
                        className="mt-1 h-4 w-4 shrink-0 accent-[var(--amber)]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-num text-xs text-desk-secondary">
                            #{prob.leetcodeNumber} · {prob.difficulty} · P{prob.phase}
                          </span>
                          <button
                            type="button"
                            aria-label={`Star LC #${prob.leetcodeNumber}`}
                            onClick={() => toggleProblemStar(prob.leetcodeNumber)}
                            className={`flex h-7 w-7 items-center justify-center rounded-[8px] border border-desk-border ${
                              pState?.starred ? "text-desk-amber" : "text-desk-mute"
                            }`}
                          >
                            <Star
                              className="h-3.5 w-3.5"
                              strokeWidth={1.5}
                              fill={pState?.starred ? "currentColor" : "none"}
                            />
                          </button>
                        </div>
                        <a
                          href={prob.url}
                          target="_blank"
                          rel="noreferrer"
                          className={`mt-0.5 inline-flex items-center gap-1.5 text-sm font-medium ${
                            isSolved ? "text-desk-mute line-through" : "text-desk-ink"
                          }`}
                        >
                          <span>{prob.title}</span>
                          <ExternalLink className="h-3 w-3 shrink-0 text-desk-mute" strokeWidth={1.5} />
                        </a>
                        <div className="mt-1 flex items-center justify-between gap-2">
                          <span className={`inline-block rounded-[6px] border px-2 py-0.5 text-[11px] ${statusPillClass(status)}`}>
                            {getShortStatusLabel(status)}
                          </span>
                          <button
                            type="button"
                            onClick={() => openAttemptModal(prob.leetcodeNumber)}
                            className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-xs text-desk-ink"
                          >
                            <PlusCircle className="h-3.5 w-3.5 text-desk-amber" strokeWidth={1.5} />
                            <span>Log</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>

            {/* Desktop Table (>= md) */}
            <section className="glass-panel hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-desk-border text-desk-mute">
                  <tr>
                    <th className="w-10 px-4 py-3 font-medium">Done</th>
                    <th className="px-3 py-3 font-medium">#</th>
                    <th className="px-3 py-3 font-medium">Problem</th>
                    <th className="px-3 py-3 font-medium">Diff</th>
                    <th className="px-3 py-3 font-medium">Status</th>
                    <th className="px-3 py-3 font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-desk-border">
                  {filteredProblems.map((prob) => {
                    const pState = state.problemStates[prob.leetcodeNumber];
                    const status = pState?.status ?? "not_started";
                    const isSolved =
                      status === "accepted_independently" || status === "independently_mastered";

                    return (
                      <tr key={prob.leetcodeNumber} className="hover:bg-desk-elevated/40">
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            aria-label={`Complete LC #${prob.leetcodeNumber}`}
                            checked={isSolved}
                            onChange={(e) =>
                              toggleLeetCodeCompletion(prob.leetcodeNumber, e.target.checked)
                            }
                            className="h-4 w-4 accent-[var(--amber)]"
                          />
                        </td>
                        <td className="px-3 py-3 font-mono-num text-desk-secondary">
                          {prob.leetcodeNumber}
                        </td>
                        <td className="px-3 py-3">
                          <a
                            href={prob.url}
                            target="_blank"
                            rel="noreferrer"
                            className={`inline-flex items-center gap-1.5 font-medium hover:text-desk-amber ${
                              isSolved ? "text-desk-mute line-through" : "text-desk-ink"
                            }`}
                          >
                            <span>{prob.title}</span>
                            <ExternalLink className="h-3 w-3 text-desk-mute" strokeWidth={1.5} />
                          </a>
                          <div className="mt-0.5 text-[11px] text-desk-mute">
                            {prob.topic} · Day {prob.firstSeenDay}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono-num text-desk-secondary">
                          {prob.difficulty}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-block rounded-[6px] border px-2 py-0.5 text-[11px] ${statusPillClass(status)}`}
                          >
                            {getShortStatusLabel(status)}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openAttemptModal(prob.leetcodeNumber)}
                              className="btn-press inline-flex h-7 items-center gap-1 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-desk-ink hover:border-desk-amber"
                            >
                              <PlusCircle className="h-3.5 w-3.5 text-desk-amber" strokeWidth={1.5} />
                              <span>Log</span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Star LC #${prob.leetcodeNumber}`}
                              onClick={() => toggleProblemStar(prob.leetcodeNumber)}
                              className={`flex h-7 w-7 items-center justify-center rounded-[8px] border border-desk-border ${
                                pState?.starred ? "text-desk-amber" : "text-desk-mute"
                              }`}
                            >
                              <Star
                                className="h-3.5 w-3.5"
                                strokeWidth={1.5}
                                fill={pState?.starred ? "currentColor" : "none"}
                              />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </div>

          {/* Right Column (Desktop) / Below Tracker (Mobile): LeetCode Graphs */}
          <div className="min-w-0 space-y-5">
            <section className="glass-panel p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-desk-border pb-3">
                <h2 className="text-sm font-semibold text-desk-ink">Progress</h2>
                <span className="font-mono-num text-xs text-desk-emerald font-semibold">
                  {analytics.leetcode.completionPct}%
                </span>
              </div>

              <DonutChart
                segments={donutSegments}
                centerValue={`${analytics.leetcode.independentSolved}/${analytics.leetcode.totalCatalog}`}
                centerLabel="Solved"
              />

              <div className="space-y-2 border-t border-desk-border pt-3 text-xs">
                {(["E", "M", "H"] as const).map((diff) => {
                  const row = analytics.leetcode.byDifficulty[diff];
                  const pct = row.total ? Math.round((100 * row.solved) / row.total) : 0;
                  const label = diff === "E" ? "Easy" : diff === "M" ? "Medium" : "Hard";
                  return (
                    <div key={diff} className="space-y-1">
                      <div className="flex justify-between font-mono-num">
                        <span className="text-desk-secondary">{label}</span>
                        <span className="text-desk-ink">
                          {row.solved}/{row.total} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-desk-border">
                        <div
                          className="h-full bg-desk-emerald transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="glass-panel p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-desk-border pb-3">
                <h2 className="text-sm font-semibold text-desk-ink">Activity</h2>
                <span className="font-mono-num text-xs text-desk-mute">Solved / day</span>
              </div>
              <TrendLineChart
                points={solveTrendPoints}
                primaryLabel="Solved"
                emptyLabel="Log an accepted solve to plot daily solving trend"
                showPointValues
                height={168}
              />
            </section>
          </div>
        </div>
      </div>

      {/* Attempt Logger & Mastery History Modal */}
      {activeLc !== null && activeProblem && activeEval && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Log attempt for ${activeProblem.title}`}
        >
          <div className="glass-panel max-h-[90vh] w-full max-w-lg overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between gap-2 border-b border-desk-border pb-3">
              <div>
                <div className="font-mono-num text-xs text-desk-amber">
                  LC #{activeProblem.leetcodeNumber} · {activeProblem.difficulty}
                </div>
                <h3 className="text-base font-semibold text-desk-ink">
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
                  <label htmlFor="att-date" className="mb-1 block text-desk-secondary">
                    Date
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
                  <label htmlFor="att-time" className="mb-1 block text-desk-secondary">
                    Minutes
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
                  <label htmlFor="att-result" className="mb-1 block text-desk-secondary">
                    Result
                  </label>
                  <select
                    id="att-result"
                    value={result}
                    onChange={(e) => setResult(e.target.value as AttemptResult)}
                    className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-desk-ink"
                  >
                    <option value="accepted">Accepted</option>
                    <option value="partial">Partial</option>
                    <option value="failed">Failed</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="att-assist" className="mb-1 block text-desk-secondary">
                    Assistance
                  </label>
                  <select
                    id="att-assist"
                    value={assistanceLevel}
                    onChange={(e) => setAssistanceLevel(e.target.value as AssistanceLevel)}
                    className="h-9 w-full rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-desk-ink"
                  >
                    <option value="none">Independent</option>
                    <option value="hint">Hint</option>
                    <option value="ai_assisted">AI-assisted</option>
                    <option value="solution_viewed">Solution</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="att-notes" className="mb-1 block text-desk-secondary">
                  Notes
                </label>
                <textarea
                  id="att-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Complexity or edge cases"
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
                  Save
                </button>
              </div>
            </form>

            <div className="space-y-2 border-t border-desk-border pt-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-desk-ink">
                <History className="h-4 w-4 text-desk-mute" strokeWidth={1.5} />
                <span>History ({activeProblemState?.attempts.length ?? 0})</span>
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
                        <span className="text-desk-mute">· {a.assistanceLevel}</span>
                        {a.notes && <div className="mt-0.5 text-desk-secondary">{a.notes}</div>}
                      </div>
                      <span className="font-mono-num text-desk-mute">{a.timeSpentMinutes}m</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-desk-mute">No attempts yet.</p>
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
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1320px] px-4 py-8 text-xs text-desk-mute sm:px-8">
          Loading…
        </div>
      }
    >
      <LeetCodeContent />
    </Suspense>
  );
}
