import { evaluateProblemMastery } from "@/lib/mastery";
import {
  ALL_PROBLEMS,
  ALL_TASKS,
  PRESEEDED_AI_PROBLEM_NUMBERS,
  PROBLEM_BY_NUMBER,
} from "@/lib/roadmap";
import { addProductiveDays, DEFAULT_SHARPENER_SCHEDULE, nextValidProductiveDate } from "@/lib/schedule";
import type {
  AssistanceLevel,
  Difficulty,
  LearningTrack,
  LeetCodeProblemState,
  LeetCodeStatus,
  ResetReport,
  RevisionEventRecord,
  RevisionResult,
  RevisionSettings,
  RevisionSourceKind,
  RoadmapTaskSeed,
  StudyHubState,
  TaskStateRecord,
} from "@/types";

export const DEFAULT_REVISION_INTERVALS = [1, 3, 7, 14, 30];

export const DEFAULT_REVISION_SETTINGS: RevisionSettings = {
  autoRevisionEnabled: true,
  pauseGeneration: false,
  includeConceptRecall: true,
  intervals: [...DEFAULT_REVISION_INTERVALS],
};

const PRESEED_SET = new Set<number>(PRESEEDED_AI_PROBLEM_NUMBERS);

/**
 * Normalizes custom intervals into strictly ascending positive integer productive-day offsets.
 */
export function normalizeRevisionIntervals(intervals: number[] | undefined): number[] {
  const cleaned = Array.from(
    new Set(
      (intervals ?? DEFAULT_REVISION_INTERVALS)
        .map((n) => Math.round(Number(n)))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 365)
    )
  ).sort((a, b) => a - b);
  return cleaned.length > 0 ? cleaned : [...DEFAULT_REVISION_INTERVALS];
}

/**
 * Builds the 11 initial R1 revision events for Subha's pre-seeded AI-assisted LeetCode problems.
 * Due on 2026-12-10 (first productive day after the 3-9 Dec 2026 examination break).
 */
export function buildPreseededRevisionEvents(
  createdAt = new Date().toISOString()
): RevisionEventRecord[] {
  return PRESEEDED_AI_PROBLEM_NUMBERS.map((lcNum) => {
    const prob = PROBLEM_BY_NUMBER[lcNum];
    const sourceKey = `lc:${lcNum}`;
    return {
      id: `rev:${sourceKey}:r1`,
      sourceKey,
      sourceKind: "preseeded_ai",
      taskId: null,
      leetcodeNumber: lcNum,
      title: prob?.title ?? `LeetCode #${lcNum}`,
      topic: prob?.topic ?? "Core DSA",
      difficulty: prob?.difficulty ?? "E",
      learningTrack: "java_dsa",
      originalCompletionDate: "2026-11-28",
      originalAssistanceLevel: "ai_assisted",
      revisionNumber: 1,
      dueDate: "2026-12-10",
      status: "pending",
      completedDate: null,
      outcome: null,
      notes: "Pre-seeded AI-assisted problem — solve independently twice ≥ 3 days apart",
      createdAt,
      updatedAt: createdAt,
    };
  });
}

export interface TaskEligibility {
  eligible: boolean;
  sourceKind: RevisionSourceKind;
  sourceKey: string;
  leetcodeNumber: number | null;
  learningTrack: LearningTrack;
}

const NON_CONCEPT_VIDEO_PREFIXES = [
  "no new video",
  "skim at 1.5x",
  "patterns ii: watch only",
  "stretch day:",
  "tries are optional:",
];

/**
 * Classifies whether a roadmap task generates spaced-repetition events upon completion:
 * - Coding practice (LeetCode, Striver A2Z, Apna Sheet, GFG, mock coding): eligible
 * - NQT full-program exercises: eligible
 * - Concept video lessons (Sigma 9.0 / Striver A2Z lectures): eligible when includeConceptRecall is true
 * - Error-log maintenance, pacing hints, formula sheets, rest, administrative planning: excluded
 */
