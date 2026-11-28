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
import { ALL_DAYS, PROBLEM_BY_NUMBER, TASK_BY_ID } from "@/lib/roadmap";
import { getLogicalTodayIso, isExamBreakDate } from "@/lib/schedule";
import { createInitialStudyHubState } from "@/lib/seed-state";
import { StudyHubStateSchema } from "@/lib/validation";
import type {
  AssistanceLevel,
  AttemptResult,
  CalendarOverride,
  LearningTrack,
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
  storageMode: "supabase" | "local_file";
  userEmail: string | null;
  isHydrated: boolean;
  timer: TimerState;
  // Task actions
  updateTaskStatus: (taskId: string, status: TaskStatus) => void;
  rescheduleTask: (taskId: string, targetDayNumber: number, reason?: string) => void;
  // LeetCode actions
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
  resetAllProgress: () => void;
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

  const flushToServer = useCallback(async (payload: StudyHubState) => {
    try {
      const res = await fetch("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const json = await res.json();
        setStorageMode(json.mode ?? "local_file");
        setSyncStatus(json.mode === "supabase" ? "synced_cloud" : "synced_local");
        pendingPayloadRef.current = null;
      } else {
        setSyncStatus("error");
      }
    } catch {
      setSyncStatus("offline_cached");
    }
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

  // Hydrate from server API, falling back to cached browser state if offline
  useEffect(() => {
    let active = true;
    async function hydrate() {
      try {
        const res = await fetch("/api/state", { cache: "no-store" });
        if (res.status === 401 || res.status === 403) {
          if (!active) return;
          setStorageMode("supabase");
          setSyncStatus("error");
          isHydratedRef.current = true;
          setIsHydrated(true);
          return;
        }
        if (res.ok) {
          const data = await res.json();
          if (!active) return;
          const parsed = StudyHubStateSchema.safeParse(data.state);
          if (parsed.success) {
            setState(parsed.data);
            stateRef.current = parsed.data;
            setStorageMode(data.mode);
            setUserEmail(data.userEmail ?? null);
            setSyncStatus(data.mode === "supabase" ? "synced_cloud" : "synced_local");
            try {
              localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(parsed.data));
            } catch {
              // ignore storage quota errors
            }
            isHydratedRef.current = true;
            setIsHydrated(true);
            return;
          }
        }
      } catch {
        // Offline fallback
      }
      try {
        const cached = localStorage.getItem(LOCAL_CACHE_KEY);
        if (cached && active) {
          const parsed = StudyHubStateSchema.safeParse(JSON.parse(cached));
          if (parsed.success) {
            setState(parsed.data);
            stateRef.current = parsed.data;
            setSyncStatus("offline_cached");
            isHydratedRef.current = true;
            setIsHydrated(true);
            return;
          }
        }
      } catch {
        // ignore
      }
      if (active) {
        setSyncStatus("synced_local");
        isHydratedRef.current = true;
        setIsHydrated(true);
      }
    }
    hydrate();
    return () => {
      active = false;
    };
  }, []);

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

      if (!isHydratedRef.current) {
        return;
      }

      try {
        localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(stamped));
      } catch {
        // ignore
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
    (taskId: string, status: TaskStatus) => {
      const seed = TASK_BY_ID[taskId];
      if (!seed) return;
      const now = new Date().toISOString();
      persistState((prev) => {
        const existing = prev.taskStates[taskId] ?? {
          taskId,
          status: "pending",
          assignedDayNumber: seed.currentDayNumber,
          assignedDate: seed.currentDate,
          originalDayNumber: seed.originalDayNumber,
          originalDate: seed.originalDate,
          rescheduleReason: seed.rescheduleReason,
          actualMinutes: 0,
          updatedAt: now,
        };
        return {
          ...prev,
          taskStates: {
            ...prev.taskStates,
            [taskId]: {
              ...existing,
              status,
              updatedAt: now,
            },
          },
        };
      });
    },
    [persistState]
  );

  const rescheduleTask = useCallback(
    (taskId: string, targetDayNumber: number, reason?: string) => {
      const seed = TASK_BY_ID[taskId];
      const targetDay = ALL_DAYS.find((d) => d.dayNumber === targetDayNumber);
      if (!seed || !targetDay || isExamBreakDate(targetDay.date)) return;

      const now = new Date().toISOString();
      persistState((prev) => {
        const existing = prev.taskStates[taskId];
        return {
          ...prev,
          taskStates: {
            ...prev.taskStates,
            [taskId]: {
              taskId,
              status: "pending",
              assignedDayNumber: targetDay.dayNumber,
              assignedDate: targetDay.date,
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

        // Automatically queue for revision if AI-assisted, hint, solution viewed, or failed
        const shouldStar =
          evaluation.isMastered
            ? current.starred
            : current.starred ||
              params.assistanceLevel !== "none" ||
              params.result !== "accepted";

        return {
          ...prev,
          problemStates: {
            ...prev.problemStates,
            [params.leetcodeNumber]: {
              ...current,
              status: evaluation.status,
              starred: shouldStar,
              lastAttemptDate: params.attemptDate,
              attempts: nextAttempts,
            },
          },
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
    (dayNumber: number, content: string, errorLog = "") => {
      const day = ALL_DAYS.find((d) => d.dayNumber === dayNumber);
      if (!day) return;
      const now = new Date().toISOString();
      persistState((prev) => ({
        ...prev,
        dailyNotes: {
          ...prev.dailyNotes,
          [dayNumber]: {
            dayNumber,
            date: day.date,
            content,
            errorLog: errorLog || prev.dailyNotes[dayNumber]?.errorLog || "",
            updatedAt: now,
          },
        },
      }));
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
      const parsed = StudyHubStateSchema.parse(raw);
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

  const resetAllProgress = useCallback(() => {
    persistState((prev) => createInitialStudyHubState(prev.ownerId));
  }, [persistState]);

  const analytics = useMemo(() => computeAnalytics(state), [state]);

  return (
    <StudyHubContext.Provider
      value={{
        state,
        analytics,
        syncStatus,
        storageMode,
        userEmail,
        isHydrated,
        timer,
        updateTaskStatus,
        rescheduleTask,
        logProblemAttempt,
        toggleProblemStar,
        scheduleProblemRevision,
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
