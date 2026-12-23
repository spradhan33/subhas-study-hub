import { describe, expect, it } from "vitest";
import { computeAnalytics, computeDayCompletionPct } from "@/lib/analytics";
import {
  applyDec24Continuation,
  applyMarkDaysAsMissed,
  applyRestartSchedule,
  previewDec24Continuation,
  previewMarkDaysAsMissed,
  previewRestartSchedule,
  undoLatestScheduleAdjustment,
} from "@/lib/reschedule";
import {
  applyRevisionOutcomeToEvents,
  buildDec24WarmupPlan,
  DEC24_WARMUP_DATE,
  DEFAULT_REVISION_SETTINGS,
} from "@/lib/revision";
import { evaluateProblemMastery } from "@/lib/mastery";
import { ALL_DAYS, ALL_TASKS } from "@/lib/roadmap";
import { getSharpenerPlannedForDate, isExamBreakDate } from "@/lib/schedule";
import { createInitialStudyHubState } from "@/lib/seed-state";

describe("Roadmap Rescheduling & Reason-Based Missed-Day Shifting", () => {
  it("preserves completed Days 1–5 and restarts Day 6 on 2026-12-19 ending 2027-02-26", () => {
    const base = createInitialStudyHubState("test-owner");

    // Mark all tasks assigned to Days 1..5 completed (before 3-9 Dec exam break)
    for (const seed of ALL_TASKS) {
      if (seed.currentDayNumber <= 5) {
        base.taskStates[seed.id] = {
          ...base.taskStates[seed.id],
          status: "completed",
        };
      }
    }

    const preview = previewRestartSchedule(base, "2026-12-19");
    expect(preview.completedDaysCount).toBe(5);
    expect(preview.lastFullyCompletedDayNumber).toBe(5);
    expect(preview.restartDayNumber).toBe(6);
    expect(preview.newEndDate).toBe("2027-02-26");
    expect(preview.missedDatesToRecord).toEqual([
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
      "2026-12-13",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
    ]);

    const restarted = applyRestartSchedule(base, {
      restartDate: "2026-12-19",
      reason: "College examinations extended through 18 Dec",
      category: "college_exam",
    });

    // Completed tasks on Day 1..5 remain completed and stay on original dates
    const day5Seed = ALL_TASKS.find((t) => t.currentDayNumber === 5)!;
    expect(restarted.taskStates[day5Seed.id].status).toBe("completed");
    expect(restarted.taskStates[day5Seed.id].assignedDate).toBe("2026-12-02");

    // Day 6 unfinished tasks moved to 2026-12-19 and are NOT marked completed
    const day6Seed = ALL_TASKS.find((t) => t.originalDayNumber === 6)!;
    expect(restarted.taskStates[day6Seed.id].status).toBe("pending");
    expect(restarted.taskStates[day6Seed.id].assignedDate).toBe("2026-12-19");

    // Total task count remains strictly 603 (no duplication)
    expect(Object.keys(restarted.taskStates).length).toBe(ALL_TASKS.length);

    // Day 75 shifted to 2027-02-26
    expect(restarted.dayScheduleOverrides?.[75]).toBe("2027-02-26");
    // Exam break dates never assigned
    for (const dt of Object.values(restarted.dayScheduleOverrides ?? {})) {
      expect(isExamBreakDate(dt)).toBe(false);
    }
  });

  it("handles partial day completion without losing completed tasks and preserves Undo", () => {
    const base = createInitialStudyHubState("test-owner");
    const day1Tasks = ALL_TASKS.filter((t) => t.originalDayNumber === 1);
    base.taskStates[day1Tasks[0].id] = {
      ...base.taskStates[day1Tasks[0].id],
      status: "completed",
    };

    const preview = previewRestartSchedule(base, "2026-12-19");
    expect(preview.partialDaysCount).toBe(1);
    expect(preview.restartDayNumber).toBe(1);
    expect(preview.completedTasksPreservedCount).toBe(1);
    // Partial study day with real completed task is preserved as studied, never marked missed
    expect(preview.missedDatesToRecord.includes(ALL_DAYS[0].date)).toBe(false);

    const applied = applyRestartSchedule(base, {
      restartDate: "2026-12-19",
      reason: "Partial catch-up restart",
      category: "other",
    });

    expect(applied.taskStates[day1Tasks[0].id].status).toBe("completed");
    expect(applied.taskStates[day1Tasks[1].id].status).toBe("pending");
    expect(applied.taskStates[day1Tasks[1].id].assignedDate).toBe("2026-12-19");
    expect(applied.revisionEvents.length).toBe(base.revisionEvents.length);

    const undone = undoLatestScheduleAdjustment(applied);
    expect(undone.taskStates[day1Tasks[1].id].assignedDate).toBe(ALL_DAYS[0].date);
    expect(undone.missedDays?.length ?? 0).toBe(0);
    expect(undone.revisionEvents.length).toBe(base.revisionEvents.length);
  });

  it("cascades 1 missed day and 3 consecutive missed days accurately with Undo & Analytics consistency", () => {
    const base = createInitialStudyHubState("test-owner");
    for (const seed of ALL_TASKS) {
      if (seed.originalDayNumber <= 5) {
        base.taskStates[seed.id] = {
          ...base.taskStates[seed.id],
          status: "completed",
        };
      }
    }

    const p1 = previewMarkDaysAsMissed(base, {
      startDate: "2026-12-10",
      endDate: "2026-12-10",
      category: "health_personal",
      reason: "Fever",
    });
    expect(p1.shiftedDaysCount).toBe(1);
    expect(p1.newEndDate).toBe("2027-02-18");

    const m3 = applyMarkDaysAsMissed(base, {
      startDate: "2026-12-10",
      endDate: "2026-12-12",
      category: "college_assignment",
      reason: "Lab project submission",
    });
    expect(m3.missedDays?.length).toBe(3);
    expect(m3.dayScheduleOverrides?.[6]).toBe("2026-12-13");
    expect(m3.dayScheduleOverrides?.[75]).toBe("2027-02-20");

    // Missed days are NEVER counted as completed days in analytics
    const snap = computeAnalytics(m3, new Date("2026-12-13T10:00:00Z"));
    expect(snap.consistency.missedDays).toBe(3);
    expect(snap.consistency.completedDays).toBe(5);
    expect(snap.effectiveEndDate).toBe("2027-02-20");

    // Pre-seeded #7 R1 due on 2026-12-10 should shift to 2026-12-13 and revert cleanly on Undo
    expect(m3.problemStates[7].scheduledRevisionDate).toBe("2026-12-13");

    const reverted = undoLatestScheduleAdjustment(m3);
    expect(reverted.missedDays?.length).toBe(0);
    expect(reverted.dayScheduleOverrides?.[75] ?? ALL_DAYS[74].date).toBe("2027-02-17");
    expect(reverted.problemStates[7].scheduledRevisionDate).toBe("2026-12-10");
  });

  it("computes calendar day completion percentages accurately from scheduled tasks only", () => {
    expect(computeDayCompletionPct(0, 0)).toBe(0);
    expect(computeDayCompletionPct(0, 9)).toBe(0);
    expect(computeDayCompletionPct(4, 9)).toBe(44);
    expect(computeDayCompletionPct(9, 9)).toBe(100);
    expect(computeDayCompletionPct(12, 9)).toBe(100);

    const base = createInitialStudyHubState("test-owner");
    const day1Tasks = ALL_TASKS.filter((t) => t.currentDayNumber === 1);
    for (let i = 0; i < 3; i++) {
      base.taskStates[day1Tasks[i].id] = {
        ...base.taskStates[day1Tasks[i].id],
        status: "completed",
      };
    }

    const snap = computeAnalytics(base, new Date("2026-12-24T10:00:00Z"));
    const d1 = snap.daySummaries.find((d) => d.dayNumber === 1)!;
    const d2 = snap.daySummaries.find((d) => d.dayNumber === 2)!;
    expect(d1.completedTasks).toBe(3);
    expect(d1.totalTasks).toBe(day1Tasks.length);
    expect(d1.completionPct).toBe(Math.round((3 / day1Tasks.length) * 100));
    expect(d2.completionPct).toBe(0);
  });

  it("shifts 10 Dec..17 Feb forward +14d to 24 Dec..3 Mar, preserves Days 1-5 & Sharpener sync, and schedules Days 1-5 Warmup without duplicates", () => {
    const base = createInitialStudyHubState("test-owner");
    // Simulate partial Day 1 + completed Day 1 task and completed Day 2 task
    const day1Tasks = ALL_TASKS.filter((t) => t.currentDayNumber === 1);
    base.taskStates[day1Tasks[0].id] = {
      ...base.taskStates[day1Tasks[0].id],
      status: "completed",
    };

    const preview = previewDec24Continuation(base);
    expect(preview.isAlreadyApplied).toBe(false);
    expect(preview.completedTasksPreservedCount).toBe(1);
    expect(preview.missedDatesToRecord.length).toBe(14);
    expect(preview.missedDatesToRecord[0]).toBe("2026-12-10");
    expect(preview.missedDatesToRecord[13]).toBe("2026-12-23");

    // Verify explicit +14 calendar day mappings
    const mapByDay = new Map(preview.dayMappings.map((m) => [m.dayNumber, m]));
    expect(mapByDay.get(6)?.newDate).toBe("2026-12-24"); // 10 Dec -> 24 Dec
    expect(mapByDay.get(7)?.newDate).toBe("2026-12-25"); // 11 Dec -> 25 Dec
    expect(mapByDay.get(8)?.newDate).toBe("2026-12-26"); // 12 Dec -> 26 Dec
    expect(mapByDay.get(9)?.newDate).toBe("2026-12-27"); // 13 Dec -> 27 Dec
    expect(mapByDay.get(10)?.newDate).toBe("2026-12-28"); // 14 Dec -> 28 Dec
    expect(preview.newEndDate).toBe("2027-03-03"); // 17 Feb -> 3 Mar

    // Warmup contains exact 11 known early AI-assisted problems and zero untouched Days 3-4 backlog
    const warmup = buildDec24WarmupPlan(base);
    expect(warmup.length).toBe(11);
    expect(warmup.map((w) => w.leetcodeNumber).sort((a, b) => a - b)).toEqual([
      7, 9, 118, 119, 326, 412, 509, 1281, 1295, 1572, 2520,
    ]);

    const applied = applyDec24Continuation(base, { includeWarmup: true });
    expect(applied.dayScheduleOverrides?.[6]).toBe("2026-12-24");
    expect(applied.dayScheduleOverrides?.[75]).toBe("2027-03-03");
    // Partial Day 1 task preserved on original date; Day 6 tasks not marked completed
    expect(applied.taskStates[day1Tasks[0].id].status).toBe("completed");
    expect(applied.taskStates[day1Tasks[0].id].assignedDate).toBe("2026-11-28");
    const day6Seed = ALL_TASKS.find((t) => t.currentDayNumber === 6)!;
    expect(applied.taskStates[day6Seed.id].status).toBe("pending");
    expect(applied.taskStates[day6Seed.id].assignedDate).toBe("2026-12-24");

    // Sharpener DS synchronized with missed dates and shifted end date (24 Dec is Thu -> active slot; 10 Dec -> missed 0m)
    const missedSet = new Set((applied.missedDays ?? []).map((m) => m.date));
    expect(
      getSharpenerPlannedForDate(
        "2026-12-10",
        applied.settings.sharpenerSchedule,
        0,
        "2027-03-03",
        missedSet
      ).plannedMinutes
    ).toBe(0);
    expect(
      getSharpenerPlannedForDate(
        "2026-12-24",
        applied.settings.sharpenerSchedule,
        7,
        "2027-03-03",
        missedSet
      ).plannedMinutes
    ).toBe(90);

    // Zero duplicate revision entries even if called twice
    const reapplied = applyDec24Continuation(applied, { includeWarmup: true });
    const revIds = reapplied.revisionEvents.map((e) => e.id);
    expect(new Set(revIds).size).toBe(revIds.length);
    const lc7Events = reapplied.revisionEvents.filter((e) => e.leetcodeNumber === 7);
    expect(lc7Events.length).toBe(1);
    expect(lc7Events[0].dueDate).toBe(DEC24_WARMUP_DATE);

    // Reviewing #7 with "needed_ai" NEVER grants independent mastery; "solved_independently" once schedules R2 (+3d = Dec 27) without premature mastery
    const ev7 = lc7Events[0];
    const evalAi = evaluateProblemMastery(
      [
        {
          id: "rev-ai",
          leetcodeNumber: 7,
          attemptDate: DEC24_WARMUP_DATE,
          createdAt: new Date().toISOString(),
          result: "accepted",
          assistanceLevel: "ai_assisted",
          timeSpentMinutes: 20,
          notes: "",
          isRevisionAttempt: true,
        },
      ],
      true
    );
    expect(evalAi.status).toBe("ai_assisted");

    const afterAi = applyRevisionOutcomeToEvents(reapplied.revisionEvents, {
      eventId: ev7.id,
      reviewDateIso: DEC24_WARMUP_DATE,
      outcome: "needed_ai",
      notes: "Needed AI recap",
      intervals: DEFAULT_REVISION_SETTINGS.intervals,
      isNowMastered: evalAi.status === "independently_mastered",
      nowIso: new Date().toISOString(),
    });
    expect(afterAi.nextScheduledDueDate).toBe("2026-12-25");

    const evalInd1 = evaluateProblemMastery(
      [
        {
          id: "rev-ind1",
          leetcodeNumber: 7,
          attemptDate: DEC24_WARMUP_DATE,
          createdAt: new Date().toISOString(),
          result: "accepted",
          assistanceLevel: "none",
          timeSpentMinutes: 15,
          notes: "",
          isRevisionAttempt: true,
        },
      ],
      true
    );
    expect(evalInd1.status).not.toBe("independently_mastered");

    const afterInd = applyRevisionOutcomeToEvents(reapplied.revisionEvents, {
      eventId: ev7.id,
      reviewDateIso: DEC24_WARMUP_DATE,
      outcome: "solved_independently",
      notes: "Solved independently on 24 Dec",
      intervals: DEFAULT_REVISION_SETTINGS.intervals,
      isNowMastered: false,
      nowIso: new Date().toISOString(),
    });
    const nextR2 = afterInd.events.find((e) => e.leetcodeNumber === 7 && e.status === "pending");
    expect(nextR2?.revisionNumber).toBe(2);
    expect(nextR2?.dueDate).toBe("2026-12-27");

    // Undo restores prior schedule and revision due dates identically
    const undone = undoLatestScheduleAdjustment(applied);
    expect(undone.missedDays?.length ?? 0).toBe(0);
    expect(undone.dayScheduleOverrides?.[6] ?? ALL_DAYS[5].date).toBe("2026-12-10");
    expect(undone.dayScheduleOverrides?.[75] ?? ALL_DAYS[74].date).toBe("2027-02-17");
    expect(undone.revisionEvents.find((e) => e.leetcodeNumber === 7)?.dueDate).toBe("2026-12-10");
    expect(undone.problemStates[7].scheduledRevisionDate).toBe("2026-12-10");
  });
});
