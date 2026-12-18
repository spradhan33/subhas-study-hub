import { ALL_DAYS, ALL_TASKS, TASK_BY_ID } from "@/lib/roadmap";
import {
  addCalendarDaysIso,
  isExamBreakDate,
  nextValidProductiveDate,
  ROADMAP_END_DATE,
  ROADMAP_START_DATE,
} from "@/lib/schedule";
import type {
  MissedDayCategory,
  MissedDayRecord,
  RevisionEventRecord,
  ScheduleAdjustmentSnapshot,
  StudyHubState,
  TaskStateRecord,
} from "@/types";

export interface EffectiveScheduleMeta {
  dayDates: Record<number, string>;
  startDate: string;
  endDate: string;
  missedDateSet: Set<string>;
}

export interface DayCompletionSummary {
  dayNumber: number;
  currentDate: string;
  totalTasks: number;
  completedTasks: number;
  unfinishedTasks: number;
  isFullyCompleted: boolean;
  hasAnyCompleted: boolean;
}

export interface RestartPreview {
  lastCompletedDayNumber: number;
  lastFullyCompletedDayNumber: number;
  restartDayNumber: number;
  restartDate: string;
  completedDaysCount: number;
  partialDaysCount: number;
  unfinishedDaysCount: number;
  completedTasksPreservedCount: number;
  shiftedTasksCount: number;
  missedDatesToRecord: string[];
  shiftedDaysCount: number;
  previousEndDate: string;
  newEndDate: string;
  dayMappings: {
    dayNumber: number;
    title: string;
    oldDate: string;
    newDate: string;
    unfinishedCount: number;
  }[];
  hasUnfinishedBehindSchedule: boolean;
}

export interface MissedDayShiftPreview {
  missedDates: string[];
  category: MissedDayCategory;
  reason: string;
  affectedTaskCount: number;
  affectedDayNumbers: number[];
  shiftedDaysCount: number;
  previousEndDate: string;
  newEndDate: string;
  nextDayScheduleOverrides: Record<number, string>;
  nextMissedDatesNewOnly: string[];
}

export function getEffectiveDayDatesMap(state: StudyHubState): Record<number, string> {
  const map: Record<number, string> = {};
  for (const d of ALL_DAYS) {
    map[d.dayNumber] = state.dayScheduleOverrides?.[d.dayNumber] ?? d.date;
  }
  return map;
}

export function getEffectiveScheduleMeta(state: StudyHubState): EffectiveScheduleMeta {
  const dayDates = getEffectiveDayDatesMap(state);
  const startDate = dayDates[1] ?? ROADMAP_START_DATE;
  const endDate = dayDates[ALL_DAYS.length] ?? ROADMAP_END_DATE;
  const missedDateSet = new Set((state.missedDays ?? []).map((m) => m.date));
  return { dayDates, startDate, endDate, missedDateSet };
}

export function getMissedCategoryLabel(category: MissedDayCategory): string {
  switch (category) {
    case "college_exam":
      return "College exams";
    case "health_personal":
      return "Health / personal";
    case "college_assignment":
      return "College assignments";
    case "unexpected_work":
      return "Unexpected work";
    case "other":
      return "Other";
  }
}

export function analyzeDayCompletions(state: StudyHubState): DayCompletionSummary[] {
  const dayDates = getEffectiveDayDatesMap(state);
  const byDay = new Map<number, TaskStateRecord[]>();
  for (const d of ALL_DAYS) byDay.set(d.dayNumber, []);

  for (const seed of ALL_TASKS) {
    const rec = state.taskStates[seed.id] ?? {
      taskId: seed.id,
      status: "pending" as const,
      assignedDayNumber: seed.currentDayNumber,
      assignedDate: dayDates[seed.currentDayNumber] ?? seed.currentDate,
      originalDayNumber: seed.originalDayNumber,
      originalDate: seed.originalDate,
      rescheduleReason: seed.rescheduleReason,
      actualMinutes: 0,
      updatedAt: state.updatedAt,
    };
    const arr = byDay.get(rec.assignedDayNumber);
    if (arr) arr.push(rec);
  }

  return ALL_DAYS.map((d) => {
    const items = byDay.get(d.dayNumber) ?? [];
    const comp = items.filter((t) => t.status === "completed").length;
    const total = items.length;
    return {
      dayNumber: d.dayNumber,
      currentDate: dayDates[d.dayNumber] ?? d.date,
      totalTasks: total,
      completedTasks: comp,
      unfinishedTasks: total - comp,
      isFullyCompleted: total > 0 && comp === total,
      hasAnyCompleted: comp > 0,
    };
  });
}

