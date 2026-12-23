import { z } from "zod";

export const TaskStatusSchema = z.enum([
  "pending",
  "in_progress",
  "completed",
  "skipped",
  "rescheduled",
]);

export const AssistanceLevelSchema = z.enum([
  "none",
  "hint",
  "ai_assisted",
  "solution_viewed",
]);

export const AttemptResultSchema = z.enum(["accepted", "partial", "failed"]);

export const LeetCodeStatusSchema = z.enum([
  "not_started",
  "attempted",
  "ai_assisted",
  "accepted_independently",
  "independently_mastered",
  "needs_revision",
]);

export const ProblemAttemptSchema = z.object({
  id: z.string().min(1),
  leetcodeNumber: z.number().int().positive(),
  attemptDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  createdAt: z.string().min(1),
  result: AttemptResultSchema,
  assistanceLevel: AssistanceLevelSchema,
  timeSpentMinutes: z.number().int().min(0).max(600),
  notes: z.string().max(4000),
  isRevisionAttempt: z.boolean().optional(),
  taskSyncOrigin: z.boolean().optional(),
});

export const RevisionResultSchema = z.enum([
  "solved_independently",
  "needed_hint",
  "needed_ai",
  "could_not_solve",
]);

export const RevisionSourceKindSchema = z.enum([
  "leetcode_problem",
  "roadmap_coding_task",
  "nqt_program",
  "concept_lesson",
  "preseeded_ai",
]);

export const RevisionEventSchema = z.object({
  id: z.string().min(1),
  sourceKey: z.string().min(1),
  sourceKind: RevisionSourceKindSchema,
  taskId: z.string().nullable(),
  leetcodeNumber: z.number().int().positive().nullable(),
  title: z.string().min(1).max(400),
  topic: z.string().min(1).max(200),
  difficulty: z.enum(["E", "M", "H"]).nullable(),
  learningTrack: z.enum(["java_dsa", "sharpener_ds"]),
  originalCompletionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  originalAssistanceLevel: AssistanceLevelSchema,
  revisionNumber: z.number().int().min(1),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(["pending", "completed", "cancelled"]),
  completedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  outcome: RevisionResultSchema.nullable(),
  notes: z.string().max(4000),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const RevisionSettingsSchema = z.object({
  autoRevisionEnabled: z.boolean(),
  pauseGeneration: z.boolean(),
  includeConceptRecall: z.boolean(),
  intervals: z.array(z.number().int().min(1).max(365)).min(1).max(10),
});

export const TaskStateRecordSchema = z.object({
  taskId: z.string().min(1),
  status: TaskStatusSchema,
  assignedDayNumber: z.number().int().min(1).max(75),
  assignedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  originalDayNumber: z.number().int().min(1).max(75),
  originalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rescheduleReason: z.string().nullable(),
  actualMinutes: z.number().int().min(0).max(1440),
  updatedAt: z.string().min(1),
});

export const LeetCodeProblemStateSchema = z.object({
  leetcodeNumber: z.number().int().positive(),
  status: LeetCodeStatusSchema,
  starred: z.boolean(),
  scheduledRevisionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  lastAttemptDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  attempts: z.array(ProblemAttemptSchema),
});

export const SharpenerLessonSchema = z.object({
  id: z.string().min(1),
  moduleId: z.string().min(1),
  title: z.string().min(1).max(300),
  resourceUrl: z.string().max(1000),
  estimatedMinutes: z.number().int().min(5).max(600),
  actualMinutes: z.number().int().min(0).max(1200),
  status: TaskStatusSchema,
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  notes: z.string().max(4000),
  updatedAt: z.string().min(1),
});

export const SharpenerAssignmentSchema = z.object({
  id: z.string().min(1),
  moduleId: z.string().min(1),
  title: z.string().min(1).max(300),
  kind: z.enum(["assignment", "project"]),
  resourceUrl: z.string().max(1000),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  estimatedMinutes: z.number().int().min(5).max(2000),
  actualMinutes: z.number().int().min(0).max(3000),
  status: TaskStatusSchema,
  notes: z.string().max(4000),
  updatedAt: z.string().min(1),
});

export const SharpenerModuleSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(200),
  description: z.string().max(1000),
  orderIndex: z.number().int().min(0),
  createdAt: z.string().min(1),
  lessons: z.array(SharpenerLessonSchema),
  assignments: z.array(SharpenerAssignmentSchema),
});