export function classifyTaskRevisionEligibility(
  seed: RoadmapTaskSeed,
  includeConceptRecall: boolean
): TaskEligibility {
  if (seed.taskType === "revision") {
    return {
      eligible: false,
      sourceKind: "roadmap_coding_task",
      sourceKey: `task:${seed.id}`,
      leetcodeNumber: null,
      learningTrack: "java_dsa",
    };
  }

  if (seed.taskType === "nqt_program") {
    return {
      eligible: true,
      sourceKind: "nqt_program",
      sourceKey: `task:${seed.id}`,
      leetcodeNumber: seed.leetcodeNumbers[0] ?? null,
      learningTrack: "java_dsa",
    };
  }

  if (seed.taskType === "coding_practice") {
    const singleLc = seed.leetcodeNumbers.length === 1 ? seed.leetcodeNumbers[0] : null;
    return {
      eligible: true,
      sourceKind: singleLc ? "leetcode_problem" : "roadmap_coding_task",
      sourceKey: singleLc ? `lc:${singleLc}` : `task:${seed.id}`,
      leetcodeNumber: singleLc,
      learningTrack: "java_dsa",
    };
  }

  if (seed.taskType === "video_lesson") {
    const lower = seed.title.trim().toLowerCase();
    const isMetaPacing = NON_CONCEPT_VIDEO_PREFIXES.some((p) => lower.startsWith(p));
    const isGenuineLecture =
      !isMetaPacing &&
      (lower.includes("sigma 9.0") ||
        lower.includes("striver a2z") ||
        lower.includes("complexity") ||
        lower.includes("concept"));
    return {
      eligible: includeConceptRecall && isGenuineLecture,
      sourceKind: "concept_lesson",
      sourceKey: `task:${seed.id}`,
      leetcodeNumber: null,
      learningTrack: "java_dsa",
    };
  }

  return {
    eligible: false,
    sourceKind: "roadmap_coding_task",
    sourceKey: `task:${seed.id}`,
    leetcodeNumber: null,
    learningTrack: "java_dsa",
  };
}

/**
 * Generates deterministic R1..Rk spaced revision events starting from `completionDateIso`
 * without creating duplicates when a task/problem is re-completed or toggled.
 */
export function upsertRevisionCycleForSource(
  existingEvents: RevisionEventRecord[],
  params: {
    sourceKey: string;
    sourceKind: RevisionSourceKind;
    taskId: string | null;
    leetcodeNumber: number | null;
    title: string;
    topic: string;
    difficulty: RoadmapTaskSeed["difficulty"];
    learningTrack: LearningTrack;
    completionDateIso: string;
    assistanceLevel: AssistanceLevel;
    settings: RevisionSettings;
    nowIso: string;
  }
): RevisionEventRecord[] {
  if (!params.settings.autoRevisionEnabled || params.settings.pauseGeneration) {
    return existingEvents;
  }

  const intervals = normalizeRevisionIntervals(params.settings.intervals);
  const byId = new Map<string, RevisionEventRecord>(existingEvents.map((e) => [e.id, e]));
  const hasAnyCompleted = existingEvents.some(
    (e) => e.sourceKey === params.sourceKey && e.status === "completed"
  );

  // If the user already has active (non-cancelled) pending events for this exact source,
  // avoid duplicating them on repeated clicks.
  const hasActivePending = existingEvents.some(
    (e) => e.sourceKey === params.sourceKey && e.status === "pending"
  );
  if (hasActivePending) {
    return existingEvents;
  }

  for (let i = 0; i < intervals.length; i++) {
    const revNum = i + 1;
    const id = `rev:${params.sourceKey}:r${revNum}`;
    const existing = byId.get(id);

    // Never overwrite or erase a completed revision record
    if (existing && existing.status === "completed") {
      continue;
    }

    // If prior R1..Rk were cancelled cleanly and at least one prior cycle was already completed,
    // keep completed history and schedule only remaining uncompleted steps cleanly.
    if (existing && existing.status === "cancelled") {
      const dueDate = addProductiveDays(params.completionDateIso, intervals[i]);
      byId.set(id, {
        ...existing,
        taskId: params.taskId ?? existing.taskId,
        originalCompletionDate: hasAnyCompleted
          ? existing.originalCompletionDate
          : params.completionDateIso,
        dueDate,
        status: "pending",
        completedDate: null,
        outcome: null,
        updatedAt: params.nowIso,
      });
      continue;
    }

    if (!existing) {
      const dueDate = addProductiveDays(params.completionDateIso, intervals[i]);
      byId.set(id, {
        id,
        sourceKey: params.sourceKey,
        sourceKind: params.sourceKind,
        taskId: params.taskId,
        leetcodeNumber: params.leetcodeNumber,
        title: params.title,
        topic: params.topic,
        difficulty: params.difficulty,
        learningTrack: params.learningTrack,
        originalCompletionDate: params.completionDateIso,
        originalAssistanceLevel: params.assistanceLevel,
        revisionNumber: revNum,
        dueDate,
        status: "pending",
        completedDate: null,
        outcome: null,
        notes: "",
        createdAt: params.nowIso,
        updatedAt: params.nowIso,
      });
    }
  }

  return Array.from(byId.values());
}