function captureScheduleSnapshot(
  state: StudyHubState,
  params: {
    id: string;
    label: string;
    reason: string;
    missedDates: string[];
    shiftedDaysCount: number;
    newEndDate: string;
    createdAt: string;
  }
): ScheduleAdjustmentSnapshot {
  const previousDayDates = getEffectiveDayDatesMap(state);
  const previousTaskAssignments: ScheduleAdjustmentSnapshot["previousTaskAssignments"] = {};
  for (const seed of ALL_TASKS) {
    const rec = state.taskStates[seed.id];
    if (rec) {
      previousTaskAssignments[seed.id] = {
        assignedDayNumber: rec.assignedDayNumber,
        assignedDate: rec.assignedDate,
        rescheduleReason: rec.rescheduleReason,
      };
    }
  }
  const previousRevisionDueDates: Record<string, string> = {};
  for (const ev of state.revisionEvents ?? []) {
    previousRevisionDueDates[ev.id] = ev.dueDate;
  }

  return {
    id: params.id,
    label: params.label,
    reason: params.reason,
    missedDates: params.missedDates,
    shiftedDaysCount: params.shiftedDaysCount,
    previousDayDates,
    previousTaskAssignments,
    previousRevisionDueDates,
    previousMissedDayIds: (state.missedDays ?? []).map((m) => m.id),
    previousEndDate: previousDayDates[ALL_DAYS.length] ?? ROADMAP_END_DATE,
    newEndDate: params.newEndDate,
    createdAt: params.createdAt,
  };
}

/**
 * Inspects actual saved task progress and computes an exact restart schedule from `restartDate`
 * (default 2026-12-19), preserving every genuinely completed task and shifting only unfinished days.
 */
export function previewRestartSchedule(
  state: StudyHubState,
  restartDate = "2026-12-19"
): RestartPreview {
  const daySummaries = analyzeDayCompletions(state);
  const dayDates = getEffectiveDayDatesMap(state);
  const previousEndDate = dayDates[ALL_DAYS.length] ?? ROADMAP_END_DATE;
  const existingMissedSet = new Set((state.missedDays ?? []).map((m) => m.date));

  let completedDaysCount = 0;
  let partialDaysCount = 0;
  let lastFullyCompletedDayNumber = 0;
  let lastCompletedDayNumber = 0;
  let completedTasksPreservedCount = 0;

  for (const d of daySummaries) {
    completedTasksPreservedCount += d.completedTasks;
    if (d.isFullyCompleted) {
      completedDaysCount++;
      lastFullyCompletedDayNumber = d.dayNumber;
      lastCompletedDayNumber = d.dayNumber;
    } else if (d.hasAnyCompleted) {
      partialDaysCount++;
      lastCompletedDayNumber = d.dayNumber;
    }
  }

  const firstUnfinished = daySummaries.find((d) => !d.isFullyCompleted);
  const restartDayNumber = firstUnfinished ? firstUnfinished.dayNumber : ALL_DAYS.length;

  // Productive scheduled dates strictly prior to restartDate belonging to unfinished days
  const missedDatesToRecordSet = new Set<string>();
  const completedDayOccupiedDates = new Set<string>();
  for (const d of daySummaries) {
    if (d.isFullyCompleted) {
      completedDayOccupiedDates.add(d.currentDate);
    } else {
      if (d.hasAnyCompleted) {
        // Keep partial study days marked as studied dates rather than recording them as missed
        completedDayOccupiedDates.add(d.currentDate);
      } else if (
        d.currentDate < restartDate &&
        !isExamBreakDate(d.currentDate) &&
        !existingMissedSet.has(d.currentDate)
      ) {
        missedDatesToRecordSet.add(d.currentDate);
      }
    }
  }

  const blockedDates = new Set<string>([
    ...existingMissedSet,
    ...missedDatesToRecordSet,
    ...completedDayOccupiedDates,
  ]);

  let cursor = nextValidProductiveDate(restartDate, blockedDates);
  const dayMappings: RestartPreview["dayMappings"] = [];
  let shiftedTasksCount = 0;

  for (const d of daySummaries) {
    if (d.dayNumber < restartDayNumber && d.isFullyCompleted) continue;
    if (d.isFullyCompleted) continue;

    while (isExamBreakDate(cursor) || blockedDates.has(cursor)) {
      cursor = addCalendarDaysIso(cursor, 1);
    }

    const seedDay = ALL_DAYS[d.dayNumber - 1];
    dayMappings.push({
      dayNumber: d.dayNumber,
      title: seedDay.title,
      oldDate: d.currentDate,
      newDate: cursor,
      unfinishedCount: d.unfinishedTasks,
    });
    shiftedTasksCount += d.unfinishedTasks;
    cursor = addCalendarDaysIso(cursor, 1);
  }

  const newEndDate =
    dayMappings.length > 0
      ? dayMappings[dayMappings.length - 1].newDate
      : previousEndDate;

  const missedDatesToRecord = Array.from(missedDatesToRecordSet).sort();
  const hasUnfinishedBehindSchedule =
    Boolean(firstUnfinished) &&
    (firstUnfinished!.currentDate < restartDate || missedDatesToRecord.length > 0);

  return {
    lastCompletedDayNumber,
    lastFullyCompletedDayNumber,
    restartDayNumber,
    restartDate,
    completedDaysCount,
    partialDaysCount,
    unfinishedDaysCount: dayMappings.length,
    completedTasksPreservedCount,
    shiftedTasksCount,
    missedDatesToRecord,
    shiftedDaysCount: dayMappings.length,
    previousEndDate,
    newEndDate,
    dayMappings,
    hasUnfinishedBehindSchedule,
  };
}