export const StudySessionSchema = z.object({
  id: z.string().min(1),
  track: z.enum(["java_dsa", "sharpener_ds"]),
  taskId: z.string().nullable(),
  taskTitle: z.string().nullable(),
  dayNumber: z.number().int().min(1).max(75).nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startedAt: z.string().min(1),
  endedAt: z.string().min(1),
  durationMinutes: z.number().int().min(1).max(720),
  mode: z.enum(["pomodoro", "custom", "stopwatch"]),
  notes: z.string().max(2000),
});

export const DailyNoteSchema = z.object({
  dayNumber: z.number().int().min(1).max(75),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  content: z.string().max(8000),
  errorLog: z.string().max(8000),
  updatedAt: z.string().min(1),
});

export const CalendarOverrideSchema = z.object({
  id: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().min(1).max(200),
  track: z.enum(["java_dsa", "sharpener_ds", "review", "note"]),
  plannedMinutes: z.number().int().min(0).max(600),
  notes: z.string().max(2000),
});

export const UserSettingsSchema = z.object({
  ownerName: z.string().min(1).max(80),
  targetExam: z.string().min(1).max(120),
  theme: z.enum(["dark", "light"]),
  rolloverHour: z.number().int().min(0).max(8),
  dailyDsaHoursTarget: z.number().min(0.5).max(16),
  sharpenerWeeklyTargetHours: z.number().min(0).max(40),
  pomodoroWorkMinutes: z.number().int().min(5).max(180),
  pomodoroBreakMinutes: z.number().int().min(1).max(60),
  backupReminderEnabled: z.boolean(),
  lastBackupExportAt: z.string().nullable(),
  sharpenerSchedule: z.record(
    z.object({
      label: z.string().min(1).max(120),
      plannedMinutes: z.number().int().min(0).max(480),
      enabled: z.boolean(),
    })
  ),
  revision: RevisionSettingsSchema.optional().default({
    autoRevisionEnabled: true,
    pauseGeneration: false,
    includeConceptRecall: true,
    intervals: [1, 3, 7, 14, 30],
  }),
});

export const MissedDayCategorySchema = z.enum([
  "college_exam",
  "health_personal",
  "college_assignment",
  "unexpected_work",
  "other",
]);

export const MissedDayRecordSchema = z.object({
  id: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dayNumber: z.number().int().min(1).max(75).nullable(),
  category: MissedDayCategorySchema,
  reason: z.string().min(1).max(500),
  affectedTaskIds: z.array(z.string()),
  shiftedDaysCount: z.number().int().min(0).max(365),
  createdAt: z.string().min(1),
});

export const ScheduleAdjustmentSnapshotSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1).max(200),
  reason: z.string().max(500),
  missedDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  shiftedDaysCount: z.number().int().min(0).max(365),
  previousDayDates: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  previousTaskAssignments: z.record(
    z.object({
      assignedDayNumber: z.number().int().min(1).max(75),
      assignedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      rescheduleReason: z.string().nullable(),
    })
  ),
  previousRevisionDueDates: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  previousRevisionNotes: z.record(z.string()).optional(),
  createdRevisionIds: z.array(z.string()).optional(),
  previousMissedDayIds: z.array(z.string()),
  previousEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  newEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  createdAt: z.string().min(1),
});

export const StudyHubStateSchema = z.object({
  version: z.number().int().min(1),
  ownerId: z.string().min(1),
  updatedAt: z.string().min(1),
  settings: UserSettingsSchema,
  taskStates: z.record(TaskStateRecordSchema),
  problemStates: z.record(LeetCodeProblemStateSchema),
  revisionEvents: z.array(RevisionEventSchema).optional(),
  sharpenerModules: z.array(SharpenerModuleSchema),
  studySessions: z.array(StudySessionSchema),
  dailyNotes: z.record(DailyNoteSchema),
  calendarOverrides: z.array(CalendarOverrideSchema),
  dayScheduleOverrides: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
  missedDays: z.array(MissedDayRecordSchema).optional(),
  scheduleHistory: z.array(ScheduleAdjustmentSnapshotSchema).optional(),
});

export const LegacyNqt26Schema = z.object({
  c: z.record(z.union([z.number(), z.boolean()])).optional(),
  n: z.record(z.string()).optional(),
  s: z.record(z.union([z.number(), z.boolean()])).optional(),
  r: z.record(z.union([z.number(), z.boolean()])).optional(),
  seed: z.union([z.number(), z.boolean()]).optional(),
});
