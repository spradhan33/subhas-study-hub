import {
  ALL_DAYS,
  ALL_PHASES,
  ALL_PROBLEMS,
  ALL_TASKS,
  resolveCurrentDayNumber,
} from "@/lib/roadmap";
import { requiresRevision } from "@/lib/mastery";
import { getEffectiveScheduleMeta } from "@/lib/reschedule";
import {
  addProductiveDays,
  daysBetweenIso,
  getLogicalTodayIso,
  getSharpenerPlannedForDate,
  isExamBreakDate,
} from "@/lib/schedule";
import type {
  Difficulty,
  LeetCodeStatus,
  RoadmapTaskSeed,
  StudyHubState,
  TaskStateRecord,
  TaskType,
} from "@/types";

export interface TaskWithState {
  seed: RoadmapTaskSeed;
  state: TaskStateRecord;
}

export interface DayProgressSummary {
  dayNumber: number;
  date: string;
  phase: number;
  title: string;
  workloadNote: string | null;
  totalTasks: number;
  completedTasks: number;
  inProgressTasks: number;
  skippedTasks: number;
  pendingTasks: number;
  overdueTasks: number;
  completionPct: number;
  plannedMinutes: number;
  actualMinutes: number;
  isMissed: boolean;
}

export interface AnalyticsSnapshot {
  logicalTodayIso: string;
  currentDayNumber: number;
  effectiveStartDate: string;
  effectiveEndDate: string;
  isTodayExamBreak: boolean;
  isTodayMissed: boolean;
  daysRemainingToEnd: number;
  consistency: {
    plannedDaysTotal: number;
    plannedDaysToDate: number;
    completedDays: number;
    missedDays: number;
    remainingDays: number;
    currentStreak: number;
    longestStreak: number;
    weeklyConsistencyPct: number;
    overallRoadmapPct: number;
  };
  overallDsa: {
    totalTasks: number;
    completedTasks: number;
    inProgressTasks: number;
    skippedTasks: number;
    pendingTasks: number;
    overdueTasks: number;
    completionPct: number;
    byType: Record<
      Exclude<TaskType, "sharpener_lesson" | "project">,
      { total: number; completed: number; pct: number }
    >;
  };
  sharpener: {
    totalModules: number;
    totalLessons: number;
    completedLessons: number;
    totalAssignments: number;
    completedAssignments: number;
    totalItems: number;
    completedItems: number;
    completionPct: number;
    actualMinutes: number;
    moduleBreakdown: {
      id: string;
      title: string;
      total: number;
      completed: number;
      pct: number;
      actualMinutes: number;
    }[];
  };
  leetcode: {
    totalCatalog: number;
    totalAttemptedOrSeeded: number;
    byStatus: Record<LeetCodeStatus, number>;
    independentSolved: number;
    independentlyMastered: number;
    aiAssisted: number;
    pendingRevision: number;
    completionPct: number;
    byDifficulty: Record<Difficulty, { total: number; solved: number }>;
    dailySolveTrend: { date: string; count: number }[];
  };
  revision: {
    dueTodayCount: number;
    overdueCount: number;
    upcomingCount: number;
    completedCount: number;
    activeQueueCount: number;
    next7DaysWorkload: { date: string; count: number }[];
  };
  studyTime: {
    totalSessions: number;
    totalMinutes: number;
    dsaMinutes: number;
    sharpenerMinutes: number;
    todayPlannedDsaMinutes: number;
    todayPlannedSharpenerMinutes: number;
    todayActualDsaMinutes: number;
    todayActualSharpenerMinutes: number;
  };
  daySummaries: DayProgressSummary[];
  phaseSummaries: {
    phaseNumber: number;
    title: string;
    objective: string;
    doneCriteria: string;
    totalTasks: number;
    completedTasks: number;
    pct: number;
    dayRange: [number, number];
  }[];
  topicSummaries: {
    topic: string;
    totalTasks: number;
    completedTasks: number;
    pct: number;
    problemsTotal: number;
    problemsMasteredOrAccepted: number;
  }[];
  weeklyBuckets: {
    weekLabel: string;
    startDay: number;
    endDay: number;
    assignedTasks: number;
    completedTasks: number;
    plannedHours: number;
    actualDsaHours: number;
    actualSharpenerHours: number;
  }[];
  heatmapDays: {
    date: string;
    dayNumber: number | null;
    isExamBreak: boolean;
    isMissed: boolean;
    missedReason: string | null;
    completionPct: number;
    studyMinutes: number;
  }[];
}