/**
 * Applies a calculated restart schedule atomically:
 * - Saves a reversible Undo snapshot in `scheduleHistory`
 * - Preserves all completed tasks untouched
 * - Moves unfinished days & uncompleted tasks cleanly to new productive dates
 * - Records missed productive dates cleanly without marking any task complete
 */
export function applyRestartSchedule(
  state: StudyHubState,
  params: {
    restartDate: string;
    reason: string;
    category: MissedDayCategory;
    nowIso?: string;
    idPrefix?: string;
  }
): StudyHubState {
  const now = params.nowIso ?? new Date().toISOString();
  const preview = previewRestartSchedule(state, params.restartDate);
  if (preview.dayMappings.length === 0) return state;

  const mappingByDay = new Map<number, string>();
  for (const m of preview.dayMappings) {
    mappingByDay.set(m.dayNumber, m.newDate);
  }

  const snapshot = captureScheduleSnapshot(state, {
    id: `${params.idPrefix ?? "adj"}-${Date.now()}`,
    label: `Restart from ${params.restartDate} (Day ${preview.restartDayNumber})`,
    reason: params.reason,
    missedDates: preview.missedDatesToRecord,
    shiftedDaysCount: preview.dayMappings.length,
    newEndDate: preview.newEndDate,
    createdAt: now,
  });

  const nextDayOverrides: Record<number, string> = {
    ...getEffectiveDayDatesMap(state),
  };
  for (const m of preview.dayMappings) {
    nextDayOverrides[m.dayNumber] = m.newDate;
  }

  const affectedTaskIds: string[] = [];
  const nextTaskStates: Record<string, TaskStateRecord> = { ...state.taskStates };

  for (const seed of ALL_TASKS) {
    const existing = nextTaskStates[seed.id] ?? {
      taskId: seed.id,
      status: "pending" as const,
      assignedDayNumber: seed.currentDayNumber,
      assignedDate: nextDayOverrides[seed.currentDayNumber] ?? seed.currentDate,
      originalDayNumber: seed.originalDayNumber,
      originalDate: seed.originalDate,
      rescheduleReason: seed.rescheduleReason,
      actualMinutes: 0,
      updatedAt: now,
    };

    if (existing.status === "completed") {
      continue;
    }

    const mappedDate = mappingByDay.get(existing.assignedDayNumber);
    if (mappedDate && mappedDate !== existing.assignedDate) {
      affectedTaskIds.push(seed.id);
      nextTaskStates[seed.id] = {
        ...existing,
        assignedDate: mappedDate,
        rescheduleReason: params.reason.trim() || `Restarted on ${params.restartDate}`,
        updatedAt: now,
      };
    }
  }

  const dayByOldDate = new Map<string, number>();
  for (const m of preview.dayMappings) {
    dayByOldDate.set(m.oldDate, m.dayNumber);
  }

  const existingMissedSet = new Set((state.missedDays ?? []).map((m) => m.date));
  const appendedMissed: MissedDayRecord[] = preview.missedDatesToRecord
    .filter((dt) => !existingMissedSet.has(dt))
    .map((dt, idx) => ({
      id: `missed-${dt}-${idx}`,
      date: dt,
      dayNumber: dayByOldDate.get(dt) ?? null,
      category: params.category,
      reason: params.reason.trim() || "Missed study day",
      affectedTaskIds:
        dayByOldDate.get(dt) !== undefined
          ? ALL_TASKS.filter(
              (t) =>
                (nextTaskStates[t.id]?.assignedDayNumber ?? t.currentDayNumber) ===
                  dayByOldDate.get(dt) && nextTaskStates[t.id]?.status !== "completed"
            ).map((t) => t.id)
          : [],
      shiftedDaysCount: 1,
      createdAt: now,
    }));

  const nextScheduleHistory = [...(state.scheduleHistory ?? []).slice(-9), snapshot];

  return {
    ...state,
    updatedAt: now,
    dayScheduleOverrides: nextDayOverrides,
    taskStates: nextTaskStates,
    missedDays: [...(state.missedDays ?? []), ...appendedMissed],
    scheduleHistory: nextScheduleHistory,
  };
}