/**
 * Cancels only uncompleted pending revision events linked to an uncompleted task,
 * while preserving all completed revision history and genuine attempts.
 */
export function cancelPendingEventsForUncompletedTask(
  existingEvents: RevisionEventRecord[],
  taskId: string,
  sourceKey: string,
  nowIso: string
): RevisionEventRecord[] {
  return existingEvents.map((ev) => {
    const matchesTask = ev.taskId === taskId || ev.sourceKey === sourceKey;
    if (!matchesTask || ev.status !== "pending") return ev;
    return {
      ...ev,
      status: "cancelled",
      updatedAt: nowIso,
    };
  });
}

/**
 * Records the outcome of a revision event and intelligently adjusts follow-up spacing:
 * - solved_independently: marks complete; keeps higher pending spaced reviews, or schedules R2 (>=3d) for preseeded AI if not mastered yet
 * - needed_hint: marks complete; ensures next pending review is scheduled +2 productive days later (outside exam break)
 * - needed_ai / could_not_solve: marks complete; schedules recovery review +1 productive day later (outside exam break) and re-aligns future spacing
 */
export function applyRevisionOutcomeToEvents(
  existingEvents: RevisionEventRecord[],
  params: {
    eventId: string;
    reviewDateIso: string;
    outcome: RevisionResult;
    notes: string;
    intervals: number[];
    nowIso: string;
    isNowMastered: boolean;
  }
): { events: RevisionEventRecord[]; nextScheduledDueDate: string | null } {
  const safeReviewDate = nextValidProductiveDate(params.reviewDateIso);
  const target = existingEvents.find((e) => e.id === params.eventId);
  if (!target) {
    return { events: existingEvents, nextScheduledDueDate: null };
  }

  let updated = existingEvents.map((ev) =>
    ev.id === params.eventId
      ? {
          ...ev,
          status: "completed" as const,
          completedDate: safeReviewDate,
          outcome: params.outcome,
          notes: params.notes || ev.notes,
          updatedAt: params.nowIso,
        }
      : ev
  );

  // If independently mastered, cancel redundant remaining pending cycles for that source
  if (params.isNowMastered) {
    updated = updated.map((ev) =>
      ev.sourceKey === target.sourceKey && ev.status === "pending"
        ? { ...ev, status: "cancelled" as const, updatedAt: params.nowIso }
        : ev
    );
    return { events: updated, nextScheduledDueDate: null };
  }

  const pendingSiblings = updated
    .filter((ev) => ev.sourceKey === target.sourceKey && ev.status === "pending")
    .sort((a, b) => a.revisionNumber - b.revisionNumber);

  if (params.outcome === "solved_independently") {
    if (pendingSiblings.length > 0) {
      return { events: updated, nextScheduledDueDate: pendingSiblings[0].dueDate };
    }
    // Single preseeded AI event or end of R1..R5 that still needs a second independent solve (>=3d apart)
    const nextRevNum = target.revisionNumber + 1;
    const nextDue = addProductiveDays(safeReviewDate, 3);
    const nextId = `rev:${target.sourceKey}:r${nextRevNum}:${safeReviewDate}`;
    if (!updated.some((e) => e.id === nextId)) {
      updated.push({
        ...target,
        id: nextId,
        revisionNumber: nextRevNum,
        dueDate: nextDue,
        status: "pending",
        completedDate: null,
        outcome: null,
        notes: "Follow-up independent solve to confirm ≥ 3-day retention",
        createdAt: params.nowIso,
        updatedAt: params.nowIso,
      });
    }
    return { events: updated, nextScheduledDueDate: nextDue };
  }

  // Needed hint (+2 productive days) vs Needed AI / Could not solve (+1 productive day)
  const recoveryOffset = params.outcome === "needed_hint" ? 2 : 1;
  const recoveryDue = addProductiveDays(safeReviewDate, recoveryOffset);
  const intervals = normalizeRevisionIntervals(params.intervals);

  if (pendingSiblings.length > 0) {
    // Re-anchor remaining pending steps from recovery review date cleanly without creating duplicates
    const earliestPendingId = pendingSiblings[0].id;
    let prevAnchor = recoveryDue;
    updated = updated.map((ev) => {
      if (ev.sourceKey !== target.sourceKey || ev.status !== "pending") return ev;
      if (ev.id === earliestPendingId) {
        return {
          ...ev,
          dueDate: recoveryDue,
          notes:
            params.outcome === "needed_hint"
              ? "Hint needed — shortened +2d follow-up"
              : "AI/help or unsolved — immediate +1d recovery review",
          updatedAt: params.nowIso,
        };
      }
      const idx = Math.max(0, ev.revisionNumber - 1);
      const stepDelta = Math.max(2, (intervals[idx] ?? 7) - (intervals[Math.max(0, idx - 1)] ?? 1));
      prevAnchor = addProductiveDays(prevAnchor, stepDelta);
      return { ...ev, dueDate: prevAnchor, updatedAt: params.nowIso };
    });
    return { events: updated, nextScheduledDueDate: recoveryDue };
  }

  const nextRevNum = target.revisionNumber + 1;
  const recoveryId = `rev:${target.sourceKey}:r${nextRevNum}:${safeReviewDate}`;
  if (!updated.some((e) => e.id === recoveryId)) {
    updated.push({
      ...target,
      id: recoveryId,
      revisionNumber: nextRevNum,
      dueDate: recoveryDue,
      status: "pending",
      completedDate: null,
      outcome: null,
      notes:
        params.outcome === "needed_hint"
          ? "Hint needed — scheduled +2 productive days later"
          : "Could not solve / AI help — rescheduled +1 productive day later",
      createdAt: params.nowIso,
      updatedAt: params.nowIso,
    });
  }

  return { events: updated, nextScheduledDueDate: recoveryDue };
}

