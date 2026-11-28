"use client";

import React, { useState } from "react";
import { Plus, Trash2, ExternalLink } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StudyTimerWidget } from "@/components/StudyTimerWidget";
import { useStudyHub } from "@/context/StudyHubContext";
import { isExamBreakDate } from "@/lib/schedule";
import type { TaskStatus } from "@/types";

export default function SharpenerPage() {
  const {
    state,
    analytics,
    addSharpenerModule,
    deleteSharpenerModule,
    upsertSharpenerLesson,
    deleteSharpenerLesson,
    upsertSharpenerAssignment,
    deleteSharpenerAssignment,
  } = useStudyHub();

  const [newModTitle, setNewModTitle] = useState("");
  const [newModDesc, setNewModDesc] = useState("");

  const [lessonDrafts, setLessonDrafts] = useState<
    Record<string, { title: string; url: string; mins: number; date: string }>
  >({});
  const [assignDrafts, setAssignDrafts] = useState<
    Record<string, { title: string; kind: "assignment" | "project"; url: string; mins: number; due: string }>
  >({});
  const [breakError, setBreakError] = useState<string | null>(null);

  function handleAddModule(e: React.FormEvent) {
    e.preventDefault();
    if (!newModTitle.trim()) return;
    addSharpenerModule(newModTitle, newModDesc);
    setNewModTitle("");
    setNewModDesc("");
  }

  function handleAddLesson(moduleId: string, e: React.FormEvent) {
    e.preventDefault();
    const d = lessonDrafts[moduleId];
    if (!d?.title?.trim()) return;
    if (d.date && isExamBreakDate(d.date)) {
      setBreakError("Cannot schedule Sharpener lessons during 3–9 Dec 2026 examination break.");
      return;
    }
    setBreakError(null);
    upsertSharpenerLesson(moduleId, {
      title: d.title.trim(),
      resourceUrl: d.url?.trim() ?? "",
      estimatedMinutes: d.mins || 45,
      actualMinutes: 0,
      status: "pending",
      scheduledDate: d.date || null,
      notes: "",
    });
    setLessonDrafts((prev) => ({
      ...prev,
      [moduleId]: { title: "", url: "", mins: 45, date: "" },
    }));
  }

  function handleAddAssignment(moduleId: string, e: React.FormEvent) {
    e.preventDefault();
    const d = assignDrafts[moduleId];
    if (!d?.title?.trim()) return;
    if (d.due && isExamBreakDate(d.due)) {
      setBreakError("Cannot schedule Sharpener assignments during 3–9 Dec 2026 examination break.");
      return;
    }
    setBreakError(null);
    upsertSharpenerAssignment(moduleId, {
      title: d.title.trim(),
      kind: d.kind ?? "assignment",
      resourceUrl: d.url?.trim() ?? "",
      dueDate: d.due || null,
      estimatedMinutes: d.mins || 60,
      actualMinutes: 0,
      status: "pending",
      notes: "",
    });
    setAssignDrafts((prev) => ({
      ...prev,
      [moduleId]: { title: "", kind: "assignment", url: "", mins: 60, due: "" },
    }));
  }

  return (
    <AppShell
      title="Sharpener Data Science"
      subtitle="Independent editable track · Mon 1.5h, Tue 1h, Thu 1.5h, Fri 1h, Sat 2h · Zero sessions 3–9 Dec 2026"
    >
      <div className="space-y-6">
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="logbook-card p-5">
            <div className="text-xs text-desk-secondary">Modules</div>
            <div className="mt-2 font-mono-num text-[28px] font-medium leading-none text-desk-ink">
              {analytics.sharpener.totalModules}
            </div>
          </div>
          <div className="logbook-card p-5">
            <div className="text-xs text-desk-secondary">Lessons completed</div>
            <div className="mt-2 font-mono-num text-[28px] font-medium leading-none text-desk-ink">
              {analytics.sharpener.completedLessons}/{analytics.sharpener.totalLessons}
            </div>
          </div>
          <div className="logbook-card p-5">
            <div className="text-xs text-desk-secondary">Assignments and projects</div>
            <div className="mt-2 font-mono-num text-[28px] font-medium leading-none text-desk-ink">
              {analytics.sharpener.completedAssignments}/{analytics.sharpener.totalAssignments}
            </div>
          </div>
          <div className="logbook-card p-5">
            <div className="text-xs text-desk-secondary">Actual study hours</div>
            <div className="mt-2 font-mono-num text-[28px] font-medium leading-none text-desk-emerald">
              {(analytics.sharpener.actualMinutes / 60).toFixed(1)}h
            </div>
          </div>
        </section>

        {breakError && (
          <div className="logbook-card border-desk-danger/50 bg-desk-danger-soft px-4 py-3 text-xs text-desk-danger">
            {breakError}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <div className="min-w-0 space-y-5">
            {state.sharpenerModules.map((mod) => {
              const modSummary = analytics.sharpener.moduleBreakdown.find((m) => m.id === mod.id);
              const lDraft = lessonDrafts[mod.id] ?? { title: "", url: "", mins: 45, date: "" };
              const aDraft = assignDrafts[mod.id] ?? {
                title: "",
                kind: "assignment" as const,
                url: "",
                mins: 60,
                due: "",
              };

              return (
                <section key={mod.id} className="logbook-panel p-5 sm:p-6 space-y-5">
                  <div className="flex items-start justify-between gap-3 border-b border-desk-border pb-4">
                    <div className="min-w-0">
                      <h2 className="text-base font-medium text-desk-ink">{mod.title}</h2>
                      {mod.description && (
                        <p className="mt-1 text-xs leading-relaxed text-desk-secondary">
                          {mod.description}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2 font-mono-num text-xs">
                      <span className="text-desk-emerald">{modSummary?.pct ?? 0}%</span>
                      <button
                        type="button"
                        onClick={() => deleteSharpenerModule(mod.id)}
                        aria-label={`Delete module ${mod.title}`}
                        title="Delete module"
                        className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-desk-border text-desk-mute hover:text-desk-danger"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>

                  {/* Lessons */}
                  <div className="space-y-3">
                    <div className="text-xs font-medium text-desk-secondary">
                      Video lessons ({mod.lessons.length})
                    </div>
                    <div className="divide-y divide-desk-border">
                      {mod.lessons.map((les) => (
                        <div
                          key={les.id}
                          className="flex flex-col gap-2.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <input
                              type="checkbox"
                              aria-label={`Mark lesson ${les.title} complete`}
                              checked={les.status === "completed"}
                              onChange={(e) =>
                                upsertSharpenerLesson(mod.id, {
                                  ...les,
                                  status: e.target.checked ? "completed" : "pending",
                                })
                              }
                              className="h-4 w-4 shrink-0 accent-[#e5a038]"
                            />
                            <div className="min-w-0">
                              <span
                                className={
                                  les.status === "completed"
                                    ? "text-desk-mute line-through"
                                    : "font-medium text-desk-ink"
                                }
                              >
                                {les.title}
                              </span>
                              <div className="font-mono-num text-[11px] text-desk-mute">
                                ~{les.estimatedMinutes}m
                                {les.scheduledDate ? ` · ${les.scheduledDate}` : ""}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pl-7 sm:pl-0">
                            {les.resourceUrl && (
                              <a
                                href={les.resourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-desk-amber hover:underline"
                              >
                                <span>Link</span>
                                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                              </a>
                            )}
                            <select
                              aria-label={`Status for ${les.title}`}
                              value={les.status}
                              onChange={(e) =>
                                upsertSharpenerLesson(mod.id, {
                                  ...les,
                                  status: e.target.value as TaskStatus,
                                })
                              }
                              className="h-8 rounded-[8px] border border-desk-border bg-desk-elevated px-2 text-xs text-desk-ink"
                            >
                              <option value="pending">Pending</option>
                              <option value="in_progress">In progress</option>
                              <option value="completed">Completed</option>
                              <option value="skipped">Skipped</option>
                            </select>
                            <button
                              type="button"
                              aria-label={`Delete lesson ${les.title}`}
                              onClick={() => deleteSharpenerLesson(mod.id, les.id)}
                              className="flex h-8 w-8 items-center justify-center text-desk-mute hover:text-desk-danger"
                            >
                              <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <form
                      onSubmit={(e) => handleAddLesson(mod.id, e)}
                      className="grid gap-2 pt-1 text-xs sm:grid-cols-[1.4fr_1fr_72px_auto]"
                    >
                      <input
                        type="text"
                        placeholder="Add lesson title…"
                        value={lDraft.title}
                        onChange={(e) =>
                          setLessonDrafts((p) => ({
                            ...p,
                            [mod.id]: { ...lDraft, title: e.target.value },
                          }))
                        }
                        className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-desk-ink"
                      />
                      <input
                        type="url"
                        placeholder="Resource URL (optional)"
                        value={lDraft.url}
                        onChange={(e) =>
                          setLessonDrafts((p) => ({
                            ...p,
                            [mod.id]: { ...lDraft, url: e.target.value },
                          }))
                        }
                        className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-desk-ink"
                      />
                      <input
                        type="number"
                        min={5}
                        max={300}
                        aria-label="Lesson estimated minutes"
                        value={lDraft.mins}
                        onChange={(e) =>
                          setLessonDrafts((p) => ({
                            ...p,
                            [mod.id]: { ...lDraft, mins: Number(e.target.value) || 45 },
                          }))
                        }
                        className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-2 font-mono-num text-desk-ink"
                      />
                      <button
                        type="submit"
                        className="btn-press inline-flex h-9 items-center justify-center gap-1 rounded-[8px] border border-desk-border-strong bg-desk-elevated px-3 font-medium text-desk-ink hover:border-desk-amber"
                      >
                        <Plus className="h-4 w-4 text-desk-mute" strokeWidth={1.5} />
                        <span>Lesson</span>
                      </button>
                    </form>
                  </div>

                  {/* Assignments & Projects */}
                  <div className="space-y-3 border-t border-desk-border pt-4">
                    <div className="text-xs font-medium text-desk-secondary">
                      Assignments and project milestones ({mod.assignments.length})
                    </div>
                    <div className="divide-y divide-desk-border">
                      {mod.assignments.map((asg) => (
                        <div
                          key={asg.id}
                          className="flex flex-col gap-2.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <input
                              type="checkbox"
                              aria-label={`Mark ${asg.title} complete`}
                              checked={asg.status === "completed"}
                              onChange={(e) =>
                                upsertSharpenerAssignment(mod.id, {
                                  ...asg,
                                  status: e.target.checked ? "completed" : "pending",
                                })
                              }
                              className="h-4 w-4 shrink-0 accent-[#e5a038]"
                            />
                            <div className="min-w-0">
                              <span
                                className={
                                  asg.status === "completed"
                                    ? "text-desk-mute line-through"
                                    : "font-medium text-desk-ink"
                                }
                              >
                                {asg.title}
                              </span>
                              <div className="font-mono-num text-[11px] text-desk-mute">
                                {asg.kind} · ~{asg.estimatedMinutes}m
                                {asg.dueDate ? ` · due ${asg.dueDate}` : ""}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 pl-7 sm:pl-0">
                            <select
                              aria-label={`Status for ${asg.title}`}
                              value={asg.status}
                              onChange={(e) =>
                                upsertSharpenerAssignment(mod.id, {
                                  ...asg,
                                  status: e.target.value as TaskStatus,
                                })
                              }
                              className="h-8 rounded-[8px] border border-desk-border bg-desk-elevated px-2 text-xs text-desk-ink"
                            >
                              <option value="pending">Pending</option>
                              <option value="in_progress">In progress</option>
                              <option value="completed">Completed</option>
                              <option value="skipped">Skipped</option>
                            </select>
                            <button
                              type="button"
                              aria-label={`Delete ${asg.title}`}
                              onClick={() => deleteSharpenerAssignment(mod.id, asg.id)}
                              className="flex h-8 w-8 items-center justify-center text-desk-mute hover:text-desk-danger"
                            >
                              <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <form
                      onSubmit={(e) => handleAddAssignment(mod.id, e)}
                      className="grid gap-2 pt-1 text-xs sm:grid-cols-[1.4fr_120px_72px_auto]"
                    >
                      <input
                        type="text"
                        placeholder="Add assignment or project milestone…"
                        value={aDraft.title}
                        onChange={(e) =>
                          setAssignDrafts((p) => ({
                            ...p,
                            [mod.id]: { ...aDraft, title: e.target.value },
                          }))
                        }
                        className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-desk-ink"
                      />
                      <select
                        aria-label="Kind"
                        value={aDraft.kind}
                        onChange={(e) =>
                          setAssignDrafts((p) => ({
                            ...p,
                            [mod.id]: {
                              ...aDraft,
                              kind: e.target.value as "assignment" | "project",
                            },
                          }))
                        }
                        className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-2.5 text-desk-ink"
                      >
                        <option value="assignment">Assignment</option>
                        <option value="project">Project</option>
                      </select>
                      <input
                        type="number"
                        min={10}
                        max={600}
                        aria-label="Assignment estimated minutes"
                        value={aDraft.mins}
                        onChange={(e) =>
                          setAssignDrafts((p) => ({
                            ...p,
                            [mod.id]: { ...aDraft, mins: Number(e.target.value) || 60 },
                          }))
                        }
                        className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-2 font-mono-num text-desk-ink"
                      />
                      <button
                        type="submit"
                        className="btn-press inline-flex h-9 items-center justify-center gap-1 rounded-[8px] border border-desk-border-strong bg-desk-elevated px-3 font-medium text-desk-ink hover:border-desk-amber"
                      >
                        <Plus className="h-4 w-4 text-desk-mute" strokeWidth={1.5} />
                        <span>Add</span>
                      </button>
                    </form>
                  </div>
                </section>
              );
            })}

            <form onSubmit={handleAddModule} className="logbook-card p-5 space-y-3 text-xs">
              <h3 className="text-sm font-medium text-desk-ink">
                Add Sharpener course module
              </h3>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  placeholder="Module name"
                  value={newModTitle}
                  onChange={(e) => setNewModTitle(e.target.value)}
                  className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-desk-ink"
                />
                <input
                  type="text"
                  placeholder="Module scope or notes (optional)"
                  value={newModDesc}
                  onChange={(e) => setNewModDesc(e.target.value)}
                  className="h-9 rounded-[8px] border border-desk-border bg-desk-elevated px-3 text-desk-ink"
                />
              </div>
              <button
                type="submit"
                className="btn-press inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-desk-btn-primary px-4 font-medium text-desk-btn-primary-ink"
              >
                <Plus className="h-4 w-4" strokeWidth={1.5} />
                <span>Create module</span>
              </button>
            </form>
          </div>

          <div className="min-w-0 space-y-6">
            <StudyTimerWidget />

            <section className="logbook-card p-5 space-y-3 text-xs">
              <h3 className="border-b border-desk-border pb-3 text-sm font-medium text-desk-ink">
                Weekly Sharpener cadence
              </h3>
              <ul className="divide-y divide-desk-border">
                {Object.entries(state.settings.sharpenerSchedule).map(([k, v]) => (
                  <li key={k} className="flex items-center justify-between py-2">
                    <span className="text-desk-ink">{v.label}</span>
                    <span className="font-mono-num text-desk-mute">
                      {v.enabled && v.plannedMinutes > 0
                        ? `${(v.plannedMinutes / 60).toFixed(1)}h`
                        : "Flexible"}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