/**
 * Computes a deterministic confirmation preview for marking 1 or more calendar dates as missed
 * (`startDate..endDate`), shifting affected unfinished days and tasks forward without disturbing
 * completed tasks, completed days, or the 3–9 Dec examination break.
 */
export function previewMarkDaysAsMissed(
  state: StudyHubState,
  params: {
    startDate: string;
    endDate?: string;
    category: MissedDayCategory;
    reason: string;
  }
): MissedDayShiftPreview {
  const start = params.startDate;
  const end = params.endDate && params.endDate >= start ? params.endDate : start;

  const missedDates: string[] = [];
  let probe = start;
  while (probe <= end) {
    if (!isExamBreakDate(probe)) {
      missedDates.push(probe);
    }
    probe = addCalendarDaysIso(probe, 1);
  }

  const daySummaries = analyzeDayCompletions(state);
  const currentMap = getEffectiveDayDatesMap(state);
  const previousEndDate = currentMap[ALL_DAYS.length] ?? ROADMAP_END_DATE;

  const existingMissedSet = new Set((state.missedDays ?? []).map((m) => m.date));
  const nextMissedDatesNewOnly = missedDates.filter((d) => !existingMissedSet.has(d));
  const allBlockedDates = new Set<string>([...existingMissedSet, ...missedDates]);
  const completedDayDates = new Set(
    daySummaries.filter((d) => d.isFullyCompleted).map((d) => d.currentDate)
  );

  // Days to cascade forward: every unfinished day whose current assigned date falls
  // on or after the earliest missed date (so 1 missed day shifts unfinished tail by +1,
  // 3 consecutive missed days shifts unfinished tail by +3 productive days).
  const firstMissed = missedDates[0] ?? start;
  const daysToShift = daySummaries.filter(
    (d) => !d.isFullyCompleted && d.currentDate >= firstMissed
  );

  const nextDayScheduleOverrides: Record<number, string> = { ...currentMap };
  const afterWindowStart = addCalendarDaysIso(end, 1);
  let cursor = nextValidProductiveDate(afterWindowStart, allBlockedDates);

  let affectedTaskCount = 0;
  const affectedDayNumbers: number[] = [];

  for (const d of daysToShift) {
    while (
      isExamBreakDate(cursor) ||
      allBlockedDates.has(cursor) ||
      completedDayDates.has(cursor)
    ) {
      cursor = addCalendarDaysIso(cursor, 1);
    }
    nextDayScheduleOverrides[d.dayNumber] = cursor;
    if (d.currentDate >= start && d.currentDate <= end) {
      affectedTaskCount += d.unfinishedTasks;
    }
    affectedDayNumbers.push(d.dayNumber);
    cursor = addCalendarDaysIso(cursor, 1);
  }

  const newEndDate = nextDayScheduleOverrides[ALL_DAYS.length] ?? previousEndDate;

  return {
    missedDates,
    category: params.category,
    reason: params.reason.trim() || getMissedCategoryLabel(params.category),
    affectedTaskCount,
    affectedDayNumbers,
    shiftedDaysCount: missedDates.length,
    previousEndDate,
    newEndDate,
    nextDayScheduleOverrides,
    nextMissedDatesNewOnly,
  };
}