/**
 * Option A — Reset revision system only:
 * - Clears all revisionEvents (pending, completed, cancelled, orphaned)
 * - Clears revision-specific attempt history (`isRevisionAttempt === true`) and scheduling metadata (`scheduledRevisionDate`, `starred`)
 * - Preserves all original task completion states, genuine LeetCode mastery/non-revision attempts, notes, timer sessions, and Sharpener progress
 */
export function buildResetRevisionOnlyState(
  prev: StudyHubState,
  backendMode: "supabase" | "local_file" = "local_file"
): { nextState: StudyHubState; report: ResetReport } {
  const now = new Date().toISOString();
  const clearedRevisionEvents = prev.revisionEvents.length;
  let clearedRevisionAttempts = 0;

  const nextProblemStates: Record<number, LeetCodeProblemState> = {};
  for (const prob of ALL_PROBLEMS) {
    const cur = prev.problemStates[prob.leetcodeNumber];
    if (!cur) {
      nextProblemStates[prob.leetcodeNumber] = {
        leetcodeNumber: prob.leetcodeNumber,
        status: prob.isPreseededAiAssisted ? "ai_assisted" : "not_started",
        starred: false,
        scheduledRevisionDate: null,
        lastAttemptDate: null,
        attempts: [],
      };
      continue;
    }

    const nonRevisionAttempts = cur.attempts.filter((a) => {
      if (a.isRevisionAttempt) {
        clearedRevisionAttempts++;
        return false;
      }
      return true;
    });

    const evalRes = evaluateProblemMastery(nonRevisionAttempts, prob.isPreseededAiAssisted);
    // Preserve earned mastery if user achieved it previously on LeetCode
    const preservedStatus =
      cur.status === "independently_mastered" && nonRevisionAttempts.length === 0
        ? "independently_mastered"
        : evalRes.status;

    const latestAttempt =
      nonRevisionAttempts.length > 0
        ? nonRevisionAttempts[nonRevisionAttempts.length - 1].attemptDate
        : null;

    nextProblemStates[prob.leetcodeNumber] = {
      ...cur,
      status: preservedStatus,
      starred: false,
      scheduledRevisionDate: null,
      lastAttemptDate: latestAttempt,
      attempts: nonRevisionAttempts,
    };
  }

  const nextState: StudyHubState = {
    ...prev,
    updatedAt: now,
    problemStates: nextProblemStates,
    revisionEvents: [],
    calendarOverrides: prev.calendarOverrides.filter((o) => o.track !== "review"),
  };

  return {
    nextState,
    report: {
      mode: "revision_only",
      executedAt: now,
      backendMode,
      verifiedRemoteMatch: false,
      clearedRevisionEvents,
      clearedRevisionAttempts,
      clearedTaskCompletions: 0,
      clearedStudySessions: 0,
      clearedDailyNotes: 0,
      restoredPreseededProblems: 0,
      preservedSharpenerModules: prev.sharpenerModules.length,
      summary: `Cleared ${clearedRevisionEvents} revision events and ${clearedRevisionAttempts} revision attempts while preserving task progress, LeetCode mastery, and Sharpener modules.`,
    },
  };
}

