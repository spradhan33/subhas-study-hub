import { daysBetweenIso } from "@/lib/schedule";
import type {
  LeetCodeProblemState,
  LeetCodeStatus,
  ProblemAttempt,
} from "@/types";

export interface MasteryEvaluation {
  status: LeetCodeStatus;
  independentSuccessCount: number;
  spanDaysBetweenFirstAndLatest: number;
  meetsCountRule: boolean; // >= 2 successful independent solves
  meetsSpacingRule: boolean; // >= 3 calendar days between independent solves
  isMastered: boolean;
  nextMilestoneText: string;
}

/**
 * Enforces Subha's strict mastery rule:
 * A problem becomes `independently_mastered` ONLY when BOTH hold:
 *   1) At least 2 successful (`accepted`) independent (`assistanceLevel === "none"`) solves.
 *   2) At least 3 calendar days separating two qualifying independent solves.
 * Never allows a manual checkbox override to bypass these rules.
 */
export function evaluateProblemMastery(
  attempts: ProblemAttempt[],
  isPreseededAiAssisted: boolean,
  explicitNeedsRevision = false
): MasteryEvaluation {
  if (attempts.length === 0) {
    if (isPreseededAiAssisted) {
      return {
        status: "ai_assisted",
        independentSuccessCount: 0,
        spanDaysBetweenFirstAndLatest: 0,
        meetsCountRule: false,
        meetsSpacingRule: false,
        isMastered: false,
        nextMilestoneText: "Requires 2 independent solves ≥ 3 days apart",
      };
    }
    return {
      status: "not_started",
      independentSuccessCount: 0,
      spanDaysBetweenFirstAndLatest: 0,
      meetsCountRule: false,
      meetsSpacingRule: false,
      isMastered: false,
      nextMilestoneText: "Not yet attempted",
    };
  }

  const independentAccepted = attempts
    .filter((a) => a.result === "accepted" && a.assistanceLevel === "none")
    .sort((a, b) => a.attemptDate.localeCompare(b.attemptDate));

  const count = independentAccepted.length;
  const span =
    count >= 2
      ? daysBetweenIso(
          independentAccepted[0].attemptDate,
          independentAccepted[count - 1].attemptDate
        )
      : 0;

  const meetsCountRule = count >= 2;
  const meetsSpacingRule = span >= 3;
  const isMastered = meetsCountRule && meetsSpacingRule;

  // Latest attempt determines non-mastered status
  const sortedAll = [...attempts].sort(
    (a, b) =>
      a.attemptDate.localeCompare(b.attemptDate) ||
      a.createdAt.localeCompare(b.createdAt)
  );
  const latest = sortedAll[sortedAll.length - 1];

  let status: LeetCodeStatus;
  if (isMastered) {
    status = "independently_mastered";
  } else if (explicitNeedsRevision || latest.result === "failed") {
    status = "needs_revision";
  } else if (latest.assistanceLevel === "ai_assisted") {
    status = "ai_assisted";
  } else if (latest.result === "accepted" && latest.assistanceLevel === "none") {
    status = "accepted_independently";
  } else if (latest.assistanceLevel === "hint" || latest.assistanceLevel === "solution_viewed") {
    status = "needs_revision";
  } else {
    status = "attempted";
  }

  let nextMilestoneText = "";
  if (isMastered) {
    nextMilestoneText = `Mastered (${count} independent solves across ${span}d)`;
  } else if (count === 1) {
    nextMilestoneText = `1/2 independent solves done — re-solve independently ≥ 3 days after ${independentAccepted[0].attemptDate}`;
  } else if (count >= 2 && !meetsSpacingRule) {
    nextMilestoneText = `${count} independent solves logged, but only ${span}d apart (need ≥ 3 calendar days apart)`;
  } else if (status === "ai_assisted") {
    nextMilestoneText = "AI-Assisted — Requires Independent Revision (2 solves ≥ 3 days apart)";
  } else {
    nextMilestoneText = "Solve independently without AI/hints to begin mastery cycle";
  }

  return {
    status,
    independentSuccessCount: count,
    spanDaysBetweenFirstAndLatest: span,
    meetsCountRule,
    meetsSpacingRule,
    isMastered,
    nextMilestoneText,
  };
}

export function getStatusLabel(status: LeetCodeStatus): string {
  switch (status) {
    case "not_started":
      return "Not Started";
    case "attempted":
      return "Attempted";
    case "ai_assisted":
      return "AI-Assisted — Requires Independent Revision";
    case "accepted_independently":
      return "Accepted Independently";
    case "independently_mastered":
      return "Independently Mastered";
    case "needs_revision":
      return "Needs Revision";
  }
}

export function getShortStatusLabel(status: LeetCodeStatus): string {
  switch (status) {
    case "not_started":
      return "Not Started";
    case "attempted":
      return "Attempted";
    case "ai_assisted":
      return "AI-Assisted";
    case "accepted_independently":
      return "Accepted (1x)";
    case "independently_mastered":
      return "Mastered";
    case "needs_revision":
      return "Needs Revision";
  }
}

export function requiresRevision(state: LeetCodeProblemState): boolean {
  return (
    state.starred ||
    state.status === "ai_assisted" ||
    state.status === "needs_revision" ||
    state.status === "accepted_independently"
  );
}