/**
 * Applies a reason-based missed-day cascade cleanly with Undo snapshot support and
 * re-anchors pending future revisions that fell inside the newly missed window.
 */
export function applyMarkDaysAsMissed(
  state: StudyHubState,
  params: {
    startDate: string;
    endDate?: string;
    category: MissedDayCategory;
    reason: string;
    nowIso?: string;
  }
): StudyHubState {
  const now = params.nowIso ?? new Date().toISOString();
  const preview = previewMarkDaysAsMissed(state, params);
  if (preview.missedDates.length === 0) return state;

  const snapshot = captureScheduleSnapshot(state, {
    id: `missed-adj-${Date.now()}`,
    label:
      preview.missedDates.length === 1
        ? `Missed ${preview.missedDates[0]}`
        : `Missed ${preview.missedDates[0]}..${preview.missedDates[preview.missedDates.length - 1]}`,
    reason: preview.reason,
    missedDates: preview.missedDates,
    shiftedDaysCount: preview.shiftedDaysCount,
    newEndDate: preview.newEndDate,
    createdAt: now,
  });

  const currentDayMap = getEffectiveDayDatesMap(state);
  const missedSet = new Set(preview.missedDates);
  const nextBlocked = new Set([
    ...(state.missedDays ?? []).map((m) => m.date),
    ...preview.missedDates,
  ]);

  const nextTaskStates: Record<string, TaskStateRecord> = { ...state.taskStates };
  const affectedTasksByDate = new Map<string, string[]>();

  for (const seed of ALL_TASKS) {
    const rec = nextTaskStates[seed.id] ?? {
      taskId: seed.id,
      status: "pending" as const,
      assignedDayNumber: seed.currentDayNumber,
      assignedDate: currentDayMap[seed.currentDayNumber] ?? seed.currentDate,
      originalDayNumber: seed.originalDayNumber,
      originalDate: seed.originalDate,
      rescheduleReason: seed.rescheduleReason,
      actualMinutes: 0,
      updatedAt: now,
    };

    if (rec.status === "completed") {
      // Completed tasks are never moved or unmarked
      continue;
    }

    const oldDate = rec.assignedDate;
    const newDate = preview.nextDayScheduleOverrides[rec.assignedDayNumber] ?? oldDate;
    if (newDate !== oldDate) {
      if (missedSet.has(oldDate)) {
        const list = affectedTasksByDate.get(oldDate) ?? [];
        list.push(seed.id);
        affectedTasksByDate.set(oldDate, list);
      }
      nextTaskStates[seed.id] = {
        ...rec,
        assignedDate: newDate,
        rescheduleReason: missedSet.has(oldDate)
          ? `Missed (${preview.reason})`
          : `Shifted forward after missed day (${preview.reason})`,
        updatedAt: now,
      };
    }
  }

  // Push pending revision due dates that landed directly inside the newly missed dates
  const resumeDate = nextValidProductiveDate(
    addCalendarDaysIso(preview.missedDates[preview.missedDates.length - 1], 1),
    nextBlocked
  );
  const nextRevisionEvents: RevisionEventRecord[] = (state.revisionEvents ?? []).map((ev) => {
    if (ev.status !== "pending" || !missedSet.has(ev.dueDate)) return ev;
    return {
      ...ev,
      dueDate: resumeDate,
      updatedAt: now,
    };
  });

  // Update problemStates.scheduledRevisionDate for any LC problem shifted above
  const nextProblemStates = { ...state.problemStates };
  for (const ev of nextRevisionEvents) {
    if (ev.leetcodeNumber !== null && nextProblemStates[ev.leetcodeNumber]) {
      const pending = nextRevisionEvents
        .filter((x) => x.leetcodeNumber === ev.leetcodeNumber && x.status === "pending")
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      if (pending[0]) {
        nextProblemStates[ev.leetcodeNumber] = {
          ...nextProblemStates[ev.leetcodeNumber],
          scheduledRevisionDate: pending[0].dueDate,
        };
      }
    }
  }

  const newMissedRecords: MissedDayRecord[] = preview.nextMissedDatesNewOnly.map((dt, i) => {
    const matchedDay = ALL_DAYS.find((d) => currentDayMap[d.dayNumber] === dt);
    return {
      id: `missed-${dt}-${Date.now()}-${i}`,
      date: dt,
      dayNumber: matchedDay?.dayNumber ?? null,
      category: params.category,
      reason: preview.reason,
      affectedTaskIds: affectedTasksByDate.get(dt) ?? [],
      shiftedDaysCount: 1,
      createdAt: now,
    };
  });

  return {
    ...state,
    updatedAt: now,
    dayScheduleOverrides: preview.nextDayScheduleOverrides,
    taskStates: nextTaskStates,
    problemStates: nextProblemStates,
    revisionEvents: nextRevisionEvents,
    missedDays: [...(state.missedDays ?? []), ...newMissedRecords],
    scheduleHistory: [...(state.scheduleHistory ?? []).slice(-9), snapshot],
  };
}

