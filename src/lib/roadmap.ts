import roadmapJson from "@/data/roadmap-seed.json";
import archivedAptitudeJson from "@/data/archived-aptitude.json";
import type {
  LeetCodeProblemSeed,
  ProductiveDaySeed,
  RoadmapSeedDataset,
  RoadmapTaskSeed,
  StudyPhase,
} from "@/types";

export const ROADMAP_DATA = roadmapJson as unknown as RoadmapSeedDataset;

export interface ArchivedAptitudeDay {
  originalDayNumber: number;
  originalDate: string;
  revisedDate: string;
  aptTopic: string;
  items: {
    originalDayNumber: number;
    originalDate: string;
    originalItemIndex: number;
    categoryCode: string;
    text: string;
  }[];
}

export const ARCHIVED_APTITUDE = archivedAptitudeJson as ArchivedAptitudeDay[];

export const ALL_PHASES: StudyPhase[] = ROADMAP_DATA.phases;
export const ALL_DAYS: ProductiveDaySeed[] = ROADMAP_DATA.days;
export const ALL_PROBLEMS: LeetCodeProblemSeed[] = ROADMAP_DATA.problems;

export const ALL_TASKS: RoadmapTaskSeed[] = ALL_DAYS.flatMap((d) => d.items);

export const TASK_BY_ID: Record<string, RoadmapTaskSeed> = Object.fromEntries(
  ALL_TASKS.map((t) => [t.id, t])
);

export const PROBLEM_BY_NUMBER: Record<number, LeetCodeProblemSeed> = Object.fromEntries(
  ALL_PROBLEMS.map((p) => [p.leetcodeNumber, p])
);

export const PRESEEDED_AI_PROBLEM_NUMBERS = [
  7, 9, 1281, 2520, 412, 509, 326, 118, 119, 1572, 1295,
] as const;

export function getDayByNumber(dayNumber: number): ProductiveDaySeed | undefined {
  return ALL_DAYS.find((d) => d.dayNumber === dayNumber);
}

export function getDayByDate(isoDate: string): ProductiveDaySeed | undefined {
  return ALL_DAYS.find((d) => d.date === isoDate);
}

/**
 * Resolves the active productive day index (1..75) for a given logical date:
 * - Before Day 1 (2026-11-28) -> Day 1
 * - During 3–9 Dec exam break -> next upcoming productive day (Day 6, 2026-12-10)
 * - After Day 75 (2027-02-17) -> Day 75
 */
export function resolveCurrentDayNumber(
  logicalIso: string,
  effectiveDayDates?: Record<number, string>
): number {
  const days = ALL_DAYS.map((d) => ({
    dayNumber: d.dayNumber,
    date: effectiveDayDates?.[d.dayNumber] ?? d.date,
  }));
  const exact = days.find((d) => d.date === logicalIso);
  if (exact) return exact.dayNumber;
  if (logicalIso < days[0].date) return 1;
  if (logicalIso > days[days.length - 1].date) return days.length;
  const next = days.find((d) => d.date > logicalIso);
  return next ? next.dayNumber : 1;
}