/**
 * Option B — Reset all learning progress cleanly:
 * - Resets all 603 DSA roadmap task completions back to pending
 * - Clears all study sessions, daily notes, error logs, calendar overrides, and generated revision events
 * - Restores the baseline 11 AI-assisted LeetCode problems (#7, #9, #1281, #2520, #412, #509, #326, #118, #119, #1572, #1295)
 *   as "AI-Assisted — Requires Independent Revision" + their 11 initial R1 revision events
 * - Preserves curriculum definitions, user account, user preferences, and Sharpener module/lesson/assignment syllabus structure (resetting only Sharpener completion status & actualMinutes)
 */
export function buildFullResetState(
  prev: StudyHubState,
  backendMode: "supabase" | "local_file" = "local_file"
): { nextState: StudyHubState; report: ResetReport } {
  const now = new Date().toISOString();

  const clearedTaskCompletions = Object.values(prev.taskStates).filter(
    (t) => t.status !== "pending" || t.actualMinutes > 0
  ).length;
  const clearedRevisionEvents = prev.revisionEvents.length;
  const clearedStudySessions = prev.studySessions.length;
  const clearedDailyNotes = Object.keys(prev.dailyNotes).length;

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

  // Preserve Sharpener syllabus/module/lesson/assignment definitions; reset only progress flags & logged minutes
  const preservedSharpener = prev.sharpenerModules.map((mod) => ({
    ...mod,
    lessons: mod.lessons.map((l) => ({
      ...l,
      status: "pending" as const,
      actualMinutes: 0,
      updatedAt: now,
    })),
    assignments: mod.assignments.map((a) => ({
      ...a,
      status: "pending" as const,
      actualMinutes: 0,
      updatedAt: now,
    })),
  }));

  const restoredRevisionEvents = buildPreseededRevisionEvents(now);

  const nextState: StudyHubState = {
    version: prev.version || 1,
    ownerId: prev.ownerId,
    updatedAt: now,
    settings: {
      ...prev.settings,
      sharpenerSchedule: prev.settings.sharpenerSchedule ?? DEFAULT_SHARPENER_SCHEDULE,
      revision: prev.settings.revision ?? { ...DEFAULT_REVISION_SETTINGS },
    },
    taskStates,
    problemStates,
    revisionEvents: restoredRevisionEvents,
    sharpenerModules: preservedSharpener,
    studySessions: [],
    dailyNotes: {},
    calendarOverrides: [],
    dayScheduleOverrides: {},
    missedDays: [],
    scheduleHistory: [],
  };

  return {
    nextState,
    report: {
      mode: "full_progress",
      executedAt: now,
      backendMode,
      verifiedRemoteMatch: false,
      clearedRevisionEvents,
      clearedRevisionAttempts: Object.values(prev.problemStates).reduce(
        (s, p) => s + p.attempts.filter((a) => a.isRevisionAttempt).length,
        0
      ),
      clearedTaskCompletions,
      clearedStudySessions,
      clearedDailyNotes,
      restoredPreseededProblems: PRESEEDED_AI_PROBLEM_NUMBERS.length,
      preservedSharpenerModules: preservedSharpener.length,
      summary: `Reset ${clearedTaskCompletions} task states, ${clearedRevisionEvents} revision entries, ${clearedStudySessions} study sessions, and ${clearedDailyNotes} daily notes; restored 11 baseline AI-assisted LeetCode records while keeping curriculum and ${preservedSharpener.length} Sharpener modules intact.`,
    },
  };
}