/**
 * Reverts the most recent schedule adjustment (Restart or Mark Missed cascade) atomically.
 */
export function undoLatestScheduleAdjustment(state: StudyHubState): StudyHubState {
  const history = state.scheduleHistory ?? [];
  if (history.length === 0) return state;

  const latest = history[history.length - 1];
  const now = new Date().toISOString();

  const keptMissedIds = new Set(latest.previousMissedDayIds);
  const nextMissedDays = (state.missedDays ?? []).filter((m) => keptMissedIds.has(m.id));

  const nextTaskStates: Record<string, TaskStateRecord> = { ...state.taskStates };
  for (const [taskId, prevAssign] of Object.entries(latest.previousTaskAssignments)) {
    const current = nextTaskStates[taskId];
    const seed = TASK_BY_ID[taskId];
    if (!current || !seed || current.status === "completed") continue;
    nextTaskStates[taskId] = {
      ...current,
      assignedDayNumber: prevAssign.assignedDayNumber,
      assignedDate: prevAssign.assignedDate,
      rescheduleReason: prevAssign.rescheduleReason,
      updatedAt: now,
    };
  }

  const nextRevisionEvents = (state.revisionEvents ?? []).map((ev) => {
    const oldDue = latest.previousRevisionDueDates[ev.id];
    if (!oldDue || ev.status !== "pending") return ev;
    return { ...ev, dueDate: oldDue, updatedAt: now };
  });

  const nextProblemStates = { ...state.problemStates };
  for (const ev of nextRevisionEvents) {
    if (ev.leetcodeNumber !== null && nextProblemStates[ev.leetcodeNumber]) {
      const pending = nextRevisionEvents
        .filter((x) => x.leetcodeNumber === ev.leetcodeNumber && x.status === "pending")
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      nextProblemStates[ev.leetcodeNumber] = {
        ...nextProblemStates[ev.leetcodeNumber],
        scheduledRevisionDate: pending[0]?.dueDate ?? null,
      };
    }
  }

  const nextDayScheduleOverrides: Record<number, string> = {};
  for (const d of ALL_DAYS) {
    const restored = latest.previousDayDates[d.dayNumber];
    if (restored && restored !== d.date) {
      nextDayScheduleOverrides[d.dayNumber] = restored;
    }
  }

  return {
    ...state,
    updatedAt: now,
    dayScheduleOverrides: nextDayScheduleOverrides,
    taskStates: nextTaskStates,
    problemStates: nextProblemStates,
    revisionEvents: nextRevisionEvents,
    missedDays: nextMissedDays,
    scheduleHistory: history.slice(0, -1),
  };
}
