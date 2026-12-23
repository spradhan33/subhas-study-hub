"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { computeAnalytics, type AnalyticsSnapshot } from "@/lib/analytics";
import { migrateLegacyNqt26, type LegacyMigrationResult } from "@/lib/legacy-migration";
import { evaluateProblemMastery } from "@/lib/mastery";
import {
  applyRevisionOutcomeToEvents,
  buildFullResetState,
  buildResetRevisionOnlyState,
  cancelPendingEventsForUncompletedTask,
  classifyTaskRevisionEligibility,
  DEFAULT_REVISION_SETTINGS,
  normalizeRevisionIntervals,
  upsertRevisionCycleForSource,
} from "@/lib/revision";
import { ALL_DAYS, ALL_TASKS, PROBLEM_BY_NUMBER, TASK_BY_ID } from "@/lib/roadmap";
import {
  applyDec24Continuation,
  applyMarkDaysAsMissed,
  applyRestartSchedule,
  getEffectiveDayDatesMap,
  undoLatestScheduleAdjustment,
} from "@/lib/reschedule";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { addProductiveDays, getLogicalTodayIso, isExamBreakDate } from "@/lib/schedule";
import { createInitialStudyHubState, normalizeStudyHubState } from "@/lib/seed-state";
import { StudyHubStateSchema } from "@/lib/validation";
import type {
  AssistanceLevel,
  AttemptResult,
  CalendarOverride,
  LearningTrack,
  MissedDayCategory,
  ResetReport,
  RevisionResult,
  RevisionSettings,
  SharpenerAssignment,
  SharpenerLesson,
  StudyHubState,
  StudySessionRecord,
  TaskStatus,
  UserSettings,
} from "@/types";

const LOCAL_CACHE_KEY = "subha_study_hub_cache_v1";

export type SyncStatus = "loading" | "synced_local" | "synced_cloud" | "saving" | "offline_cached" | "error";

export interface TimerState {
  status: "idle" | "running" | "paused";
  track: LearningTrack;
  mode: "pomodoro" | "custom" | "stopwatch";
  targetMinutes: number;
  elapsedActiveSeconds: number;
  taskId: string | null;
  taskTitle: string | null;
  dayNumber: number | null;
  startedAt: string | null;
}

interface StudyHubContextValue {
  state: StudyHubState;
  analytics: AnalyticsSnapshot;
  syncStatus: SyncStatus;
  syncError: string | null;
  storageMode: "supabase" | "local_file";
  userEmail: string | null;
  isHydrated: boolean;
  timer: TimerState;
  retrySync: () => Promise<void>;
  // Task actions
  updateTaskStatus: (taskId: string, status: TaskStatus, completionDateOverride?: string) => void;
  rescheduleTask: (taskId: string, targetDayNumber: number, reason?: string) => void;
  // Rescheduling & Missed-Day cascade actions
  restartRoadmapSchedule: (params: {
    restartDate: string;
    reason: string;
    category: MissedDayCategory;
  }) => void;
  applyDec24ContinuationPlan: (params?: {
    reason?: string;
    category?: MissedDayCategory;
    includeWarmup?: boolean;
  }) => void;
  markDaysMissedAndShift: (params: {
    startDate: string;
    endDate?: string;
    category: MissedDayCategory;
    reason: string;
  }) => void;
  undoScheduleAdjustment: () => void;
  // LeetCode actions
  toggleLeetCodeCompletion: (leetcodeNumber: number, completed: boolean) => void;
  logProblemAttempt: (params: {
    leetcodeNumber: number;
    attemptDate: string;
    result: AttemptResult;
    assistanceLevel: AssistanceLevel;
    timeSpentMinutes: number;
    notes: string;
  }) => void;
  toggleProblemStar: (leetcodeNumber: number) => void;
  scheduleProblemRevision: (leetcodeNumber: number, date: string | null) => void;
  // Smart Revision Engine actions
  submitRevisionReview: (params: {
    eventId: string;
    outcome: RevisionResult;
    reviewDate: string;
    notes?: string;
  }) => void;
  rescheduleRevisionEvent: (eventId: string, newDueDate: string) => void;
  updateRevisionSettings: (patch: Partial<RevisionSettings>) => void;
  // Sharpener actions
  addSharpenerModule: (title: string, description: string) => void;
  updateSharpenerModule: (id: string, title: string, description: string) => void;
  deleteSharpenerModule: (id: string) => void;
  upsertSharpenerLesson: (
    moduleId: string,
    lesson: Omit<SharpenerLesson, "id" | "moduleId" | "updatedAt"> & { id?: string }
  ) => void;
  deleteSharpenerLesson: (moduleId: string, lessonId: string) => void;
  upsertSharpenerAssignment: (
    moduleId: string,
    assignment: Omit<SharpenerAssignment, "id" | "moduleId" | "updatedAt"> & { id?: string }
  ) => void;
  deleteSharpenerAssignment: (moduleId: string, assignmentId: string) => void;
  // Notes & calendar
  saveDailyNote: (dayNumber: number, content: string, errorLog?: string) => void;
  addCalendarOverride: (override: Omit<CalendarOverride, "id">) => void;
  deleteCalendarOverride: (id: string) => void;
  // Timer & study sessions
  startTimer: (opts: {
    track: LearningTrack;
    mode: "pomodoro" | "custom" | "stopwatch";
    targetMinutes: number;
    taskId?: string | null;
    taskTitle?: string | null;
    dayNumber?: number | null;
  }) => void;
  pauseTimer: () => void;
  resumeTimer: () => void;
  resetTimer: () => void;
  stopAndSaveTimer: (notes?: string) => StudySessionRecord | null;
  addManualStudySession: (session: Omit<StudySessionRecord, "id">) => void;
  // Settings & backup
  updateSettings: (patch: Partial<UserSettings>) => void;
  exportFullJson: () => string;
  importFullJson: (raw: unknown) => void;
  importLegacyNqt26Json: (raw: unknown) => LegacyMigrationResult;
  resetRevisionSystem: () => Promise<ResetReport>;
  resetAllProgress: (confirmPhrase: string) => Promise<ResetReport>;
}

