import { describe, expect, it } from "vitest";
import { computeAnalytics } from "@/lib/analytics";
import {
  applyMarkDaysAsMissed,
  applyRestartSchedule,
  previewMarkDaysAsMissed,
  previewRestartSchedule,
  undoLatestScheduleAdjustment,
} from "@/lib/reschedule";
import { ALL_DAYS, ALL_TASKS } from "@/lib/roadmap";
import { isExamBreakDate } from "@/lib/schedule";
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
});