export function getTasksForDay(state: StudyHubState, dayNumber: number): TaskWithState[] {
  const { dayDates } = getEffectiveScheduleMeta(state);
  const result: TaskWithState[] = [];
  for (const seed of ALL_TASKS) {
    const rec = state.taskStates[seed.id] ?? {
      taskId: seed.id,
      status: "pending",
      assignedDayNumber: seed.currentDayNumber,
      assignedDate: dayDates[seed.currentDayNumber] ?? seed.currentDate,
      originalDayNumber: seed.originalDayNumber,
      originalDate: seed.originalDate,
      rescheduleReason: seed.rescheduleReason,
      actualMinutes: 0,
      updatedAt: state.updatedAt,
    };
    if (rec.assignedDayNumber === dayNumber) {
      result.push({ seed, state: rec });
    }
  }
  return result.sort(
    (a, b) =>
      a.seed.originalDayNumber - b.seed.originalDayNumber ||
      a.seed.originalItemIndex - b.seed.originalItemIndex
  );
}

export function computeDayCompletionPct(
  completedScheduledTasks: number,
  totalScheduledTasks: number
): number {
  if (totalScheduledTasks <= 0 || completedScheduledTasks <= 0) return 0;
  return Math.min(100, Math.round((100 * completedScheduledTasks) / totalScheduledTasks));
}

