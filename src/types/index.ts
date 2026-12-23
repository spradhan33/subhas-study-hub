export type ThemeMode = "dark" | "light";

export type LearningTrack = "java_dsa" | "sharpener_ds";

export type TaskCategoryCode =
  | "d1"
  | "d2"
  | "r"
  | "s2"
  | "s3"
  | "s4"
  | "m1"
  | "m2"
  | "m3"
  | "sharpener";

export type TaskType =
  | "video_lesson"
  | "coding_practice"
  | "revision"
  | "nqt_program"
  | "sharpener_lesson"
  | "project";

export type TaskStatus =
  | "pending"
  | "in_progress"
  | "completed"
  | "skipped"
  | "rescheduled";

export type Difficulty = "E" | "M" | "H";

export type LeetCodeStatus =
  | "not_started"
  | "attempted"
  | "ai_assisted"
  | "accepted_independently"
  | "independently_mastered"
  | "needs_revision";

export type AssistanceLevel = "none" | "hint" | "ai_assisted" | "solution_viewed";

export type AttemptResult = "accepted" | "partial" | "failed";

export interface StudyPhase {
  phaseNumber: number;
  title: string;
  objective: string;
  doneCriteria: string;
}

export interface RoadmapTaskSeed {
  id: string;
  originalDayNumber: number;
  originalDate: string;
  originalItemIndex: number;
  currentDayNumber: number;
  currentDate: string;
  isRescheduled: boolean;
  rescheduleReason: string | null;
  categoryCode: TaskCategoryCode;
  taskType: TaskType;
  title: string;
  difficulty: Difficulty | null;
  topic: string;
  phase: number;
  leetcodeNumbers: number[];
  sourceRef: string | null;
  estimatedMinutes: number;
  isLegacySeededStar: boolean;
}

export interface ProductiveDaySeed {
  dayNumber: number;
  date: string;
  originalDate: string;
  phase: number;
  title: string;
  workloadNote: string | null;
  items: RoadmapTaskSeed[];
}

export interface LeetCodeProblemSeed {
  leetcodeNumber: number;
  title: string;
  difficulty: Difficulty;
  topic: string;
  phase: number;
  sourceRef: string;
  firstSeenDay: number;
  isPreseededAiAssisted: boolean;
  url: string;
}

export interface RoadmapSeedDataset {
  meta: {
    sourceFile: string;
    totalProductiveDays: number;
    startDate: string;
    endDate: string;
    examBreakStart: string;
    examBreakEnd: string;
    examBreakDates: string[];
    examBreakLabel: string;
    totalActiveTasks: number;
    totalArchivedAptitudeTasks: number;
    rescheduledTaskCount: number;
  };
  phases: StudyPhase[];
  days: ProductiveDaySeed[];
  problems: LeetCodeProblemSeed[];
  resourcesHtml: string;
  legacyTimetable: [string, string][];
  legacySundayTimetable: [string, string][];
  legacySeedKeys: string[];
}

export interface TaskStateRecord {
  taskId: string;
  status: TaskStatus;
  assignedDayNumber: number;
  assignedDate: string;
  originalDayNumber: number;
  originalDate: string;
  rescheduleReason: string | null;
  actualMinutes: number;
  updatedAt: string;
}

export interface ProblemAttempt {
  id: string;
  leetcodeNumber: number;
  attemptDate: string; // YYYY-MM-DD
  createdAt: string;
  result: AttemptResult;
  assistanceLevel: AssistanceLevel;
  timeSpentMinutes: number;
  notes: string;
  isRevisionAttempt?: boolean;
  taskSyncOrigin?: boolean;
}

export type RevisionResult =
  | "solved_independently"
  | "needed_hint"
  | "needed_ai"
  | "could_not_solve";

export type RevisionSourceKind =
  | "leetcode_problem"
  | "roadmap_coding_task"
  | "nqt_program"
  | "concept_lesson"
  | "preseeded_ai";

