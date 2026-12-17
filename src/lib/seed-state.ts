import {
  buildPreseededRevisionEvents,
  DEFAULT_REVISION_SETTINGS,
} from "@/lib/revision";
import {
  ALL_PROBLEMS,
  ALL_TASKS,
  PRESEEDED_AI_PROBLEM_NUMBERS,
} from "@/lib/roadmap";
import { DEFAULT_SHARPENER_SCHEDULE } from "@/lib/schedule";
import type {
  LeetCodeProblemState,
  RevisionEventRecord,
  SharpenerModule,
  StudyHubState,
  TaskStateRecord,
} from "@/types";

const PRESEED_SET = new Set<number>(PRESEEDED_AI_PROBLEM_NUMBERS);

/**
 * Creates a clean, honest initial state for Subha's Study Hub:
 * - All 603 DSA roadmap tasks start as `pending` (no invented completions)
 * - The 11 existing LeetCode attempts (#7, #9, #1281, #2520, #412, #509, #326, #118, #119, #1572, #1295)
 *   are seeded as `ai_assisted` and starred for independent revision (never marked mastered)
 * - Sharpener Data Science starts with editable placeholder modules (no invented syllabus)
 * - Zero fabricated study sessions or hours
 */
export function createInitialStudyHubState(ownerId = "subha-owner"): StudyHubState {
  const now = new Date().toISOString();

  const taskStates: Record<string, TaskStateRecord> = {};
  for (const task of ALL_TASKS) {
    taskStates[task.id] = {
      taskId: task.id,
      status: "pending",
      assignedDayNumber: task.currentDayNumber,
      assignedDate: task.currentDate,
      originalDayNumber: task.originalDayNumber,
      originalDate: task.originalDate,
      rescheduleReason: task.rescheduleReason,
      actualMinutes: 0,
      updatedAt: now,
    };
  }

  const problemStates: Record<number, LeetCodeProblemState> = {};
  for (const problem of ALL_PROBLEMS) {
    const isPreseeded = PRESEED_SET.has(problem.leetcodeNumber);
    problemStates[problem.leetcodeNumber] = {
      leetcodeNumber: problem.leetcodeNumber,
      status: isPreseeded ? "ai_assisted" : "not_started",
      starred: isPreseeded,
      scheduledRevisionDate: isPreseeded ? "2026-12-10" : null,
      lastAttemptDate: null,
      attempts: [],
    };
  }

  const sharpenerModules: SharpenerModule[] = [
    {
      id: "sharpener-mod-1",
      title: "Module 1 — Editable Course Placeholder",
      description:
        "Add your actual Sharpener Data Science module title, video lessons, resource links, and project milestones here. No syllabus has been invented.",
      orderIndex: 0,
      createdAt: now,
      lessons: [],
      assignments: [],
    },
  ];

  return {
    version: 1,
    ownerId,
    updatedAt: now,
    settings: {
      ownerName: "Subha",
      targetExam: "TCS NQT Prime + Placement Prep",
      theme: "light",
      rolloverHour: 4,
      dailyDsaHoursTarget: 5,
      sharpenerWeeklyTargetHours: 7,
      pomodoroWorkMinutes: 50,
      pomodoroBreakMinutes: 10,
      backupReminderEnabled: true,
      lastBackupExportAt: null,
      sharpenerSchedule: DEFAULT_SHARPENER_SCHEDULE,
      revision: { ...DEFAULT_REVISION_SETTINGS },
    },
    taskStates,
    problemStates,
    revisionEvents: buildPreseededRevisionEvents(now),
    sharpenerModules,
    studySessions: [],
    dailyNotes: {},
    calendarOverrides: [],
    dayScheduleOverrides: {},
    missedDays: [],
    scheduleHistory: [],
  };
}

/**
 * Ensures any parsed snapshot (from legacy Supabase rows or older JSON backups)
 * carries normalized revision settings, dynamic schedule maps, and revisionEvents
 * without wiping explicit empty resets (`[]`).
 */
export function normalizeStudyHubState(
  raw: Omit<StudyHubState, "revisionEvents"> & { revisionEvents?: RevisionEventRecord[] }
): StudyHubState {
  const hasExplicitEvents = Array.isArray(raw.revisionEvents);
  return {
    ...raw,
    settings: {
      ...raw.settings,
      revision: raw.settings.revision ?? { ...DEFAULT_REVISION_SETTINGS },
    },
    revisionEvents: hasExplicitEvents
      ? (raw.revisionEvents as RevisionEventRecord[])
      : buildPreseededRevisionEvents(raw.updatedAt),
    dayScheduleOverrides: raw.dayScheduleOverrides ?? {},
    missedDays: Array.isArray(raw.missedDays) ? raw.missedDays : [],
    scheduleHistory: Array.isArray(raw.scheduleHistory) ? raw.scheduleHistory : [],
  };
}