export function computeAnalytics(state: StudyHubState, now = new Date()): AnalyticsSnapshot {
  const logicalTodayIso = getLogicalTodayIso(state.settings.rolloverHour, now);
  const scheduleMeta = getEffectiveScheduleMeta(state);
  const currentDayNumber = resolveCurrentDayNumber(logicalTodayIso, scheduleMeta.dayDates);
  const isTodayExamBreak = isExamBreakDate(logicalTodayIso);
  const isTodayMissed = scheduleMeta.missedDateSet.has(logicalTodayIso);
  const daysRemainingToEnd = Math.max(0, daysBetweenIso(logicalTodayIso, scheduleMeta.endDate));

  // Group tasks by their CURRENT assignedDayNumber
  const tasksByAssignedDay = new Map<number, TaskWithState[]>();
  for (const d of ALL_DAYS) tasksByAssignedDay.set(d.dayNumber, []);

  let totalTasks = 0;
  let completedTasks = 0;
  let inProgressTasks = 0;
  let skippedTasks = 0;
  let pendingTasks = 0;
  let overdueTasks = 0;

  const byType: AnalyticsSnapshot["overallDsa"]["byType"] = {
    video_lesson: { total: 0, completed: 0, pct: 0 },
    coding_practice: { total: 0, completed: 0, pct: 0 },
    revision: { total: 0, completed: 0, pct: 0 },
    nqt_program: { total: 0, completed: 0, pct: 0 },
  };

  for (const seed of ALL_TASKS) {
    const rec = state.taskStates[seed.id] ?? {
      taskId: seed.id,
      status: "pending" as const,
      assignedDayNumber: seed.currentDayNumber,
      assignedDate: scheduleMeta.dayDates[seed.currentDayNumber] ?? seed.currentDate,
      originalDayNumber: seed.originalDayNumber,
      originalDate: seed.originalDate,
      rescheduleReason: seed.rescheduleReason,
      actualMinutes: 0,
      updatedAt: state.updatedAt,
    };

    const bucket = tasksByAssignedDay.get(rec.assignedDayNumber);
    if (bucket) bucket.push({ seed, state: rec });

    totalTasks++;
    if (rec.status === "completed") completedTasks++;
    else if (rec.status === "in_progress") inProgressTasks++;
    else if (rec.status === "skipped") skippedTasks++;
    else pendingTasks++;

    if (
      (rec.status === "pending" || rec.status === "in_progress") &&
      rec.assignedDate < logicalTodayIso
    ) {
      overdueTasks++;
    }

    if (seed.taskType in byType) {
      const tKey = seed.taskType as keyof typeof byType;
      byType[tKey].total++;
      if (rec.status === "completed") byType[tKey].completed++;
    }
  }

  (Object.keys(byType) as (keyof typeof byType)[]).forEach((k) => {
    byType[k].pct = byType[k].total ? Math.round((100 * byType[k].completed) / byType[k].total) : 0;
  });

  // Session minutes per day/date/track
  const sessionMinutesByDateTrack = new Map<string, number>();
  let totalMinutes = 0;
  let dsaMinutes = 0;
  let sharpenerMinutes = 0;

  for (const s of state.studySessions) {
    totalMinutes += s.durationMinutes;
    if (s.track === "java_dsa") dsaMinutes += s.durationMinutes;
    else sharpenerMinutes += s.durationMinutes;
    const key = `${s.date}:${s.track}`;
    sessionMinutesByDateTrack.set(key, (sessionMinutesByDateTrack.get(key) ?? 0) + s.durationMinutes);
  }

  const daySummaries: DayProgressSummary[] = ALL_DAYS.map((day) => {
    const effectiveDate = scheduleMeta.dayDates[day.dayNumber] ?? day.date;
    const items = tasksByAssignedDay.get(day.dayNumber) ?? [];
    const comp = items.filter((x) => x.state.status === "completed").length;
    const prog = items.filter((x) => x.state.status === "in_progress").length;
    const skip = items.filter((x) => x.state.status === "skipped").length;
    const pend = items.length - comp - prog - skip;
    const overdue = items.filter(
      (x) =>
        (x.state.status === "pending" || x.state.status === "in_progress") &&
        x.state.assignedDate < logicalTodayIso
    ).length;
    const plannedMinutes = items.reduce((a, x) => a + x.seed.estimatedMinutes, 0);
    const taskLoggedMins = items.reduce((a, x) => a + x.state.actualMinutes, 0);
    const sessionMins = sessionMinutesByDateTrack.get(`${effectiveDate}:java_dsa`) ?? 0;

    return {
      dayNumber: day.dayNumber,
      date: effectiveDate,
      phase: day.phase,
      title: day.title,
      workloadNote: day.workloadNote,
      totalTasks: items.length,
      completedTasks: comp,
      inProgressTasks: prog,
      skippedTasks: skip,
      pendingTasks: pend,
      overdueTasks: overdue,
      completionPct: computeDayCompletionPct(comp, items.length),
      plannedMinutes,
      actualMinutes: Math.max(taskLoggedMins, sessionMins),
      isMissed: scheduleMeta.missedDateSet.has(effectiveDate),
    };
  });

  // Phase summaries
  const phaseSummaries = ALL_PHASES.map((ph) => {
    const daysInPhase = daySummaries.filter((d) => d.phase === ph.phaseNumber);
    const tot = daysInPhase.reduce((a, d) => a + d.totalTasks, 0);
    const comp = daysInPhase.reduce((a, d) => a + d.completedTasks, 0);
    return {
      phaseNumber: ph.phaseNumber,
      title: ph.title,
      objective: ph.objective,
      doneCriteria: ph.doneCriteria,
      totalTasks: tot,
      completedTasks: comp,
      pct: tot ? Math.round((100 * comp) / tot) : 0,
      dayRange: [
        daysInPhase[0]?.dayNumber ?? 1,
        daysInPhase[daysInPhase.length - 1]?.dayNumber ?? 75,
      ] as [number, number],
    };
  });

  // Sharpener metrics
  let totalLessons = 0;
  let completedLessons = 0;
  let totalAssignments = 0;
  let completedAssignments = 0;
  let moduleActualMins = 0;
  const moduleBreakdown = state.sharpenerModules.map((mod) => {
    const lTot = mod.lessons.length;
    const lComp = mod.lessons.filter((l) => l.status === "completed").length;
    const aTot = mod.assignments.length;
    const aComp = mod.assignments.filter((a) => a.status === "completed").length;
    const mins =
      mod.lessons.reduce((s, l) => s + l.actualMinutes, 0) +
      mod.assignments.reduce((s, a) => s + a.actualMinutes, 0);
    totalLessons += lTot;
    completedLessons += lComp;
    totalAssignments += aTot;
    completedAssignments += aComp;
    moduleActualMins += mins;
    const total = lTot + aTot;
    const completed = lComp + aComp;
    return {
      id: mod.id,
      title: mod.title,
      total,
      completed,
      pct: total ? Math.round((100 * completed) / total) : 0,
      actualMinutes: mins,
    };
  });

  const sharpenerTotalItems = totalLessons + totalAssignments;
  const sharpenerCompletedItems = completedLessons + completedAssignments;

  // LeetCode metrics
  const byStatus: Record<LeetCodeStatus, number> = {
    not_started: 0,
    attempted: 0,
    ai_assisted: 0,
    accepted_independently: 0,
    independently_mastered: 0,
    needs_revision: 0,
  };
  const byDifficulty: Record<Difficulty, { total: number; solved: number }> = {
    E: { total: 0, solved: 0 },
    M: { total: 0, solved: 0 },
    H: { total: 0, solved: 0 },
  };
  const solvesByDate = new Map<string, Set<number>>();
  let pendingRevision = 0;
  let totalAttemptedOrSeeded = 0;

  for (const p of ALL_PROBLEMS) {
    const st = state.problemStates[p.leetcodeNumber];
    const status = st?.status ?? "not_started";
    byStatus[status]++;
    byDifficulty[p.difficulty].total++;
    if (status === "accepted_independently" || status === "independently_mastered") {
      byDifficulty[p.difficulty].solved++;
    }
    if (status !== "not_started" || (st?.attempts.length ?? 0) > 0) {
      totalAttemptedOrSeeded++;
    }
    if (st && requiresRevision(st)) {
      pendingRevision++;
    }
    for (const att of st?.attempts ?? []) {
      if (att.result === "accepted") {
        const set = solvesByDate.get(att.attemptDate) ?? new Set<number>();
        set.add(p.leetcodeNumber);
        solvesByDate.set(att.attemptDate, set);
      }
    }
  }

  const dailySolveTrend = Array.from(solvesByDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-14)
    .map(([date, set]) => ({ date, count: set.size }));

  // Topic breakdown
  const topicMap = new Map<
    string,
    { totalTasks: number; completedTasks: number; problemsTotal: number; problemsIndep: number }
  >();
  for (const seed of ALL_TASKS) {
    const rec = state.taskStates[seed.id];
    const entry = topicMap.get(seed.topic) ?? {
      totalTasks: 0,
      completedTasks: 0,
      problemsTotal: 0,
      problemsIndep: 0,
    };
    entry.totalTasks++;
    if (rec?.status === "completed") entry.completedTasks++;
    topicMap.set(seed.topic, entry);
  }
  for (const prob of ALL_PROBLEMS) {
    const st = state.problemStates[prob.leetcodeNumber];
    const entry = topicMap.get(prob.topic) ?? {
      totalTasks: 0,
      completedTasks: 0,
      problemsTotal: 0,
      problemsIndep: 0,
    };
    entry.problemsTotal++;
    if (st?.status === "accepted_independently" || st?.status === "independently_mastered") {
      entry.problemsIndep++;
    }
    topicMap.set(prob.topic, entry);
  }
  const topicSummaries = Array.from(topicMap.entries()).map(([topic, val]) => ({
    topic,
    totalTasks: val.totalTasks,
    completedTasks: val.completedTasks,
    pct: val.totalTasks ? Math.round((100 * val.completedTasks) / val.totalTasks) : 0,
    problemsTotal: val.problemsTotal,
    problemsMasteredOrAccepted: val.problemsIndep,
  }));

  // Weekly buckets (75 days -> 11 weekly blocks of ~7 productive days)
  const weeklyBuckets: AnalyticsSnapshot["weeklyBuckets"] = [];
  for (let start = 1; start <= 75; start += 7) {
    const end = Math.min(75, start + 6);
    const slice = daySummaries.filter((d) => d.dayNumber >= start && d.dayNumber <= end);
    const assignedTasks = slice.reduce((a, d) => a + d.totalTasks, 0);
    const completed = slice.reduce((a, d) => a + d.completedTasks, 0);
    const plannedHours = Number(
      (slice.reduce((a, d) => a + d.plannedMinutes, 0) / 60).toFixed(1)
    );
    const actualDsaMins = slice.reduce((a, d) => a + d.actualMinutes, 0);
    const actualSharpMins = slice.reduce(
      (a, d) => a + (sessionMinutesByDateTrack.get(`${d.date}:sharpener_ds`) ?? 0),
      0
    );
    weeklyBuckets.push({
      weekLabel: `W${Math.ceil(start / 7)}`,
      startDay: start,
      endDay: end,
      assignedTasks,
      completedTasks: completed,
      plannedHours,
      actualDsaHours: Number((actualDsaMins / 60).toFixed(1)),
      actualSharpenerHours: Number((actualSharpMins / 60).toFixed(1)),
    });
  }

  // Consistency & Streaks (missed days NEVER count toward completed days or active streak)
  const missedReasonByDate = new Map(
    (state.missedDays ?? []).map((m) => [m.date, m.reason])
  );
  const completedDaysCount = daySummaries.filter(
    (d) => d.totalTasks > 0 && d.completedTasks === d.totalTasks && !d.isMissed
  ).length;
  const plannedDaysToDate = daySummaries.filter((d) => d.date <= logicalTodayIso).length;
  const missedDaysCount = (state.missedDays ?? []).length;
  const remainingDaysCount = Math.max(0, daySummaries.length - completedDaysCount);

  let longestStreak = 0;
  let runningStreak = 0;
  for (const d of daySummaries) {
    if (d.totalTasks > 0 && d.completedTasks === d.totalTasks && !d.isMissed) {
      runningStreak++;
      if (runningStreak > longestStreak) longestStreak = runningStreak;
    } else {
      runningStreak = 0;
    }
  }

  let currentStreak = 0;
  const pastOrTodayDays = daySummaries.filter((d) => d.date <= logicalTodayIso);
  for (let i = pastOrTodayDays.length - 1; i >= 0; i--) {
    const d = pastOrTodayDays[i];
    if (d.isMissed) break;
    if (d.totalTasks > 0 && d.completedTasks === d.totalTasks) {
      currentStreak++;
    } else if (d.date === logicalTodayIso && i > 0) {
      // Today still in progress doesn't prematurely break yesterday's active streak
      continue;
    } else {
      break;
    }
  }

  const recent7Slice = pastOrTodayDays.slice(-7);
  const recent7Done = recent7Slice.reduce((s, d) => s + d.completedTasks, 0);
  const recent7Tot = recent7Slice.reduce((s, d) => s + d.totalTasks, 0);
  const weeklyConsistencyPct = recent7Tot
    ? Math.round((100 * recent7Done) / recent7Tot)
    : 0;

  // Heatmap across full dynamic calendar span (effectiveStartDate .. effectiveEndDate)
  const heatmapDays: AnalyticsSnapshot["heatmapDays"] = [];
  const cursor = new Date(`${scheduleMeta.startDate}T00:00:00Z`);
  const endDt = new Date(`${scheduleMeta.endDate}T00:00:00Z`);
  const summaryByDate = new Map(daySummaries.map((d) => [d.date, d]));
  while (cursor <= endDt) {
    const iso = cursor.toISOString().slice(0, 10);
    const ds = summaryByDate.get(iso);
    const mins =
      (sessionMinutesByDateTrack.get(`${iso}:java_dsa`) ?? 0) +
      (sessionMinutesByDateTrack.get(`${iso}:sharpener_ds`) ?? 0);
    heatmapDays.push({
      date: iso,
      dayNumber: ds?.dayNumber ?? null,
      isExamBreak: isExamBreakDate(iso),
      isMissed: scheduleMeta.missedDateSet.has(iso),
      missedReason: missedReasonByDate.get(iso) ?? null,
      completionPct: ds?.completionPct ?? 0,
      studyMinutes: mins,
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  const todaySummary = daySummaries.find((d) => d.dayNumber === currentDayNumber);
  const todayDateForSharpener = isTodayExamBreak
    ? logicalTodayIso
    : scheduleMeta.dayDates[currentDayNumber] ?? logicalTodayIso;
  const sharpenerToday = getSharpenerPlannedForDate(
    todayDateForSharpener,
    state.settings.sharpenerSchedule,
    todaySummary?.totalTasks ?? 0,
    scheduleMeta.endDate,
    scheduleMeta.missedDateSet
  );

  const revisionEvents = state.revisionEvents ?? [];
  let revDueToday = 0;
  let revOverdue = 0;
  let revUpcoming = 0;
  let revCompleted = 0;
  const revCountsByDate = new Map<string, number>();

  for (const ev of revisionEvents) {
    if (ev.status === "completed") {
      revCompleted++;
      continue;
    }
    if (ev.status !== "pending") continue;
    revCountsByDate.set(ev.dueDate, (revCountsByDate.get(ev.dueDate) ?? 0) + 1);
    if (ev.dueDate < logicalTodayIso) revOverdue++;
    else if (ev.dueDate === logicalTodayIso) revDueToday++;
    else revUpcoming++;
  }

  const next7DaysWorkload: { date: string; count: number }[] = [];
  for (let offset = 0; offset < 7; offset++) {
    const dt =
      offset === 0
        ? isTodayExamBreak
          ? "2026-12-10"
          : logicalTodayIso
        : addProductiveDays(logicalTodayIso, offset, scheduleMeta.missedDateSet);
    if (!next7DaysWorkload.some((x) => x.date === dt)) {
      next7DaysWorkload.push({ date: dt, count: revCountsByDate.get(dt) ?? 0 });
    }
  }

  const overallDsaPct = totalTasks ? Math.round((100 * completedTasks) / totalTasks) : 0;
  const lcIndependent =
    byStatus.accepted_independently + byStatus.independently_mastered;
  const lcCompletionPct = ALL_PROBLEMS.length
    ? Math.round((100 * lcIndependent) / ALL_PROBLEMS.length)
    : 0;

  return {
    logicalTodayIso,
    currentDayNumber,
    effectiveStartDate: scheduleMeta.startDate,
    effectiveEndDate: scheduleMeta.endDate,
    isTodayExamBreak,
    isTodayMissed,
    daysRemainingToEnd,
    consistency: {
      plannedDaysTotal: daySummaries.length,
      plannedDaysToDate,
      completedDays: completedDaysCount,
      missedDays: missedDaysCount,
      remainingDays: remainingDaysCount,
      currentStreak,
      longestStreak,
      weeklyConsistencyPct,
      overallRoadmapPct: overallDsaPct,
    },
    overallDsa: {
      totalTasks,
      completedTasks,
      inProgressTasks,
      skippedTasks,
      pendingTasks,
      overdueTasks,
      completionPct: overallDsaPct,
      byType,
    },
    sharpener: {
      totalModules: state.sharpenerModules.length,
      totalLessons,
      completedLessons,
      totalAssignments,
      completedAssignments,
      totalItems: sharpenerTotalItems,
      completedItems: sharpenerCompletedItems,
      completionPct: sharpenerTotalItems
        ? Math.round((100 * sharpenerCompletedItems) / sharpenerTotalItems)
        : 0,
      actualMinutes: Math.max(moduleActualMins, sharpenerMinutes),
      moduleBreakdown,
    },
    leetcode: {
      totalCatalog: ALL_PROBLEMS.length,
      totalAttemptedOrSeeded,
      byStatus,
      independentSolved: lcIndependent,
      independentlyMastered: byStatus.independently_mastered,
      aiAssisted: byStatus.ai_assisted,
      pendingRevision,
      completionPct: lcCompletionPct,
      byDifficulty,
      dailySolveTrend,
    },
    revision: {
      dueTodayCount: revDueToday,
      overdueCount: revOverdue,
      upcomingCount: revUpcoming,
      completedCount: revCompleted,
      activeQueueCount: revDueToday + revOverdue + revUpcoming,
      next7DaysWorkload,
    },
    studyTime: {
      totalSessions: state.studySessions.length,
      totalMinutes,
      dsaMinutes,
      sharpenerMinutes,
      todayPlannedDsaMinutes:
        isTodayExamBreak || isTodayMissed ? 0 : todaySummary?.plannedMinutes ?? 0,
      todayPlannedSharpenerMinutes: sharpenerToday.plannedMinutes,
      todayActualDsaMinutes:
        sessionMinutesByDateTrack.get(`${logicalTodayIso}:java_dsa`) ?? 0,
      todayActualSharpenerMinutes:
        sessionMinutesByDateTrack.get(`${logicalTodayIso}:sharpener_ds`) ?? 0,
    },
    daySummaries,
    phaseSummaries,
    topicSummaries,
    weeklyBuckets,
    heatmapDays,
  };
}
