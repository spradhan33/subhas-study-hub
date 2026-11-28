import { ALL_DAYS, ALL_TASKS } from "@/lib/roadmap";
import { evaluateProblemMastery } from "@/lib/mastery";
import { LegacyNqt26Schema } from "@/lib/validation";
import type { StudyHubState } from "@/types";

export interface LegacyMigrationResult {
  completedTasksImported: number;
  notesImported: number;
  starredProblemsImported: number;
  revisedProblemsImported: number;
  skippedArchivedAptitudeItems: number;
  nextState: StudyHubState;
}

/**
 * Migrates an exported JSON object from the original HTML file's `localStorage['nqt26']`.
 * Key format in nqt26:
 *   c: { "dayIdx:itemIdx": 1 }  (0-based dayIdx, 0-based originalItemIndex)
 *   s: { "dayIdx:itemIdx": 1 }  (starred for revision)
 *   r: { "dayIdx:itemIdx": 1 }  (ticked in old Revision tab -> logged as an independent revision note/attempt, still respecting 2x3d mastery rule!)
 *   n: { "dayIdx": "note text" }
 */
export function migrateLegacyNqt26(
  rawJson: unknown,
  currentState: StudyHubState
): LegacyMigrationResult {
  const parsed = LegacyNqt26Schema.parse(rawJson);
  const now = new Date().toISOString();

  const nextState: StudyHubState = structuredClone(currentState);
  nextState.updatedAt = now;

  // Map (originalDayNumber, originalItemIndex) -> taskSeed
  const taskByOrigCoords = new Map<string, (typeof ALL_TASKS)[number]>();
  for (const t of ALL_TASKS) {
    taskByOrigCoords.set(`${t.originalDayNumber - 1}:${t.originalItemIndex}`, t);
  }

  let completedTasksImported = 0;
  let skippedArchivedAptitudeItems = 0;
  let starredProblemsImported = 0;
  let revisedProblemsImported = 0;
  let notesImported = 0;

  if (parsed.c) {
    for (const [key, val] of Object.entries(parsed.c)) {
      if (!val) continue;
      const task = taskByOrigCoords.get(key);
      if (!task) {
        skippedArchivedAptitudeItems++;
        continue;
      }
      const existing = nextState.taskStates[task.id];
      if (existing) {
        existing.status = "completed";
        existing.updatedAt = now;
        completedTasksImported++;
      }
    }
  }

  if (parsed.s) {
    for (const [key, val] of Object.entries(parsed.s)) {
      if (!val) continue;
      const task = taskByOrigCoords.get(key);
      if (!task || task.leetcodeNumbers.length === 0) continue;
      for (const lcNum of task.leetcodeNumbers) {
        const ps = nextState.problemStates[lcNum];
        if (ps) {
          ps.starred = true;
          if (ps.status === "not_started") {
            ps.status = "needs_revision";
          }
          starredProblemsImported++;
        }
      }
    }
  }

  // Note: old `r` checkbox cannot bypass the 2-solve-3-day mastery rule; we log one legacy independent revision attempt
  if (parsed.r) {
    const todayIso = now.slice(0, 10);
    for (const [key, val] of Object.entries(parsed.r)) {
      if (!val) continue;
      const task = taskByOrigCoords.get(key);
      if (!task || task.leetcodeNumbers.length === 0) continue;
      for (const lcNum of task.leetcodeNumbers) {
        const ps = nextState.problemStates[lcNum];
        if (!ps) continue;
        const alreadyMigrated = ps.attempts.some((a) => a.id.startsWith("legacy-nqt26-"));
        if (!alreadyMigrated) {
          ps.attempts.push({
            id: `legacy-nqt26-${lcNum}`,
            leetcodeNumber: lcNum,
            attemptDate: todayIso,
            createdAt: now,
            result: "accepted",
            assistanceLevel: "none",
            timeSpentMinutes: 20,
            notes: "Imported from legacy nqt26 revision check",
          });
          const evalRes = evaluateProblemMastery(
            ps.attempts,
            ps.status === "ai_assisted"
          );
          ps.status = evalRes.status;
          ps.lastAttemptDate = todayIso;
          revisedProblemsImported++;
        }
      }
    }
  }

  if (parsed.n) {
    for (const [dayIdxStr, content] of Object.entries(parsed.n)) {
      const dayNum = Number(dayIdxStr) + 1;
      const day = ALL_DAYS.find((d) => d.dayNumber === dayNum);
      if (!day || !content?.trim()) continue;
      const existing = nextState.dailyNotes[dayNum];
      nextState.dailyNotes[dayNum] = {
        dayNumber: dayNum,
        date: day.date,
        content: existing?.content ? `${existing.content}\n\n[Imported]\n${content}` : content,
        errorLog: existing?.errorLog ?? "",
        updatedAt: now,
      };
      notesImported++;
    }
  }

  return {
    completedTasksImported,
    notesImported,
    starredProblemsImported,
    revisedProblemsImported,
    skippedArchivedAptitudeItems,
    nextState,
  };
}