const StudyHubContext = createContext<StudyHubContextValue | null>(null);

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function StudyHubProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<StudyHubState>(() => createInitialStudyHubState());
  const stateRef = useRef<StudyHubState>(state);
  stateRef.current = state;
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("loading");
  const [syncError, setSyncError] = useState<string | null>(null);
  const [storageMode, setStorageMode] = useState<"supabase" | "local_file">("local_file");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const isHydratedRef = useRef(false);

  const [timer, setTimer] = useState<TimerState>({
    status: "idle",
    track: "java_dsa",
    mode: "pomodoro",
    targetMinutes: 50,
    elapsedActiveSeconds: 0,
    taskId: null,
    taskTitle: null,
    dayNumber: null,
    startedAt: null,
  });

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingPayloadRef = useRef<StudyHubState | null>(null);
  const flushChainRef = useRef<Promise<void>>(Promise.resolve());
  const flushSeqRef = useRef(0);
  const dirtyBeforeHydrateRef = useRef(false);

  const flushToServer = useCallback((payload: StudyHubState) => {
    const mySeq = ++flushSeqRef.current;
    const run = flushChainRef.current.then(async () => {
      try {
        let res = await fetch("/api/state", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (res.status === 401) {
          const sb = createBrowserSupabaseClient();
          if (sb) {
            const { data } = await sb.auth.refreshSession();
            if (data.session) {
              res = await fetch("/api/state", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
              });
            }
          }
        }
        if (res.ok) {
          const json = await res.json();
          if (mySeq === flushSeqRef.current) {
            setStorageMode(json.mode ?? "local_file");
            setSyncError(null);
            setSyncStatus(json.mode === "supabase" ? "synced_cloud" : "synced_local");
            pendingPayloadRef.current = null;
          }
        } else if (res.status === 401 || res.status === 403) {
          if (mySeq === flushSeqRef.current) {
            setSyncStatus("error");
            setSyncError("Session expired. Sign in again.");
          }
        } else if (mySeq === flushSeqRef.current) {
          setSyncStatus("error");
        }
      } catch {
        if (mySeq === flushSeqRef.current) {
          setSyncStatus("offline_cached");
        }
      }
    });
    flushChainRef.current = run;
    return run;
  }, []);

  // Flush any pending save if the user refreshes or closes the tab immediately
  useEffect(() => {
    function handlePageHide() {
      if (pendingPayloadRef.current) {
        if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
        void flushToServer(pendingPayloadRef.current);
      }
    }
    window.addEventListener("pagehide", handlePageHide);
    return () => window.removeEventListener("pagehide", handlePageHide);
  }, [flushToServer]);

  const hydrateFromServer = useCallback(async (signal?: AbortSignal) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const onParentAbort = () => controller.abort();
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timeout);
        return;
      }
      signal.addEventListener("abort", onParentAbort, { once: true });
    }

    try {
      setSyncStatus("loading");
      let res = await fetch("/api/state", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (res.status === 401) {
        const sb = createBrowserSupabaseClient();
        if (sb && !signal?.aborted) {
          const { data } = await sb.auth.refreshSession();
          if (data.session && !signal?.aborted) {
            res = await fetch("/api/state", {
              cache: "no-store",
              signal: controller.signal,
            });
          }
        }
      }
      if (res.status === 401 || res.status === 403) {
        if (signal?.aborted) return;
        setStorageMode("supabase");
        setSyncStatus("error");
        setSyncError("Session expired. Sign in again.");
        isHydratedRef.current = true;
        setIsHydrated(true);
        return;
      }
      if (res.ok) {
        const data = await res.json();
        if (signal?.aborted) return;
        const parsed = StudyHubStateSchema.safeParse(data.state);
        if (parsed.success) {
          setStorageMode(data.mode);
          setUserEmail(data.userEmail ?? null);
          setSyncError(null);
          isHydratedRef.current = true;
          setIsHydrated(true);

          if (dirtyBeforeHydrateRef.current) {
            dirtyBeforeHydrateRef.current = false;
            void flushToServer(stateRef.current);
            return;
          }

          const normalized = normalizeStudyHubState(parsed.data);
          setState(normalized);
          stateRef.current = normalized;
          setSyncStatus(data.mode === "supabase" ? "synced_cloud" : "synced_local");
          try {
            localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(normalized));
          } catch {
            // ignore storage quota errors
          }
          return;
        }
      }
      if (!signal?.aborted) {
        setSyncError(`Cloud sync returned HTTP ${res.status}. Using saved cache.`);
      }
    } catch (err) {
      if (!signal?.aborted) {
        const isTimeout = err instanceof Error && err.name === "AbortError";
        setSyncError(
          isTimeout
            ? "Connection timed out while loading cloud progress. Using cached state."
            : "Network unavailable. Using cached state."
        );
      }
    } finally {
      clearTimeout(timeout);
      if (signal) signal.removeEventListener("abort", onParentAbort);
    }

    try {
      const cached = localStorage.getItem(LOCAL_CACHE_KEY);
      if (cached && !signal?.aborted) {
        const parsed = StudyHubStateSchema.safeParse(JSON.parse(cached));
        if (parsed.success) {
          const normalized = normalizeStudyHubState(parsed.data);
          setState(normalized);
          stateRef.current = normalized;
          setSyncStatus("offline_cached");
          isHydratedRef.current = true;
          setIsHydrated(true);
          return;
        }
      }
    } catch {
      // ignore
    }

    if (!signal?.aborted) {
      setSyncStatus("offline_cached");
      isHydratedRef.current = true;
      setIsHydrated(true);
    }
  }, [flushToServer]);

  // Hydrate from server API, falling back to cached browser state if offline or timed out
  useEffect(() => {
    const mountController = new AbortController();
    void hydrateFromServer(mountController.signal);
    return () => {
      mountController.abort();
    };
  }, [hydrateFromServer]);

  // Listen to Supabase session lifecycle changes cleanly across tabs & silent token refreshes
  useEffect(() => {
    const sb = createBrowserSupabaseClient();
    if (!sb) return;
    const {
      data: { subscription },
    } = sb.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        try {
          localStorage.removeItem(LOCAL_CACHE_KEY);
        } catch {
          // ignore
        }
        setUserEmail(null);
      } else if (event === "TOKEN_REFRESHED" || event === "SIGNED_IN") {
        setSyncError((prev) =>
          prev && prev.toLowerCase().includes("session") ? null : prev
        );
      }
    });
    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const retrySync = useCallback(async () => {
    await hydrateFromServer();
  }, [hydrateFromServer]);

  // Sync theme attribute on <html>
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-theme", state.settings.theme);
    }
  }, [state.settings.theme]);

  // Active timer interval — strictly NEVER increments when status !== "running"
  useEffect(() => {
    if (timer.status !== "running") return;
    const interval = setInterval(() => {
      setTimer((prev) => {
        if (prev.status !== "running") return prev;
        return { ...prev, elapsedActiveSeconds: prev.elapsedActiveSeconds + 1 };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [timer.status]);

  const persistState = useCallback(
    (updater: (prev: StudyHubState) => StudyHubState) => {
      const next = updater(stateRef.current);
      const stamped: StudyHubState = {
        ...next,
        updatedAt: new Date().toISOString(),
      };
      stateRef.current = stamped;
      setState(stamped);

      try {
        localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(stamped));
      } catch {
        // ignore
      }

      if (!isHydratedRef.current) {
        dirtyBeforeHydrateRef.current = true;
        pendingPayloadRef.current = stamped;
        return;
      }

      pendingPayloadRef.current = stamped;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      setSyncStatus("saving");
      saveTimerRef.current = setTimeout(() => {
        void flushToServer(stamped);
      }, 25);
    },
    [flushToServer]
  );

  const updateTaskStatus = useCallback(
    (taskId: string, status: TaskStatus, completionDateOverride?: string) => {
      const seed = TASK_BY_ID[taskId];
      if (!seed) return;
      const now = new Date().toISOString();
      persistState((prev) => {
        const dayDates = getEffectiveDayDatesMap(prev);
        const existing = prev.taskStates[taskId] ?? {
          taskId,
          status: "pending",
          assignedDayNumber: seed.currentDayNumber,
          assignedDate: dayDates[seed.currentDayNumber] ?? seed.currentDate,
          originalDayNumber: seed.originalDayNumber,
          originalDate: seed.originalDate,
          rescheduleReason: seed.rescheduleReason,
          actualMinutes: 0,
          updatedAt: now,
        };

        const revSettings = prev.settings.revision ?? DEFAULT_REVISION_SETTINGS;
        const eligibility = classifyTaskRevisionEligibility(
          seed,
          revSettings.includeConceptRecall
        );
        const completionDateIso =
          completionDateOverride ?? getLogicalTodayIso(prev.settings.rolloverHour);

        const nextTaskStates: typeof prev.taskStates = {
          ...prev.taskStates,
          [taskId]: {
            ...existing,
            status,
            updatedAt: now,
          },
        };

        let nextRevisionEvents = prev.revisionEvents;
        const nextProblemStates = { ...prev.problemStates };

        // Two-way sync with LeetCode problemStates
        if (seed.leetcodeNumbers.length > 0) {
          for (const lcNum of seed.leetcodeNumbers) {
            const prob = PROBLEM_BY_NUMBER[lcNum];
            if (!prob) continue;
            const curProb = nextProblemStates[lcNum] ?? {
              leetcodeNumber: lcNum,
              status: prob.isPreseededAiAssisted ? "ai_assisted" : "not_started",
              starred: prob.isPreseededAiAssisted,
              scheduledRevisionDate: null,
              lastAttemptDate: null,
              attempts: [],
            };

            if (status === "completed") {
              const hasSameDaySolved = curProb.attempts.some(
                (a) =>
                  a.attemptDate === completionDateIso &&
                  a.result === "accepted" &&
                  a.assistanceLevel === "none"
              );
              const nextAttempts = hasSameDaySolved
                ? curProb.attempts
                : [
                    ...curProb.attempts,
                    {
                      id: makeId("tsync"),
                      leetcodeNumber: lcNum,
                      attemptDate: completionDateIso,
                      createdAt: now,
                      result: "accepted" as const,
                      assistanceLevel: "none" as const,
                      timeSpentMinutes: Math.max(
                        15,
                        Math.round(seed.estimatedMinutes / seed.leetcodeNumbers.length)
                      ),
                      notes: "Synced from roadmap task",
                      taskSyncOrigin: true,
                    },
                  ];
              const evalRes = evaluateProblemMastery(nextAttempts, prob.isPreseededAiAssisted);
              nextProblemStates[lcNum] = {
                ...curProb,
                status: evalRes.status,
                lastAttemptDate: completionDateIso,
                attempts: nextAttempts,
              };

              if (seed.leetcodeNumbers.length > 1) {
                nextRevisionEvents = upsertRevisionCycleForSource(nextRevisionEvents, {
                  sourceKey: `lc:${lcNum}`,
                  sourceKind: "leetcode_problem",
                  taskId: seed.id,
                  leetcodeNumber: lcNum,
                  title: prob.title,
                  topic: prob.topic,
                  difficulty: prob.difficulty,
                  learningTrack: "java_dsa",
                  completionDateIso,
                  assistanceLevel: curProb.status === "ai_assisted" ? "ai_assisted" : "none",
                  settings: revSettings,
                  nowIso: now,
                });
              }
            } else if (existing.status === "completed") {
              // Check if another task referencing the same LC problem is still completed
              const anotherTaskDone = ALL_TASKS.some(
                (other) =>
                  other.id !== taskId &&
                  other.leetcodeNumbers.includes(lcNum) &&
                  nextTaskStates[other.id]?.status === "completed"
              );
              if (!anotherTaskDone) {
                const filteredAttempts = curProb.attempts.filter((a) => !a.taskSyncOrigin);
                const evalRes = evaluateProblemMastery(
                  filteredAttempts,
                  prob.isPreseededAiAssisted
                );
                const latestDt =
                  filteredAttempts.length > 0
                    ? filteredAttempts[filteredAttempts.length - 1].attemptDate
                    : null;
                nextProblemStates[lcNum] = {
                  ...curProb,
                  status: evalRes.status,
                  lastAttemptDate: latestDt,
                  attempts: filteredAttempts,
                };
                nextRevisionEvents = cancelPendingEventsForUncompletedTask(
                  nextRevisionEvents,
                  seed.id,
                  `lc:${lcNum}`,
                  now
                );
              }
            }
          }
        }

        if (status === "completed" && eligibility.eligible) {
          const singleLc = eligibility.leetcodeNumber;
          const linkedProb = singleLc ? nextProblemStates[singleLc] : undefined;
          const assistanceLevel: AssistanceLevel =
            linkedProb?.status === "ai_assisted" ? "ai_assisted" : "none";

          nextRevisionEvents = upsertRevisionCycleForSource(nextRevisionEvents, {
            sourceKey: eligibility.sourceKey,
            sourceKind: eligibility.sourceKind,
            taskId: seed.id,
            leetcodeNumber: singleLc,
            title: seed.title,
            topic: seed.topic,
            difficulty: seed.difficulty,
            learningTrack: eligibility.learningTrack,
            completionDateIso,
            assistanceLevel,
            settings: revSettings,
            nowIso: now,
          });
        } else if (existing.status === "completed" && status !== "completed") {
          nextRevisionEvents = cancelPendingEventsForUncompletedTask(
            nextRevisionEvents,
            seed.id,
            eligibility.sourceKey,
            now
          );
        }

        for (const lcNum of seed.leetcodeNumbers) {
          if (nextProblemStates[lcNum]) {
            const nextPending = nextRevisionEvents
              .filter((e) => e.leetcodeNumber === lcNum && e.status === "pending")
              .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
            nextProblemStates[lcNum] = {
              ...nextProblemStates[lcNum],
              scheduledRevisionDate: nextPending[0]?.dueDate ?? null,
            };
          }
        }

        return {
          ...prev,
          taskStates: nextTaskStates,
          problemStates: nextProblemStates,
          revisionEvents: nextRevisionEvents,
        };
      });
    },
    [persistState]
  );

  const rescheduleTask = useCallback(
    (taskId: string, targetDayNumber: number, reason?: string) => {
      const seed = TASK_BY_ID[taskId];
      const targetDay = ALL_DAYS.find((d) => d.dayNumber === targetDayNumber);
      if (!seed || !targetDay) return;

      const now = new Date().toISOString();
      persistState((prev) => {
        const dayDates = getEffectiveDayDatesMap(prev);
        const effectiveTargetDate = dayDates[targetDay.dayNumber] ?? targetDay.date;
        if (isExamBreakDate(effectiveTargetDate)) return prev;
        const existing = prev.taskStates[taskId];
        return {
          ...prev,
          taskStates: {
            ...prev.taskStates,
            [taskId]: {
              taskId,
              status: "pending",
              assignedDayNumber: targetDay.dayNumber,
              assignedDate: effectiveTargetDate,
              originalDayNumber: existing?.originalDayNumber ?? seed.originalDayNumber,
              originalDate: existing?.originalDate ?? seed.originalDate,
              rescheduleReason:
                reason?.trim() ||
                `Recovered from Day ${existing?.assignedDayNumber ?? seed.currentDayNumber} to Day ${targetDay.dayNumber}`,
              actualMinutes: existing?.actualMinutes ?? 0,
              updatedAt: now,
            },
          },
        };
      });
    },
    [persistState]
  );

  const restartRoadmapSchedule = useCallback(
    (params: { restartDate: string; reason: string; category: MissedDayCategory }) => {
      persistState((prev) => applyRestartSchedule(prev, params));
    },
    [persistState]
  );

  const applyDec24ContinuationPlan = useCallback(
    (params?: { reason?: string; category?: MissedDayCategory; includeWarmup?: boolean }) => {
      persistState((prev) => applyDec24Continuation(prev, params));
    },
    [persistState]
  );

  const markDaysMissedAndShift = useCallback(
    (params: {
      startDate: string;
      endDate?: string;
      category: MissedDayCategory;
      reason: string;
    }) => {
      persistState((prev) => applyMarkDaysAsMissed(prev, params));
    },
    [persistState]
  );

  const undoScheduleAdjustment = useCallback(() => {
    persistState((prev) => undoLatestScheduleAdjustment(prev));
  }, [persistState]);

  const toggleLeetCodeCompletion = useCallback(
    (leetcodeNumber: number, completed: boolean) => {
      const prob = PROBLEM_BY_NUMBER[leetcodeNumber];
      if (!prob) return;
      const now = new Date().toISOString();
      persistState((prev) => {
        const todayIso = getLogicalTodayIso(prev.settings.rolloverHour);
        const revSettings = prev.settings.revision ?? DEFAULT_REVISION_SETTINGS;
        const dayDates = getEffectiveDayDatesMap(prev);
        const current = prev.problemStates[leetcodeNumber] ?? {
          leetcodeNumber,
          status: prob.isPreseededAiAssisted ? "ai_assisted" : "not_started",
          starred: prob.isPreseededAiAssisted,
          scheduledRevisionDate: null,
          lastAttemptDate: null,
          attempts: [],
        };

        const nextTaskStates = { ...prev.taskStates };
        let nextRevisionEvents = prev.revisionEvents;
        const sourceKey = `lc:${leetcodeNumber}`;
        let nextProblemState: typeof current;

        if (completed) {
          const alreadyToday = current.attempts.some(
            (a) =>
              a.attemptDate === todayIso &&
              a.result === "accepted" &&
              a.assistanceLevel === "none"
          );
          const nextAttempts = alreadyToday
            ? current.attempts
            : [
                ...current.attempts,
                {
                  id: makeId("tsync"),
                  leetcodeNumber,
                  attemptDate: todayIso,
                  createdAt: now,
                  result: "accepted" as const,
                  assistanceLevel: "none" as const,
                  timeSpentMinutes: 25,
                  notes: "Completed via synchronized checkbox",
                  taskSyncOrigin: true,
                },
              ];
          const evaluation = evaluateProblemMastery(nextAttempts, prob.isPreseededAiAssisted);
          nextRevisionEvents = upsertRevisionCycleForSource(nextRevisionEvents, {
            sourceKey,
            sourceKind: "leetcode_problem",
            taskId: null,
            leetcodeNumber,
            title: prob.title,
            topic: prob.topic,
            difficulty: prob.difficulty,
            learningTrack: "java_dsa",
            completionDateIso: todayIso,
            assistanceLevel: current.status === "ai_assisted" ? "ai_assisted" : "none",
            settings: revSettings,
            nowIso: now,
          });
          const pending = nextRevisionEvents
            .filter((e) => e.sourceKey === sourceKey && e.status === "pending")
            .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
          nextProblemState = {
            ...current,
            status: evaluation.status,
            lastAttemptDate: todayIso,
            scheduledRevisionDate: pending[0]?.dueDate ?? null,
            attempts: nextAttempts,
          };

          // Complete matching single-problem roadmap tasks (or multi-problem tasks if all siblings are solved)
          for (const seed of ALL_TASKS) {
            if (!seed.leetcodeNumbers.includes(leetcodeNumber)) continue;
            const rec = nextTaskStates[seed.id] ?? {
              taskId: seed.id,
              status: "pending" as const,
              assignedDayNumber: seed.currentDayNumber,
              assignedDate: dayDates[seed.currentDayNumber] ?? seed.currentDate,
              originalDayNumber: seed.originalDayNumber,
              originalDate: seed.originalDate,
              rescheduleReason: seed.rescheduleReason,
              actualMinutes: 0,
              updatedAt: now,
            };
            const allSolved = seed.leetcodeNumbers.every((num) => {
              if (num === leetcodeNumber) return true;
              const st = prev.problemStates[num]?.status;
              return st === "accepted_independently" || st === "independently_mastered";
            });
            if (allSolved && rec.status !== "completed") {
              nextTaskStates[seed.id] = { ...rec, status: "completed", updatedAt: now };
            }
          }
        } else {
          // Uncheck: remove checkbox-synced attempts (preserve genuine logged revision/manual attempts),
          // unmark linked roadmap task(s), and cancel pending future revision events cleanly.
          const remainingAttempts = current.attempts.filter((a) => !a.taskSyncOrigin);
          const evaluation = evaluateProblemMastery(remainingAttempts, prob.isPreseededAiAssisted);
          const latestDt =
            remainingAttempts.length > 0
              ? remainingAttempts[remainingAttempts.length - 1].attemptDate
              : null;

          for (const seed of ALL_TASKS) {
            if (!seed.leetcodeNumbers.includes(leetcodeNumber)) continue;
            const rec = nextTaskStates[seed.id];
            if (rec && rec.status === "completed") {
              nextTaskStates[seed.id] = { ...rec, status: "pending", updatedAt: now };
            }
            nextRevisionEvents = cancelPendingEventsForUncompletedTask(
              nextRevisionEvents,
              seed.id,
              sourceKey,
              now
            );
          }

          nextRevisionEvents = cancelPendingEventsForUncompletedTask(
            nextRevisionEvents,
            `lc-${leetcodeNumber}`,
            sourceKey,
            now
          );

          const pending = nextRevisionEvents
            .filter((e) => e.sourceKey === sourceKey && e.status === "pending")
            .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

          nextProblemState = {
            ...current,
            status: evaluation.status,
            lastAttemptDate: latestDt,
            scheduledRevisionDate: pending[0]?.dueDate ?? null,
            attempts: remainingAttempts,
          };
        }

        return {
          ...prev,
          taskStates: nextTaskStates,
          problemStates: {
            ...prev.problemStates,
            [leetcodeNumber]: nextProblemState,
          },
          revisionEvents: nextRevisionEvents,
        };
      });
    },
    [persistState]
  );

  const logProblemAttempt = useCallback(
    (params: {
      leetcodeNumber: number;
      attemptDate: string;
      result: AttemptResult;
      assistanceLevel: AssistanceLevel;
      timeSpentMinutes: number;
      notes: string;
    }) => {
      const prob = PROBLEM_BY_NUMBER[params.leetcodeNumber];
      if (!prob) return;
      const now = new Date().toISOString();
      persistState((prev) => {
        const dayDates = getEffectiveDayDatesMap(prev);
        const current = prev.problemStates[params.leetcodeNumber] ?? {
          leetcodeNumber: params.leetcodeNumber,
          status: prob.isPreseededAiAssisted ? "ai_assisted" : "not_started",
          starred: prob.isPreseededAiAssisted,
          scheduledRevisionDate: null,
          lastAttemptDate: null,
          attempts: [],
        };

        const nextAttempts = [
          ...current.attempts,
          {
            id: makeId("att"),
            leetcodeNumber: params.leetcodeNumber,
            attemptDate: params.attemptDate,
            createdAt: now,
            result: params.result,
            assistanceLevel: params.assistanceLevel,
            timeSpentMinutes: params.timeSpentMinutes,
            notes: params.notes,
          },
        ];

        const evaluation = evaluateProblemMastery(
          nextAttempts,
          prob.isPreseededAiAssisted,
          params.result === "failed"
        );

        const shouldStar =
          evaluation.isMastered
            ? current.starred
            : current.starred ||
              params.assistanceLevel !== "none" ||
              params.result !== "accepted";

        const revSettings = prev.settings.revision ?? DEFAULT_REVISION_SETTINGS;
        const sourceKey = `lc:${params.leetcodeNumber}`;
        let nextRevisionEvents = prev.revisionEvents;
        let nextScheduledDate = current.scheduledRevisionDate;
        const nextTaskStates = { ...prev.taskStates };

        if (evaluation.isMastered) {
          nextRevisionEvents = prev.revisionEvents.map((ev) =>
            ev.sourceKey === sourceKey && ev.status === "pending"
              ? { ...ev, status: "cancelled" as const, updatedAt: now }
              : ev
          );
          nextScheduledDate = null;
        } else if (params.result === "accepted" && params.assistanceLevel === "none") {
          nextRevisionEvents = upsertRevisionCycleForSource(prev.revisionEvents, {
            sourceKey,
            sourceKind: "leetcode_problem",
            taskId: null,
            leetcodeNumber: params.leetcodeNumber,
            title: prob.title,
            topic: prob.topic,
            difficulty: prob.difficulty,
            learningTrack: "java_dsa",
            completionDateIso: params.attemptDate,
            assistanceLevel: params.assistanceLevel,
            settings: revSettings,
            nowIso: now,
          });
          const pending = nextRevisionEvents
            .filter((e) => e.sourceKey === sourceKey && e.status === "pending")
            .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
          nextScheduledDate = pending[0]?.dueDate ?? current.scheduledRevisionDate;
        } else {
          // Assisted or failed attempt: ensure immediate next-productive-day revision if enabled
          if (revSettings.autoRevisionEnabled && !revSettings.pauseGeneration) {
            const hasPending = prev.revisionEvents.some(
              (e) => e.sourceKey === sourceKey && e.status === "pending"
            );
            const nextDue = addProductiveDays(params.attemptDate, 1);
            if (!hasPending) {
              const id = `rev:${sourceKey}:recover:${params.attemptDate}:${nextAttempts.length}`;
              nextRevisionEvents = [
                ...prev.revisionEvents,
                {
                  id,
                  sourceKey,
                  sourceKind: "leetcode_problem",
                  taskId: null,
                  leetcodeNumber: params.leetcodeNumber,
                  title: prob.title,
                  topic: prob.topic,
                  difficulty: prob.difficulty,
                  learningTrack: "java_dsa",
                  originalCompletionDate: params.attemptDate,
                  originalAssistanceLevel: params.assistanceLevel,
                  revisionNumber: 1,
                  dueDate: nextDue,
                  status: "pending",
                  completedDate: null,
                  outcome: null,
                  notes: params.notes || "Scheduled from assisted/failed attempt",
                  createdAt: now,
                  updatedAt: now,
                },
              ];
            }
            nextScheduledDate = nextDue;
          }
        }

        // Sync accepted LeetCode attempts back into matching roadmap tasks
        if (params.result === "accepted") {
          for (const seed of ALL_TASKS) {
            if (!seed.leetcodeNumbers.includes(params.leetcodeNumber)) continue;
            const rec = nextTaskStates[seed.id] ?? {
              taskId: seed.id,
              status: "pending" as const,
              assignedDayNumber: seed.currentDayNumber,
              assignedDate: dayDates[seed.currentDayNumber] ?? seed.currentDate,
              originalDayNumber: seed.originalDayNumber,
              originalDate: seed.originalDate,
              rescheduleReason: seed.rescheduleReason,
              actualMinutes: 0,
              updatedAt: now,
            };
            const allSolved = seed.leetcodeNumbers.every((num) => {
              if (num === params.leetcodeNumber) return true;
              const st = prev.problemStates[num]?.status;
              return (
                st === "accepted_independently" ||
                st === "independently_mastered" ||
                st === "ai_assisted"
              );
            });
            if (allSolved && rec.status !== "completed") {
              nextTaskStates[seed.id] = { ...rec, status: "completed", updatedAt: now };
            }
          }
        }

        return {
          ...prev,
          taskStates: nextTaskStates,
          problemStates: {
            ...prev.problemStates,
            [params.leetcodeNumber]: {
              ...current,
              status: evaluation.status,
              starred: shouldStar,
              scheduledRevisionDate: nextScheduledDate,
              lastAttemptDate: params.attemptDate,
              attempts: nextAttempts,
            },
          },
          revisionEvents: nextRevisionEvents,
        };
      });
    },
    [persistState]
  );

  const toggleProblemStar = useCallback(
    (leetcodeNumber: number) => {
      const prob = PROBLEM_BY_NUMBER[leetcodeNumber];
      if (!prob) return;
      persistState((prev) => {
        const current = prev.problemStates[leetcodeNumber] ?? {
          leetcodeNumber,
          status: prob.isPreseededAiAssisted ? "ai_assisted" : "not_started",
          starred: false,
          scheduledRevisionDate: null,
          lastAttemptDate: null,
          attempts: [],
        };
        return {
          ...prev,
          problemStates: {
            ...prev.problemStates,
            [leetcodeNumber]: {
              ...current,
              starred: !current.starred,
            },
          },
        };
      });
    },
    [persistState]
  );

  const scheduleProblemRevision = useCallback(
    (leetcodeNumber: number, date: string | null) => {
      if (date && isExamBreakDate(date)) return;
      persistState((prev) => {
        const current = prev.problemStates[leetcodeNumber];
        if (!current) return prev;
        return {
          ...prev,
          problemStates: {
            ...prev.problemStates,
            [leetcodeNumber]: {
              ...current,
              scheduledRevisionDate: date,
            },
          },
        };
      });
    },
    [persistState]
  );

  const submitRevisionReview = useCallback(
    (params: {
      eventId: string;
      outcome: RevisionResult;
      reviewDate: string;
      notes?: string;
    }) => {
      const now = new Date().toISOString();
      persistState((prev) => {
        const target = prev.revisionEvents.find((e) => e.id === params.eventId);
        if (!target) return prev;

        let nextProblemStates = prev.problemStates;
        let isNowMastered = false;

        if (target.leetcodeNumber !== null) {
          const lcNum = target.leetcodeNumber;
          const prob = PROBLEM_BY_NUMBER[lcNum];
          const curProb = prev.problemStates[lcNum] ?? {
            leetcodeNumber: lcNum,
            status: prob?.isPreseededAiAssisted ? "ai_assisted" : "not_started",
            starred: Boolean(prob?.isPreseededAiAssisted),
            scheduledRevisionDate: null,
            lastAttemptDate: null,
            attempts: [],
          };

          const mappedResult: AttemptResult =
            params.outcome === "could_not_solve" ? "failed" : "accepted";
          const mappedAssistance: AssistanceLevel =
            params.outcome === "solved_independently"
              ? "none"
              : params.outcome === "needed_hint"
                ? "hint"
                : "ai_assisted";

          const nextAttempts = [
            ...curProb.attempts,
            {
              id: makeId("revatt"),
              leetcodeNumber: lcNum,
              attemptDate: params.reviewDate,
              createdAt: now,
              result: mappedResult,
              assistanceLevel: mappedAssistance,
              timeSpentMinutes: 25,
              notes: params.notes?.trim() || `Revision R${target.revisionNumber} (${params.outcome.replace(/_/g, " ")})`,
              isRevisionAttempt: true,
            },
          ];

          const evaluation = evaluateProblemMastery(
            nextAttempts,
            Boolean(prob?.isPreseededAiAssisted),
            params.outcome !== "solved_independently"
          );
          isNowMastered = evaluation.isMastered;

          nextProblemStates = {
            ...prev.problemStates,
            [lcNum]: {
              ...curProb,
              status: evaluation.status,
              starred: evaluation.isMastered
                ? false
                : curProb.starred || params.outcome !== "solved_independently",
              lastAttemptDate: params.reviewDate,
              attempts: nextAttempts,
            },
          };
        }

        const revSettings = prev.settings.revision ?? DEFAULT_REVISION_SETTINGS;
        const applied = applyRevisionOutcomeToEvents(prev.revisionEvents, {
          eventId: params.eventId,
          reviewDateIso: params.reviewDate,
          outcome: params.outcome,
          notes: params.notes ?? "",
          intervals: revSettings.intervals,
          nowIso: now,
          isNowMastered,
        });

        if (target.leetcodeNumber !== null && nextProblemStates[target.leetcodeNumber]) {
          nextProblemStates = {
            ...nextProblemStates,
            [target.leetcodeNumber]: {
              ...nextProblemStates[target.leetcodeNumber],
              scheduledRevisionDate: applied.nextScheduledDueDate,
            },
          };
        }

        return {
          ...prev,
          problemStates: nextProblemStates,
          revisionEvents: applied.events,
        };
      });
    },
    [persistState]
  );

  const rescheduleRevisionEvent = useCallback(
    (eventId: string, newDueDate: string) => {
      if (!newDueDate || isExamBreakDate(newDueDate)) return;
      const now = new Date().toISOString();
      persistState((prev) => {
        const target = prev.revisionEvents.find((e) => e.id === eventId);
        if (!target) return prev;
        const nextEvents = prev.revisionEvents.map((e) =>
          e.id === eventId ? { ...e, dueDate: newDueDate, updatedAt: now } : e
        );
        const nextProblemStates = { ...prev.problemStates };
        if (target.leetcodeNumber !== null && nextProblemStates[target.leetcodeNumber]) {
          const earliest = nextEvents
            .filter((e) => e.leetcodeNumber === target.leetcodeNumber && e.status === "pending")
            .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
          nextProblemStates[target.leetcodeNumber] = {
            ...nextProblemStates[target.leetcodeNumber],
            scheduledRevisionDate: earliest?.dueDate ?? newDueDate,
          };
        }
        return {
          ...prev,
          problemStates: nextProblemStates,
          revisionEvents: nextEvents,
        };
      });
    },
    [persistState]
  );

  const updateRevisionSettings = useCallback(
    (patch: Partial<RevisionSettings>) => {
      persistState((prev) => {
        const cur = prev.settings.revision ?? DEFAULT_REVISION_SETTINGS;
        const nextIntervals = patch.intervals
          ? normalizeRevisionIntervals(patch.intervals)
          : cur.intervals;
        return {
          ...prev,
          settings: {
            ...prev.settings,
            revision: {
              ...cur,
              ...patch,
              intervals: nextIntervals,
            },
          },
        };
      });
    },
    [persistState]
  );

  const addSharpenerModule = useCallback(
    (title: string, description: string) => {
      const now = new Date().toISOString();
      persistState((prev) => ({
        ...prev,
        sharpenerModules: [
          ...prev.sharpenerModules,
          {
            id: makeId("smod"),
            title: title.trim(),
            description: description.trim(),
            orderIndex: prev.sharpenerModules.length,
            createdAt: now,
            lessons: [],
            assignments: [],
          },
        ],
      }));
    },
    [persistState]
  );

  const updateSharpenerModule = useCallback(
    (id: string, title: string, description: string) => {
      persistState((prev) => ({
        ...prev,
        sharpenerModules: prev.sharpenerModules.map((m) =>
          m.id === id ? { ...m, title: title.trim(), description: description.trim() } : m
        ),
      }));
    },
    [persistState]
  );

  const deleteSharpenerModule = useCallback(
    (id: string) => {
      persistState((prev) => ({
        ...prev,
        sharpenerModules: prev.sharpenerModules.filter((m) => m.id !== id),
      }));
    },
    [persistState]
  );

  const upsertSharpenerLesson = useCallback(
    (
      moduleId: string,
      lesson: Omit<SharpenerLesson, "id" | "moduleId" | "updatedAt"> & { id?: string }
    ) => {
      if (lesson.scheduledDate && isExamBreakDate(lesson.scheduledDate)) return;
      const now = new Date().toISOString();
      persistState((prev) => ({
        ...prev,
        sharpenerModules: prev.sharpenerModules.map((mod) => {
          if (mod.id !== moduleId) return mod;
          const exists = lesson.id && mod.lessons.some((l) => l.id === lesson.id);
          const nextLessons = exists
            ? mod.lessons.map((l) =>
                l.id === lesson.id ? { ...l, ...lesson, id: l.id, moduleId, updatedAt: now } : l
              )
            : [
                ...mod.lessons,
                {
                  ...lesson,
                  id: lesson.id ?? makeId("sles"),
                  moduleId,
                  updatedAt: now,
                },
              ];
          return { ...mod, lessons: nextLessons };
        }),
      }));
    },
    [persistState]
  );

  const deleteSharpenerLesson = useCallback(
    (moduleId: string, lessonId: string) => {
      persistState((prev) => ({
        ...prev,
        sharpenerModules: prev.sharpenerModules.map((mod) =>
          mod.id === moduleId
            ? { ...mod, lessons: mod.lessons.filter((l) => l.id !== lessonId) }
            : mod
        ),
      }));
    },
    [persistState]
  );

  const upsertSharpenerAssignment = useCallback(
    (
      moduleId: string,
      assignment: Omit<SharpenerAssignment, "id" | "moduleId" | "updatedAt"> & { id?: string }
    ) => {
      if (assignment.dueDate && isExamBreakDate(assignment.dueDate)) return;
      const now = new Date().toISOString();
      persistState((prev) => ({
        ...prev,
        sharpenerModules: prev.sharpenerModules.map((mod) => {
          if (mod.id !== moduleId) return mod;
          const exists = assignment.id && mod.assignments.some((a) => a.id === assignment.id);
          const nextAssignments = exists
            ? mod.assignments.map((a) =>
                a.id === assignment.id
                  ? { ...a, ...assignment, id: a.id, moduleId, updatedAt: now }
                  : a
              )
            : [
                ...mod.assignments,
                {
                  ...assignment,
                  id: assignment.id ?? makeId("sasn"),
                  moduleId,
                  updatedAt: now,
                },
              ];
          return { ...mod, assignments: nextAssignments };
        }),
      }));
    },
    [persistState]
  );

  const deleteSharpenerAssignment = useCallback(
    (moduleId: string, assignmentId: string) => {
      persistState((prev) => ({
        ...prev,
        sharpenerModules: prev.sharpenerModules.map((mod) =>
          mod.id === moduleId
            ? { ...mod, assignments: mod.assignments.filter((a) => a.id !== assignmentId) }
            : mod
        ),
      }));
    },
    [persistState]
  );

  const saveDailyNote = useCallback(
    (dayNumber: number, content: string, errorLog?: string) => {
      const day = ALL_DAYS.find((d) => d.dayNumber === dayNumber);
      if (!day) return;
      const now = new Date().toISOString();
      persistState((prev) => {
        const dayDates = getEffectiveDayDatesMap(prev);
        return {
          ...prev,
          dailyNotes: {
            ...prev.dailyNotes,
            [dayNumber]: {
              dayNumber,
              date: dayDates[dayNumber] ?? day.date,
              content,
              errorLog:
                typeof errorLog === "string"
                  ? errorLog
                  : prev.dailyNotes[dayNumber]?.errorLog ?? "",
              updatedAt: now,
            },
          },
        };
      });
    },
    [persistState]
  );

  const addCalendarOverride = useCallback(
    (override: Omit<CalendarOverride, "id">) => {
      if (isExamBreakDate(override.date)) return;
      persistState((prev) => ({
        ...prev,
        calendarOverrides: [
          ...prev.calendarOverrides,
          { ...override, id: makeId("cal") },
        ],
      }));
    },
    [persistState]
  );

  const deleteCalendarOverride = useCallback(
    (id: string) => {
      persistState((prev) => ({
        ...prev,
        calendarOverrides: prev.calendarOverrides.filter((c) => c.id !== id),
      }));
    },
    [persistState]
  );

  const startTimer = useCallback(
    (opts: {
      track: LearningTrack;
      mode: "pomodoro" | "custom" | "stopwatch";
      targetMinutes: number;
      taskId?: string | null;
      taskTitle?: string | null;
      dayNumber?: number | null;
    }) => {
      setTimer({
        status: "running",
        track: opts.track,
        mode: opts.mode,
        targetMinutes: opts.targetMinutes,
        elapsedActiveSeconds: 0,
        taskId: opts.taskId ?? null,
        taskTitle: opts.taskTitle ?? null,
        dayNumber: opts.dayNumber ?? null,
        startedAt: new Date().toISOString(),
      });
    },
    []
  );

  const pauseTimer = useCallback(() => {
    setTimer((prev) => (prev.status === "running" ? { ...prev, status: "paused" } : prev));
  }, []);

  const resumeTimer = useCallback(() => {
    setTimer((prev) => (prev.status === "paused" ? { ...prev, status: "running" } : prev));
  }, []);

  const resetTimer = useCallback(() => {
    setTimer((prev) => ({
      ...prev,
      status: "idle",
      elapsedActiveSeconds: 0,
      startedAt: null,
    }));
  }, []);

  const addManualStudySession = useCallback(
    (session: Omit<StudySessionRecord, "id">) => {
      if (isExamBreakDate(session.date)) return;
      const newRec: StudySessionRecord = {
        ...session,
        id: makeId("sess"),
      };
      persistState((prev) => {
        const nextTaskStates = { ...prev.taskStates };
        if (session.taskId && nextTaskStates[session.taskId]) {
          nextTaskStates[session.taskId] = {
            ...nextTaskStates[session.taskId],
            actualMinutes:
              nextTaskStates[session.taskId].actualMinutes + session.durationMinutes,
            updatedAt: new Date().toISOString(),
          };
        }
        return {
          ...prev,
          taskStates: nextTaskStates,
          studySessions: [newRec, ...prev.studySessions],
        };
      });
    },
    [persistState]
  );

  const stopAndSaveTimer = useCallback(
    (notes = ""): StudySessionRecord | null => {
      const activeSeconds = timer.elapsedActiveSeconds;
      const minutes = Math.max(1, Math.round(activeSeconds / 60));
      if (activeSeconds < 5) {
        resetTimer();
        return null;
      }
      const nowIso = new Date().toISOString();
      const logicalDate = getLogicalTodayIso(state.settings.rolloverHour);
      const record: StudySessionRecord = {
        id: makeId("sess"),
        track: timer.track,
        taskId: timer.taskId,
        taskTitle: timer.taskTitle,
        dayNumber: timer.dayNumber,
        date: isExamBreakDate(logicalDate) ? "2026-12-10" : logicalDate,
        startedAt: timer.startedAt ?? nowIso,
        endedAt: nowIso,
        durationMinutes: minutes,
        mode: timer.mode,
        notes,
      };
      addManualStudySession({
        track: record.track,
        taskId: record.taskId,
        taskTitle: record.taskTitle,
        dayNumber: record.dayNumber,
        date: record.date,
        startedAt: record.startedAt,
        endedAt: record.endedAt,
        durationMinutes: record.durationMinutes,
        mode: record.mode,
        notes: record.notes,
      });
      resetTimer();
      return record;
    },
    [addManualStudySession, resetTimer, state.settings.rolloverHour, timer]
  );

  const updateSettings = useCallback(
    (patch: Partial<UserSettings>) => {
      persistState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...patch,
        },
      }));
    },
    [persistState]
  );

  const exportFullJson = useCallback(() => {
    const exportedAt = new Date().toISOString();
    const payload = {
      ...state,
      settings: {
        ...state.settings,
        lastBackupExportAt: exportedAt,
      },
    };
    updateSettings({ lastBackupExportAt: exportedAt });
    return JSON.stringify(payload, null, 2);
  }, [state, updateSettings]);

  const importFullJson = useCallback(
    (raw: unknown) => {
      const parsed = normalizeStudyHubState(StudyHubStateSchema.parse(raw));
      persistState(() => parsed);
    },
    [persistState]
  );

  const importLegacyNqt26Json = useCallback(
    (raw: unknown) => {
      const result = migrateLegacyNqt26(raw, state);
      persistState(() => result.nextState);
      return result;
    },
    [persistState, state]
  );

  const applyServerVerifiedReset = useCallback(
    async (mode: "revision_only" | "full_progress", confirmPhrase?: string): Promise<ResetReport> => {
      if (mode === "full_progress" && confirmPhrase?.trim() !== "RESET") {
        throw new Error('Type "RESET" exactly to confirm resetting all learning progress.');
      }
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      pendingPayloadRef.current = null;
      setSyncStatus("saving");

      try {
        await flushChainRef.current;
        const res = await fetch("/api/reset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode, confirmPhrase }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Reset failed on server");
        }
        const verified = normalizeStudyHubState(StudyHubStateSchema.parse(data.state));
        stateRef.current = verified;
        setState(verified);
        try {
          localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(verified));
        } catch {
          // ignore
        }
        const report = data.report as ResetReport;
        setStorageMode(report.backendMode);
        setSyncStatus(report.backendMode === "supabase" ? "synced_cloud" : "synced_local");
        return report;
      } catch (err) {
        // If offline in local mode, perform atomic client + cache reset safely,
        // otherwise rethrow so cloud users never falsely think Supabase reset succeeded!
        if (storageMode === "supabase") {
          setSyncStatus("error");
          throw err;
        }
        const fallback =
          mode === "revision_only"
            ? buildResetRevisionOnlyState(stateRef.current, "local_file")
            : buildFullResetState(stateRef.current, "local_file");
        stateRef.current = fallback.nextState;
        setState(fallback.nextState);
        try {
          localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(fallback.nextState));
        } catch {
          // ignore
        }
        setSyncStatus("offline_cached");
        return fallback.report;
      }
    },
    [storageMode]
  );

  const resetRevisionSystem = useCallback(
    () => applyServerVerifiedReset("revision_only"),
    [applyServerVerifiedReset]
  );

  const resetAllProgress = useCallback(
    (confirmPhrase: string) => applyServerVerifiedReset("full_progress", confirmPhrase),
    [applyServerVerifiedReset]
  );

  const analytics = useMemo(() => computeAnalytics(state), [state]);

  return (
    <StudyHubContext.Provider
      value={{
        state,
        analytics,
        syncStatus,
        syncError,
        storageMode,
        userEmail,
        isHydrated,
        timer,
        retrySync,
        updateTaskStatus,
        rescheduleTask,
        restartRoadmapSchedule,
        applyDec24ContinuationPlan,
        markDaysMissedAndShift,
        undoScheduleAdjustment,
        toggleLeetCodeCompletion,
        logProblemAttempt,
        toggleProblemStar,
        scheduleProblemRevision,
        submitRevisionReview,
        rescheduleRevisionEvent,
        updateRevisionSettings,
        addSharpenerModule,
        updateSharpenerModule,
        deleteSharpenerModule,
        upsertSharpenerLesson,
        deleteSharpenerLesson,
        upsertSharpenerAssignment,
        deleteSharpenerAssignment,
        saveDailyNote,
        addCalendarOverride,
        deleteCalendarOverride,
        startTimer,
        pauseTimer,
        resumeTimer,
        resetTimer,
        stopAndSaveTimer,
        addManualStudySession,
        updateSettings,
        exportFullJson,
        importFullJson,
        importLegacyNqt26Json,
        resetRevisionSystem,
        resetAllProgress,
      }}
    >
      {children}
    </StudyHubContext.Provider>
  );
}

export function useStudyHub(): StudyHubContextValue {
  const ctx = useContext(StudyHubContext);
  if (!ctx) throw new Error("useStudyHub must be used within StudyHubProvider");
  return ctx;
}
