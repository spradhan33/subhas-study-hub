import type { UserSettings } from "@/types";

export const EXAM_BREAK_DATES = [
  "2026-12-03",
  "2026-12-04",
  "2026-12-05",
  "2026-12-06",
  "2026-12-07",
  "2026-12-08",
  "2026-12-09",
] as const;

export const EXAM_BREAK_LABEL = "COLLEGE EXAMINATION BREAK — NO STUDY ACTIVITIES";
export const ROADMAP_START_DATE = "2026-11-28";
export const ROADMAP_END_DATE = "2027-02-17";

const BREAK_SET = new Set<string>(EXAM_BREAK_DATES);

export function isExamBreakDate(isoDate: string): boolean {
  return BREAK_SET.has(isoDate);
}

/**
 * Programmatically computes the 75 productive study calendar dates starting 28 Nov 2026,
 * skipping the 7-day college examination break (3–9 Dec 2026), ending on 17 Feb 2027.
 */
export function computeProductiveDates(totalDays = 75): string[] {
  const dates: string[] = [];
  const cursor = new Date(`${ROADMAP_START_DATE}T00:00:00Z`);
  while (dates.length < totalDays) {
    const iso = cursor.toISOString().slice(0, 10);
    if (!isExamBreakDate(iso)) {
      dates.push(iso);
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export const STUDY_TIMEZONE = "Asia/Kolkata";

const IST_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: STUDY_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Returns the logical study date YYYY-MM-DD in Asia/Kolkata using the user's rollover hour (default 4 AM).
 * Before 4:00 AM IST, the logical study day still belongs to the previous calendar day.
 */
export function getLogicalTodayIso(rolloverHour = 4, now = new Date()): string {
  const shifted = new Date(now.getTime() - rolloverHour * 3600 * 1000);
  return IST_DATE_FORMATTER.format(shifted);
}

/**
 * Adds a signed number of calendar days to a YYYY-MM-DD string using UTC-noon arithmetic.
 */
export function addCalendarDaysIso(isoDate: string, days: number): string {
  const dt = new Date(`${isoDate}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/**
 * Normalizes any calendar date outside the 3-9 Dec 2026 college examination break.
 */
export function nextValidProductiveDate(
  isoDate: string,
  blockedDates?: ReadonlySet<string>
): string {
  let cursor = isoDate;
  while (isExamBreakDate(cursor) || Boolean(blockedDates?.has(cursor))) {
    cursor = addCalendarDaysIso(cursor, 1);
  }
  return cursor;
}

/**
 * Advances `productiveOffset` productive study days after `baseIso`:
 * - Never lands inside the 3-9 Dec 2026 examination break or recorded missed dates.
 * - Counts valid calendar study dates both inside Days 1-75 and continuously beyond Day 75.
 */
export function addProductiveDays(
  baseIso: string,
  productiveOffset: number,
  blockedDates?: ReadonlySet<string>
): string {
  const steps = Math.max(0, Math.round(productiveOffset));
  let cursor = baseIso;
  if (steps === 0) {
    return nextValidProductiveDate(cursor, blockedDates);
  }
  let remaining = steps;
  while (remaining > 0) {
    cursor = addCalendarDaysIso(cursor, 1);
    if (!isExamBreakDate(cursor) && !blockedDates?.has(cursor)) {
      remaining--;
    }
  }
  return cursor;
}

export function formatReadableDate(
  isoDate: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }
): string {
  const dt = new Date(`${isoDate}T12:00:00Z`);
  return dt.toLocaleDateString("en-IN", { ...options, timeZone: "UTC" });
}

export function daysBetweenIso(earlierIso: string, laterIso: string): number {
  const a = Date.parse(`${earlierIso}T00:00:00Z`);
  const b = Date.parse(`${laterIso}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

export function getWeekdayKey(isoDate: string): string {
  const dt = new Date(`${isoDate}T12:00:00Z`);
  const idx = dt.getUTCDay(); // 0=Sun..6=Sat
  const keys = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  return keys[idx];
}

export const DEFAULT_SHARPENER_SCHEDULE: UserSettings["sharpenerSchedule"] = {
  mon: { label: "Monday — Core DS Module", plannedMinutes: 90, enabled: true },
  tue: { label: "Tuesday — Guided Practice", plannedMinutes: 60, enabled: true },
  wed: { label: "Wednesday — Rest / Catch-up", plannedMinutes: 0, enabled: false },
  thu: { label: "Thursday — Core DS Module", plannedMinutes: 90, enabled: true },
  fri: { label: "Friday — Guided Practice", plannedMinutes: 60, enabled: true },
  sat: { label: "Saturday — Deep Project / Lab", plannedMinutes: 120, enabled: true },
  sun: { label: "Sunday — Optional Catch-up / Revision", plannedMinutes: 0, enabled: false },
};

/**
 * Returns planned Sharpener minutes for a given calendar date.
 * Never schedules any activity during 3–9 Dec 2026 examination break.
 * Automatically scales down slightly if DSA task load on that date is exceptionally heavy (>= 11 tasks).
 */
export function getSharpenerPlannedForDate(
  isoDate: string,
  schedule: UserSettings["sharpenerSchedule"],
  dsaTaskCountForDate = 0,
  effectiveEndDate: string = ROADMAP_END_DATE,
  missedDates?: ReadonlySet<string>
): { plannedMinutes: number; label: string; isAdjustedForDsa: boolean } {
  if (isExamBreakDate(isoDate)) {
    return { plannedMinutes: 0, label: EXAM_BREAK_LABEL, isAdjustedForDsa: false };
  }
  if (missedDates?.has(isoDate)) {
    return { plannedMinutes: 0, label: "Missed day — shifted", isAdjustedForDsa: false };
  }
  if (isoDate < ROADMAP_START_DATE || isoDate > effectiveEndDate) {
    return { plannedMinutes: 0, label: "Outside roadmap window", isAdjustedForDsa: false };
  }
  const key = getWeekdayKey(isoDate);
  const slot = schedule[key] ?? DEFAULT_SHARPENER_SCHEDULE[key];
  if (!slot || !slot.enabled || slot.plannedMinutes <= 0) {
    return { plannedMinutes: 0, label: slot?.label ?? "Rest / Catch-up", isAdjustedForDsa: false };
  }
  if (dsaTaskCountForDate >= 11) {
    const adjusted = Math.max(30, Math.round(slot.plannedMinutes * 0.5));
    return {
      plannedMinutes: adjusted,
      label: `${slot.label} (scaled for heavy DSA day)`,
      isAdjustedForDsa: true,
    };
  }
  return { plannedMinutes: slot.plannedMinutes, label: slot.label, isAdjustedForDsa: false };
}

/**
 * Finds the best future productive day for missed-task recovery:
 * - Never selects an examination break date
 * - Never selects a day in the past relative to referenceDate
 * - Prefers lighter productive days (e.g. weekly review days or <= 8 tasks) within the next 1..7 productive days
 */
export function recommendRecoveryDay(
  fromDayNumber: number,
  referenceIso: string,
  productiveDays: { dayNumber: number; date: string; activeCount: number; title: string }[]
): { dayNumber: number; date: string; reason: string } | null {
  const candidates = productiveDays.filter(
    (d) =>
      d.dayNumber > fromDayNumber &&
      d.date >= referenceIso &&
      !isExamBreakDate(d.date)
  );
  if (candidates.length === 0) return null;

  const window = candidates.slice(0, 7);
  window.sort((a, b) => a.activeCount - b.activeCount || a.dayNumber - b.dayNumber);
  const best = window[0];
  return {
    dayNumber: best.dayNumber,
    date: best.date,
    reason: `Lightest nearby productive day (${best.activeCount} active tasks on ${formatReadableDate(best.date, { day: "numeric", month: "short" })})`,
  };
}
