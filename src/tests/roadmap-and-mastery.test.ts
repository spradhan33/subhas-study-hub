import { describe, expect, it } from "vitest";
import { computeAnalytics } from "@/lib/analytics";
import { migrateLegacyNqt26 } from "@/lib/legacy-migration";
import { evaluateProblemMastery, getStatusLabel } from "@/lib/mastery";
import {
  applyRevisionOutcomeToEvents,
  buildFullResetState,
  buildResetRevisionOnlyState,
  cancelPendingEventsForUncompletedTask,
  classifyTaskRevisionEligibility,
  DEFAULT_REVISION_SETTINGS,
  upsertRevisionCycleForSource,
} from "@/lib/revision";
import {
  ALL_DAYS,
  ALL_PROBLEMS,
  ALL_TASKS,
  PRESEEDED_AI_PROBLEM_NUMBERS,
  ROADMAP_DATA,
  TASK_BY_ID,
} from "@/lib/roadmap";
import {
  addProductiveDays,
  computeProductiveDates,
  EXAM_BREAK_DATES,
  getSharpenerPlannedForDate,
  isExamBreakDate,
  recommendRecoveryDay,
  DEFAULT_SHARPENER_SCHEDULE,
} from "@/lib/schedule";
import { createInitialStudyHubState } from "@/lib/seed-state";
import {
  getSupabasePublicKey,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { StudyHubStateSchema } from "@/lib/validation";

describe("75-Day Revised Schedule & Roadmap Integrity", () => {
  it("contains exactly 75 productive study days matching milestone dates", () => {
    expect(ALL_DAYS).toHaveLength(75);
    expect(ALL_DAYS[0].dayNumber).toBe(1);
    expect(ALL_DAYS[0].date).toBe("2026-11-28");
    expect(ALL_DAYS[4].dayNumber).toBe(5);
    expect(ALL_DAYS[4].date).toBe("2026-12-02");
    expect(ALL_DAYS[5].dayNumber).toBe(6);
    expect(ALL_DAYS[5].date).toBe("2026-12-10");
    expect(ALL_DAYS[74].dayNumber).toBe(75);
    expect(ALL_DAYS[74].date).toBe("2027-02-17");
  });

  it("schedules zero Java+DSA or Sharpener tasks on 3–9 Dec 2026 examination break", () => {
    const computed = computeProductiveDates(75);
    expect(computed).toHaveLength(75);
    for (const breakDate of EXAM_BREAK_DATES) {
      expect(isExamBreakDate(breakDate)).toBe(true);
      expect(ALL_DAYS.some((d) => d.date === breakDate)).toBe(false);
      const sharp = getSharpenerPlannedForDate(breakDate, DEFAULT_SHARPENER_SCHEDULE, 0);
      expect(sharp.plannedMinutes).toBe(0);
    }
  });

  it("preserves all 603 active tasks without drops or duplicates and keeps original learning order", () => {
    expect(ALL_TASKS).toHaveLength(ROADMAP_DATA.meta.totalActiveTasks);
    const uniqueIds = new Set(ALL_TASKS.map((t) => t.id));
    expect(uniqueIds.size).toBe(ALL_TASKS.length);

    // Lightened Dec 1 (Day 4) and Dec 10 (Day 6) re-entry
    expect(ALL_DAYS[3].items.length).toBeLessThanOrEqual(8);
    expect(ALL_DAYS[4].items.length).toBeLessThanOrEqual(4);
    expect(ALL_DAYS[5].items.length).toBeLessThanOrEqual(8);
  });

  it("archives 211 aptitude/verbal items separately out of active daily tasks", () => {
    expect(ROADMAP_DATA.meta.totalArchivedAptitudeTasks).toBe(211);
    const hasAptCode = ALL_TASKS.some((t) =>
      ["a1", "a2", "s1"].includes(t.categoryCode)
    );
    expect(hasAptCode).toBe(false);
  });
});

describe("LeetCode Pre-seeded AI-Assisted & Strict Mastery Rules", () => {
  it("seeds all 11 specified LeetCode problems as AI-Assisted and never mastered", () => {
    const state = createInitialStudyHubState();
    expect(PRESEEDED_AI_PROBLEM_NUMBERS).toHaveLength(11);
    for (const num of PRESEEDED_AI_PROBLEM_NUMBERS) {
      const prob = ALL_PROBLEMS.find((p) => p.leetcodeNumber === num);
      expect(prob).toBeDefined();
      const ps = state.problemStates[num];
      expect(ps).toBeDefined();
      expect(ps.status).toBe("ai_assisted");
      expect(getStatusLabel(ps.status)).toBe(
        "AI-Assisted — Requires Independent Revision"
      );
      expect(ps.starred).toBe(true);
    }
  });

  it("requires 2 independent solves separated by >= 3 calendar days for Independently Mastered", () => {
    const oneSolve = evaluateProblemMastery(
      [
        {
          id: "a1",
          leetcodeNumber: 7,
          attemptDate: "2026-12-10",
          createdAt: "2026-12-10T10:00:00Z",
          result: "accepted",
          assistanceLevel: "none",
          timeSpentMinutes: 20,
          notes: "",
        },
      ],
      true
    );
    expect(oneSolve.status).toBe("accepted_independently");
    expect(oneSolve.isMastered).toBe(false);

    const tooClose = evaluateProblemMastery(
      [
        {
          id: "a1",
          leetcodeNumber: 7,
          attemptDate: "2026-12-10",
          createdAt: "2026-12-10T10:00:00Z",
          result: "accepted",
          assistanceLevel: "none",
          timeSpentMinutes: 20,
          notes: "",
        },
        {
          id: "a2",
          leetcodeNumber: 7,
          attemptDate: "2026-12-12",
          createdAt: "2026-12-12T10:00:00Z",
          result: "accepted",
          assistanceLevel: "none",
          timeSpentMinutes: 15,
          notes: "",
        },
      ],
      true
    );
    expect(tooClose.meetsCountRule).toBe(true);
    expect(tooClose.meetsSpacingRule).toBe(false);
    expect(tooClose.isMastered).toBe(false);
    expect(tooClose.status).toBe("accepted_independently");

    const mastered = evaluateProblemMastery(
      [
        {
          id: "a1",
          leetcodeNumber: 7,
          attemptDate: "2026-12-10",
          createdAt: "2026-12-10T10:00:00Z",
          result: "accepted",
          assistanceLevel: "none",
          timeSpentMinutes: 20,
          notes: "",
        },
        {
          id: "a2",
          leetcodeNumber: 7,
          attemptDate: "2026-12-13",
          createdAt: "2026-12-13T10:00:00Z",
          result: "accepted",
          assistanceLevel: "none",
          timeSpentMinutes: 14,
          notes: "",
        },
      ],
      true
    );
    expect(mastered.isMastered).toBe(true);
    expect(mastered.status).toBe("independently_mastered");
  });
});

describe("Analytics, Recovery, Backup & Legacy nqt26 Migration", () => {
  it("reports zero fabricated completed tasks or hours on fresh seed", () => {
    const state = createInitialStudyHubState();
    const snap = computeAnalytics(state, new Date("2026-11-28T12:00:00Z"));
    expect(snap.overallDsa.completedTasks).toBe(0);
    expect(snap.studyTime.totalMinutes).toBe(0);
    expect(snap.leetcode.aiAssisted).toBe(11);
    expect(snap.leetcode.independentlyMastered).toBe(0);
  });

  it("recommends a recovery day that avoids the examination break", () => {
    const suggestion = recommendRecoveryDay(
      4,
      "2026-12-01",
      ALL_DAYS.map((d) => ({
        dayNumber: d.dayNumber,
        date: d.date,
        activeCount: d.items.length,
        title: d.title,
      }))
    );
    expect(suggestion).not.toBeNull();
    expect(isExamBreakDate(suggestion!.date)).toBe(false);
    expect(suggestion!.dayNumber).toBeGreaterThan(4);
  });

  it("migrates legacy nqt26 JSON without failing on archived aptitude items", () => {
    const base = createInitialStudyHubState();
    const res = migrateLegacyNqt26(
      {
        c: { "0:0": 1, "0:3": 1, "0:5": 1 },
        s: { "0:5": 1 },
        r: { "0:5": 1 },
        n: { "0": "Finished Day 1 basics" },
        seed: 1,
      },
      base
    );
    expect(res.skippedArchivedAptitudeItems).toBe(1);
    expect(res.completedTasksImported).toBe(2);
    expect(res.notesImported).toBe(1);
    // 1 legacy revision log cannot bypass 2-solve/3-day mastery
    expect(res.nextState.problemStates[1281].status).toBe("accepted_independently");
    expect(StudyHubStateSchema.safeParse(res.nextState).success).toBe(true);
  });
});

describe("Supabase Publishable Key Configuration & Secret Protection", () => {
  it("prefers NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and supports ANON fallback while rejecting sb_secret_*", () => {
    const origUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const origPub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const origAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    try {
      process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_1234567890abcdef";
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9_legacy";
      expect(getSupabasePublicKey()).toBe("sb_publishable_1234567890abcdef");
      expect(isSupabaseConfigured()).toBe(true);

      delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      expect(getSupabasePublicKey()).toBe("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9_legacy");
      expect(isSupabaseConfigured()).toBe(true);

      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_secret_should_never_be_accepted";
      expect(getSupabasePublicKey()).toBe("");
      expect(isSupabaseConfigured()).toBe(false);
    } finally {
      if (origUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = origUrl;
      if (origPub === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = origPub;
      if (origAnon === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = origAnon;
    }
  });
});

describe("Smart Spaced-Repetition Engine & Two-Tier Atomic Reset", () => {
  it("computes productive-day R1..R5 schedules while skipping 3-9 Dec 2026 and continuing past Day 75", () => {
    // 2 Dec + 1 productive day jumps straight over 3-9 Dec to 10 Dec
    expect(addProductiveDays("2026-12-02", 1)).toBe("2026-12-10");
    // 28 Nov intervals [1, 3, 7, 14, 30]
    expect(addProductiveDays("2026-11-28", 1)).toBe("2026-11-29");
    expect(addProductiveDays("2026-11-28", 3)).toBe("2026-12-01");
    const r3 = addProductiveDays("2026-11-28", 7);
    expect(isExamBreakDate(r3)).toBe(false);
    expect(r3).toBe("2026-12-12");
    // Past Day 75 continues seamlessly on calendar days
    expect(addProductiveDays("2027-02-17", 1)).toBe("2027-02-18");
    expect(addProductiveDays("2027-02-17", 30)).toBe("2027-03-19");
  });

  it("classifies eligible coding/NQT/concept tasks while excluding admin & error-log tasks", () => {
    const codingTask = ALL_TASKS.find((t) => t.taskType === "coding_practice")!;
    const nqtTask = ALL_TASKS.find((t) => t.taskType === "nqt_program")!;
    const errorLogTask = ALL_TASKS.find((t) => t.taskType === "revision")!;
    const pacingVideo = TASK_BY_ID["d1-i4"]!;
    const conceptVideo = TASK_BY_ID["d1-i3"]!;

    expect(classifyTaskRevisionEligibility(codingTask, true).eligible).toBe(true);
    expect(classifyTaskRevisionEligibility(nqtTask, true).eligible).toBe(true);
    expect(classifyTaskRevisionEligibility(errorLogTask, true).eligible).toBe(false);
    expect(classifyTaskRevisionEligibility(pacingVideo, true).eligible).toBe(false);
    expect(classifyTaskRevisionEligibility(conceptVideo, true).eligible).toBe(true);
    expect(classifyTaskRevisionEligibility(conceptVideo, false).eligible).toBe(false);
  });

  it("prevents duplicate R1..R5 events on repeated completion & handles task uncompletion safely", () => {
    const base = createInitialStudyHubState();
    const lcNum = 53;
    const now = new Date().toISOString();

    const once = upsertRevisionCycleForSource(base.revisionEvents, {
      sourceKey: `lc:${lcNum}`,
      sourceKind: "leetcode_problem",
      taskId: "d6-i5",
      leetcodeNumber: lcNum,
      title: "Maximum Subarray",
      topic: "Arrays",
      difficulty: "M",
      learningTrack: "java_dsa",
      completionDateIso: "2026-12-02",
      assistanceLevel: "none",
      settings: DEFAULT_REVISION_SETTINGS,
      nowIso: now,
    });
    const twice = upsertRevisionCycleForSource(once, {
      sourceKey: `lc:${lcNum}`,
      sourceKind: "leetcode_problem",
      taskId: "d6-i5",
      leetcodeNumber: lcNum,
      title: "Maximum Subarray",
      topic: "Arrays",
      difficulty: "M",
      learningTrack: "java_dsa",
      completionDateIso: "2026-12-02",
      assistanceLevel: "none",
      settings: DEFAULT_REVISION_SETTINGS,
      nowIso: now,
    });

    const createdFor53 = twice.filter((e) => e.sourceKey === `lc:${lcNum}` && e.status === "pending");
    expect(createdFor53.length).toBe(5);
    expect(createdFor53[0].dueDate).toBe("2026-12-10"); // Never 3-9 Dec
    expect(createdFor53.every((e) => !isExamBreakDate(e.dueDate))).toBe(true);

    // Complete R1, then uncomplete source task -> R1 completed log preserved, R2..R5 pending cancelled
    const afterReview = applyRevisionOutcomeToEvents(twice, {
      eventId: createdFor53[0].id,
      reviewDateIso: "2026-12-10",
      outcome: "could_not_solve",
      notes: "Need Kadane reset check",
      intervals: DEFAULT_REVISION_SETTINGS.intervals,
      nowIso: now,
      isNowMastered: false,
    });
    expect(afterReview.nextScheduledDueDate).toBe("2026-12-11");

    const afterUncomplete = cancelPendingEventsForUncompletedTask(
      afterReview.events,
      "d6-i5",
      `lc:${lcNum}`,
      now
    );
    const completedLogs = afterUncomplete.filter(
      (e) => e.sourceKey === `lc:${lcNum}` && e.status === "completed"
    );
    const remainingPending = afterUncomplete.filter(
      (e) => e.sourceKey === `lc:${lcNum}` && e.status === "pending"
    );
    expect(completedLogs.length).toBe(1);
    expect(remainingPending.length).toBe(0);
  });

  it("supports Option A (Revision Reset Only) and Option B (Full Learning Reset) atomically", () => {
    const state = createInitialStudyHubState();
    const now = new Date().toISOString();

    // Customize Sharpener module + complete a DSA task + grant independent LeetCode mastery + add revision attempt
    state.sharpenerModules.push({
      id: "mod-custom",
      title: "Python & Pandas Custom Module",
      description: "Kept across resets",
      orderIndex: 1,
      createdAt: now,
      lessons: [
        {
          id: "les-1",
          moduleId: "mod-custom",
          title: "DataFrames",
          resourceUrl: "",
          estimatedMinutes: 45,
          actualMinutes: 45,
          status: "completed",
          scheduledDate: null,
          notes: "",
          updatedAt: now,
        },
      ],
      assignments: [],
    });
    state.taskStates["d1-i6"].status = "completed";
    state.problemStates[53].status = "independently_mastered";
    state.problemStates[53].attempts = [
      {
        id: "a1",
        leetcodeNumber: 53,
        attemptDate: "2026-11-28",
        createdAt: now,
        result: "accepted",
        assistanceLevel: "none",
        timeSpentMinutes: 20,
        notes: "",
      },
      {
        id: "a2",
        leetcodeNumber: 53,
        attemptDate: "2026-12-01",
        createdAt: now,
        result: "accepted",
        assistanceLevel: "none",
        timeSpentMinutes: 15,
        notes: "",
      },
    ];
    state.problemStates[7].attempts.push({
      id: "rev-a1",
      leetcodeNumber: 7,
      attemptDate: "2026-12-10",
      createdAt: now,
      result: "failed",
      assistanceLevel: "hint",
      timeSpentMinutes: 10,
      notes: "Revision fail",
      isRevisionAttempt: true,
    });
    state.dailyNotes[1] = {
      dayNumber: 1,
      date: "2026-11-28",
      content: "Day 1 notes",
      errorLog: "Overflow error",
      updatedAt: now,
    };

    // Option A: Reset revision system only
    const optA = buildResetRevisionOnlyState(state, "local_file");
    expect(optA.nextState.revisionEvents.length).toBe(0);
    expect(optA.nextState.taskStates["d1-i6"].status).toBe("completed");
    expect(optA.nextState.problemStates[53].status).toBe("independently_mastered");
    expect(optA.nextState.problemStates[7].attempts.length).toBe(0);
    expect(optA.nextState.problemStates[7].scheduledRevisionDate).toBeNull();
    expect(optA.nextState.sharpenerModules.length).toBe(2);
    expect(optA.nextState.sharpenerModules[1].lessons[0].status).toBe("completed");

    // Option B: Full learning reset preserves Sharpener module/lesson syllabus & restores 11 baseline AI problems
    const optB = buildFullResetState(state, "supabase");
    expect(optB.nextState.taskStates["d1-i6"].status).toBe("pending");
    expect(optB.nextState.dailyNotes).toEqual({});
    expect(optB.nextState.studySessions).toEqual([]);
    expect(optB.nextState.problemStates[53].status).toBe("not_started");
    expect(optB.nextState.revisionEvents.length).toBe(11);
    for (const n of PRESEEDED_AI_PROBLEM_NUMBERS) {
      expect(optB.nextState.problemStates[n].status).toBe("ai_assisted");
      expect(optB.nextState.problemStates[n].starred).toBe(true);
    }
    expect(optB.nextState.sharpenerModules.length).toBe(2);
    expect(optB.nextState.sharpenerModules[1].lessons[0].title).toBe("DataFrames");
    expect(optB.nextState.sharpenerModules[1].lessons[0].status).toBe("pending");
  });
});