export interface RevisionEventRecord {
  id: string;
  sourceKey: string;
  sourceKind: RevisionSourceKind;
  taskId: string | null;
  leetcodeNumber: number | null;
  title: string;
  topic: string;
  difficulty: Difficulty | null;
  learningTrack: LearningTrack;
  originalCompletionDate: string; // YYYY-MM-DD (Asia/Kolkata)
  originalAssistanceLevel: AssistanceLevel;
  revisionNumber: number; // 1 = R1, 2 = R2, ...
  dueDate: string; // YYYY-MM-DD (never 3-9 Dec 2026)
  status: "pending" | "completed" | "cancelled";
  completedDate: string | null;
  outcome: RevisionResult | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface RevisionSettings {
  autoRevisionEnabled: boolean;
  pauseGeneration: boolean;
  includeConceptRecall: boolean;
  intervals: number[]; // Default: [1, 3, 7, 14, 30] productive study days
}

export type ResetMode = "revision_only" | "full_progress";

export interface ResetReport {
  mode: ResetMode;
  executedAt: string;
  backendMode: "supabase" | "local_file";
  verifiedRemoteMatch: boolean;
  clearedRevisionEvents: number;
  clearedRevisionAttempts: number;
  clearedTaskCompletions: number;
  clearedStudySessions: number;
  clearedDailyNotes: number;
  restoredPreseededProblems: number;
  preservedSharpenerModules: number;
  summary: string;
}

export interface LeetCodeProblemState {
  leetcodeNumber: number;
  status: LeetCodeStatus;
  starred: boolean;
  scheduledRevisionDate: string | null;
  lastAttemptDate: string | null;
  attempts: ProblemAttempt[];
}

export interface SharpenerLesson {
  id: string;
  moduleId: string;
  title: string;
  resourceUrl: string;
  estimatedMinutes: number;
  actualMinutes: number;
  status: TaskStatus;
  scheduledDate: string | null;
  notes: string;
  updatedAt: string;
}

export interface SharpenerAssignment {
  id: string;
  moduleId: string;
  title: string;
  kind: "assignment" | "project";
  resourceUrl: string;
  dueDate: string | null;
  estimatedMinutes: number;
  actualMinutes: number;
  status: TaskStatus;
  notes: string;
  updatedAt: string;
}

export interface SharpenerModule {
  id: string;
  title: string;
  description: string;
  orderIndex: number;
  createdAt: string;
  lessons: SharpenerLesson[];
  assignments: SharpenerAssignment[];
}

export interface StudySessionRecord {
  id: string;
  track: LearningTrack;
  taskId: string | null;
  taskTitle: string | null;
  dayNumber: number | null;
  date: string; // YYYY-MM-DD
  startedAt: string;
  endedAt: string;
  durationMinutes: number;
  mode: "pomodoro" | "custom" | "stopwatch";
  notes: string;
}

export interface DailyNoteRecord {
  dayNumber: number;
  date: string;
  content: string;
  errorLog: string;
  updatedAt: string;
}

export interface CalendarOverride {
  id: string;
  date: string;
  title: string;
  track: LearningTrack | "review" | "note";
  plannedMinutes: number;
  notes: string;
}

export interface UserSettings {
  ownerName: string;
  targetExam: string;
  theme: ThemeMode;
  rolloverHour: number; // default 4 (4:00 AM)
  dailyDsaHoursTarget: number;
  sharpenerWeeklyTargetHours: number;
  pomodoroWorkMinutes: number;
  pomodoroBreakMinutes: number;
  backupReminderEnabled: boolean;
  lastBackupExportAt: string | null;
  sharpenerSchedule: Record<string, { label: string; plannedMinutes: number; enabled: boolean }>;
  revision: RevisionSettings;
}

export type MissedDayCategory =
  | "college_exam"
  | "health_personal"
  | "college_assignment"
  | "unexpected_work"
  | "other";

export interface MissedDayRecord {
  id: string;
  date: string; // YYYY-MM-DD
  dayNumber: number | null;
  category: MissedDayCategory;
  reason: string;
  affectedTaskIds: string[];
  shiftedDaysCount: number;
  createdAt: string;
}

export interface ScheduleAdjustmentSnapshot {
  id: string;
  label: string;
  reason: string;
  missedDates: string[];
  shiftedDaysCount: number;
  previousDayDates: Record<number, string>;
  previousTaskAssignments: Record<
    string,
    {
      assignedDayNumber: number;
      assignedDate: string;
      rescheduleReason: string | null;
    }
  >;
  previousRevisionDueDates: Record<string, string>;
  previousRevisionNotes?: Record<string, string>;
  createdRevisionIds?: string[];
  previousMissedDayIds: string[];
  previousEndDate: string;
  newEndDate: string;
  createdAt: string;
}

export interface StudyHubState {
  version: number;
  ownerId: string;
  updatedAt: string;
  settings: UserSettings;
  taskStates: Record<string, TaskStateRecord>;
  problemStates: Record<number, LeetCodeProblemState>;
  revisionEvents: RevisionEventRecord[];
  sharpenerModules: SharpenerModule[];
  studySessions: StudySessionRecord[];
  dailyNotes: Record<number, DailyNoteRecord>;
  calendarOverrides: CalendarOverride[];
  dayScheduleOverrides?: Record<number, string>;
  missedDays?: MissedDayRecord[];
  scheduleHistory?: ScheduleAdjustmentSnapshot[];
}