export const DEC24_WARMUP_DATE = "2026-12-24";
export const DEC24_WARMUP_NOTE_TAG = "[24 Dec Days 1–5 Warmup]";

export interface Dec24WarmupItem {
  leetcodeNumber: number;
  title: string;
  topic: string;
  difficulty: Difficulty;
  firstSeenDay: number;
  sourceReason: "preseeded_ai" | "days_1_5_history";
  currentStatus: LeetCodeStatus;
  attemptsCount: number;
  existingPendingEventId: string | null;
}

/**
 * Builds the 24 December 2026 LeetCode Days 1–5 pre-study revision session
 * from actual persisted history without duplicating problem IDs or inventing attempts.
 * - Includes non-mastered early AI-assisted problems (#7, #9, #1281, #2520, #412, #509, #326, #118, #119, #1572, #1295)
 * - Cross-checks Days 1–5 tasks/problemStates and includes any genuinely attempted/completed
 *   non-mastered Days 1–5 problems (never dumping untouched Days 3–4 backlog problems).
 */
export function buildDec24WarmupPlan(state: StudyHubState): Dec24WarmupItem[] {
  const items: Dec24WarmupItem[] = [];
  const seen = new Set<number>();

  const findPendingEventId = (lcNum: number): string | null => {
    const pending = (state.revisionEvents ?? [])
      .filter((e) => e.status === "pending" && e.leetcodeNumber === lcNum)
      .sort((a, b) => a.revisionNumber - b.revisionNumber || a.dueDate.localeCompare(b.dueDate));
    return pending[0]?.id ?? null;
  };

  for (const lcNum of PRESEEDED_AI_PROBLEM_NUMBERS) {
    const prob = PROBLEM_BY_NUMBER[lcNum];
    if (!prob) continue;
    const pState = state.problemStates[lcNum];
    const status: LeetCodeStatus = pState?.status ?? "ai_assisted";
    if (status === "independently_mastered") continue;
    seen.add(lcNum);
    items.push({
      leetcodeNumber: lcNum,
      title: prob.title,
      topic: prob.topic,
      difficulty: prob.difficulty,
      firstSeenDay: prob.firstSeenDay,
      sourceReason: "preseeded_ai",
      currentStatus: status,
      attemptsCount: pState?.attempts.length ?? 0,
      existingPendingEventId: findPendingEventId(lcNum),
    });
  }

  // Cross-check Days 1–5 tasks and problemStates for additional genuinely studied early problems
  const extraEarlyNumbers = new Set<number>();
  for (const seed of ALL_TASKS) {
    if (seed.originalDayNumber > 5 || seed.leetcodeNumbers.length === 0) continue;
    const tState = state.taskStates[seed.id];
    const taskActive = tState?.status === "completed" || tState?.status === "in_progress";
    for (const lcNum of seed.leetcodeNumbers) {
      if (seen.has(lcNum)) continue;
      const pState = state.problemStates[lcNum];
      const status = pState?.status ?? "not_started";
      if (status === "independently_mastered") continue;
      const hasHistory =
        taskActive || (pState && (pState.attempts.length > 0 || status !== "not_started"));
      if (hasHistory) {
        extraEarlyNumbers.add(lcNum);
      }
    }
  }

  const MAX_EXTRA_EARLY = 6;
  const sortedExtras = Array.from(extraEarlyNumbers)
    .map((n) => PROBLEM_BY_NUMBER[n])
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .sort((a, b) => a.firstSeenDay - b.firstSeenDay || a.leetcodeNumber - b.leetcodeNumber)
    .slice(0, MAX_EXTRA_EARLY);

  for (const prob of sortedExtras) {
    const pState = state.problemStates[prob.leetcodeNumber];
    const status = pState?.status ?? "not_started";
    items.push({
      leetcodeNumber: prob.leetcodeNumber,
      title: prob.title,
      topic: prob.topic,
      difficulty: prob.difficulty,
      firstSeenDay: prob.firstSeenDay,
      sourceReason: "days_1_5_history",
      currentStatus: status,
      attemptsCount: pState?.attempts.length ?? 0,
      existingPendingEventId: findPendingEventId(prob.leetcodeNumber),
    });
  }

  return items;
}
